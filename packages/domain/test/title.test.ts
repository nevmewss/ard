import { expect, test } from 'vitest'
import { displayTitle, displayTitleWithNumber, displayTitleWithoutKind } from '../src/title.ts'

test.each([
  {
    name: 'DT-1 a number after Парфуми with a leading zero is removed like one without it',
    catalogTitle: 'Парфуми № 0506 (аромат схожий на White Tea) Жіночі 5 мл',
    expected: 'Парфум White Tea Жіночі 5 мл',
  },
  {
    name: 'DT-1 a number after Парфуми is removed even when there are no parentheses to replace',
    catalogTitle: 'Парфуми № 12 Aventus Чоловічі 100 мл',
    expected: 'Парфум Aventus Чоловічі 100 мл',
  },
  {
    name: 'DT-1 a number after Парфуми glued to № without spaces is removed',
    catalogTitle: 'Парфуми №150 (аромат схожий на Baccarat Rouge 540) Унісекс 100 мл',
    expected: 'Парфум Baccarat Rouge 540 Унісекс 100 мл',
  },
  {
    name: 'DT-2 parentheses with нагадує without на are replaced with the original name',
    catalogTitle: 'Парфуми № 43 (аромат нагадує Fahrenheit) Чоловічі 100 мл',
    expected: 'Парфум Fahrenheit Чоловічі 100 мл',
  },
  {
    name: 'DT-2 parentheses with нагадує на are replaced with the original name',
    catalogTitle: 'Пробник № 00258 (аромат нагадує на Bitter Peach) Жіночий 10 мл',
    expected: 'Пробник Bitter Peach Жіночий 10 мл',
  },
  {
    name: 'DT-6 a № sign inside the original name is kept',
    catalogTitle: 'Парфуми № 39 (аромат схожий на №5) Жіночі 100 мл',
    expected: 'Парфум №5 Жіночі 100 мл',
  },
  {
    name: 'DT-2 на glued to the original name is stripped',
    catalogTitle: 'Парфуми № 349 (аромат схожий наToy 2 Bubble Gum) Жіночі 100 мл',
    expected: 'Парфум Toy 2 Bubble Gum Жіночі 100 мл',
  },
  {
    name: 'DT-2 a space right after the opening parenthesis is removed',
    catalogTitle: 'Пробник №0166 ( аромат схожий на Intense Cherry) Унісекс 5 мл',
    expected: 'Пробник Intense Cherry Унісекс 5 мл',
  },
  {
    name: 'DT-2 parentheses with схожий without на are replaced with the original name',
    catalogTitle: 'Пробник №0309 (аромат схожий The Queen of Sheba) Жіночий 5 мл',
    expected: 'Пробник The Queen of Sheba Жіночий 5 мл',
  },
  {
    name: 'DT-2 a space right before the closing parenthesis is removed',
    catalogTitle: 'Пробник № 0415 (аромат схожий на Sexy Graffiti ) Жіночий 5 мл',
    expected: 'Пробник Sexy Graffiti Жіночий 5 мл',
  },
  {
    name: 'DT-3 Парфуми becomes Парфум even without a number to remove',
    catalogTitle: 'Парфуми Aventus Чоловічі 100 мл',
    expected: 'Парфум Aventus Чоловічі 100 мл',
  },
  {
    name: 'DT-7 double spaces are collapsed to one even when there is nothing else to replace',
    catalogTitle: 'Преміальні  масла  Extrait',
    expected: 'Преміальні масла Extrait',
  },
  {
    name: 'DT-7 leading and trailing spaces are removed',
    catalogTitle: '  Преміальні масла Extrait  ',
    expected: 'Преміальні масла Extrait',
  },
  {
    name: 'DT-1 Парфуми not at the start of the title is left with its number',
    catalogTitle: 'Набір Парфуми № 6 Жіночі',
    expected: 'Набір Парфуми № 6 Жіночі',
  },
  {
    name: 'DT-7 an empty string is returned unchanged',
    catalogTitle: '',
    expected: '',
  },
])('$name', ({ catalogTitle, expected }) => {
  expect(displayTitle(catalogTitle)).toBe(expected)
})

test.each([
  {
    name: 'DT-8 the word is removed and a digit at the start of the original name stays with the name',
    catalogTitle: "Парфуми №54 (аромат схожий на 3 L'Imperatrice) Жіночі 100 мл",
    expected: "3 L'Imperatrice Жіночі 100 мл",
  },
  {
    name: 'DT-8 the word is removed for a 5 ml title too, volume does not matter',
    catalogTitle: 'Парфуми №0309 (аромат схожий на The Queen of Sheba) Жіночі 5 мл',
    expected: 'The Queen of Sheba Жіночі 5 мл',
  },
  {
    name: 'DT-8 another first word (Пробник) is kept',
    catalogTitle: 'Пробник №0150 (аромат схожий на Baccarat Rouge 540) Унісекс 5 мл',
    expected: 'Пробник Baccarat Rouge 540 Унісекс 5 мл',
  },
  {
    name: 'DT-8 a longer first word that merely starts with Парфум is kept whole',
    catalogTitle: 'Парфумований набір 5 мл',
    expected: 'Парфумований набір 5 мл',
  },
  {
    name: 'DT-8 the word is kept when it is not the first one',
    catalogTitle: 'Набір Парфум № 6 Жіночі',
    expected: 'Набір Парфум № 6 Жіночі',
  },
  {
    name: 'DT-8 a title with nothing after the word stays Парфум, never empty',
    catalogTitle: 'Парфуми № 12',
    expected: 'Парфум',
  },
])('$name', ({ catalogTitle, expected }) => {
  expect(displayTitleWithoutKind(catalogTitle)).toBe(expected)
})

test.each([
  {
    name: 'DT-10 the number after Гель для душу goes away and the word stays',
    catalogTitle: "Гель для душу №144 (аромат схожий на Eclat d'Arpège) Жіночі 250 мл",
    expected: "Гель для душу Eclat d'Arpège Жіночі 250 мл",
  },
  {
    name: 'DT-10 a 30 ml gel keeps its volume',
    catalogTitle: "Гель для душу №0144 (аромат схожий на Eclat d'Arpège) Жіночий 30 мл",
    expected: "Гель для душу Eclat d'Arpège Жіночий 30 мл",
  },
])('$name', ({ catalogTitle, expected }) => {
  expect(displayTitle(catalogTitle)).toBe(expected)
  expect(displayTitleWithoutKind(catalogTitle)).toBe(expected)
})

test.each([
  {
    name: 'DT-10 the number after the 2-in-1 kind goes away and the kind stays',
    catalogTitle: "Шампунь, Гель для душу 2в1 №144 (аромат схожий на Eclat d'Arpège) Жіночі 250 мл",
    expected: "Шампунь, Гель для душу 2в1 Eclat d'Arpège Жіночі 250 мл",
  },
  {
    name: 'DT-10 a 30 ml 2-in-1 gel keeps its volume',
    catalogTitle: "Шампунь, Гель для душу 2в1 № 0144 (аромат схожий на Eclat d'Arpège) Жіночий 30 мл",
    expected: "Шампунь, Гель для душу 2в1 Eclat d'Arpège Жіночий 30 мл",
  },
])('$name', ({ catalogTitle, expected }) => {
  expect(displayTitle(catalogTitle)).toBe(expected)
  expect(displayTitleWithoutKind(catalogTitle)).toBe(expected)
})

test('DT-10 the number goes back after the 2-in-1 kind', () => {
  expect(
    displayTitleWithNumber("Шампунь, Гель для душу 2в1 №144 (аромат схожий на Eclat d'Arpège) Жіночі 250 мл")
  ).toBe("Шампунь, Гель для душу 2в1 №144 Eclat d'Arpège Жіночі 250 мл")
})

test('DT-10 the number goes back after Гель для душу', () => {
  expect(displayTitleWithNumber("Гель для душу №144 (аромат схожий на Eclat d'Arpège) Жіночі 250 мл")).toBe(
    "Гель для душу №144 Eclat d'Arpège Жіночі 250 мл"
  )
})
