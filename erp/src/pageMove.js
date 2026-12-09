// Which way a page change moves (for the page animation; same file in both apps).
// Returns null (same page: no animation), 0 (switching bottom tabs: fade only),
// 1 (forward: new page from the right) or -1 (back: from the left).
const ROOTS = new Set(['list', 'transactions', 'alterParty', 'alterItem', 'stock'])
export const pageKey = (s) => (typeof s === 'string' ? s : JSON.stringify(s, (k, v) => (k === 'back' ? undefined : v)))
export function pageMove(from, to) {
  if (from === to || pageKey(from) === pageKey(to)) return null
  const root = (s) => typeof s === 'string' && ROOTS.has(s)
  if (root(from) && root(to)) return 0
  if (from && typeof from === 'object' && from.back !== undefined && pageKey(from.back) === pageKey(to)) return -1
  if (root(to)) return -1
  return 1
}
