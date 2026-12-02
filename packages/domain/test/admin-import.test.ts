import { expect, test } from 'vitest'
import {
  cardFieldProblem,
  csvText,
  exportCells,
  fileHeader,
  parseCsv,
  parseProductTable,
  planImport,
} from '../src/admin-import.ts'
import type { ExportProduct, FileCell, ImportCatalog, ParsedRow } from '../src/admin-import.ts'

const SITES = Object.freeze(['s-one', 's-two'])
const VOLUME = 'Объём, мл'

function im1(): ExportProduct {
  return {
    sku: 'IM1',
    title: 'Парфуми №1',
    section: 'sec-a',
    brand: 'Chanel',
    aromaGroups: ['g-one', 'g-two'],
    descriptionHtml: '<p>A</p>',
    isTop: false,
    sites: [
      { site: 's-one', price: 166 },
      { site: 's-two', price: 175 },
    ],
  }
}

function p0210(): ExportProduct {
  return {
    sku: '0210',
    title: 'Парфуми 5 мл',
    section: 'sec-b',
    brand: 'Lanvin',
    aromaGroups: [],
    descriptionHtml: 'Масла - {масла}%<br />',
    isTop: true,
    sites: [
      { site: 's-one', price: 120 },
      { site: 's-two', price: 100 },
    ],
  }
}

// IM-31: a title that starts with a formula sign, a description with every character a file format can break on, a site with the price 0
function trickyProduct(): ExportProduct {
  return {
    sku: 'A=1',
    title: '=SUM(1)',
    section: 'sec-a',
    brand: 'Chanel',
    aromaGroups: ['g-three'],
    descriptionHtml: 'a\nb\'"<br />; {масла}',
    isTop: false,
    sites: [
      { site: 's-one', price: 150 },
      { site: 's-two', price: 0 },
    ],
  }
}

function catalogOf(products: ExportProduct[], over: Partial<ImportCatalog> = {}): ImportCatalog {
  return {
    sites: ['s-one', 's-two'],
    sections: [
      { slug: 'sec-a', title: 'Розділ А' },
      { slug: 'sec-b', title: 'Розділ Б' },
    ],
    brands: ['Chanel', 'Lanvin'],
    aromaGroups: ['g-one', 'g-two', 'g-three'],
    products,
    deletedSkus: ['IM9'],
    isOwner: true,
    ...over,
  }
}

// The header gets the mandatory volume column and every row an empty cell for it, unless the header names it already
function tableOf(header: FileCell[], ...rows: FileCell[][]): FileCell[][] {
  if (header.some(h => typeof h === 'string' && h.trim().toLowerCase() === VOLUME.toLowerCase())) {
    return [header, ...rows]
  }
  return [[...header, VOLUME], ...rows.map(row => [...row, ''])]
}

function parseOf(header: FileCell[], ...rows: FileCell[][]) {
  return parseProductTable(tableOf(header, ...rows), [...SITES])
}

function onlyRow(header: FileCell[], ...cells: FileCell[]): ParsedRow {
  const parsed = parseOf(header, cells)
  expect(parsed.fileErrors).toEqual([])
  expect(parsed.rows).toHaveLength(1)
  return parsed.rows[0]!
}

function planOf(catalog: ImportCatalog, header: FileCell[], ...rows: FileCell[][]) {
  return planImport(parseOf(header, ...rows), catalog)
}

const long = (n: number) => 'a'.repeat(n)

// IM-1

test.each([
  { name: 'trimmed sku', value: '  IM1  ', problem: null },
  { name: 'blank sku', value: '   ', problem: 'empty' },
  { name: '32 characters', value: 'A'.repeat(32), problem: null },
  { name: '33 characters', value: 'A'.repeat(33), problem: 'too_long' },
  { name: '32 characters and a trailing space', value: `${'A'.repeat(32)} `, problem: null },
  { name: 'a space inside', value: 'IM 1', problem: 'has_space' },
  { name: 'a no-break space inside', value: 'IM 1', problem: 'has_space' },
  { name: 'too long wins over a space inside', value: `A b${'A'.repeat(40)}`, problem: 'too_long' },
])('IM-1 sku $name is $problem', ({ value, problem }) => {
  expect(cardFieldProblem('sku', value)).toBe(problem)
})

// IM-2

test.each([
  { field: 'title', value: long(200), problem: null },
  { field: 'title', value: long(201), problem: 'too_long' },
  { field: 'title', value: ` ${long(200)} `, problem: null },
  { field: 'brand', value: long(100), problem: null },
  { field: 'brand', value: long(101), problem: 'too_long' },
  { field: 'group', value: long(60), problem: null },
  { field: 'group', value: long(61), problem: 'too_long' },
  { field: 'title', value: '', problem: 'empty' },
  { field: 'brand', value: ' ', problem: 'empty' },
  { field: 'group', value: '', problem: 'empty' },
] as const)('IM-2 $field of $value.length characters is $problem', ({ field, value, problem }) => {
  expect(cardFieldProblem(field, value)).toBe(problem)
})

// IM-3

test.each([
  { value: 0, problem: null },
  { value: -5, problem: null },
  { value: 1000000, problem: null },
  { value: 1000001, problem: 'out_of_range' },
  { value: -1000001, problem: 'out_of_range' },
  { value: 166.5, problem: 'not_whole' },
  { value: 1000000.5, problem: 'not_whole' },
])('IM-3 price $value is $problem', ({ value, problem }) => {
  expect(cardFieldProblem('price', value)).toBe(problem)
})

// IM-36

const COMMON_HEADER = ['Артикул', 'Название', 'Раздел', 'Бренд', 'Группы аромата', 'Описание', 'Топ', VOLUME]

function siteHeader(slug: string) {
  return [`${slug}: цена`]
}

test('IM-36 the header without sites is the eight common columns', () => {
  expect(fileHeader([])).toEqual(COMMON_HEADER)
})

test('IM-36 the site columns follow the order of the given sites, one price column per site', () => {
  expect(fileHeader(['s-two', 's-one'])).toEqual([...COMMON_HEADER, ...siteHeader('s-two'), ...siteHeader('s-one')])
})

// IM-5

test('IM-5 the common cells of a product are typed values in the order of the header', () => {
  expect(exportCells(im1(), ['s-one', 's-two']).slice(0, 8)).toEqual([
    'IM1',
    'Парфуми №1',
    'sec-a',
    'Chanel',
    'g-one; g-two',
    '<p>A</p>',
    'нет',
    null,
  ])
})

test('IM-5 a sku with a leading zero stays a string, the description keeps its label, the volume comes from the sku', () => {
  expect(exportCells(p0210(), ['s-one', 's-two']).slice(0, 8)).toEqual([
    '0210',
    'Парфуми 5 мл',
    'sec-b',
    'Lanvin',
    null,
    'Масла - {масла}%<br />',
    'да',
    5,
  ])
})

test('IM-5 a sku without a leading zero is a string and gives the volume 100', () => {
  const cells = exportCells({ ...im1(), sku: '210' }, ['s-one'])

  expect(cells[0]).toBe('210')
  expect(cells[7]).toBe(100)
})

test('IM-5 a description is exported as stored, without cleaning or line break changes', () => {
  const raw = '<p>A</p><script>x</script>\r\n<p>B</p>'

  expect(exportCells({ ...im1(), descriptionHtml: raw }, [])[5]).toBe(raw)
})

// IM-37

test('IM-37 each site has its own price in its own cell', () => {
  expect(exportCells(im1(), ['s-one', 's-two']).slice(8)).toEqual([166, 175])
})

test('IM-37 the site cells follow the given sites and not the sites of the product', () => {
  expect(exportCells(p0210(), ['s-two', 's-one']).slice(8)).toEqual([100, 120])
})

test('IM-37 a site with the price 0 gives the number 0, not an empty cell', () => {
  const product = im1()
  Object.assign(product.sites[1]!, { price: 0 })

  expect(exportCells(product, ['s-one', 's-two']).slice(8)).toEqual([166, 0])
})

test('IM-37 the row is eight common cells and one per site', () => {
  expect(exportCells(im1(), ['s-one'])).toHaveLength(9)
})

// IM-7

const BOM = '﻿'

test('IM-7 the csv has a BOM, semicolons, quoted cells with specials and CRLF after every row', () => {
  const text = csvText([
    ['Артикул', 'Название'],
    ['0210', 'a;b'],
    ['IM1', 'say "hi"'],
    ['IM2', 'x\ny'],
  ])

  expect(text).toBe(`${BOM}Артикул;Название\r\n0210;"a;b"\r\nIM1;"say ""hi"""\r\nIM2;"x\ny"\r\n`)
})

test('IM-7 a number is written in digits and null is an empty cell', () => {
  expect(csvText([['s-one: цена'], [166], [null]])).toBe(`${BOM}s-one: цена\r\n166\r\n\r\n`)
})

test('IM-7 a cell with a carriage return is quoted', () => {
  expect(csvText([['a\rb', 'c']])).toBe(`${BOM}"a\rb";c\r\n`)
})

// IM-8

test('IM-8 a text cell that starts with a formula sign gets an apostrophe in front', () => {
  expect(csvText([['=1+1', '+x', '-x', '@x']])).toBe(`${BOM}'=1+1;'+x;'-x;'@x\r\n`)
})

test('IM-8 a negative number is left alone and the same text as a string gets the apostrophe', () => {
  expect(csvText([[-5, '-5']])).toBe(`${BOM}-5;'-5\r\n`)
})

test('IM-8 parseCsv takes the apostrophe off only in front of the four signs', () => {
  const text = "Артикул;b;c;d;e\n'=1+1;'-x;'@x;'abc;x'=1"

  expect(parseCsv(text)[1]).toEqual(['=1+1', '-x', '@x', "'abc", "x'=1"])
})

test('IM-8 parseCsv takes the apostrophe off in front of a plus', () => {
  expect(parseCsv("Артикул;b\nIM1;'+x")[1]).toEqual(['IM1', '+x'])
})

// IM-9

test.each([
  {
    name: 'a BOM is removed',
    text: `${BOM}Артикул;Бренд\r\nIM1;Lanvin\r\n`,
    table: [
      ['Артикул', 'Бренд'],
      ['IM1', 'Lanvin'],
    ],
  },
  {
    name: 'a comma separated file is read',
    text: 'Артикул,Бренд\nIM1,Lanvin',
    table: [
      ['Артикул', 'Бренд'],
      ['IM1', 'Lanvin'],
    ],
  },
  {
    name: 'a tab separated file is read',
    text: 'Артикул\tБренд\nIM1\tLanvin',
    table: [
      ['Артикул', 'Бренд'],
      ['IM1', 'Lanvin'],
    ],
  },
  {
    name: 'the key column is found after trimming and ignoring the case',
    text: ' артикул ,Бренд\nIM1,Lanvin',
    table: [
      [' артикул ', 'Бренд'],
      ['IM1', 'Lanvin'],
    ],
  },
  {
    name: 'a semicolon inside quotes does not make the header semicolon separated',
    text: 'Артикул,Название\nIM1,"a;b"',
    table: [
      ['Артикул', 'Название'],
      ['IM1', 'a;b'],
    ],
  },
  {
    name: 'a line break inside quotes stays in the cell and the last record is not empty',
    text: 'Артикул;Название\r\nIM1;"x\r\ny"\r\nIM2;z\r\n',
    table: [
      ['Артикул', 'Название'],
      ['IM1', 'x\r\ny'],
      ['IM2', 'z'],
    ],
  },
  {
    name: 'an empty cell is an empty string',
    text: 'Артикул;Бренд\r\nIM1;\r\n',
    table: [
      ['Артикул', 'Бренд'],
      ['IM1', ''],
    ],
  },
  {
    name: 'without the key column in the first record the semicolon is used',
    text: 'Бренд;Название\r\n1;2',
    table: [
      ['Бренд', 'Название'],
      ['1', '2'],
    ],
  },
  {
    name: 'doubled quotes are one quote',
    text: 'Артикул;Название\nIM1;"say ""hi"""',
    table: [
      ['Артикул', 'Название'],
      ['IM1', 'say "hi"'],
    ],
  },
])('IM-9 $name', ({ text, table }) => {
  expect(parseCsv(text)).toEqual(table)
})

// IM-10

test('IM-10 an unknown header is unknown_column and no rows are read', () => {
  const parsed = parseOf(['Артикул', 'Цина'], ['IM1', '170'])

  expect(parsed.fileErrors).toEqual([{ code: 'unknown_column', column: 'Цина' }])
  expect(parsed.rows).toEqual([])
})

test('IM-10 missing_column goes before unknown_column', () => {
  const parsed = parseProductTable(
    [
      ['Цина', 'Артикул'],
      ['x', 'IM1'],
    ],
    [...SITES]
  )

  expect(parsed.fileErrors).toEqual([
    { code: 'missing_column', column: VOLUME },
    { code: 'unknown_column', column: 'Цина' },
  ])
})

test('IM-10 a header without the sku and the volume names both, the sku first', () => {
  const parsed = parseProductTable([['Название'], ['x']], [...SITES])

  expect(parsed.fileErrors).toEqual([
    { code: 'missing_column', column: 'Артикул' },
    { code: 'missing_column', column: VOLUME },
  ])
  expect(parsed.rows).toEqual([])
})

test('IM-10 an empty table lacks both mandatory columns', () => {
  const parsed = parseProductTable([], [...SITES])

  expect(parsed.fileErrors).toEqual([
    { code: 'missing_column', column: 'Артикул' },
    { code: 'missing_column', column: VOLUME },
  ])
  expect(parsed.rows).toEqual([])
})

test('IM-10 a file without the volume column is missing_column and no rows are read', () => {
  const parsed = parseProductTable(
    [
      ['Артикул', 'Название'],
      ['IM1', 'Парфуми №1'],
    ],
    [...SITES]
  )

  expect(parsed.fileErrors).toEqual([{ code: 'missing_column', column: VOLUME }])
  expect(parsed.rows).toEqual([])
})

test('IM-10 the site slug comes from the given sites and not from the spelling of the header', () => {
  const row = onlyRow(['S-ONE: Цена', 'Артикул', VOLUME], '170', 'IM1', '')

  expect(row.sku).toBe('IM1')
  expect(row.sites['s-one']!.price).toBe(170)
  expect(Object.keys(row.sites)).toEqual(['s-one'])
})

test.each([
  { name: 'any order of the columns', header: ['Название', 'Артикул', VOLUME], cells: ['Парфуми №1', 'IM1', ''] },
  {
    name: 'the case of the headers ignored',
    header: ['артикул', 'НАЗВАНИЕ', 'объём, мл'],
    cells: ['IM1', 'Парфуми №1', ''],
  },
  {
    name: 'no-break spaces around the headers trimmed',
    header: [' Артикул ', ' Название ', VOLUME],
    cells: ['IM1', 'Парфуми №1', ''],
  },
])('IM-10 $name', ({ header, cells }) => {
  const row = onlyRow(header, ...cells)

  expect(row.sku).toBe('IM1')
  expect(row.common.title).toBe('Парфуми №1')
})

test('IM-10 the same header twice with another case and spaces is duplicate_column with the second spelling', () => {
  const parsed = parseOf(['Артикул', 'Название', ' название '], ['IM1', 'a', 'b'])

  expect(parsed.fileErrors).toEqual([{ code: 'duplicate_column', column: 'название' }])
  expect(parsed.rows).toEqual([])
})

test('IM-10 a site column of a site that is not passed is unknown_column', () => {
  const parsed = parseProductTable(tableOf(['Артикул', 's-two: цена'], ['IM1', '170']), ['s-one'])

  expect(parsed.fileErrors).toEqual([{ code: 'unknown_column', column: 's-two: цена' }])
  expect(parsed.rows).toEqual([])
})

test('IM-10 the common price columns removed on 02.10 are unknown_column even with data rows', () => {
  const parsed = parseProductTable(
    [
      ['Артикул', VOLUME, 'Цена', 'Старая цена'],
      ['IM1', '', '170', '190'],
    ],
    [...SITES]
  )

  expect(parsed.fileErrors).toEqual([
    { code: 'unknown_column', column: 'Цена' },
    { code: 'unknown_column', column: 'Старая цена' },
  ])
  expect(parsed.rows).toEqual([])
})

test('IM-10 the site columns removed on 02.10 are unknown_column in the order of the file', () => {
  const parsed = parseProductTable(
    [
      ['Артикул', VOLUME, 's-one: на сайте', 's-one: описание', 's-one: старая цена', 's-one: топ'],
      ['IM1', '', 'x', 'x', 'x', 'x'],
    ],
    [...SITES]
  )

  expect(parsed.fileErrors).toEqual([
    { code: 'unknown_column', column: 's-one: на сайте' },
    { code: 'unknown_column', column: 's-one: описание' },
    { code: 'unknown_column', column: 's-one: старая цена' },
    { code: 'unknown_column', column: 's-one: топ' },
  ])
  expect(parsed.rows).toEqual([])
})

test('IM-10 the shown column removed on 08.10 is unknown_column and no row is read', () => {
  const parsed = parseProductTable(
    [
      ['Артикул', VOLUME, 's-one: показан', 's-one: цена'],
      ['IM1', '', 'да', '170'],
    ],
    [...SITES]
  )

  expect(parsed.fileErrors).toEqual([{ code: 'unknown_column', column: 's-one: показан' }])
  expect(parsed.rows).toEqual([])
})

test('IM-10 an empty header with empty cells below is ignored', () => {
  const parsed = parseOf(['Артикул', ''], ['IM1', ''])

  expect(parsed.fileErrors).toEqual([])
  expect(parsed.rows).toHaveLength(1)
})

test('IM-10 an empty header with a value below is unknown_column with an empty name', () => {
  const parsed = parseOf(['Артикул', ''], ['IM1', 'x'])

  expect(parsed.fileErrors).toEqual([{ code: 'unknown_column', column: '' }])
  expect(parsed.rows).toEqual([])
})

test('IM-10 a row longer than the header with a value in the extra cell is unknown_column with an empty name', () => {
  const parsed = parseProductTable(
    [
      ['Артикул', 'Название', VOLUME],
      ['IM1', 'Парфуми №1', '', 'x'],
    ],
    [...SITES]
  )

  expect(parsed.fileErrors).toEqual([{ code: 'unknown_column', column: '' }])
  expect(parsed.rows).toEqual([])
})

test('IM-10 a row longer than the header with an empty extra cell is read', () => {
  const parsed = parseProductTable(
    [
      ['Артикул', 'Название', VOLUME],
      ['IM1', 'Парфуми №1', '', ''],
    ],
    [...SITES]
  )

  expect(parsed.fileErrors).toEqual([])
  expect(parsed.rows[0]!.sku).toBe('IM1')
})

// IM-11

test('IM-11 blank rows keep their numbers, are marked blank and give no errors', () => {
  const parsed = parseOf(['Артикул', 's-one: цена'], ['IM1', '170'], ['', ''], [null, '  '], ['IM2', '180'])

  expect(parsed.rows.map(r => r.row)).toEqual([2, 3, 4, 5])
  expect(parsed.rows.map(r => r.blank)).toEqual([false, true, true, false])
  expect(parsed.rows.map(r => r.errors)).toEqual([[], [], [], []])
})

// IM-12

test('IM-12 spaces around a title are removed', () => {
  expect(onlyRow(['Артикул', 'Название'], 'IM1', ' Парфуми №1 ').common.title).toBe('Парфуми №1')
})

test('IM-12 a number in a text column becomes the string of its digits', () => {
  expect(onlyRow(['Артикул', 'Название'], 'IM1', 5).common.title).toBe('5')
})

test('IM-12 a boolean in a text column is invalid_text on that cell', () => {
  const row = onlyRow(['Артикул', 'Название'], 'IM1', true)

  expect(row.errors).toEqual([expect.objectContaining({ row: 2, column: 'Название', code: 'invalid_text' })])
})

test('IM-12 a title of 200 characters is read', () => {
  const row = onlyRow(['Артикул', 'Название'], 'IM1', long(200))

  expect(row.errors).toEqual([])
  expect(row.common.title).toBe(long(200))
})

test('IM-12 a title of 201 characters is too_long on that cell', () => {
  const row = onlyRow(['Артикул', 'Название'], 'IM1', long(201))

  expect(row.errors).toEqual([expect.objectContaining({ column: 'Название', code: 'too_long' })])
})

test.each([
  { name: 'a CRLF', cell: '<p>A</p>\r\n<p>B</p>', value: '<p>A</p>\n<p>B</p>' },
  { name: 'a lone CR', cell: 'a\rb', value: 'a\nb' },
])('IM-12 $name in a description becomes a line feed', ({ cell, value }) => {
  expect(onlyRow(['Артикул', 'Описание'], 'IM1', cell).common.descriptionHtml).toBe(value)
})

test('IM-12 a CRLF in a title becomes a line feed', () => {
  expect(onlyRow(['Артикул', 'Название'], 'IM1', 'a\r\nb').common.title).toBe('a\nb')
})

test('IM-12 a description keeps the spaces and the line feed around it', () => {
  expect(onlyRow(['Артикул', 'Описание'], 'IM1', '  <p>A</p>\n').common.descriptionHtml).toBe('  <p>A</p>\n')
})

test('IM-12 spaces around a brand and a section are removed', () => {
  const row = onlyRow(['Артикул', 'Бренд', 'Раздел'], 'IM1', 'Chanel ', ' sec-a')

  expect(row.common.brand).toBe('Chanel')
  expect(row.common.section).toBe('sec-a')
})

// IM-13

test('IM-13 a numeric sku is the only error of the row and the sku is empty', () => {
  const row = onlyRow(['Артикул', 's-one: цена'], 210, 'abc')

  expect(row.sku).toBe('')
  expect(row.errors).toEqual([expect.objectContaining({ row: 2, column: 'Артикул', code: 'sku_not_text' })])
})

test('IM-13 a boolean sku is sku_not_text', () => {
  const row = onlyRow(['Артикул'], true)

  expect(row.errors).toEqual([expect.objectContaining({ column: 'Артикул', code: 'sku_not_text' })])
})

test('IM-13 a sku that is a string of digits is read as it is', () => {
  const row = onlyRow(['Артикул'], '210')

  expect(row.sku).toBe('210')
  expect(row.errors).toEqual([])
})

test('IM-13 spaces around a sku are removed', () => {
  const row = onlyRow(['Артикул'], ' IM1 ')

  expect(row.sku).toBe('IM1')
  expect(row.errors).toEqual([])
})

test('IM-13 a space inside a sku is has_space', () => {
  expect(onlyRow(['Артикул'], 'IM 1').errors).toEqual([
    expect.objectContaining({ column: 'Артикул', code: 'has_space' }),
  ])
})

test('IM-13 an empty sku in a row with another value is empty and not required', () => {
  expect(onlyRow(['Артикул', 's-one: цена'], '', '170').errors).toEqual([
    expect.objectContaining({ column: 'Артикул', code: 'empty' }),
  ])
})

test('IM-13 a sku longer than 32 characters is too_long', () => {
  expect(onlyRow(['Артикул'], 'A'.repeat(33)).errors).toEqual([
    expect.objectContaining({ column: 'Артикул', code: 'too_long' }),
  ])
})

// IM-14

test('IM-14 a repeated sku is duplicate_sku on both rows with the other row number', () => {
  const parsed = parseOf(['Артикул'], ['IM1'], ['IM2'], ['IM1'])

  expect(parsed.rows[0]!.errors).toEqual([expect.objectContaining({ row: 2, code: 'duplicate_sku', detail: '4' })])
  expect(parsed.rows[1]!.errors).toEqual([])
  expect(parsed.rows[2]!.errors).toEqual([expect.objectContaining({ row: 4, code: 'duplicate_sku', detail: '2' })])
})

test('IM-14 three rows with the same sku each list the other two row numbers', () => {
  const parsed = parseOf(['Артикул'], ['IM1'], ['IM1'], ['IM1'])

  expect(parsed.rows.map(r => r.errors.map(e => [e.code, e.detail]))).toEqual([
    [['duplicate_sku', '3, 4']],
    [['duplicate_sku', '2, 4']],
    [['duplicate_sku', '2, 3']],
  ])
})

test('IM-14 skus that differ in the case are not duplicates', () => {
  const parsed = parseOf(['Артикул'], ['IM1'], ['im1'])

  expect(parsed.rows.map(r => r.errors)).toEqual([[], []])
})

test('IM-14 skus that differ in the spaces around are duplicates', () => {
  const parsed = parseOf(['Артикул'], ['IM1'], [' IM1 '])

  expect(parsed.rows.map(r => r.errors.map(e => e.code))).toEqual([['duplicate_sku'], ['duplicate_sku']])
})

test('IM-14 two numeric skus are sku_not_text only and not duplicates', () => {
  const parsed = parseOf(['Артикул'], [210], [210])

  expect(parsed.rows.map(r => r.errors.map(e => e.code))).toEqual([['sku_not_text'], ['sku_not_text']])
})

// IM-15

test.each([
  { name: 'a string', volume: '5' },
  { name: 'a number', volume: 5 },
])('IM-15 a sku 0210 with the volume 5 as $name has no error', ({ volume }) => {
  const row = onlyRow(['Артикул', VOLUME], '0210', volume)

  expect(row.errors).toEqual([])
})

test.each([
  { name: 'a number sku with a lost zero', sku: '210' },
  { name: 'a sku without a volume', sku: 'ABC' },
])('IM-15 $name and the volume 5 is volume_mismatch on the volume cell', ({ sku }) => {
  expect(onlyRow(['Артикул', VOLUME], sku, 5).errors).toEqual([
    expect.objectContaining({ column: VOLUME, code: 'volume_mismatch' }),
  ])
})

test('IM-15 an empty volume cell is not checked', () => {
  expect(onlyRow(['Артикул', VOLUME], '0210', '').errors).toEqual([])
})

test('IM-15 a row with a sku error is not checked for the volume', () => {
  expect(onlyRow(['Артикул', VOLUME], 'IM 1', 7).errors).toEqual([
    expect.objectContaining({ column: 'Артикул', code: 'has_space' }),
  ])
})

// IM-16

test.each([
  { cell: '1 200', price: 1200 },
  { cell: '1 200', price: 1200 },
  { cell: '1 200', price: 1200 },
  { cell: '166,00', price: 166 },
  { cell: '166.0', price: 166 },
  { cell: '0166', price: 166 },
  { cell: 166, price: 166 },
  { cell: '-5', price: -5 },
  { cell: '0', price: 0 },
  { cell: 1000000, price: 1000000 },
])('IM-16 the price cell $cell is $price', ({ cell, price }) => {
  const row = onlyRow(['Артикул', 's-one: цена'], 'IM1', cell)

  expect(row.errors).toEqual([])
  expect(row.sites['s-one']!.price).toBe(price)
})

test.each([{ cell: '166,5' }, { cell: '1,200' }, { cell: '1.000' }, { cell: '166.000' }, { cell: 166.5 }])(
  'IM-16 the price cell $cell is not_whole',
  ({ cell }) => {
    expect(onlyRow(['Артикул', 's-one: цена'], 'IM1', cell).errors).toEqual([
      expect.objectContaining({ column: 's-one: цена', code: 'not_whole' }),
    ])
  }
)

test.each([{ cell: '166 грн' }, { cell: '+166' }, { cell: '1.200,50' }, { cell: 'abc' }, { cell: true }])(
  'IM-16 the price cell $cell is invalid_number',
  ({ cell }) => {
    expect(onlyRow(['Артикул', 's-one: цена'], 'IM1', cell).errors).toEqual([
      expect.objectContaining({ column: 's-one: цена', code: 'invalid_number' }),
    ])
  }
)

test('IM-16 a price over a million is out_of_range', () => {
  expect(onlyRow(['Артикул', 's-one: цена'], 'IM1', 1000001).errors).toEqual([
    expect.objectContaining({ column: 's-one: цена', code: 'out_of_range' }),
  ])
})

test('IM-16 the prices of two sites are read each into its own site', () => {
  const row = onlyRow(['Артикул', 's-two: цена', 's-one: цена'], 'IM1', '1 000', '170,00')

  expect(row.errors).toEqual([])
  expect(row.sites['s-one']!.price).toBe(170)
  expect(row.sites['s-two']!.price).toBe(1000)
})

// IM-17

test.each([
  { cell: ' да ', flag: true },
  { cell: 'Нет', flag: false },
  { cell: true, flag: true },
  { cell: false, flag: false },
])('IM-17 the flag cell $cell is $flag', ({ cell, flag }) => {
  const row = onlyRow(['Артикул', 'Топ'], 'IM1', cell)

  expect(row.errors).toEqual([])
  expect(row.common.isTop).toBe(flag)
})

test.each([{ cell: '1' }, { cell: 'yes' }, { cell: '+' }, { cell: 'так' }, { cell: 'true' }, { cell: 'false' }])(
  'IM-17 the flag cell $cell is invalid_flag',
  ({ cell }) => {
    expect(onlyRow(['Артикул', 'Топ'], 'IM1', cell).errors).toEqual([
      expect.objectContaining({ column: 'Топ', code: 'invalid_flag' }),
    ])
  }
)

// IM-18

test('IM-18 empty mandatory common cells are required and set nothing in common', () => {
  const row = onlyRow(['Артикул', 'Название', 'Раздел', 'Бренд', 'Топ'], 'IM1', '', '', '', '')

  expect(row.errors).toHaveLength(4)
  expect(row.errors).toEqual(
    expect.arrayContaining(
      ['Название', 'Раздел', 'Бренд', 'Топ'].map(column => expect.objectContaining({ column, code: 'required' }))
    )
  )
  expect(row.common).toEqual({})
})

test('IM-18 an empty description is an empty string and empty groups are an empty list', () => {
  const row = onlyRow(['Артикул', 'Описание', 'Группы аромата'], 'IM1', '', '')

  expect(row.common).toEqual({ descriptionHtml: '', aromaGroups: [] })
})

test('IM-18 an empty price of a site is required and the price key stays unset while another site keeps its price', () => {
  const row = onlyRow(['Артикул', 's-one: цена', 's-two: цена'], 'IM1', '', '190')

  expect(row.errors).toEqual([expect.objectContaining({ column: 's-one: цена', code: 'required' })])
  expect(row.sites['s-one'] ?? {}).not.toHaveProperty('price')
  expect(row.sites['s-two']!.price).toBe(190)
})

// IM-19

test('IM-19 groups are trimmed, empty pieces and repeats in another case dropped, first appearance order', () => {
  expect(onlyRow(['Артикул', 'Группы аромата'], 'IM1', ' g-one ;; G-ONE ;g-two ;').common.aromaGroups).toEqual([
    'g-one',
    'g-two',
  ])
})

test('IM-19 a slash is not a separator', () => {
  expect(onlyRow(['Артикул', 'Группы аромата'], 'IM1', 'Квіткові / Східні').common.aromaGroups).toEqual([
    'Квіткові / Східні',
  ])
})

test('IM-19 a group over 60 characters is too_long and the cell is not in common', () => {
  const row = onlyRow(['Артикул', 'Группы аромата'], 'IM1', `g-one; ${long(61)}`)

  expect(row.errors).toEqual([expect.objectContaining({ column: 'Группы аромата', code: 'too_long' })])
  expect(row.common).not.toHaveProperty('aromaGroups')
})

// IM-21

test('IM-21 a table with a file error gives an empty plan', () => {
  const plan = planOf(catalogOf([im1(), p0210()]), ['Артикул', 'Цина'], ['IM1', '170'])

  expect(plan).toEqual({
    errors: [],
    updates: [],
    creates: [],
    unchanged: 0,
    blank: 0,
    absentFromFile: 0,
    newBrands: [],
    newGroups: [],
  })
})

// IM-22

test('IM-22 the price of one site is one change and the price of the other site is not touched', () => {
  const plan = planOf(catalogOf([im1()]), ['Артикул', 's-one: цена'], ['IM1', '170'])

  expect(plan.errors).toEqual([])
  expect(plan.updates).toHaveLength(1)
  const update = plan.updates[0]!
  expect(update).toMatchObject({ row: 2, sku: 'IM1', title: 'Парфуми №1' })
  expect(update.changes).toEqual([{ scope: 's-one', field: 'цена', before: '166', after: '170' }])
  expect(update.after.sites).toEqual([
    { site: 's-one', price: 170 },
    { site: 's-two', price: 175 },
  ])
})

test('IM-22 the changes of the sites follow the order of the catalog sites and not of the file columns', () => {
  const plan = planOf(catalogOf([im1()]), ['Артикул', 's-two: цена', 's-one: цена'], ['IM1', '190', '170'])

  expect(plan.updates).toHaveLength(1)
  expect(plan.updates[0]!.changes).toEqual([
    { scope: 's-one', field: 'цена', before: '166', after: '170' },
    { scope: 's-two', field: 'цена', before: '175', after: '190' },
  ])
})

test('IM-22 the sites of the result follow the catalog sites and not the sites of the product', () => {
  const product = p0210()
  product.sites.reverse()

  const plan = planOf(catalogOf([product]), ['Артикул', 's-one: цена', 's-two: цена'], ['0210', '130', '110'])

  expect(plan.updates[0]!.changes).toEqual([
    { scope: 's-one', field: 'цена', before: '120', after: '130' },
    { scope: 's-two', field: 'цена', before: '100', after: '110' },
  ])
  expect(plan.updates[0]!.after.sites.map(s => s.site)).toEqual(['s-one', 's-two'])
})

test('IM-22 the price of the second site alone is one change of that site', () => {
  const plan = planOf(catalogOf([p0210()]), ['Артикул', 's-two: цена'], ['0210', '110'])

  expect(plan.updates[0]!.changes).toEqual([{ scope: 's-two', field: 'цена', before: '100', after: '110' }])
  expect(plan.updates[0]!.after.sites.find(s => s.site === 's-two')).toMatchObject({ price: 110 })
})

test('IM-22 a description that cleaning brings to the stored text is not a change', () => {
  const plan = planOf(catalogOf([im1()]), ['Артикул', 'Описание'], ['IM1', '<p>A</p><script>x</script>'])

  expect(plan.updates).toEqual([])
  expect(plan.unchanged).toBe(1)
})

test('IM-22 a stored CRLF description against the same text with a line feed is not a change', () => {
  const product = im1()
  product.descriptionHtml = '<p>A</p>\r\n<p>B</p>'

  const plan = planOf(catalogOf([product]), ['Артикул', 'Описание'], ['IM1', '<p>A</p>\n<p>B</p>'])

  expect(plan.updates).toEqual([])
  expect(plan.unchanged).toBe(1)
})

test('IM-22 a stored CRLF description does not show up as a change next to a changed price', () => {
  const product = im1()
  product.descriptionHtml = '<p>A</p>\r\n<p>B</p>'

  const plan = planOf(catalogOf([product]), ['Артикул', 's-one: цена'], ['IM1', '170'])

  expect(plan.updates[0]!.changes.map(c => c.field)).toEqual(['цена'])
})

test('IM-22 a stored CRLF description with the unchanged price is unchanged', () => {
  const product = im1()
  product.descriptionHtml = '<p>A</p>\r\n<p>B</p>'

  const plan = planOf(catalogOf([product]), ['Артикул', 's-one: цена'], ['IM1', '166'])

  expect(plan.updates).toEqual([])
  expect(plan.unchanged).toBe(1)
})

test('IM-22 the common top flag is one common change without site rows', () => {
  const plan = planOf(catalogOf([im1()]), ['Артикул', 'Топ'], ['IM1', 'да'])

  expect(plan.updates[0]!.changes).toEqual([{ scope: 'common', field: 'топ', before: 'нет', after: 'да' }])
})

test('IM-22 the same groups in another order are not a change', () => {
  const plan = planOf(catalogOf([im1()]), ['Артикул', 'Группы аромата'], ['IM1', 'g-two; g-one'])

  expect(plan.updates).toEqual([])
  expect(plan.unchanged).toBe(1)
})

test('IM-22 empty groups remove the groups', () => {
  const plan = planOf(catalogOf([im1()]), ['Артикул', 'Группы аромата'], ['IM1', ''])

  expect(plan.updates[0]!.changes).toEqual([{ field: 'группы', before: 'g-one, g-two', after: '-' }])
  expect(plan.updates[0]!.after.aromaGroups).toEqual([])
})

test('IM-22 a file with the sku only changes nothing and keeps groups and prices', () => {
  const plan = planOf(catalogOf([im1()]), ['Артикул'], ['IM1'])

  expect(plan.updates).toEqual([])
  expect(plan.unchanged).toBe(1)
})

test('IM-22 the changes follow the order of the card and not the order of the file columns', () => {
  const plan = planOf(catalogOf([im1()]), ['Артикул', 's-one: цена', 'Название'], ['IM1', '170', 'Парфуми №2'])

  expect(plan.updates).toHaveLength(1)
  expect(plan.updates[0]!.title).toBe('Парфуми №2')
  expect(plan.updates[0]!.changes).toEqual([
    { scope: 'common', field: 'название', before: 'Парфуми №1', after: 'Парфуми №2' },
    { scope: 's-one', field: 'цена', before: '166', after: '170' },
  ])
})

// IM-23

test('IM-23 a section slug of another section is a change by the titles', () => {
  const plan = planOf(catalogOf([im1()]), ['Артикул', 'Раздел'], ['IM1', 'sec-b'])

  expect(plan.updates[0]!.changes).toEqual([{ field: 'раздел', before: 'Розділ А', after: 'Розділ Б' }])
  expect(plan.updates[0]!.after.section).toBe('sec-b')
})

test('IM-23 a section by its title or in another case is unknown_section', () => {
  const plan = planOf(catalogOf([im1(), p0210()]), ['Артикул', 'Раздел'], ['IM1', 'Розділ Б'], ['0210', 'SEC-A'])

  expect(plan.updates).toEqual([])
  expect(plan.errors).toEqual([
    expect.objectContaining({ row: 2, column: 'Раздел', code: 'unknown_section' }),
    expect.objectContaining({ row: 3, column: 'Раздел', code: 'unknown_section' }),
  ])
})

test('IM-23 a brand in another case is the stored brand and not a change', () => {
  const plan = planOf(catalogOf([im1()]), ['Артикул', 'Бренд'], ['IM1', 'chanel'])

  expect(plan.updates).toEqual([])
  expect(plan.unchanged).toBe(1)
  expect(plan.newBrands).toEqual([])
})

test.each([{ isOwner: true }, { isOwner: false }])(
  'IM-23 a new brand in two cases is listed once in the first spelling (owner $isOwner)',
  ({ isOwner }) => {
    const plan = planOf(
      catalogOf([im1(), p0210()], { isOwner }),
      ['Артикул', 'Бренд'],
      ['IM1', 'Dior'],
      ['0210', 'dior']
    )

    expect(plan.errors).toEqual([])
    expect(plan.updates).toHaveLength(2)
    expect(plan.newBrands).toEqual(['Dior'])
    expect(plan.updates.map(u => u.after.brand)).toEqual(['Dior', 'Dior'])
  }
)

test('IM-23 a brand over 100 characters is too_long', () => {
  const plan = planOf(catalogOf([im1()]), ['Артикул', 'Бренд'], ['IM1', long(101)])

  expect(plan.errors).toEqual([expect.objectContaining({ column: 'Бренд', code: 'too_long' })])
})

test('IM-23 a known group in another case is the stored group', () => {
  const plan = planOf(catalogOf([im1()]), ['Артикул', 'Группы аромата'], ['IM1', 'G-ONE; g-three'])

  expect(plan.errors).toEqual([])
  expect(plan.newGroups).toEqual([])
  expect(plan.updates[0]!.after.aromaGroups).toEqual(['g-one', 'g-three'])
})

test('IM-23 a new group is created by an owner and unknown_group for a manager', () => {
  const owner = planOf(catalogOf([im1()]), ['Артикул', 'Группы аромата'], ['IM1', 'g-one; g-new'])
  const manager = planOf(catalogOf([im1()], { isOwner: false }), ['Артикул', 'Группы аромата'], ['IM1', 'g-one; g-new'])

  expect(owner.errors).toEqual([])
  expect(owner.newGroups).toEqual(['g-new'])
  expect(owner.updates).toHaveLength(1)
  expect(manager.updates).toEqual([])
  expect(manager.errors).toEqual([expect.objectContaining({ column: 'Группы аромата', code: 'unknown_group' })])
})

test('IM-23 a new group in two cases is listed once and both products get the first spelling', () => {
  const plan = planOf(catalogOf([im1(), p0210()]), ['Артикул', 'Группы аромата'], ['IM1', 'g-new'], ['0210', 'G-NEW'])

  expect(plan.newGroups).toEqual(['g-new'])
  expect(plan.updates.map(u => u.after.aromaGroups)).toEqual([['g-new'], ['g-new']])
})

// IM-25

test('IM-25 a zero price of one site is price_problem without a column and no update', () => {
  const plan = planOf(catalogOf([im1()]), ['Артикул', 's-one: цена', 's-two: цена'], ['IM1', '170', '0'])

  expect(plan.updates).toEqual([])
  expect(plan.errors).toEqual([
    {
      row: 2,
      column: null,
      code: 'price_problem',
      detail: { site: 's-two', problem: 'nonPositive', price: 0 },
    },
  ])
})

test('IM-25 bad prices of two sites give two errors in the order of the sites', () => {
  const plan = planOf(catalogOf([im1()]), ['Артикул', 's-one: цена', 's-two: цена'], ['IM1', '0', '-5'])

  expect(plan.errors.map(e => [e.code, e.detail])).toEqual([
    ['price_problem', { site: 's-one', problem: 'nonPositive', price: 0 }],
    ['price_problem', { site: 's-two', problem: 'nonPositive', price: -5 }],
  ])
})

test('IM-25 the errors follow the catalog sites and not the sites of the product', () => {
  const product = p0210()
  product.sites.reverse()

  const plan = planOf(catalogOf([product]), ['Артикул', 's-one: цена', 's-two: цена'], ['0210', '-1', '0'])

  expect(plan.errors.map(e => e.detail)).toEqual([
    { site: 's-one', problem: 'nonPositive', price: -1 },
    { site: 's-two', problem: 'nonPositive', price: 0 },
  ])
})

test('IM-25 a zero price of the second site alone is price_problem', () => {
  const plan = planOf(catalogOf([p0210()]), ['Артикул', 's-two: цена'], ['0210', '0'])

  expect(plan.errors).toEqual([
    {
      row: 2,
      column: null,
      code: 'price_problem',
      detail: { site: 's-two', problem: 'nonPositive', price: 0 },
    },
  ])
})

test('IM-25 a stored bad price blocks a row that the file changes in another field', () => {
  const product = im1()
  product.sites[0]!.price = 0

  const plan = planOf(catalogOf([product]), ['Артикул', 'Описание'], ['IM1', '<p>B</p>'])

  expect(plan.updates).toEqual([])
  expect(plan.errors).toEqual([
    { row: 2, column: null, code: 'price_problem', detail: { site: 's-one', problem: 'nonPositive', price: 0 } },
  ])
})

test('IM-25 a stored bad price does not block a row without a difference', () => {
  const product = im1()
  product.sites[0]!.price = 0

  const plan = planOf(catalogOf([product]), ['Артикул', 'Описание'], ['IM1', '<p>A</p>'])

  expect(plan.errors).toEqual([])
  expect(plan.unchanged).toBe(1)
})

// IM-35

const NEW_HEADER = ['Артикул', 'Название', 'Раздел', 'Бренд', 'Топ', 's-one: цена', 's-two: цена']
const NEW_ROW = (sku: string) => [sku, 'Парфуми №3', 'sec-a', 'Lanvin', 'нет', '150', '160']

test('IM-35 a full row of a new sku is one create with the defaults', () => {
  const plan = planOf(catalogOf([im1()]), NEW_HEADER, NEW_ROW('N1'))

  expect(plan.errors).toEqual([])
  expect(plan.updates).toEqual([])
  expect(plan.creates).toHaveLength(1)
  const create = plan.creates[0]!
  expect(create).toMatchObject({ row: 2, sku: 'N1', title: 'Парфуми №3', replacesDeleted: false })
  expect(create.after).toEqual({
    sku: 'N1',
    title: 'Парфуми №3',
    section: 'sec-a',
    brand: 'Lanvin',
    aromaGroups: [],
    descriptionHtml: '',
    isTop: false,
    sites: [
      { site: 's-one', price: 150 },
      { site: 's-two', price: 160 },
    ],
  })
})

test('IM-35 the sites of a new product follow the catalog sites and not the file columns', () => {
  const plan = planOf(
    catalogOf([im1()]),
    ['Артикул', 'Название', 'Раздел', 'Бренд', 'Группы аромата', 'Описание', 'Топ', 's-two: цена', 's-one: цена'],
    ['N1', 'Парфуми №3', 'sec-a', 'Lanvin', 'g-one', '<p>x</p>', 'нет', '150', '140']
  )

  expect(plan.errors).toEqual([])
  expect(plan.creates[0]!.after.sites).toEqual([
    { site: 's-one', price: 140 },
    { site: 's-two', price: 150 },
  ])
})

test('IM-35 a missing price column of a site is one required error with its name', () => {
  const plan = planOf(
    catalogOf([im1()]),
    ['Артикул', 'Название', 'Раздел', 'Бренд', 'Топ', 's-one: цена'],
    ['N1', 'Парфуми №3', 'sec-a', 'Lanvin', 'нет', '150']
  )

  expect(plan.creates).toEqual([])
  expect(plan.errors.map(e => [e.row, e.column, e.code])).toEqual([[2, 's-two: цена', 'required']])
})

test('IM-35 an empty price cell of a site is required', () => {
  const plan = planOf(catalogOf([im1()]), NEW_HEADER, ['N1', 'Парфуми №3', 'sec-a', 'Lanvin', 'нет', '150', ''])

  expect(plan.creates).toEqual([])
  expect(plan.errors.map(e => [e.row, e.column, e.code])).toEqual([[2, 's-two: цена', 'required']])
})

test('IM-35 missing required columns of a new product are required errors in the order of the column table', () => {
  const plan = planOf(catalogOf([im1()]), ['Артикул', 's-one: цена', 's-two: цена'], ['N1', '150', '160'])

  expect(plan.creates).toEqual([])
  expect(plan.errors.map(e => [e.row, e.column, e.code])).toEqual([
    [2, 'Название', 'required'],
    [2, 'Раздел', 'required'],
    [2, 'Бренд', 'required'],
    [2, 'Топ', 'required'],
  ])
})

test('IM-35 the sku of a deleted product is a create that replaces it', () => {
  const plan = planOf(catalogOf([im1()]), NEW_HEADER, NEW_ROW('IM9'), NEW_ROW('N1'))

  expect(plan.creates.map(c => [c.sku, c.replacesDeleted])).toEqual([
    ['IM9', true],
    ['N1', false],
  ])
})

test('IM-25 a new product with a zero price of one site is price_problem and no create', () => {
  const plan = planOf(catalogOf([im1()]), NEW_HEADER, ['N1', 'Парфуми №3', 'sec-a', 'Lanvin', 'нет', '150', '0'])

  expect(plan.creates).toEqual([])
  expect(plan.errors).toEqual([
    { row: 2, column: null, code: 'price_problem', detail: { site: 's-two', problem: 'nonPositive', price: 0 } },
  ])
})

// IM-27

test('IM-27 a row with an error is not planned while a clean row is', () => {
  const plan = planOf(catalogOf([im1(), p0210()]), ['Артикул', 's-one: цена'], ['IM1', '170'], ['0210', 'abc'])

  expect(plan.errors).toEqual([expect.objectContaining({ row: 3, column: 's-one: цена', code: 'invalid_number' })])
  expect(plan.updates.map(u => u.sku)).toEqual(['IM1'])
  expect(plan.unchanged).toBe(0)
})

test('IM-27 a row with an error is in no list, not even unchanged, and a clean row without a difference is', () => {
  const plan = planOf(
    catalogOf([im1(), p0210()]),
    ['Артикул', 'Раздел', 's-one: цена'],
    ['IM1', 'нет', '166'],
    ['0210', 'sec-b', '120']
  )

  expect(plan.errors).toEqual([expect.objectContaining({ row: 2, column: 'Раздел', code: 'unknown_section' })])
  expect(plan.updates).toEqual([])
  expect(plan.unchanged).toBe(1)
})

test('IM-27 the errors of a row follow the order of the file columns and not of the column table', () => {
  const plan = planOf(catalogOf([im1()]), ['Артикул', 's-one: цена', 'Раздел'], ['IM1', 'abc', 'нет'])

  expect(plan.errors.map(e => [e.column, e.code])).toEqual([
    ['s-one: цена', 'invalid_number'],
    ['Раздел', 'unknown_section'],
  ])
})

test('IM-27 the errors of columns missing from the file come after the errors of the cells', () => {
  const plan = planOf(
    catalogOf([im1()]),
    ['Артикул', 'Название', 'Раздел', 'Бренд', 's-one: цена', 's-two: цена'],
    ['N1', 'Парфуми №3', 'sec-a', 'Lanvin', 'abc', '160']
  )

  expect(plan.errors.map(e => [e.column, e.code])).toEqual([
    ['s-one: цена', 'invalid_number'],
    ['Топ', 'required'],
  ])
})

test('IM-27 the errors are sorted by the row first', () => {
  const plan = planOf(catalogOf([im1(), p0210()]), ['Артикул', 's-one: цена'], ['IM1', '0'], ['0210', 'abc'])

  expect(plan.errors.map(e => [e.row, e.code])).toEqual([
    [2, 'price_problem'],
    [3, 'invalid_number'],
  ])
})

test('IM-27 a price problem is not counted for a row that has a cell error', () => {
  const plan = planOf(catalogOf([im1()]), ['Артикул', 's-one: цена', 'Топ'], ['IM1', '0', '1'])

  expect(plan.errors).toEqual([expect.objectContaining({ column: 'Топ', code: 'invalid_flag' })])
})

// IM-28

test('IM-28 a description change carries the cleaned texts for the screen and none for the journal', () => {
  const plan = planOf(catalogOf([im1()]), ['Артикул', 'Описание'], ['IM1', '<p>B</p>'])

  const update = plan.updates[0]!
  expect(update.changes).toEqual([
    { scope: 'common', field: 'описание изменено', before: '<p>A</p>', after: '<p>B</p>' },
  ])
  expect(JSON.parse(JSON.stringify(update.journalChanges))).toEqual([{ scope: 'common', field: 'описание изменено' }])
})

test('IM-28 a price change is the same in the changes and in the journal changes', () => {
  const update = planOf(catalogOf([im1()]), ['Артикул', 's-one: цена'], ['IM1', '170']).updates[0]!

  expect(update.journalChanges).toEqual(update.changes)
  expect(update.journalChanges).toHaveLength(1)
})

// IM-29

test('IM-29 unchanged and blank rows are counted and a row with an error is neither', () => {
  const plan = planOf(
    catalogOf([im1(), p0210()]),
    ['Артикул', 's-one: цена'],
    ['IM1', '170'],
    ['0210', '120'],
    ['', ''],
    ['NEW', '150']
  )

  expect(plan.updates).toHaveLength(1)
  expect(plan.unchanged).toBe(1)
  expect(plan.blank).toBe(1)
})

test('IM-29 the products that are not in the file are counted', () => {
  const third = { ...im1(), sku: 'IM2' }

  const plan = planOf(catalogOf([im1(), p0210(), third]), ['Артикул'], ['IM1'])

  expect(plan.absentFromFile).toBe(2)
})

test('IM-29 a product in a row with an error is not absent from the file', () => {
  const third = { ...im1(), sku: 'IM2' }

  const plan = planOf(catalogOf([im1(), p0210(), third]), ['Артикул', 's-one: цена'], ['IM1', '166'], ['IM2', 'abc'])

  expect(plan.absentFromFile).toBe(1)
})

// IM-30

test('IM-30 a label in the file against a label in the base is not a change', () => {
  const plan = planOf(catalogOf([p0210()]), ['Артикул', 'Описание'], ['0210', 'Масла - {масла}%<br />'])

  expect(plan.updates).toEqual([])
  expect(plan.unchanged).toBe(1)
})

test('IM-30 a number in the file against a label in the base is a description change', () => {
  const plan = planOf(catalogOf([p0210()]), ['Артикул', 'Описание'], ['0210', 'Масла - 40%<br />'])

  expect(plan.updates).toHaveLength(1)
  expect(plan.updates[0]!.changes).toEqual([
    {
      scope: 'common',
      field: 'описание изменено',
      before: 'Масла - {масла}%<br />',
      after: 'Масла - 40%<br />',
    },
  ])
  expect(plan.updates[0]!.after.descriptionHtml).toBe('Масла - 40%<br />')
})

// IM-31

function exportTable(products: ExportProduct[]): FileCell[][] {
  return [fileHeader(['s-one', 's-two']), ...products.map(p => exportCells(p, ['s-one', 's-two']))]
}

const roundTrips = [
  { name: 'IM1 with different prices on two sites', make: () => [im1()] },
  { name: '0210 with a label and a leading zero', make: () => [p0210()] },
  {
    name: 'a formula title, a description with specials and a site with the price 0',
    make: () => [trickyProduct()],
  },
]

test.each(roundTrips)('IM-31 the cells of $name give an empty plan', ({ make }) => {
  const products = make()

  const plan = planImport(parseProductTable(exportTable(products), ['s-one', 's-two']), catalogOf(products))

  expect(plan.errors).toEqual([])
  expect(plan.updates).toEqual([])
  expect(plan.creates).toEqual([])
  expect(plan.unchanged).toBe(1)
})

test('IM-31 a csv of three products read back gives an empty plan with all three unchanged', () => {
  const products = [im1(), p0210(), trickyProduct()]

  const text = csvText(exportTable(products))
  const plan = planImport(parseProductTable(parseCsv(text), ['s-one', 's-two']), catalogOf(products))

  expect(plan.errors).toEqual([])
  expect(plan.updates).toEqual([])
  expect(plan.creates).toEqual([])
  expect(plan.unchanged).toBe(3)
})

// IM-32

const N1_ROW = NEW_ROW('N1')
const N2_ROW = NEW_ROW('N2')

function recordingFeed(answers: Record<string, boolean | null>) {
  const asked: string[] = []
  const fn = (sku: string) => {
    asked.push(sku)
    return answers[sku] ?? null
  }
  return { fn, asked }
}

test('IM-32 a new sku the feed does not know is not_in_opencart on the sku cell and is not created', () => {
  const catalog = catalogOf([im1()], { opencartHasSku: () => false })

  const plan = planOf(catalog, NEW_HEADER, N1_ROW)

  expect(plan.errors).toEqual([{ row: 2, column: 'Артикул', code: 'not_in_opencart' }])
  expect(plan.creates).toEqual([])
})

test.each([
  { name: 'true', over: { opencartHasSku: () => true } },
  { name: 'null', over: { opencartHasSku: () => null } },
  { name: 'an absent function', over: {} },
])('IM-32 $name gives no error and the row stays in creates', ({ over }) => {
  const plan = planOf(catalogOf([im1()], over), NEW_HEADER, N1_ROW)

  expect(plan.errors).toEqual([])
  expect(plan.creates.map(c => c.sku)).toEqual(['N1'])
})

test('IM-32 the sku of a deleted product that replaces it is checked as well', () => {
  const catalog = catalogOf([im1()], { opencartHasSku: sku => sku !== 'IM9' })

  const plan = planOf(catalog, NEW_HEADER, NEW_ROW('IM9'))

  expect(plan.errors).toEqual([{ row: 2, column: 'Артикул', code: 'not_in_opencart' }])
  expect(plan.creates).toEqual([])
})

test('IM-32 an update of an existing sku never asks the feed and gives no error', () => {
  const feed = recordingFeed({ IM1: false })
  const catalog = catalogOf([im1()], { opencartHasSku: feed.fn })

  const plan = planOf(catalog, ['Артикул', 's-one: цена'], ['IM1', '170'])

  expect(plan.errors).toEqual([])
  expect(plan.updates.map(u => u.sku)).toEqual(['IM1'])
  expect(feed.asked).toEqual([])
})

test('IM-32 only the row of the sku the feed denies is dropped, the other new row stays', () => {
  const catalog = catalogOf([im1()], { opencartHasSku: sku => sku === 'N2' })

  const plan = planOf(catalog, NEW_HEADER, N1_ROW, N2_ROW)

  expect(plan.errors).toEqual([{ row: 2, column: 'Артикул', code: 'not_in_opencart' }])
  expect(plan.creates.map(c => c.sku)).toEqual(['N2'])
})

test('IM-32 not_in_opencart comes before the errors of the cells to its right, in the file order', () => {
  const catalog = catalogOf([im1()], { opencartHasSku: () => false })

  const plan = planOf(catalog, NEW_HEADER, ['N1', 'Парфуми №3', 'sec-a', 'Lanvin', 'нет', 'abc', '160'])

  expect(plan.errors.map(e => [e.row, e.column, e.code])).toEqual([
    [2, 'Артикул', 'not_in_opencart'],
    [2, 's-one: цена', 'invalid_number'],
  ])
  expect(plan.creates).toEqual([])
})

test('IM-32 a duplicate sku keeps only duplicate_sku and the feed is not asked about it', () => {
  const feed = recordingFeed({ N1: false })
  const catalog = catalogOf([im1()], { opencartHasSku: feed.fn })

  const plan = planOf(catalog, NEW_HEADER, N1_ROW, N1_ROW)

  expect(plan.errors.map(e => [e.row, e.column, e.code])).toEqual([
    [2, 'Артикул', 'duplicate_sku'],
    [3, 'Артикул', 'duplicate_sku'],
  ])
  expect(feed.asked).toEqual([])
})

test('IM-32 a missing required column stays next to not_in_opencart', () => {
  const catalog = catalogOf([im1()], { opencartHasSku: () => false })

  const plan = planOf(
    catalog,
    ['Артикул', 'Название', 'Раздел', 'Бренд', 'Топ', 's-two: цена'],
    ['N1', 'Парфуми №3', 'sec-a', 'Lanvin', 'нет', '160']
  )

  expect(plan.errors.map(e => [e.row, e.column, e.code])).toEqual([
    [2, 'Артикул', 'not_in_opencart'],
    [2, 's-one: цена', 'required'],
  ])
  expect(plan.creates).toEqual([])
})

test('IM-32 an unknown section and a denied sku are both reported in one answer', () => {
  const catalog = catalogOf([im1()], { opencartHasSku: () => false })

  const plan = planOf(catalog, NEW_HEADER, ['N1', 'Парфуми №3', 'nope', 'Lanvin', 'нет', '150', '160'])

  expect(plan.errors.map(e => [e.row, e.column, e.code])).toEqual([
    [2, 'Артикул', 'not_in_opencart'],
    [2, 'Раздел', 'unknown_section'],
  ])
  expect(plan.creates).toEqual([])
})

test('IM-32 a price cell left of the sku cell gives its error first, then not_in_opencart', () => {
  const catalog = catalogOf([im1()], { opencartHasSku: () => false })

  const plan = planOf(
    catalog,
    ['s-one: цена', 'Артикул', 'Название', 'Раздел', 'Бренд', 'Топ', 's-two: цена'],
    ['abc', 'N1', 'Парфуми №3', 'sec-a', 'Lanvin', 'нет', '160']
  )

  expect(plan.errors.map(e => [e.row, e.column, e.code])).toEqual([
    [2, 's-one: цена', 'invalid_number'],
    [2, 'Артикул', 'not_in_opencart'],
  ])
  expect(plan.creates).toEqual([])
})

// GEL-4, GEL-5: a gel SKU sets the section and the title itself, a new gel is not looked up in OpenCart

const GEL_SECTIONS = Object.freeze([
  { slug: 'sec-a', title: 'Розділ А' },
  { slug: 'gel250', title: 'Гель для душу 250 мл' },
  { slug: 'gel30', title: 'Гель для душу 30 мл' },
])

test('GEL-4 a new G row lands in the gel section of its volume with a gel title, whatever section was typed', () => {
  const plan = planOf(
    catalogOf([im1()], { sections: [...GEL_SECTIONS], opencartHasSku: () => false }),
    NEW_HEADER,
    ['G144', "Парфуми №144 (аромат схожий на Eclat d'Arpège) Жіночі 100 мл", 'sec-a', 'Lanvin', 'нет', '150', '160'],
    ['G0144', 'Пробник №0144 Жіночий 5 мл', '', 'Lanvin', 'нет', '50', '60']
  )

  expect(plan.errors).toEqual([])
  expect(plan.creates.map(create => [create.sku, create.after.section, create.after.title])).toEqual([
    ['G144', 'gel250', "Шампунь, Гель для душу 2в1 №144 (аромат схожий на Eclat d'Arpège) Жіночі 250 мл"],
    ['G0144', 'gel30', 'Шампунь, Гель для душу 2в1 №0144 Жіночий 30 мл'],
  ])
})

test('GEL-4 a perfume row still needs OpenCart and its own section', () => {
  const plan = planOf(
    catalogOf([im1()], { sections: [...GEL_SECTIONS], opencartHasSku: () => false }),
    NEW_HEADER,
    NEW_ROW('144')
  )

  expect(plan.creates).toEqual([])
  expect(plan.errors.map(e => e.code)).toEqual(['not_in_opencart'])
})

test('GEL-4 without the gel sections in the catalog a G row is an unknown section', () => {
  const plan = planOf(catalogOf([im1()]), NEW_HEADER, NEW_ROW('G144'))

  expect(plan.creates).toEqual([])
  expect(plan.errors.map(e => [e.column, e.code])).toEqual([['Раздел', 'unknown_section']])
})
