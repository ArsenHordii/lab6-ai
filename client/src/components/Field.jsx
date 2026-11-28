import { useState } from 'react'

// Поле форми з підписом, підказкою та повідомленням про помилку
export function Field({ label, error, hint, children }) {
  return (
    <label className={`field ${error ? 'has-error' : ''}`}>
      <span className="field-label">{label}</span>
      {children}
      {error ? <span className="field-error">{error}</span> : hint && <span className="field-hint">{hint}</span>}
    </label>
  )
}

// Поле пароля з кнопкою «показати / сховати»
export function PasswordInput({ value, onChange, onBlur, name, autoComplete, placeholder }) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="password">
      <input
        type={visible ? 'text' : 'password'}
        name={name}
        value={value}
        onChange={onChange}
        onBlur={onBlur}
        autoComplete={autoComplete}
        placeholder={placeholder}
        maxLength={72}
      />
      <button type="button" className="ghost" onClick={() => setVisible((v) => !v)} aria-label="Показати пароль">
        {visible ? 'Сховати' : 'Показати'}
      </button>
    </div>
  )
}

const LEVELS = ['Дуже слабкий', 'Слабкий', 'Середній', 'Надійний', 'Дуже надійний']

export function StrengthMeter({ score, visible }) {
  if (!visible) return null
  return (
    <div className="strength" data-score={score}>
      <div className="strength-bar">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={i < score ? 'on' : ''} />
        ))}
      </div>
      <small>Надійність: {LEVELS[score]}</small>
    </div>
  )
}
