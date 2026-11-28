import User from '../models/User.js'
import { HttpError } from './errors.js'

// Доступ лише для автентифікованих користувачів (ідентифікатор зберігається в серверній сесії)
export async function requireAuth(req, _res, next) {
  const userId = req.session?.userId
  if (!userId) return next(new HttpError(401, 'Потрібна автентифікація'))
  const user = await User.findById(userId)
  if (!user) {
    // користувача видалено — сесія більше не дійсна
    return req.session.destroy(() => next(new HttpError(401, 'Сесія недійсна')))
  }
  req.user = user
  next()
}
