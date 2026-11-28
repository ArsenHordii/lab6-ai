import mongoose from 'mongoose'
import { ZodError } from 'zod'

// Помилка з HTTP-статусом, яку можна кинути з будь-якого обробника
export class HttpError extends Error {
  constructor(status, message, details) {
    super(message)
    this.status = status
    this.details = details
  }
}

export function validateId(req, _res, next) {
  if (!mongoose.isValidObjectId(req.params.id)) return next(new HttpError(400, 'Некоректний ідентифікатор'))
  next()
}

export function notFound(req, _res, next) {
  next(new HttpError(404, `Маршрут ${req.method} ${req.originalUrl} не знайдено`))
}

// Єдиний формат: { error: { status, message, details? } }.
// Внутрішні подробиці (stack trace, текст помилок бази) клієнту не передаються.
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  let status = err.status || err.statusCode || 500
  let message = err.message
  let details = err.details

  if (err instanceof ZodError) {
    status = 400
    message = 'Помилка валідації даних'
    details = err.issues.map((i) => ({ field: i.path.join('.') || '_', message: i.message }))
  } else if (err instanceof mongoose.Error.ValidationError) {
    status = 400
    message = 'Помилка валідації даних'
    details = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }))
  } else if (err.code === 11000) {
    status = 409
    message = 'Запис із такими даними вже існує'
  } else if (err.type === 'entity.parse.failed') {
    status = 400
    message = 'Некоректний JSON у тілі запиту'
  } else if (err.type === 'entity.too.large') {
    status = 413
    message = 'Завеликий обсяг даних у запиті'
  }

  if (status >= 500) {
    console.error(err)
    // текст неочікуваних помилок не розкриваємо; власні HttpError (наприклад, від AI-сервісу) вже безпечні
    if (!(err instanceof HttpError)) {
      message = 'Внутрішня помилка сервера'
      details = undefined
    }
  }
  res.status(status).json({ error: { status, message, ...(details && { details }) } })
}
