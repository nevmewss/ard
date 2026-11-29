export type SettingGroup = 'home' | 'card' | 'labels' | 'contacts' | 'cart' | 'description' | 'sale' | 'pixels'
export type SettingKind =
  | 'range'
  | 'phone'
  | 'optionalPhone'
  | 'text'
  | 'addresses'
  | 'money'
  | 'percent'
  | 'hours'
  | 'minutes'
  | 'fee'
  | 'discount'
  | 'setTitle'
  | 'setText'
  | 'iban'
  | 'taxId'
  | 'cardNumber'
  | 'metaPixels'
  | 'tiktokPixels'
  | 'gtmContainers'
  | 'label'
  | 'sections'
  | 'composition'
export type Range = { min: number; max: number }
export type Address = { name: string; line: string }
export type PlainSettingValue = Range | string | Address[] | number
export type SettingValue = PlainSettingValue | string[]
export type SettingProblem =
  | 'type'
  | 'not_positive'
  | 'too_large'
  | 'min_above_max'
  | 'empty'
  | 'too_long'
  | 'format'
  | 'too_many'
  | 'duplicate'
  | 'checksum'

export type SettingKey =
  | 'home.visitors'
  | 'home.checkouts'
  | 'card.leftTop'
  | 'card.leftRegular'
  | 'card.orderedTop'
  | 'card.orderedRegular'
  | 'card.watchingTop'
  | 'card.watchingRegular'
  | 'contacts.phone1'
  | 'contacts.phone2'
  | 'contacts.hours'
  | 'contacts.viber'
  | 'contacts.addresses'
  | 'cart.setPrice'
  | 'cart.bottleFee'
  | 'cart.sprayFee'
  | 'cart.packingFee'
  | 'cart.fopDiscount'
  | 'cart.setTitle'
  | 'cart.setText'
  | 'cart.fopName'
  | 'cart.fopIban'
  | 'cart.fopTaxId'
  | 'cart.fopCard'
  | 'description.oils'
  | 'description.longevity'
  | 'labels.custom'
  | 'labels.customSections'
  | 'labels.volume'
  | 'labels.volumeSections'
  | 'labels.longevity'
  | 'labels.longevitySections'
  | 'labels.oils'
  | 'labels.oilsSections'
  | 'labels.longevityAlt'
  | 'labels.longevityAltSections'
  | 'labels.oilsAlt'
  | 'labels.oilsAltSections'
  | 'description.shortSections'
  | 'description.composition'
  | 'stock.staticSections'
  | 'labels.menuWomen'
  | 'labels.menuMen'
  | 'labels.menuUnisex'
  | 'labels.menuMini'
  | 'labels.menuMini10'
  | 'sale.timerMinutes'
  | 'pixels.meta'
  | 'pixels.tiktok'
  | 'pixels.gtm'

export type SettingScope = 'common' | 'site' | 'both'

export type SettingDefinition = {
  key: SettingKey
  group: SettingGroup
  kind: SettingKind
  label: string
  hint: string
  scope: SettingScope
  optional?: true // only with scope 'site'
}

export const RANGE_MAX = 1_000_000
export const PHONE_MAX = 20
export const TEXT_MAX = 60
export const ADDRESS_NAME_MAX = 40
export const ADDRESS_LINE_MAX = 80
export const ADDRESSES_MAX = 12
export const MONEY_MAX = 100_000
export const PERCENT_MAX = 100
export const HOURS_MAX = 72
export const TIMER_MINUTES_MAX = 60
export const FEE_MAX = 500
export const DISCOUNT_MAX = 99
export const SET_TITLE_MAX = 80
export const SET_TEXT_MAX = 200
export const LABEL_MAX = 40
export const COMPOSITION_MAX = 1000
export const LABEL_MARK = '{число}'
export const LABEL_SECTIONS = ['women', 'men', 'unisex', 'mini', 'mini10', 'sets', 'gel250', 'gel30'] as const
export type LabelSection = (typeof LABEL_SECTIONS)[number]
export const LABEL_SECTION_TITLES: Record<LabelSection, string> = {
  women: 'Женские',
  men: 'Мужские',
  unisex: 'Унисекс',
  mini: '5 мл',
  mini10: '10 мл',
  sets: 'Наборы',
  gel250: 'Гель 250 мл',
  gel30: 'Гель 30 мл',
}
export const MENU_FROM_KEYS: Readonly<Record<string, SettingKey>> = {
  women: 'labels.menuWomen',
  men: 'labels.menuMen',
  unisex: 'labels.menuUnisex',
  mini: 'labels.menuMini',
  mini10: 'labels.menuMini10',
}
export const PIXEL_KEYS = ['pixels.meta', 'pixels.tiktok', 'pixels.gtm'] as const
export type PixelKey = (typeof PIXEL_KEYS)[number]

export const SETTINGS: readonly SettingDefinition[] = [
  {
    key: 'home.visitors',
    group: 'home',
    kind: 'range',
    label: 'Зараз на сайті',
    hint: 'Число "сейчас на сайте" под шапкой, на всех страницах сайта. Покупатель видит случайное число из этого диапазона, раз в 10 секунд оно немного меняется.',
    scope: 'site',
    optional: true,
  },
  {
    key: 'home.checkouts',
    group: 'home',
    kind: 'range',
    label: 'Зараз оформлюють',
    hint: 'Число тех, кто "сейчас оформляет заказ", под шапкой, на всех страницах сайта. Покупатель видит случайное число из этого диапазона, раз в 7-10 секунд оно немного меняется.',
    scope: 'site',
    optional: true,
  },
  {
    key: 'card.leftTop',
    group: 'card',
    kind: 'range',
    label: 'Залишилось, топовые',
    hint: 'Число в карточке, сколько штук осталось, у товаров с отметкой "топ". Стартовое число берётся из диапазона, потом уменьшается на 1 раз в 20-30 секунд. С 3 до 2 - через минуту, с 2 до 1 - ещё через 2 минуты, на 1 число останавливается. Две карточки на экране не уменьшаются в одну секунду. Покупатель, который вернулся на сайт, видит то же число, на котором ушёл, время без сайта не считается.',
    scope: 'site',
    optional: true,
  },
  {
    key: 'card.leftRegular',
    group: 'card',
    kind: 'range',
    label: 'Залишилось, остальные',
    hint: 'Число в карточке, сколько штук осталось, у товаров без отметки "топ". Стартовое число берётся из диапазона, потом уменьшается на 1 раз в 20-30 секунд. С 3 до 2 - через минуту, с 2 до 1 - ещё через 2 минуты, на 1 число останавливается. Две карточки на экране не уменьшаются в одну секунду. Покупатель, который вернулся на сайт, видит то же число, на котором ушёл, время без сайта не считается.',
    scope: 'site',
    optional: true,
  },
  {
    key: 'card.orderedTop',
    group: 'card',
    kind: 'range',
    label: 'Замовило, топовые',
    hint: 'Число в карточке, сколько раз заказали, у товаров с отметкой "топ". Стартовое число берётся из диапазона, потом растёт на 1-3 каждые 10-15 секунд, пока страница открыта.',
    scope: 'site',
    optional: true,
  },
  {
    key: 'card.orderedRegular',
    group: 'card',
    kind: 'range',
    label: 'Замовило, остальные',
    hint: 'Число в карточке, сколько раз заказали, у товаров без отметки "топ". Стартовое число берётся из диапазона, потом растёт на 1-3 каждые 10-15 секунд, пока страница открыта.',
    scope: 'site',
    optional: true,
  },
  {
    key: 'card.watchingTop',
    group: 'card',
    kind: 'range',
    label: 'Дивляться, топовые',
    hint: 'Сколько человек "сейчас смотрят" товар с отметкой "топ". Покупатель видит случайное число из диапазона, оно меняется каждые несколько секунд. Показывается только на сайте, у которого задан диапазон.',
    scope: 'site',
    optional: true,
  },
  {
    key: 'card.watchingRegular',
    group: 'card',
    kind: 'range',
    label: 'Дивляться, остальные',
    hint: 'Сколько человек "сейчас смотрят" товар без отметки "топ". Покупатель видит случайное число из диапазона, оно меняется каждые несколько секунд. Показывается только на сайте, у которого задан диапазон.',
    scope: 'site',
    optional: true,
  },
  {
    key: 'contacts.phone1',
    group: 'contacts',
    kind: 'phone',
    label: 'Телефон 1',
    hint: 'Первый номер в подвале сайта. Он же показывается покупателю, когда заказ не удалось оформить.',
    scope: 'common',
  },
  {
    key: 'contacts.phone2',
    group: 'contacts',
    kind: 'optionalPhone',
    label: 'Телефон 2',
    hint: 'Второй номер в подвале и шапке сайта под первым. Общий для всех сайтов, у сайта может быть свой. Если стереть номер и оставить ячейку пустой, второго номера на этом сайте не будет.',
    scope: 'both',
  },
  {
    key: 'contacts.hours',
    group: 'contacts',
    kind: 'text',
    label: 'Часы работы',
    hint: 'Строка с часами работы в подвале сайта, под телефонами. Пишется как есть, например "Пн-Нд 9:00-20:00".',
    scope: 'both',
  },
  {
    key: 'contacts.viber',
    group: 'contacts',
    kind: 'phone',
    label: 'Viber',
    hint: 'Номер Viber. Покупатель видит его на экране, когда заказ не удалось оформить, и может написать по нему.',
    scope: 'common',
  },
  {
    key: 'contacts.addresses',
    group: 'contacts',
    kind: 'addresses',
    label: 'Адреса',
    hint: 'Адреса магазинов в шапке сайта, в том порядке, как они стоят в списке. Пустой список значит, что адресов в шапке нет.',
    scope: 'site',
    optional: true,
  },
  {
    key: 'cart.setPrice',
    group: 'cart',
    kind: 'money',
    label: 'Парфюмерный набор, цена',
    hint: 'Цена парфюмерного набора. Покупатель видит её у галочки набора в корзине, а если отметит набор, она добавится к заказу.',
    scope: 'site',
  },
  {
    key: 'cart.bottleFee',
    group: 'cart',
    kind: 'fee',
    label: 'Флакон, сбор за штуку',
    hint: 'Сколько покупатель платит за флакон, за каждую штуку в заказе. Сумма показывается в корзине отдельной строкой "Флакон".',
    scope: 'common',
  },
  {
    key: 'cart.sprayFee',
    group: 'cart',
    kind: 'fee',
    label: 'Спрей, сбор за штуку',
    hint: 'Сколько покупатель платит за спрей, за каждую штуку в заказе. Сумма показывается в корзине отдельной строкой "Спрей".',
    scope: 'common',
  },
  {
    key: 'cart.packingFee',
    group: 'cart',
    kind: 'fee',
    label: 'Упаковка, сбор за заказ',
    hint: 'Сколько покупатель платит за упаковку. Берётся один раз на весь заказ, а не за каждую штуку, и показывается строкой "Пакування".',
    scope: 'common',
  },
  {
    key: 'cart.fopDiscount',
    group: 'cart',
    kind: 'discount',
    label: 'Скидка при оплате на ФОП, %',
    hint: 'Скидка в процентах, если покупатель соглашается оплатить сразу на ФОП. Считается от всей суммы заказа вместе со сборами и набором, видна у галочки ФОП.',
    scope: 'common',
  },
  {
    key: 'cart.setTitle',
    group: 'cart',
    kind: 'setTitle',
    label: 'Название набора',
    hint: 'Название набора в строке со звёздочкой при подтверждении заказа и в самом заказе. Общее для всех сайтов, у сайта может быть своё (у EMILORA набор гелей).',
    scope: 'both',
  },
  {
    key: 'cart.setText',
    group: 'cart',
    kind: 'setText',
    label: 'Текст набора у галочки',
    hint: 'Короткое описание набора рядом с галочкой в корзине. Общее для всех сайтов, у сайта может быть своё.',
    scope: 'both',
  },
  {
    key: 'cart.fopName',
    group: 'cart',
    kind: 'text',
    label: 'ФОП, получатель',
    hint: 'Имя получателя платежа. Покупатель видит его в окне оплаты на ФОП, это первая строка реквизитов, которые он копирует кнопкой.',
    scope: 'both',
  },
  {
    key: 'cart.fopIban',
    group: 'cart',
    kind: 'iban',
    label: 'ФОП, IBAN',
    hint: 'Счёт, на который покупатель переводит оплату. Можно вводить с пробелами и маленькими буквами, они уберутся сами. Ошибка в одной цифре отправит деньги не туда, поэтому номер проверяется.',
    scope: 'both',
  },
  {
    key: 'cart.fopTaxId',
    group: 'cart',
    kind: 'taxId',
    label: 'ФОП, ІПН / ЄДРПОУ',
    hint: 'Налоговый номер получателя, 10 цифр у ІПН и 8 у ЄДРПОУ. Покупатель видит его рядом со счётом, чтобы сверить получателя.',
    scope: 'both',
  },
  {
    key: 'cart.fopCard',
    group: 'cart',
    kind: 'cardNumber',
    label: 'ФОП, номер карты',
    hint: 'Номер карты, на которую покупатель может перевести оплату вместо счёта. 16 цифр, можно с пробелами. Покупатель видит его группами по четыре цифры.',
    scope: 'both',
  },
  {
    key: 'description.oils',
    group: 'description',
    kind: 'percent',
    label: 'Масла, %',
    hint: 'Процент масел. Показывается значком в карточке товара и подставляется в описания вместо метки {масла}.',
    scope: 'site',
  },
  {
    key: 'description.longevity',
    group: 'description',
    kind: 'hours',
    label: 'Стойкость, часов',
    hint: 'Стойкость в часах. Показывается значком в карточке товара и подставляется в описания вместо метки {стойкость}.',
    scope: 'site',
  },
  {
    key: 'description.shortSections',
    group: 'description',
    kind: 'sections',
    label: 'Короткое описание, разделы',
    hint: 'В каких разделах из описания товара убираются ноты, страна-производитель и масла, а вместо них стоит блок "Склад товару". Группа аромата и "Кому підходить" остаются. Ни одного раздела не выбрано значит, что описание везде полное.',
    scope: 'site',
    optional: true,
  },
  {
    key: 'description.composition',
    group: 'description',
    kind: 'composition',
    label: 'Склад товару',
    hint: 'Текст блока "Склад товару" в коротком описании, до 1000 символов. Одинаковый у всех товаров разделов из поля "Короткое описание, разделы". Пустое поле значит, что блока нет.',
    scope: 'site',
    optional: true,
  },
  {
    key: 'stock.staticSections',
    group: 'description',
    kind: 'sections',
    label: 'Наличие без опенкарта, разделы',
    hint: 'В каких разделах наличие не берётся из опенкарта. Каждый товар такого раздела всегда в наличии, а в корзину его можно положить не больше постоянного числа от 20 до 100, своего у каждого товара. Ни одного раздела не выбрано значит, что всё наличие из опенкарта.',
    scope: 'site',
    optional: true,
  },
  {
    key: 'labels.custom',
    group: 'labels',
    kind: 'label',
    label: 'Свій текст',
    hint: 'Своя надпись в левом верхнем углу фото товара. Любой текст до 40 символов, одинаковый у всех товаров выбранных разделов. Пустое поле значит, что надписи нет. Если в углу уже стоит скидка или "У КОШИКУ", надпись встаёт под ними.',
    scope: 'both',
  },
  {
    key: 'labels.customSections',
    group: 'labels',
    kind: 'sections',
    label: 'Свій текст, разделы',
    hint: 'В каких разделах видна надпись "Свій текст". Ни одного раздела не выбрано значит, что она видна во всех. Раздел "Наборы" есть только у limans.',
    scope: 'both',
  },
  {
    key: 'labels.volume',
    group: 'labels',
    kind: 'label',
    label: "Об'єм",
    hint: 'Надпись в правом верхнем углу фото товара. Метка {число} заменяется объёмом товара в мл, он берётся из артикула, например "{число} мл". Если метки нет, текст одинаковый у всех товаров. Пустое поле значит, что надписи нет. На limans надписи объёма нет.',
    scope: 'both',
  },
  {
    key: 'labels.volumeSections',
    group: 'labels',
    kind: 'sections',
    label: "Об'єм, разделы",
    hint: 'В каких разделах видна надпись "Об\'єм". Ни одного раздела не выбрано значит, что она видна во всех.',
    scope: 'both',
  },
  {
    key: 'labels.longevity',
    group: 'labels',
    kind: 'label',
    label: 'Стійкість',
    hint: 'Надпись внизу слева на фото товара. Метка {число} заменяется стойкостью в часах из раздела "Описание товаров", например "Стійкість {число} год". Если метки нет, текст одинаковый у всех товаров. Пустое поле значит, что надписи нет. У наборов её нет.',
    scope: 'both',
  },
  {
    key: 'labels.longevitySections',
    group: 'labels',
    kind: 'sections',
    label: 'Стійкість, разделы',
    hint: 'В каких разделах видна надпись "Стійкість". Ни одного раздела не выбрано значит, что она видна во всех.',
    scope: 'both',
  },
  {
    key: 'labels.oils',
    group: 'labels',
    kind: 'label',
    label: 'Масла',
    hint: 'Надпись внизу справа на фото товара. Метка {число} заменяется процентом масел из раздела "Описание товаров", например "{число}% масел". Если метки нет, текст одинаковый у всех товаров. Пустое поле значит, что надписи нет. У наборов её нет.',
    scope: 'both',
  },
  {
    key: 'labels.oilsSections',
    group: 'labels',
    kind: 'sections',
    label: 'Масла, разделы',
    hint: 'В каких разделах видна надпись "Масла". Ни одного раздела не выбрано значит, что она видна во всех.',
    scope: 'both',
  },
  {
    key: 'labels.longevityAlt',
    group: 'labels',
    kind: 'label',
    label: 'Стійкість, второй вариант',
    hint: 'Вторая надпись внизу слева на фото товара для других разделов, например у гелей для душа "Стійкість 3 год". Метка {число} не подставляется, текст пишется целиком. Видна только в разделах из поля ниже и стоит вместо надписи "Стійкість".',
    scope: 'site',
    optional: true,
  },
  {
    key: 'labels.longevityAltSections',
    group: 'labels',
    kind: 'sections',
    label: 'Стійкість, второй вариант, разделы',
    hint: 'В каких разделах вместо надписи "Стійкість" стоит её второй вариант. Ни одного раздела не выбрано значит, что второго варианта нет нигде.',
    scope: 'site',
    optional: true,
  },
  {
    key: 'labels.oilsAlt',
    group: 'labels',
    kind: 'label',
    label: 'Масла, второй вариант',
    hint: 'Вторая надпись внизу справа на фото товара для других разделов, например у гелей для душа "Схожість з оригіналом 95%". Метка {число} не подставляется, текст пишется целиком. Видна только в разделах из поля ниже и стоит вместо надписи "Масла".',
    scope: 'site',
    optional: true,
  },
  {
    key: 'labels.oilsAltSections',
    group: 'labels',
    kind: 'sections',
    label: 'Масла, второй вариант, разделы',
    hint: 'В каких разделах вместо надписи "Масла" стоит её второй вариант. Ни одного раздела не выбрано значит, что второго варианта нет нигде.',
    scope: 'site',
    optional: true,
  },
  {
    key: 'labels.menuWomen',
    group: 'labels',
    kind: 'label',
    label: 'Нижнє меню, женские',
    hint: 'Строка "Від ... грн" на плитке "Жіночі" в нижнем меню сайта. Пустое поле значит, что строки на плитке нет.',
    scope: 'site',
    optional: true,
  },
  {
    key: 'labels.menuMen',
    group: 'labels',
    kind: 'label',
    label: 'Нижнє меню, мужские',
    hint: 'Строка "Від ... грн" на плитке "Чоловічі" в нижнем меню сайта. Пустое поле значит, что строки на плитке нет.',
    scope: 'site',
    optional: true,
  },
  {
    key: 'labels.menuUnisex',
    group: 'labels',
    kind: 'label',
    label: 'Нижнє меню, унисекс',
    hint: 'Строка "Від ... грн" на плитке "Унісекс" в нижнем меню сайта. Пустое поле значит, что строки на плитке нет.',
    scope: 'site',
    optional: true,
  },
  {
    key: 'labels.menuMini',
    group: 'labels',
    kind: 'label',
    label: 'Нижнє меню, 5 мл',
    hint: 'Строка "Від ... грн" на плитке "Парфуми 5 мл" в нижнем меню сайта. Пустое поле значит, что строки на плитке нет.',
    scope: 'site',
    optional: true,
  },
  {
    key: 'labels.menuMini10',
    group: 'labels',
    kind: 'label',
    label: 'Нижнє меню, 10 мл',
    hint: 'Строка "Від ... грн" на плитке "Парфуми 10 мл" в нижнем меню сайта. Пустое поле значит, что строки на плитке нет.',
    scope: 'site',
    optional: true,
  },
  {
    key: 'sale.timerMinutes',
    group: 'sale',
    kind: 'minutes',
    label: 'Супер скидка, минут на таймере',
    hint: 'Сколько минут идёт таймер супер скидки. Таймер у каждого посетителя свой, от первого захода в его браузере.',
    scope: 'site',
    optional: true,
  },
  {
    key: 'pixels.meta',
    group: 'pixels',
    kind: 'metaPixels',
    label: 'Пиксели Meta',
    hint: 'Номера пикселей Meta этого сайта, 15 или 16 цифр. Несколько номеров разделяются запятой, пробелом или новой строкой. Пустое поле значит, что пикселей Meta на сайте нет.',
    scope: 'site',
    optional: true,
  },
  {
    key: 'pixels.tiktok',
    group: 'pixels',
    kind: 'tiktokPixels',
    label: 'Пиксели TikTok',
    hint: 'Номера пикселей TikTok этого сайта, 20 знаков: латинские буквы и цифры. Несколько номеров разделяются запятой, пробелом или новой строкой. Пустое поле значит, что пикселей TikTok на сайте нет.',
    scope: 'site',
    optional: true,
  },
  {
    key: 'pixels.gtm',
    group: 'pixels',
    kind: 'gtmContainers',
    label: 'Google Tag Manager',
    hint: 'Номера контейнеров Google Tag Manager этого сайта, GTM- и от 4 до 10 латинских букв и цифр. Несколько номеров разделяются запятой, пробелом или новой строкой. Пустое поле значит, что контейнера на сайте нет.',
    scope: 'site',
    optional: true,
  },
]

const definitions = new Map<string, SettingDefinition>(SETTINGS.map(definition => [definition.key, definition]))

export function isPixelKey(input: string): input is PixelKey {
  return (PIXEL_KEYS as readonly string[]).includes(input)
}

export function isSettingKey(input: string): input is SettingKey {
  return definitions.has(input)
}

export function settingDefinition(key: SettingKey): SettingDefinition {
  return definitions.get(key)!
}

function isWholeNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value)
}

function rangeProblem(value: unknown): SettingProblem | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return 'type'
  }
  const keys = Object.keys(value)
  const { min, max } = value as Record<string, unknown>
  if (
    keys.length !== 2 ||
    !keys.includes('min') ||
    !keys.includes('max') ||
    !isWholeNumber(min) ||
    !isWholeNumber(max)
  ) {
    return 'type'
  }
  if (min < 1 || max < 1) {
    return 'not_positive'
  }
  if (min > RANGE_MAX || max > RANGE_MAX) {
    return 'too_large'
  }
  return min > max ? 'min_above_max' : null
}

const CONTROL = /\p{Cc}/u
const INVISIBLE = /[\p{Cf}\u2028\u2029]/u
const LABEL_INVISIBLE = /(?!\u200D)[\p{Cf}\u2028\u2029]/u
const PHONE_CHARS = /^\+[\d ()-]*$/

function charCount(text: string): number {
  return [...text].length
}

function textShape(value: string, max: number, invisible?: RegExp): SettingProblem | null {
  if (value === '') {
    return 'empty'
  }
  if (charCount(value) > max) {
    return 'too_long'
  }
  return value !== value.trim() || CONTROL.test(value) || invisible?.test(value) ? 'format' : null
}

function phoneProblem(value: unknown, optional: boolean): SettingProblem | null {
  if (typeof value !== 'string') {
    return 'type'
  }
  if (value === '') {
    return optional ? null : 'empty'
  }
  if (charCount(value) > PHONE_MAX) {
    return 'too_long'
  }
  const digits = value.replace(/\D/g, '').length
  return value !== value.trim() || !PHONE_CHARS.test(value) || digits < 10 || digits > 15 ? 'format' : null
}

function boundedProblem(value: unknown, max: number): SettingProblem | null {
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    return 'type'
  }
  if (value < 1) {
    return 'not_positive'
  }
  return value > max ? 'too_large' : null
}

const IBAN_SHAPE = /^UA[0-9]{27}$/
const DIGITS_ONLY = /^[0-9]+$/

function ibanChecksumOk(iban: string): boolean {
  let remainder = 0
  for (const char of iban.slice(4) + iban.slice(0, 4)) {
    const digits = char >= 'A' ? String(char.charCodeAt(0) - 55) : char
    for (const digit of digits) {
      remainder = (remainder * 10 + Number(digit)) % 97
    }
  }
  return remainder === 1
}

function luhnOk(card: string): boolean {
  let sum = 0
  for (let index = 0; index < card.length; index++) {
    let digit = Number(card[card.length - 1 - index])
    if (index % 2 === 1) {
      digit *= 2
      if (digit > 9) {
        digit -= 9
      }
    }
    sum += digit
  }
  return sum % 10 === 0
}

function requisiteProblem(
  value: unknown,
  matches: (text: string) => boolean,
  checksum?: (text: string) => boolean
): SettingProblem | null {
  if (typeof value !== 'string') {
    return 'type'
  }
  if (value === '') {
    return 'empty'
  }
  if (!matches(value)) {
    return 'format'
  }
  return checksum && !checksum(value) ? 'checksum' : null
}

function isAddress(value: unknown): value is Address {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false
  }
  const keys = Object.keys(value)
  const { name, line } = value as Record<string, unknown>
  return (
    keys.length === 2 &&
    keys.includes('name') &&
    keys.includes('line') &&
    typeof name === 'string' &&
    typeof line === 'string'
  )
}

function addressesProblem(value: unknown): SettingProblem | null {
  if (!Array.isArray(value) || !value.every(isAddress)) {
    return 'type'
  }
  if (value.length > ADDRESSES_MAX) {
    return 'too_many'
  }
  for (const address of value) {
    const problem = textShape(address.name, ADDRESS_NAME_MAX) ?? textShape(address.line, ADDRESS_LINE_MAX)
    if (problem) {
      return problem
    }
  }
  return new Set(value.map(address => address.name)).size < value.length ? 'duplicate' : null
}

const META_PIXEL_ID = /^[0-9]{15,16}$/
const TIKTOK_PIXEL_ID = /^[A-Z0-9]{20}$/
const GTM_CONTAINER_ID = /^GTM-[A-Z0-9]{4,10}$/

export function parsePixelIds(key: PixelKey, text: string): string[] {
  const ids = text.split(/[\s,]+/).filter(id => id !== '')
  return key === 'pixels.meta' ? ids : ids.map(id => id.toUpperCase())
}

function pixelsProblem(value: unknown, shape: RegExp): SettingProblem | null {
  if (!Array.isArray(value) || !value.every(id => typeof id === 'string')) {
    return 'type'
  }
  if (!value.every(id => shape.test(id))) {
    return 'format'
  }
  return new Set(value).size < value.length ? 'duplicate' : null
}

function labelProblem(value: unknown): SettingProblem | null {
  if (typeof value !== 'string') {
    return 'type'
  }
  return value === '' ? null : textShape(value, LABEL_MAX, LABEL_INVISIBLE)
}

function sectionsProblem(value: unknown): SettingProblem | null {
  if (!Array.isArray(value) || !value.every(item => typeof item === 'string')) {
    return 'type'
  }
  if (!value.every(item => (LABEL_SECTIONS as readonly string[]).includes(item))) {
    return 'format'
  }
  return new Set(value).size < value.length ? 'duplicate' : null
}

export function settingProblem(key: SettingKey, value: unknown): SettingProblem | null {
  switch (settingDefinition(key).kind) {
    case 'label':
      return labelProblem(value)
    case 'sections':
      return sectionsProblem(value)
    case 'composition':
      return typeof value === 'string' ? (value === '' ? null : textShape(value, COMPOSITION_MAX)) : 'type'
    case 'phone':
      return phoneProblem(value, false)
    case 'optionalPhone':
      return phoneProblem(value, true)
    case 'text':
      return typeof value === 'string' ? textShape(value, TEXT_MAX, INVISIBLE) : 'type'
    case 'addresses':
      return addressesProblem(value)
    case 'metaPixels':
      return pixelsProblem(value, META_PIXEL_ID)
    case 'tiktokPixels':
      return pixelsProblem(value, TIKTOK_PIXEL_ID)
    case 'gtmContainers':
      return pixelsProblem(value, GTM_CONTAINER_ID)
    case 'setTitle':
      return typeof value === 'string' ? textShape(value, SET_TITLE_MAX) : 'type'
    case 'setText':
      return typeof value === 'string' ? textShape(value, SET_TEXT_MAX) : 'type'
    case 'iban':
      return requisiteProblem(value, text => IBAN_SHAPE.test(text), ibanChecksumOk)
    case 'taxId':
      return requisiteProblem(value, text => DIGITS_ONLY.test(text) && (text.length === 8 || text.length === 10))
    case 'cardNumber':
      return requisiteProblem(value, text => DIGITS_ONLY.test(text) && text.length === 16, luhnOk)
    case 'money':
      return boundedProblem(value, MONEY_MAX)
    case 'percent':
      return boundedProblem(value, PERCENT_MAX)
    case 'hours':
      return boundedProblem(value, HOURS_MAX)
    case 'minutes':
      return boundedProblem(value, TIMER_MINUTES_MAX)
    case 'fee':
      return boundedProblem(value, FEE_MAX)
    case 'discount':
      return boundedProblem(value, DISCOUNT_MAX)
    default:
      return rangeProblem(value)
  }
}

type SettingValues = Partial<Record<SettingKey, SettingValue>>

export function resolveSettings(common: SettingValues, own: SettingValues): SettingValues {
  const resolved: SettingValues = {}
  for (const { key, scope } of SETTINGS) {
    const commonValue = Object.hasOwn(common, key) ? common[key] : undefined
    const ownValue = Object.hasOwn(own, key) ? own[key] : undefined
    const value = scope === 'common' ? commonValue : scope === 'site' ? ownValue : (ownValue ?? commonValue)
    if (value !== undefined) {
      resolved[key] = value
    }
  }
  return resolved
}

export function missingSettings(resolved: SettingValues): SettingKey[] {
  return SETTINGS.filter(({ key, optional }) => !optional && !Object.hasOwn(resolved, key)).map(({ key }) => key)
}

export function sectionsText(sections: string[]): string {
  return sections.length === 0
    ? 'все разделы'
    : sections.map(slug => LABEL_SECTION_TITLES[slug as LabelSection]).join(', ')
}

export function formatSettingValue(value: SettingValue, key?: SettingKey): string {
  if (key !== undefined && settingDefinition(key).kind === 'sections') {
    return sectionsText(value as string[])
  }
  if (typeof value === 'number') {
    return String(value)
  }
  if (typeof value === 'string') {
    return value === '' ? 'пусто' : value
  }
  if (Array.isArray(value)) {
    if (value.length === 0) {
      return 'пусто'
    }
    return typeof value[0] === 'string'
      ? (value as string[]).join(', ')
      : (value as Address[]).map(address => `${address.name} - ${address.line}`).join('; ')
  }
  return `${value.min}-${value.max}`
}

export const JOURNAL_INLINE_MAX = 60

export type SettingJournalChange = {
  field: string
  before?: string
  after?: string
  lists?: { before: string[]; after: string[] }
}

function addressChanges(before: Address[], after: Address[]): SettingJournalChange[] {
  const was = new Map(before.map(address => [address.name, address.line]))
  const names = new Set(after.map(address => address.name))
  const changes: SettingJournalChange[] = []
  for (const { name, line } of after) {
    const old = was.get(name)
    if (old === undefined) {
      changes.push({ field: name, after: line })
    } else if (old !== line) {
      changes.push({ field: name, before: old, after: line })
    }
  }
  for (const { name, line } of before) {
    if (!names.has(name)) {
      changes.push({ field: name, before: line })
    }
  }
  const keptBefore = before.filter(address => names.has(address.name))
  const keptAfter = after.filter(address => was.has(address.name))
  if (keptBefore.some((address, index) => address.name !== keptAfter[index]!.name)) {
    changes.push({
      field: 'порядок',
      before: before.map(address => address.name).join(', '),
      after: after.map(address => address.name).join(', '),
    })
  }
  return changes
}

export function settingChangeJournal(
  label: string,
  before: PlainSettingValue,
  after: PlainSettingValue
): { action: string; changes: SettingJournalChange[] } {
  if (Array.isArray(after)) {
    return { action: `Поменял "${label}"`, changes: addressChanges(Array.isArray(before) ? before : [], after) }
  }
  const was = formatSettingValue(before)
  const now = formatSettingValue(after)
  if ([...was].length > JOURNAL_INLINE_MAX || [...now].length > JOURNAL_INLINE_MAX) {
    return { action: `Поменял "${label}"`, changes: [{ field: label, before: was, after: now }] }
  }
  return { action: `Поменял "${label}" с ${was} на ${now}`, changes: [] }
}

export function sectionsChangeJournal(
  label: string,
  before: string[],
  after: string[]
): { action: string; changes: SettingJournalChange[] } {
  return { action: `Поменял "${label}" с ${sectionsText(before)} на ${sectionsText(after)}`, changes: [] }
}

export function pixelChangeJournal(
  label: string,
  before: string[],
  after: string[]
): { action: string; changes: SettingJournalChange[] } | null {
  const kept = new Set(before)
  if (kept.size === after.length && after.every(id => kept.has(id))) {
    return null
  }
  return { action: `Поменял "${label}"`, changes: [{ field: label, lists: { before, after } }] }
}

// count undefined: the label has no number at all, the template is shown as typed
export function cardLabelText(
  template: string,
  sections: string[],
  section: string,
  count?: number | null
): string | null {
  if (template === '' || (sections.length > 0 && !sections.includes(section))) {
    return null
  }
  if (count === undefined || !template.includes(LABEL_MARK)) {
    return template
  }
  return count === null ? null : template.replaceAll(LABEL_MARK, String(count))
}

// the alternative label stands in for the main one in its own sections, an empty list means there is no alternative (DS-ALT)
export function cardLabelWithAlt(
  main: string | null,
  alt: string | undefined,
  altSections: string[] | undefined,
  section: string
): string | null {
  if (alt !== undefined && altSections !== undefined && altSections.includes(section)) {
    return alt === '' ? null : alt
  }
  return main
}
