import { describe, expect, test } from 'vitest'
import {
  ADDRESSES_MAX,
  ADDRESS_LINE_MAX,
  ADDRESS_NAME_MAX,
  JOURNAL_INLINE_MAX,
  DISCOUNT_MAX,
  FEE_MAX,
  HOURS_MAX,
  MONEY_MAX,
  PERCENT_MAX,
  PHONE_MAX,
  SET_TEXT_MAX,
  SET_TITLE_MAX,
  TIMER_MINUTES_MAX,
  RANGE_MAX,
  TEXT_MAX,
  PIXEL_KEYS,
  SETTINGS,
  formatSettingValue,
  isSettingKey,
  missingSettings,
  resolveSettings,
  settingChangeJournal,
  settingProblem,
  type SettingKey,
  type SettingValue,
} from '../src/site-settings.ts'

const RANGE_KEYS: SettingKey[] = [
  'home.visitors',
  'home.checkouts',
  'card.leftTop',
  'card.leftRegular',
  'card.orderedTop',
  'card.orderedRegular',
  'card.watchingTop',
  'card.watchingRegular',
]

function commonSettings(): Record<SettingKey, SettingValue> {
  return {
    'home.visitors': { min: 700, max: 900 },
    'home.checkouts': { min: 50, max: 60 },
    'card.leftTop': { min: 4, max: 8 },
    'card.leftRegular': { min: 6, max: 13 },
    'card.orderedTop': { min: 70000, max: 85000 },
    'card.orderedRegular': { min: 30000, max: 40000 },
    'card.watchingTop': { min: 20, max: 30 },
    'card.watchingRegular': { min: 5, max: 10 },
    'contacts.phone1': '+38 063 581 84 20',
    'contacts.phone2': '+38 063 61 25 989',
    'contacts.hours': 'Час роботи 09:00-21:00',
    'contacts.viber': '+38 097 785 94 36',
    'contacts.addresses': [{ name: 'Головний офіс', line: 'м. Київ' }],
    'cart.setPrice': 129,
    'cart.bottleFee': 11,
    'cart.sprayFee': 11,
    'cart.packingFee': 23,
    'cart.fopDiscount': 7,
    'cart.setTitle': 'Преміальний набір 3-4 пробники 5-10 мл',
    'cart.setText': 'Бажаєте додати парфумерний набір: 3-4 пробники 5-10 мл?',
    'cart.fopName': 'ФОП Козейчук Юлія Сергіївна',
    'cart.fopIban': 'UA363220010000026008360023887',
    'cart.fopTaxId': '3460701547',
    'cart.fopCard': '5408810041856260',
    'description.oils': 35,
    'description.longevity': 28,
    'labels.custom': '',
    'labels.customSections': [],
    'labels.volume': '{число} мл',
    'labels.volumeSections': [],
    'labels.longevity': 'Стійкість {число} год',
    'labels.longevitySections': [],
    'labels.oils': '{число}% масел',
    'labels.oilsSections': [],
    'labels.longevityAlt': 'Стійкість 3 год',
    'labels.longevityAltSections': ['gel250', 'gel30'],
    'labels.oilsAlt': 'Схожість з оригіналом 95%',
    'labels.oilsAltSections': ['gel250', 'gel30'],
    'description.shortSections': ['gel250', 'gel30'],
    'description.composition': 'Вода, гліцерин',
    'stock.staticSections': ['gel250', 'gel30'],
    'labels.menuWomen': 'Від 139 грн',
    'labels.menuMen': 'Від 136 грн',
    'labels.menuUnisex': 'Від 137 грн',
    'labels.menuMini': 'Від 29 грн',
    'labels.menuMini10': 'Від 45 грн',
    'sale.timerMinutes': 10,
    'pixels.meta': ['1104238154433554'],
    'pixels.tiktok': ['DAHF0DRC77U250DBOL5G'],
    'pixels.gtm': ['GTM-WQQ4734Z'],
  }
}

const OFFICE = Object.freeze({ name: 'Офіс', line: 'Київ, 1' })
const STORE = Object.freeze({ name: 'Склад', line: 'Харків, 2' })

function distinctAddresses(count: number) {
  return Array.from({ length: count }, (_, index) => ({ name: `name ${index}`, line: 'line' }))
}

describe('SS-1 registry', () => {
  test('SS-1 the registry lists exactly fifty entries in screen order with group, kind, label, scope and optional', () => {
    const withoutHints = SETTINGS.map(setting => {
      const { hint: _hint, ...rest } = setting
      return rest
    })
    const site = { scope: 'site', optional: true } as const
    expect(withoutHints).toHaveLength(50)
    expect(withoutHints.filter(setting => setting.group === 'pixels').sort((a, b) => (a.key < b.key ? -1 : 1))).toEqual(
      [
        { key: 'pixels.gtm', group: 'pixels', kind: 'gtmContainers', label: 'Google Tag Manager', ...site },
        { key: 'pixels.meta', group: 'pixels', kind: 'metaPixels', label: 'Пиксели Meta', ...site },
        { key: 'pixels.tiktok', group: 'pixels', kind: 'tiktokPixels', label: 'Пиксели TikTok', ...site },
      ]
    )
    expect(withoutHints.filter(setting => setting.group !== 'pixels')).toEqual([
      { key: 'home.visitors', group: 'home', kind: 'range', label: 'Зараз на сайті', ...site },
      { key: 'home.checkouts', group: 'home', kind: 'range', label: 'Зараз оформлюють', ...site },
      { key: 'card.leftTop', group: 'card', kind: 'range', label: 'Залишилось, топовые', ...site },
      { key: 'card.leftRegular', group: 'card', kind: 'range', label: 'Залишилось, остальные', ...site },
      { key: 'card.orderedTop', group: 'card', kind: 'range', label: 'Замовило, топовые', ...site },
      { key: 'card.orderedRegular', group: 'card', kind: 'range', label: 'Замовило, остальные', ...site },
      { key: 'card.watchingTop', group: 'card', kind: 'range', label: 'Дивляться, топовые', ...site },
      { key: 'card.watchingRegular', group: 'card', kind: 'range', label: 'Дивляться, остальные', ...site },
      { key: 'contacts.phone1', group: 'contacts', kind: 'phone', label: 'Телефон 1', scope: 'common' },
      { key: 'contacts.phone2', group: 'contacts', kind: 'optionalPhone', label: 'Телефон 2', scope: 'both' },
      { key: 'contacts.hours', group: 'contacts', kind: 'text', label: 'Часы работы', scope: 'both' },
      { key: 'contacts.viber', group: 'contacts', kind: 'phone', label: 'Viber', scope: 'common' },
      { key: 'contacts.addresses', group: 'contacts', kind: 'addresses', label: 'Адреса', ...site },
      { key: 'cart.setPrice', group: 'cart', kind: 'money', label: 'Парфюмерный набор, цена', scope: 'site' },
      { key: 'cart.bottleFee', group: 'cart', kind: 'fee', label: 'Флакон, сбор за штуку', scope: 'common' },
      { key: 'cart.sprayFee', group: 'cart', kind: 'fee', label: 'Спрей, сбор за штуку', scope: 'common' },
      { key: 'cart.packingFee', group: 'cart', kind: 'fee', label: 'Упаковка, сбор за заказ', scope: 'common' },
      {
        key: 'cart.fopDiscount',
        group: 'cart',
        kind: 'discount',
        label: 'Скидка при оплате на ФОП, %',
        scope: 'common',
      },
      { key: 'cart.setTitle', group: 'cart', kind: 'setTitle', label: 'Название набора', scope: 'both' },
      { key: 'cart.setText', group: 'cart', kind: 'setText', label: 'Текст набора у галочки', scope: 'both' },
      { key: 'cart.fopName', group: 'cart', kind: 'text', label: 'ФОП, получатель', scope: 'both' },
      { key: 'cart.fopIban', group: 'cart', kind: 'iban', label: 'ФОП, IBAN', scope: 'both' },
      { key: 'cart.fopTaxId', group: 'cart', kind: 'taxId', label: 'ФОП, ІПН / ЄДРПОУ', scope: 'both' },
      { key: 'cart.fopCard', group: 'cart', kind: 'cardNumber', label: 'ФОП, номер карты', scope: 'both' },
      { key: 'description.oils', group: 'description', kind: 'percent', label: 'Масла, %', scope: 'site' },
      {
        key: 'description.longevity',
        group: 'description',
        kind: 'hours',
        label: 'Стойкость, часов',
        scope: 'site',
      },
      {
        key: 'description.shortSections',
        group: 'description',
        kind: 'sections',
        label: 'Короткое описание, разделы',
        ...site,
      },
      { key: 'description.composition', group: 'description', kind: 'composition', label: 'Склад товару', ...site },
      {
        key: 'stock.staticSections',
        group: 'description',
        kind: 'sections',
        label: 'Наличие без опенкарта, разделы',
        ...site,
      },
      { key: 'labels.custom', group: 'labels', kind: 'label', label: 'Свій текст', scope: 'both' },
      {
        key: 'labels.customSections',
        group: 'labels',
        kind: 'sections',
        label: 'Свій текст, разделы',
        scope: 'both',
      },
      { key: 'labels.volume', group: 'labels', kind: 'label', label: "Об'єм", scope: 'both' },
      {
        key: 'labels.volumeSections',
        group: 'labels',
        kind: 'sections',
        label: "Об'єм, разделы",
        scope: 'both',
      },
      { key: 'labels.longevity', group: 'labels', kind: 'label', label: 'Стійкість', scope: 'both' },
      {
        key: 'labels.longevitySections',
        group: 'labels',
        kind: 'sections',
        label: 'Стійкість, разделы',
        scope: 'both',
      },
      { key: 'labels.oils', group: 'labels', kind: 'label', label: 'Масла', scope: 'both' },
      {
        key: 'labels.oilsSections',
        group: 'labels',
        kind: 'sections',
        label: 'Масла, разделы',
        scope: 'both',
      },
      { key: 'labels.longevityAlt', group: 'labels', kind: 'label', label: 'Стійкість, второй вариант', ...site },
      {
        key: 'labels.longevityAltSections',
        group: 'labels',
        kind: 'sections',
        label: 'Стійкість, второй вариант, разделы',
        ...site,
      },
      { key: 'labels.oilsAlt', group: 'labels', kind: 'label', label: 'Масла, второй вариант', ...site },
      {
        key: 'labels.oilsAltSections',
        group: 'labels',
        kind: 'sections',
        label: 'Масла, второй вариант, разделы',
        ...site,
      },
      { key: 'labels.menuWomen', group: 'labels', kind: 'label', label: 'Нижнє меню, женские', ...site },
      { key: 'labels.menuMen', group: 'labels', kind: 'label', label: 'Нижнє меню, мужские', ...site },
      { key: 'labels.menuUnisex', group: 'labels', kind: 'label', label: 'Нижнє меню, унисекс', ...site },
      { key: 'labels.menuMini', group: 'labels', kind: 'label', label: 'Нижнє меню, 5 мл', ...site },
      { key: 'labels.menuMini10', group: 'labels', kind: 'label', label: 'Нижнє меню, 10 мл', ...site },
      {
        key: 'sale.timerMinutes',
        group: 'sale',
        kind: 'minutes',
        label: 'Супер скидка, минут на таймере',
        ...site,
      },
    ])
  })

  test('SS-1 scope counts are twenty-eight site, six common and sixteen both', () => {
    const count = (scope: string) => SETTINGS.filter(setting => setting.scope === scope).length
    expect([count('site'), count('common'), count('both')]).toEqual([28, 6, 16])
  })

  test('SS-1 optional is on exactly twenty-five entries, the eight counters, the addresses, the short description pair, the second labels, the five bottom menu prices, the sale timer and the three pixel lists', () => {
    const optionalKeys = SETTINGS.filter(setting => setting.optional === true).map(setting => setting.key)
    expect(optionalKeys.filter(key => !PIXEL_KEYS.includes(key as (typeof PIXEL_KEYS)[number]))).toEqual([
      'home.visitors',
      'home.checkouts',
      'card.leftTop',
      'card.leftRegular',
      'card.orderedTop',
      'card.orderedRegular',
      'card.watchingTop',
      'card.watchingRegular',
      'contacts.addresses',
      'description.shortSections',
      'description.composition',
      'stock.staticSections',
      'labels.longevityAlt',
      'labels.longevityAltSections',
      'labels.oilsAlt',
      'labels.oilsAltSections',
      'labels.menuWomen',
      'labels.menuMen',
      'labels.menuUnisex',
      'labels.menuMini',
      'labels.menuMini10',
      'sale.timerMinutes',
    ])
    expect(optionalKeys.filter(key => PIXEL_KEYS.includes(key as (typeof PIXEL_KEYS)[number])).sort()).toEqual([
      'pixels.gtm',
      'pixels.meta',
      'pixels.tiktok',
    ])
    expect(SETTINGS.filter(setting => 'optional' in setting && setting.optional !== true)).toEqual([])
  })

  test('SS-1 every entry has a hint with something left after trimming', () => {
    expect(SETTINGS.filter(setting => typeof setting.hint !== 'string' || setting.hint.trim() === '')).toEqual([])
  })

  test('SS-1 the removed key card.watchingOn is not in the registry', () => {
    expect(SETTINGS.map(setting => setting.key)).not.toContain('card.watchingOn')
  })

  test('SS-1 no key repeats', () => {
    const keys = SETTINGS.map(setting => setting.key)
    expect(new Set(keys).size).toBe(50)
  })

  test('SS-3 RANGE_MAX is one million', () => {
    expect(RANGE_MAX).toBe(1000000)
  })
})

describe('SS-2 isSettingKey', () => {
  test.each([
    { input: 'home.visitors', expected: true },
    { input: 'card.watchingOn', expected: false },
    { input: 'contacts.addresses', expected: true },
    { input: 'contacts.phone2', expected: true },
    { input: 'cart.setPrice', expected: true },
    { input: 'cart.fopDiscount', expected: true },
    { input: 'cart.setTitle', expected: true },
    { input: 'cart.setText', expected: true },
    { input: 'cart.packingFee', expected: true },
    { input: 'cart.fopName', expected: true },
    { input: 'cart.fopIban', expected: true },
    { input: 'cart.fopTaxId', expected: true },
    { input: 'cart.fopCard', expected: true },
    { input: 'cart.fopIban ', expected: false },
    { input: 'cart.fopiban', expected: false },
    { input: 'description.oils', expected: true },
    { input: 'description.longevity', expected: true },
    { input: 'sale.timerMinutes', expected: true },
    { input: 'pixels.meta', expected: true },
    { input: 'pixels.tiktok', expected: true },
    { input: 'pixels.gtm', expected: true },
    { input: 'pixels.Meta', expected: false },
    { input: 'pixels', expected: false },
    { input: 'Home.visitors', expected: false },
    { input: ' home.visitors', expected: false },
    { input: 'home.visitors.extra', expected: false },
    { input: 'home', expected: false },
    { input: 'constructor', expected: false },
    { input: 'toString', expected: false },
    { input: '__proto__', expected: false },
    { input: '', expected: false },
  ])('SS-2 $input gives $expected', ({ input, expected }) => {
    expect(isSettingKey(input)).toBe(expected)
  })

  test('SS-2 every registry key is recognised', () => {
    expect(SETTINGS.map(setting => isSettingKey(setting.key))).toEqual(Array(50).fill(true))
  })
})

describe('SS-3 range problems', () => {
  const rows: { name: string; value: unknown; expected: string | null }[] = [
    { name: '925-1100', value: { min: 925, max: 1100 }, expected: null },
    { name: 'equal edges 1-1', value: { min: 1, max: 1 }, expected: null },
    { name: 'upper edge at RANGE_MAX', value: { min: 1, max: 1000000 }, expected: null },
    { name: 'zero min', value: { min: 0, max: 5 }, expected: 'not_positive' },
    { name: 'zero max wins over min above max', value: { min: 5, max: 0 }, expected: 'not_positive' },
    { name: 'negatives', value: { min: -3, max: -1 }, expected: 'not_positive' },
    { name: 'max just over the limit', value: { min: 1, max: 1000001 }, expected: 'too_large' },
    { name: 'both just over the limit', value: { min: 1000001, max: 1000001 }, expected: 'too_large' },
    {
      name: 'too large wins over min above max',
      value: { min: 2000000, max: 1000001 },
      expected: 'too_large',
    },
    { name: 'min above max', value: { min: 10, max: 5 }, expected: 'min_above_max' },
    { name: 'fraction', value: { min: 1.5, max: 3 }, expected: 'type' },
    { name: 'string min', value: { min: '5', max: 9 }, expected: 'type' },
    { name: 'empty strings', value: { min: '', max: '' }, expected: 'type' },
    { name: 'NaN', value: { min: NaN, max: 5 }, expected: 'type' },
    { name: 'Infinity', value: { min: 5, max: Infinity }, expected: 'type' },
    { name: 'missing max', value: { min: 5 }, expected: 'type' },
    { name: 'extra field', value: { min: 5, max: 9, extra: 1 }, expected: 'type' },
    { name: 'array', value: [5, 9], expected: 'type' },
    { name: 'null', value: null, expected: 'type' },
    { name: 'boolean', value: true, expected: 'type' },
    { name: 'number', value: 7, expected: 'type' },
  ]

  test.each(rows)('SS-3 home.visitors $name gives $expected', ({ value, expected }) => {
    expect(settingProblem('home.visitors', value)).toBe(expected)
  })

  test.each(RANGE_KEYS.slice(1))('SS-3 %s takes its kind from the registry', key => {
    expect(settingProblem(key, { min: 10, max: 5 })).toBe('min_above_max')
    expect(settingProblem(key, { min: 5, max: 9 })).toBeNull()
    expect(settingProblem(key, true)).toBe('type')
  })

  test('SS-3 undefined and a prototype-less object give type without throwing', () => {
    expect(settingProblem('home.visitors', undefined)).toBe('type')
    expect(settingProblem('home.visitors', Object.create(null))).toBe('type')
  })
})

describe('SS-4 booleans', () => {
  test.each(SETTINGS.flatMap(setting => [true, false].map(value => ({ key: setting.key, value }))))(
    'SS-4 $key given $value gives type',
    ({ key, value }) => {
      expect(settingProblem(key, value)).toBe('type')
    }
  )
})

const SITE_ONLY_KEYS: SettingKey[] = [
  ...RANGE_KEYS,
  'contacts.addresses',
  'cart.setPrice',
  'description.oils',
  'description.longevity',
  'labels.menuWomen',
  'labels.menuMen',
  'labels.menuUnisex',
  'labels.menuMini',
  'labels.menuMini10',
  'sale.timerMinutes',
  'pixels.meta',
  'pixels.tiktok',
  'pixels.gtm',
]
const COMMON_AND_BOTH_KEYS: SettingKey[] = [
  'contacts.phone1',
  'contacts.phone2',
  'contacts.hours',
  'contacts.viber',
  'cart.bottleFee',
  'cart.sprayFee',
  'cart.packingFee',
  'cart.fopDiscount',
  'cart.setTitle',
  'cart.setText',
  'cart.fopName',
  'cart.fopIban',
  'cart.fopTaxId',
  'cart.fopCard',
  'labels.custom',
  'labels.customSections',
  'labels.volume',
  'labels.volumeSections',
  'labels.longevity',
  'labels.longevitySections',
  'labels.oils',
  'labels.oilsSections',
]

function commonWithoutSiteKeys() {
  const common: Partial<Record<SettingKey, SettingValue>> = commonSettings()
  return Object.fromEntries(Object.entries(common).filter(([key]) => !SITE_ONLY_KEYS.includes(key as SettingKey)))
}

function ownSiteValues(): Partial<Record<SettingKey, SettingValue>> {
  return {
    'home.visitors': { min: 803, max: 842 },
    'home.checkouts': { min: 41, max: 47 },
    'card.leftTop': { min: 3, max: 5 },
    'card.leftRegular': { min: 9, max: 12 },
    'card.orderedTop': { min: 61000, max: 62000 },
    'card.orderedRegular': { min: 21000, max: 22000 },
    'contacts.addresses': [{ name: 'Склад', line: 'Харків, 2' }],
    'cart.setPrice': 139,
    'description.oils': 40,
    'description.longevity': 30,
    'sale.timerMinutes': 15,
  }
}

describe('SS-20 resolveSettings', () => {
  test('SS-20 empty own gives exactly the twenty-two common and both keys and none of the twenty-one site keys', () => {
    const result = resolveSettings(commonSettings(), {})
    expect(Object.keys(result).sort()).toEqual([...COMMON_AND_BOTH_KEYS].sort())
    for (const key of SITE_ONLY_KEYS) {
      expect(Object.hasOwn(result, key)).toBe(false)
    }
    expect(result['cart.bottleFee']).toBe(11)
  })

  test('SS-20 one own site key gives only itself among the site keys', () => {
    const result = resolveSettings(commonSettings(), { 'home.visitors': { min: 803, max: 842 } })
    expect(result['home.visitors']).toEqual({ min: 803, max: 842 })
    expect(Object.keys(result)).toHaveLength(23)
    expect(Object.hasOwn(result, 'home.checkouts')).toBe(false)
    expect(result['contacts.phone1']).toBe('+38 063 581 84 20')
  })

  test('SS-20 a live-shaped input gives the twenty-two shared keys plus the eleven own site keys', () => {
    const result = resolveSettings(commonWithoutSiteKeys(), ownSiteValues())
    expect(Object.keys(result)).toHaveLength(33)
    expect(result['sale.timerMinutes']).toBe(15)
    expect(result['cart.setPrice']).toBe(139)
    expect(result['description.longevity']).toBe(30)
    expect(result['contacts.addresses']).toEqual([{ name: 'Склад', line: 'Харків, 2' }])
    expect(result['card.leftTop']).toEqual({ min: 3, max: 5 })
    expect(result['cart.fopCard']).toBe('5408810041856260')
    expect(Object.hasOwn(result, 'card.watchingTop')).toBe(false)
    expect(Object.hasOwn(result, 'card.watchingRegular')).toBe(false)
  })

  test('SS-20 an own empty list is a value, not a missing one', () => {
    const result = resolveSettings(commonWithoutSiteKeys(), { 'contacts.addresses': [] })
    expect(result['contacts.addresses']).toEqual([])
  })

  test('SS-20 an own value of a common key does not act, whatever it is', () => {
    const result = resolveSettings(commonSettings(), {
      'cart.bottleFee': 12,
      'contacts.viber': '+38 063 000 00 00',
    })
    expect(result['cart.bottleFee']).toBe(11)
    expect(result['contacts.viber']).toBe(commonSettings()['contacts.viber'])
  })

  test('SS-20 an own set title and text win, a site without them keeps the common ones', () => {
    const own = resolveSettings(commonSettings(), {
      'cart.setTitle': 'Преміальний набір гелів для душу 3-4 флакони по 30 мл',
      'cart.setText': 'Бажаєте додати парфумерний набір Гелей для душу? 3-4 флакони по 30 мл',
    })
    expect(own['cart.setTitle']).toBe('Преміальний набір гелів для душу 3-4 флакони по 30 мл')
    expect(own['cart.setText']).toBe('Бажаєте додати парфумерний набір Гелей для душу? 3-4 флакони по 30 мл')

    const common = resolveSettings(commonSettings(), {})
    expect(common['cart.setTitle']).toBe('Преміальний набір 3-4 пробники 5-10 мл')
    expect(common['cart.setText']).toBe('Бажаєте додати парфумерний набір: 3-4 пробники 5-10 мл?')
  })

  test('SS-20 an own value of a both key wins and the other requisites stay common', () => {
    const result = resolveSettings(commonSettings(), {
      'cart.fopIban': 'UA213223130000026007233566001',
      'contacts.phone2': '+38 063 878 81 35',
    })
    expect(result['contacts.phone2']).toBe('+38 063 878 81 35')
    expect(result['cart.fopIban']).toBe('UA213223130000026007233566001')
    expect(result['cart.fopName']).toBe('ФОП Козейчук Юлія Сергіївна')
    expect(result['cart.fopTaxId']).toBe('3460701547')
    expect(result['cart.fopCard']).toBe('5408810041856260')
  })

  test('SS-20 an empty common string of a common key is still present', () => {
    const result = resolveSettings({ ...commonSettings(), 'contacts.phone2': '' }, {})
    expect(Object.hasOwn(result, 'contacts.phone2')).toBe(true)
    expect(result['contacts.phone2']).toBe('')
  })

  test('SS-20 a common key missing from common is missing from the result', () => {
    const common: Partial<Record<SettingKey, SettingValue>> = commonSettings()
    delete common['contacts.viber']
    delete common['contacts.hours']
    const result = resolveSettings(common, {})
    expect(Object.hasOwn(result, 'contacts.viber')).toBe(false)
    expect(Object.hasOwn(result, 'contacts.hours')).toBe(false)
    expect(Object.keys(result)).toHaveLength(20)
  })

  test('SS-20 properties that are not registry keys never reach the result', () => {
    const result = resolveSettings(
      { ...commonSettings(), 'card.watchingOn': true } as Partial<Record<SettingKey, SettingValue>>,
      { 'home.nothing': { min: 1, max: 2 } } as Partial<Record<SettingKey, SettingValue>>
    )
    expect(Object.hasOwn(result, 'card.watchingOn')).toBe(false)
    expect(Object.hasOwn(result, 'home.nothing')).toBe(false)
    expect(Object.keys(result)).toHaveLength(22)
  })

  test('SS-20 inputs are not modified', () => {
    const common = Object.freeze(commonSettings())
    const own = Object.freeze({ 'card.leftTop': Object.freeze({ min: 7, max: 11 }) })
    expect(resolveSettings(common, own)['card.leftTop']).toEqual({ min: 7, max: 11 })
    expect(common['card.leftTop']).toEqual({ min: 4, max: 8 })
    expect(own).toEqual({ 'card.leftTop': { min: 7, max: 11 } })
  })
})

describe('SS-19 missingSettings', () => {
  function fullSettings(): Partial<Record<SettingKey, SettingValue>> {
    return { ...commonSettings() }
  }

  test('SS-19 a present key with a wrong value is not missing', () => {
    const resolved = fullSettings()
    resolved['contacts.phone1'] = ''
    resolved['cart.setPrice'] = 0
    expect(missingSettings(resolved)).toEqual([])
  })

  test('SS-19 an optional key is not named and a required site key is', () => {
    const resolved = fullSettings()
    delete resolved['card.watchingTop']
    delete resolved['cart.setPrice']
    expect(missingSettings(resolved)).toEqual(['cart.setPrice'])
  })

  test('SS-19 an empty object names the twenty-five required keys in registry order', () => {
    expect(missingSettings({})).toEqual([
      'contacts.phone1',
      'contacts.phone2',
      'contacts.hours',
      'contacts.viber',
      'cart.setPrice',
      'cart.bottleFee',
      'cart.sprayFee',
      'cart.packingFee',
      'cart.fopDiscount',
      'cart.setTitle',
      'cart.setText',
      'cart.fopName',
      'cart.fopIban',
      'cart.fopTaxId',
      'cart.fopCard',
      'description.oils',
      'description.longevity',
      'labels.custom',
      'labels.customSections',
      'labels.volume',
      'labels.volumeSections',
      'labels.longevity',
      'labels.longevitySections',
      'labels.oils',
      'labels.oilsSections',
    ])
  })
})

describe('SS-6 formatSettingValue', () => {
  test.each([
    { value: { min: 925, max: 1100 }, expected: '925-1100' },
    { value: { min: 5, max: 5 }, expected: '5-5' },
    { value: '+38 063 581 84 20', expected: '+38 063 581 84 20' },
    { value: 'UA363220010000026008360023887', expected: 'UA363220010000026008360023887' },
    { value: 129, expected: '129' },
    { value: 35, expected: '35' },
    { value: '', expected: 'пусто' },
    { value: [], expected: 'пусто' },
    { value: [OFFICE, STORE], expected: 'Офіс - Київ, 1; Склад - Харків, 2' },
    { value: [OFFICE], expected: 'Офіс - Київ, 1' },
  ])('SS-6 $value gives $expected', ({ value, expected }) => {
    expect(formatSettingValue(value)).toBe(expected)
  })
})

describe('SS-4 a value of the wrong kind', () => {
  test.each([
    { key: 'home.visitors', value: '5' },
    { key: 'home.visitors', value: [] },
    { key: 'contacts.hours', value: { min: 5, max: 9 } },
    { key: 'contacts.phone1', value: { min: 5, max: 9 } },
    { key: 'contacts.addresses', value: { min: 5, max: 9 } },
    { key: 'contacts.addresses', value: true },
    { key: 'contacts.phone2', value: true },
    { key: 'cart.fopIban', value: [] },
    { key: 'cart.fopTaxId', value: [] },
    { key: 'cart.fopCard', value: [] },
    { key: 'cart.fopName', value: [] },
  ] as { key: SettingKey; value: unknown }[])('SS-4 $key given $value gives type', ({ key, value }) => {
    expect(settingProblem(key, value)).toBe('type')
  })
})

describe('SS-7 phone problems', () => {
  const rows: { name: string; value: unknown; expected: string | null }[] = [
    { name: 'spaces inside', value: '+38 063 581 84 20', expected: null },
    { name: 'exactly 10 digits', value: '+3806358184', expected: null },
    { name: 'brackets and hyphens', value: '+38 (063) 581-84-20', expected: null },
    { name: 'exactly 15 digits', value: '+380635818420123', expected: null },
    { name: '9 digits', value: '+380635818', expected: 'format' },
    { name: '16 digits', value: '+3806358184201234', expected: 'format' },
    { name: 'too long wins over format', value: '+38 063 581 84 20 555', expected: 'too_long' },
    { name: 'space at the left edge', value: ' +380635818420', expected: 'format' },
    { name: 'space at the right edge', value: '+380635818420 ', expected: 'format' },
    { name: 'plus not only first', value: '+38 063 581 84 20+', expected: 'format' },
    { name: 'a letter', value: '+38-063-581-84-20a', expected: 'format' },
    { name: 'no plus, digits only', value: '0635818420', expected: 'format' },
    { name: 'no plus, brackets and hyphens', value: '(063) 581-84-20', expected: 'format' },
    { name: 'tab inside', value: '+38 063\t581 84 20', expected: 'format' },
    { name: 'non-breaking space inside', value: '+38 063\u00a0581 84 20', expected: 'format' },
    { name: 'only spaces is not empty', value: '   ', expected: 'format' },
    { name: 'trailing newline', value: '+380635818420\n', expected: 'format' },
    { name: 'number', value: 5, expected: 'type' },
    { name: 'null', value: null, expected: 'type' },
    { name: 'a range', value: { min: 5, max: 9 }, expected: 'type' },
  ]

  const cases = (['contacts.phone1', 'contacts.viber', 'contacts.phone2'] as SettingKey[]).flatMap(key =>
    rows.map(row => ({ key, ...row }))
  )

  test.each(cases)('SS-7 $key $name gives $expected', ({ key, value, expected }) => {
    expect(settingProblem(key, value)).toBe(expected)
  })

  test('SS-7 an empty string is empty for a required phone', () => {
    expect(settingProblem('contacts.phone1', '')).toBe('empty')
    expect(settingProblem('contacts.viber', '')).toBe('empty')
  })

  test('SS-7 an empty string is fine for the optional phone', () => {
    expect(settingProblem('contacts.phone2', '')).toBeNull()
  })

  test('SS-7 PHONE_MAX is twenty', () => {
    expect(PHONE_MAX).toBe(20)
  })
})

describe('SS-8 text problems', () => {
  test.each([
    { name: 'ordinary text with an en dash', value: 'Час роботи 09:00–21:00', expected: null },
    { name: 'sixty characters', value: 'x'.repeat(60), expected: null },
    { name: 'empty', value: '', expected: 'empty' },
    { name: 'sixty one characters', value: 'x'.repeat(61), expected: 'too_long' },
    { name: 'space at the left edge', value: ' Пн-Пт', expected: 'format' },
    { name: 'space at the right edge', value: 'Пн-Пт ', expected: 'format' },
    { name: 'newline inside', value: 'Пн-Пт\nСб', expected: 'format' },
    { name: 'tab inside', value: 'Пн-Пт\tСб', expected: 'format' },
    { name: 'control character inside', value: 'Пн-Пт\u0007Сб', expected: 'format' },
    { name: 'line separator U+2028 inside', value: 'Пн-Пт\u2028Сб', expected: 'format' },
    { name: 'paragraph separator U+2029 inside', value: 'Пн-Пт\u2029Сб', expected: 'format' },
    { name: 'zero width space U+200B inside', value: 'Пн-Пт\u200bСб', expected: 'format' },
    { name: 'left-to-right mark U+200E inside', value: 'Пн-Пт\u200eСб', expected: 'format' },
    { name: 'byte order mark U+FEFF inside', value: 'Пн-Пт\ufeffСб', expected: 'format' },
    { name: 'number', value: 5, expected: 'type' },
    { name: 'boolean', value: true, expected: 'type' },
  ])('SS-8 contacts.hours $name gives $expected', ({ value, expected }) => {
    expect(settingProblem('contacts.hours', value)).toBe(expected)
  })

  test('SS-8 length counts Unicode characters, so sixty with one astral character is fine', () => {
    expect(settingProblem('contacts.hours', 'a'.repeat(59) + '𝒜')).toBeNull()
  })

  test('SS-8 length counts Unicode characters, so sixty one with two astral characters is too long', () => {
    expect(settingProblem('contacts.hours', 'a'.repeat(59) + '𝒜𝒜')).toBe('too_long')
  })

  test('SS-8 the limits are the exported constants', () => {
    expect(TEXT_MAX).toBe(60)
  })
})

describe('SS-9 address problems', () => {
  const long = 'x'.repeat(81)
  const rows: { name: string; value: unknown; expected: string | null }[] = [
    { name: 'empty list is fine', value: [], expected: null },
    { name: 'ordinary list', value: [OFFICE, STORE], expected: null },
    { name: 'twelve distinct elements', value: distinctAddresses(ADDRESSES_MAX), expected: null },
    { name: 'thirteen distinct elements', value: distinctAddresses(ADDRESSES_MAX + 1), expected: 'too_many' },
    { name: 'missing line', value: [OFFICE, { name: 'Склад' }], expected: 'type' },
    { name: 'extra field', value: [OFFICE, { name: 'Склад', line: 'x', extra: 1 }], expected: 'type' },
    { name: 'name not a string', value: [OFFICE, { name: 5, line: 'x' }], expected: 'type' },
    { name: 'element not an object', value: [OFFICE, 'Склад'], expected: 'type' },
    { name: 'not an array', value: 'Офіс - Київ', expected: 'type' },
    { name: 'empty name', value: [{ name: '', line: 'x' }], expected: 'empty' },
    { name: 'empty line', value: [{ name: 'x', line: '' }], expected: 'empty' },
    { name: 'name of 41 characters', value: [{ name: 'x'.repeat(41), line: 'x' }], expected: 'too_long' },
    {
      name: 'name of 40 and line of 80 characters',
      value: [{ name: 'x'.repeat(40), line: 'x'.repeat(80) }],
      expected: null,
    },
    { name: 'line of 81 characters', value: [{ name: 'x', line: long }], expected: 'too_long' },
    { name: 'space at the edge of a name', value: [{ name: ' x', line: 'x' }], expected: 'format' },
    { name: 'newline in a line', value: [{ name: 'x', line: 'x\ny' }], expected: 'format' },
    {
      name: 'the same name twice',
      value: [OFFICE, { name: 'Офіс', line: 'Одеса, 3' }],
      expected: 'duplicate',
    },
    { name: 'names differing by case', value: [OFFICE, { name: 'офіс', line: 'Одеса, 3' }], expected: null },
    { name: 'the same line under another name', value: [OFFICE, { name: 'Склад', line: 'Київ, 1' }], expected: null },
    {
      name: 'list shape comes before field checks',
      value: [{ name: '', line: 'x' }, { name: 'y' }],
      expected: 'type',
    },
    {
      name: 'count comes before field checks',
      value: [{ name: '', line: 'x' }, ...distinctAddresses(ADDRESSES_MAX)],
      expected: 'too_many',
    },
    { name: 'name comes before line', value: [{ name: '', line: long }], expected: 'empty' },
    {
      name: 'elements are checked in order',
      value: [
        { name: 'x', line: long },
        { name: '', line: 'x' },
      ],
      expected: 'too_long',
    },
    {
      name: 'field problems come before a duplicate',
      value: [{ name: ' x', line: 'x' }, OFFICE, { name: ' x', line: 'y' }],
      expected: 'format',
    },
  ]

  test.each(rows)('SS-9 contacts.addresses $name gives $expected', ({ value, expected }) => {
    expect(settingProblem('contacts.addresses', value)).toBe(expected)
  })

  test('SS-9 the limits are the exported constants', () => {
    expect([ADDRESSES_MAX, ADDRESS_NAME_MAX, ADDRESS_LINE_MAX]).toEqual([12, 40, 80])
  })
})

describe('SS-10 money problems', () => {
  test.each([
    { name: 'ordinary price', value: 129, expected: null },
    { name: 'lower edge', value: 1, expected: null },
    { name: 'upper edge', value: 100000, expected: null },
    { name: 'zero', value: 0, expected: 'not_positive' },
    { name: 'minus', value: -5, expected: 'not_positive' },
    { name: 'negative zero', value: -0, expected: 'not_positive' },
    { name: 'above the upper edge', value: 100001, expected: 'too_large' },
    { name: 'extra zeros', value: 1290000, expected: 'too_large' },
    { name: 'fraction', value: 129.5, expected: 'type' },
    { name: 'string', value: '129', expected: 'type' },
    { name: 'NaN', value: NaN, expected: 'type' },
    { name: 'Infinity', value: Infinity, expected: 'type' },
    { name: 'null', value: null, expected: 'type' },
    { name: 'boolean', value: true, expected: 'type' },
    { name: 'a range', value: { min: 129, max: 135 }, expected: 'type' },
  ])('SS-10 cart.setPrice $name gives $expected', ({ value, expected }) => {
    expect(settingProblem('cart.setPrice', value)).toBe(expected)
  })

  test('SS-10 MONEY_MAX is one hundred thousand', () => {
    expect(MONEY_MAX).toBe(100000)
  })
})

describe('SS-11 and SS-12 percent and hours problems', () => {
  const bothKeys = [
    { name: 'ordinary value', value: 35, expected: null },
    { name: 'lower edge', value: 1, expected: null },
    { name: 'zero', value: 0, expected: 'not_positive' },
    { name: 'minus', value: -5, expected: 'not_positive' },
    { name: 'negative zero', value: -0, expected: 'not_positive' },
    { name: 'fraction', value: 35.5, expected: 'type' },
    { name: 'string', value: '35', expected: 'type' },
    { name: 'NaN', value: NaN, expected: 'type' },
    { name: 'null', value: null, expected: 'type' },
    { name: 'a range', value: { min: 35, max: 40 }, expected: 'type' },
  ]

  test.each(bothKeys)('SS-11 description.oils $name gives $expected', ({ value, expected }) => {
    expect(settingProblem('description.oils', value)).toBe(expected)
  })

  test.each(bothKeys)('SS-12 description.longevity $name gives $expected', ({ value, expected }) => {
    expect(settingProblem('description.longevity', value)).toBe(expected)
  })

  test.each([
    { name: 'upper edge', value: 100, expected: null },
    { name: 'above the upper edge', value: 101, expected: 'too_large' },
    { name: 'the longevity edge is fine for oils', value: 73, expected: null },
  ])('SS-11 description.oils $name gives $expected', ({ value, expected }) => {
    expect(settingProblem('description.oils', value)).toBe(expected)
  })

  test.each([
    { name: 'upper edge', value: 72, expected: null },
    { name: 'above the upper edge', value: 73, expected: 'too_large' },
    { name: 'the oils edge is too large for hours', value: 100, expected: 'too_large' },
  ])('SS-12 description.longevity $name gives $expected', ({ value, expected }) => {
    expect(settingProblem('description.longevity', value)).toBe(expected)
  })

  test('SS-11 the limits are the exported constants', () => {
    expect([PERCENT_MAX, HOURS_MAX]).toEqual([100, 72])
  })
})

describe('SS-21 timer minutes problems', () => {
  test.each([
    { name: 'lower edge', value: 1, expected: null },
    { name: 'zero', value: 0, expected: 'not_positive' },
    { name: 'minus', value: -5, expected: 'not_positive' },
    { name: 'fraction', value: 5.5, expected: 'type' },
    { name: 'fraction below one is type, not not_positive', value: 0.5, expected: 'type' },
    { name: 'string', value: '5', expected: 'type' },
    { name: 'upper edge', value: 60, expected: null },
    { name: 'above the upper edge', value: 61, expected: 'too_large' },
  ])('SS-21 sale.timerMinutes $name gives $expected', ({ value, expected }) => {
    expect(settingProblem('sale.timerMinutes', value)).toBe(expected)
  })

  test('SS-21 TIMER_MINUTES_MAX is sixty', () => {
    expect(TIMER_MINUTES_MAX).toBe(60)
  })
})

describe('SS-13 fee problems', () => {
  test.each([
    { name: 'lower edge', value: 1, expected: null },
    { name: 'upper edge', value: 500, expected: null },
    { name: 'zero', value: 0, expected: 'not_positive' },
    { name: 'minus', value: -11, expected: 'not_positive' },
    { name: 'above the upper edge', value: 501, expected: 'too_large' },
    { name: 'fraction', value: 11.5, expected: 'type' },
    { name: 'string', value: '11', expected: 'type' },
    { name: 'NaN', value: NaN, expected: 'type' },
    { name: 'Infinity', value: Infinity, expected: 'type' },
  ])('SS-13 cart.bottleFee $name gives $expected', ({ value, expected }) => {
    expect(settingProblem('cart.bottleFee', value)).toBe(expected)
  })

  test.each(['cart.sprayFee', 'cart.packingFee'] as SettingKey[])('SS-13 %s has the same limits', key => {
    expect(settingProblem(key, 500)).toBeNull()
    expect(settingProblem(key, 501)).toBe('too_large')
  })

  test('SS-13 FEE_MAX is five hundred', () => {
    expect(FEE_MAX).toBe(500)
  })
})

describe('SS-14 discount problems', () => {
  test.each([
    { name: 'lower edge', value: 1, expected: null },
    { name: 'upper edge', value: 99, expected: null },
    { name: 'zero', value: 0, expected: 'not_positive' },
    { name: 'minus', value: -7, expected: 'not_positive' },
    { name: 'the oils edge is too large here', value: 100, expected: 'too_large' },
    { name: 'fraction', value: 7.5, expected: 'type' },
    { name: 'string', value: '7', expected: 'type' },
    { name: 'NaN', value: NaN, expected: 'type' },
  ])('SS-14 cart.fopDiscount $name gives $expected', ({ value, expected }) => {
    expect(settingProblem('cart.fopDiscount', value)).toBe(expected)
  })

  test('SS-14 DISCOUNT_MAX is ninety nine', () => {
    expect(DISCOUNT_MAX).toBe(99)
  })

  test('SS-13 SS-14 the limits differ per kind', () => {
    expect(settingProblem('description.oils', 100)).toBeNull()
    expect(settingProblem('cart.bottleFee', 100)).toBeNull()
    expect(settingProblem('cart.fopDiscount', 500)).toBe('too_large')
    expect(settingProblem('description.oils', 500)).toBe('too_large')
    expect(settingProblem('cart.bottleFee', 100000)).toBe('too_large')
  })
})

describe('SS-15 set title and text problems', () => {
  const keys = [
    { key: 'cart.setTitle', max: 80 },
    { key: 'cart.setText', max: 200 },
  ] as { key: SettingKey; max: number }[]

  test.each(keys)('SS-15 $key limit is $max characters', ({ key, max }) => {
    expect(settingProblem(key, 'x'.repeat(max))).toBeNull()
    expect(settingProblem(key, 'x'.repeat(max + 1))).toBe('too_long')
  })

  test.each(keys)('SS-15 $key ordinary text is fine', ({ key }) => {
    expect(settingProblem(key, 'Преміальний набір')).toBeNull()
  })

  test.each(keys)('SS-15 $key empty string is empty', ({ key }) => {
    expect(settingProblem(key, '')).toBe('empty')
  })

  test.each(keys)('SS-15 $key edge whitespace and a newline are format', ({ key }) => {
    expect(settingProblem(key, ' Набір')).toBe('format')
    expect(settingProblem(key, 'Набір ')).toBe('format')
    expect(settingProblem(key, 'Набір\nдва')).toBe('format')
  })

  test.each(keys)('SS-15 $key a non-string is type', ({ key }) => {
    expect(settingProblem(key, 5)).toBe('type')
    expect(settingProblem(key, null)).toBe('type')
    expect(settingProblem(key, ['Набір'])).toBe('type')
  })

  test('SS-15 the limits are the exported constants', () => {
    expect([SET_TITLE_MAX, SET_TEXT_MAX]).toEqual([80, 200])
  })
})

describe('SS-8 requisites recipient', () => {
  test.each([
    { name: 'ordinary recipient', value: 'ФОП Козейчук Юлія Сергіївна', expected: null },
    { name: 'empty', value: '', expected: 'empty' },
    { name: 'sixty one characters', value: 'x'.repeat(61), expected: 'too_long' },
    { name: 'newline inside', value: 'ФОП Козейчук\nUA00', expected: 'format' },
    { name: 'line separator U+2028 inside', value: 'ФОП Козейчук\u2028UA00', expected: 'format' },
    { name: 'paragraph separator U+2029 inside', value: 'ФОП Козейчук\u2029UA00', expected: 'format' },
    { name: 'zero width space U+200B inside', value: 'ФОП Козейчук\u200bUA00', expected: 'format' },
    { name: 'sixty characters with one astral character', value: 'a'.repeat(59) + '𝒜', expected: null },
    { name: 'sixty one characters with two astral characters', value: 'a'.repeat(59) + '𝒜𝒜', expected: 'too_long' },
    { name: 'a number', value: 5, expected: 'type' },
  ])('SS-8 cart.fopName $name gives $expected', ({ value, expected }) => {
    expect(settingProblem('cart.fopName', value)).toBe(expected)
  })
})

describe('SS-16 iban problems', () => {
  test.each([
    { name: 'the current IBAN', value: 'UA363220010000026008360023887', expected: null },
    { name: 'a second valid IBAN', value: 'UA213223130000026007233566001', expected: null },
    { name: 'last two digits swapped', value: 'UA363220010000026008360023878', expected: 'checksum' },
    { name: 'lower case letters', value: 'ua363220010000026008360023887', expected: 'format' },
    { name: 'spaces in groups', value: 'UA36 3220 0100 0002 6008 3600 2388 7', expected: 'format' },
    { name: 'space at the edge', value: ' UA363220010000026008360023887', expected: 'format' },
    { name: 'trailing newline', value: 'UA363220010000026008360023887\n', expected: 'format' },
    { name: '28 characters, form before checksum', value: 'UA36322001000002600836002388', expected: 'format' },
    { name: '30 characters', value: 'UA3632200100000260083600238870', expected: 'format' },
    { name: 'a valid IBAN of another country', value: 'DE89370400440532013000', expected: 'format' },
    { name: 'a letter at the end', value: 'UA36322001000002600836002388X', expected: 'format' },
    {
      name: 'full-width digits',
      value: 'UA３６３２２００１０００００２６００８３６００２３８８７',
      expected: 'format',
    },
    { name: 'empty', value: '', expected: 'empty' },
    { name: 'only spaces', value: '   ', expected: 'format' },
    { name: 'a number', value: 5, expected: 'type' },
    { name: 'null', value: null, expected: 'type' },
    { name: 'a list', value: ['UA363220010000026008360023887'], expected: 'type' },
  ])('SS-16 cart.fopIban $name gives $expected', ({ value, expected }) => {
    expect(settingProblem('cart.fopIban', value)).toBe(expected)
  })

  test('SS-16 a card number is not an IBAN', () => {
    expect(settingProblem('cart.fopIban', '5408810041856260')).toBe('format')
  })
})

describe('SS-17 tax id problems', () => {
  test.each([
    { name: 'the current ІПН of ten digits', value: '3460701547', expected: null },
    { name: 'eight digits', value: '12345678', expected: null },
    { name: 'a leading zero stays', value: '01234567', expected: null },
    { name: 'nine digits', value: '123456789', expected: 'format' },
    { name: 'eleven digits', value: '12345678901', expected: 'format' },
    { name: 'seven digits', value: '1234567', expected: 'format' },
    { name: 'a letter', value: '346070154a', expected: 'format' },
    { name: 'a space inside', value: '3460 701547', expected: 'format' },
    { name: 'full-width digits', value: '３４６０７０１５４７', expected: 'format' },
    { name: 'empty', value: '', expected: 'empty' },
    { name: 'a number', value: 3460701547, expected: 'type' },
    { name: 'null', value: null, expected: 'type' },
  ])('SS-17 cart.fopTaxId $name gives $expected', ({ value, expected }) => {
    expect(settingProblem('cart.fopTaxId', value)).toBe(expected)
  })
})

describe('SS-18 card number problems', () => {
  test.each([
    { name: 'the current card', value: '5408810041856260', expected: null },
    { name: 'a second valid card', value: '4111111111111111', expected: null },
    { name: 'a doubled nine subtracts nine', value: '4111111111111194', expected: null },
    { name: 'last digit replaced', value: '5408810041856261', expected: 'checksum' },
    { name: 'spaces in groups', value: '5408 8100 4185 6260', expected: 'format' },
    { name: '15 digits, form before checksum', value: '540881004185626', expected: 'format' },
    { name: '17 digits', value: '54088100418562600', expected: 'format' },
    { name: 'a letter', value: '540881004185626a', expected: 'format' },
    { name: 'empty', value: '', expected: 'empty' },
    { name: 'a number', value: 5408810041856260, expected: 'type' },
    { name: 'null', value: null, expected: 'type' },
  ])('SS-18 cart.fopCard $name gives $expected', ({ value, expected }) => {
    expect(settingProblem('cart.fopCard', value)).toBe(expected)
  })

  test('SS-18 an IBAN is not a card number', () => {
    expect(settingProblem('cart.fopCard', 'UA363220010000026008360023887')).toBe('format')
  })
})

const T60 = 'а'.repeat(60)
const T61 = 'а'.repeat(61)

describe('SS-22 journal entry for a short value', () => {
  test('SS-22 the inline limit is 60', () => {
    expect(JOURNAL_INLINE_MAX).toBe(60)
  })

  test.each([
    {
      name: 'empty before is written as пусто',
      label: 'Телефон 2',
      before: '',
      after: '+380501112233',
      action: 'Поменял "Телефон 2" с пусто на +380501112233',
    },
    {
      name: 'empty after is written as пусто',
      label: 'Телефон 2',
      before: '+380501112233',
      after: '',
      action: 'Поменял "Телефон 2" с +380501112233 на пусто',
    },
    {
      name: 'a range is written as min-max',
      label: 'Зараз на сайті',
      before: { min: 10, max: 20 },
      after: { min: 30, max: 40 },
      action: 'Поменял "Зараз на сайті" с 10-20 на 30-40',
    },
    {
      name: 'exactly 60 characters is still short',
      label: 'Название набора',
      before: T60,
      after: 'Набор',
      action: `Поменял "Название набора" с ${T60} на Набор`,
    },
  ])('SS-22 $name', ({ label, before, after, action }) => {
    expect(settingChangeJournal(label, before, after)).toEqual({ action, changes: [] })
  })

  test('SS-22 a number is formatted without a unit', () => {
    expect(settingChangeJournal('Масла, %', 35, 40)).toEqual({
      action: 'Поменял "Масла, %" с 35 на 40',
      changes: [],
    })
  })
})

describe('SS-23 journal entry for a long text', () => {
  test.each([
    {
      name: 'a long before',
      label: 'Название набора',
      before: T61,
      after: 'Набор',
    },
    {
      name: 'a long after',
      label: 'Текст набора у галочки',
      before: 'Набор',
      after: T61,
    },
    {
      name: 'both long',
      label: 'Название набора',
      before: T61,
      after: T61 + 'б',
    },
  ])('SS-23 $name moves the values into one change', ({ label, before, after }) => {
    expect(settingChangeJournal(label, before, after)).toEqual({
      action: `Поменял "${label}"`,
      changes: [{ field: label, before, after }],
    })
  })

  test('SS-23 length is counted in Unicode characters, not UTF-16 units', () => {
    const sixty = 'а'.repeat(59) + '𝒜'
    expect(settingChangeJournal('Название набора', sixty, 'Набор')).toEqual({
      action: `Поменял "Название набора" с ${sixty} на Набор`,
      changes: [],
    })
  })

  test('SS-23 an empty before inside the change is written as пусто', () => {
    expect(settingChangeJournal('Название набора', '', T61)).toEqual({
      action: 'Поменял "Название набора"',
      changes: [{ field: 'Название набора', before: 'пусто', after: T61 }],
    })
  })
})

describe('SS-24 journal entry for addresses', () => {
  const a = (name: string, line: string) => ({ name, line })

  test.each([
    {
      name: 'a list over 60 characters is split by address, only the changed one is named',
      before: [a('Головний офіс', 'м. Київ БЦ Гулівер оф. 546'), a('Склад Харків', 'Провулок Подільський 7')],
      after: [a('Головний офіс', 'м. Київ БЦ Гулівер оф. 547'), a('Склад Харків', 'Провулок Подільський 7')],
      changes: [{ field: 'Головний офіс', before: 'м. Київ БЦ Гулівер оф. 546', after: 'м. Київ БЦ Гулівер оф. 547' }],
    },
    {
      name: 'an added address has no before',
      before: [a('Офіс', 'К1')],
      after: [a('Офіс', 'К1'), a('Склад', 'Х2')],
      changes: [{ field: 'Склад', after: 'Х2' }],
    },
    {
      name: 'a removed address has no after and a shifted one is not a reorder',
      before: [a('A', 'a1'), a('B', 'b1'), a('C', 'c1')],
      after: [a('A', 'a1'), a('C', 'c1')],
      changes: [{ field: 'B', before: 'b1' }],
    },
    {
      name: 'a swap gives one порядок change',
      before: [a('Офіс', 'К1'), a('Склад', 'Х2')],
      after: [a('Склад', 'Х2'), a('Офіс', 'К1')],
      changes: [{ field: 'порядок', before: 'Офіс, Склад', after: 'Склад, Офіс' }],
    },
    {
      name: 'changed and added in after order, then removed, then the order',
      before: [a('A', 'a1'), a('B', 'b1'), a('C', 'c1')],
      after: [a('C', 'c2'), a('D', 'd1'), a('A', 'a2')],
      changes: [
        { field: 'C', before: 'c1', after: 'c2' },
        { field: 'D', after: 'd1' },
        { field: 'A', before: 'a1', after: 'a2' },
        { field: 'B', before: 'b1' },
        { field: 'порядок', before: 'A, B, C', after: 'C, D, A' },
      ],
    },
    {
      name: 'names are compared case-sensitively and a rename is an add plus a remove',
      before: [a('Офіс', 'К1')],
      after: [a('офіс', 'К1')],
      changes: [
        { field: 'офіс', after: 'К1' },
        { field: 'Офіс', before: 'К1' },
      ],
    },
    {
      name: 'an emptied list',
      before: [a('Офіс', 'К1')],
      after: [],
      changes: [{ field: 'Офіс', before: 'К1' }],
    },
  ])('SS-24 $name', ({ before, after, changes }) => {
    expect(settingChangeJournal('Адреса', before, after)).toEqual({
      action: 'Поменял "Адреса"',
      changes,
    })
  })

  test('SS-24 a short address list still goes by address, not inline', () => {
    expect(settingChangeJournal('Адреса', [{ name: 'A', line: '1' }], [{ name: 'A', line: '2' }])).toEqual({
      action: 'Поменял "Адреса"',
      changes: [{ field: 'A', before: '1', after: '2' }],
    })
  })
})
