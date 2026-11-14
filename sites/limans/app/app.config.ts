export default defineAppConfig({
  brand: {
    name: 'LIMANS',
  },
  home: {
    blocks: [
      {
        title: 'Топ продаж',
        sections: ['women', 'men', 'unisex'],
      },
      { title: 'Топ пробники 5 мл', sections: ['mini'], more: { label: 'Всі пробники', hint: 'Перейти в розділ' } },
      { title: 'Топ пробники 10 мл', sections: ['mini10'], more: { label: 'Всі пробники', hint: 'Перейти в розділ' } },
      { title: 'Набори', sections: ['sets'], more: { label: 'Всі набори', hint: 'Перейти в розділ' } },
    ],
  },
  footer: {
    catalog: [
      { title: 'Жіночі парфуми 100 мл', section: 'women' },
      { title: 'Чоловічі парфуми 100 мл', section: 'men' },
      { title: 'Унісекс парфуми 100 мл', section: 'unisex' },
      { title: 'Пробники ароматів 5 мл', section: 'mini' },
      { title: 'Пробники ароматів 10 мл', section: 'mini10' },
    ],
    info: [
      { title: 'Доставка та оплата', slug: 'delivery' },
      { title: 'Умови повернення товару', slug: 'returns' },
      { title: 'Публічна оферта', slug: 'offer' },
    ],
    copyright: '© 2012 - 2026 Маркетплейс Limans Shop. Всі права захищені.',
  },
  search: { placeholder: 'Пошук за назвою аромату', place: 'site' },
  bottomMenu: {
    sections: [
      { section: 'women', title: 'Жіночі', volume: '100 мл', from: 'Від 137 грн', marker: 'women' },
      { section: 'men', title: 'Чоловічі', volume: '100 мл', from: 'Від 133 грн', marker: 'men' },
      { section: 'unisex', title: 'Унісекс', volume: '100 мл', from: 'Від 138 грн', marker: 'unisex' },
      { section: 'mini', title: 'Парфуми', volume: '5 мл', from: 'Від 29 грн' },
      { section: 'mini10', title: 'Парфуми', volume: '10 мл', from: 'Від 45 грн' },
    ],
  },
  catalog: {
    cleanTitles: true,
    sectionTitles: {
      women: 'Жіночі парфуми 100 мл',
      men: 'Чоловічі парфуми 100 мл',
      unisex: 'Унісекс парфуми 100 мл',
      mini: 'Пробники ароматів 5 мл',
      mini10: 'Пробники ароматів 10 мл',
    },
  },
  headerToast: { confetti: false },
  checkout: { courier: true },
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
    description: { showLabel: 'опис аромату', hideLabel: 'опис аромату' },
    important: {
      title: 'НАША ФІЛОСОФІЯ',
      items: ['Не сподобається аромат, замінимо аромат за свій рахунок'],
    },
    left: { label: 'Залишилось на складі:' },
    ordered: { label: 'Продано' },
    buy: { label: 'Купити' },
    inCart: { label: 'У кошику' },
  },
  scrollTop: { label: 'Вгору', target: '.brand-header-actions' },
  searchPicker: { brandLabel: 'Пошук за брендом', noteLabel: 'ФІЛЬТР ПО НОТАХ' },
  priceFilter: { label: 'ФІЛЬТР ПО ЦІНІ' },
  liveVisitors: { label: 'Зараз на сайті', unit: 'чол.' },
  seo: {
    title: 'LIMANS',
    image: 'https://limans.shop/icon-512.png',
    descriptions: {},
  },
})
