// Перелік моделей Gemini, доступних для ключа з .env: npm run ai:models
const key = process.env.GEMINI_API_KEY
if (!key) {
  console.error('GEMINI_API_KEY не задано у .env')
  process.exit(1)
}
const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': key } })
if (!res.ok) {
  console.error(`Помилка ${res.status}: ключ недійсний або API не ввімкнено`)
  process.exit(1)
}
const { models } = await res.json()
const chat = models.filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
console.log(`Доступно моделей для generateContent: ${chat.length}`)
for (const m of chat.filter((m) => /gemini/.test(m.name))) console.log(`  ${m.name.replace('models/', '').padEnd(40)} ${m.displayName}`)
