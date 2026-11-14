import type {
  AdminCardDeleteResponse,
  AdminCardResponse,
  AdminCardSaveResponse,
} from '@limans/contracts/admin-product-card'
import type { AdminListSaveResponse, AdminProductsResponse } from '@limans/contracts/admin-products'
import { cardFieldProblem } from '@limans/domain/admin-import'
import { Hono } from 'hono'
import { z } from 'zod'
import { cardOptions, createCard, deleteCard, readCard, saveCard, type SaveResult } from '../admin/product-card.ts'
import { listProducts, saveListEdits } from '../admin/products.ts'
import { requireAccount, type AdminEnv } from '../middleware/admin-session.ts'

const PRICE_LIMIT = 1_000_000

const priceSchema = z.number().refine(value => cardFieldProblem('price', value) === null)

const updateSchema = z.object({
  sku: z.string(),
  title: z.string(),
  section: z.string(),
  brand: z.string(),
  aromaGroups: z.array(z.string()),
  collections: z.array(z.string()).optional(),
  descriptionHtml: z.string(),
  isTop: z.boolean(),
  photo: z.string().nullable().optional(),
  sites: z.array(
    z.object({
      site: z.string(),
      price: priceSchema,
      photo: z.string().nullable().optional(),
    })
  ),
})

const MAX_EDITS = 20000

const listEditSchema = z.union([
  z.object({ sku: z.string(), site: z.string(), field: z.literal('price'), value: priceSchema }),
  z.object({ sku: z.string(), site: z.string(), field: z.literal('inTicker'), value: z.boolean() }),
  z.object({ sku: z.string(), site: z.null(), field: z.literal('isTop'), value: z.boolean() }),
])

const wizardSchema = z.object({
  action: z.enum(['minus', 'plus', 'minusPercent', 'plusPercent']),
  amount: z.number().int().min(1).max(PRICE_LIMIT),
  group: z.string().trim().min(1).max(60),
  undo: z.boolean(),
})

const listSaveSchema = z
  .object({ edits: z.array(listEditSchema).min(1).max(MAX_EDITS), wizard: wizardSchema.optional() })
  .refine(({ edits, wizard }) => !wizard || edits.every(edit => edit.field === 'price'))

const notFound = { error: 'not_found' } as const

function saveError(result: Extract<SaveResult, { ok: false }>) {
  if ('notInOpencart' in result) {
    return { body: { error: 'not_in_opencart' }, status: 409 } as const
  }
  return 'taken' in result
    ? ({ body: { error: 'sku_taken', title: result.taken }, status: 409 } as const)
    : ({ body: { error: 'invalid_card', field: result.field }, status: 400 } as const)
}

export const productsRoute = new Hono<AdminEnv>()
  .use(requireAccount)
  .get('/', async c => c.json((await listProducts()) satisfies AdminProductsResponse))
  .post('/', async c => {
    const parsed = updateSchema.safeParse(await c.req.json().catch(() => undefined))
    if (!parsed.success) {
      return c.json({ error: 'invalid_request' } satisfies AdminCardSaveResponse, 400)
    }
    const result = await createCard(parsed.data, c.get('account'))
    if (!result.ok) {
      const { body, status } = saveError(result)
      return c.json(body satisfies AdminCardSaveResponse, status)
    }
    return c.json({ product: result.card } satisfies AdminCardSaveResponse, 201)
  })
  .patch('/', async c => {
    const parsed = listSaveSchema.safeParse(await c.req.json().catch(() => undefined))
    if (!parsed.success) {
      return c.json({ error: 'invalid_request' } satisfies AdminListSaveResponse, 400)
    }
    const result = await saveListEdits(parsed.data.edits, c.get('account').id, parsed.data.wizard)
    if (!result.ok) {
      const { ok: _ok, ...error } = result
      return c.json(error satisfies AdminListSaveResponse, 400)
    }
    return c.json({ products: result.products } satisfies AdminListSaveResponse)
  })
  .get('/:sku', async c => {
    const product = await readCard(c.req.param('sku'))
    if (!product) {
      return c.json(notFound satisfies AdminCardResponse, 404)
    }
    return c.json({ product, options: await cardOptions() } satisfies AdminCardResponse)
  })
  .patch('/:sku', async c => {
    const parsed = updateSchema.safeParse(await c.req.json().catch(() => undefined))
    if (!parsed.success) {
      return c.json({ error: 'invalid_request' } satisfies AdminCardSaveResponse, 400)
    }
    const result = await saveCard(c.req.param('sku'), parsed.data, c.get('account'))
    if (!result) {
      return c.json(notFound satisfies AdminCardSaveResponse, 404)
    }
    if (!result.ok) {
      const { body, status } = saveError(result)
      return c.json(body satisfies AdminCardSaveResponse, status)
    }
    return c.json({ product: result.card } satisfies AdminCardSaveResponse)
  })
  .delete('/:sku', async c => {
    if (!(await deleteCard(c.req.param('sku'), c.get('account').id))) {
      return c.json(notFound satisfies AdminCardDeleteResponse, 404)
    }
    return c.json({ ok: true } satisfies AdminCardDeleteResponse)
  })
