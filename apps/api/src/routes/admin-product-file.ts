import type { ImportApplyResponse, ImportPreviewResponse, ProductExportError } from '@limans/contracts/admin-import'
import type { FileCell } from '@limans/domain/admin-import'
import { Hono, type Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { createMiddleware } from 'hono/factory'
import { z } from 'zod'
import {
  applyImport,
  exportTable,
  MissingSiteRow,
  previewImport,
  productsCsv,
  productsWorkbook,
  readProductFile,
} from '../admin/product-file.ts'
import { env } from '../env.ts'
import { requireAccount, requireOwner, type AdminEnv } from '../middleware/admin-session.ts'

const FILE_MAX_BYTES = 5 * 1024 * 1024
const BODY_MAX_BYTES = FILE_MAX_BYTES + 1024 * 1024
const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

const exportSchema = z.object({
  format: z.enum(['xlsx', 'csv']),
  section: z.string().optional(),
  q: z.string().optional(),
  top: z.enum(['0', '1']).optional(),
})

const tooLarge = { error: 'too_large', limit: FILE_MAX_BYTES } as const
const invalidRequest = { error: 'invalid_request' } as const

const noStore = createMiddleware(async (c, next) => {
  c.header('Cache-Control', 'no-store')
  await next()
})

const fileBody = bodyLimit({
  maxSize: BODY_MAX_BYTES,
  onError: c => c.json(tooLarge satisfies ImportPreviewResponse, 413),
})

const UNIQUE_VIOLATION = '23505'

function driverCode(error: unknown): string {
  const cause = error instanceof Error ? error.cause : undefined
  return typeof cause === 'object' && cause !== null && 'code' in cause ? String(cause.code) : 'unknown'
}

// a driver error carries the query parameters, which hold the file's cells, so only its code is logged
function failed(c: Context, action: string, error: unknown) {
  console.error(`Admin ${action} failed (${error instanceof MissingSiteRow ? error.message : driverCode(error)})`)
  return c.json({ error: 'internal' } satisfies ImportApplyResponse, 500)
}

async function uploadForm(c: Context): Promise<Record<string, unknown> | null> {
  if (!c.req.header('content-type')?.toLowerCase().startsWith('multipart/form-data')) {
    return null
  }
  return c.req.parseBody().catch(() => null)
}

type Upload = { bytes: Uint8Array; table: FileCell[][] } | { response: Response }

async function readUpload(c: Context, file: File): Promise<Upload> {
  if (file.size > FILE_MAX_BYTES) {
    return { response: c.json(tooLarge satisfies ImportPreviewResponse, 413) }
  }
  const bytes = new Uint8Array(await file.arrayBuffer())
  const read = readProductFile(bytes, env.PRODUCT_FILE_MAX_ROWS)
  if ('status' in read) {
    return { response: c.json(read.body satisfies ImportPreviewResponse, read.status) }
  }
  return { bytes, table: read.table }
}

export const productFileRoute = new Hono<AdminEnv>()
  .get('/export', noStore, requireAccount, async c => {
    const parsed = exportSchema.safeParse(c.req.query())
    if (!parsed.success) {
      return c.json(invalidRequest satisfies ProductExportError, 400)
    }
    const query = parsed.data
    try {
      const file = await exportTable({
        section: query.section || null,
        query: query.q ?? '',
        topOnly: query.top === '1',
      })
      const total = file.table.length - 1
      if (total > env.PRODUCT_FILE_MAX_ROWS) {
        return c.json(
          { error: 'too_many_rows', limit: env.PRODUCT_FILE_MAX_ROWS, total } satisfies ProductExportError,
          413
        )
      }
      if (query.format === 'csv') {
        c.header('Content-Type', 'text/csv; charset=utf-8')
        c.header('Content-Disposition', 'attachment; filename="products.csv"')
        return c.body(productsCsv(file))
      }
      c.header('Content-Type', XLSX_TYPE)
      c.header('Content-Disposition', 'attachment; filename="products.xlsx"')
      return c.body(new Uint8Array(productsWorkbook(file)))
    } catch (error) {
      return failed(c, 'products export', error)
    }
  })
  .post('/import/preview', noStore, requireAccount, requireOwner, fileBody, async c => {
    const file = (await uploadForm(c))?.file
    if (!(file instanceof File)) {
      return c.json(invalidRequest satisfies ImportPreviewResponse, 400)
    }
    const upload = await readUpload(c, file)
    if ('response' in upload) {
      return upload.response
    }
    try {
      return c.json({ preview: await previewImport(upload.bytes, upload.table) } satisfies ImportPreviewResponse)
    } catch (error) {
      return failed(c, 'products import preview', error)
    }
  })
  .post('/import', noStore, requireAccount, requireOwner, fileBody, async c => {
    const form = await uploadForm(c)
    const file = form?.file
    const token = form?.token
    if (!(file instanceof File) || typeof token !== 'string') {
      return c.json(invalidRequest satisfies ImportApplyResponse, 400)
    }
    const upload = await readUpload(c, file)
    if ('response' in upload) {
      return upload.response
    }
    try {
      const result = await applyImport(upload.bytes, upload.table, token, c.get('account').id)
      if (!result.ok) {
        return c.json({ error: 'preview_stale' } satisfies ImportApplyResponse, 409)
      }
      return c.json({ updated: result.updated, created: result.created } satisfies ImportApplyResponse)
    } catch (error) {
      // a card can create a file's new SKU between the token check and the insert; the advisory lock does not cover it
      if (driverCode(error) === UNIQUE_VIOLATION) {
        return c.json({ error: 'preview_stale' } satisfies ImportApplyResponse, 409)
      }
      return failed(c, 'products import', error)
    }
  })
