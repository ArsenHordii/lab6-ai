import { config } from '../config.js'

// Журнал запитів. У production — структурований JSON (один рядок на запит), який зручно
// фільтрувати в Render Logs; локально — читабельний формат. Повільні запити позначаються як warn.
export function requestLogger(req, res, next) {
  res.on('finish', () => {
    if (req.originalUrl === '/api/health' && res.statusCode === 200 && config.isProd) return // не засмічуємо журнал health check-ами
    const ms = res.locals.durationMs ?? 0
    const slow = ms > config.slowRequestMs
    const level = res.statusCode >= 500 ? 'error' : slow ? 'warn' : 'info'
    if (config.logFormat === 'json') {
      console.log(JSON.stringify({ time: new Date().toISOString(), level, method: req.method, url: req.originalUrl, status: res.statusCode, ms: Math.round(ms * 10) / 10, slow: slow || undefined }))
    } else {
      const time = new Date().toLocaleTimeString('uk-UA')
      console.log(`${time}  ${req.method.padEnd(6)} ${req.originalUrl}  →  ${res.statusCode}  ${ms.toFixed(1)} ms${slow ? '  ⚠ повільний запит' : ''}`)
    }
  })
  next()
}

export function log(level, message, extra = {}) {
  if (config.logFormat === 'json') console.log(JSON.stringify({ time: new Date().toISOString(), level, message, ...extra }))
  else console.log(`[${level}] ${message}${Object.keys(extra).length ? ' ' + JSON.stringify(extra) : ''}`)
}
