import { useState } from 'react'

// Керована форма: значення, помилки, «торкнуті» поля та перевірка при втраті фокуса
export function useForm(initial, validate) {
  const [values, setValues] = useState(initial)
  const [errors, setErrors] = useState({})
  const [touched, setTouched] = useState({})

  const onChange = (e) => {
    const { name, type, checked, value } = e.target
    const next = { ...values, [name]: type === 'checkbox' ? checked : value }
    setValues(next)
    if (touched[name]) setErrors(validate(next)) // після першої помилки перевіряємо «на льоту»
  }

  const onBlur = (e) => {
    setTouched((t) => ({ ...t, [e.target.name]: true }))
    setErrors(validate(values))
  }

  // перевірка перед відправленням: true — можна надсилати
  const check = () => {
    const errs = validate(values)
    setErrors(errs)
    setTouched(Object.fromEntries(Object.keys(values).map((k) => [k, true])))
    return Object.keys(errs).length === 0
  }

  const visibleError = (name) => (touched[name] ? errors[name] : undefined)

  return { values, setValues, errors, setErrors, onChange, onBlur, check, error: visibleError, field: (name) => ({ name, value: values[name], onChange, onBlur }) }
}
