// Робота з localStorage і sessionStorage.
// localStorage — зберігається між сеансами браузера (тема, запамʼятований email, фільтри, чернетка);
// sessionStorage — лише до закриття вкладки (активна вкладка форми входу).
// ВАЖЛИВО: паролі, токени та ідентифікатор сесії тут НЕ зберігаються —
// сесія живе в httpOnly cookie, недоступній для JavaScript.

const PREFIX = 'st:'

function read(store, key, fallback) {
  try {
    const raw = store.getItem(PREFIX + key)
    return raw === null ? fallback : JSON.parse(raw)
  } catch {
    return fallback // пошкоджені дані або заборонений доступ до сховища
  }
}

function write(store, key, value) {
  try {
    if (value === undefined || value === null) store.removeItem(PREFIX + key)
    else store.setItem(PREFIX + key, JSON.stringify(value))
  } catch {
    /* сховище переповнене або недоступне — працюємо без нього */
  }
}

export const local = {
  get: (key, fallback = null) => read(localStorage, key, fallback),
  set: (key, value) => write(localStorage, key, value),
  remove: (key) => write(localStorage, key, null),
}

export const session = {
  get: (key, fallback = null) => read(sessionStorage, key, fallback),
  set: (key, value) => write(sessionStorage, key, value),
  remove: (key) => write(sessionStorage, key, null),
}

// Перелік усіх даних застосунку у сховищах браузера (для сторінки профілю)
export function dumpStorage() {
  const list = (store, type) =>
    Object.keys(store)
      .filter((k) => k.startsWith(PREFIX))
      .sort()
      .map((k) => ({ type, key: k, value: store.getItem(k) }))
  return [...list(localStorage, 'localStorage'), ...list(sessionStorage, 'sessionStorage')]
}

// Дані, повʼязані з конкретним користувачем, очищуються при виході
export function clearUserData() {
  local.remove('taskDraft')
  local.remove('filters')
  sessionStorage.clear()
}
