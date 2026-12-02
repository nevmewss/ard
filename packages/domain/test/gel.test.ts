import { expect, test } from 'vitest'
import { gelCard, isGelSku } from '../src/gel.ts'

test.each([
  {
    name: 'GEL-4 G<number> is a 250 ml gel, the perfume word and 100 ml change',
    sku: 'G144',
    title: "Парфуми №144 (аромат схожий на Eclat d'Arpège) Жіночі 100 мл",
    expected: {
      section: 'gel250',
      title: "Шампунь, Гель для душу 2в1 №144 (аромат схожий на Eclat d'Arpège) Жіночі 250 мл",
    },
  },
  {
    name: 'GEL-4 G0<number> is a 30 ml gel, Пробник and 5 ml change',
    sku: 'G0144',
    title: "Пробник №0144 (аромат схожий на Eclat d'Arpège) Жіночий 5 мл",
    expected: {
      section: 'gel30',
      title: "Шампунь, Гель для душу 2в1 №0144 (аромат схожий на Eclat d'Arpège) Жіночий 30 мл",
    },
  },
  {
    name: 'GEL-5 a title without a kind word and volume gets both',
    sku: 'G210',
    title: 'Lost Cherry Унісекс',
    expected: { section: 'gel250', title: 'Шампунь, Гель для душу 2в1 Lost Cherry Унісекс 250 мл' },
  },
  {
    name: 'GEL-5 a gel title stays as it is',
    sku: 'G210',
    title: 'Шампунь, Гель для душу 2в1 Lost Cherry Унісекс 250 мл',
    expected: { section: 'gel250', title: 'Шампунь, Гель для душу 2в1 Lost Cherry Унісекс 250 мл' },
  },
  {
    name: 'GEL-5 a wrong volume in a gel title follows the SKU',
    sku: 'G0210',
    title: 'Шампунь, Гель для душу 2в1 Lost Cherry Унісекс 250 мл',
    expected: { section: 'gel30', title: 'Шампунь, Гель для душу 2в1 Lost Cherry Унісекс 30 мл' },
  },
  {
    name: 'GEL-5 the gel kind of before 02.12 becomes the 2-in-1 kind',
    sku: 'G144',
    title: "Гель для душу №144 (аромат схожий на Eclat d'Arpège) Жіночі 250 мл",
    expected: {
      section: 'gel250',
      title: "Шампунь, Гель для душу 2в1 №144 (аромат схожий на Eclat d'Arpège) Жіночі 250 мл",
    },
  },
  { name: 'GEL-4 a perfume SKU is not a gel', sku: '144', title: 'Парфуми 100 мл', expected: null },
  { name: 'GEL-4 G00 is outside the scheme', sku: 'G00144', title: 'Парфуми 100 мл', expected: null },
])('$name', ({ sku, title, expected }) => {
  expect(gelCard(sku, title)).toEqual(expected)
  expect(isGelSku(sku)).toBe(expected !== null)
})
