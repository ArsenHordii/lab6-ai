// Валідація вхідних даних схемою zod.
// Тіло запиту замінюється очищеною версією: зайві поля відкинуті, рядки обрізані, типи приведені.
export const validateBody = (schema) => (req, _res, next) => {
  req.body = schema.parse(req.body ?? {})
  next()
}

// req.query в Express 5 доступний лише для читання, тому результат кладемо окремо
export const validateQuery = (schema) => (req, _res, next) => {
  req.validQuery = schema.parse(req.query)
  next()
}
