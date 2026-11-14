import {
  VISIT_ACTIVITY_WINDOW_MS,
  VISIT_PAUSE_MIN_SECONDS,
  cleanBrowserId,
  type VisitPause,
} from '@limans/domain/visit'

const BROWSER_ID_KEY = 'browser-id'
const ACTIVITY_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'scroll', 'wheel', 'touchstart'] as const

let browserId = ''
let lastActionAt = 0
let pause: VisitPause | null = null

export function getBrowserId(): string {
  if (browserId) {
    return browserId
  }
  try {
    browserId = cleanBrowserId(localStorage.getItem(BROWSER_ID_KEY)) ?? ''
  } catch {
    browserId = ''
  }
  if (!browserId) {
    browserId = crypto.randomUUID()
    try {
      localStorage.setItem(BROWSER_ID_KEY, browserId)
    } catch {
      // the id then lives until the page closes
    }
  }
  return browserId
}

function onAction() {
  const now = Date.now()
  const idleSeconds = Math.floor((now - lastActionAt) / 1000)
  if (lastActionAt > 0 && idleSeconds >= VISIT_PAUSE_MIN_SECONDS) {
    pause = { at: new Date(lastActionAt).toISOString(), seconds: idleSeconds }
  }
  lastActionAt = now
}

export function startVisitActivity() {
  for (const name of ACTIVITY_EVENTS) {
    window.addEventListener(name, onAction, { passive: true })
  }
}

export function visitHeaders(): Record<string, string> {
  if (lastActionAt === 0 || Date.now() - lastActionAt >= VISIT_ACTIVITY_WINDOW_MS) {
    return {}
  }
  const headers: Record<string, string> = { 'X-Browser-Id': getBrowserId() }
  if (pause) {
    headers['X-Pause-At'] = pause.at
    headers['X-Pause-Seconds'] = String(pause.seconds)
    pause = null
  }
  return headers
}
