// Tab-local only. Never persist media URLs, room state or playback intent.
const key = id => 'echosync.solo.v1.' + id

export function saveQueueSession(id, ids, order, index, shuffled) {
  if (!id) return
  try {
    if (!ids.length) return sessionStorage.removeItem(key(id))
    const current = (shuffled && order.length ? order : ids)[index]
    sessionStorage.setItem(key(id), JSON.stringify({ ids, order, current }))
  } catch { /* Private browsing and quota failures must not interrupt playback. */ }
}

export function readQueueSession(id, library, shuffled) {
  const empty = { ids: [], order: [], index: 0 }
  if (!id) return empty
  try {
    const saved = JSON.parse(sessionStorage.getItem(key(id)))
    if (!Array.isArray(saved?.ids) || !Array.isArray(saved.order)) return empty
    const known = new Set(saved.ids.filter(item => typeof item === 'string' && library[item]?.id === item))
    const ids = [...known]
    const order = [...new Set([...saved.order.filter(item => known.has(item)), ...ids])]
    return { ids, order, index: Math.max(0, (shuffled ? order : ids).indexOf(saved.current)) }
  } catch { return empty }
}
