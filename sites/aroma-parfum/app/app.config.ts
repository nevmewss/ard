export default defineAppConfig({
  brand: {
    name: 'AROMA-PARFUM',
  },
  home: {
    blocks: [
      {
        title: 'ТОПОВІ АРОМАТИ 100 МЛ',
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
    copyright: '© 2026 Aroma-parfum.shop',
  },
  search: { placeholder: 'ПОШУК ЗА НАЗВОЮ АРОМАТУ', place: 'bottomMenu' },
  bottomMenu: {
    sections: [
      { section: 'women', title: 'Жіночі', volume: '100 мл', marker: 'women' },
      { section: 'men', title: 'Чоловічі', volume: '100 мл', marker: 'men' },
      { section: 'unisex', title: 'Унісекс', volume: '100 мл', marker: 'unisex' },
      { section: 'mini', title: 'Парфуми', volume: '5 мл' },
      { section: 'mini10', title: 'Парфуми', volume: '10 мл' },
    ],
  },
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
    gameGroup: 2,
  },
  card: {
    badges: { longevity: 'Стійкість {value} год', oils: '{value}% масел' },
    description: { showLabel: 'Опис про аромат', hideLabel: 'Опис про аромат' },
    important: {
      title: 'ДУЖЕ ВАЖЛИВО',
      items: [
        'Схожість з оригіналом на 95%',
        'Якщо не сподобається аромат — повернемо кошти, а парфум залишиться у вас',
        'Якщо не сподобається парфум — підберемо інший за наш рахунок',
      ],
    },
    left: { label: 'Залишилось:' },
    ordered: { label: 'Продано' },
    buy: { label: 'Додати в кошик' },
    inCart: { label: 'У кошику' },
  },
  scrollTop: { label: 'Вгору', target: '.brand-header-actions' },
  searchPicker: { brandLabel: 'ПОШУК ЗА БРЕНДОМ', noteLabel: 'ПОШУК ЗА ЗАПАХОМ' },
  liveVisitors: { label: 'Зараз на сайті', unit: 'чол.' },
  seo: {
    title: 'AROMA-PARFUM',
    image: 'https://aroma-parfum.shop/icon-512.png',
    descriptions: {},
  },
})
