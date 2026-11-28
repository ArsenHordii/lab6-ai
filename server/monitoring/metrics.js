import { monitorEventLoopDelay } from 'node:perf_hooks'
import mongoose from 'mongoose'
import { config } from '../config.js'

// Збір метрик продуктивності в памʼяті процесу:
// кількість запитів, коди відповідей, час відповіді (p50/p95/p99), помилки, навантаження по хвилинах,
// памʼять, CPU, затримка event loop і час відповіді бази даних.

const startedAt = Date.now()
const WINDOW = 2000 // останні N замірів для перцентилів
const durations = []
const routes = new Map()
const timeline = new Map() // хвилина → { count, totalMs, errors }
const totals = { requests: 0, s2xx: 0, s3xx: 0, s4xx: 0, s5xx: 0, slow: 0 }

const loop = monitorEventLoopDelay({ resolution: 20 })
loop.enable()
let lastCpu = process.cpuUsage()
let lastCpuAt = process.hrtime.bigint()

function percentile(sorted, p) {
  if (!sorted.length) return 0
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)]
}
const round = (n, d = 1) => Math.round(n * 10 ** d) / 10 ** d

export function record({ method, route, status, ms }) {
  totals.requests++
  totals[`s${Math.floor(status / 100)}xx`]++
  if (ms > config.slowRequestMs) totals.slow++
  durations.push(ms)
  if (durations.length > WINDOW) durations.shift()

  const key = `${method} ${route}`
  const r = routes.get(key) || { method, route, count: 0, totalMs: 0, maxMs: 0, errors: 0, samples: [] }
  r.count++
  r.totalMs += ms
  r.maxMs = Math.max(r.maxMs, ms)
  if (status >= 500) r.errors++
  r.samples.push(ms)
  if (r.samples.length > 300) r.samples.shift()
  routes.set(key, r)

  const minute = Math.floor(Date.now() / 60000) * 60000
  const t = timeline.get(minute) || { count: 0, totalMs: 0, errors: 0 }
  t.count++
  t.totalMs += ms
  if (status >= 500) t.errors++
  timeline.set(minute, t)
  for (const k of timeline.keys()) if (k < minute - 59 * 60000) timeline.delete(k)
}

// Middleware: вимірює час обробки кожного запиту і додає заголовок Server-Timing
export function metricsMiddleware(req, res, next) {
  const start = process.hrtime.bigint()
  const elapsed = () => Number(process.hrtime.bigint() - start) / 1e6
  const writeHead = res.writeHead
  res.writeHead = function (...args) {
    if (!res.headersSent) res.setHeader('Server-Timing', `app;dur=${elapsed().toFixed(1)}`)
    return writeHead.apply(this, args)
  }
  res.on('finish', () => {
    const ms = elapsed()
    // повний шлях без query, ідентифікатори ObjectId замінюються на :id (щоб не плодити тисячі ключів)
    const path = req.originalUrl.split('?')[0].replace(/[a-f0-9]{24}/gi, ':id')
    let route = req.route ? path : req.originalUrl.startsWith('/api') ? '(не знайдено)' : '(статика)'
    if (req.route?.path === '/{*path}') route = '/ (сторінка застосунку)'
    record({ method: req.method, route, status: res.statusCode, ms })
    res.locals.durationMs = ms
  })
  next()
}

async function dbPing() {
  if (mongoose.connection.readyState !== 1) return { connected: false, pingMs: null }
  const t = process.hrtime.bigint()
  try {
    await mongoose.connection.db.admin().ping()
    return { connected: true, pingMs: round(Number(process.hrtime.bigint() - t) / 1e6) }
  } catch {
    return { connected: false, pingMs: null }
  }
}

function cpuPercent() {
  const now = process.hrtime.bigint()
  const usage = process.cpuUsage(lastCpu)
  const elapsedUs = Number(now - lastCpuAt) / 1000
  lastCpu = process.cpuUsage()
  lastCpuAt = now
  return elapsedUs > 0 ? round(((usage.user + usage.system) / elapsedUs) * 100) : 0
}

export async function health() {
  const db = await dbPing()
  return {
    status: db.connected ? 'ok' : 'degraded',
    db,
    uptimeSec: Math.round((Date.now() - startedAt) / 1000),
    version: config.version,
    time: new Date().toISOString(),
  }
}

export async function snapshot() {
  const sorted = [...durations].sort((a, b) => a - b)
  const mem = process.memoryUsage()
  const now = Math.floor(Date.now() / 60000) * 60000
  const lastMinute = timeline.get(now - 60000)?.count ?? timeline.get(now)?.count ?? 0
  const series = []
  for (let m = now - 29 * 60000; m <= now; m += 60000) {
    const t = timeline.get(m)
    series.push({ minute: new Date(m).toISOString(), count: t?.count ?? 0, avgMs: t ? round(t.totalMs / t.count) : 0, errors: t?.errors ?? 0 })
  }
  return {
    service: config.serviceName,
    env: config.env,
    version: config.version,
    instance: config.instance,
    node: process.version,
    startedAt: new Date(startedAt).toISOString(),
    uptimeSec: Math.round((Date.now() - startedAt) / 1000),
    db: await dbPing(),
    requests: {
      ...totals,
      perMinute: lastMinute,
      errorRate: totals.requests ? round((totals.s5xx / totals.requests) * 100, 2) : 0,
    },
    latencyMs: {
      samples: sorted.length,
      avg: sorted.length ? round(sorted.reduce((a, b) => a + b, 0) / sorted.length) : 0,
      p50: round(percentile(sorted, 50)),
      p95: round(percentile(sorted, 95)),
      p99: round(percentile(sorted, 99)),
      max: round(sorted.at(-1) ?? 0),
    },
    system: {
      cpuPercent: cpuPercent(),
      rssMb: round(mem.rss / 1048576),
      heapUsedMb: round(mem.heapUsed / 1048576),
      heapTotalMb: round(mem.heapTotal / 1048576),
      eventLoopLagMs: { p50: round(loop.percentile(50) / 1e6), p99: round(loop.percentile(99) / 1e6) },
    },
    routes: [...routes.values()]
      .map((r) => {
        const s = [...r.samples].sort((a, b) => a - b)
        return { method: r.method, route: r.route, count: r.count, avgMs: round(r.totalMs / r.count), p95Ms: round(percentile(s, 95)), maxMs: round(r.maxMs), errors: r.errors }
      })
      .sort((a, b) => b.count - a.count)
      .slice(0, 15),
    timeline: series,
    ai: aiSnapshot({ provider: config.ai.provider, model: config.ai.provider === 'gemini' ? config.ai.model : 'mock' }),
    thresholds: { slowRequestMs: config.slowRequestMs },
  }
}

// ── Метрики звернень до AI-сервісу ──────────────────────────────────────────────
const ai = { calls: 0, errors: 0, tokensIn: 0, tokensOut: 0, durations: [], byOp: {} }

export function recordAi({ op, ms, ok, usage }) {
  ai.calls++
  if (!ok) ai.errors++
  ai.tokensIn += usage?.input ?? 0
  ai.tokensOut += usage?.output ?? 0
  if (ok) {
    ai.durations.push(ms)
    if (ai.durations.length > 500) ai.durations.shift()
  }
  const o = (ai.byOp[op] ||= { calls: 0, errors: 0, totalMs: 0 })
  o.calls++
  if (!ok) o.errors++
  else o.totalMs += ms
}

export function aiSnapshot(info) {
  const s = [...ai.durations].sort((a, b) => a - b)
  return {
    ...info,
    calls: ai.calls,
    errors: ai.errors,
    tokensIn: ai.tokensIn,
    tokensOut: ai.tokensOut,
    latencyMs: { p50: round(percentile(s, 50)), p95: round(percentile(s, 95)), max: round(s.at(-1) ?? 0) },
    byOp: Object.fromEntries(
      Object.entries(ai.byOp).map(([k, v]) => [k, { calls: v.calls, errors: v.errors, avgMs: v.calls - v.errors ? round(v.totalMs / (v.calls - v.errors)) : 0 }]),
    ),
  }
}
