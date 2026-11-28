import { expect, test } from 'vitest'
import { shortDescriptionHtml } from '../src/description-html.ts'

const paragraphs = [
  '<p>Група аромату - Квіткові / Фруктові</p>',
  '<p>Початкові ноти - Амальфітанський лимон / Зелений бузок</p>',
  '<p>Середні ноти - Чай / Персиковий колір / Півонія</p>',
  '<p>Кінцеві ноти - Мускус / Кедр з Вірджинії / Амбра</p>',
  '<p>Країна-виробник - Швейцарія / Україна</p>',
  '<p>Масла - 40%</p>',
  '<p><strong>Кому підходить за віком та стилем:</strong></p>',
  '<p><strong>Молоді дівчата (від 16 до 25 років):</strong> підкреслить легкість.</p>',
].join('')

test('DH-SHORT-1 notes, country and oils go, the group and who it suits stay, the composition stands after the group', () => {
  expect(shortDescriptionHtml(paragraphs, 'Вода, гліцерин')).toBe(
    [
      '<p>Група аромату - Квіткові / Фруктові</p>',
      '<p><strong>Склад товару:</strong> Вода, гліцерин</p>',
      '<p><strong>Кому підходить за віком та стилем:</strong></p>',
      '<p><strong>Молоді дівчата (від 16 до 25 років):</strong> підкреслить легкість.</p>',
    ].join('')
  )
})

test('DH-SHORT-2 the same for a description written with <br>', () => {
  const html =
    "Група аромату - Квіткові / Східні<br /><br />Початкові ноти - Вишня<br /><br />Масла - 40% <br /><br /><strong>Кому та як</strong> Дерев'яний"
  expect(shortDescriptionHtml(html, 'Вода')).toBe(
    "Група аромату - Квіткові / Східні<br /><br /><p><strong>Склад товару:</strong> Вода</p><br /><br /><strong>Кому та як</strong> Дерев'яний"
  )
})

test('DH-SHORT-3 an empty composition only removes lines, text of the composition is escaped', () => {
  expect(shortDescriptionHtml('<p>Група аромату - Квіткові</p><p>Масла - 40%</p>', '')).toBe(
    '<p>Група аромату - Квіткові</p>'
  )
  expect(shortDescriptionHtml('<p>Опис</p>', 'A <b> & B')).toBe(
    '<p>Опис</p><p><strong>Склад товару:</strong> A &lt;b&gt; &amp; B</p>'
  )
})

test('DS-ALT the second label stands in for the main one only in its own sections', async () => {
  const { cardLabelWithAlt, settingProblem } = await import('../src/site-settings.ts')
  expect(cardLabelWithAlt('Стійкість 24 год', 'Стійкість 3 год', ['gel250', 'gel30'], 'gel250')).toBe('Стійкість 3 год')
  expect(cardLabelWithAlt('Стійкість 24 год', 'Стійкість 3 год', ['gel250', 'gel30'], 'women')).toBe('Стійкість 24 год')
  expect(cardLabelWithAlt('40% масел', undefined, undefined, 'gel250')).toBe('40% масел')
  expect(cardLabelWithAlt('40% масел', '', ['gel250'], 'gel250')).toBeNull()
  expect(settingProblem('labels.oilsAltSections', ['gel250', 'gel30'])).toBeNull()
  expect(settingProblem('description.composition', '')).toBeNull()
  expect(settingProblem('description.composition', 'а'.repeat(1001))).toBe('too_long')
})
