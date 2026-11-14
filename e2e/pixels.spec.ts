import { randomUUID } from 'node:crypto'
import { expect, test } from './fixtures'
import {
  installPixelStubs,
  isMetaRecord,
  isTikTokRecord,
  type PixelRecord,
  type MetaRecord,
  type TikTokRecord,
} from './pixel-stubs'
import type { Locator, Page } from '@playwright/test'

const GATEWAY_CONTROL_URL = 'http://localhost:3102/control/gateway'

function metaEventsNamed(records: PixelRecord[], event: string): MetaRecord[] {
  return records.filter(isMetaRecord).filter(record => record.args[0] === 'track' && record.args[1] === event)
}

function tiktokEventsNamed(records: PixelRecord[], event: string): TikTokRecord[] {
  return records.filter(isTikTokRecord).filter(record => record.method === 'track' && record.args[0] === event)
}

function sortBy<T>(items: readonly T[], key: (item: T) => string): T[] {
  return [...items].sort((a, b) => key(a).localeCompare(key(b)))
}

function waitForCatalogSignal(page: Page) {
  return page.waitForResponse(
    response => response.url().includes('/api/catalog') && response.request().method() === 'GET'
  )
}

function waitForOrderResponse(page: Page) {
  return page.waitForResponse(
    response => response.url().includes('/api/orders') && response.request().method() === 'POST'
  )
}

async function ensureCartOpen(page: Page): Promise<Locator> {
  const cartDialog = page.getByRole('dialog').first()
  if (!(await cartDialog.isVisible())) {
    await page.getByRole('button', { name: 'Відкрити кошик' }).click()
  }
  return cartDialog
}

async function closeCartWindow(page: Page): Promise<void> {
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog').first()).toBeHidden()
}

async function selectBuiltInArea(scope: Page | Locator): Promise<void> {
  const areaInput = scope.getByLabel('Область')
  await areaInput.click()
  await areaInput.pressSequentially('Ки')
  const kyivOption = scope.getByRole('button', { name: /^Київськ/ })
  await kyivOption.waitFor({ state: 'visible' })
  await kyivOption.click()
}

async function setGatewayMode(mode: 'ok' | 'fail'): Promise<void> {
  await fetch(GATEWAY_CONTROL_URL, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ mode }),
  })
}

type GatewayOrderBody = {
  comment: string
  ecommerceItems: { item_id: string; quantity: number }[]
  value: number
  transaction_id: string
}

function isGatewayOrderBody(body: unknown): body is GatewayOrderBody {
  return typeof body === 'object' && body !== null && typeof (body as { comment?: unknown }).comment === 'string'
}

async function gatewayOrderBodyByComment(comment: string): Promise<GatewayOrderBody | undefined> {
  const response = await fetch(GATEWAY_CONTROL_URL)
  const bodies = (await response.json()) as unknown[]
  return bodies.find((body): body is GatewayOrderBody => isGatewayOrderBody(body) && body.comment === comment)
}

async function addBothProductsToCart(
  page: Page
): Promise<{ cart: Locator; alphaRoseTitle: string; gammaOudTitle: string }> {
  const catalogSignal = waitForCatalogSignal(page)
  await page.goto('/catalog/women')
  await catalogSignal

  const alphaRoseCard = page.getByRole('article').filter({ has: page.getByRole('heading', { name: /Alpha Rose/ }) })
  const alphaRoseTitle = (await alphaRoseCard.getByRole('heading').textContent())?.trim()
  if (!alphaRoseTitle) {
    throw new Error('Alpha Rose card heading has no text')
  }
  await alphaRoseCard.getByRole('button', { name: 'Додати в кошик' }).click()
  await closeCartWindow(page)

  const gammaOudCard = page.getByRole('article').filter({ has: page.getByRole('heading', { name: /Gamma Oud/ }) })
  const gammaOudTitle = (await gammaOudCard.getByRole('heading').textContent())?.trim()
  if (!gammaOudTitle) {
    throw new Error('Gamma Oud card heading has no text')
  }
  await gammaOudCard.getByRole('button', { name: 'Додати в кошик' }).click()

  const cart = await ensureCartOpen(page)
  await cart.getByRole('combobox', { name: 'Кількість' }).nth(1).selectOption('2')

  return { cart, alphaRoseTitle, gammaOudTitle }
}

async function fillCheckoutAndConfirm(page: Page, cart: Locator, comment: string): Promise<void> {
  await cart.getByRole('button', { name: 'Оформити замовлення' }).click()
  await cart.getByLabel(/^Ім.я$/).fill('Тест')
  await cart.getByLabel('Прізвище').fill('Перевірка')
  await cart.getByLabel('Номер мобільного').fill('0635818420')
  await cart.getByRole('button', { name: 'Продовжити' }).click()
  await selectBuiltInArea(cart)
  await cart.getByLabel('Місто').fill('Київ')
  await cart.getByLabel('Нова пошта').fill('Відділення №1')
  await cart.getByLabel('Коментар до замовлення').fill(comment)
  await cart.getByRole('button', { name: 'Перейти до підтвердження' }).click()

  const orderResponsePromise = waitForOrderResponse(page)
  await cart.getByRole('button', { name: 'Підтвердити замовлення' }).click()
  await orderResponsePromise
  await expect(page.getByRole('dialog', { name: 'Дякуємо за замовлення!' })).toBeVisible()
}

test('EP-4 a confirmed order fires exactly one Meta Purchase and one TikTok CompletePayment matching the gateway body', async ({
  page,
}) => {
  const pixels = await installPixelStubs(page)
  await setGatewayMode('ok')

  const { cart } = await addBothProductsToCart(page)
  const comment = `E2E-EP-4-${randomUUID()}`
  await fillCheckoutAndConfirm(page, cart, comment)

  const gatewayBody = await gatewayOrderBodyByComment(comment)
  if (!gatewayBody) {
    throw new Error(`gateway received no order body with comment ${comment}`)
  }

  await expect.poll(() => metaEventsNamed(pixels.records, 'Purchase')).toHaveLength(1)
  await expect.poll(() => tiktokEventsNamed(pixels.records, 'CompletePayment')).toHaveLength(1)
  const [metaPurchase] = metaEventsNamed(pixels.records, 'Purchase')
  const metaData = metaPurchase!.args[2] as {
    content_ids: string[]
    contents: { id: string; quantity: number }[]
    value: number
  }
  expect(metaData.content_ids).toEqual(gatewayBody.ecommerceItems.map(item => item.item_id))
  expect(metaData.contents.map(c => [c.id, c.quantity])).toEqual(
    gatewayBody.ecommerceItems.map(item => [item.item_id, item.quantity])
  )
  expect(metaData.value).toBe(gatewayBody.value)
  expect(metaPurchase!.args[3]).toEqual({ eventID: gatewayBody.transaction_id })

  const tiktokPurchases = tiktokEventsNamed(pixels.records, 'CompletePayment')
  expect(tiktokPurchases).toHaveLength(1)
  const tiktokData = tiktokPurchases[0]!.args[1] as {
    contents: { content_id: string; quantity: number }[]
    value: number
  }
  const expectedTiktokItems = sortBy(
    gatewayBody.ecommerceItems.map(item => ({ content_id: item.item_id, quantity: item.quantity })),
    item => item.content_id
  )
  expect(sortBy(tiktokData.contents, c => c.content_id).map(c => [c.content_id, c.quantity])).toEqual(
    expectedTiktokItems.map(c => [c.content_id, c.quantity])
  )
  expect(tiktokData.value).toBe(gatewayBody.value)
})
