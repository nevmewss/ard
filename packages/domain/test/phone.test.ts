import { Mask } from 'maska'
import { expect, test } from 'vitest'
import { PHONE_MASK, isValidPhone, phoneDigits } from '../src/phone.ts'

test.each([
  {
    name: 'PH-2 a leading 38 elsewhere than at the very start of the digits is left in place',
    input: '8 067 381 23 45',
    digits: '80673812345',
    valid: false,
  },
  {
    name: 'PH-2 a leading 38 is stripped once even though what remains still starts with 38',
    input: '+38 (+380635818420',
    digits: '380635818420',
    valid: false,
  },
  {
    name: 'PH-1 invisible bidirectional direction marks around the digits are dropped like spaces',
    input: '‪063 581 84 20‬',
    digits: '0635818420',
    valid: true,
  },
  {
    name: 'PH-2 stripping the leading 38 does not insert the missing leading zero of the local number',
    input: '+38 (635) 818-42-0',
    digits: '635818420',
    valid: false,
  },
  {
    name: 'PH-3 nine digits after stripping the leading 38 fail validation even though they start with 0',
    input: '+38 (063) 581-84-2',
    digits: '063581842',
    valid: false,
  },
  {
    name: 'PH-2 exactly ten digits are left alone even when they begin with 38',
    input: '+38 (063) 581-84',
    digits: '3806358184',
    valid: false,
  },
  {
    name: 'PH-2 stripping the leading 38 never trims the extra digit left over at the end',
    input: '3806358184201',
    digits: '06358184201',
    valid: false,
  },
  {
    name: 'PH-2 two digits equal to 38 by themselves are left alone because there are not more than ten',
    input: '+38 (',
    digits: '38',
    valid: false,
  },
])('$name', ({ input, digits, valid }) => {
  const result = phoneDigits(input)
  expect(result).toBe(digits)
  expect(isValidPhone(result)).toBe(valid)
})

test.each([
  {
    name: 'PH-4 pasting a full international number into an empty field yields a valid number',
    before: '',
    pasted: '+380635818420',
    masked: '+38 (063) 581-84-20',
    digits: '0635818420',
    valid: true,
  },
  {
    name: 'PH-4 pasting a full international number into a field already showing +38 ( yields a number that fails validation instead of a wrong one that passes',
    before: '+38 (',
    pasted: '+380635818420',
    masked: '+38 (380) 635-81-84',
    digits: '3806358184',
    valid: false,
  },
  {
    name: 'PH-4 pasting local digits into a field already showing +38 ( still yields a valid number',
    before: '+38 (',
    pasted: '0635818420',
    masked: '+38 (063) 581-84-20',
    digits: '0635818420',
    valid: true,
  },
  {
    name: 'PH-4 pasting the old space-separated local format into an empty field yields a valid number',
    before: '',
    pasted: '8 063 581 84 20',
    masked: '+38 (063) 581-84-20',
    digits: '0635818420',
    valid: true,
  },
])('$name', ({ before, pasted, masked, digits, valid }) => {
  const value = new Mask({ mask: PHONE_MASK }).masked(before + pasted)
  expect(value).toBe(masked)
  const result = phoneDigits(value)
  expect(result).toBe(digits)
  expect(isValidPhone(result)).toBe(valid)
})

test.each([
  {
    name: 'PH-3 a landline-style prefix such as 044 passes because operator codes are not checked',
    digits: '0441234567',
    expected: true,
  },
  {
    name: 'PH-3 a masked value with parentheses and dashes fails outright because isValidPhone does not strip anything itself',
    digits: '+38 (063) 581-84-20',
    expected: false,
  },
])('$name', ({ digits, expected }) => {
  expect(isValidPhone(digits)).toBe(expected)
})
