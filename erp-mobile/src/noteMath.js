// Memory notes: spot a "<number>*<number>" the user is typing and turn it into
// "12,000 * 3 = 36,000" followed by a new line. Identical in erp/ and erp-mobile/.

// A number may already carry commas and decimals: 12000, 1,20,000, 12.5
const NUM = '\\d[\\d,]*(?:\\.\\d+)?'
const MUL_RE = new RegExp(`(${NUM})[ \\t]*\\*[ \\t]*(${NUM})`, 'g')

const toNumber = (s) => Number(String(s).replace(/,/g, ''))

// Indian grouping (1,20,000) with up to 2 decimals; no Intl so both apps agree.
export function groupIN(n) {
  const neg = n < 0
  const fixed = (Math.round(Math.abs(n) * 100) / 100).toFixed(2).replace(/\.?0+$/, '')
  const [int, dec] = fixed.split('.')
  const last3 = int.slice(-3)
  const rest = int.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',')
  return `${neg ? '-' : ''}${rest ? `${rest},` : ''}${last3}${dec ? `.${dec}` : ''}`
}

// The multiplication the caret is on (or just after), if it has no "=" yet.
// Returns { start, end, a, b, result, label } or null.
export function findMultiply(text, caret) {
  if (!text || caret == null) return null
  MUL_RE.lastIndex = 0
  let m
  while ((m = MUL_RE.exec(text))) {
    const start = m.index
    const end = start + m[0].length
    if (caret < start || caret > end) continue
    if (/^[ \t]*=/.test(text.slice(end))) return null // already worked out
    const a = toNumber(m[1])
    const b = toNumber(m[2])
    if (!Number.isFinite(a) || !Number.isFinite(b)) return null
    const result = a * b
    return { start, end, a, b, result, label: `${groupIN(a)} * ${groupIN(b)} = ${groupIN(result)}` }
  }
  return null
}

// Replace the match with the formatted line and start a new line after it.
// Returns { text, caret } (caret = start of the new line).
export function applyMultiply(text, hit) {
  let after = text.slice(hit.end).replace(/^[ \t]*/, '')
  const nl = after.startsWith('\n') ? '' : '\n'
  const head = `${text.slice(0, hit.start)}${hit.label}\n`
  if (!nl) after = after.slice(1)
  return { text: head + after, caret: head.length }
}
