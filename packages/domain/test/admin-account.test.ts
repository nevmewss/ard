import { expect, test } from 'vitest'
import {
  LOGIN_MAX_LENGTH,
  NAME_MAX_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  loginProblem,
  nameProblem,
  normalizeLogin,
  passwordProblem,
} from '../src/admin-account.ts'

test('AC-2 the limits are the ones the spec gives', () => {
  expect([PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH, LOGIN_MAX_LENGTH, NAME_MAX_LENGTH]).toEqual([8, 200, 32, 60])
})

test.each([
  { name: 'AC-1 trimming and lowercasing happen together', input: '  Sergey_01 ', out: 'sergey_01' },
  { name: 'AC-1 tabs and newlines at the edges are trimmed', input: '\t\nVlad\n ', out: 'vlad' },
  { name: 'AC-1 whitespace inside is kept', input: ' A b ', out: 'a b' },
])('$name', ({ input, out }) => {
  expect(normalizeLogin(input)).toBe(out)
})

test.each([
  { name: 'AC-2 blank after trimming is empty', input: '   ', out: 'empty' },
  { name: 'AC-2 the empty string is empty', input: '', out: 'empty' },
  {
    name: 'AC-2 capitals and edge spaces are not an error, the check runs after normalizing',
    input: ' Vlad-2 ',
    out: null,
  },
  { name: 'AC-2 digits, hyphen and underscore are allowed', input: '0-9_z', out: null },
  { name: 'AC-2 a space inside is a format problem', input: 'vlad 2', out: 'format' },
  { name: 'AC-2 a Cyrillic look-alike letter is a format problem', input: 'vlаd', out: 'format' },
  { name: 'AC-2 a dot is outside the set', input: 'vlad.2', out: 'format' },
  { name: 'AC-2 exactly the maximum length is fine', input: 'a'.repeat(32), out: null },
  { name: 'AC-2 one character over the maximum is too long', input: 'a'.repeat(33), out: 'too_long' },
  {
    name: 'AC-2 length is checked before the character set',
    input: 'vlad.'.repeat(7),
    out: 'too_long',
  },
  {
    name: 'AC-2 length is counted in Unicode characters, so 32 emoji are not too long',
    input: '\u{1F511}'.repeat(32),
    out: 'format',
  },
  {
    name: 'AC-2 the length limit applies after trimming',
    input: ' ' + 'a'.repeat(32) + ' ',
    out: null,
  },
])('$name', ({ input, out }) => {
  expect(loginProblem(input)).toBe(out)
})

test.each([
  {
    name: 'AC-3 the limit is counted in characters after trimming, not bytes or before trimming',
    input: '  ' + 'я'.repeat(60) + ' ',
    out: null,
  },
  { name: 'AC-3 blank after trimming is empty', input: ' ', out: 'empty' },
  { name: 'AC-3 one character over the maximum is too long', input: 'я'.repeat(61), out: 'too_long' },
  { name: 'AC-3 letters, inner spaces and signs are allowed', input: 'Менеджер Влад (2-й)!', out: null },
  {
    name: 'AC-3 length is counted in Unicode characters, so 60 emoji are fine',
    input: '\u{1F511}'.repeat(60),
    out: null,
  },
])('$name', ({ input, out }) => {
  expect(nameProblem(input)).toBe(out)
})

test.each([
  { name: 'AC-4 one character short is too short', input: '1234567', out: 'too_short' },
  { name: 'AC-4 exactly the minimum is fine', input: '12345678', out: null },
  { name: 'AC-4 edge spaces count, the password is not trimmed', input: '  123456', out: null },
  { name: 'AC-4 seven spaces are too short, not empty', input: ' '.repeat(7), out: 'too_short' },
  {
    name: 'AC-4 length is counted in Unicode characters, seven emoji are too short',
    input: '\u{1F511}'.repeat(7),
    out: 'too_short',
  },
  { name: 'AC-4 exactly the maximum is fine', input: 'x'.repeat(200), out: null },
  { name: 'AC-4 one character over the maximum is too long', input: 'x'.repeat(201), out: 'too_long' },
  {
    name: 'AC-4 200 emoji are within the maximum',
    input: '\u{1F511}'.repeat(200),
    out: null,
  },
  { name: 'AC-4 no other requirement, letters only is fine', input: 'password', out: null },
])('$name', ({ input, out }) => {
  expect(passwordProblem(input)).toBe(out)
})

test('AC-4 the empty password is too short and nothing throws', () => {
  expect(passwordProblem('')).toBe('too_short')
})
