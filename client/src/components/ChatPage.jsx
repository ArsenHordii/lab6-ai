import { useEffect, useRef, useState } from 'react'
import { api, streamChat } from '../api.js'
import Markdown from './Markdown.jsx'

const SUGGESTIONS = [
  'Що мені зробити першим?',
  'Склади план навчання на цей тиждень',
  'Які в мене прострочені завдання і що з ними робити?',
  'Як краще підготуватися до захисту лабораторної?',
]

function Meta({ m }) {
  if (m.role !== 'model' || !m.ms) return null
  const tokens = (m.usage?.input ?? 0) + (m.usage?.output ?? 0)
  return (
    <span className="msg-meta">
      {m.model} · {(m.ms / 1000).toFixed(1)} с{tokens ? ` · ${tokens} токенів` : ''}
    </span>
  )
}

export default function ChatPage({ notify }) {
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState(null)
  const abortRef = useRef(null)
  const endRef = useRef(null)

  useEffect(() => {
    api('/ai/status').then(setStatus).catch(() => {})
    api('/ai/chat').then(setMessages).catch((e) => setError(e.message))
    return () => abortRef.current?.abort()
  }, [])

  // фігурні дужки обовʼязкові: у нових браузерах scrollIntoView повертає Promise, а ефект має повертати лише функцію
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [messages])

  async function send(text) {
    const message = text.trim()
    if (!message || busy) return
    setInput('')
    setError('')
    setBusy(true)
    const draft = { _id: 'pending', role: 'model', text: '', pending: true }
    setMessages((m) => [...m, { _id: 'tmp-user', role: 'user', text: message }, draft])
    const abort = new AbortController()
    abortRef.current = abort
    try {
      await streamChat(message, {
        signal: abort.signal,
        onEvent: (e) => {
          if (e.type === 'chunk') setMessages((m) => m.map((x) => (x._id === 'pending' ? { ...x, text: x.text + e.text } : x)))
          if (e.type === 'start') setMessages((m) => m.map((x) => (x._id === 'tmp-user' ? e.userMessage : x)))
          if (e.type === 'done') setMessages((m) => m.map((x) => (x._id === 'pending' ? e.message : x)))
          if (e.type === 'error') {
            setError(e.message)
            setMessages((m) => m.filter((x) => x._id !== 'pending'))
          }
        },
      })
    } catch (e) {
      if (e.name !== 'AbortError') {
        setError(e.message)
        setMessages((m) => m.filter((x) => x._id !== 'pending' && x._id !== 'tmp-user'))
      }
    } finally {
      setMessages((m) => m.map((x) => (x._id === 'pending' ? { ...x, _id: `stopped-${Date.now()}`, pending: false } : x)))
      setBusy(false)
    }
  }

  async function clear() {
    if (!confirm('Очистити історію чату?')) return
    await api('/ai/chat', { method: 'DELETE' })
    setMessages([])
    notify('Історію чату очищено')
  }

  return (
    <div className="chat-layout">
      <section className="panel chat">
        <header className="chat-head">
          <div>
            <h2>✨ AI-помічник з навчання</h2>
            <small className="muted">
              {status ? (status.provider === 'gemini' ? `Google Gemini · ${status.model}` : 'Тестовий режим (mock)') : '…'} · бачить ваші завдання
            </small>
          </div>
          <button className="ghost" onClick={clear} disabled={busy || !messages.length}>Очистити</button>
        </header>
        <div className="messages">
          {messages.length === 0 && (
            <div className="chat-empty">
              <p>Запитайте про свої завдання, дедлайни чи навчальні теми. Помічник враховує ваш список завдань.</p>
            </div>
          )}
          {messages.map((m) => (
            <div key={m._id} className={`msg ${m.role}`}>
              <div className="bubble">
                {m.role === 'model' ? <Markdown text={m.text} /> : <p>{m.text}</p>}
                {m.pending && <span className="typing" aria-label="AI пише">●●●</span>}
              </div>
              <Meta m={m} />
            </div>
          ))}
          <div ref={endRef} />
        </div>
        {error && <p className="alert">{error}</p>}
        <div className="suggestions">
          {SUGGESTIONS.map((s) => (
            <button key={s} className="chip" onClick={() => send(s)} disabled={busy}>{s}</button>
          ))}
        </div>
        <form
          className="chat-input"
          onSubmit={(e) => {
            e.preventDefault()
            send(input)
          }}
        >
          <textarea
            rows={2}
            maxLength={2000}
            placeholder="Напишіть повідомлення… (Enter — надіслати, Shift+Enter — новий рядок)"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                send(input)
              }
            }}
          />
          {busy ? (
            <button type="button" onClick={() => abortRef.current?.abort()}>Зупинити</button>
          ) : (
            <button className="primary" disabled={!input.trim()}>Надіслати</button>
          )}
        </form>
      </section>
    </div>
  )
}
