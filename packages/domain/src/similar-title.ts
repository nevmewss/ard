function distance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index)
  for (let i = 1; i <= a.length; i++) {
    const current = [i]
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(previous[j]! + 1, current[j - 1]! + 1, previous[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    previous = current
  }
  return previous[b.length]!
}

export function similarTitle(value: string, titles: string[]): string | null {
  const needle = value.trim().toLowerCase()
  if (!needle || titles.some(title => title.trim().toLowerCase() === needle)) {
    return null
  }
  let best: { title: string; distance: number } | null = null
  for (const title of titles) {
    const current = distance(needle, title.trim().toLowerCase())
    if (current <= 2 && (!best || current < best.distance)) {
      best = { title, distance: current }
    }
  }
  return best?.title ?? null
}
