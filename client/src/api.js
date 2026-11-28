// HTTP-клієнт: cookie сесії браузер додає сам (same-origin),
// а для запитів, що змінюють дані, додаємо заголовок X-CSRF-Token.
let csrfToken = null
let onUnauthorized = () => {}

export const setUnauthorizedHandler = (fn) => (onUnauthorized = fn)

export async function getCsrfToken() {
  if (!csrfToken) {
    const res = await fetch('/api/auth/csrf', { credentials: 'same-origin' })
    csrfToken = (await res.json()).csrfToken
  }
  return csrfToken
}

export class ApiError extends Error {
  constructor(status, message, details = []) {
    super(message)
    this.status = status
    this.details = details
  }
  // перетворення [{field, message}] у { field: message } для показу під полями форми
  get fieldErrors() {
    return Object.fromEntries(this.details.map((d) => [d.field, d.message]))
  }
}

export async function api(path, { method = 'GET', body } = {}) {
  const headers = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (method !== 'GET') headers['X-CSRF-Token'] = await getCsrfToken()

  const res = await fetch(`/api${path}`, {
    method,
    headers,
    credentials: 'same-origin',
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (res.status === 204) return null
  const data = await res.json().catch(() => ({}))

  if (!res.ok) {
    const err = new ApiError(res.status, data.error?.message || `Помилка ${res.status}`, data.error?.details)
    if (res.status === 403) csrfToken = null // токен застарів — отримаємо новий
    if (res.status === 401 && !path.startsWith('/auth/login')) onUnauthorized()
    throw err
  }
  if (data.csrfToken) csrfToken = data.csrfToken // після входу сервер видає новий токен
  return data
}

export const resetCsrf = () => (csrfToken = null)

// Потоковий запит до AI-чату: читаємо Server-Sent Events з тіла відповіді fetch
export async function streamChat(message, { onEvent, signal }) {
  const res = await fetch('/api/ai/chat', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': await getCsrfToken() },
    body: JSON.stringify({ message }),
    signal,
  })
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    if (res.status === 403) csrfToken = null
    if (res.status === 401) onUnauthorized()
    throw new ApiError(res.status, data.error?.message || `Помилка ${res.status}`, data.error?.details)
  }
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    let i
    while ((i = buffer.indexOf('\n\n')) >= 0) {
      const line = buffer.slice(0, i).trim()
      buffer = buffer.slice(i + 2)
      if (line.startsWith('data:')) onEvent(JSON.parse(line.slice(5)))
    }
  }
}
