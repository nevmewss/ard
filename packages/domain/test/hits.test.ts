import { expect, test } from 'vitest'
import { orderHits } from '@limans/domain/hits'

test.each([
  {
    name: 'ordered members come first in the order of `order`, the rest keep their own order',
    members: ['a', 'b', 'c', 'd'],
    order: ['c', 'a'],
    expected: ['c', 'a', 'b', 'd'],
  },
  {
    name: 'a repeated entry in `order` counts once at its first place and entries outside members are dropped',
    members: ['a', 'b', 'c'],
    order: ['x', 'b', 'b', 'a'],
    expected: ['b', 'a', 'c'],
  },
  {
    name: 'an empty order keeps the members as they are',
    members: ['a', 'b'],
    order: [],
    expected: ['a', 'b'],
  },
  {
    name: 'no members give no result even when the order names a product',
    members: [],
    order: ['a'],
    expected: [],
  },
])('A9-1 orderHits $name', ({ members, order, expected }) => {
  expect(orderHits(members, order)).toEqual(expected)
})

test('A9-1 orderHits does not change its inputs', () => {
  const members = Object.freeze(['a', 'b', 'c'])
  const order = Object.freeze(['c', 'c', 'a'])

  expect(orderHits(members, order)).toEqual(['c', 'a', 'b'])
  expect(members).toEqual(['a', 'b', 'c'])
  expect(order).toEqual(['c', 'c', 'a'])
})
