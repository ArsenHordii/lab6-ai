import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { local } from '../storage.js'
import { STATUSES, PRIORITIES, nextStatus, statusLabel } from '../constants.js'
import TaskForm from './TaskForm.jsx'
import AiAnalysis from './AiAnalysis.jsx'

const fmt = (d) => new Date(d).toLocaleDateString('uk-UA', { day: 'numeric', month: 'short' })

export default function TasksPage({ notify }) {
  const [tasks, setTasks] = useState([])
  const [stats, setStats] = useState(null)
  // фільтри запамʼятовуються в localStorage
  const [filters, setFilters] = useState(() => local.get('filters', { status: '', q: '' }))
  const [loading, setLoading] = useState(true)
  const [open, setOpen] = useState(null) // id завдання з розгорнутим AI-планом
  const [analyzingId, setAnalyzingId] = useState(null)

  useEffect(() => {
    local.set('filters', filters)
  }, [filters])

  async function load() {
    const params = new URLSearchParams(Object.entries(filters).filter(([, v]) => v))
    const [list, s] = await Promise.all([api(`/tasks?${params}`), api('/tasks/stats')])
    setTasks(list)
    setStats(s)
    setLoading(false)
  }

  useEffect(() => {
    const t = setTimeout(() => load().catch((e) => notify(e.message)), 200)
    return () => clearTimeout(t)
  }, [filters]) // eslint-disable-line react-hooks/exhaustive-deps

  async function toggle(task) {
    await api(`/tasks/${task._id}`, { method: 'PATCH', body: { status: nextStatus[task.status] } })
    load()
  }

  async function analyzeExisting(task) {
    setAnalyzingId(task._id)
    try {
      await api(`/ai/tasks/${task._id}/analyze`, { method: 'POST' })
      setOpen(task._id)
      await load()
    } catch (e) {
      notify(e.message)
    } finally {
      setAnalyzingId(null)
    }
  }

  async function toggleStep(task, index, done) {
    const updated = await api(`/ai/tasks/${task._id}/steps/${index}`, { method: 'PATCH', body: { done } })
    setTasks((list) => list.map((t) => (t._id === updated._id ? updated : t)))
  }

  async function remove(task) {
    if (!confirm(`Видалити «${task.title}»?`)) return
    await api(`/tasks/${task._id}`, { method: 'DELETE' })
    notify('Завдання видалено')
    load()
  }

  return (
    <div className="tasks-layout">
      <section>
        {stats && (
          <div className="stats">
            <div><b>{stats.total}</b><span>усього</span></div>
            <div className="amber"><b>{stats.in_progress}</b><span>в процесі</span></div>
            <div className="green"><b>{stats.done}</b><span>виконано</span></div>
            <div className="red"><b>{stats.overdue}</b><span>прострочено</span></div>
          </div>
        )}
        <div className="filters">
          <input
            type="search"
            placeholder="Пошук за назвою…"
            maxLength={100}
            value={filters.q}
            onChange={(e) => setFilters({ ...filters, q: e.target.value })}
          />
          <select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
            <option value="">Усі статуси</option>
            {STATUSES.map((s) => (
              <option key={s.id} value={s.id}>{s.label}</option>
            ))}
          </select>
        </div>
        {loading ? (
          <p className="placeholder">Завантаження…</p>
        ) : tasks.length === 0 ? (
          <p className="placeholder">Завдань не знайдено. Додайте перше завдання у формі праворуч.</p>
        ) : (
          <ul className="task-list">
            {tasks.map((t) => {
              const overdue = t.status !== 'done' && new Date(t.deadline) < new Date()
              return (
                <li key={t._id} className={`task ${t.status === 'done' ? 'done' : ''} ${overdue ? 'overdue' : ''}`}>
                  <div className="task-main">
                    <span className="subject">{t.subject}</span>
                    {/* React екранує текст — HTML/скрипти з даних користувача не виконуються (захист від XSS) */}
                    <h3>{t.title}</h3>
                    {t.description && <p>{t.description}</p>}
                    {t.ai && (
                      <button className="link ai-toggle" onClick={() => setOpen(open === t._id ? null : t._id)}>
                        ✨ План: {t.ai.steps.filter((s) => s.done).length}/{t.ai.steps.length} кроків · ≈ {t.ai.estimatedHours} год {open === t._id ? '▴' : '▾'}
                      </button>
                    )}
                    {t.ai && open === t._id && <AiAnalysis a={t.ai} compact onToggleStep={(i, d) => toggleStep(t, i, d)} />}
                  </div>
                  <div className="task-side">
                    <span className="priority" style={{ color: PRIORITIES[t.priority].color }}>● {PRIORITIES[t.priority].label}</span>
                    <span className={`due ${overdue ? 'late' : ''}`}>до {fmt(t.deadline)}</span>
                    <div className="task-actions">
                      <button className={`status s-${t.status}`} onClick={() => toggle(t)}>{statusLabel(t.status)}</button>
                      {!t.ai && (
                        <button className="ghost" onClick={() => analyzeExisting(t)} disabled={analyzingId === t._id} title="Проаналізувати з AI">
                          {analyzingId === t._id ? '…' : '✨'}
                        </button>
                      )}
                      <button className="ghost danger" onClick={() => remove(t)} aria-label="Видалити">✕</button>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>
      <TaskForm
        onCreated={(t) => {
          notify(`Завдання «${t.title}» додано`)
          load()
        }}
      />
    </div>
  )
}
