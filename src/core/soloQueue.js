function seededShuffle(items, seed = 0) {
  const result = [...items]
  let state = (Number(seed) || 0) ^ 0x9e3779b9
  for (let index = result.length - 1; index > 0; index -= 1) {
    state = Math.imul(state ^ (state >>> 15), 1 | state)
    state ^= state + Math.imul(state ^ (state >>> 7), 61 | state)
    const random = ((state ^ (state >>> 14)) >>> 0) / 4294967296
    const swap = Math.floor(random * (index + 1))
    const value = result[index]
    result[index] = result[swap]
    result[swap] = value
  }
  return result
}

export function buildSoloPlayOrder(ids, currentId, seed) {
  const clean = [...new Set((ids || []).filter(Boolean))]
  const hasCurrent = currentId && clean.includes(currentId)
  const rest = hasCurrent ? clean.filter((id) => id !== currentId) : clean
  const shuffled = seededShuffle(rest, seed)
  return hasCurrent ? [currentId, ...shuffled] : shuffled
}
