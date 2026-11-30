export default defineAppConfig({
  brand: {
    name: 'EMILORA',
  },
  home: {
    blocks: [
      {
        title: 'ТОПОВІ АРОМАТИ 100 МЛ',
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
    copyright: '© 2026 EMILORA',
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
  headerToast: { confetti: true },
  cartButton: {
    icon: 'bag',
  },
  cart: {
    prizeLabel: 'приз з барабана',
    sprayLabel: 'Дозатор',
  },
  cabinet: {
    gameGroup: 1,
  },
  card: {
    description: { showLabel: 'Опис про аромат', hideLabel: 'Опис про аромат' },
    // perfumes of any volume (5, 10, 100 ml) get this block, gels their own below
    important: {
      title: 'Інформація для клієнта',
      items: [
        'Схожість з оригіналом на 95%',
        'Якщо не сподобається аромат — повернемо кошти, а парфум залишиться у вас',
        'Якщо не сподобається парфум — підберемо інший за наш рахунок',
        'Для повернення коштів, заміна аромату, напишіть в повідомлення на сайті',
      ],
    },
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
    left: { label: 'Залишилось:' },
    ordered: { label: 'Замовило' },
    buy: { label: 'Додати в кошик' },
  },
  searchPicker: { brandLabel: 'ПОШУК ЗА БРЕНДОМ' },
  liveVisitors: { label: 'Зараз на сайті', unit: 'чол.' },
  seo: {
    title: 'EMILORA',
    image: 'https://emilora.shop/icon-512.png',
    descriptions: {},
  },
})
