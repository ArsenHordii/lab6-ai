import { useEffect, useState } from 'react'
import { api, resetCsrf, setUnauthorizedHandler } from './api.js'
import { clearUserData, local } from './storage.js'
import AuthPage from './components/AuthPage.jsx'
import TasksPage from './components/TasksPage.jsx'
import ProfilePage from './components/ProfilePage.jsx'
import ChatPage from './components/ChatPage.jsx'

export default function App() {
  const [user, setUser] = useState(undefined) // undefined — перевіряємо сесію, null — не увійшов
  const [page, setPage] = useState('tasks')
  const [notice, setNotice] = useState('')
  const [toast, setToast] = useState('')
  // тема інтерфейсу зберігається в localStorage
  const [theme, setTheme] = useState(() => local.get('theme', 'light'))

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    local.set('theme', theme)
  }, [theme])

  // при відкритті сторінки перевіряємо, чи є активна серверна сесія
  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser((u) => {
        if (u) setNotice('Сесія завершилась. Увійдіть знову.')
        return null
      })
    })
    api('/auth/me')
      .then((r) => setUser(r.user))
      .catch(() => setUser(null))
  }, [])

  const notify = (text) => {
    setToast(text)
    setTimeout(() => setToast(''), 3000)
  }

  async function logout() {
    await api('/auth/logout', { method: 'POST' }).catch(() => {})
    clearUserData()
    resetCsrf()
    setUser(null)
    setNotice('Ви вийшли з системи')
  }

  if (user === undefined) return <p className="placeholder">Перевірка сесії…</p>
  if (!user) {
    return (
      <AuthPage
        notice={notice}
        onAuth={(u) => {
          setNotice('')
          setPage('tasks')
          setUser(u)
        }}
      />
    )
  }

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <span className="logo">ST</span>
          <h1>Study Tracker</h1>
        </div>
        <nav className="segmented">
          <button className={page === 'tasks' ? 'active' : ''} onClick={() => setPage('tasks')}>Мої завдання</button>
          <button className={page === 'chat' ? 'active' : ''} onClick={() => setPage('chat')}>✨ AI-помічник</button>
          <button className={page === 'profile' ? 'active' : ''} onClick={() => setPage('profile')}>Профіль</button>
        </nav>
        <div className="user">
          <button className="ghost" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')} title="Тема">
            {theme === 'light' ? '🌙' : '☀️'}
          </button>
          <span>
            <b>{user.name}</b>
            <small>{user.group || user.email}</small>
          </span>
          <button onClick={logout}>Вийти</button>
        </div>
      </header>
      {page === 'tasks' ? (
        <TasksPage notify={notify} />
      ) : page === 'chat' ? (
        <ChatPage notify={notify} />
      ) : (
        <ProfilePage
          user={user}
          notify={notify}
          onUpdated={setUser}
          onDeleted={() => {
            clearUserData()
            local.remove('rememberEmail')
            resetCsrf()
            setUser(null)
            setNotice('Акаунт видалено')
          }}
        />
      )}
      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}
