export default defineAppConfig({
  brand: {
    name: 'LUX-PARFUM',
  },
  home: {
    blocks: [{ title: 'ТОП ПАРФУМИ 100 МЛ', sections: ['women', 'men', 'unisex'] }],
  },
  footer: {
    catalog: [
      { title: 'Жіночі Парфуми', section: 'women' },
      { title: 'Чоловічі Парфуми', section: 'men' },
      { title: 'Унісекс Парфуми', section: 'unisex' },
      { title: 'Парфуми 5 мл', section: 'mini' },
      { title: 'Парфуми 10 мл', section: 'mini10' },
    ],
    info: [
      { title: 'Доставка та оплата', slug: 'delivery' },
      { title: 'Умови повернення товару', slug: 'returns' },
      { title: 'Публічна оферта', slug: 'offer' },
    ],
    copyright: '© 2026 Lux-parfum.shop',
  },
  search: {
    placeholder: 'ПОШУК ЗА НАЗВОЮ АРОМАТУ',
    place: 'bottomMenuPanel',
    toggleLines: ['ПОШУК', 'АРОМАТУ'],
  },
  bottomMenu: {
    sections: [
      { section: 'women', title: 'Жіночі', volume: '100 мл' },
      { section: 'men', title: 'Чоловічі', volume: '100 мл' },
      { section: 'unisex', title: 'Унісекс', volume: '100 мл' },
      { section: 'mini', title: 'Парфуми', volume: '5 мл' },
      { section: 'mini10', title: 'Парфуми', volume: '10 мл' },
    ],
  },
  catalog: {
    cleanTitles: false,
    sectionTitles: {
      women: 'ЖІНОЧІ ПАРФУМИ 100 МЛ',
      men: 'ЧОЛОВІЧІ ПАРФУМИ 100 МЛ',
      unisex: 'УНІСЕКС ПАРФУМИ 100 МЛ',
      mini: 'ПАРФУМИ 5 МЛ',
      mini10: 'ПАРФУМИ 10 МЛ',
    },
  },
  headerToast: { confetti: false },
  cartButton: {
    emoji: '🛍️',
  },
  cart: {
    prizeLabel: 'подарунок до замовлення',
  },
  cabinet: {
    gameGroup: 1,
  },
  card: {
    badges: { longevity: 'Стійкість {value} годин', oils: '{value}% масла' },
    description: { showLabel: 'Опис аромату', hideLabel: 'Приховати опис' },
    important: {
      title: 'Наші переваги',
      items: [
        'Стійкість 20 годин',
        'Схожість з оригіналом на 95%',
        'Якщо не сподобається аромат — повернемо кошти, парфум залишиться у вас',
        'Якщо не сподобається парфум — підберемо інший за наш рахунок',
      ],
    },
    left: { label: 'В наявності:' },
    ordered: { label: 'Замовило' },
    buy: { label: 'Купити' },
  },
  searchPicker: { brandLabel: 'ПОШУК ЗА БРЕНДОМ' },
  liveVisitors: { label: 'ЗАРАЗ НА САЙТІ', unit: 'ЛЮД.' },
  seo: {
    title: 'LUX-PARFUM — каталог парфумів',
    image: 'https://lux-parfum.shop/og.jpg',
    descriptions: {},
  },
})
