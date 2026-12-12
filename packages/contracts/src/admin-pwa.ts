import type { GiftVolume, StatusGroup } from '@limans/domain/cabinet'
import type {
  PushOfferKind,
  PushScheduleKind,
  PushTemplateField,
  PushTemplateInput,
  PushTemplateProblem,
} from '@limans/domain/push-template'
import type { PwaInstallPlace } from '@limans/domain/pwa'
import type { PwaCounts, PwaDevice, PwaShares } from '@limans/domain/pwa-stats'
import type { AdminSite } from './admin-journal.ts'

type Rejected = { error: 'unauthorized' } | { error: 'buyers_pixels_only' } | { error: 'invalid_request' }

export type AdminPushTemplate = {
  id: number
  title: string
  body: string
  image: string | null
  offerKind: PushOfferKind
  /** One entry per bottle, ascending: [5, 5, 100]. */
  gifts: GiftVolume[] | null
  discountPercent: number | null
  scheduleKind: PushScheduleKind | null
  sendAt: string | null
  dailyTime: string | null
  delayHours: number | null
  enabled: boolean
  createdAt: string
  updatedAt: string
}

export type AdminPushTemplateRequest = PushTemplateInput

export type AdminPushTemplatesResponse = { templates: AdminPushTemplate[] } | Rejected

export type AdminPushTemplateResponse =
  | { template: AdminPushTemplate }
  | { error: 'invalid_template'; problems: { field: PushTemplateField; problem: PushTemplateProblem }[] }
  | { error: 'not_found' }
  | Rejected

export type AdminPushTemplateDeleteResponse = { ok: true } | { error: 'not_found' } | Rejected

export type AdminPushImageResponse = { path: string } | { error: 'invalid_image' } | { error: 'too_large' } | Rejected

export type AdminPwaSettings = { nameField: boolean; phoneField: boolean; installPlace: PwaInstallPlace }

export type AdminPwaSettingsResponse = AdminPwaSettings | Rejected

export type AdminPwaLeadPush = 'granted' | 'denied' | 'none'

/** The last app order of the device that reached the gateway; status is null until OpenCart answered once. */
export type AdminPwaLeadOrder = {
  number: string | null
  total: number
  status: StatusGroup | null
  push: boolean
  /** The gift of the push the order took, "100 мл", "Скидка 15%", "Беспл. доставка"; null without a push. */
  gift: string | null
}

export type AdminPwaLeadRow = {
  id: number
  site: AdminSite
  name: string | null
  phone: string | null
  device: PwaDevice
  installedAt: string | null
  registeredAt: string | null
  push: AdminPwaLeadPush
  /** When a push came back as "no such subscription" and the device has no live subscription left. */
  removedAt: string | null
  bought: boolean
  order: AdminPwaLeadOrder | null
}

/** App orders of the period, test ones left out; averageCheck in whole UAH, null without orders. */
export type AdminPwaOrderStats = { bought: number; boughtPush: number; averageCheck: number | null }

/**
 * The bar under the numbers, over the orders of the table rows (the newest app order of each lead, as the table shows it).
 * The status shares are taken of all such orders under the other filters, the sum and the average check - of the rows
 * the status filter leaves. Totals are the ones OpenCart holds now, our own until it answered.
 */
export type AdminPwaTableStats = {
  orders: number
  sum: number
  averageCheck: number | null
  shares: { done: number | null; refunded: number | null; failed: number | null }
}

export type AdminPwaStats = {
  counts: PwaCounts
  shares: PwaShares
  /** Devices that gave the consent for push inside the period, and how many of them deleted the app since. */
  consented: number
  removed: number
  /** Kyiv days of the chosen period up to today; without a start date, from the first push consent ever. */
  days: number
  orders: AdminPwaOrderStats
  table: AdminPwaTableStats
}

export type AdminPwaLeadsResponse =
  { rows: AdminPwaLeadRow[]; total: number; pageSize: number; stats: AdminPwaStats } | Rejected
