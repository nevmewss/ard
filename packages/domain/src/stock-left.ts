export type LeftRange = [min: number, max: number]
export type LeftState = { start: number; current: number; nextStepAt: number }

const FLOOR = 1
const LOW = 3
const AT_THREE_MS = 60_000
const AT_TWO_MS = 120_000

function delayMs(current: number, random: () => number): number {
  if (current === 3) {
    return AT_THREE_MS
  }
  if (current === 2) {
    return AT_TWO_MS
  }
  return (20 + Math.floor(random() * 11)) * 1000
}

export function leftStart([min, max]: LeftRange, now: number, random: () => number): LeftState {
  const start = min + Math.floor(random() * (max - min + 1))
  return { start, current: start, nextStepAt: now + delayMs(start, random) }
}

export function leftAdvance(state: LeftState, now: number, random: () => number): LeftState {
  if (state.current <= FLOOR || now < state.nextStepAt) {
    return state
  }

  const current = state.current - 1
  return { start: state.start, current, nextStepAt: now + delayMs(current, random) }
}

export function leftResume(state: LeftState, now: number, random: () => number): LeftState {
  if (state.current > FLOOR && state.nextStepAt <= now) {
    return { start: state.start, current: state.current, nextStepAt: now + delayMs(state.current, random) }
  }
  return state
}

export function isLeftLow(current: number): boolean {
  return current <= LOW
}
