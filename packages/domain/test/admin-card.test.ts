import { expect, test } from 'vitest'
import { cardChanges } from '../src/admin-card.ts'
import type { CardChange, CardSite, CardValues } from '../src/admin-card.ts'

function before(): CardValues {
  return {
    sku: '210',
    title: 'Парфуми №210',
    sectionTitle: 'Жіночі',
    brand: 'Tom Ford',
    aromaGroups: ['Східні', 'Квіткові'],
    descriptionHtml: '<p>A</p>',
    isTop: false,
    photo: null,
    sites: [
      { site: 's-one', price: 166, photo: null },
      { site: 's-two', price: 170, photo: 's-two/x.webp' },
    ],
  }
}

function after(edit: (card: CardValues) => void): CardValues {
  const card = before()
  edit(card)
  return card
}

function siteOf(card: CardValues, slug: string): CardSite {
  const found = card.sites.find(item => item.site === slug)
  if (!found) {
    throw new Error(`no site ${slug}`)
  }
  return found
}

test('CD-2 no difference gives an empty list', () => {
  expect(cardChanges(before(), before())).toEqual([])
})

test('CD-2 every kind of edit comes out in the fixed order, common before sites, site rows price then photo', () => {
  const changed = after(card => {
    card.sku = '211'
    card.sectionTitle = 'Унісекс'
    card.brand = 'Lanvin'
    card.aromaGroups = ['Східні']
    card.title = 'Парфуми №211'
    card.descriptionHtml = '<p>A2</p>'
    card.isTop = true
    card.photo = 'a.webp'
    const one = siteOf(card, 's-one')
    one.price = 180
    one.photo = 's-one/b.webp'
    siteOf(card, 's-two').price = 175
  })

  expect(cardChanges(before(), changed)).toEqual([
    { field: 'артикул', before: '210', after: '211' },
    { field: 'раздел', before: 'Жіночі', after: 'Унісекс' },
    { field: 'бренд', before: 'Tom Ford', after: 'Lanvin' },
    { field: 'группы', before: 'Східні, Квіткові', after: 'Східні' },
    { scope: 'common', field: 'название', before: 'Парфуми №210', after: 'Парфуми №211' },
    { scope: 'common', field: 'описание изменено' },
    { scope: 'common', field: 'топ', before: 'нет', after: 'да' },
    { scope: 'common', field: 'фото', before: '-', after: 'a.webp' },
    { scope: 's-one', field: 'цена', before: '166', after: '180' },
    { scope: 's-one', field: 'фото', before: 'как в общем (-)', after: 's-one/b.webp' },
    { scope: 's-two', field: 'цена', before: '170', after: '175' },
  ])
})

test('CD-2 sites follow the order of after.sites', () => {
  const changed = after(card => {
    card.sites = [
      { site: 's-two', price: 175, photo: 's-two/x.webp' },
      { site: 's-one', price: 180, photo: null },
    ]
  })

  expect(cardChanges(before(), changed)).toEqual([
    { scope: 's-two', field: 'цена', before: '170', after: '175' },
    { scope: 's-one', field: 'цена', before: '166', after: '180' },
  ])
})

test('CD-3 a changed title gives one common row with values as they are', () => {
  const changed = after(card => {
    card.title = 'Парфуми №211'
  })

  expect(cardChanges(before(), changed)).toEqual([
    { scope: 'common', field: 'название', before: 'Парфуми №210', after: 'Парфуми №211' },
  ])
})

test('CD-4 the same groups in another order give no rows', () => {
  const changed = after(card => {
    card.aromaGroups = ['Квіткові', 'Східні']
  })

  expect(cardChanges(before(), changed)).toEqual([])
})

test('CD-4 an empty set of groups is written as a dash', () => {
  const changed = after(card => {
    card.aromaGroups = []
  })

  expect(cardChanges(before(), changed)).toEqual([{ field: 'группы', before: 'Східні, Квіткові', after: '-' }])
})

test('CD-4 an added group is a difference and the groups keep the given order', () => {
  const changed = after(card => {
    card.aromaGroups = ['Східні', 'Квіткові', 'Деревні']
  })

  expect(cardChanges(before(), changed)).toEqual([
    { field: 'группы', before: 'Східні, Квіткові', after: 'Східні, Квіткові, Деревні' },
  ])
})

test('CD-4 one group replaced by another with the same count is a difference', () => {
  const changed = after(card => {
    card.aromaGroups = ['Східні', 'Деревні']
  })

  expect(cardChanges(before(), changed)).toEqual([
    { field: 'группы', before: 'Східні, Квіткові', after: 'Східні, Деревні' },
  ])
})

test('CD-5 a changed description gives a text-free common row and no site rows', () => {
  const changed = after(card => {
    card.descriptionHtml = '<p>A2</p>'
  })

  expect(cardChanges(before(), changed)).toEqual([{ scope: 'common', field: 'описание изменено' }])
})

test('CD-6 a changed isTop gives only the common row', () => {
  const changed = after(card => {
    card.isTop = true
  })

  expect(cardChanges(before(), changed)).toEqual([{ scope: 'common', field: 'топ', before: 'нет', after: 'да' }])
})

test('CD-8 a site that exists only in after gives no rows', () => {
  const changed = after(card => {
    card.sites.push({ site: 's-three', price: 90 })
  })

  expect(cardChanges(before(), changed)).toEqual([])
})

test('CD-8 a site that exists only in before gives no rows', () => {
  const changed = after(card => {
    card.sites = card.sites.filter(item => item.site !== 's-two')
  })

  expect(cardChanges(before(), changed)).toEqual([])
})

test('CD-10 a changed sku is the first row, before the section row', () => {
  const changed = after(card => {
    card.sku = '211'
    card.sectionTitle = 'Унісекс'
  })

  expect(cardChanges(before(), changed)).toEqual([
    { field: 'артикул', before: '210', after: '211' },
    { field: 'раздел', before: 'Жіночі', after: 'Унісекс' },
  ])
})

test.each<[string, (card: CardValues) => void, CardChange[]]>([
  [
    'an own photo that became null is written as in common',
    card => {
      siteOf(card, 's-two').photo = null
    },
    [{ scope: 's-two', field: 'фото', before: 's-two/x.webp', after: 'как в общем (-)' }],
  ],
  [
    'a new common photo and an own photo that became null give the as-in-common text with the new common path',
    card => {
      card.photo = 'c.webp'
      siteOf(card, 's-two').photo = null
    },
    [
      { scope: 'common', field: 'фото', before: '-', after: 'c.webp' },
      { scope: 's-two', field: 'фото', before: 's-two/x.webp', after: 'как в общем (c.webp)' },
    ],
  ],
  [
    'a new common photo gives one common row and none for the inheriting or the own-photo site',
    card => {
      card.photo = 'c.webp'
    },
    [{ scope: 'common', field: 'фото', before: '-', after: 'c.webp' }],
  ],
])('CD-11 %s', (_name, edit, expected) => {
  expect(cardChanges(before(), after(edit))).toEqual(expected)
})

test('CD-11 a common photo that became null is written as a dash', () => {
  const start = before()
  start.photo = 'a.webp'

  expect(cardChanges(start, before())).toEqual([{ scope: 'common', field: 'фото', before: 'a.webp', after: '-' }])
})

test('CD-11 an inheriting site that gets its own photo is compared with the common path of the before side', () => {
  const start = before()
  start.photo = 'a.webp'
  const end = before()
  end.photo = 'b.webp'
  siteOf(end, 's-one').photo = 's-one/z.webp'

  expect(cardChanges(start, end)).toEqual([
    { scope: 'common', field: 'фото', before: 'a.webp', after: 'b.webp' },
    { scope: 's-one', field: 'фото', before: 'как в общем (a.webp)', after: 's-one/z.webp' },
  ])
})

test('CD-11 an absent photo field is the same as null, on each side and each level separately', () => {
  const start = before()
  delete start.photo
  const end = before()
  delete siteOf(end, 's-one').photo

  expect(cardChanges(start, end)).toEqual([])
})

test('CD-11 an absent common photo field reads as null when the other side has a path', () => {
  const start = before()
  delete start.photo
  const end = before()
  end.photo = 'a.webp'

  expect(cardChanges(start, end)).toEqual([{ scope: 'common', field: 'фото', before: '-', after: 'a.webp' }])
  expect(cardChanges(end, start)).toEqual([{ scope: 'common', field: 'фото', before: 'a.webp', after: '-' }])
})

test('CD-12 only the changed site gets a price row, with plain numbers', () => {
  const changed = after(card => {
    siteOf(card, 's-one').price = 1200
  })

  expect(cardChanges(before(), changed)).toEqual([{ scope: 's-one', field: 'цена', before: '166', after: '1200' }])
})

test('CD-12 each site compares its price with its own previous one, not with another site', () => {
  const changed = after(card => {
    siteOf(card, 's-one').price = 170
    siteOf(card, 's-two').price = 166
  })

  expect(cardChanges(before(), changed)).toEqual([
    { scope: 's-one', field: 'цена', before: '166', after: '170' },
    { scope: 's-two', field: 'цена', before: '170', after: '166' },
  ])
})
