import { eq } from 'drizzle-orm'
import { db } from '../src/db/client.ts'
import { pushTemplates } from '../src/db/schema.ts'
import { deliverPush, loadPushRecipients, pushIsConfigured, webPushTransport } from '../src/push/send.ts'

const [siteSlug, browserId, templateId] = process.argv.slice(2)
if (!siteSlug || !browserId || !/^\d+$/.test(templateId ?? '')) {
  console.error('Usage: push-send-test.ts <site slug> <browserId> <template id>')
  process.exit(1)
}
if (!pushIsConfigured()) {
  console.error('VAPID_* variables are not set')
  process.exit(1)
}

const [template] = await db
  .select()
  .from(pushTemplates)
  .where(eq(pushTemplates.id, Number(templateId)))
const recipient = (await loadPushRecipients()).find(item => item.siteSlug === siteSlug && item.browserId === browserId)
if (!template || !recipient) {
  console.error(template ? 'No device with a live subscription for this site and browserId' : 'No such template')
  process.exit(1)
}

const status = await deliverPush(template, recipient, new Date(), webPushTransport)
console.log(`Push to ${siteSlug} ${browserId} from template ${template.id}: ${status}`)
await db.$client.end()
