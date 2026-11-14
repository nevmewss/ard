import { expect, test } from 'vitest'
import { DESCRIPTION_PLACEHOLDERS, cleanDescriptionHtml, fillDescriptionPlaceholders } from '../src/description-html.ts'

const catalogDescription =
  "Група аромату - Квіткові / Східні<br /><br />Масла - 40% <br /><br /><strong>Кому та як</strong> Дерев'яний"

const rows = Object.freeze([
  {
    name: 'DH-1 editor tags headings bold italic and lists are kept',
    html: '<h3>Ноти</h3><p>Раз <strong>два</strong> <em>три</em></p><ul><li>a</li></ul><ol><li>b</li></ol>',
    expected: '<h3>Ноти</h3><p>Раз <strong>два</strong> <em>три</em></p><ul><li>a</li></ul><ol><li>b</li></ol>',
  },
  {
    name: 'DH-1 br and hr come out self-closed',
    html: '<p>a<br>b</p><hr>',
    expected: '<p>a<br />b</p><hr />',
  },
  {
    name: 'DH-2 div and span are unwrapped and their text stays',
    html: '<div style="color:red">Раз <span>два</span></div>',
    expected: 'Раз два',
  },
  {
    name: 'DH-2 script and style are removed together with their content',
    html: 'Текст<script>alert(1)</script><style>p{}</style>',
    expected: 'Текст',
  },
  {
    name: 'DH-2 img is removed as a tag',
    html: 'a<img src="x" onerror="alert(1)">b',
    expected: 'ab',
  },
  {
    name: 'DH-2 an html comment is removed',
    html: 'a<!-- note -->b',
    expected: 'ab',
  },
  {
    name: 'DH-3 every attribute of a plain tag is removed',
    html: '<p onclick="x()" class="c">Текст</p>',
    expected: '<p>Текст</p>',
  },
  {
    name: 'DH-3 a keeps href rel and target with target last',
    html: '<a href="https://x.ua" target="_blank" rel="noopener">ok</a>',
    expected: '<a href="https://x.ua" rel="noopener" target="_blank">ok</a>',
  },
  {
    name: 'DH-3 a same-site href without a scheme is kept',
    html: '<a href="/info">r</a>',
    expected: '<a href="/info">r</a>',
  },
  {
    name: 'DH-3 a javascript href is dropped and the link stays',
    html: '<a href="javascript:alert(1)">bad</a>',
    expected: '<a>bad</a>',
  },
  {
    name: 'DH-3 a protocol-relative href is dropped',
    html: '<a href="//evil.example">pr</a>',
    expected: '<a>pr</a>',
  },
  {
    name: 'DH-3 tel href is kept and target other than _blank is dropped',
    html: '<a href="tel:+380501234567" target="_top">call</a>',
    expected: '<a href="tel:+380501234567">call</a>',
  },
  {
    name: 'DH-4 ampersand and angle brackets are escaped while quotes stay',
    html: `a & b < c > d "e" f'g`,
    expected: `a &amp; b &lt; c &gt; d "e" f'g`,
  },
  {
    name: 'DH-6 placeholders survive as plain text next to a percent sign and inside strong',
    html: '<p>Масла - {масла}%</p><p><strong>{стойкость}</strong> год</p>',
    expected: '<p>Масла - {масла}%</p><p><strong>{стойкость}</strong> год</p>',
  },
])

test.each(rows)('$name', ({ html, expected }) => {
  expect(cleanDescriptionHtml(html)).toBe(expected)
})

test.each(rows.map(row => ({ name: row.name, expected: row.expected })))(
  'DH-5 cleaning the result of: $name changes nothing',
  ({ expected }) => {
    expect(cleanDescriptionHtml(cleanDescriptionHtml(expected))).toBe(expected)
  }
)

test('DH-5 a catalog description in the current format comes out unchanged', () => {
  expect(cleanDescriptionHtml(catalogDescription)).toBe(catalogDescription)
})

test('DH-2 an empty string gives an empty string', () => {
  expect(cleanDescriptionHtml('')).toBe('')
})

test('DH-7 the placeholder constants hold the exact labels', () => {
  expect(DESCRIPTION_PLACEHOLDERS).toEqual({ oils: '{масла}', longevity: '{стойкость}' })
})

const fillRows = Object.freeze([
  { name: 'the common case keeps the percent sign', html: 'Масла - {масла}%', expected: 'Масла - 35%' },
  {
    name: 'surrounding text is not changed',
    html: '<br />Масла - {масла}% <br /><br />Кому',
    expected: '<br />Масла - 35% <br /><br />Кому',
  },
  { name: 'the second label', html: 'Стійкість {стойкость} год', expected: 'Стійкість 28 год' },
  {
    name: 'several occurrences of both labels',
    html: '{масла} и {стойкость}, снова {масла}',
    expected: '35 и 28, снова 35',
  },
  { name: 'a label inside a tag', html: '<strong>{масла}</strong>', expected: '<strong>35</strong>' },
  { name: 'a hand-typed number is left alone', html: 'Масла - 40%', expected: 'Масла - 40%' },
  {
    name: 'other spellings stay as they are',
    html: '{Масла} { масла } {масла {oils} {неизвестная}',
    expected: '{Масла} { масла } {масла {oils} {неизвестная}',
  },
  { name: 'an empty string', html: '', expected: '' },
  { name: 'a label inside an href value', html: '<a href="/o/{масла}">x</a>', expected: '<a href="/o/35">x</a>' },
])

test.each(fillRows)('DH-7 $name', ({ html, expected }) => {
  expect(fillDescriptionPlaceholders(html, { oils: 35, longevity: 28 })).toBe(expected)
})

test('DH-7 the value comes from the input and not from a constant', () => {
  expect(fillDescriptionPlaceholders('Масла - {масла}%', { oils: 100, longevity: 72 })).toBe('Масла - 100%')
})

test('DH-7 adjacent labels are replaced without a separator', () => {
  expect(fillDescriptionPlaceholders('{масла}{масла}', { oils: 1, longevity: 1 })).toBe('11')
})
