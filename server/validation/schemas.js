import { z } from 'zod'

// Схеми валідації вхідних даних (бекенд). Невідомі поля відкидаються (strip),
// тому клієнт не може, наприклад, сам призначити собі role: 'admin'.

const email = z
  .string({ error: 'Email обовʼязковий' })
  .trim()
  .toLowerCase()
  .max(254, 'Email задовгий')
  .pipe(z.email('Некоректний email'))

const password = z
  .string({ error: 'Пароль обовʼязковий' })
  .min(8, 'Пароль — щонайменше 8 символів')
  .max(72, 'Пароль — не більше 72 символів')
  .regex(/\p{L}/u, 'Пароль має містити літеру')
  .regex(/\d/, 'Пароль має містити цифру')

const name = z.string({ error: 'Імʼя обовʼязкове' }).trim().min(2, 'Імʼя — щонайменше 2 символи').max(60, 'Імʼя — не більше 60 символів')
const group = z.string().trim().max(20, 'Група — не більше 20 символів').regex(/^[\p{L}\d\- ]*$/u, 'Група: лише літери, цифри та дефіс')
const about = z.string().trim().max(500, 'Не більше 500 символів')

export const registerSchema = z
  .object({
    name,
    email,
    password,
    confirmPassword: z.string({ error: 'Підтвердіть пароль' }),
    group: group.optional().default(''),
    agree: z.literal(true, { error: 'Потрібна згода на обробку персональних даних' }),
  })
  .refine((d) => d.password === d.confirmPassword, { path: ['confirmPassword'], message: 'Паролі не збігаються' })
  .transform(({ confirmPassword, agree, ...rest }) => rest)

export const loginSchema = z.object({
  email,
  password: z.string({ error: 'Пароль обовʼязковий' }).min(1, 'Пароль обовʼязковий').max(72),
})

export const profileSchema = z
  .object({ name, group, about })
  .partial()
  .refine((d) => Object.keys(d).length > 0, 'Немає полів для оновлення')

export const passwordChangeSchema = z
  .object({
    currentPassword: z.string({ error: 'Вкажіть поточний пароль' }).min(1, 'Вкажіть поточний пароль'),
    newPassword: password,
    confirmPassword: z.string({ error: 'Підтвердіть пароль' }),
  })
  .refine((d) => d.newPassword === d.confirmPassword, { path: ['confirmPassword'], message: 'Паролі не збігаються' })
  .refine((d) => d.newPassword !== d.currentPassword, { path: ['newPassword'], message: 'Новий пароль має відрізнятися від поточного' })

export const deleteAccountSchema = z.object({
  password: z.string({ error: 'Вкажіть пароль' }).min(1, 'Вкажіть пароль'),
})

const taskBase = {
  title: z.string({ error: 'Назва обовʼязкова' }).trim().min(3, 'Назва — щонайменше 3 символи').max(120, 'Назва — не більше 120 символів'),
  subject: z.string({ error: 'Дисципліна обовʼязкова' }).trim().min(1, 'Дисципліна обовʼязкова').max(80),
  description: z.string().trim().max(1000, 'Опис — не більше 1000 символів'),
  deadline: z.coerce.date({ error: 'Некоректна дата дедлайну' }),
  priority: z.enum(['low', 'medium', 'high'], { error: 'Пріоритет: low, medium або high' }),
  status: z.enum(['todo', 'in_progress', 'done'], { error: 'Статус: todo, in_progress або done' }),
}

const aiAnalysis = z
  .object({
    summary: z.string().max(600),
    difficulty: z.number().int().min(1).max(5),
    estimatedHours: z.number().min(0).max(500),
    suggestedPriority: z.enum(['low', 'medium', 'high']),
    steps: z.array(z.string().trim().min(1).max(200)).max(7).transform((a) => a.map((text) => ({ text, done: false }))),
    keywords: z.array(z.string().max(40)).max(5),
    risks: z.string().max(300),
    model: z.string().max(60),
  })
  .transform((a) => ({ ...a, analyzedAt: new Date() }))

export const taskCreateSchema = z.object({
  ...taskBase,
  ai: aiAnalysis.optional(),
  description: taskBase.description.optional().default(''),
  priority: taskBase.priority.optional().default('medium'),
  status: taskBase.status.optional().default('todo'),
})

export const taskUpdateSchema = z
  .object(taskBase)
  .partial()
  .refine((d) => Object.keys(d).length > 0, 'Немає полів для оновлення')

export const taskQuerySchema = z.object({
  status: taskBase.status.optional(),
  q: z.string().trim().max(100).optional(),
})

// ── AI ──────────────────────────────────────────────────────────────────
export const chatSchema = z.object({
  message: z.string({ error: 'Повідомлення обовʼязкове' }).trim().min(1, 'Повідомлення порожнє').max(2000, 'Не більше 2000 символів'),
})

export const analyzeSchema = z.object({
  title: z.string({ error: 'Назва обовʼязкова' }).trim().min(3, 'Назва — щонайменше 3 символи').max(120),
  subject: z.string().trim().max(80).optional().default(''),
  description: z.string().trim().max(1000, 'Опис — не більше 1000 символів').optional().default(''),
  deadline: z.union([z.literal(''), z.coerce.date({ error: 'Некоректна дата' })]).optional(),
})

export const stepSchema = z.object({ done: z.boolean({ error: 'done має бути true або false' }) })
