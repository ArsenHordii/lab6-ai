// Валідація на клієнті — для зручності користувача (миттєві підказки).
// Ті самі правила повторно перевіряються на сервері, бо клієнтській перевірці довіряти не можна.

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export function checkPassword(p) {
  if (!p) return 'Пароль обовʼязковий'
  if (p.length < 8) return 'Пароль — щонайменше 8 символів'
  if (p.length > 72) return 'Пароль — не більше 72 символів'
  if (!/\p{L}/u.test(p)) return 'Пароль має містити літеру'
  if (!/\d/.test(p)) return 'Пароль має містити цифру'
  return null
}

// Оцінка надійності пароля 0–4 для індикатора
export function passwordStrength(p = '') {
  let score = 0
  if (p.length >= 8) score++
  if (p.length >= 12) score++
  if (/\p{Lu}/u.test(p) && /\p{Ll}/u.test(p)) score++
  if (/\d/.test(p) && /[^\p{L}\d]/u.test(p)) score++
  return Math.min(score, 4)
}

export function validateRegister(f) {
  const e = {}
  if (f.name.trim().length < 2) e.name = 'Імʼя — щонайменше 2 символи'
  else if (f.name.trim().length > 60) e.name = 'Імʼя — не більше 60 символів'
  if (!EMAIL_RE.test(f.email.trim())) e.email = 'Некоректний email'
  if (f.group && !/^[\p{L}\d\- ]{0,20}$/u.test(f.group)) e.group = 'Група: лише літери, цифри та дефіс'
  const pe = checkPassword(f.password)
  if (pe) e.password = pe
  if (f.confirmPassword !== f.password) e.confirmPassword = 'Паролі не збігаються'
  if (!f.agree) e.agree = 'Потрібна згода на обробку персональних даних'
  return e
}

export function validateLogin(f) {
  const e = {}
  if (!EMAIL_RE.test(f.email.trim())) e.email = 'Некоректний email'
  if (!f.password) e.password = 'Пароль обовʼязковий'
  return e
}

export function validateProfile(f) {
  const e = {}
  if (f.name.trim().length < 2) e.name = 'Імʼя — щонайменше 2 символи'
  if (f.group && !/^[\p{L}\d\- ]{0,20}$/u.test(f.group)) e.group = 'Група: лише літери, цифри та дефіс'
  if (f.about.length > 500) e.about = 'Не більше 500 символів'
  return e
}

export function validatePasswordChange(f) {
  const e = {}
  if (!f.currentPassword) e.currentPassword = 'Вкажіть поточний пароль'
  const pe = checkPassword(f.newPassword)
  if (pe) e.newPassword = pe
  else if (f.newPassword === f.currentPassword) e.newPassword = 'Новий пароль має відрізнятися від поточного'
  if (f.confirmPassword !== f.newPassword) e.confirmPassword = 'Паролі не збігаються'
  return e
}

export function validateTask(f) {
  const e = {}
  if (f.title.trim().length < 3) e.title = 'Назва — щонайменше 3 символи'
  if (f.title.trim().length > 120) e.title = 'Назва — не більше 120 символів'
  if (!f.subject.trim()) e.subject = 'Оберіть дисципліну'
  if (!f.deadline) e.deadline = 'Вкажіть дедлайн'
  if (f.description.length > 1000) e.description = 'Опис — не більше 1000 символів'
  return e
}
