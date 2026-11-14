export default defineAppConfig({
  brand: {
    name: 'STELLA',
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
    copyright: '© 2026 Stella-parfum.shop',
  },
  search: { placeholder: 'ПОШУК ЗА НАЗВОЮ АРОМАТУ', place: 'bottomMenu' },
  bottomMenu: {
    sections: [
      { section: 'women', title: 'Жіночі', volume: '100 мл', from: 'Від 137 грн', marker: 'women' },
      { section: 'men', title: 'Чоловічі', volume: '100 мл', from: 'Від 133 грн', marker: 'men' },
      { section: 'unisex', title: 'Унісекс', volume: '100 мл', from: 'Від 138 грн', marker: 'unisex' },
      { section: 'mini', title: 'Парфуми', volume: '5 мл', from: 'Від 29 грн' },
      { section: 'mini10', title: 'Парфуми', volume: '10 мл', from: 'Від 46 грн' },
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
    gameGroup: 3,
  },
  card: {
    badges: { longevity: 'Стійкість {value} год', oils: '{value}% масел' },
    description: { showLabel: 'Опис про аромат', hideLabel: 'Опис про аромат' },
    important: {
      title: 'Інформація для клієнта',
      items: [
        'Схожість з оригіналом на 95%',
        'Якщо не сподобається аромат — повернемо кошти, а парфум залишиться у вас',
        'Якщо не сподобається парфум — підберемо інший за наш рахунок',
        'Для повернення коштів, заміна аромату, напишіть в повідомлення на сайті',
      ],
    },
    left: { label: 'Залишилось на складі:' },
    ordered: { label: 'Продано' },
    buy: { label: 'Купити' },
    inCart: { label: 'У кошику' },
  },
  scrollTop: { label: 'Вгору', target: '.brand-header-actions' },
  searchPicker: { brandLabel: 'БРЕНДИ', noteLabel: 'ФІЛЬТР АРОМАТІВ' },
  priceFilter: { label: 'ФІЛЬТР ПО ЦІНІ' },
  liveVisitors: { label: 'Зараз на сайті', unit: 'чол.', jumps: true },
  testerScents: {
    label: 'Що хочете спробувати',
    options: ['Цитрусові', 'Фруктові', 'Квіткові', 'Солодкі', 'Шлейфові', 'Свіжі'],
  },
  seo: {
    title: 'STELLA',
    image: 'https://stella-parfum.shop/icon-512.png',
    descriptions: {
      home: 'Працюємо більше 15 років. 100 мл - від 127 грн. 10 мл - від 46 грн. 5 мл - від 31 грн. Доставка - День в день. Якщо аромат не сподобається - Повернемо кошти або замінимо аромат за свій рахунок.',
    },
  },
})
