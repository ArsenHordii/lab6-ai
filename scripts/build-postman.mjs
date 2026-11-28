// Генерує колекцію Postman v2.1 з тестами даних користувача та безпеки: node scripts/build-postman.mjs
import { writeFileSync } from 'node:fs'

const req = (name, method, path, { body, raw, tests = [], pre = [], headers = [] } = {}) => ({
  name,
  event: [
    ...(pre.length ? [{ listen: 'prerequest', script: { type: 'text/javascript', exec: pre } }] : []),
    { listen: 'test', script: { type: 'text/javascript', exec: tests } },
  ],
  request: {
    method,
    header: [...(body || raw ? [{ key: 'Content-Type', value: 'application/json' }] : []), ...headers],
    ...((body || raw) && {
      body: { mode: 'raw', raw: raw ?? JSON.stringify(body, null, 2), options: { raw: { language: 'json' } } },
    }),
    url: {
      raw: `{{baseUrl}}${path}`,
      host: ['{{baseUrl}}'],
      path: path.split('?')[0].split('/').filter(Boolean),
      ...(path.includes('?') && {
        query: path.split('?')[1].split('&').map((kv) => ({ key: kv.split('=')[0], value: kv.split('=')[1] })),
      }),
    },
  },
})

const status = (code) => `pm.test('Статус ${code}', () => pm.response.to.have.status(${code}));`
const err = [
  "pm.test('Помилка в єдиному форматі', () => {",
  '  const e = pm.response.json().error;',
  "  pm.expect(e.status).to.eql(pm.response.code);",
  "  pm.expect(e.message).to.be.a('string').and.not.empty;",
  '});',
]
const fields = (list, title = 'Помилки по полях') => [
  `pm.test('${title}: ${list.join(', ')}', () => {`,
  '  const f = pm.response.json().error.details.map(d => d.field);',
  `  pm.expect(f).to.include.members(${JSON.stringify(list)});`,
  '});',
]
const saveCsrf = "pm.collectionVariables.set('csrf', pm.response.json().csrfToken);"
const noHash = "pm.test('Відповідь не містить хешу пароля', () => pm.expect(pm.response.text()).to.not.include('passwordHash'));"
const getCsrf = (name = 'Отримати CSRF-токен') =>
  req(name, 'GET', '/auth/csrf', {
    tests: [status(200), "pm.test('Токен 64 hex-символи', () => pm.expect(pm.response.json().csrfToken).to.match(/^[a-f0-9]{64}$/));", saveCsrf],
  })
const login = (name, email, password, tests) => req(name, 'POST', '/auth/login', { body: { email, password }, tests })

const collection = {
  info: {
    name: 'Study Tracker — дані користувача та безпека (ЛР №6)',
    description:
      'Тести реєстрації, входу, сесій, валідації та захисту даних. Запуск: npm run test:api (Newman) або імпорт у Postman. ' +
      'Перед кожним запитом, що змінює дані, автоматично додається заголовок X-CSRF-Token.',
    schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
  },
  event: [
    {
      listen: 'prerequest',
      script: {
        type: 'text/javascript',
        exec: [
          "if (!pm.collectionVariables.get('runId')) {",
          "  const id = Date.now();",
          "  pm.collectionVariables.set('runId', id);",
          "  pm.collectionVariables.set('emailA', `student.a.${id}@example.com`);",
          "  pm.collectionVariables.set('emailB', `student.b.${id}@example.com`);",
          "  pm.collectionVariables.set('bruteEmail', `brute.${id}@example.com`);",
          '}',
          "// CSRF-токен для запитів, що змінюють дані (якщо заголовок не задано в самому запиті)",
          "if (pm.request.method !== 'GET' && !pm.request.headers.has('X-CSRF-Token')) {",
          "  pm.request.headers.add({ key: 'X-CSRF-Token', value: pm.collectionVariables.get('csrf') || '' });",
          '}',
        ],
      },
    },
    {
      listen: 'test',
      script: {
        type: 'text/javascript',
        exec: ["pm.test('Час відповіді < 1500 мс', () => pm.expect(pm.response.responseTime).to.be.below(1500));"],
      },
    },
  ],
  item: [
    {
      name: '1. Сесія та заголовки безпеки',
      item: [
        req('Health check', 'GET', '/health', { tests: [status(200), "pm.test('База даних підключена', () => pm.expect(pm.response.json().db.connected).to.be.true);"] }),
        req('Метрики продуктивності', 'GET', '/metrics', {
          tests: [
            status(200),
            'const m = pm.response.json();',
            "pm.test('Є лічильники запитів і перцентилі часу відповіді', () => { pm.expect(m.requests.requests).to.be.above(0); pm.expect(m.latencyMs).to.include.all.keys('p50', 'p95', 'p99'); });",
            "pm.test('Є системні метрики та стан БД', () => { pm.expect(m.system.rssMb).to.be.above(0); pm.expect(m.db.connected).to.be.true; });",
            "pm.test('Заголовок Server-Timing', () => pm.expect(pm.response.headers.get('Server-Timing')).to.match(/^app;dur=/));",
            "pm.test('Метрики не містять персональних даних', () => pm.expect(pm.response.text()).to.not.match(/@example\\.com|passwordHash/));",
          ],
        }),
        req('CSRF-токен і cookie сесії', 'GET', '/auth/csrf', {
          tests: [
            status(200),
            saveCsrf,
            "const c = pm.response.headers.get('Set-Cookie') || '';",
            "pm.test('Cookie sid створено', () => pm.expect(c).to.match(/^sid=/));",
            "pm.test('Cookie має HttpOnly', () => pm.expect(c).to.include('HttpOnly'));",
            "pm.test('Cookie має SameSite=Lax', () => pm.expect(c).to.include('SameSite=Lax'));",
            "pm.test('Content-Security-Policy задано', () => pm.expect(pm.response.headers.get('Content-Security-Policy')).to.include(\"default-src 'self'\"));",
            "pm.test('X-Content-Type-Options: nosniff', () => pm.expect(pm.response.headers.get('X-Content-Type-Options')).to.eql('nosniff'));",
            "pm.test('X-Frame-Options задано', () => pm.expect(pm.response.headers.has('X-Frame-Options')).to.be.true);",
            "pm.test('X-Powered-By приховано', () => pm.expect(pm.response.headers.has('X-Powered-By')).to.be.false);",
          ],
        }),
        req('Доступ без входу → 401', 'GET', '/tasks', { tests: [status(401), ...err] }),
        req('AI-чат без входу → 401', 'POST', '/ai/chat', { body: { message: 'Привіт' }, tests: [status(401), ...err] }),
      ],
    },
    {
      name: '2. Реєстрація та валідація форми',
      item: [
        req('Невірний CSRF-токен → 403', 'POST', '/auth/register', {
          headers: [{ key: 'X-CSRF-Token', value: 'forged-token' }],
          body: { name: 'Атакувальник', email: 'evil@example.com', password: 'Passw0rd1', confirmPassword: 'Passw0rd1', agree: true },
          tests: [status(403), ...err],
        }),
        req('Невалідна форма → 400', 'POST', '/auth/register', {
          body: { name: 'A', email: 'not-an-email', password: '123', confirmPassword: '321' },
          tests: [status(400), ...err, ...fields(['name', 'email', 'password', 'agree'])],
        }),
        req('Слабкий пароль і різні паролі → 400', 'POST', '/auth/register', {
          body: { name: 'Олена Коваль', email: '{{emailA}}', password: 'password', confirmPassword: 'password', agree: true },
          tests: [status(400), ...fields(['password']), "pm.test('Повідомлення про цифру', () => pm.expect(pm.response.text()).to.include('цифру'));"],
        }),
        req('Реєстрація користувача A', 'POST', '/auth/register', {
          pre: ["pm.collectionVariables.set('sidBefore', pm.cookies.get('sid') || '');"],
          body: {
            name: '  Олена Коваль  ',
            email: '{{emailA}}',
            password: 'Secret123',
            confirmPassword: 'Secret123',
            group: 'ІП-23-2',
            agree: true,
            role: 'admin',
          },
          tests: [
            status(201),
            'const { user } = pm.response.json();',
            saveCsrf,
            "pm.collectionVariables.set('userA', user._id);",
            "pm.test('Пробіли в імені обрізано', () => pm.expect(user.name).to.eql('Олена Коваль'));",
            "pm.test('Поле role з форми проігноровано (mass assignment)', () => pm.expect(user.role).to.eql('student'));",
            noHash,
            "pm.test('Сесію перевидано (захист від session fixation)', () => pm.expect(pm.cookies.get('sid')).to.not.eql(pm.collectionVariables.get('sidBefore')));",
          ],
        }),
        req('Повторний email → 409', 'POST', '/auth/register', {
          body: { name: 'Олена Коваль', email: '{{emailA}}', password: 'Secret123', confirmPassword: 'Secret123', agree: true },
          tests: [status(409), ...err, ...fields(['email'])],
        }),
        req('Поточний користувач (сесія)', 'GET', '/auth/me', {
          tests: [
            status(200),
            "pm.test('Сесія належить користувачу A', () => pm.expect(pm.response.json().user._id).to.eql(pm.collectionVariables.get('userA')));",
            "pm.test('Відомий час завершення сесії', () => pm.expect(new Date(pm.response.json().session.expiresAt) > new Date()).to.be.true);",
            noHash,
          ],
        }),
      ],
    },
    {
      name: '3. Вхід і вихід',
      item: [
        req('Вихід', 'POST', '/auth/logout', { tests: [status(204)] }),
        req('Після виходу сесія недійсна → 401', 'GET', '/auth/me', { tests: [status(401), ...err] }),
        getCsrf(),
        login('Невірний пароль → 401', '{{emailA}}', 'WrongPass1', [
          status(401),
          ...err,
          "pm.collectionVariables.set('msgWrongPass', pm.response.json().error.message);",
        ]),
        login('Неіснуючий email → 401 (те саме повідомлення)', 'nobody.{{runId}}@example.com', 'Secret123', [
          status(401),
          "pm.test('Повідомлення не розкриває, чи існує акаунт', () => pm.expect(pm.response.json().error.message).to.eql(pm.collectionVariables.get('msgWrongPass')));",
        ]),
        req('NoSQL-інʼєкція в полі email → 400', 'POST', '/auth/login', {
          body: { email: { $ne: null }, password: { $ne: null } },
          tests: [status(400), ...err],
        }),
        req('Некоректний JSON → 400', 'POST', '/auth/login', { raw: '{"email": "a@b.c", ', tests: [status(400), ...err] }),
        login('Успішний вхід', '{{emailA}}', 'Secret123', [status(200), saveCsrf, noHash, "pm.test('Повернуто користувача A', () => pm.expect(pm.response.json().user._id).to.eql(pm.collectionVariables.get('userA')));"]),
      ],
    },
    {
      name: '4. Обробка даних користувача',
      item: [
        req('Оновлення профілю', 'PATCH', '/users/me', {
          body: { name: 'Олена Коваль-Петрук', about: '<script>alert(1)</script>', role: 'admin', email: 'hacker@example.com' },
          tests: [
            status(200),
            'const { user } = pm.response.json();',
            "pm.test('Імʼя оновлено', () => pm.expect(user.name).to.eql('Олена Коваль-Петрук'));",
            "pm.test('role і email змінити не можна', () => { pm.expect(user.role).to.eql('student'); pm.expect(user.email).to.eql(pm.collectionVariables.get('emailA')); });",
            "pm.test('HTML зберігається як текст і віддається як JSON', () => pm.expect(pm.response.headers.get('Content-Type')).to.include('application/json'));",
          ],
        }),
        req('Недопустимі символи в групі → 400', 'PATCH', '/users/me', {
          body: { group: "ІП-23'; DROP" },
          tests: [status(400), ...fields(['group'])],
        }),
        req('Створення завдання', 'POST', '/tasks', {
          body: { title: '  Звіт до ЛР №6  ', subject: 'Web-додатки', deadline: '2026-12-20', priority: 'high', owner: '000000000000000000000000' },
          tests: [
            status(201),
            'const t = pm.response.json();',
            "pm.collectionVariables.set('taskId', t._id);",
            "pm.test('Власник — поточний користувач (а не з тіла запиту)', () => pm.expect(t.owner).to.eql(pm.collectionVariables.get('userA')));",
            "pm.test('Значення за замовчуванням і обрізання пробілів', () => { pm.expect(t.title).to.eql('Звіт до ЛР №6'); pm.expect(t.status).to.eql('todo'); });",
          ],
        }),
        req('Невалідне завдання → 400', 'POST', '/tasks', {
          body: { title: 'ab', deadline: 'не дата', priority: 'urgent' },
          tests: [status(400), ...err, ...fields(['title', 'subject', 'deadline', 'priority'])],
        }),
        req('Невідомий статус у фільтрі → 400', 'GET', '/tasks?status=archived', { tests: [status(400), ...err] }),
        req('Зміна статусу', 'PATCH', '/tasks/{{taskId}}', {
          body: { status: 'done' },
          tests: [status(200), "pm.test('Статус done', () => pm.expect(pm.response.json().status).to.eql('done'));"],
        }),
        req('Список завдань користувача', 'GET', '/tasks', {
          tests: [status(200), "pm.test('Лише власні завдання', () => pm.response.json().forEach(t => pm.expect(t.owner).to.eql(pm.collectionVariables.get('userA'))));"],
        }),
        req('Завеликий запит (>10 КБ) → 413', 'POST', '/tasks', {
          pre: ["pm.collectionVariables.set('bigText', 'x'.repeat(12000));"],
          raw: '{ "title": "Великий", "subject": "Web", "deadline": "2026-12-20", "description": "{{bigText}}" }',
          tests: [status(413), ...err],
        }),
      ],
    },
    {
      name: '5. AI-помічник і аналіз тексту',
      item: [
        req('Статус AI-провайдера', 'GET', '/ai/status', {
          tests: [status(200), "pm.test('Відомі провайдер і модель', () => { const s = pm.response.json(); pm.expect(['gemini', 'mock']).to.include(s.provider); pm.expect(s.model).to.be.a('string'); });"],
        }),
        req('Чат: потокова відповідь (SSE)', 'POST', '/ai/chat', {
          body: { message: 'Що мені зробити першим?' },
          tests: [
            status(200),
            "pm.test('Content-Type: text/event-stream', () => pm.expect(pm.response.headers.get('Content-Type')).to.include('text/event-stream'));",
            "const events = pm.response.text().split('\\n\\n').filter(Boolean).map(e => JSON.parse(e.replace(/^data: /, '')));",
            "pm.test('Події start → chunk… → done', () => { pm.expect(events[0].type).to.eql('start'); pm.expect(events.filter(e => e.type === 'chunk').length).to.be.above(0); pm.expect(events.at(-1).type).to.eql('done'); });",
            "pm.test('Текст відповіді = сума фрагментів', () => { const text = events.filter(e => e.type === 'chunk').map(e => e.text).join(''); pm.expect(events.at(-1).message.text).to.eql(text); });",
            "pm.test('Збережено токени і час відповіді', () => { const m = events.at(-1).message; pm.expect(m.role).to.eql('model'); pm.expect(m.ms).to.be.a('number'); pm.expect(m.usage.output).to.be.above(0); });",
          ],
        }),
        req('Історія чату', 'GET', '/ai/chat', {
          tests: [status(200), "pm.test('Питання і відповідь збережено', () => { const r = pm.response.json().map(m => m.role); pm.expect(r.slice(-2)).to.eql(['user', 'model']); });"],
        }),
        req('Порожнє повідомлення → 400', 'POST', '/ai/chat', { body: { message: '   ' }, tests: [status(400), ...err, ...fields(['message'])] }),
        req('Задовге повідомлення → 400', 'POST', '/ai/chat', {
          pre: ["pm.collectionVariables.set('longText', 'а'.repeat(2100));"],
          body: { message: '{{longText}}' },
          tests: [status(400), ...fields(['message'])],
        }),
        req('Аналіз тексту завдання', 'POST', '/ai/analyze-task', {
          body: { title: 'Курсова робота з баз даних', subject: 'Бази даних', description: 'Спроєктувати схему БД, написати SQL-запити, оформити пояснювальну записку', deadline: '2026-12-15' },
          tests: [
            status(200),
            'const a = pm.response.json().analysis;',
            "pm.test('Структура аналізу', () => pm.expect(a).to.include.all.keys('summary', 'difficulty', 'estimatedHours', 'suggestedPriority', 'steps', 'keywords', 'risks'));",
            "pm.test('Складність 1–5, пріоритет з переліку', () => { pm.expect(a.difficulty).to.be.within(1, 5); pm.expect(['low', 'medium', 'high']).to.include(a.suggestedPriority); });",
            "pm.test('Від 1 до 7 кроків', () => pm.expect(a.steps.length).to.be.within(1, 7));",
          ],
        }),
        req('Аналіз: невалідні дані → 400', 'POST', '/ai/analyze-task', { body: { title: 'ab' }, tests: [status(400), ...fields(['title'])] }),
        req('Аналіз збереженого завдання', 'POST', '/ai/tasks/{{taskId}}/analyze', {
          tests: [status(200), "pm.test('План кроків збережено в завданні', () => { const t = pm.response.json().task; pm.expect(t.ai.steps.length).to.be.above(0); pm.expect(t.ai.steps[0].done).to.eql(false); });"],
        }),
        req('Позначити крок виконаним', 'PATCH', '/ai/tasks/{{taskId}}/steps/0', {
          body: { done: true },
          tests: [status(200), "pm.test('Крок 1 виконано', () => pm.expect(pm.response.json().ai.steps[0].done).to.eql(true));"],
        }),
        req('Неіснуючий крок → 404', 'PATCH', '/ai/tasks/{{taskId}}/steps/99', { body: { done: true }, tests: [status(404), ...err] }),
      ],
    },
    {
      name: '6. Ізоляція даних між користувачами',
      item: [
        req('Вихід користувача A', 'POST', '/auth/logout', { tests: [status(204)] }),
        getCsrf(),
        req('Реєстрація користувача B', 'POST', '/auth/register', {
          body: { name: 'Тарас Бондар', email: '{{emailB}}', password: 'Another123', confirmPassword: 'Another123', agree: true },
          tests: [status(201), saveCsrf],
        }),
        req('Чуже завдання: читання → 404', 'GET', '/tasks/{{taskId}}', { tests: [status(404), ...err] }),
        req('Чуже завдання: зміна → 404', 'PATCH', '/tasks/{{taskId}}', { body: { status: 'todo' }, tests: [status(404)] }),
        req('Чуже завдання: видалення → 404', 'DELETE', '/tasks/{{taskId}}', { tests: [status(404)] }),
        req('Чуже завдання: AI-аналіз → 404', 'POST', '/ai/tasks/{{taskId}}/analyze', { tests: [status(404)] }),
        req('Історія чату B порожня', 'GET', '/ai/chat', { tests: [status(200), "pm.test('B не бачить чату A', () => pm.expect(pm.response.json()).to.have.length(0));"] }),
        req('Список B порожній', 'GET', '/tasks', { tests: [status(200), "pm.test('B не бачить завдань A', () => pm.expect(pm.response.json()).to.have.length(0));"] }),
        req('Видалення акаунта з невірним паролем → 400', 'DELETE', '/users/me', { body: { password: 'Wrong123' }, tests: [status(400), ...fields(['password'])] }),
        req('Видалення акаунта B', 'DELETE', '/users/me', { body: { password: 'Another123' }, tests: [status(204)] }),
        req('Після видалення акаунта → 401', 'GET', '/auth/me', { tests: [status(401)] }),
      ],
    },
    {
      name: '7. Пароль і захист від перебору',
      item: [
        getCsrf(),
        login('Вхід користувача A', '{{emailA}}', 'Secret123', [status(200), saveCsrf]),
        req('Зміна пароля з невірним поточним → 400', 'PATCH', '/users/me/password', {
          body: { currentPassword: 'Nope12345', newPassword: 'NewSecret456', confirmPassword: 'NewSecret456' },
          tests: [status(400), ...fields(['currentPassword'])],
        }),
        req('Зміна пароля', 'PATCH', '/users/me/password', {
          body: { currentPassword: 'Secret123', newPassword: 'NewSecret456', confirmPassword: 'NewSecret456' },
          tests: [status(200), saveCsrf],
        }),
        req('Вихід', 'POST', '/auth/logout', { tests: [status(204)] }),
        getCsrf('CSRF-токен'),
        login('Старий пароль більше не діє → 401', '{{emailA}}', 'Secret123', [status(401)]),
        login('Вхід з новим паролем', '{{emailA}}', 'NewSecret456', [status(200), saveCsrf]),
        req('Перебір пароля: спроби 1–5 → 401', 'POST', '/auth/login', {
          body: { email: '{{bruteEmail}}', password: 'guess{{attempt}}' },
          pre: ["pm.collectionVariables.set('attempt', Number(pm.collectionVariables.get('attempt') || 0) + 1);"],
          tests: [
            "const n = Number(pm.collectionVariables.get('attempt'));",
            "pm.test(`Спроба ${n}: 401`, () => pm.response.to.have.status(401));",
            "if (n < 5) pm.execution.setNextRequest('Перебір пароля: спроби 1–5 → 401');",
          ],
        }),
        req('6-та спроба заблокована → 429', 'POST', '/auth/login', {
          body: { email: '{{bruteEmail}}', password: 'guess6' },
          tests: [
            status(429),
            ...err,
            "pm.test('Заголовок RateLimit з часом блокування', () => pm.expect(pm.response.headers.has('RateLimit') || pm.response.headers.has('Retry-After')).to.be.true);",
          ],
        }),
        req('Видалення акаунта A (очищення)', 'DELETE', '/users/me', { body: { password: 'NewSecret456' }, tests: [status(204)] }),
      ],
    },
  ],
  variable: ['longText', 'csrf', 'runId', 'emailA', 'emailB', 'bruteEmail', 'userA', 'taskId', 'sidBefore', 'msgWrongPass', 'attempt', 'bigText'].map((key) => ({ key, value: '' })),
}

const environment = {
  name: 'Study Tracker — local',
  values: [{ key: 'baseUrl', value: 'http://localhost:3006/api', enabled: true }],
}

writeFileSync('postman/auth.postman_collection.json', JSON.stringify(collection, null, 2))
writeFileSync('postman/local.postman_environment.json', JSON.stringify(environment, null, 2))
const count = collection.item.reduce((a, f) => a + f.item.length, 0)
console.log(`Колекцію збережено: ${count} запитів у ${collection.item.length} папках`)
