import { expect, test } from './fixtures'

const BACKEND_STOCK_URL = 'http://localhost:3101/stock'
const FAKE_STOCK_CONTROL_URL = 'http://localhost:3102/control/stock'

type FakeStockProduct = { readonly model: string; readonly quantity: number; readonly available: boolean }
type FakeStock = { readonly date: string; readonly products: readonly FakeStockProduct[] }

const NEUTRAL_STOCK: FakeStock = Object.freeze({
  date: 'e2e-reset',
  products: Object.freeze([Object.freeze({ model: 'e2e-none', quantity: 1, available: true })]),
})

function firstStock(): FakeStock {
  return {
    date: 'e2e-stock-first',
    products: [
      { model: '9101', quantity: 1000, available: false },
      { model: '9102', quantity: 50, available: true },
      { model: '9103', quantity: 50, available: true },
      { model: '9104', quantity: 50, available: true },
      { model: '9105', quantity: 50, available: true },
    ],
  }
}

async function setFakeStock(body: FakeStock) {
  await fetch(FAKE_STOCK_CONTROL_URL, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
}

async function waitForBackendHidden(expected: string[]) {
  await expect
    .poll(
      async () => {
        const response = await fetch(BACKEND_STOCK_URL, {
          headers: { 'X-Site': 'beauty', 'X-Site-Sections': 'men,unisex,mini,women,mini10' },
        })
        const body = (await response.json()) as { hidden: string[] }
        return body.hidden
      },
      { timeout: 10_000 }
    )
    .toEqual(expected)
}

test.beforeAll(async () => {
  await setFakeStock(firstStock())
  await waitForBackendHidden(['9101'])
})

test.afterAll(async () => {
  await setFakeStock(NEUTRAL_STOCK)
})

test('ES-1 the HTML served for /catalog/men omits the out-of-stock product', async ({ request }) => {
  const response = await request.get('/catalog/men')
  const html = await response.text()

  expect(html).toContain('Lambda Wood')
  expect(html).toContain('Mu Citrus')
  expect(html).toContain('Nu Leather')
  expect(html).toContain('Xi Vetiver')
  expect(html).not.toContain('Kappa Musk')
})
