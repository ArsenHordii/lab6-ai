import { Router } from 'express'
import bcrypt from 'bcryptjs'
import mongoose from 'mongoose'
import User from '../models/User.js'
import Task from '../models/Task.js'
import ChatMessage from '../models/ChatMessage.js'
import { config } from '../config.js'
import { requireAuth } from '../middleware/auth.js'
import { validateBody } from '../middleware/validate.js'
import { HttpError } from '../middleware/errors.js'
import { log } from '../middleware/logger.js'
import { profileSchema, passwordChangeSchema, deleteAccountSchema } from '../validation/schemas.js'
import { ensureCsrfToken } from '../middleware/csrf.js'
import { regenerate, save, destroy } from '../session.js'

const router = Router()
router.use(requireAuth)

const sessions = () => mongoose.connection.collection('sessions')

async function checkPassword(userId, password) {
  const user = await User.findById(userId).select('+passwordHash')
  if (!(await bcrypt.compare(password, user.passwordHash))) {
    throw new HttpError(400, 'Помилка валідації даних', [{ field: 'currentPassword', message: 'Невірний пароль' }])
  }
  return user
}

// PATCH /api/users/me — оновлення профілю (лише дозволені поля: name, group, about)
router.patch('/me', validateBody(profileSchema), async (req, res) => {
  const user = await User.findByIdAndUpdate(req.user._id, req.body, { returnDocument: 'after', runValidators: true })
  res.json({ user })
})

// PATCH /api/users/me/password — зміна пароля.
// Після зміни всі інші сесії користувача завершуються, поточна — перевидається.
router.patch('/me/password', validateBody(passwordChangeSchema), async (req, res) => {
  const user = await checkPassword(req.user._id, req.body.currentPassword)
  user.passwordHash = await bcrypt.hash(req.body.newPassword, config.bcryptRounds)
  await user.save()
  await regenerate(req)
  req.session.userId = String(user._id)
  const csrfToken = ensureCsrfToken(req.session)
  await save(req)
  const { deletedCount } = await sessions().deleteMany({ 'session.userId': String(user._id), _id: { $ne: req.sessionID } })
  log('info', `користувач ${user._id} змінив пароль, завершено інших сесій: ${deletedCount}`)
  res.json({ message: 'Пароль змінено', csrfToken, closedSessions: deletedCount })
})

// DELETE /api/users/me — видалення акаунта разом з усіма даними (з підтвердженням паролем)
router.delete('/me', validateBody(deleteAccountSchema), async (req, res) => {
  const user = await checkPassword(req.user._id, req.body.password).catch(() => {
    throw new HttpError(400, 'Помилка валідації даних', [{ field: 'password', message: 'Невірний пароль' }])
  })
  await Task.deleteMany({ owner: user._id })
  await ChatMessage.deleteMany({ owner: user._id })
  await sessions().deleteMany({ 'session.userId': String(user._id), _id: { $ne: req.sessionID } })
  await User.deleteOne({ _id: user._id })
  await destroy(req)
  res.clearCookie('sid', { httpOnly: true, sameSite: 'lax', secure: config.isProd })
  log('info', `акаунт ${user._id} видалено`)
  res.status(204).end()
})

export default router
