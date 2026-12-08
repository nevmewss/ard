import type { LeadKind } from '@limans/domain/lead'
import type { PwaInstallPlace, PwaPlatform, PwaPushState } from '@limans/domain/pwa'
import type { AttributionKey } from '@limans/domain/order'
import type { SettingValue } from '@limans/domain/site-settings'
import type { JournalChange, JournalProduct } from '@limans/contracts/admin-journal'
import type { OpencartState } from '@limans/contracts/admin-orders'
import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'

// the stock jsonb column JSON.parses strings the driver already decoded, so the string "5408810041856260" came back as a number
const settingValue = customType<{ data: SettingValue; driverData: SettingValue }>({
  dataType: () => 'jsonb',
  toDriver: value => JSON.stringify(value) as unknown as SettingValue,
  fromDriver: value => value,
})

export const sites = pgTable('sites', {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  slug: text().notNull().unique(),
  title: text().notNull(),
  tickerEnabled: boolean('ticker_enabled').notNull().default(true),
  noveltyEnabled: boolean('novelty_enabled').notNull().default(false),
})

export const visits = pgTable(
  'visits',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    siteId: integer('site_id')
      .notNull()
      .references(() => sites.id),
    browserId: uuid('browser_id').notNull(),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
    lastMarkAt: timestamp('last_mark_at', { withTimezone: true }).notNull(),
    activeSeconds: integer('active_seconds').notNull().default(0),
    pauses: jsonb().$type<{ at: string; seconds: number }[]>().notNull().default([]),
  },
  t => [
    index('visits_site_browser_last_mark_at_idx').on(t.siteId, t.browserId, t.lastMarkAt.desc()),
    index('visits_started_at_idx').on(t.startedAt),
  ]
)

export const sections = pgTable('sections', {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  slug: text().notNull().unique(),
  title: text().notNull(),
  // a combined section (EVELIN "Парфуми 100 мл" = women, men, unisex) has no products of its own:
  // switched on, it shows the products of its parts. An ordinary section has none.
  parts: text()
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
})

export const brands = pgTable(
  'brands',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    title: text().notNull(),
  },
  t => [uniqueIndex('brands_title_lower_unique').on(sql`lower(${t.title})`)]
)

export const products = pgTable(
  'products',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    sku: text().notNull(),
    sectionId: integer('section_id')
      .notNull()
      .references(() => sections.id),
    title: text().notNull(),
    brandId: integer('brand_id')
      .notNull()
      .references(() => brands.id),
    descriptionHtml: text('description_html').notNull(),
    isTop: boolean('is_top').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
  },
  t => [
    uniqueIndex('products_sku_active_unique')
      .on(t.sku)
      .where(sql`${t.isActive}`),
  ]
)

export const aromaGroups = pgTable(
  'aroma_groups',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    title: text().notNull(),
  },
  t => [uniqueIndex('aroma_groups_title_lower_unique').on(sql`lower(${t.title})`)]
)

export const productAromaGroups = pgTable(
  'product_aroma_groups',
  {
    productId: integer('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    aromaGroupId: integer('aroma_group_id')
      .notNull()
      .references(() => aromaGroups.id),
  },
  t => [primaryKey({ columns: [t.productId, t.aromaGroupId] })]
)

export const collections = pgTable('collections', {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  slug: text().notNull().unique(),
  title: text().notNull(),
})

export const productCollections = pgTable(
  'product_collections',
  {
    productId: integer('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    collectionId: integer('collection_id')
      .notNull()
      .references(() => collections.id, { onDelete: 'cascade' }),
  },
  t => [primaryKey({ columns: [t.productId, t.collectionId] })]
)

export const siteProducts = pgTable(
  'site_products',
  {
    siteId: integer('site_id')
      .notNull()
      .references(() => sites.id, { onDelete: 'cascade' }),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    price: integer().notNull(),
    inTicker: boolean('in_ticker').notNull().default(false),
  },
  t => [primaryKey({ columns: [t.siteId, t.productId] })]
)

// sections a site shows, switched on and off in the admin. A site without rows here takes its sections from X-Site-Sections
export const siteSections = pgTable(
  'site_sections',
  {
    siteId: integer('site_id')
      .notNull()
      .references(() => sites.id, { onDelete: 'cascade' }),
    sectionId: integer('section_id')
      .notNull()
      .references(() => sections.id),
    enabled: boolean().notNull().default(true),
    position: integer().notNull(),
    menuTitle: text('menu_title').notNull(),
    menuVolume: text('menu_volume').notNull(),
    menuNote: text('menu_note').notNull().default(''),
    pageTitle: text('page_title').notNull(),
  },
  t => [primaryKey({ columns: [t.siteId, t.sectionId] })]
)

export const hitPositions = pgTable('hit_positions', {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  productId: integer('product_id')
    .notNull()
    .unique()
    .references(() => products.id, { onDelete: 'cascade' }),
  position: integer().notNull(),
})

export const images = pgTable(
  'images',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    siteId: integer('site_id').references(() => sites.id, { onDelete: 'cascade' }),
    path: text().notNull().unique(),
    width: integer().notNull(),
    height: integer().notNull(),
    alt: text(),
  },
  t => [unique().on(t.productId, t.siteId).nullsNotDistinct()]
)

export const orders = pgTable(
  'orders',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    siteId: integer('site_id')
      .notNull()
      .references(() => sites.id),
    attemptId: uuid('attempt_id').notNull(),
    status: text().$type<'new' | 'forwarded' | 'failed'>().notNull().default('new'),
    opencart: text().$type<OpencartState>(),
    orderNumber: text('order_number'),
    tildaNumber: text('tilda_number'),
    name: text().notNull(),
    surname: text().notNull(),
    phone: text().notNull(),
    area: text().notNull(),
    city: text().notNull(),
    warehouse: text().notNull(),
    comment: text().notNull(),
    premiumSet: boolean('premium_set').notNull(),
    fop: boolean().notNull(),
    bottle: integer().notNull(),
    spray: integer().notNull(),
    packing: integer().notNull(),
    fopDiscount: integer('fop_discount').notNull(),
    total: integer().notNull(),
    paymentScreenshot: text('payment_screenshot'),
    attribution: jsonb().$type<Partial<Record<AttributionKey, string>>>().notNull(),
    pageUrl: text('page_url').notNull(),
    visitId: integer('visit_id').references(() => visits.id),
    browserId: uuid('browser_id'),
    fromApp: boolean('from_app').notNull().default(false),
    opencartStatusId: integer('opencart_status_id'),
    opencartStatusCheckedAt: timestamp('opencart_status_checked_at', { withTimezone: true }),
    // the total OpenCart holds now: a manager on the phone may add or take out goods; null until the first answer
    opencartTotal: integer('opencart_total'),
    gatewayBody: jsonb('gateway_body').$type<Record<string, unknown>>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    sentAt: timestamp('sent_at', { withTimezone: true }).notNull().defaultNow(),
  },
  t => [
    unique().on(t.siteId, t.attemptId),
    // the PWA admin looks up the app orders of every install by its device, without it the leads page took 15-28 s
    index('orders_site_browser_idx').on(t.siteId, t.browserId),
    check('orders_status_known', sql`${t.status} in ('new', 'forwarded', 'failed')`),
    check('orders_opencart_known', sql`${t.opencart} in ('created', 'test', 'skipped', 'failed', 'unknown')`),
  ]
)

export const orderLines = pgTable(
  'order_lines',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    orderId: integer('order_id')
      .notNull()
      .references(() => orders.id, { onDelete: 'cascade' }),
    productId: integer('product_id').references(() => products.id, { onDelete: 'set null' }),
    kind: text().$type<'product' | 'prize' | 'certificate' | 'premium_set'>().notNull(),
    sku: text().notNull(),
    title: text().notNull(),
    price: integer().notNull(),
    quantity: integer().notNull(),
    sale: boolean().notNull().default(false),
  },
  t => [check('order_lines_kind_known', sql`${t.kind} in ('product', 'prize', 'certificate', 'premium_set')`)]
)

export const cabinetSessions = pgTable(
  'cabinet_sessions',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    tokenHash: text('token_hash').notNull().unique(),
    siteId: integer('site_id')
      .notNull()
      .references(() => sites.id),
    phone9: text().notNull(),
    opencartToken: text('opencart_token').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  t => [index('cabinet_sessions_expires_at_idx').on(t.expiresAt)]
)

export const cabinetWins = pgTable(
  'cabinet_wins',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    phone9: text().notNull(),
    siteId: integer('site_id')
      .notNull()
      .references(() => sites.id),
    month: text().notNull(),
    volumeMl: integer('volume_ml').notNull(),
    // no foreign key: deleting an order in the admin must not hand the month's gift back
    orderId: integer('order_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  t => [
    unique().on(t.phone9, t.siteId, t.month),
    check('cabinet_wins_volume_known', sql`${t.volumeMl} in (5, 10, 100)`),
    index('cabinet_wins_order_id_idx').on(t.orderId),
  ]
)

export const cabinetGamesReports = pgTable('cabinet_games_reports', {
  day: text().primaryKey(),
  sentAt: timestamp('sent_at', { withTimezone: true }).notNull().defaultNow(),
})

export const leads = pgTable(
  'leads',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    siteId: integer('site_id')
      .notNull()
      .references(() => sites.id),
    attemptId: uuid('attempt_id').notNull(),
    kind: text().$type<LeadKind>().notNull(),
    status: text().$type<'new' | 'forwarded' | 'failed'>().notNull().default('new'),
    name: text(),
    phone: text(),
    message: text().notNull(),
    pageUrl: text('page_url').notNull(),
    attribution: jsonb().$type<Partial<Record<AttributionKey, string>>>().notNull().default({}),
    gatewayBody: jsonb('gateway_body').$type<Record<string, unknown>>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    sentAt: timestamp('sent_at', { withTimezone: true }).notNull().defaultNow(),
  },
  t => [
    unique().on(t.siteId, t.attemptId),
    check(
      'leads_kind_known',
      sql`${t.kind} in ('footer', 'chat', 'director', 'replace', 'callback', 'review', 'wholesale', 'aroma', 'testers', 'payment')`
    ),
    check('leads_status_known', sql`${t.status} in ('new', 'forwarded', 'failed')`),
  ]
)

export const adminAccounts = pgTable(
  'admin_accounts',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    login: text().notNull().unique(),
    name: text().notNull(),
    passwordHash: text('password_hash').notNull(),
    isOwner: boolean('is_owner').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    isBuyer: boolean('is_buyer').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  t => [check('admin_accounts_buyer_not_owner', sql`not (${t.isBuyer} and ${t.isOwner})`)]
)

export const adminSessions = pgTable('admin_sessions', {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  accountId: integer('account_id')
    .notNull()
    .references(() => adminAccounts.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const adminJournal = pgTable(
  'admin_journal',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    accountId: integer('account_id')
      .notNull()
      .references(() => adminAccounts.id),
    login: text().notNull(),
    name: text().notNull(),
    action: text().notNull(),
    scope: text().$type<'none' | 'common' | 'site'>().notNull(),
    siteId: integer('site_id').references(() => sites.id),
    products: jsonb().$type<JournalProduct[]>().notNull().default([]),
    changes: jsonb().$type<JournalChange[]>().notNull().default([]),
  },
  t => [
    check('admin_journal_scope_known', sql`${t.scope} in ('none', 'common', 'site')`),
    check('admin_journal_site_matches_scope', sql`(${t.scope} = 'site') = (${t.siteId} is not null)`),
    index('admin_journal_created_at_idx').on(t.createdAt),
  ]
)

export const siteSettings = pgTable(
  'site_settings',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    key: text().notNull(),
    siteId: integer('site_id').references(() => sites.id, { onDelete: 'cascade' }),
    value: settingValue().notNull(),
  },
  t => [unique().on(t.key, t.siteId).nullsNotDistinct()]
)

export const superSaleProducts = pgTable(
  'super_sale_products',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    siteId: integer('site_id')
      .notNull()
      .references(() => sites.id, { onDelete: 'cascade' }),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    salePrice: integer('sale_price').notNull(),
  },
  t => [unique().on(t.siteId, t.productId)]
)

export const noveltyProducts = pgTable(
  'novelty_products',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    siteId: integer('site_id')
      .notNull()
      .references(() => sites.id, { onDelete: 'cascade' }),
    productId: integer('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
  },
  t => [unique().on(t.siteId, t.productId)]
)

export const catalogTiles = pgTable(
  'catalog_tiles',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    siteId: integer('site_id')
      .notNull()
      .references(() => sites.id, { onDelete: 'cascade' }),
    key: text().notNull(),
    image: text(),
    priceText: text('price_text').notNull().default(''),
  },
  t => [unique().on(t.siteId, t.key)]
)

export const pwaInstalls = pgTable(
  'pwa_installs',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    siteId: integer('site_id')
      .notNull()
      .references(() => sites.id),
    browserId: uuid('browser_id').notNull(),
    platform: text().$type<PwaPlatform>().notNull(),
    pressedAt: timestamp('pressed_at', { withTimezone: true }),
    inappHintAt: timestamp('inapp_hint_at', { withTimezone: true }),
    promptResult: text('prompt_result').$type<'accepted' | 'dismissed'>(),
    promptAt: timestamp('prompt_at', { withTimezone: true }),
    installedAt: timestamp('installed_at', { withTimezone: true }),
    firstOpenAt: timestamp('first_open_at', { withTimezone: true }),
    registeredAt: timestamp('registered_at', { withTimezone: true }),
    name: text(),
    phone: text(),
    pushState: text('push_state').$type<PwaPushState>(),
    pushStateAt: timestamp('push_state_at', { withTimezone: true }),
    grantedAt: timestamp('granted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  t => [
    unique().on(t.siteId, t.browserId),
    check('pwa_installs_platform_known', sql`${t.platform} in ('android', 'ios', 'other')`),
    check('pwa_installs_prompt_result_known', sql`${t.promptResult} in ('accepted', 'dismissed')`),
    check('pwa_installs_push_state_known', sql`${t.pushState} in ('granted', 'denied', 'default', 'declined')`),
  ]
)

export const pwaSettings = pgTable(
  'pwa_settings',
  {
    id: integer().primaryKey().default(1),
    nameField: boolean('name_field').notNull().default(true),
    phoneField: boolean('phone_field').notNull().default(false),
    installPlace: text('install_place').$type<PwaInstallPlace>().notNull().default('top'),
  },
  t => [
    check('pwa_settings_single_row', sql`${t.id} = 1`),
    check('pwa_settings_install_place_known', sql`${t.installPlace} in ('top', 'bottom')`),
  ]
)

export const pushSubscriptions = pgTable(
  'push_subscriptions',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    siteId: integer('site_id')
      .notNull()
      .references(() => sites.id),
    browserId: uuid('browser_id').notNull(),
    endpoint: text().notNull().unique(),
    p256dh: text().notNull(),
    auth: text().notNull(),
    origin: text().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    disabledAt: timestamp('disabled_at', { withTimezone: true }),
    disabledReason: text('disabled_reason').$type<'denied' | 'default' | 'gone'>(),
  },
  t => [
    index('push_subscriptions_site_browser_idx').on(t.siteId, t.browserId),
    check('push_subscriptions_disabled_reason_known', sql`${t.disabledReason} in ('denied', 'default', 'gone')`),
  ]
)

export const pushTemplates = pgTable(
  'push_templates',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    title: text().notNull(),
    body: text().notNull(),
    image: text(),
    offerKind: text('offer_kind').$type<'gift' | 'discount' | 'delivery' | 'wheel' | 'none'>().notNull(),
    // one entry per bottle, ascending: 2 × 5 мл and 1 × 100 мл is [5, 5, 100]
    gifts: integer().array(),
    discountPercent: integer('discount_percent'),
    scheduleKind: text('schedule_kind').$type<'once' | 'daily' | 'after_consent'>(),
    sendAt: timestamp('send_at', { withTimezone: true }),
    dailyTime: text('daily_time'),
    delayHours: integer('delay_hours'),
    enabled: boolean().notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  t => [
    check('push_templates_offer_kind_known', sql`${t.offerKind} in ('gift', 'discount', 'delivery', 'wheel', 'none')`),
    check('push_templates_gifts_known', sql`${t.gifts} <@ array[5, 10, 100] and cardinality(${t.gifts}) <= 30`),
    check('push_templates_discount_percent_range', sql`${t.discountPercent} between 1 and 99`),
    check('push_templates_schedule_kind_known', sql`${t.scheduleKind} in ('once', 'daily', 'after_consent')`),
    check('push_templates_daily_time_format', sql`${t.dailyTime} ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'`),
    check('push_templates_delay_hours_not_negative', sql`${t.delayHours} >= 0`),
    check(
      'push_templates_gifts_match_kind',
      sql`(${t.offerKind} = 'gift') = (coalesce(cardinality(${t.gifts}), 0) > 0)`
    ),
    check(
      'push_templates_discount_percent_matches_kind',
      sql`(${t.offerKind} = 'discount') = (${t.discountPercent} is not null)`
    ),
  ]
)

export const pushDeliveries = pgTable(
  'push_deliveries',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    templateId: integer('template_id').notNull(),
    slot: timestamp({ withTimezone: true }).notNull(),
    siteId: integer('site_id')
      .notNull()
      .references(() => sites.id),
    browserId: uuid('browser_id').notNull(),
    subscriptionId: integer('subscription_id')
      .notNull()
      .references(() => pushSubscriptions.id),
    offerKind: text('offer_kind').$type<'gift' | 'discount' | 'delivery' | 'wheel' | 'none'>().notNull(),
    // one entry per bottle, ascending: 2 × 5 мл and 1 × 100 мл is [5, 5, 100]
    gifts: integer().array(),
    discountPercent: integer('discount_percent'),
    // the text that went in the push, after the {site} substitution; null for rows sent before the column existed
    body: text(),
    token: text().notNull().unique(),
    status: text().$type<'sending' | 'sent' | 'failed' | 'gone' | 'unknown'>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    openedAt: timestamp('opened_at', { withTimezone: true }),
    wheelMl: integer('wheel_ml'),
    orderId: integer('order_id'),
  },
  t => [
    unique().on(t.templateId, t.slot, t.siteId, t.browserId),
    index('push_deliveries_site_browser_idx').on(t.siteId, t.browserId),
    // "bought by push" asks for the delivery of each order
    index('push_deliveries_order_idx').on(t.orderId),
    check('push_deliveries_status_known', sql`${t.status} in ('sending', 'sent', 'failed', 'gone', 'unknown')`),
    check('push_deliveries_gifts_known', sql`${t.gifts} <@ array[5, 10, 100] and cardinality(${t.gifts}) <= 30`),
    check('push_deliveries_discount_percent_range', sql`${t.discountPercent} between 1 and 99`),
    check(
      'push_deliveries_gifts_match_kind',
      sql`(${t.offerKind} = 'gift') = (coalesce(cardinality(${t.gifts}), 0) > 0)`
    ),
    check(
      'push_deliveries_discount_percent_matches_kind',
      sql`(${t.offerKind} = 'discount') = (${t.discountPercent} is not null)`
    ),
  ]
)
