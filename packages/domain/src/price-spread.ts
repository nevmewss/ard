export function spreadPrices(from: number, to: number, count: number, random: () => number): number[] {
  const min = Math.min(from, to)
  const max = Math.max(from, to)
  const span = max - min + 1
  const pool = Array.from({ length: span }, (_, index) => min + index)
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[pool[i], pool[j]] = [pool[j]!, pool[i]!]
  }
  return Array.from({ length: count }, (_, index) => pool[index % span]!)
}
