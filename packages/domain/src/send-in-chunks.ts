export async function sendInChunks<T, R>(items: T[], size: number, send: (chunk: T[]) => Promise<R | null>) {
  const done: { chunk: T[]; result: R }[] = []
  const failed: T[] = []
  for (let start = 0; start < items.length; start += size) {
    const chunk = items.slice(start, start + size)
    const result = await send(chunk)
    if (result === null) {
      failed.push(...chunk)
    } else {
      done.push({ chunk, result })
    }
  }
  return { done, failed }
}
