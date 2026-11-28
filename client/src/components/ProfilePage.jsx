import { useEffect, useState } from 'react'
import { api } from '../api.js'
import { dumpStorage, local, session } from '../storage.js'
import { useForm } from '../useForm.js'
import { validateProfile, validatePasswordChange, passwordStrength } from '../validation.js'
import { Field, PasswordInput, StrengthMeter } from './Field.jsx'

function ProfileForm({ user, onUpdated, notify }) {
  const f = useForm({ name: user.name, group: user.group, about: user.about }, validateProfile)
  async function submit(e) {
    e.preventDefault()
    if (!f.check()) return
    try {
      const { user: updated } = await api('/users/me', { method: 'PATCH', body: f.values })
      onUpdated(updated)
      notify('Профіль збережено')
    } catch (err) {
      f.setErrors(err.fieldErrors ?? {})
      notify(err.message)
    }
  }
  return (
    <form className="panel" onSubmit={submit} noValidate>
      <h2>Профіль</h2>
      <Field label="Email" hint="Email використовується для входу і не змінюється">
        <input value={user.email} disabled />
      </Field>
      <div className="row">
        <Field label="Імʼя та прізвище" error={f.error('name')}>
          <input maxLength={60} {...f.field('name')} />
        </Field>
        <Field label="Група" error={f.error('group')}>
          <input maxLength={20} {...f.field('group')} />
        </Field>
      </div>
      <Field label="Про себе" error={f.error('about')} hint={`${f.values.about.length}/500`}>
        <textarea rows={3} maxLength={500} {...f.field('about')} />
      </Field>
      <div className="form-actions">
        <button className="primary">Зберегти профіль</button>
      </div>
    </form>
  )
}

function PasswordForm({ notify }) {
  const empty = { currentPassword: '', newPassword: '', confirmPassword: '' }
  const f = useForm(empty, validatePasswordChange)
  async function submit(e) {
    e.preventDefault()
    if (!f.check()) return
    try {
      const r = await api('/users/me/password', { method: 'PATCH', body: f.values })
      f.setValues(empty)
      notify(`Пароль змінено. Завершено інших сесій: ${r.closedSessions}`)
    } catch (err) {
      f.setErrors(err.fieldErrors ?? {})
    }
  }
  return (
    <form className="panel" onSubmit={submit} noValidate>
      <h2>Зміна пароля</h2>
      <Field label="Поточний пароль" error={f.error('currentPassword') || f.errors.currentPassword}>
        <PasswordInput autoComplete="current-password" {...f.field('currentPassword')} />
      </Field>
      <Field label="Новий пароль" error={f.error('newPassword')}>
        <PasswordInput autoComplete="new-password" {...f.field('newPassword')} />
      </Field>
      <StrengthMeter score={passwordStrength(f.values.newPassword)} visible={f.values.newPassword.length > 0} />
      <Field label="Підтвердження нового пароля" error={f.error('confirmPassword')}>
        <PasswordInput autoComplete="new-password" {...f.field('confirmPassword')} />
      </Field>
      <div className="form-actions">
        <button className="primary">Змінити пароль</button>
      </div>
    </form>
  )
}

function SessionPanel({ info }) {
  const [items, setItems] = useState(dumpStorage)
  const refresh = () => setItems(dumpStorage())
  return (
    <section className="panel">
      <h2>Сесія та дані в браузері</h2>
      <dl className="kv">
        <dt>Сесія діє до</dt>
        <dd>{info ? new Date(info.expiresAt).toLocaleString('uk-UA') : '…'}</dd>
        <dt>Активних сесій</dt>
        <dd>{info?.activeSessions ?? '…'}</dd>
        <dt>document.cookie</dt>
        <dd><code>{JSON.stringify(document.cookie)}</code> — cookie сесії має прапорець HttpOnly і недоступна для JavaScript</dd>
      </dl>
      <h3>localStorage / sessionStorage</h3>
      <table className="storage">
        <thead>
          <tr><th>Сховище</th><th>Ключ</th><th>Значення</th></tr>
        </thead>
        <tbody>
          {items.length === 0 && (
            <tr><td colSpan={3} className="muted">порожньо</td></tr>
          )}
          {items.map((i) => (
            <tr key={i.type + i.key}>
              <td>{i.type}</td>
              <td><code>{i.key}</code></td>
              <td><code>{i.value.length > 70 ? i.value.slice(0, 70) + '…' : i.value}</code></td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="form-actions">
        <small className="muted">Паролі й токени в сховищах браузера не зберігаються</small>
        <button
          type="button"
          className="ghost"
          onClick={() => {
            ;['rememberEmail', 'filters', 'taskDraft'].forEach(local.remove)
            session.remove('authTab')
            refresh()
          }}
        >
          Очистити
        </button>
        <button type="button" className="ghost" onClick={refresh}>Оновити</button>
      </div>
    </section>
  )
}

function DangerZone({ onDeleted }) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  async function submit(e) {
    e.preventDefault()
    if (!confirm('Акаунт і всі завдання буде видалено безповоротно. Продовжити?')) return
    try {
      await api('/users/me', { method: 'DELETE', body: { password } })
      onDeleted()
    } catch (err) {
      setError(err.fieldErrors?.password || err.message)
    }
  }
  return (
    <form className="panel danger-zone" onSubmit={submit}>
      <h2>Видалення акаунта</h2>
      <p className="muted">Усі ваші дані буде видалено з бази. Для підтвердження введіть пароль.</p>
      <Field label="Пароль" error={error}>
        <PasswordInput name="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
      </Field>
      <div className="form-actions">
        <button className="danger" disabled={!password}>Видалити акаунт</button>
      </div>
    </form>
  )
}

export default function ProfilePage({ user, onUpdated, onDeleted, notify }) {
  const [info, setInfo] = useState(null)
  useEffect(() => {
    api('/auth/me').then((r) => setInfo(r.session)).catch(() => {})
  }, [])
  return (
    <div className="profile-layout">
      <div className="col">
        <ProfileForm user={user} onUpdated={onUpdated} notify={notify} />
        <PasswordForm notify={notify} />
      </div>
      <div className="col">
        <SessionPanel info={info} />
        <DangerZone onDeleted={onDeleted} />
      </div>
    </div>
  )
}
