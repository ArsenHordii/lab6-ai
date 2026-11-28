export const STATUSES = [
  { id: 'todo', label: 'До виконання' },
  { id: 'in_progress', label: 'В процесі' },
  { id: 'done', label: 'Виконано' },
]
export const PRIORITIES = {
  low: { label: 'Низький', color: '#16a34a' },
  medium: { label: 'Середній', color: '#d97706' },
  high: { label: 'Високий', color: '#dc2626' },
}
export const SUBJECTS = ['Web-додатки', 'Бази даних', 'Якість ПЗ', 'Архітектура ПЗ', 'Безпека ПЗ']
export const nextStatus = { todo: 'in_progress', in_progress: 'done', done: 'todo' }
export const statusLabel = (id) => STATUSES.find((s) => s.id === id)?.label ?? id
