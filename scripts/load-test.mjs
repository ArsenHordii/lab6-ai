// Навантажувальне тестування: node scripts/load-test.mjs [baseUrl] [секунд] [зʼєднань]
// За замовчуванням — локальний сервер. Перевіряються лише публічні маршрути без запису в базу.
import autocannon from 'autocannon'
import { mkdirSync, writeFileSync } from 'node:fs'

const base = (process.argv[2] || process.env.BASE_URL || 'http://localhost:3006').replace(/\/$/, '')
const duration = Number(process.argv[3]) || 15
const connections = Number(process.argv[4]) || 10

const targets = [
  { name: 'Головна сторінка (статика)', path: '/' },
  { name: 'Health check (Express + ping MongoDB)', path: '/api/health' },
]

const run = (url) =>
  new Promise((resolve, reject) => autocannon({ url, duration, connections, timeout: 30 }, (e, r) => (e ? reject(e) : resolve(r))))

console.log(`Навантажувальний тест ${base}: ${connections} одночасних зʼєднань, ${duration} с на маршрут\n`)
const results = []
const rows = []
for (const t of targets) {
  process.stdout.write(`→ ${t.name} (GET ${t.path}) … `)
  const r = await run(base + t.path)
  const row = {
    маршрут: `GET ${t.path}`,
    'запитів/с': Math.round(r.requests.average),
    'усього': r.requests.total,
    'p50, мс': r.latency.p50,
    'p90, мс': r.latency.p90,
    'p99, мс': r.latency.p99,
    'макс., мс': r.latency.max,
    'помилки': r.errors + r.timeouts,
    'не 2xx': r.non2xx,
  }
  results.push({ ...t, raw: { requests: r.requests, latency: r.latency, throughput: r.throughput, errors: r.errors, timeouts: r.timeouts, non2xx: r.non2xx } })
  rows.push(row)
  console.log('готово')
}
console.log()
console.table(rows)

mkdirSync('reports', { recursive: true })
writeFileSync('reports/load-test.json', JSON.stringify({ base, duration, connections, date: new Date().toISOString(), results }, null, 2))
console.log('Результати збережено в reports/load-test.json')
