import { Router } from 'express'
import Task from '../models/Task.js'
import { requireAuth } from '../middleware/auth.js'
import { validateBody, validateQuery } from '../middleware/validate.js'
import { validateId, HttpError } from '../middleware/errors.js'
import { taskCreateSchema, taskUpdateSchema, taskQuerySchema } from '../validation/schemas.js'

const router = Router()
router.use(requireAuth)

// Кожен запит обмежений завданнями поточного користувача (owner) —
// чуже завдання неможливо ні прочитати, ні змінити, навіть знаючи його id
const own = (req, extra = {}) => ({ owner: req.user._id, ...extra })
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

router.get('/', validateQuery(taskQuerySchema), async (req, res) => {
  const { status, q } = req.validQuery
  const filter = own(req)
  if (status) filter.status = status
  if (q) filter.title = { $regex: escapeRegex(q), $options: 'i' }
  res.json(await Task.find(filter).sort({ deadline: 1 }))
})

router.get('/stats', async (req, res) => {
  const rows = await Task.aggregate([{ $match: own(req) }, { $group: { _id: '$status', count: { $sum: 1 } } }])
  const by = Object.fromEntries(rows.map((r) => [r._id, r.count]))
  const overdue = await Task.countDocuments(own(req, { status: { $ne: 'done' }, deadline: { $lt: new Date() } }))
  res.json({
    total: rows.reduce((a, r) => a + r.count, 0),
    todo: by.todo || 0,
    in_progress: by.in_progress || 0,
    done: by.done || 0,
    overdue,
  })
})

router.post('/', validateBody(taskCreateSchema), async (req, res) => {
  const task = await Task.create({ ...req.body, owner: req.user._id })
  res.status(201).json(task)
})

router.get('/:id', validateId, async (req, res) => {
  const task = await Task.findOne(own(req, { _id: req.params.id }))
  if (!task) throw new HttpError(404, 'Завдання не знайдено')
  res.json(task)
})

router.patch('/:id', validateId, validateBody(taskUpdateSchema), async (req, res) => {
  const task = await Task.findOneAndUpdate(own(req, { _id: req.params.id }), req.body, {
    returnDocument: 'after',
    runValidators: true,
  })
  if (!task) throw new HttpError(404, 'Завдання не знайдено')
  res.json(task)
})

router.delete('/:id', validateId, async (req, res) => {
  const task = await Task.findOneAndDelete(own(req, { _id: req.params.id }))
  if (!task) throw new HttpError(404, 'Завдання не знайдено')
  res.status(204).end()
})

export default router
