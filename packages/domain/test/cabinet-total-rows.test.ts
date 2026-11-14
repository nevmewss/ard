import { expect, test } from 'vitest'
import { cabinetTotalRows } from '../src/cabinet.ts'
import type { OpencartTotal } from '../src/cabinet.ts'

const row = (code: string, title: string, value: number): OpencartTotal => ({ code, title, value })

test('rule 1: sub_total and total rows are left out, others keep order, title and value as amount', () => {
  const totals = [
    row('sub_total', 'Сума', 1000),
    row('shipping', 'Доставка', 80),
    row('wheel_prize', 'Приз колеса', -50.5),
    row('total', 'Разом', 1029.5),
  ]

  expect(cabinetTotalRows(totals, 0)).toEqual([
    { kind: 'shipping', title: 'Доставка', amount: 80 },
    { kind: 'prize', title: 'Приз колеса', amount: -50.5 },
  ])
})

test('rule 2: a row is recognised by its code first, ignoring letter case', () => {
  const totals = [
    row('bottle', 'Row', 10),
    row('flacon', 'Row', 11),
    row('spray', 'Row', 12),
    row('pack', 'Row', 13),
    row('packing', 'Row', 14),
    row('premium_set', 'Row', 15),
    row('wheel_prize', 'Row', 16),
    row('shipping', 'Row', 17),
    row('SHIPPING', 'Row', 18),
    row('Premium_Set', 'Row', 19),
    row('bottle', 'Доставка', 20),
  ]

  expect(cabinetTotalRows(totals, 0)).toEqual([
    { kind: 'bottle', title: 'Row', amount: 10 },
    { kind: 'bottle', title: 'Row', amount: 11 },
    { kind: 'spray', title: 'Row', amount: 12 },
    { kind: 'packing', title: 'Row', amount: 13 },
    { kind: 'packing', title: 'Row', amount: 14 },
    { kind: 'set', title: 'Row', amount: 15 },
    { kind: 'prize', title: 'Row', amount: 16 },
    { kind: 'shipping', title: 'Row', amount: 17 },
    { kind: 'shipping', title: 'Row', amount: 18 },
    { kind: 'set', title: 'Row', amount: 19 },
    { kind: 'bottle', title: 'Доставка', amount: 20 },
  ])
})

test('rule 3: an unknown code is recognised by its title, "Сюрприз" is not a prize', () => {
  const titles = [
    'Флакон 50 мл',
    'ФЛАКОН',
    'Спрей',
    'Пакування',
    'Упаковка',
    'Набір',
    'Набор подарочный',
    'Подарунок',
    'Приз за колесо',
    'Доставка Новою поштою',
    'bottle',
    'flacon',
    'SPRAY',
    'pack',
    'packing',
    'premium_set',
    'wheel_prize',
    'shipping',
    'Сюрприз',
  ]
  const totals = titles.map((title, i) => row('custom', title, i + 1))

  expect(cabinetTotalRows(totals, 0)).toEqual([
    { kind: 'bottle', title: 'Флакон 50 мл', amount: 1 },
    { kind: 'bottle', title: 'ФЛАКОН', amount: 2 },
    { kind: 'spray', title: 'Спрей', amount: 3 },
    { kind: 'packing', title: 'Пакування', amount: 4 },
    { kind: 'packing', title: 'Упаковка', amount: 5 },
    { kind: 'set', title: 'Набір', amount: 6 },
    { kind: 'set', title: 'Набор подарочный', amount: 7 },
    { kind: 'prize', title: 'Подарунок', amount: 8 },
    { kind: 'prize', title: 'Приз за колесо', amount: 9 },
    { kind: 'shipping', title: 'Доставка Новою поштою', amount: 10 },
    { kind: 'bottle', title: 'bottle', amount: 11 },
    { kind: 'bottle', title: 'flacon', amount: 12 },
    { kind: 'spray', title: 'SPRAY', amount: 13 },
    { kind: 'packing', title: 'pack', amount: 14 },
    { kind: 'packing', title: 'packing', amount: 15 },
    { kind: 'set', title: 'premium_set', amount: 16 },
    { kind: 'prize', title: 'wheel_prize', amount: 17 },
    { kind: 'shipping', title: 'shipping', amount: 18 },
    { kind: 'other', title: 'Сюрприз', amount: 19 },
  ])
})

test('rule 4: a negative row with an unknown code is fop by the order fop_discount, "ФОП" or a standalone 7%, else discount', () => {
  const totals = [
    row('custom', 'Знижка', -123.45),
    row('custom', 'Знижка', -(0.1 + 0.2)),
    row('custom', 'Знижка ФОП', -40),
    row('custom', 'Знижка 7%', -70),
    row('custom', 'Знижка 7 %', -71),
    row('custom', 'Знижка 17%', -170),
    row('custom', 'Знижка', -5),
    row('custom', 'Націнка ФОП 7%', 25),
  ]

  expect(cabinetTotalRows(totals.slice(0, 1), 123.45)).toEqual([
    { kind: 'fop', title: 'Знижка', amount: -123.45 },
  ])
  expect(cabinetTotalRows(totals.slice(1, 2), 0.3)).toEqual([
    { kind: 'fop', title: 'Знижка', amount: -(0.1 + 0.2) },
  ])
  expect(cabinetTotalRows(totals.slice(2), 0)).toEqual([
    { kind: 'fop', title: 'Знижка ФОП', amount: -40 },
    { kind: 'fop', title: 'Знижка 7%', amount: -70 },
    { kind: 'fop', title: 'Знижка 7 %', amount: -71 },
    { kind: 'discount', title: 'Знижка 17%', amount: -170 },
    { kind: 'discount', title: 'Знижка', amount: -5 },
    { kind: 'other', title: 'Націнка ФОП 7%', amount: 25 },
  ])
})

test('rule 5: anything else is other and keeps its OpenCart title', () => {
  const totals = [
    row('custom', 'Комісія за оплату', 50),
    row('tax', 'Податок', 0),
  ]

  expect(cabinetTotalRows(totals, 0)).toEqual([
    { kind: 'other', title: 'Комісія за оплату', amount: 50 },
    { kind: 'other', title: 'Податок', amount: 0 },
  ])
})
