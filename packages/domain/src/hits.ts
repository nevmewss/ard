export function orderHits<T>(members: readonly T[], order: readonly T[]): T[] {
  const memberSet = new Set(members)
  const placed = [...new Set(order)].filter(item => memberSet.has(item))
  const placedSet = new Set(placed)
  return [...placed, ...members.filter(item => !placedSet.has(item))]
}
