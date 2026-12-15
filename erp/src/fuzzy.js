// Fuzzy name search for parties and items (identical in erp/ and erp-mobile/).
// A name matches when the typed text is in it, or each typed word starts or
// spells (one letter off; two for long words) a word of the name, or the
// letters come in order from the start of a word ("rmsh" -> "Ramesh").
// Best matches are listed first: exact, starts with, word starts with,
// contains, close spelling, letters in order.

const norm = (s) =>
  String(s ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9ऀ-ॿ]+/g, ' ')
    .trim()

// Edit distance (insert / delete / change / swap one letter), stopping once over max.
function distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let prev2 = null
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    let low = i
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      let v = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost)
      if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1)
      row.push(v)
      if (v < low) low = v
    }
    if (low > max) return max + 1
    prev2 = prev
    prev = row
  }
  return prev[b.length]
}

function inOrder(q, t) {
  let i = 0
  for (const c of t) if (c === q[i]) i++
  return i === q.length
}

// 0 = no match; higher = better.
export function fuzzyScore(name, query) {
  const q = norm(query)
  if (!q) return 1
  const n = norm(name)
  const qc = q.replace(/ /g, '')
  const nc = n.replace(/ /g, '')
  const words = n.split(' ')
  if (nc === qc) return 100
  if (nc.startsWith(qc)) return 90
  if (words.some((w) => w.startsWith(qc))) return 80
  if (nc.includes(qc)) return 70

  // Every typed word must match a word of the name (start, inside, or close spelling).
  const qWords = q.split(' ')
  let total = 0
  for (const qw of qWords) {
    let best = 0
    for (const w of words) {
      if (w.startsWith(qw)) best = Math.max(best, 3)
      else if (w.includes(qw)) best = Math.max(best, 2.5)
      else {
        const allowed = qw.length >= 7 ? 2 : qw.length >= 4 ? 1 : 0
        if (!allowed) continue
        // The whole word, or its start while the name is still being typed.
        const d = Math.min(distance(qw, w, allowed), distance(qw, w.slice(0, qw.length), allowed))
        if (d <= allowed) best = Math.max(best, 2 - d * 0.5)
      }
    }
    if (!best) {
      total = 0
      break
    }
    total += best
  }
  if (total) return 40 + (total / qWords.length) * 5

  if (qc.length >= 3 && words.some((w) => w[0] === qc[0]) && inOrder(qc, nc.slice(nc.indexOf(qc[0])))) return 20
  return 0
}

// The list items whose name matches, best first (ties keep the list's order).
// With nothing typed the list is returned as it is.
export function fuzzyFilter(list, query, nameOf = (x) => x.name) {
  if (!norm(query)) return list
  return list
    .map((x, i) => ({ x, i, s: fuzzyScore(nameOf(x), query) }))
    .filter((r) => r.s > 0)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((r) => r.x)
}
