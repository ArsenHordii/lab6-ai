import { HttpError } from './errors.js'

// Захист від NoSQL-ін'єкцій: ключі на кшталт "$ne", "$gt", "$where" або "a.b" у даних від клієнта
// можуть змінити зміст запиту до MongoDB. Такі запити відхиляємо одразу.
function hasOperatorKeys(value, depth = 0) {
  if (depth > 10 || value === null || typeof value !== 'object') return false
  return Object.entries(value).some(([k, v]) => k.startsWith('$') || k.includes('.') || hasOperatorKeys(v, depth + 1))
}

export function rejectNoSqlOperators(req, _res, next) {
  if (hasOperatorKeys(req.body) || hasOperatorKeys(req.query) || hasOperatorKeys(req.params)) {
    return next(new HttpError(400, 'Недопустимі символи в ключах запиту'))
  }
  next()
}
