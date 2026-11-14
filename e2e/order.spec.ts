import { and, eq } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/node-postgres'
import { siteSettings, sites } from '../apps/api/src/db/schema.ts'
import { expect, test } from './fixtures'
import { installPixelStubs, isMetaRecord, isTikTokRecord } from './pixel-stubs'
import type { BrowserContext, Locator, Page } from '@playwright/test'

const GATEWAY_CONTROL_URL = 'http://localhost:3102/control/gateway'
const SITE_BASE_URL = 'http://localhost:3100'
const DATABASE_URL = 'postgresql://limans:limans@localhost:5432/limans_e2e'

type EcommerceItem = { item_id: string; item_name?: string; price: number; quantity: number }
type GatewayOrderBody = {
  type: string
  project: string
  env?: string
  name: string
  surname: string
  phone: string
  area: string
  city: string
  warehouse: string
  comment: string
  ecommerceItems: EcommerceItem[]
  premiumSet: string
  fees?: string
  bottleFee?: number
  sprayFee?: number
  packingFee?: number
  fop: string
  value: number
  transaction_id: string
  attribution?: unknown
}

function isGatewayOrderBody(body: unknown): body is GatewayOrderBody {
  return (
    typeof body === 'object' &&
    body !== null &&
    (body as { type?: unknown }).type === 'order' &&
    Array.isArray((body as { ecommerceItems?: unknown }).ecommerceItems)
  )
}

async function gatewayOrderBodiesWithSku(sku: string): Promise<GatewayOrderBody[]> {
  const response = await fetch(GATEWAY_CONTROL_URL)
  const bodies = (await response.json()) as unknown[]
  return bodies.filter(
    (body): body is GatewayOrderBody =>
      isGatewayOrderBody(body) && body.ecommerceItems.some(item => item.item_id === sku)
  )
}

async function gatewayBodies(): Promise<unknown[]> {
  const response = await fetch(GATEWAY_CONTROL_URL)
  return (await response.json()) as unknown[]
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

async function selectBuiltInArea(scope: Page | Locator): Promise<string> {
  const areaInput = scope.getByLabel('Область')
  await areaInput.click()
  await areaInput.pressSequentially('Ки')
  const kyivOption = scope.getByRole('button', { name: /^Київськ/ })
  await kyivOption.waitFor({ state: 'visible' })
  const label = (await kyivOption.textContent())?.trim()
  if (!label) {
    throw new Error('the "Київськ..." area suggestion button has no text')
  }
  await kyivOption.click()
  return label
}

let page: Page

test.beforeAll(async ({ browser }) => {
  page = await browser.newPage({ baseURL: SITE_BASE_URL })
  await page.route(/^https?:\/\/(?!localhost)/, route => route.abort())
})

test.afterAll(async () => {
  await page.close()
})

test('EO-1 checkout confirms a mixed cart order and the gateway gets exactly one body despite a triple click', async () => {
  const catalogSignal1 = waitForCatalogSignal(page)
  await page.goto('/catalog/unisex')
  await catalogSignal1
  await page
    .getByRole('article')
    .filter({ has: page.getByRole('heading', { name: /Epsilon Musk/ }) })
    .getByRole('button', { name: 'Додати в кошик' })
    .click()

  const catalogSignal2 = waitForCatalogSignal(page)
  await page.goto('/catalog/mini')
  await catalogSignal2
  await page
    .getByRole('article')
    .filter({ has: page.getByRole('heading', { name: /Zeta Iris/ }) })
    .getByRole('button', { name: 'Додати в кошик' })
    .click()

  const cart = await ensureCartOpen(page)
  await cart.getByRole('combobox', { name: 'Кількість' }).first().selectOption('2')
  await cart.getByRole('button', { name: 'Оформити замовлення' }).click()

  await cart.getByLabel(/^Ім.я$/).fill('Тест')
  await cart.getByLabel('Прізвище').fill('Перевірка')
  await cart.getByLabel('Номер мобільного').fill('0635818420')
  await cart.getByRole('button', { name: 'Продовжити' }).click()

  const chosenArea = await selectBuiltInArea(cart)
  await cart.getByLabel('Місто').fill('Київ')
  await cart.getByLabel('Нова пошта').fill('Відділення №1')
  await cart.getByLabel('Коментар до замовлення').fill('Тест коментар')
  await cart.getByRole('checkbox', { name: 'Бажаєте додати парфумерний набір: 3-4 пробники 5-10 мл?' }).check()
  await cart.getByRole('button', { name: 'Перейти до підтвердження' }).click()

  const orderResponsePromise = waitForOrderResponse(page)
  await cart.getByRole('button', { name: 'Підтвердити замовлення' }).click({ clickCount: 3 })
  const orderResponse = await orderResponsePromise
  expect(orderResponse.status()).toBe(200)
  const orderBody = (await orderResponse.json()) as { orderNumber: string | null }
  if (!orderBody.orderNumber) {
    throw new Error('order response has no orderNumber')
  }

  const dialog = page.getByRole('dialog', { name: 'Дякуємо за замовлення!' })
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText(orderBody.orderNumber)

  const matches = await gatewayOrderBodiesWithSku('09202')
  expect(matches).toHaveLength(1)
  const [gatewayBody] = matches as [GatewayOrderBody]

  expect(gatewayBody.type).toBe('order')
  expect(gatewayBody.project).toBe('BEAUTY-PARFUM')
  expect(gatewayBody).not.toHaveProperty('env')
  expect(gatewayBody.name).toBe('Тест')
  expect(gatewayBody.surname).toBe('Перевірка')
  expect(gatewayBody.phone).toBe('0635818420')
  expect(gatewayBody.area).toBe(chosenArea)
  expect(gatewayBody.city).toBe('Київ')
  expect(gatewayBody.warehouse).toBe('Відділення №1')
  expect(gatewayBody.comment).toBe('Тест коментар')
  expect(gatewayBody.ecommerceItems.map(item => [item.item_id, item.price, item.quantity])).toEqual([
    ['9201', 173, 2],
    ['09202', 75, 1],
    ['PREMIUM-SET', 131, 1],
  ])
  expect(gatewayBody.premiumSet).toBe('Так, 131 грн')
  expect(gatewayBody.fees).toBe('Флакон: 3 × 14 = 42 грн; Спрей: 3 × 15 = 45 грн; Пакування: 24 грн')
  expect(gatewayBody.bottleFee).toBe(14)
  expect(gatewayBody.sprayFee).toBe(15)
  expect(gatewayBody.packingFee).toBe(24)
  expect(gatewayBody.fop).toBe('Оплата на ФОП - Ні')
  expect(gatewayBody.value).toBe(663)
})

async function setBeautySetting(key: string, value: number): Promise<void> {
  const db = drizzle(DATABASE_URL)
  try {
    const [site] = await db.select({ id: sites.id }).from(sites).where(eq(sites.slug, 'beauty'))
    if (!site) {
      throw new Error('site beauty is missing in the e2e database')
    }
    const updated = await db
      .update(siteSettings)
      .set({ value })
      .where(and(eq(siteSettings.key, key), eq(siteSettings.siteId, site.id)))
      .returning({ id: siteSettings.id })
    if (updated.length !== 1) {
      throw new Error(`beauty has no own ${key} row to update`)
    }
  } finally {
    await db.$client.end()
  }
}

test('EO-4 a tab open before the set price changed gets a 409 with the new total and pays the new price on the second confirm', async ({
  browser,
}) => {
  const stalePage = await browser.newPage({ baseURL: SITE_BASE_URL })
  try {
    await stalePage.route(/^https?:\/\/(?!localhost)/, route => route.abort())
    const pixels = await installPixelStubs(stalePage)

    const catalogSignal = waitForCatalogSignal(stalePage)
    await stalePage.goto('/catalog/unisex')
    await catalogSignal
    await stalePage
      .getByRole('article')
      .filter({ has: stalePage.getByRole('heading', { name: /Epsilon Musk/ }) })
      .getByRole('button', { name: 'Додати в кошик' })
      .click()

    const cart = await ensureCartOpen(stalePage)
    await cart.getByRole('button', { name: 'Оформити замовлення' }).click()
    await cart.getByLabel(/^Ім.я$/).fill('Тест')
    await cart.getByLabel('Прізвище').fill('Перевірка')
    await cart.getByLabel('Номер мобільного').fill('0635818420')
    await cart.getByRole('button', { name: 'Продовжити' }).click()
    await selectBuiltInArea(cart)
    await cart.getByLabel('Місто').fill('Київ')
    await cart.getByLabel('Нова пошта').fill('Відділення №1')
    await cart.getByRole('checkbox', { name: 'Бажаєте додати парфумерний набір: 3-4 пробники 5-10 мл?' }).check()
    await cart.getByRole('button', { name: 'Перейти до підтвердження' }).click()

    await expect(cart).toContainText(/Підсумкова сума:\s*357\s*грн/)
    await expect(cart).toContainText(/Преміальний набір 3-4 пробники 5-10 мл\s*131\s*грн/)

    const bodiesBefore = (await gatewayBodies()).length

    try {
      await setBeautySetting('cart.setPrice', 133)

      const firstResponsePromise = waitForOrderResponse(stalePage)
      await cart.getByRole('button', { name: 'Підтвердити замовлення' }).click()
      const firstResponse = await firstResponsePromise
      expect(firstResponse.status()).toBe(409)
      expect(await gatewayBodies()).toHaveLength(bodiesBefore)

      await expect(cart).toContainText(/Сума замовлення змінилась.{0,80}?359\s*грн/s)
      await expect(cart).toContainText(/Підсумкова сума:\s*359\s*грн/)
      await expect(cart).toContainText(/Преміальний набір 3-4 пробники 5-10 мл\s*133\s*грн/)

      const secondResponsePromise = waitForOrderResponse(stalePage)
      await cart.getByRole('button', { name: 'Підтвердити замовлення' }).click()
      const secondResponse = await secondResponsePromise
      expect(secondResponse.status()).toBe(200)
      await expect(stalePage.getByRole('dialog', { name: 'Дякуємо за замовлення!' })).toBeVisible()

      const newBodies = (await gatewayBodies()).slice(bodiesBefore)
      expect(newBodies).toHaveLength(1)
      const [gatewayBody] = newBodies as [GatewayOrderBody]
      expect(gatewayBody.premiumSet).toBe('Так, 133 грн')
      expect(gatewayBody.value).toBe(359)
      expect(gatewayBody.ecommerceItems.map(item => [item.item_id, item.price, item.quantity])).toEqual([
        ['9201', 173, 1],
        ['PREMIUM-SET', 133, 1],
      ])
      const pricesSum = gatewayBody.ecommerceItems.reduce((sum, item) => sum + item.price * item.quantity, 0)
      expect(pricesSum + 53).toBe(gatewayBody.value)

      await expect.poll(() => pixels.records.filter(isMetaRecord).filter(r => r.args[1] === 'Purchase')).toHaveLength(1)
      await expect
        .poll(() => pixels.records.filter(isTikTokRecord).filter(r => r.args[0] === 'CompletePayment'))
        .toHaveLength(1)
      const [metaPurchase] = pixels.records.filter(isMetaRecord).filter(r => r.args[1] === 'Purchase')
      const metaData = metaPurchase!.args[2] as { value: number; contents: unknown[] }
      expect(metaData.value).toBe(359)
      expect(metaData.contents).toContainEqual({ id: 'PREMIUM-SET', quantity: 1, item_price: 133 })
      const [tiktokPayment] = pixels.records.filter(isTikTokRecord).filter(r => r.args[0] === 'CompletePayment')
      const tiktokData = tiktokPayment!.args[1] as { value: number; contents: unknown[] }
      expect(tiktokData.value).toBe(359)
      expect(tiktokData.contents).toContainEqual(expect.objectContaining({ content_id: 'PREMIUM-SET', price: 133 }))
    } finally {
      await setBeautySetting('cart.setPrice', 131)
    }
  } finally {
    await stalePage.close()
  }
})

test('EO-6 the fop panel shows the site requisites from settings and the copy buttons put the exact text in the clipboard', async ({
  browser,
}) => {
  const context = await browser.newContext({
    baseURL: SITE_BASE_URL,
    permissions: ['clipboard-read', 'clipboard-write'],
  })
  try {
    const requisitesPage = await context.newPage()
    await requisitesPage.route(/^https?:\/\/(?!localhost)/, route => route.abort())

    const catalogSignal = waitForCatalogSignal(requisitesPage)
    await requisitesPage.goto('/catalog/unisex')
    await catalogSignal
    await requisitesPage
      .getByRole('article')
      .filter({ has: requisitesPage.getByRole('heading', { name: /Epsilon Musk/ }) })
      .getByRole('button', { name: 'Додати в кошик' })
      .click()

    const cart = await ensureCartOpen(requisitesPage)
    await cart.getByRole('button', { name: 'Оформити замовлення' }).click()
    await cart.getByLabel(/^Ім.я$/).fill('Тест')
    await cart.getByLabel('Прізвище').fill('Перевірка')
    await cart.getByLabel('Номер мобільного').fill('0635818420')
    await cart.getByRole('button', { name: 'Продовжити' }).click()
    await selectBuiltInArea(cart)
    await cart.getByLabel('Місто').fill('Київ')
    await cart.getByLabel('Нова пошта').fill('Відділення №1')
    await cart.getByRole('button', { name: 'Перейти до підтвердження' }).click()
    await cart.getByRole('checkbox', { name: /^Бажаю сплатити одразу на ФОП/ }).check()

    const ibanTitle = cart.getByText('МОНО БАНК IBAN', { exact: true })
    const cardTitle = cart.getByText('БАНКІВСЬКА ФОП КАРТА МОНО БАНК', { exact: true })
    await expect(ibanTitle).toBeVisible()
    await expect(cardTitle).toBeVisible()
    await expect(cart).toContainText(/ФОП Тест Реквізитів\s*UA213223130000026007233566001\s*ІПН \/ ЄДРПОУ 12345678/)
    await expect(cart).toContainText('4111 1111 1111 1111')

    const ibanBox = await ibanTitle.boundingBox()
    const cardBox = await cardTitle.boundingBox()
    expect(ibanBox).not.toBeNull()
    expect(cardBox).not.toBeNull()
    const ibanFirst = ibanBox!.y < cardBox!.y || (ibanBox!.y === cardBox!.y && ibanBox!.x < cardBox!.x)
    expect(ibanFirst).toBe(true)

    const panelText = await cart.innerText()
    expect(panelText).not.toContain('UA363220010000026008360023887')
    expect(panelText).not.toContain('5408')
    expect(panelText).not.toContain('3460701547')
    expect(panelText).not.toContain('Козейчук')

    const copyButtons = cart.getByRole('button', { name: /^Скопіювати/ })
    await expect(copyButtons).toHaveCount(2)

    await copyButtons.nth(0).click()
    await expect(cart.getByRole('button', { name: 'Скопійовано' })).toHaveCount(1)
    expect(await requisitesPage.evaluate(() => navigator.clipboard.readText())).toBe(
      'ФОП Тест Реквізитів\nUA213223130000026007233566001\nІПН / ЄДРПОУ 12345678'
    )

    await copyButtons.nth(1).click()
    expect(await requisitesPage.evaluate(() => navigator.clipboard.readText())).toBe('4111111111111111')
  } finally {
    await context.close()
  }
})

async function addZetaIrisFromMarkedEntry(page: Page, entryUrl: string, referer: string): Promise<void> {
  const catalogSignal = waitForCatalogSignal(page)
  await page.goto(entryUrl, { referer })
  await catalogSignal
  await page
    .getByRole('article')
    .filter({ has: page.getByRole('heading', { name: /Zeta Iris/ }) })
    .getByRole('button', { name: 'Додати в кошик' })
    .click()

  const openedCart = await ensureCartOpen(page)
  await openedCart.getByRole('button', { name: 'Закрити вікно' }).click()
  await expect(openedCart).toBeHidden()
}

async function checkoutAndFindGatewayBody(page: Page): Promise<GatewayOrderBody> {
  const cart = await ensureCartOpen(page)
  await cart.getByRole('button', { name: 'Оформити замовлення' }).click()
  await cart.getByLabel(/^Ім.я$/).fill('Тест')
  await cart.getByLabel('Прізвище').fill('Перевірка')
  await cart.getByLabel('Номер мобільного').fill('0635818420')
  await cart.getByRole('button', { name: 'Продовжити' }).click()
  await selectBuiltInArea(cart)
  await cart.getByLabel('Місто').fill('Київ')
  await cart.getByLabel('Нова пошта').fill('Відділення №1')
  await cart.getByRole('button', { name: 'Перейти до підтвердження' }).click()

  const orderResponsePromise = waitForOrderResponse(page)
  await cart.getByRole('button', { name: 'Підтвердити замовлення' }).click()
  const orderResponse = await orderResponsePromise
  expect(orderResponse.status()).toBe(200)
  const requestBody = orderResponse.request().postDataJSON() as { attemptId?: unknown }
  if (typeof requestBody.attemptId !== 'string') {
    throw new Error('the order request body has no attemptId')
  }
  const { attemptId } = requestBody

  const matches = (await gatewayBodies()).filter(
    (body): body is GatewayOrderBody => isGatewayOrderBody(body) && body.transaction_id.endsWith(attemptId)
  )
  expect(matches).toHaveLength(1)
  return matches[0]!
}

const SEVEN_DAYS_SECONDS = 7 * 24 * 60 * 60

async function attributionCookies(context: BrowserContext) {
  return (await context.cookies(SITE_BASE_URL)).filter(cookie => cookie.name === 'attribution')
}

test('EO-8 entry marks survive a page reload and reach the order', async ({ browser }) => {
  const context = await browser.newContext({ baseURL: SITE_BASE_URL })
  try {
    const reloadPage = await context.newPage()
    await reloadPage.route(/^https?:\/\/(?!localhost)/, route => route.abort())

    await addZetaIrisFromMarkedEntry(
      reloadPage,
      '/catalog/mini?utm_source=e2e-reload&ttclid=e2e-tt',
      'https://www.tiktok.com/'
    )

    await reloadPage.getByRole('link', { name: 'Унісекс Парфуми' }).click()
    await expect(reloadPage).toHaveURL(/\/catalog\/unisex(#.*)?$/)
    expect(new URL(reloadPage.url()).search).toBe('')
    await reloadPage.reload()
    expect(new URL(reloadPage.url()).search).toBe('')

    await reloadPage.getByRole('button', { name: 'Відкрити кошик' }).click()
    const reloadedCart = reloadPage.getByRole('dialog').first()
    await expect(reloadedCart).toContainText(/Zeta Iris/)
    await reloadedCart.getByRole('combobox', { name: 'Кількість' }).first().selectOption('2')

    const gatewayBody = await checkoutAndFindGatewayBody(reloadPage)
    expect(gatewayBody.attribution).toEqual({
      utm_source: 'e2e-reload',
      ttclid: 'e2e-tt',
      referer: 'https://www.tiktok.com/',
    })
  } finally {
    await context.close()
  }
})

test('EO-9 entry marks live in a 7 day cookie and a later visit with only a click mark and a search referer keeps the ad set', async ({
  browser,
}) => {
  const context = await browser.newContext({ baseURL: SITE_BASE_URL })
  try {
    const firstPage = await context.newPage()
    await firstPage.route(/^https?:\/\/(?!localhost)/, route => route.abort())
    const firstCatalogSignal = waitForCatalogSignal(firstPage)
    await firstPage.goto('/catalog/mini?utm_source=e2e-return&utm_campaign=e2e-back&gclid=e2e-g')
    await firstCatalogSignal

    const [firstCookie, ...otherFirstCookies] = await attributionCookies(context)
    expect(otherFirstCookies).toEqual([])
    expect(firstCookie).toBeDefined()
    expect(firstCookie!.httpOnly).toBe(true)
    expect(firstCookie!.sameSite).toBe('Lax')
    const nowSeconds = Date.now() / 1000
    expect(firstCookie!.expires).toBeGreaterThan(nowSeconds + SEVEN_DAYS_SECONDS - 300)
    expect(firstCookie!.expires).toBeLessThan(nowSeconds + SEVEN_DAYS_SECONDS + 300)

    await firstPage.close()

    const secondPage = await context.newPage()
    await secondPage.route(/^https?:\/\/(?!localhost)/, route => route.abort())
    const secondCatalogSignal = waitForCatalogSignal(secondPage)
    await secondPage.goto('/catalog/unisex?fbclid=e2e-later', { referer: 'https://www.google.com/' })
    await secondCatalogSignal

    const [secondCookie, ...otherSecondCookies] = await attributionCookies(context)
    expect(otherSecondCookies).toEqual([])
    expect(secondCookie).toBeDefined()
    expect(secondCookie!.expires).toBe(firstCookie!.expires)

    await secondPage
      .getByRole('article')
      .filter({ has: secondPage.getByRole('heading', { name: /Epsilon Musk/ }) })
      .getByRole('button', { name: 'Додати в кошик' })
      .click()

    const gatewayBody = await checkoutAndFindGatewayBody(secondPage)
    expect(gatewayBody.attribution).toEqual({
      utm_source: 'e2e-return',
      utm_campaign: 'e2e-back',
      gclid: 'e2e-g',
    })
  } finally {
    await context.close()
  }
})
