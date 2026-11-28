import express from 'express'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { config } from './config.js'
import { sessionMiddleware } from './session.js'
import { requestLogger } from './middleware/logger.js'
import { securityHeaders, apiLimiter } from './middleware/security.js'
import { rejectNoSqlOperators } from './middleware/sanitize.js'
import { verifyCsrf } from './middleware/csrf.js'
import { errorHandler, notFound } from './middleware/errors.js'
import { metricsMiddleware, health, snapshot } from './monitoring/metrics.js'
import authRoutes from './routes/auth.js'
import userRoutes from './routes/users.js'
import taskRoutes from './routes/tasks.js'
import aiRoutes from './routes/ai.js'

const app = express()
app.disable('x-powered-by')
if (config.trustProxy) app.set('trust proxy', 1) // Render передає запити через HTTPS-проксі

app.use(metricsMiddleware) // першим — щоб вимірювати повний час обробки
app.use(requestLogger)
app.use(securityHeaders)
app.use(express.json({ limit: '10kb' }))

// Моніторинг: health check для платформи та метрики продуктивності (агреговані, без персональних даних)
app.get('/api/health', async (_req, res) => {
  const h = await health()
  res.set('Cache-Control', 'no-store').status(h.status === 'ok' ? 200 : 503).json(h)
})
app.get('/api/metrics', async (_req, res) => {
  res.set('Cache-Control', 'no-store').json(await snapshot())
})

const api = express.Router()
api.use(apiLimiter)
api.use(rejectNoSqlOperators)
api.use(sessionMiddleware)
api.use(verifyCsrf)
api.use('/auth', authRoutes)
api.use('/users', userRoutes)
api.use('/tasks', taskRoutes)
api.use('/ai', aiRoutes)
api.use(notFound)
app.use('/api', api)

// Зібраний React-клієнт. Файли в /assets мають хеш у назві, тому кешуються браузером на рік;
// index.html — без кешу, щоб після нового деплою користувач одразу отримав свіжу версію.
const dist = fileURLToPath(new URL('../dist', import.meta.url))
if (existsSync(dist)) {
  app.use('/assets', express.static(`${dist}/assets`, { maxAge: '1y', immutable: true }))
  app.use(express.static(dist, { index: false, maxAge: 0 }))
  app.get('/{*path}', (_req, res) => res.set('Cache-Control', 'no-cache').sendFile('index.html', { root: dist }))
}

app.use(notFound)
app.use(errorHandler)

export default app
