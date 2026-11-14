export default defineAppConfig({
  brand: {
    name: 'ONE PARFUM',
  },
  home: {
    blocks: [
      {
        title: 'ХІТИ ПРОДАЖ 100 МЛ',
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
    copyright: '© 2026 One-parfums.shop',
  },
  search: { placeholder: 'Пошук за назвою аромату / брендом', place: 'bottomMenu' },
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
    cleanTitles: 'withoutKind',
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
    icon: 'basket',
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
      title: 'ВАЖЛИВА ІНФОРМАЦІЯ',
      items: [
        'Схожість з оригіналом на 96%',
        'Не сподобалась якість парфуму? замінимо аромат за свій рахунок',
        'Не підійшов аромат? Відправимо пробники за свій рахунок для того щоб ви підібрали собі аромат',
      ],
    },
    left: { label: 'В наявності:' },
    ordered: { label: 'Замовило за весь час' },
    buy: { label: 'Додати в кошик' },
  },
  searchPicker: { brandLabel: 'БРЕНДИ АРОМАТІВ', noteLabel: 'Запахи / Ноти' },
  liveChat: {
    opening: [
      {
        name: 'Олександр',
        question: 'У вас є Бакара руж Екстракт і по чому?',
        answer: 'Аромат знаходиться під №600 - ціна 191 грн',
      },
      {
        name: 'Роман',
        question: 'При отриманні товару буде написано, де який аромат я замовив?',
        answer: 'У коробці з вашими ароматами буде документ-специфікація з вашим замовленням',
      },
      {
        name: 'Тетяна',
        question: 'Якщо я зроблю замовлення до 13:00, коли буде відправка?',
        answer: 'Відправка буде в той самий день',
      },
      {
        name: 'Вікторія',
        question: 'Якщо мені не підійдуть аромати, я можу їх повернути?',
        answer: 'Так, можете повернути або замінити за наш рахунок 1 аромат, найбільший за об’ємом',
      },
    ],
  },
  liveVisitors: { label: 'Зараз на сайті', unit: 'чол.' },
  seo: {
    title: 'ONE PARFUM',
    image: 'https://one-parfums.shop/og-image.png',
    descriptions: {},
  },
})
