import { useEffect, useState } from 'react'

// Сторінка моніторингу /status: метрики продуктивності сервісу з автооновленням кожні 5 секунд
const fmtUptime = (s) => {
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  return d ? `${d} д ${h} год` : h ? `${h} год ${m} хв` : `${m} хв ${s % 60} с`
}

function Card({ label, value, unit, hint, tone }) {
  return (
    <div className={`metric ${tone || ''}`}>
      <span className="metric-label">{label}</span>
      <b>
        {value}
        {unit && <small> {unit}</small>}
      </b>
      {hint && <span className="metric-hint">{hint}</span>}
    </div>
  )
}

// Стовпчикова діаграма запитів за хвилину + лінія середнього часу відповіді (SVG без бібліотек)
function Timeline({ data }) {
  const W = 760
  const H = 180
  const pad = { l: 36, r: 40, t: 12, b: 24 }
  const maxCount = Math.max(5, ...data.map((d) => d.count))
  const maxMs = Math.max(10, ...data.map((d) => d.avgMs))
  const bw = (W - pad.l - pad.r) / data.length
  const y = (v) => pad.t + (H - pad.t - pad.b) * (1 - v / maxCount)
  const y2 = (v) => pad.t + (H - pad.t - pad.b) * (1 - v / maxMs)
  const line = data.map((d, i) => `${pad.l + bw * i + bw / 2},${y2(d.avgMs)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="timeline" role="img" aria-label="Запити за хвилину">
      {[0, 0.5, 1].map((f) => (
        <g key={f}>
          <line x1={pad.l} x2={W - pad.r} y1={y(maxCount * f)} y2={y(maxCount * f)} className="grid" />
          <text x={pad.l - 6} y={y(maxCount * f) + 4} textAnchor="end">{Math.round(maxCount * f)}</text>
          <text x={W - pad.r + 6} y={y2(maxMs * f) + 4}>{Math.round(maxMs * f)} мс</text>
        </g>
      ))}
      {data.map((d, i) => (
        <rect key={d.minute} x={pad.l + bw * i + 2} y={y(d.count)} width={bw - 4} height={H - pad.b - y(d.count)} rx="3" className={d.errors ? 'bar err' : 'bar'}>
          <title>{`${new Date(d.minute).toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' })}: ${d.count} запитів, ${d.avgMs} мс`}</title>
        </rect>
      ))}
      <polyline points={line} className="avg-line" />
      {data
        .filter((_, i) => i % 5 === 0 || i === data.length - 1)
        .map((d) => {
          const i = data.indexOf(d)
          return (
            <text key={d.minute} x={pad.l + bw * i + bw / 2} y={H - 6} textAnchor="middle">
              {new Date(d.minute).toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' })}
            </text>
          )
        })}
    </svg>
  )
}

export default function StatusPage() {
  const [m, setM] = useState(null)
  const [error, setError] = useState('')
  const [updated, setUpdated] = useState(null)

  useEffect(() => {
    let alive = true
    async function load() {
      try {
        const res = await fetch('/api/metrics', { headers: { Accept: 'application/json' } })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const data = await res.json()
        if (alive) {
          setM(data)
          setError('')
          setUpdated(new Date())
        }
      } catch (e) {
        if (alive) setError(`Сервіс недоступний: ${e.message}`)
      }
    }
    load()
    const t = setInterval(load, 5000)
    return () => {
      alive = false
      clearInterval(t)
    }
  }, [])

  if (!m) return <p className="placeholder">{error || 'Завантаження метрик…'}</p>
  const ok = m.db.connected && !error
  return (
    <div className="app status-page">
      <header className="top">
        <div className="brand">
          <span className="logo">ST</span>
          <div>
            <h1>Моніторинг сервісу</h1>
            <p>
              {m.service} · {m.env} · версія <code>{m.version}</code> · Node.js {m.node}
            </p>
          </div>
        </div>
        <div className="status-badge-wrap">
          <span className={`status-badge ${ok ? 'up' : 'down'}`}>{ok ? '● Працює' : '● Проблеми'}</span>
          <small className="muted">оновлено {updated?.toLocaleTimeString('uk-UA')}</small>
        </div>
      </header>
      {error && <p className="alert">{error}</p>}

      <section className="metrics">
        <Card label="Час роботи" value={fmtUptime(m.uptimeSec)} hint={`з ${new Date(m.startedAt).toLocaleString('uk-UA')}`} />
        <Card label="Запитів усього" value={m.requests.requests} hint={`${m.requests.perMinute} за останню хвилину`} />
        <Card label="Медіана (p50)" value={m.latencyMs.p50} unit="мс" hint={`середнє ${m.latencyMs.avg} мс`} />
        <Card label="p95 / p99" value={`${m.latencyMs.p95} / ${m.latencyMs.p99}`} unit="мс" hint={`максимум ${m.latencyMs.max} мс`} tone={m.latencyMs.p95 > m.thresholds.slowRequestMs ? 'warn' : ''} />
        <Card label="Помилки 5xx" value={`${m.requests.errorRate}%`} hint={`4xx: ${m.requests.s4xx} · повільних: ${m.requests.slow}`} tone={m.requests.s5xx ? 'bad' : 'good'} />
        <Card label="MongoDB" value={m.db.connected ? m.db.pingMs : '—'} unit={m.db.connected ? 'мс ping' : ''} hint={m.db.connected ? 'підключено' : 'немає зʼєднання'} tone={m.db.connected ? 'good' : 'bad'} />
        <Card label="Памʼять (RSS)" value={m.system.rssMb} unit="МБ" hint={`heap ${m.system.heapUsedMb} / ${m.system.heapTotalMb} МБ`} />
        <Card label="CPU / event loop" value={`${m.system.cpuPercent}%`} hint={`затримка циклу p99 ${m.system.eventLoopLagMs.p99} мс`} />
      </section>

      <section className="panel">
        <h2>Запити за хвилину і середній час відповіді (30 хв)</h2>
        <Timeline data={m.timeline} />
        <div className="legend">
          <span><i className="sw bar" /> кількість запитів</span>
          <span><i className="sw line" /> середній час відповіді</span>
          <span><i className="sw err" /> хвилини з помилками 5xx</span>
        </div>
      </section>

      {m.ai && (
        <section className="panel">
          <h2>✨ AI-сервіс ({m.ai.provider === 'gemini' ? `Google Gemini · ${m.ai.model}` : 'mock'})</h2>
          <div className="metrics ai-metrics">
            <Card label="AI-запитів" value={m.ai.calls} hint={`помилок: ${m.ai.errors}`} tone={m.ai.errors ? 'warn' : ''} />
            <Card label="Час відповіді AI (p50)" value={(m.ai.latencyMs.p50 / 1000).toFixed(1)} unit="с" hint={`p95 ${(m.ai.latencyMs.p95 / 1000).toFixed(1)} с`} />
            <Card label="Токени (вхід / вихід)" value={`${m.ai.tokensIn} / ${m.ai.tokensOut}`} />
            <Card
              label="За операціями"
              value={Object.keys(m.ai.byOp).length}
              hint={Object.entries(m.ai.byOp).map(([k, v]) => `${k}: ${v.calls} (≈${(v.avgMs / 1000).toFixed(1)} с)`).join(' · ') || '—'}
            />
          </div>
        </section>
      )}

      <section className="panel">
        <h2>Маршрути</h2>
        <table className="storage routes">
          <thead>
            <tr><th>Метод</th><th>Маршрут</th><th>Запитів</th><th>Середнє, мс</th><th>p95, мс</th><th>Макс., мс</th><th>5xx</th></tr>
          </thead>
          <tbody>
            {m.routes.map((r) => (
              <tr key={r.method + r.route}>
                <td><code>{r.method}</code></td>
                <td>{r.route}</td>
                <td>{r.count}</td>
                <td>{r.avgMs}</td>
                <td className={r.p95Ms > m.thresholds.slowRequestMs ? 'warn-text' : ''}>{r.p95Ms}</td>
                <td>{r.maxMs}</td>
                <td>{r.errors}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <p className="muted small-note">
        Дані: <code>GET /api/metrics</code> (агреговані, без персональних даних) · перевірка стану для платформи: <code>GET /api/health</code> ·{' '}
        <a href="/">до застосунку</a>
      </p>
    </div>
  )
}
