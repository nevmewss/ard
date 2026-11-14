import { randomUUID } from 'node:crypto'
import { expect, test } from './fixtures'
import type { Locator, Page } from '@playwright/test'

const GATEWAY_CONTROL_URL = 'http://localhost:3102/control/gateway'

type LeadGatewayBody = {
  type: string
  phone: string
  project: string
  env?: string
  name?: string
  message?: string
}

function isLeadGatewayBody(body: unknown): body is LeadGatewayBody {
  return typeof body === 'object' && body !== null && typeof (body as { phone?: unknown }).phone === 'string'
}

async function gatewayBodiesWithMessage(messageText: string): Promise<LeadGatewayBody[]> {
  const response = await fetch(GATEWAY_CONTROL_URL)
  const bodies = (await response.json()) as unknown[]
  return bodies.filter((body): body is LeadGatewayBody => isLeadGatewayBody(body) && body.message === messageText)
}

async function clearGatewayBodies() {
  await fetch(GATEWAY_CONTROL_URL, { method: 'DELETE' })
}

function waitForCatalogSignal(page: Page) {
  return page.waitForResponse(
    response => response.url().includes('/api/catalog') && response.request().method() === 'GET'
  )
}

function footerForm(page: Page): { form: Locator; submitButton: Locator } {
  const submitButton = page.getByRole('button', { name: 'Надіслати повідомлення', exact: true })
  return { form: page.locator('form').filter({ has: submitButton }), submitButton }
}

test.beforeEach(async () => {
  await clearGatewayBodies()
})

test('EL-1 the footer question form reaches the gateway exactly once despite a triple click', async ({ page }) => {
  const catalogSignal = waitForCatalogSignal(page)
  await page.goto('/')
  await catalogSignal

  const { form, submitButton } = footerForm(page)

  const phoneInput = form.getByLabel('Номер мобільного')
  await phoneInput.click()
  await phoneInput.pressSequentially('0635818420')

  const messageText = `E2E-EL-1-${randomUUID()}`
  await form.getByLabel('Текст повідомлення').fill(messageText)

  await submitButton.click({ clickCount: 3 })

  await expect.poll(() => gatewayBodiesWithMessage(messageText), { timeout: 10_000 }).toHaveLength(1)
  await page.waitForTimeout(2000)
  expect(await gatewayBodiesWithMessage(messageText)).toHaveLength(1)

  await expect(page.getByText('Дякуємо! Повідомлення надіслано.')).toBeVisible()

  const [body] = (await gatewayBodiesWithMessage(messageText)) as [LeadGatewayBody]
  expect(body.type).toBe('message')
  expect(body.phone).toBe('0635818420')
  expect(body.project).toBe('BEAUTY-PARFUM')
  expect(body).not.toHaveProperty('name')
  expect(body).not.toHaveProperty('env')
})
