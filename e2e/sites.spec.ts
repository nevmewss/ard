import { expect, test } from './fixtures'
import { siteBySlug } from './sites.ts'
import type { Page } from '@playwright/test'

const GATEWAY_CONTROL_URL = 'http://localhost:3102/control/gateway'

type GatewayOrderBody = {
  type: string
  project: string
  transaction_id: string
  ecommerceItems: { item_id: string; price: number; quantity: number }[]
  fop: string
  fopDiscount: string
}

function waitForCatalogSignal(page: Page) {
  return page.waitForResponse(
    response => response.url().includes('/api/catalog') && response.request().method() === 'GET'
  )
}

async function gatewayBodiesEndingWith(attemptId: string): Promise<GatewayOrderBody[]> {
  const response = await fetch(GATEWAY_CONTROL_URL)
  const bodies = (await response.json()) as GatewayOrderBody[]
  return bodies.filter(body => typeof body.transaction_id === 'string' && body.transaction_id.endsWith(attemptId))
}

test('EW-2 one order of Epsilon Musk reaches the gateway once under the site project and price', async ({
  page,
}, testInfo) => {
  const site = siteBySlug(testInfo.project.name)

  const catalogSignal = waitForCatalogSignal(page)
  await page.goto('/catalog/unisex')
  await catalogSignal
  await page
    .getByRole('article')
    .filter({ has: page.getByRole('heading', { name: /Epsilon Musk/ }) })
    .getByRole('button', { name: site.buyLabel })
    .click()

  const cart = page.getByRole('dialog').first()
  if (!(await cart.isVisible())) {
    await page.getByRole('button', { name: 'Відкрити кошик' }).click()
  }
  await cart.getByRole('button', { name: 'Оформити замовлення' }).click()

  await cart.getByLabel(/^Ім.я$/).fill('Тест')
  await cart.getByLabel('Прізвище').fill('Перевірка')
  await cart.getByLabel('Номер мобільного').fill('0635818420')
  await cart.getByRole('button', { name: 'Продовжити' }).click()

  const areaInput = cart.getByLabel('Область')
  await areaInput.click()
  await areaInput.pressSequentially('Ки')
  await cart.getByRole('button', { name: /^Київськ/ }).click()
  await cart.getByLabel('Місто').fill('Київ')
  await cart.getByLabel(site.warehouseLabel).fill('Відділення №1')
  if (site.paymentStep) {
    await cart.getByRole('button', { name: 'Перейти до оплати' }).click()
    await cart.getByRole('radio', { name: /Післяплата на Новій Пошті/ }).check()
  }
  await cart.getByRole('button', { name: 'Перейти до підтвердження' }).click()

  const orderRequestPromise = page.waitForRequest(
    request => request.url().includes('/api/orders') && request.method() === 'POST'
  )
  const orderResponsePromise = page.waitForResponse(
    response => response.url().includes('/api/orders') && response.request().method() === 'POST'
  )
  await cart.getByRole('button', { name: 'Підтвердити замовлення' }).click()
  const orderRequest = await orderRequestPromise
  const orderResponse = await orderResponsePromise
  expect(orderResponse.status()).toBe(200)

  const { attemptId } = orderRequest.postDataJSON() as { attemptId: string }
  const { orderNumber } = (await orderResponse.json()) as { orderNumber: string | null }
  if (!attemptId || !orderNumber) {
    throw new Error('order request has no attemptId or order response has no orderNumber')
  }

  const thanks = page.getByRole('dialog', { name: 'Дякуємо за замовлення!' })
  await expect(thanks).toBeVisible()
  await expect(thanks).toContainText(orderNumber)

  await expect.poll(async () => (await gatewayBodiesEndingWith(attemptId)).length, { timeout: 10_000 }).toBe(1)
  const [body] = await gatewayBodiesEndingWith(attemptId)

  expect(body?.type).toBe('order')
  expect(body?.project).toBe(site.gatewayProject)
  expect(body?.ecommerceItems.map(item => [item.item_id, item.price, item.quantity])).toEqual([
    ['9201', 173 + site.priceOffset, 1],
  ])

  if (site.paymentStep) {
    expect(body?.fop).toBe('Оплата на ФОП - Ні')
    expect(body?.fopDiscount).toBe('')
  }
})
