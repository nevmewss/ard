import { expect, test } from 'vitest'
import { similarTitle } from '../src/similar-title.ts'

function titles(): string[] {
  return ['Chanel', 'Tom Ford', 'Lanvin', 'Chanel Paris', 'Dior', 'Dion']
}

test.each([
  { name: 'SM-1 an empty value gives null', value: '', expected: null },
  { name: 'SM-1 a value of only spaces gives null', value: '   ', expected: null },
  {
    name: 'SM-1 a value equal to a title ignoring case and edge spaces gives null',
    value: ' chanel ',
    expected: null,
  },
  { name: 'SM-2 one extra letter at the end finds the title', value: 'Chanell', expected: 'Chanel' },
  {
    name: 'SM-2 a lowercase value with one extra letter finds the title with a space',
    value: 'tom fords',
    expected: 'Tom Ford',
  },
  { name: 'SM-2 distance 2 is still a match', value: 'Lanvinnn', expected: 'Lanvin' },
  { name: 'SM-2 distance 3 gives null', value: 'Lanvinnnn', expected: null },
  {
    name: 'SM-2 at equal distance the title standing earlier wins',
    value: 'Dio',
    expected: 'Dior',
  },
  {
    name: 'SM-2 the smaller distance wins over a title standing earlier',
    value: 'Dionn',
    expected: 'Dion',
  },
  {
    name: 'SM-2 the smaller distance wins over a shorter title that is far away',
    value: 'Chanel Pari',
    expected: 'Chanel Paris',
  },
  {
    name: 'SM-3 the title is returned with its own case, not the value case',
    value: 'LANVI',
    expected: 'Lanvin',
  },
])('$name', ({ value, expected }) => {
  expect(similarTitle(value, titles())).toBe(expected)
})
