# Study Tracker — інтеграція з AI (ЛР №6)

Лабораторна робота №6 з дисципліни «Web-базовані інтелектуальні додатки та сервіси».
Застосунок з ЛР №4–5 (React + Express + MongoDB, сесії, захист даних, хмарний деплой) доповнено інтелектуальними функціями
на основі **Google Gemini API**:

- **AI-помічник з навчання** — чат, який бачить список завдань користувача, допомагає планувати, визначати пріоритети
  й пояснювати теми; відповідь передається потоком (Server-Sent Events) і зʼявляється на екрані поступово;
- **AI-аналіз тексту завдання** — структурований результат (JSON Schema): суть, складність 1–5, оцінка часу,
  рекомендований пріоритет, план кроків, ключові слова, ризики; план зберігається в завданні як чекліст.

## Архітектура

```
React (чат, картка аналізу) ──fetch/SSE──▶ Express /api/ai/* ──REST + ключ API──▶ Google Gemini
                                              │  валідація zod, ліміт запитів, метрики, історія в MongoDB
```

Ключ API зберігається лише на сервері (змінна `GEMINI_API_KEY`) і ніколи не передається в браузер.
Для тестів і CI є провайдер `mock` (`AI_PROVIDER=mock`) з детермінованими відповідями.

## API

| Метод | Шлях | Опис |
|---|---|---|
| GET | /api/ai/status | провайдер, модель, ліміти |
| GET / DELETE | /api/ai/chat | історія чату / очищення |
| POST | /api/ai/chat | повідомлення помічнику, відповідь потоком SSE |
| POST | /api/ai/analyze-task | аналіз тексту завдання |
| POST | /api/ai/tasks/:id/analyze | аналіз збереженого завдання |
| PATCH | /api/ai/tasks/:id/steps/:index | позначити крок плану |

## Запуск

```bash
npm install
cp .env.example .env     # SESSION_SECRET і GEMINI_API_KEY (https://aistudio.google.com/apikey)
npm run ai:models        # перевірити ключ і доступні моделі
npm run seed && npm run build && npm start   # http://localhost:3006
AI_PROVIDER=mock npm start & npm run test:api   # тести без звернень до Gemini
```
