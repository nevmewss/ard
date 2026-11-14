import type { PwaOpenResponse } from '@limans/contracts/pwa'
import type { PwaEventKind, PwaPlatform } from '@limans/domain/pwa'

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

type OpenAnswer = Extract<PwaOpenResponse, { registrationRequired: boolean }>

export type PwaHint = 'ios' | 'inapp' | 'menu'
export type PwaStage = 'register' | 'consent'

const INSTALLED_KEY = 'pwa-installed'
const CONSENT_SHOWN_KEY = 'pwa-consent-shown-at'
export const PWA_DEBUG_APP_KEY = 'pwa-debug-app'
const CONSENT_EVERY_MS = 24 * 60 * 60 * 1000
const SEND_TIMEOUT_MS = 10_000
const IN_APP_BROWSER = /musical_ly|BytedanceWebview|TikTok|Instagram|FBAN|FBAV/i

const platform = ref<PwaPlatform>('other')
const inApp = ref(false)
const standalone = ref(false)
// stays true on the server and until the page is hydrated, an offer present at hydration does not match the server HTML
const offerHidden = ref(true)
// the cross of the top strip, kept in memory so the next visit shows the strip again
const stripClosed = ref(false)
const popupOpen = ref(false)
const hint = ref<PwaHint | null>(null)
const stage = ref<PwaStage | null>(null)
const registerFields = ref({ name: false, phone: false })
const registerRejected = ref(false)
// the browser fires the event on its own schedule, so a hint that is already open has to notice it
const installPrompt = shallowRef<InstallPromptEvent | null>(null)
let vapidPublicKey = ''
let subscribedOnServer = false

function send(kind: PwaEventKind) {
  $fetch('/api/pwa/events', {
    method: 'POST',
    body: { browserId: getBrowserId(), kind, platform: platform.value },
    retry: 0,
    timeout: SEND_TIMEOUT_MS,
  }).catch(() => {
    // a stand answers 403 to every write, the visitor has nothing to do about it
  })
}

function post<T>(path: string, body: object) {
  return $fetch<T>(`/api/pwa/${path}`, {
    method: 'POST',
    body: { browserId: getBrowserId(), ...body },
    retry: 0,
    timeout: SEND_TIMEOUT_MS,
  })
}

function rememberInstalled() {
  try {
    localStorage.setItem(INSTALLED_KEY, '1')
  } catch {
    return
  }
}

export function isAppMode(): boolean {
  return standalone.value
}

// on Android the storage is shared with Chrome, so a browser tab of the installed app finds the mark too
export function isAppDevice(): boolean {
  try {
    return standalone.value || localStorage.getItem(INSTALLED_KEY) !== null
  } catch {
    return standalone.value
  }
}

function offerAllowed(): boolean {
  if (platform.value === 'other' || standalone.value) {
    return false
  }
  try {
    return !localStorage.getItem(INSTALLED_KEY)
  } catch {
    return true
  }
}

function onInstalled() {
  rememberInstalled()
  offerHidden.value = true
  send('installed')
  trackPwa('PwaInstalled')
}

// iOS before 16.4 and some in-app browsers have no Notification or PushManager
function pushSupported(): boolean {
  return 'Notification' in window && 'PushManager' in window && 'serviceWorker' in navigator
}

// on a live site the switch would write a real install row into the leads statistics
function debugAppOn(): boolean {
  if (!import.meta.dev) {
    return false
  }
  try {
    return localStorage.getItem(PWA_DEBUG_APP_KEY) === '1'
  } catch {
    return false
  }
}

function consentDue(): boolean {
  try {
    return Date.now() - Number(localStorage.getItem(CONSENT_SHOWN_KEY)) >= CONSENT_EVERY_MS
  } catch {
    return true
  }
}

async function subscribe() {
  try {
    const registration = await navigator.serviceWorker.ready
    const subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: vapidPublicKey,
    })
    await post('subscription', { subscription: subscription.toJSON() })
  } catch {
    // a push service the browser cannot reach, or a stand answering 403
  }
}

async function afterRegistration() {
  if (!pushSupported() || !vapidPublicKey) {
    return
  }
  if (Notification.permission === 'granted') {
    if (!subscribedOnServer) {
      await subscribe()
    }
    return
  }
  if (Notification.permission === 'default' && consentDue()) {
    stage.value = 'consent'
    try {
      localStorage.setItem(CONSENT_SHOWN_KEY, String(Date.now()))
    } catch {
      return
    }
  }
}

async function openApp() {
  let answer: OpenAnswer
  try {
    answer = await post<OpenAnswer>('open', {
      platform: platform.value,
      permission: pushSupported() ? Notification.permission : undefined,
    })
  } catch {
    return
  }
  vapidPublicKey = answer.vapidPublicKey
  subscribedOnServer = answer.subscribed
  if (answer.registrationRequired) {
    registerFields.value = { name: answer.nameField, phone: answer.phoneField }
    stage.value = 'register'
    return
  }
  // a second tab registered the buyer while this screen was open
  stage.value = null
  await afterRegistration()
}

async function register(values: { name?: string; phone?: string }) {
  registerRejected.value = false
  try {
    await post('register', values)
  } catch (error) {
    // the server refused the values (the manager switched a field on after the screen opened), so the screen asks again with the current fields
    if ((error as { statusCode?: number }).statusCode === 400) {
      registerRejected.value = true
      await openApp()
      return
    }
    stage.value = null
    return
  }
  stage.value = null
  await afterRegistration()
}

async function enableNotifications() {
  let permission: NotificationPermission
  try {
    permission = await Notification.requestPermission()
  } finally {
    stage.value = null
  }
  if (permission === 'granted') {
    await subscribe()
    return
  }
  post('permission', { permission }).catch(() => undefined)
}

function skipNotifications() {
  stage.value = null
}

export function startPwa() {
  const ua = navigator.userAgent
  platform.value = /Android/i.test(ua) ? 'android' : /iPhone|iPad|iPod/i.test(ua) ? 'ios' : 'other'
  inApp.value = IN_APP_BROWSER.test(ua)
  // the debug panel switch, it must not leave the "installed" mark behind
  const pretendApp = debugAppOn()
  standalone.value =
    pretendApp ||
    matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  if (standalone.value && !pretendApp) {
    rememberInstalled()
  }
  onNuxtReady(() => {
    offerHidden.value = !offerAllowed()
    if (standalone.value) {
      openApp()
    }
  })

  // the event can come before the bar is mounted, so the listener is added with the page
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault()
    installPrompt.value = event as InstallPromptEvent
  })
  window.addEventListener('appinstalled', onInstalled)

  // no worker object on a page that is not a secure context and in some in-app browsers
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined)
  }
}

async function askInstall(event: InstallPromptEvent) {
  // the browser lets one event open its window once
  installPrompt.value = null
  await event.prompt()
  const { outcome } = await event.userChoice
  send(outcome === 'accepted' ? 'prompt_accepted' : 'prompt_dismissed')
  trackPwa(outcome === 'accepted' ? 'PwaInstallAccepted' : 'PwaInstallDismissed')
  if (outcome === 'accepted') {
    offerHidden.value = true
  }
}

async function press() {
  if (inApp.value) {
    hint.value = 'inapp'
    send('inapp_hint')
    trackPwa('PwaInappHint')
    return
  }
  trackPwa('PwaInstallClick')
  if (platform.value === 'ios') {
    hint.value = 'ios'
    send('ios_hint')
    return
  }
  send('press')
  if (!installPrompt.value) {
    hint.value = 'menu'
    return
  }
  await askInstall(installPrompt.value)
}

async function installFromHint() {
  const event = installPrompt.value
  hint.value = null
  if (event) {
    await askInstall(event)
  }
}

function closeStrip() {
  stripClosed.value = true
}

export function usePwa() {
  return {
    offerVisible: computed(() => !offerHidden.value),
    stripVisible: computed(() => !offerHidden.value && !stripClosed.value),
    popupOpen: readonly(popupOpen),
    setPopupOpen: (open: boolean) => {
      popupOpen.value = open
    },
    hint: readonly(hint),
    platform: readonly(platform),
    canInstall: computed(() => installPrompt.value !== null),
    stage: readonly(stage),
    registerFields: readonly(registerFields),
    registerRejected: readonly(registerRejected),
    press,
    installFromHint,
    closeStrip,
    register,
    enableNotifications,
    skipNotifications,
    closeHint: () => {
      hint.value = null
    },
  }
}
