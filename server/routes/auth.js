import { Router } from 'express'
import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import User from '../models/User.js'
import { config } from '../config.js'
import { validateBody } from '../middleware/validate.js'
import { requireAuth } from '../middleware/auth.js'
import { ensureCsrfToken } from '../middleware/csrf.js'
import { loginLimiter, registerLimiter } from '../middleware/security.js'
import { HttpError } from '../middleware/errors.js'
import { log } from '../middleware/logger.js'
import { registerSchema, loginSchema } from '../validation/schemas.js'
import { regenerate, save, destroy } from '../session.js'

const router = Router()

// Хеш-заглушка: якщо email не знайдено, все одно виконуємо bcrypt.compare,
// щоб за часом відповіді не можна було визначити, чи існує акаунт
const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', config.bcryptRounds)

// Вхід у систему: нова сесія (захист від session fixation) + новий CSRF-токен
async function startSession(req, user) {
  await regenerate(req)
  req.session.userId = String(user._id)
  const csrfToken = ensureCsrfToken(req.session)
  await save(req)
  return csrfToken
}

// GET /api/auth/csrf — видати CSRF-токен поточної сесії
router.get('/csrf', async (req, res) => {
  const csrfToken = ensureCsrfToken(req.session)
  await save(req)
  res.json({ csrfToken })
})

// POST /api/auth/register — реєстрація
router.post('/register', registerLimiter, validateBody(registerSchema), async (req, res) => {
  const { password, ...data } = req.body
  if (await User.exists({ email: data.email })) {
    throw new HttpError(409, 'Користувач із таким email вже зареєстрований', [{ field: 'email', message: 'Email вже зайнятий' }])
  }
  const passwordHash = await bcrypt.hash(password, config.bcryptRounds)
  const user = await User.create({ ...data, passwordHash, lastLoginAt: new Date() })
  const csrfToken = await startSession(req, user)
  log('info', `зареєстровано користувача ${user._id}`)
  res.status(201).json({ user, csrfToken })
})

// POST /api/auth/login — вхід
router.post('/login', loginLimiter, validateBody(loginSchema), async (req, res) => {
  const { email, password } = req.body
  const user = await User.findOne({ email }).select('+passwordHash')
  const valid = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH)
  if (!user || !valid) {
    log('warn', `невдала спроба входу з IP ${req.ip}`)
    // однакове повідомлення для «немає такого email» і «невірний пароль»
    throw new HttpError(401, 'Невірний email або пароль')
  }
  user.lastLoginAt = new Date()
  await user.save()
  const csrfToken = await startSession(req, user)
  log('info', `вхід користувача ${user._id}`)
  res.json({ user, csrfToken })
})

// POST /api/auth/logout — вихід: сесія видаляється на сервері, cookie очищується
router.post('/logout', async (req, res) => {
  await destroy(req)
  res.clearCookie('sid', { httpOnly: true, sameSite: 'lax', secure: config.isProd })
  res.status(204).end()
})

// GET /api/auth/me — поточний користувач і стан сесії
router.get('/me', requireAuth, async (req, res) => {
  const sessions = await mongoose.connection
    .collection('sessions')
    .countDocuments({ 'session.userId': String(req.user._id) })
  res.json({
    user: req.user,
    session: { expiresAt: req.session.cookie.expires, activeSessions: sessions },
  })
})

export default router
