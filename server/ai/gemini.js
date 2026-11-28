import { config } from '../config.js'
import { AiError, fromProviderStatus } from './errors.js'

// Клієнт Google Gemini API (Google AI Studio) через REST без сторонніх бібліотек.
// Ключ передається лише в заголовку x-goog-api-key і ніколи не потрапляє на клієнт.
const BASE = 'https://generativelanguage.googleapis.com/v1beta/models'

function body({ system, messages, temperature = 0.7, schema }) {
  return {
    systemInstruction: { parts: [{ text: system }] },
    contents: messages.map((m) => ({ role: m.role === 'model' ? 'model' : 'user', parts: [{ text: m.text }] })),
    generationConfig: {
      temperature,
      maxOutputTokens: config.ai.maxOutputTokens,
      ...(schema && { responseMimeType: 'application/json', responseSchema: schema }),
      // для моделей 2.5 Flash вимикаємо «роздуми» — швидша відповідь і менше токенів
      ...(/2\.5-flash/.test(config.ai.model) && { thinkingConfig: { thinkingBudget: 0 } }),
    },
    safetySettings: [
      { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
      { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
      { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_MEDIUM_AND_ABOVE' },
    ],
  }
}

async function call(method, payload, signal) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(new Error('timeout')), config.ai.timeoutMs)
  signal?.addEventListener('abort', () => ctrl.abort(signal.reason))
  try {
    const res = await fetch(`${BASE}/${config.ai.model}:${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': config.ai.apiKey },
      body: JSON.stringify(payload),
      signal: ctrl.signal,
    })
    if (!res.ok) {
      const detail = await res.text().catch(() => '')
      console.error(`[ai] Gemini ${res.status}: ${detail.slice(0, 300)}`)
      throw fromProviderStatus(res.status)
    }
    return { res, timer }
  } catch (e) {
    clearTimeout(timer)
    if (e instanceof AiError) throw e
    if (ctrl.signal.aborted && !signal?.aborted) throw new AiError(504, 'AI-сервіс не відповів вчасно')
    throw e.name === 'AbortError' || signal?.aborted ? new AiError(499, 'Запит скасовано') : new AiError(503, 'Немає звʼязку з AI-сервісом')
  }
}

const usageOf = (u = {}) => ({ input: u.promptTokenCount ?? 0, output: u.candidatesTokenCount ?? 0 })

function textOf(data) {
  const c = data.candidates?.[0]
  if (!c && data.promptFeedback?.blockReason) throw new AiError(422, 'Запит відхилено фільтрами безпеки AI-сервісу')
  if (c?.finishReason === 'SAFETY') throw new AiError(422, 'Відповідь заблоковано фільтрами безпеки AI-сервісу')
  return (c?.content?.parts ?? []).map((p) => p.text ?? '').join('')
}

export async function generate(opts) {
  const { res, timer } = await call('generateContent', body(opts), opts.signal)
  clearTimeout(timer)
  const data = await res.json()
  return { text: textOf(data), usage: usageOf(data.usageMetadata) }
}

// Потокова генерація (Server-Sent Events): onChunk викликається для кожного фрагмента тексту
export async function stream(opts, onChunk) {
  const { res, timer } = await call('streamGenerateContent?alt=sse', body(opts), opts.signal)
  const decoder = new TextDecoder()
  let buffer = ''
  let text = ''
  let usage = { input: 0, output: 0 }
  try {
    for await (const part of res.body) {
      // події SSE можуть розділятися як \n\n, так і \r\n\r\n — нормалізуємо кінці рядків
      buffer += decoder.decode(part, { stream: true }).replace(/\r\n/g, '\n')
      let i
      while ((i = buffer.indexOf('\n\n')) >= 0) {
        const event = buffer.slice(0, i)
        buffer = buffer.slice(i + 2)
        for (const line of event.split('\n')) {
          if (!line.startsWith('data:')) continue
          const data = JSON.parse(line.slice(5))
          const chunk = textOf(data)
          if (chunk) {
            text += chunk
            onChunk(chunk)
          }
          if (data.usageMetadata) usage = usageOf(data.usageMetadata)
        }
      }
    }
  } finally {
    clearTimeout(timer)
  }
  return { text, usage }
}
