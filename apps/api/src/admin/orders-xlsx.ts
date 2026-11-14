import type { AdminLeadRow, AdminOrderRow, Attribution } from '@limans/contracts/admin-orders'
import { exportPhone, LEAD_KIND_LABELS, orderLinesText } from '@limans/domain/admin-export'
import { ATTRIBUTION_KEYS } from '@limans/domain/order'
import { opencartLabel, telegramLabel } from '@limans/domain/order-labels'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import * as XLSX from 'xlsx'
import { DEFAULT_ZONE } from './journal.ts'

const XLSX_EPOCH = Date.UTC(1899, 11, 30)
// SSF throws on an unescaped dot or space, and then the cell keeps no shown text
const DATE_FORMAT = 'dd\\.mm\\.yyyy\\ hh:mm'

type Cell = XLSX.CellObject | null

const text = (value: string): Cell => ({ t: 's', v: value })
const optionalText = (value: string | null): Cell => (value === null || value === '' ? null : text(value))
const attributionCells = (attribution: Attribution): Cell[] =>
  ATTRIBUTION_KEYS.map(key => optionalText(attribution[key] ?? null))

const formatters = new Map<string, Intl.DateTimeFormat>()

function zoneParts(at: Date, zone: string): Record<string, number> {
  let formatter = formatters.get(zone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: zone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
    })
    formatters.set(zone, formatter)
  }
  const parts = formatter.formatToParts(at)
  return Object.fromEntries(parts.map(part => [part.type, Number(part.value)]))
}

// Excel keeps a date without a zone, so the hours are written already shifted to the zone
function dateCell(iso: string, zone: string): Cell {
  let parts: Record<string, number>
  try {
    parts = zoneParts(new Date(iso), zone)
  } catch {
    parts = zoneParts(new Date(iso), DEFAULT_ZONE)
  }
  const local = Date.UTC(parts.year!, parts.month! - 1, parts.day!, parts.hour!, parts.minute!)
  return { t: 'n', v: (local - XLSX_EPOCH) / 86_400_000, z: DATE_FORMAT }
}

// SheetJS CE writes no alignment, so the wrap style is added to the finished file
function wrapColumn(file: Buffer, column: string): Buffer {
  const files = unzipSync(new Uint8Array(file))
  const styles = strFromU8(files['xl/styles.xml']!)
  const count = Number(/<cellXfs count="(\d+)"/.exec(styles)![1])
  files['xl/styles.xml'] = strToU8(
    styles
      .replace(`<cellXfs count="${count}"`, `<cellXfs count="${count + 1}"`)
      .replace(
        '</cellXfs>',
        '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf></cellXfs>'
      )
  )
  const sheet = strFromU8(files['xl/worksheets/sheet1.xml']!)
  files['xl/worksheets/sheet1.xml'] = strToU8(
    sheet.replace(new RegExp(`<c r="${column}([2-9]|\\d{2,})" t="str"`, 'g'), `<c r="${column}$1" s="${count}" t="str"`)
  )
  return Buffer.from(zipSync(files))
}

function workbook(sheet: string, header: string[], rows: Cell[][], widths: number[]): Buffer {
  const worksheet = XLSX.utils.aoa_to_sheet([header, ...rows])
  worksheet['!cols'] = widths.map(wch => ({ wch }))
  const book = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(book, worksheet, sheet)
  return XLSX.write(book, { type: 'buffer', bookType: 'xlsx' })
}

export function ordersWorkbook(rows: AdminOrderRow[], zone: string): Buffer {
  const file = workbook(
    'Заказы',
    [
      'Сайт',
      'Номер заказа',
      'Дата',
      'ФИО',
      'Телефон',
      'Область',
      'Город',
      'Отделение',
      'Комментарий',
      'Набор',
      'Оплата',
      'Сумма, грн',
      'Опенкарт',
      'Состав',
      'Откуда',
      ...ATTRIBUTION_KEYS,
    ],
    rows.map(row => [
      text(row.site.title),
      optionalText(row.orderNumber),
      dateCell(row.createdAt, zone),
      text(`${row.surname} ${row.name}`.trim()),
      text(exportPhone(row.phone)),
      text(row.area),
      text(row.city),
      text(row.warehouse),
      text(row.comment),
      text(row.premiumSet ? 'Да' : 'Нет'),
      text(row.fop ? 'ФОП' : 'Не ФОП'),
      { t: 'n', v: row.total },
      text(opencartLabel(row.opencart)),
      text(orderLinesText(row.lines)),
      text(row.source.label),
      ...attributionCells(row.attribution),
    ]),
    [16, 14, 17, 28, 16, 18, 18, 28, 30, 7, 9, 11, 14, 60, 20, ...ATTRIBUTION_KEYS.map(() => 16)]
  )
  return wrapColumn(file, 'N')
}

export function leadsWorkbook(rows: AdminLeadRow[], zone: string): Buffer {
  return workbook(
    'Заявки',
    ['Сайт', 'Дата', 'Тип заявки', 'Имя', 'Телефон', 'Сообщение', 'Телеграм', 'Откуда', ...ATTRIBUTION_KEYS],
    rows.map(row => [
      text(row.site.title),
      dateCell(row.createdAt, zone),
      text(LEAD_KIND_LABELS[row.kind]),
      optionalText(row.name),
      optionalText(row.phone && exportPhone(row.phone)),
      text(row.message),
      text(telegramLabel(row.status)),
      text(row.source.label),
      ...attributionCells(row.attribution),
    ]),
    [16, 17, 20, 20, 16, 50, 14, 20, ...ATTRIBUTION_KEYS.map(() => 16)]
  )
}
