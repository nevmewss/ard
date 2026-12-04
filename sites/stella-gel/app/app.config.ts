export default defineAppConfig({
  brand: {
    name: 'EVELIN',
  },
  home: {
    blocks: [
      {
        title: 'НАЙПРОДАВАНІШІ АРОМАТИ 100 МЛ',
        sections: ['women', 'men', 'unisex'],
      },
      { title: 'ТОП ГЕЛІ ДЛЯ ДУШУ 250 МЛ', sections: ['gel250'] },
      { title: 'ТОП ГЕЛІ ДЛЯ ДУШУ 30 МЛ', sections: ['gel30'] },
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
      { title: 'Гель для душу 250 мл', section: 'gel250' },
      { title: 'Гель для душу 30 мл', section: 'gel30' },
    ],
    info: [
      { title: 'Доставка та оплата', slug: 'delivery' },
      { title: 'Умови повернення товару', slug: 'returns' },
      { title: 'Публічна оферта', slug: 'offer' },
    ],
    copyright: '© 2026 EVELIN',
  },
  search: { placeholder: 'ПОШУК ЗА НАЗВОЮ АРОМАТУ', place: 'bottomMenu' },
  bottomMenu: {
    sections: [
      { section: 'women', title: 'Жіночі', volume: '100 мл', marker: 'women' },
      { section: 'men', title: 'Чоловічі', volume: '100 мл', marker: 'men' },
      { section: 'unisex', title: 'Унісекс', volume: '100 мл', marker: 'unisex' },
      { section: 'mini', title: 'Парфуми', volume: '5 мл' },
      { section: 'mini10', title: 'Парфуми', volume: '10 мл' },
      { section: 'gel250', title: 'Гель для душу', volume: '250 мл' },
      { section: 'gel30', title: 'Гель для душу', volume: '30 мл' },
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
      gel250: 'ГЕЛІ ДЛЯ ДУШУ 250 МЛ',
      gel30: 'ГЕЛІ ДЛЯ ДУШУ 30 МЛ',
    },
  },
  headerToast: { confetti: false },
  cartButton: {
    icon: 'bag',
  },
  cart: {
    prizeLabel: 'приз з гри',
    sprayLabel: 'Дозатор',
  },
  cabinet: {
    gameGroup: 3,
  },
  card: {
    description: { showLabel: 'Опис аромату', hideLabel: 'Опис аромату' },
    important: {
      title: 'Інформація для клієнта',
      items: [
        'Схожість з оригіналом на 95%',
        'Якщо не сподобається аромат — повернемо кошти, а парфум залишиться у вас',
        'Якщо не сподобається парфум — підберемо інший за наш рахунок',
        'Для повернення коштів, заміна аромату, напишіть в повідомлення на сайті',
      ],
    },
    // gels have their own block, perfumes of any volume the one above
    importantSections: [
      {
        sections: ['gel250', 'gel30'],
        title: 'ДУЖЕ ВАЖЛИВО',
        items: [
          'Якщо не сподобається Гель для душу — підберемо інший за наш рахунок або повернемо кошти',
          'Не сушить шкіру',
          'Тонізує шкіру',
          'В складі Вітамін Е та В5',
        ],
      },
    ],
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
    title: 'EVELIN',
    // the domain is not known yet (04.12): the address of the picture changes with it
    image: '/icon-512.png',
    descriptions: {},
  },
})
