import { z } from 'zod'

// Конфігурація застосунку зі змінних середовища (ENV).
// Усі змінні перевіряються схемою під час запуску: якщо чогось бракує або значення некоректне,
// сервер не стартує і пише зрозуміле повідомлення (fail fast), а не падає пізніше під навантаженням.

const bool = z.enum(['true', 'false']).transform((v) => v === 'true')

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    PORT: z.coerce.number({ error: 'має бути числом' }).int().min(1, 'від 1 до 65535').max(65535, 'від 1 до 65535').default(3006),
    MONGO_URL: z
      .string()
      .regex(/^mongodb(\+srv)?:\/\/.+/, 'має починатися з mongodb:// або mongodb+srv://')
      .optional(),
    SESSION_SECRET: z.string().min(32, 'щонайменше 32 символи').optional(),
    SESSION_TTL_HOURS: z.coerce.number({ error: 'має бути числом' }).positive().max(168, 'не більше 168 годин').default(2),
    BCRYPT_ROUNDS: z.coerce.number().int().min(10).max(15).default(12),
    SLOW_REQUEST_MS: z.coerce.number().int().positive().default(800),
    LOG_FORMAT: z.enum(['pretty', 'json']).optional(),
    TRUST_PROXY: bool.optional(),
    // AI: провайдер gemini (Google AI Studio) або mock (детерміновані відповіді для тестів і CI)
    AI_PROVIDER: z.enum(['gemini', 'mock'], { error: 'gemini або mock' }).optional(),
    GEMINI_API_KEY: z.string().min(20, 'схоже на некоректний ключ').optional(),
    GEMINI_MODEL: z.string().regex(/^[\w.-]+$/, 'некоректна назва моделі').default('gemini-3.5-flash-lite'),
    // запасні моделі через кому: використовуються, якщо основна перевантажена (503), вичерпано ліміт (429) або таймаут
    GEMINI_FALLBACK_MODELS: z.string().regex(/^[\w.,-]*$/, 'назви моделей через кому').default('gemini-flash-lite-latest,gemini-3.1-flash-lite'),
    AI_MAX_OUTPUT_TOKENS: z.coerce.number({ error: 'має бути числом' }).int().min(64).max(8192).default(1024),
    AI_TIMEOUT_MS: z.coerce.number({ error: 'має бути числом' }).int().min(1000).max(120000).default(20000),
    AI_RATE_LIMIT: z.coerce.number({ error: 'має бути числом' }).int().min(1).max(1000).default(30),
    // змінні, які Render задає автоматично
    RENDER_GIT_COMMIT: z.string().optional(),
    RENDER_SERVICE_NAME: z.string().optional(),
    RENDER_EXTERNAL_URL: z.string().optional(),
    RENDER_INSTANCE_ID: z.string().optional(),
  })
  .superRefine((env, ctx) => {
    const provider = env.AI_PROVIDER || (env.GEMINI_API_KEY ? 'gemini' : 'mock')
    if (provider === 'gemini' && !env.GEMINI_API_KEY) {
      ctx.addIssue({ code: 'custom', path: ['GEMINI_API_KEY'], message: 'обовʼязкова, коли AI_PROVIDER=gemini' })
    }
    if (env.NODE_ENV !== 'production') return
    // у production секрети та адреса бази обовʼязкові — значень «за замовчуванням» немає
    for (const key of ['MONGO_URL', 'SESSION_SECRET']) {
      if (!env[key]) ctx.addIssue({ code: 'custom', path: [key], message: 'обовʼязкова у production' })
    }
  })

const parsed = schema.safeParse(process.env)
if (!parsed.success) {
  console.error('Помилка конфігурації — перевірте змінні середовища:')
  for (const issue of parsed.error.issues) console.error(`  • ${issue.path.join('.')}: ${issue.message}`)
  process.exit(1)
}
const env = parsed.data
const isProd = env.NODE_ENV === 'production'

export const config = {
  env: env.NODE_ENV,
  isProd,
  port: env.PORT,
  mongoUrl: env.MONGO_URL || 'mongodb://127.0.0.1:27017/lab6_ai',
  sessionSecret: env.SESSION_SECRET || 'dev-only-secret-change-me-dev-only-secret',
  sessionTtlHours: env.SESSION_TTL_HOURS,
  bcryptRounds: env.BCRYPT_ROUNDS,
  slowRequestMs: env.SLOW_REQUEST_MS,
  logFormat: env.LOG_FORMAT || (isProd ? 'json' : 'pretty'),
  trustProxy: env.TRUST_PROXY ?? isProd, // за HTTPS-проксі хостингу
  version: env.RENDER_GIT_COMMIT?.slice(0, 7) || 'local',
  serviceName: env.RENDER_SERVICE_NAME || 'study-tracker',
  publicUrl: env.RENDER_EXTERNAL_URL || `http://localhost:${env.PORT}`,
  instance: env.RENDER_INSTANCE_ID || 'local',
  ai: {
    provider: env.AI_PROVIDER || (env.GEMINI_API_KEY ? 'gemini' : 'mock'),
    apiKey: env.GEMINI_API_KEY,
    model: env.GEMINI_MODEL,
    fallbackModels: env.GEMINI_FALLBACK_MODELS.split(',').map((m) => m.trim()).filter((m) => m && m !== env.GEMINI_MODEL),
    maxOutputTokens: env.AI_MAX_OUTPUT_TOKENS,
    timeoutMs: env.AI_TIMEOUT_MS,
    rateLimit: env.AI_RATE_LIMIT,
  },
}

// Безпечний підсумок конфігурації для журналу: секрети не виводяться
export function describeConfig() {
  const db = new URL(config.mongoUrl.replace(/^mongodb(\+srv)?/, 'http'))
  return {
    NODE_ENV: config.env,
    PORT: config.port,
    MONGO_URL: `${config.mongoUrl.startsWith('mongodb+srv') ? 'mongodb+srv' : 'mongodb'}://${db.username ? '***:***@' : ''}${db.host}${db.pathname}`,
    SESSION_SECRET: env.SESSION_SECRET ? `задано (${env.SESSION_SECRET.length} символів)` : 'НЕ задано — dev-значення',
    SESSION_TTL_HOURS: config.sessionTtlHours,
    BCRYPT_ROUNDS: config.bcryptRounds,
    SLOW_REQUEST_MS: config.slowRequestMs,
    LOG_FORMAT: config.logFormat,
    VERSION: config.version,
    AI_PROVIDER: config.ai.provider,
    GEMINI_API_KEY: env.GEMINI_API_KEY ? `задано (${env.GEMINI_API_KEY.length} символів)` : 'не задано',
    GEMINI_MODEL: config.ai.provider === 'gemini' ? config.ai.model : '—',
    GEMINI_FALLBACK_MODELS: config.ai.provider === 'gemini' ? config.ai.fallbackModels.join(',') : '—',
  }
}
