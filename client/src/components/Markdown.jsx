// Безпечне відображення Markdown-відповіді AI: текст перетворюється на React-елементи,
// HTML із відповіді не вставляється (без dangerouslySetInnerHTML), тому XSS неможливий.
function inline(text, keyBase) {
  const parts = []
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*)/g
  let last = 0
  let m
  let k = 0
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index))
    const t = m[0]
    if (t.startsWith('**')) parts.push(<strong key={`${keyBase}-${k++}`}>{t.slice(2, -2)}</strong>)
    else if (t.startsWith('`')) parts.push(<code key={`${keyBase}-${k++}`}>{t.slice(1, -1)}</code>)
    else parts.push(<em key={`${keyBase}-${k++}`}>{t.slice(1, -1)}</em>)
    last = m.index + t.length
  }
  if (last < text.length) parts.push(text.slice(last))
  return parts
}

export default function Markdown({ text }) {
  const blocks = []
  let list = null
  text.split('\n').forEach((raw, i) => {
    const line = raw.trimEnd()
    const ul = line.match(/^\s*[-*•]\s+(.*)/)
    const ol = line.match(/^\s*(\d+)[.)]\s+(.*)/)
    if (ul || ol) {
      const type = ul ? 'ul' : 'ol'
      // нумерований список зберігає номер з відповіді (якщо між пунктами були інші елементи)
      if (!list || list.type !== type) blocks.push((list = { type, items: [], start: ol ? Number(ol[1]) : undefined }))
      list.items.push(ul ? ul[1] : ol[2])
      return
    }
    list = null
    if (!line.trim()) return
    const h = line.match(/^#{1,4}\s+(.*)/)
    blocks.push(h ? { type: 'h', text: h[1] } : { type: 'p', text: line })
  })
  return (
    <div className="md">
      {blocks.map((b, i) =>
        b.type === 'ul' || b.type === 'ol' ? (
          <b.type key={i} start={b.start}>
            {b.items.map((it, j) => (
              <li key={j}>{inline(it, `${i}-${j}`)}</li>
            ))}
          </b.type>
        ) : b.type === 'h' ? (
          <h4 key={i}>{inline(b.text, i)}</h4>
        ) : (
          <p key={i}>{inline(b.text, i)}</p>
        ),
      )}
    </div>
  )
}
