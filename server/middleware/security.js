import helmet from 'helmet'
import { rateLimit, ipKeyGenerator } from 'express-rate-limit'
import { config } from '../config.js'

// HTTP-заголовки безпеки: Content-Security-Policy, X-Content-Type-Options, X-Frame-Options,
// Referrer-Policy, Strict-Transport-Security тощо
export const securityHeaders = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'"],
      imgSrc: ["'self'", 'data:'],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
      // локально сервер працює по HTTP, тому примусовий перехід на HTTPS — лише в production
      upgradeInsecureRequests: config.isProd ? [] : null,
    },
  },
})

const tooMany = (message) => (req, res, _next, options) =>
  res.status(options.statusCode).json({ error: { status: options.statusCode, message } })

// Захист від перебору паролів: 5 невдалих спроб входу за 15 хвилин для пари IP + email
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req) => `${ipKeyGenerator(req.ip)}|${String(req.body?.email ?? '').toLowerCase()}`,
  handler: tooMany('Забагато невдалих спроб входу. Спробуйте через 15 хвилин'),
})

// Обмеження на реєстрацію нових акаунтів з однієї IP-адреси
export const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: tooMany('Забагато реєстрацій з цієї адреси. Спробуйте пізніше'),
})

// Загальне обмеження частоти запитів до API
export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 500,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: tooMany('Забагато запитів. Спробуйте пізніше'),
})
