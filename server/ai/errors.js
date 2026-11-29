import { HttpError } from '../middleware/errors.js'

// Помилки AI-сервісу перетворюються на зрозумілі відповіді клієнту.
// Текст помилки провайдера та ключ API назовні не передаються.
export class AiError extends HttpError {}

export function fromProviderStatus(status) {
  const err = mapStatus(status)
  err.providerStatus = status // початковий статус від Gemini — для вибору запасної моделі
  return err
}

function mapStatus(status) {
  if (status === 429) return new AiError(429, 'Вичерпано ліміт запитів до AI-сервісу. Спробуйте за хвилину')
  if (status === 400 || status === 401 || status === 403) return new AiError(502, 'AI-сервіс відхилив запит (перевірте ключ API та модель)')
  if (status === 404) return new AiError(502, 'Модель AI не знайдена (перевірте GEMINI_MODEL)')
  if (status >= 500) return new AiError(503, 'AI-сервіс тимчасово недоступний')
  return new AiError(502, `Помилка AI-сервісу (${status})`)
}
