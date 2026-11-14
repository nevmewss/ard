export const GAME_PRIZE = '5'
export const GAME_DELAY_MS = 10_000
// GC-6: 'again' restarts the countdown on the next add to cart, 'badge' leaves a round button bottom-left
export const GAME_CLOSED: 'badge' | 'again' = 'badge'

const PRIZE_KEY = 'prize'
const GAME_KEY = 'game'
const DUE_KEY = 'game-due'
const BADGE_KEY = 'game-badge'

function read(key: string, storage: Storage = localStorage): Record<string, unknown> | null {
  try {
    const saved: unknown = JSON.parse(storage.getItem(key) ?? 'null')
    return typeof saved === 'object' && saved !== null ? (saved as Record<string, unknown>) : null
  } catch {
    return null
  }
}

function write(key: string, value: Record<string, unknown> | null, storage: Storage = localStorage): boolean {
  try {
    if (value) {
      storage.setItem(key, JSON.stringify(value))
    } else {
      storage.removeItem(key)
    }
    return true
  } catch {
    return false
  }
}

export function startGame() {
  const game = useGameStore()
  // home-game prizes won before the games were switched off (#730583) are void (04.11)
  game.prize = null
  write(PRIZE_KEY, null)
  game.spun ||= read(GAME_KEY)?.spun === true
  const due = read(DUE_KEY, sessionStorage)?.at
  game.dueAt =
    !game.spun && typeof due === 'number' && Number.isFinite(due) ? Math.min(due, Date.now() + GAME_DELAY_MS) : null
  game.badge = GAME_CLOSED === 'badge' && !game.spun && read(BADGE_KEY)?.on === true
}

export function useGame() {
  const game = useGameStore()

  function report(prize: string) {
    const { url, project, env } = game.gateway
    if (!url || !project) {
      return
    }
    fetch(url, {
      method: 'POST',
      cache: 'no-store',
      credentials: 'omit',
      keepalive: true,
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      body: JSON.stringify({
        type: 'wheel',
        event: 'spin',
        prize,
        project,
        source: location.href,
        ...(env === 'test' ? { env } : {}),
      }),
    }).catch(() => null)
  }

  function spin(): boolean {
    game.spun = true
    game.badge = false
    write(BADGE_KEY, null)
    write(GAME_KEY, { spun: true, at: Date.now() })
    report(GAME_PRIZE)
    const stored = write(PRIZE_KEY, { kind: GAME_PRIZE, at: Date.now() }) && read(PRIZE_KEY)?.kind === GAME_PRIZE
    game.prize = stored ? GAME_PRIZE : null
    return stored
  }

  function arm() {
    if (game.spun || game.badge || game.dueAt !== null || game.popup !== 'none') {
      return
    }
    game.dueAt = Date.now() + GAME_DELAY_MS
    write(DUE_KEY, { at: game.dueAt }, sessionStorage)
  }

  function open() {
    game.dueAt = null
    write(DUE_KEY, null, sessionStorage)
    game.popup = 'game'
  }

  function dismiss() {
    game.popup = 'none'
    if (GAME_CLOSED === 'badge') {
      game.badge = true
      write(BADGE_KEY, { on: true })
    }
  }

  function clearPrize() {
    game.prize = null
    write(PRIZE_KEY, null)
  }

  function reset() {
    clearPrize()
    game.spun = false
    game.dueAt = null
    game.badge = false
    write(DUE_KEY, null, sessionStorage)
    write(BADGE_KEY, null)
    write(GAME_KEY, null)
  }

  return { spin, arm, open, dismiss, clearPrize, reset }
}
