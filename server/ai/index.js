import { z } from 'zod'
import { config } from '../config.js'
import { recordAi } from '../monitoring/metrics.js'
import { AiError } from './errors.js'
import * as gemini from './gemini.js'
import * as mock from './mock.js'
import { ANALYZE_SCHEMA, ANALYZE_SYSTEM, analyzeInput } from './prompts.js'

// Єдина точка доступу до AI: вибір провайдера за змінною AI_PROVIDER, вимірювання часу й токенів.
const provider = config.ai.provider === 'gemini' ? gemini : mock
export const aiInfo = { provider: config.ai.provider, model: config.ai.provider === 'gemini' ? config.ai.model : 'mock' }

async function measured(op, fn) {
  const start = process.hrtime.bigint()
  try {
    const result = await fn()
    recordAi({ op, ms: Number(process.hrtime.bigint() - start) / 1e6, ok: true, usage: result.usage })
    return { ...result, ms: Math.round(Number(process.hrtime.bigint() - start) / 1e6) }
  } catch (e) {
    if (e.status !== 499) recordAi({ op, ms: Number(process.hrtime.bigint() - start) / 1e6, ok: false })
    throw e
  }
}

export const chatStream = (opts, onChunk) => measured('chat', () => provider.stream({ ...opts, temperature: 0.6 }, onChunk))

// Результат моделі перевіряється так само суворо, як дані від користувача
const analysisSchema = z.object({
  summary: z.string().trim().min(1).max(600),
  difficulty: z.coerce.number().int().min(1).max(5),
  estimatedHours: z.coerce.number().min(0.25).max(500).transform((h) => Math.round(h * 4) / 4),
  suggestedPriority: z.enum(['low', 'medium', 'high']),
  steps: z.array(z.string().trim().min(1).max(200)).min(1).transform((s) => s.slice(0, 7)),
  keywords: z.array(z.string().trim().min(1).max(40)).transform((k) => k.slice(0, 5)),
  risks: z.string().trim().max(300).default(''),
})

export async function analyzeTask(task, signal) {
  const { text, usage, ms } = await measured('analyze', () =>
    provider.generate({
      system: ANALYZE_SYSTEM,
      messages: [{ role: 'user', text: analyzeInput(task) }],
      schema: ANALYZE_SCHEMA,
      temperature: 0.3,
      signal,
    }),
  )
  let parsed
  try {
    parsed = analysisSchema.parse(JSON.parse(text))
  } catch {
    recordAi({ op: 'analyze-invalid', ms: 0, ok: false })
    throw new AiError(502, 'AI повернув відповідь у неочікуваному форматі. Спробуйте ще раз')
  }
  return { analysis: { ...parsed, model: aiInfo.model, analyzedAt: new Date() }, usage, ms }
}
