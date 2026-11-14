export default defineAppConfig({
  brand: {
    name: 'FRENSIS',
  },
  home: {
    blocks: [
      {
        title: 'НАЙПРОДАВАНІШІ АРОМАТИ 100 МЛ',
        sections: ['women', 'men', 'unisex'],
      },
      { title: 'ТОП ПАРФУМИ 5 МЛ', sections: ['mini'] },
      { title: 'ТОП ПАРФУМИ 10 МЛ', sections: ['mini10'] },
    ],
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
    copyright: '© 2026 FRENSIS',
  },
  search: { placeholder: 'ПОШУК ЗА НАЗВОЮ АРОМАТУ', place: 'site' },
  bottomMenu: { sections: [] },
  catalog: {
    cleanTitles: true,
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
    icon: 'bag',
  },
  cart: {
    prizeLabel: 'приз з гри',
  },
  cabinet: {
    gameGroup: 3,
  },
  card: {
    badges: { longevity: 'Стійкість {value} год', oils: '{value}% масел' },
    description: { showLabel: 'Опис про аромат', hideLabel: 'Опис про аромат' },
    left: { label: 'Залишилось на складі:' },
    ordered: { label: 'Продано' },
    buy: { label: 'Купити' },
    inCart: { label: 'У кошику' },
  },
  searchPicker: { brandLabel: 'БРЕНДИ', noteLabel: 'ФІЛЬТР АРОМАТІВ' },
  priceFilter: { label: 'ФІЛЬТР ПО ЦІНІ' },
  liveVisitors: { label: 'Зараз на сайті', unit: 'чол.' },
  seo: {
    title: 'FRENSIS',
    image: '/icon-512.png',
    descriptions: {},
  },
})
