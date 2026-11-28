import { expect, test } from 'vitest'
import { sendInChunks } from '../src/send-in-chunks.ts'

function numbers(count: number): number[] {
  return Array.from({ length: count }, (_, index) => index + 1)
}

function recorder() {
  const calls: number[][] = []
  const send = async (chunk: number[]): Promise<string | null> => {
    calls.push([...chunk])
    return `ok${calls.length}`
  }
  return { calls, send }
}

async function flush(): Promise<void> {
  for (let turn = 0; turn < 20; turn++) {
    await Promise.resolve()
  }
}

test('sendInChunks empty input makes no call and returns empty done and failed', async () => {
  const { calls, send } = recorder()
  expect(await sendInChunks([], 500, send)).toEqual({ done: [], failed: [] })
  expect(calls).toEqual([])
})

test('sendInChunks exactly size items make one call', async () => {
  const { calls, send } = recorder()
  await sendInChunks(numbers(500), 500, send)
  expect(calls.map(chunk => chunk.length)).toEqual([500])
})

test('sendInChunks size plus one items make two calls of size and 1', async () => {
  const { calls, send } = recorder()
  await sendInChunks(numbers(501), 500, send)
  expect(calls.map(chunk => chunk.length)).toEqual([500, 1])
})

test('sendInChunks 1203 items with size 500 make calls of 500, 500 and 203 in order', async () => {
  const { calls, send } = recorder()
  await sendInChunks(numbers(1203), 500, send)
  expect(calls.map(chunk => chunk.length)).toEqual([500, 500, 203])
  expect(calls[0]![0]).toBe(1)
  expect(calls[1]![0]).toBe(501)
  expect(calls[2]![0]).toBe(1001)
})

test('sendInChunks no item is lost or repeated and the order is kept', async () => {
  const { calls, send } = recorder()
  const items = numbers(1203)
  const result = await sendInChunks(items, 500, send)
  expect(calls.flat()).toEqual(items)
  expect(result.done.flatMap(entry => entry.chunk)).toEqual(items)
  expect(result.done.map(entry => entry.result)).toEqual(['ok1', 'ok2', 'ok3'])
  expect(result.failed).toEqual([])
})

test('sendInChunks a second call never starts before the first one resolved', async () => {
  const resolvers: ((value: string) => void)[] = []
  const started: number[][] = []
  const send = (chunk: number[]) =>
    new Promise<string | null>(resolve => {
      started.push([...chunk])
      resolvers.push(resolve)
    })

  const pending = sendInChunks(numbers(5), 2, send)
  await flush()
  expect(started).toEqual([[1, 2]])

  resolvers[0]!('a')
  await flush()
  expect(started).toEqual([
    [1, 2],
    [3, 4],
  ])

  resolvers[1]!('b')
  await flush()
  expect(started).toEqual([[1, 2], [3, 4], [5]])

  resolvers[2]!('c')
  expect(await pending).toEqual({
    done: [
      { chunk: [1, 2], result: 'a' },
      { chunk: [3, 4], result: 'b' },
      { chunk: [5], result: 'c' },
    ],
    failed: [],
  })
})

test('sendInChunks a null result for the middle chunk fails exactly its items while the others still land in done', async () => {
  const calls: number[][] = []
  const send = async (chunk: number[]): Promise<string | null> => {
    calls.push([...chunk])
    return calls.length === 2 ? null : `r${calls.length}`
  }
  const result = await sendInChunks(numbers(7), 3, send)
  expect(calls).toEqual([[1, 2, 3], [4, 5, 6], [7]])
  expect(result.failed).toEqual([4, 5, 6])
  expect(result.done).toEqual([
    { chunk: [1, 2, 3], result: 'r1' },
    { chunk: [7], result: 'r3' },
  ])
})
