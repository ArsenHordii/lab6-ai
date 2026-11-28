import { randomBytes, timingSafeEqual } from 'node:crypto'
import { HttpError } from './errors.js'

// Захист від CSRF (Synchronizer Token Pattern): токен зберігається в сесії на сервері,
// клієнт отримує його через GET /api/auth/csrf і надсилає в заголовку X-CSRF-Token
// для кожного запиту, що змінює дані. Сторонній сайт не може прочитати токен.
export function ensureCsrfToken(session) {
  if (!session.csrfToken) session.csrfToken = randomBytes(32).toString('hex')
  return session.csrfToken
}

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS'])

export function verifyCsrf(req, _res, next) {
  if (SAFE.has(req.method)) return next()
  const expected = req.session?.csrfToken
  const actual = req.get('X-CSRF-Token')
  const ok =
    expected && actual && expected.length === actual.length && timingSafeEqual(Buffer.from(expected), Buffer.from(actual))
  if (!ok) return next(new HttpError(403, 'Недійсний або відсутній CSRF-токен'))
  next()
}
