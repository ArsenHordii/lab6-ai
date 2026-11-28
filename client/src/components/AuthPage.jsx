import { useState } from 'react'
import { api } from '../api.js'
import { local, session } from '../storage.js'
import { useForm } from '../useForm.js'
import { validateLogin, validateRegister, passwordStrength } from '../validation.js'
import { Field, PasswordInput, StrengthMeter } from './Field.jsx'

function LoginForm({ onAuth }) {
  // запамʼятовуємо лише email (не пароль!) у localStorage
  const remembered = local.get('rememberEmail', '')
  const f = useForm({ email: remembered, password: '', remember: Boolean(remembered) }, validateLogin)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setMessage('')
    if (!f.check()) return
    setBusy(true)
    try {
      const { user } = await api('/auth/login', { method: 'POST', body: { email: f.values.email, password: f.values.password } })
      local.set('rememberEmail', f.values.remember ? f.values.email.trim().toLowerCase() : null)
      onAuth(user)
    } catch (err) {
      setMessage(err.message)
      f.setValues((v) => ({ ...v, password: '' }))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <Field label="Email" error={f.error('email')}>
        <input type="email" autoComplete="username" placeholder="student@example.com" {...f.field('email')} />
      </Field>
      <Field label="Пароль" error={f.error('password')}>
        <PasswordInput autoComplete="current-password" placeholder="••••••••" {...f.field('password')} />
      </Field>
      <label className="check">
        <input type="checkbox" name="remember" checked={f.values.remember} onChange={f.onChange} />
        Запамʼятати мій email на цьому пристрої
      </label>
      {message && <p className="alert">{message}</p>}
      <button className="primary wide" disabled={busy}>{busy ? 'Вхід…' : 'Увійти'}</button>
    </form>
  )
}

function RegisterForm({ onAuth }) {
  const f = useForm({ name: '', email: '', group: '', password: '', confirmPassword: '', agree: false }, validateRegister)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setMessage('')
    if (!f.check()) return
    setBusy(true)
    try {
      const { user } = await api('/auth/register', { method: 'POST', body: f.values })
      onAuth(user)
    } catch (err) {
      // помилки валідації з сервера показуємо під відповідними полями
      f.setErrors(err.fieldErrors ?? {})
      setMessage(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <Field label="Імʼя та прізвище" error={f.error('name') || f.errors.name}>
        <input autoComplete="name" maxLength={60} placeholder="Іван Петренко" {...f.field('name')} />
      </Field>
      <div className="row">
        <Field label="Email" error={f.error('email') || f.errors.email}>
          <input type="email" autoComplete="email" placeholder="student@example.com" {...f.field('email')} />
        </Field>
        <Field label="Група" error={f.error('group')} hint="Необовʼязково">
          <input maxLength={20} placeholder="ІП-23-2" {...f.field('group')} />
        </Field>
      </div>
      <Field label="Пароль" error={f.error('password') || f.errors.password} hint="Щонайменше 8 символів, літера й цифра">
        <PasswordInput autoComplete="new-password" {...f.field('password')} />
      </Field>
      <StrengthMeter score={passwordStrength(f.values.password)} visible={f.values.password.length > 0} />
      <Field label="Підтвердження пароля" error={f.error('confirmPassword')}>
        <PasswordInput autoComplete="new-password" {...f.field('confirmPassword')} />
      </Field>
      <label className={`check ${f.error('agree') ? 'has-error' : ''}`}>
        <input type="checkbox" name="agree" checked={f.values.agree} onChange={f.onChange} onBlur={f.onBlur} />
        Погоджуюсь на обробку персональних даних
      </label>
      {f.error('agree') && <span className="field-error">{f.error('agree')}</span>}
      {message && <p className="alert">{message}</p>}
      <button className="primary wide" disabled={busy}>{busy ? 'Реєстрація…' : 'Зареєструватися'}</button>
    </form>
  )
}

export default function AuthPage({ onAuth, notice }) {
  // активна вкладка зберігається в sessionStorage — лише в межах поточної вкладки браузера
  const [tab, setTab] = useState(() => session.get('authTab', 'login'))
  const choose = (t) => {
    setTab(t)
    session.set('authTab', t)
  }
  return (
    <main className="auth">
      <section className="auth-card">
        <div className="brand">
          <span className="logo">ST</span>
          <div>
            <h1>Study Tracker</h1>
            <p>Особистий кабінет студента</p>
          </div>
        </div>
        <div className="segmented">
          <button className={tab === 'login' ? 'active' : ''} onClick={() => choose('login')}>Вхід</button>
          <button className={tab === 'register' ? 'active' : ''} onClick={() => choose('register')}>Реєстрація</button>
        </div>
        {notice && <p className="notice">{notice}</p>}
        {tab === 'login' ? <LoginForm onAuth={onAuth} /> : <RegisterForm onAuth={onAuth} />}
        <p className="secure-note">🔒 Пароль передається лише на сервер і зберігається у вигляді bcrypt-хешу</p>
        <p className="secure-note"><a href="/status">Стан сервісу</a></p>
      </section>
    </main>
  )
}
