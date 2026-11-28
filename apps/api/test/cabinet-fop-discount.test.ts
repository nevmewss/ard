import { expect, test } from 'vitest'
import { shownFopDiscount } from '@limans/domain/cabinet'

const ours = { total: 314, fopDiscount: 24 }
const order = { paymentCode: 'card_pay', total: 338, fopDiscount: 0, statusId: 2 }

test('CB-25 shownFopDiscount is our discount only when OpenCart total equals ours plus the discount, the status is not final and OpenCart has no discount of its own', () => {
  // is_paid does not take part in the rule, so both values must give the same answer
  const paid = { ...order, isPaid: true }
  const unpaid = { ...order, isPaid: false }

  expect(shownFopDiscount(paid, ours)).toBe(24)
  expect(shownFopDiscount(unpaid, ours)).toBe(24)

  expect(shownFopDiscount({ ...order, total: 547 }, ours)).toBe(0)

  expect([5, 10, 13].map(statusId => shownFopDiscount({ ...order, statusId }, ours))).toEqual([0, 0, 0])

  expect(shownFopDiscount({ ...order, fopDiscount: 20 }, ours)).toBe(0)
})
