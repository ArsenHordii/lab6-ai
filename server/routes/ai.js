import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import Task from '../models/Task.js'
import ChatMessage from '../models/ChatMessage.js'
import { config } from '../config.js'
import { requireAuth } from '../middleware/auth.js'
import { validateBody } from '../middleware/validate.js'
import { validateId, HttpError } from '../middleware/errors.js'
import { log } from '../middleware/logger.js'
import { chatSchema, analyzeSchema, stepSchema } from '../validation/schemas.js'
import { aiInfo, analyzeTask, chatStream } from '../ai/index.js'
import { chatSystem } from '../ai/prompts.js'

const router = Router()
router.use(requireAuth)

// Обмеження кількості AI-запитів на користувача: захищає квоту API від зловживань
const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: config.ai.rateLimit,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req) => String(req.user._id),
  handler: (_req, res, _next, o) =>
    res.status(o.statusCode).json({ error: { status: o.statusCode, message: `Ліміт AI-запитів: ${config.ai.rateLimit} за 15 хвилин. Спробуйте пізніше` } }),
})

const HISTORY = 12 // скільки останніх повідомлень передаємо моделі як контекст

// GET /api/ai/status — який провайдер і модель використовуються
router.get('/status', (_req, res) => res.json({ ...aiInfo, rateLimit: { limit: config.ai.rateLimit, windowMinutes: 15 } }))

// GET /api/ai/chat — історія чату поточного користувача
router.get('/chat', async (req, res) => {
  const messages = await ChatMessage.find({ owner: req.user._id }).sort({ createdAt: -1 }).limit(50).lean()
  res.json(messages.reverse())
})

// DELETE /api/ai/chat — очистити історію
router.delete('/chat', async (req, res) => {
  await ChatMessage.deleteMany({ owner: req.user._id })
  res.status(204).end()
})

// POST /api/ai/chat — повідомлення помічнику; відповідь передається потоком (Server-Sent Events)
router.post('/chat', aiLimiter, validateBody(chatSchema), async (req, res) => {
  const [history, tasks] = await Promise.all([
    ChatMessage.find({ owner: req.user._id }).sort({ createdAt: -1 }).limit(HISTORY).lean(),
    Task.find({ owner: req.user._id }).sort({ deadline: 1 }).limit(50).lean(),
  ])
  const userMessage = await ChatMessage.create({ owner: req.user._id, role: 'user', text: req.body.message })

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  })
  const send = (data) => res.write(`data: ${JSON.stringify(data)}\n\n`)
  send({ type: 'start', userMessage })

  // якщо користувач закрив сторінку — скасовуємо запит до AI
  const abort = new AbortController()
  res.on('close', () => !res.writableFinished && abort.abort())

  try {
    const messages = [...history.reverse(), userMessage].map((m) => ({ role: m.role, text: m.text }))
    const { text, usage, ms } = await chatStream(
      { system: chatSystem(req.user, tasks), messages, signal: abort.signal },
      (chunk) => send({ type: 'chunk', text: chunk }),
    )
    if (!text.trim()) throw new HttpError(502, 'AI повернув порожню відповідь')
    const reply = await ChatMessage.create({ owner: req.user._id, role: 'model', text, usage, ms, model: aiInfo.model })
    log('info', `AI-чат: відповідь за ${ms} мс`, { tokensIn: usage.input, tokensOut: usage.output })
    send({ type: 'done', message: reply })
  } catch (e) {
    if (!abort.signal.aborted) {
      log('warn', `AI-чат: помилка ${e.status ?? 500}`)
      send({ type: 'error', status: e.status ?? 500, message: e instanceof HttpError ? e.message : 'Помилка AI-сервісу' })
    }
  } finally {
    res.end()
  }
})

// POST /api/ai/analyze-task — аналіз тексту завдання до збереження (форма нового завдання)
router.post('/analyze-task', aiLimiter, validateBody(analyzeSchema), async (req, res) => {
  const result = await analyzeTask(req.body)
  res.json(result)
})

// POST /api/ai/tasks/:id/analyze — аналіз наявного завдання зі збереженням результату
router.post('/tasks/:id/analyze', validateId, aiLimiter, async (req, res) => {
  const task = await Task.findOne({ _id: req.params.id, owner: req.user._id })
  if (!task) throw new HttpError(404, 'Завдання не знайдено')
  const { analysis, usage, ms } = await analyzeTask(task)
  task.ai = { ...analysis, steps: analysis.steps.map((text) => ({ text, done: false })) }
  await task.save()
  res.json({ task, usage, ms })
})

// PATCH /api/ai/tasks/:id/steps/:index — позначити крок плану виконаним
router.patch('/tasks/:id/steps/:index', validateId, validateBody(stepSchema), async (req, res) => {
  const index = Number(req.params.index)
  const task = await Task.findOne({ _id: req.params.id, owner: req.user._id })
  if (!task) throw new HttpError(404, 'Завдання не знайдено')
  if (!Number.isInteger(index) || !task.ai?.steps?.[index]) throw new HttpError(404, 'Крок не знайдено')
  task.ai.steps[index].done = req.body.done
  await task.save()
  res.json(task)
})

export default router
