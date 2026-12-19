// Memory notes: spot a "<number>*<number>" the user is typing and turn it into
// "12,000 * 3 = 36,000" followed by a new line. Identical in erp/ and erp-mobile/.

// A number may already carry commas and decimals: 12000, 1,20,000, 12.5
const NUM = '\\d[\\d,]*(?:\\.\\d+)?'
const MUL_RE = new RegExp(`(${NUM})[ \\t]*\\*[ \\t]*(${NUM})`, 'g')

const toNumber = (s) => Number(String(s).replace(/,/g, ''))

// Decimal places typed in a number ("0.653" -> 3).
const decimalsOf = (s) => (String(s).split('.')[1] || '').length

// Indian grouping (1,20,000) with up to `dp` decimals (default 2, trailing zeros
// dropped); no Intl so both apps agree.
export function groupIN(n, dp = 2) {
  const neg = n < 0
  const f = 10 ** dp
  const fixed = (Math.round(Math.abs(n) * f) / f).toFixed(dp)
  const trimmed = dp > 0 ? fixed.replace(/\.?0+$/, '') : fixed
  const [int, dec] = trimmed.split('.')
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
    // Numbers are shown in full as typed (0.653 stays 0.653, asked 2026-12-19);
    // the result keeps every decimal the product can have (3 + 0 here), which
    // also removes floating-point leftovers.
    const da = decimalsOf(m[1])
    const db = decimalsOf(m[2])
    const label = `${groupIN(a, da)} * ${groupIN(b, db)} = ${groupIN(result, Math.min(da + db, 12))}`
    return { start, end, a, b, result, label }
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
