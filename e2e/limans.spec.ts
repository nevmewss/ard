import { expect, test } from './fixtures'
import type { Locator, Page } from '@playwright/test'

const GATEWAY_CONTROL_URL = 'http://localhost:3102/control/gateway'

type GatewayOrderBody = {
  type: string
  transaction_id: string
  fop: string
  fopDiscount: string
  paymentScreenshot?: unknown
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

async function goToPaymentStep(page: Page): Promise<Locator> {
  const catalogSignal = waitForCatalogSignal(page)
  await page.goto('/catalog/unisex')
  await catalogSignal
  await page
    .getByRole('article')
    .filter({ has: page.getByRole('heading', { name: /Epsilon Musk/ }) })
    .getByRole('button', { name: 'Купити' })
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
  await cart.getByLabel('Відділення').fill('Відділення №1')
  await cart.getByRole('button', { name: 'Перейти до оплати' }).click()
  return cart
}

async function amountAfter(cart: Locator, label: string): Promise<number> {
  const text = await cart.innerText()
  const match = text.match(new RegExp(`${label}:\\s*([\\d\\s]+?)\\s*грн`))
  if (!match?.[1]) {
    throw new Error(`no "${label}" amount in the cart text`)
  }
  return Number(match[1].replace(/\s/g, ''))
}

test.beforeEach(async () => {
  await fetch(GATEWAY_CONTROL_URL, { method: 'DELETE' })
})

test('EW-3 the payment step needs a method, the fop choice lowers the sum and the fop order reaches the gateway without a screenshot', async ({
  page,
}) => {
  const cart = await goToPaymentStep(page)
  const goToConfirm = cart.getByRole('button', { name: 'Перейти до підтвердження' })

  await goToConfirm.click()
  await expect(cart.getByText('Оберіть спосіб оплати.')).toBeVisible()
  await expect(goToConfirm).toBeVisible()
  await expect(cart.getByRole('button', { name: 'Підтвердити замовлення' })).toHaveCount(0)

  await cart.getByRole('radio', { name: /Післяплата на Новій Пошті/ }).check()
  const cashOnDeliverySum = await amountAfter(cart, 'Сума замовлення')

  await cart.getByRole('radio', { name: /Оплата на ФОП одразу/ }).check()
  await expect.poll(() => amountAfter(cart, 'Сума замовлення')).toBeLessThan(cashOnDeliverySum)
  const fopSum = await amountAfter(cart, 'Сума замовлення')

  await goToConfirm.click()
  await expect(cart.getByText(/Оплата:\s*на ФОП одразу, знижка 8%/)).toBeVisible()
  await expect(cart.getByRole('checkbox', { name: /Бажаю сплатити одразу на ФОП/ })).toHaveCount(0)
  expect(await amountAfter(cart, 'Підсумкова сума')).toBe(fopSum)

  const orderRequestPromise = page.waitForRequest(
    request => request.url().includes('/api/orders') && request.method() === 'POST'
  )
  await cart.getByRole('button', { name: 'Підтвердити замовлення' }).click()
  const { attemptId } = (await orderRequestPromise).postDataJSON() as { attemptId: string }
  if (!attemptId) {
    throw new Error('order request has no attemptId')
  }

  await expect.poll(async () => (await gatewayBodiesEndingWith(attemptId)).length, { timeout: 10_000 }).toBe(1)
  const [body] = await gatewayBodiesEndingWith(attemptId)

  expect(body?.fop).toBe('Оплата на ФОП - Так')
  expect(body?.fopDiscount).toBeTruthy()
  expect(body).not.toHaveProperty('paymentScreenshot')
})
