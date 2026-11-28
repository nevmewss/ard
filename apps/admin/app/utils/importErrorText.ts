import type { ImportColumnError, ImportRowError } from '@limans/domain/admin-import'
import { priceProblemText } from './priceProblemText'

const columnTexts: Record<ImportColumnError['code'], (column: string) => string> = {
  missing_column: column => `В файле нет колонки "${column}"`,
  unknown_column: column =>
    column ? `Колонки "${column}" у нас нет, проверьте название` : 'У колонки нет названия, а данные в ней есть',
  duplicate_column: column => `Колонка "${column}" повторяется`,
}

const tooLongTexts: Record<string, string> = {
  Артикул: cardProblemText('sku'),
  Название: cardProblemText('title'),
  Бренд: 'Название бренда длиннее 100 символов',
  'Группы аромата': 'Название группы длиннее 60 символов',
}

const rowTexts: Record<string, string> = {
  required: 'Заполните ячейку',
  empty: cardProblemText('sku'),
  has_space: cardProblemText('sku'),
  not_whole: 'Цена - целое число, без копеек',
  out_of_range: 'Цена не больше 1 000 000',
  invalid_number: 'Здесь должно быть число',
  invalid_flag: 'Нужно "да" или "нет"',
  invalid_text: 'Нужен текст, а не ИСТИНА или ЛОЖЬ',
  sku_not_text: 'Артикул записан как число, Excel мог убрать нули в начале. Сделайте ячейку текстовой',
  volume_mismatch: 'Объём не подходит к артикулу, возможно, Excel убрал нули в начале артикула',
  unknown_section: 'Такого раздела нет. Названия разделов - на листе "Справочник" в выгрузке',
  unknown_group: 'Такой группы аромата нет в списке',
  not_in_opencart: 'В опенкарте нет такого артикула - сначала заведите товар там',
}

export function importColumnErrorText(error: ImportColumnError): string {
  return columnTexts[error.code](error.column)
}

export function importRowErrorText(error: ImportRowError, siteTitle: (slug: string) => string): string {
  if (error.code === 'price_problem' && typeof error.detail === 'object') {
    return priceProblemText(error.detail.problem, siteTitle(error.detail.site))
  }
  if (error.code === 'duplicate_sku' && typeof error.detail === 'string') {
    return `Этот артикул есть и в ${error.detail.includes(',') ? 'строках' : 'строке'} ${error.detail}`
  }
  if (error.code === 'too_long') {
    return tooLongTexts[error.column ?? ''] ?? 'Слишком длинное значение'
  }
  return rowTexts[error.code] ?? 'Значение не подходит'
}
