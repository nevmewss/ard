import type { GiftVolume } from '@limans/domain/cabinet'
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
  giftMl: GiftVolume | null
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

export type AdminPwaLeadRow = {
  id: number
  site: AdminSite
  name: string | null
  phone: string | null
  device: PwaDevice
  installedAt: string | null
  registeredAt: string | null
  push: AdminPwaLeadPush
  bought: boolean
}

export type AdminPwaStats = { counts: PwaCounts; shares: PwaShares }

export type AdminPwaLeadsResponse =
  { rows: AdminPwaLeadRow[]; total: number; pageSize: number; stats: AdminPwaStats } | Rejected
