import type { AdminCardField } from '@limans/contracts/admin-product-card'

const texts: Record<AdminCardField, string> = {
  sku: 'Артикул пустой, длиннее 32 символов или с пробелом',
  title: 'Название пустое или длиннее 200 символов',
  section: 'Такого раздела нет, выберите из списка',
  brand: 'Такого бренда нет, выберите из списка',
  aromaGroups: 'Одной из групп аромата нет в списке',
  collections: 'Такой подборки нет, обновите страницу',
  prices: 'В поле цены ошибка',
  photo: 'Фото не привязалось, загрузите его заново',
  sites: 'Кто-то изменил сайты этого товара. Обновите страницу',
}

export function cardProblemText(field: AdminCardField): string {
  return texts[field]
}
