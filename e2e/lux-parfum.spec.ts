import { expect, test } from './fixtures'
import type { Locator, Page } from '@playwright/test'

const GATEWAY_CONTROL_URL = 'http://localhost:3102/control/gateway'
const PHONE = '0635818420'

type GatewayBody = {
  type?: string
  event?: string
  project?: string
  transaction_id?: string
  value?: number
  ecommerceItems?: { item_id: string; price: number; quantity: number }[]
}

async function gatewayBodies(): Promise<GatewayBody[]> {
  const response = await fetch(GATEWAY_CONTROL_URL)
  return (await response.json()) as GatewayBody[]
}

function waitForCatalogSignal(page: Page) {
  return page.waitForResponse(
    response => response.url().includes('/api/catalog') && response.request().method() === 'GET'
  )
}

function card(page: Page, aroma: string): Locator {
  return page.getByRole('article').filter({ has: page.getByRole('heading', { name: new RegExp(aroma) }) })
}

async function ensureCartOpen(page: Page): Promise<Locator> {
  const cart = page.getByRole('dialog').first()
  if (!(await cart.isVisible())) {
    await page.getByRole('button', { name: 'Відкрити кошик' }).click()
  }
  await expect(cart).toBeVisible()
  return cart
}

async function settleLoading(page: Page, input: Locator) {
  if (!frozenPages.has(page)) {
    return
  }
  while ((await input.getAttribute('placeholder'))?.includes('Завантаження')) {
    await page.clock.runFor(10)
  }
}

async function goToConfirmStep(page: Page): Promise<Locator> {
  const cart = await ensureCartOpen(page)
  await cart.getByRole('button', { name: 'Оформити замовлення' }).click()
  await cart.getByLabel(/^Ім.я$/).fill('Тест')
  await cart.getByLabel('Прізвище').fill('Перевірка')
  await cart.getByLabel('Номер мобільного').fill(PHONE)
  await cart.getByRole('button', { name: 'Продовжити' }).click()

  const areaInput = cart.getByLabel('Область')
  await settleLoading(page, areaInput)
  await areaInput.click()
  await areaInput.pressSequentially('Ки')
  if (frozenPages.has(page)) {
    await page.clock.runFor(500)
  }
  await cart.getByRole('button', { name: /^Київськ/ }).click()
  const cityInput = cart.getByLabel('Місто')
  await settleLoading(page, cityInput)
  await cityInput.fill('Київ')
  const warehouseInput = cart.getByLabel('Нова пошта')
  await settleLoading(page, warehouseInput)
  await warehouseInput.fill('Відділення №1')
  await cart.getByRole('button', { name: 'Перейти до підтвердження' }).click()
  return cart
}

async function confirmOrder(cart: Locator): Promise<string> {
  const orderRequestPromise = cart
    .page()
    .waitForRequest(request => request.url().includes('/api/orders') && request.method() === 'POST')
  await cart.getByRole('button', { name: 'Підтвердити замовлення' }).click()
  const { attemptId } = (await orderRequestPromise).postDataJSON() as { attemptId: string }
  if (!attemptId) {
    throw new Error('order request has no attemptId')
  }
  return attemptId
}

async function orderBodyOf(attemptId: string): Promise<GatewayBody> {
  const find = () =>
    gatewayBodies().then(bodies =>
      bodies.filter(body => typeof body.transaction_id === 'string' && body.transaction_id.endsWith(attemptId))
    )
  await expect.poll(async () => (await find()).length, { timeout: 10_000 }).toBe(1)
  const [body] = await find()
  return body as GatewayBody
}

function lineOf(body: GatewayBody, sku: string) {
  return body.ecommerceItems?.find(item => item.item_id === sku)
}

const frozenPages = new WeakSet<Page>()

async function freezeClock(page: Page) {
  frozenPages.add(page)
  const start = new Date('2026-10-04T10:00:00Z')
  await page.clock.install({ time: start })
  await page.clock.pauseAt(new Date(start.getTime() + 1000))
}
async function untilSettled(page: Page, signal: Promise<unknown>) {
  let settled = false
  void signal.then(() => {
    settled = true
  })
  while (!settled) {
    await page.clock.runFor(10)
  }
  await signal
}

async function openFrozen(page: Page, path: string) {
  const catalogSignal = waitForCatalogSignal(page)
  void page.goto(path).catch(() => undefined)
  await untilSettled(page, catalogSignal)
}

async function expectSalePrice(item: Locator) {
  await expect(item).toContainText('151 грн')
  await expect(item.locator('s')).toHaveText('201 грн')
  await expect(item).toContainText('−25%')
  await expect(item).toContainText('★ супер знижка')
}
test.beforeEach(async () => {
  await fetch(GATEWAY_CONTROL_URL, { method: 'DELETE' })
})

test('EX-5 a sale card shows the sale price and the order is accepted at it', async ({ page }) => {
  await freezeClock(page)
  await openFrozen(page, '/catalog/unisex')
  await expectSalePrice(card(page, 'Eta Vetiver'))
  await card(page, 'Eta Vetiver').getByRole('button', { name: 'Купити' }).click()

  const cart = await goToConfirmStep(page)
  await expect(cart).toContainText(/Підсумкова сума:\s*204\s*грн/)
  const attemptId = await confirmOrder(cart)

  const body = await orderBodyOf(attemptId)
  expect(lineOf(body, '9203')).toMatchObject({ item_id: '9203', price: 151, quantity: 1 })
  expect(body.value).toBe(204)
  await expect(page.getByRole('dialog', { name: 'Дякуємо за замовлення!' })).toBeVisible()
})
