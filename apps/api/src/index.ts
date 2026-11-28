import { serve } from '@hono/node-server'
import { app } from './app.ts'
import { sendCabinetGamesReport } from './cabinet/games-report.ts'
import { env } from './env.ts'
import { resendFailedLeads } from './lead-resend.ts'
import { resendFailedOrders } from './order-resend.ts'
import { refreshAppOrderStatuses } from './order-status-refresh.ts'
import { pushIsConfigured, sendDuePushes } from './push/send.ts'

const RESEND_EVERY_MS = 60_000

serve({ fetch: app.fetch, port: env.PORT })

function repeatWithoutOverlap(task: () => Promise<unknown>) {
  let running = false
  setInterval(() => {
    if (running) {
      return
    }
    running = true
    void task()
      .catch(error => console.error('Фоновая задача упала, следующий такт начнёт заново', error))
      .finally(() => {
        running = false
      })
  }, RESEND_EVERY_MS)
}

function startResendTimers() {
  repeatWithoutOverlap(resendFailedOrders)
  repeatWithoutOverlap(resendFailedLeads)
  repeatWithoutOverlap(sendCabinetGamesReport)
}

const resends = env.GATEWAY_LIVE && env.NODE_ENV === 'production'
if (resends) {
  startResendTimers()
}
console.log(`Шлюз: ${env.GATEWAY_LIVE ? 'live' : 'test'}, досылка ${resends ? 'вкл' : 'выкл'}`)

const statuses = resends && env.OPENCART_ACCOUNT_KEY !== undefined
if (statuses) {
  repeatWithoutOverlap(refreshAppOrderStatuses)
}
console.log(`Статусы заказов из приложения: ${statuses ? 'вкл' : 'выкл'}`)

const pushes = env.PUSH_LIVE && pushIsConfigured()
if (pushes) {
  repeatWithoutOverlap(() => sendDuePushes())
}
console.log(
  `Пуши: ${pushes ? 'рассылка вкл' : env.PUSH_LIVE ? 'PUSH_LIVE включён, но ключей VAPID нет, рассылка не запущена' : 'рассылка выкл'}`
)
