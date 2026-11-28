import type { AdminSectionsResponse } from '@limans/contracts/admin-sections'
import { Hono } from 'hono'
import { z } from 'zod'
import { createSection, listSections, pruneWithoutPhoto, saveSiteSections } from '../admin/sections.ts'
import { requireAccount, type AdminEnv } from '../middleware/admin-session.ts'

const itemSchema = z.strictObject({
  section: z.string(),
  enabled: z.boolean(),
  menuTitle: z.string(),
  menuVolume: z.string(),
  menuNote: z.string(),
  pageTitle: z.string(),
})
const siteSchema = z.strictObject({ site: z.string(), items: z.array(itemSchema).max(50) })
const newSchema = z.strictObject({ slug: z.string(), title: z.string() })
const pruneSchema = z.strictObject({ section: z.string() })

const invalid = { error: 'invalid_request' } as const

export const sectionsRoute = new Hono<AdminEnv>()
  .use(requireAccount)
  .get('/', async c => c.json((await listSections()) satisfies AdminSectionsResponse))
  .put('/', async c => {
    const parsed = siteSchema.safeParse(await c.req.json().catch(() => undefined))
    if (!parsed.success) {
      return c.json(invalid satisfies AdminSectionsResponse, 400)
    }
    const result = await saveSiteSections(parsed.data, c.get('account').id)
    if (!result.ok) {
      const { problem, section } = result
      return c.json({ error: 'invalid_sections', problem, section } satisfies AdminSectionsResponse, 422)
    }
    return c.json((await listSections()) satisfies AdminSectionsResponse)
  })
  .post('/', async c => {
    const parsed = newSchema.safeParse(await c.req.json().catch(() => undefined))
    if (!parsed.success) {
      return c.json(invalid satisfies AdminSectionsResponse, 400)
    }
    const result = await createSection(parsed.data.slug.trim(), parsed.data.title, c.get('account').id)
    if (!result.ok) {
      return c.json({ error: 'invalid_sections', problem: result.problem } satisfies AdminSectionsResponse, 422)
    }
    return c.json((await listSections()) satisfies AdminSectionsResponse)
  })
  .post('/prune', async c => {
    const parsed = pruneSchema.safeParse(await c.req.json().catch(() => undefined))
    if (!parsed.success) {
      return c.json(invalid satisfies AdminSectionsResponse, 400)
    }
    const result = await pruneWithoutPhoto(parsed.data.section, c.get('account').id)
    if (!result.ok) {
      const { problem, section } = result
      return c.json({ error: 'invalid_sections', problem, section } satisfies AdminSectionsResponse, 422)
    }
    return c.json(result.value satisfies AdminSectionsResponse)
  })
