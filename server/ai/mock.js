// Тестовий провайдер (AI_PROVIDER=mock): детерміновані відповіді без звернення до зовнішнього API.
// Використовується в CI та автотестах, де немає ключа API.
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const tokens = (s) => Math.ceil(s.length / 4)

export async function generate({ system, messages, schema }) {
  const last = messages.at(-1)?.text ?? ''
  await wait(30)
  if (schema) {
    const words = last.split(/\s+/).filter(Boolean)
    const difficulty = Math.min(5, Math.max(1, Math.round(words.length / 15) + 1))
    const result = {
      summary: `Тестовий аналіз завдання (${words.length} слів).`,
      difficulty,
      estimatedHours: difficulty * 2,
      suggestedPriority: difficulty >= 4 ? 'high' : difficulty >= 2 ? 'medium' : 'low',
      steps: ['Ознайомитися з вимогами', 'Скласти план виконання', 'Виконати основну частину', 'Перевірити результат'],
      keywords: words.filter((w) => w.length > 5).slice(0, 4),
      risks: 'Тестовий режим: аналіз згенеровано без AI',
    }
    return { text: JSON.stringify(result), usage: { input: tokens(system + last), output: 60 }, model: 'mock' }
  }
  const text = `Це тестова відповідь (AI_PROVIDER=mock).\n\nВи написали: «${last.slice(0, 200)}».\n\n- Підключіть ключ Gemini, щоб отримувати справжні відповіді.`
  return { text, usage: { input: tokens(system + last), output: tokens(text) }, model: 'mock' }
}

export async function stream(opts, onChunk) {
  const { text, usage, model } = await generate(opts)
  for (const piece of text.match(/\S+\s*/g) ?? []) {
    if (opts.signal?.aborted) break
    onChunk(piece)
    await wait(15)
  }
  return { text, usage, model }
}
