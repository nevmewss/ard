/**
 * Шлюз заказов и заявок платформы в OpenCart и Telegram.
 *
 * Один скрипт на все сайты. Проект определяется из payload заявки,
 * а не отдельным деплоем на каждый домен.
 *
 * Что делает:
 *   - принимает POST с заявкой (JSON в теле, content-type text/plain);
 *   - присваивает заказу сквозной номер (счётчик свой на каждый проект);
 *   - собирает сообщение в формате, который клиент задал примером №10000;
 *   - шлёт в Telegram, при сетевой ошибке повторяет;
 *   - пересылает заказ в OpenCart вторым каналом, независимо от Telegram;
 *   - раз в сутки по запросу сервера платформы печатает сводку игр кабинета;
 *   - отвечает читаемым JSON, включая присвоенный номер.
 *
 * Чего сознательно НЕТ (разбор - gateway/apps-script/reference/README.md):
 *   - doOptions: у ContentService.TextOutput нет setHeader, и Apps Script
 *     не маршрутизирует OPTIONS вообще;
 *   - прокси Новой Пошты: сайт ходит в api.novaposhta.ua напрямую;
 *   - выдачи номера отдельным GET-запросом: номера прогорали на брошенных формах;
 *   - honeypot по полям website/email: поле на сайте называется contact_url,
 *     а прежняя проверка молча выбрасывала живые заявки, заполненные автозаполнителем.
 *
 * Секреты - свойства скрипта. На VPS это переменные окружения из /opt/sixnine/gateway/gateway.env
 * (platform.js шлюза), в Apps Script - Project Settings -> Script Properties.
 * Плюс PARTNER_* (второй бот для заявок) и GATEWAY_SHARED_SECRET (server.js шлюза).
 *   TELEGRAM_BOT_TOKEN              - обязательный
 *   TELEGRAM_CHAT_ID                - обязательный, ID группы лидов
 *   TELEGRAM_CHAT_ID_TEST           - необязательный, куда уходят заявки с env:"test"
 *   TELEGRAM_CHAT_ID_<ПРОЕКТ>       - необязательный, своя группа под проект
 *   TELEGRAM_THREAD_ID              - необязательный, топик в супергруппе
 *   TELEGRAM_THREAD_ID_<ПРОЕКТ>     - необязательный, свой топик под проект
 *   TELEGRAM_THREAD_ID_TEST         - необязательный, топик в TELEGRAM_CHAT_ID_TEST
 *   LUX_PARFUM_ORDER_NUMBER         - счётчик заказов люкса
 *   TOP_PARFUM_ORDER_NUMBER         - счётчик заказов топа
 *   PARFUMER_1_ORDER_NUMBER         - счётчик заказов копии PARFUMER №1
 *   OPENCART_ORDER_URL              - эндпоинт приёма заказов OpenCart
 *   OPENCART_TOKEN                  - ключ к нему, уходит заголовком Authorization
 *   OPENCART_ENABLED                - рубильник пересылки, включает только 'on'
 *   OPENCART_ENABLED_<ПРОЕКТ>       - необязательный, рубильник на один сайт;
 *                                     задан - он и решает, общий не смотрим
 *
 * Отчёт по играм кабинета приходит от сервера платформы (`type: "cabinet-games"`),
 * по своему расписанию; триггеров времени и счётчиков игр в шлюзе нет.
 */

/**
 * Нижняя граница нумерации: заказ никогда не получит номер меньше этого плюс один.
 * Страховка на случай, если свойство со счётчиком потеряется или окажется пустым.
 *
 * 10030 - согласовано с клиентом 02.09. Он же решил нумерацию не сбрасывать:
 * «не надо сбрасывать ничего, тесты и так все равно будем делать» (17:55).
 * Дыра в нумерации допустима, повтор номера - нет.
 */
var ORDER_NUMBER_FLOOR = 10030;

/** Сколько ждём блокировку счётчика, мс. */
var LOCK_TIMEOUT_MS = 20000;

/** Сколько попыток отправки в Telegram делаем. */
var SEND_ATTEMPTS = 3;

/** Сколько помним transaction_id, чтобы повтор не создал второй заказ, сек. */
var DEDUPE_TTL_SEC = 21600;

/** Сколько попыток отправки в OpenCart. */
var OPENCART_ATTEMPTS = 3;

/**
 * Приставка запасного номера. Ставится, когда заказ в OpenCart создать не вышло
 * и номер выдал наш счётчик. Менеджер по ней сразу видит: в CRM такого заказа нет.
 */
var FALLBACK_PREFIX = 'T-';

/**
 * Доплаты, как их считает витрина.
 * Флакон и спрей берутся за каждую единицу товара, пакування один раз на заказ.
 * Если ставки на витрине поменяют, суммы разойдутся с value и заказ уйдёт
 * без options, а расхождение попадёт в комментарий - см. buildFees_.
 */
var FEE_BOTTLE = 11;
var FEE_SPRAY = 11;
var FEE_PACKING = 23;
/* Цена набора берётся из самой заявки, а это значение - запасное, на случай
   если витрина её не прислала. Держать её здесь числом нельзя: 12.09.2026
   клиент назвал РАЗНЫЕ цены для двух сайтов (люкс 129, топ 136), и одна
   константа на оба означала бы, что заказ с набором уходит в опенкарт
   без единой доплаты - сверка итога не сошлась бы. */
var PREMIUM_SET_PRICE_FALLBACK = 116;

/** Код набора в ecommerceItems витрины. В каталоге OpenCart такого товара нет. */
var PREMIUM_SET_ID = 'PREMIUM-SET';

/* Приз барабана с копии PARFUMER №1 - флакон за 1 грн, аромат подбирает склад.
   Витрина шлёт его позицией `WHEEL-PRIZE-5ML` или `WHEEL-PRIZE-10ML`, объём
   берётся только из кода, отдельного поля нет. В каталоге OpenCart такого
   товара нет, поэтому позицией он не уходит, а уходит строкой в options.
   Люкс и топ такого кода не шлют. */
var WHEEL_PRIZE_RE = /^WHEEL-PRIZE-(\d+)ML$/;

/* Подарок личного кабинета - флакон за 1 грн раз в месяц. Устроен как приз
   барабана: позицией не идёт, в штуки не входит, цена уходит в options как
   `wheel_prize`. Объёмов ровно три, любой другой `CABINET-GIFT-...` - обычный
   неизвестный товар. */
var CABINET_GIFT_RE = /^CABINET-GIFT-(5|10|100)ML$/;

/* Подарок пуша и выпавший приз барабана пуша - тоже флакон за 1 грн, устроен
   как подарок кабинета: позицией не идёт, в штуки не входит, цена уходит в
   options как `wheel_prize`. Платформа кладёт в заказ либо его, либо подарок
   кабинета, обоих сразу не бывает. Блок "Пуш: ..." берётся из поля `push`. */
var PUSH_GIFT_RE = /^PUSH-GIFT-(5|10|100)ML$/;

/* Бесплатный сертификат LOTOS за 0 грн. Витрина шлёт его позицией с этим кодом.
   В каталоге OpenCart такого товара нет, поэтому позицией он не уходит и в
   штуки не входит: иначе за него добавились бы флакон и спрей, и сумма не сошлась бы. */
var LOTOS_CERT_ID = 'LOTOS-CERT-600';

/**
 * Известные проекты. Ключ - домен без www.
 * name    - как проект называется в сообщении;
 * key     - основа имён свойств проекта (чат, рубильник опенкарта),
 *           если отличается от name - после переименования данные остаются под старым;
 * counter - имя свойства со счётчиком заказов;
 * opencartDefaultOff - пока свой рубильник проекта не задан, пересылка
 *           в OpenCart выключена, общий OPENCART_ENABLED не смотрим.
 */
var PROJECTS = [
  {
    name: 'LUX-PARFUM',
    counter: 'LUX_PARFUM_ORDER_NUMBER',
    source: 'Lux-Parfum',
    hosts: ['lux-parfum.shop'],
    aliases: ['LUX-PARFUM', 'LUX PARFUM', 'LUXPARFUM']
  },
  {
    name: 'TOP-PARFUM',
    counter: 'TOP_PARFUM_ORDER_NUMBER',
    source: 'Top-Parfum',
    hosts: ['top-parfum.shop'],
    aliases: ['TOP-PARFUM', 'TOP PARFUM', 'TOPPARFUM']
  },
  /* Копия топа, домен parfumer.shop (клиент назвал 15.09). Пересылку в опенкарт
     включили 15.09, поэтому
     opencartDefaultOff снят: копия идёт за общим OPENCART_ENABLED, как люкс и топ.
     Выключить её одну можно свойством OPENCART_ENABLED_PARFUMER_1. */
  {
    name: 'PARFUMER-1',
    counter: 'PARFUMER_1_ORDER_NUMBER',
    source: 'Parfumer-1',
    hosts: ['parfumer.shop'],
    aliases: ['PARFUMER-1', 'PARFUMER №1', 'PARFUMER 1']
  },
  {
    name: 'BEAUTY-PARFUM',
    counter: 'BEAUTY_PARFUM_ORDER_NUMBER',
    source: 'Beauty-Parfum',
    hosts: ['beauty-parfum.shop'],
    aliases: ['BEAUTY-PARFUM', 'BEAUTY PARFUM', 'BEAUTYPARFUM']
  },
  /* Бывшая GANDELLA, 28.09 сайт переехал на best-parfum.shop и сменил название
     (клиент `#724983`, `#725002`). Счётчик и ключ прежние: номера заказов идут
     дальше, свойства в базе шлюза записаны под GANDELLA. */
  {
    name: 'BEST-PARFUM',
    key: 'GANDELLA',
    counter: 'GANDELLA_ORDER_NUMBER',
    source: 'Best-Parfum',
    hosts: ['best-parfum.shop', 'gandella.shop'],
    aliases: ['BEST-PARFUM', 'BEST PARFUM', 'BESTPARFUM', 'GANDELLA']
  },
  /* Копия beauty с другим оформлением (клиент 05.10, `#726010`, `#726028`).
     С 06.10 живёт на one-parfums.shop. */
  {
    name: 'ONE-PARFUM',
    counter: 'ONE_PARFUM_ORDER_NUMBER',
    source: 'One-Parfum',
    hosts: ['one-parfums.shop'],
    aliases: ['ONE-PARFUM', 'ONE PARFUM', 'ONEPARFUM']
  },
  /* Копия best-parfum с другим оформлением (клиент 05.10, `#726063`).
     С 07.10 живёт на aroma-parfum.shop. */
  {
    name: 'AROMA-PARFUM',
    counter: 'AROMA_PARFUM_ORDER_NUMBER',
    source: 'Aroma-Parfum',
    hosts: ['aroma-parfum.shop'],
    aliases: ['AROMA-PARFUM', 'AROMA PARFUM', 'AROMAPARFUM']
  },
  /* Копия aroma-parfum с другим оформлением (клиент, тест-стенд 1), домен
     aromateka.shop. Свой счётчик номеров. */
  {
    name: 'AROMATEKA',
    counter: 'AROMATEKA_ORDER_NUMBER',
    source: 'Aromateka',
    hosts: ['aromateka.shop'],
    aliases: ['AROMATEKA']
  },
  /* Копия aroma-parfum с другим оформлением (клиент, тест-стенд 2), домен
     frensis.shop. Свой счётчик номеров. */
  {
    name: 'FRENSIS',
    counter: 'FRENSIS_ORDER_NUMBER',
    source: 'Frensis',
    hosts: ['frensis.shop'],
    aliases: ['FRENSIS']
  },
  /* Копия frensis с оформлением макета клиента (тест-стенд 1), домен
     stella-parfum.shop, с 04.12 evelin-g.shop. Свой счётчик номеров. С 04.12 витрина называется
     EVELIN и продаёт ещё гели для душа, как EMILORA: гелей в опенкарте нет. */
  {
    name: 'STELLA',
    counter: 'STELLA_ORDER_NUMBER',
    source: 'EVELIN',
    hosts: ['evelin-g.shop', 'stella-parfum.shop'],
    aliases: ['STELLA', 'EVELIN']
  },
  /* Копия frensis с оформлением limans.shop (перенос 13.11). Своя шапка
     в группе заказов, свой счётчик номеров, в OpenCart источник "Limans".
     Группа заказов общая. */
  {
    name: 'LIMANS',
    counter: 'LIMANS_ORDER_NUMBER',
    source: 'Limans',
    hosts: ['limans.shop'],
    aliases: ['LIMANS']
  },
  /* Копия parfumer под гели для душа (28.11), домен emilora.shop (клиент 28.11).
     Пересылка в опенкарт идёт
     за общим OPENCART_ENABLED, как у PARFUMER-1; выключить одну копию -
     свойство OPENCART_ENABLED_PARFUMER_GEL. Артикулов гелей G<номер> и
     G0<номер> в опенкарте на время теста нет (28.11): такие позиции опенкарт
     отклоняет, шлюз шлёт заказ без них, менеджер видит их в комментарии,
     а заказ из одних гелей приходит предупреждением "оформіть вручну". */
  {
    name: 'PARFUMER-GEL',
    counter: 'PARFUMER_GEL_ORDER_NUMBER',
    source: 'EMILORA',
    hosts: ['emilora.shop'],
    aliases: ['PARFUMER-GEL', 'PARFUMER GEL', 'EMILORA']
  }
];

/** Метки, которые печатаем отдельным блоком. */
var UTM_FIELDS = [
  { key: 'utm_source', label: 'UTM Source' },
  { key: 'utm_medium', label: 'UTM Medium' },
  { key: 'utm_campaign', label: 'UTM Campaign' },
  { key: 'utm_content', label: 'UTM Content' },
  { key: 'utm_term', label: 'UTM Term' }
];

/* Прямой заход - у них колонка `referer` не пустая, а со словом `missing`:
   так её заполняет сам опенкарт для заказов с лиманса. Видно на скриншоте
   клиента 07.09 (#720684), где рядом с `www.limans.shop` стоит `missing`.
   Пишем то же слово, чтобы наши строки читались наравне с их. */
var REFERER_DIRECT = 'missing';

/* Слово клиента для заказа без единого следа рекламы (`#726133`, `#726134`). */
var UTM_SOURCE_DIRECT = 'PRYAMO';

/** Идентификаторы клика. Печатаем только если пришли. */
var CLICK_ID_FIELDS = [
  { key: 'gclid', label: 'Google Click ID' },
  { key: 'fbclid', label: 'Facebook Click ID' },
  { key: 'ttclid', label: 'TikTok Click ID' }
];

/**
 * Заявка с `env: "test"` не должна попасть в группу лидов клиента ни при каких
 * обстоятельствах. Такие уходят в TELEGRAM_CHAT_ID_TEST и считаются отдельным
 * счётчиком, чтобы проверка задеплоенного скрипта не жгла боевые номера.
 *
 * Свойство не задано - заявка отклоняется. Тихо свалиться в боевой чат нельзя.
 * Настоящий покупатель этого поля не шлёт: сайт его не формирует.
 */
function isTestLead_(data) {
  return text_(data.env).toLowerCase() === 'test';
}

/* ------------------------------------------------------------------ */
/* Точки входа                                                         */
/* ------------------------------------------------------------------ */

/**
 * Проверка живости. Ничего не меняет и ничего не выдаёт наружу,
 * кроме факта, что деплой на месте.
 */
/* ⚠️ `version` - это отметка РАЗВЁРНУТОЙ версии, а не номер файла. Поднимать
   её надо в том же коммите, что и правку, ради которой шлюз передеплоивают.
   Иначе по `doGet` нельзя ответить на единственный важный вопрос: доехала
   ли правка до боевого. Ровно на это напоролись 10.09 - витрины уже слали
   фамилию отдельным полем, а понять, умеет ли шлюз её принять, было нечем.

   4 - имя и фамилия разными полями, `displayName_` склеивает их для телеграма
       (10.09), и рубильник опенкарта свой на каждый проект.
   5 - формы обратной связи дублируются в чужую группу клиента, их ботом
       и их форматом (11.09). Заказы не дублируются.
   6 - у дубля свой тестовый чат, `PARTNER_CHAT_ID_TEST`, и служебная шапка
       люкса не попадает в `enquiry` (11.09).
   7 - шлюз отдаёт наружу причину, по которой дубль не ушёл (11.09).
   8 - в причине есть и текст отказа телеграма, а не только код (11.09).
   9 - формы обратной связи ПЕРЕНОСЯТСЯ в группу клиента, а не дублируются;
       в нашу группу они кладутся только если к клиенту не дошло (11.09).
  10 - пробный заказ не доходит до боевой базы опенкарта, и проба не уходит
       в чужую группу, если тестовый чат совпал с боевым (11.09).
  11 - пробный заказ отдаёт состояние рубильника опенкарта: проверка закрытия
       дня иначе перестала бы работать (11.09).
  12 - тема вопроса из подвала доезжает до менеджера. Кнопки "Доставка та
       оплата" и "Умови повернення" открывают ту же форму и кладут тему
       в `subject`, а в сообщении её не было ни в одном из двух форматов
       (11.09).
  13 - цена премиального набора берётся из заявки, а не из константы шлюза.
       Клиент 12.09 назвал разные цены для двух сайтов, и одна константа
       означала бы, что заказ с набором уходит в опенкарт без единой
       доплаты: сверка итога не сходилась, и options не отправлялись.
  14 - копия PARFUMER №1. Приз барабана `WHEEL-PRIZE-<n>ML` в опенкарт
       позицией не идёт, уходит в options как `wheel_prize` и печатается
       менеджеру своей строкой. Тема `message` печатается, как у `callback`.
       Проект PARFUMER-1 заведён с опенкартом, выключенным до тех пор, пока
       не задан его собственный рубильник (13.09, выкат вместе с запуском).
  15 - у PARFUMER-1 появился домен parfumer.shop: менеджер видит его в строке
       `site:`, как у люкса и топа.
  16 - заказы PARFUMER-1 уходят в опенкарт с source `Parfumer-1`: копия больше
       не выключена по умолчанию и идёт за общим рубильником.
  17 - крутки барабана считаются (`type: "wheel"`), а раз в сутки сразу после
       полуночи по Киеву в группу лидов уходит сводка за прошедший день -
       сколько крутили и какие призы. Нулевой день тоже уходит: клиент 16.09
       (`#722281`) - "даже если его никто не крутил, оно должно показать 0".
       Сами крутки в телеграм не идут, их десятки в час.
  18 - сводку барабана можно показать клиенту не дожидаясь полуночи:
       `adminSendWheelReportToday` шлёт её за текущий день, с временем в шапке,
       и счётчики не трогает - ночная сводка отчитается за полные сутки.
       Тем же выкатом в `appsscript.json` добавлено разрешение
       `script.scriptapp`: без него установка триггера падала в редакторе.
  19 - сводка барабана по-украински. В группе клиента всё украинское - и бот
       лиманса, и наши формы обратной связи, - а русский текст читался бы там
       чужим (16.09). Заодно строка
       `site:` встала последней, как в остальных наших сообщениях туда.
  20 - служебный комментарий в опенкарт короче, дословно по клиенту 17.09
       (`#722384`, `#722403`): "Системный комментарий: Приз 5 мл за 1 грн."
       Заказ с призом растягивал карточку заказа в опенкарте.
  21 - строка приза в телеграме без слова "барабан": тот же подарок за 1 грн
       с 17.09 даёт игра "Зупини вогник" на топе (`#722398`), позиция та же,
       `WHEEL-PRIZE-<n>ML`.
  22 - скидка ФОП в опенкарт не уходит (клиент 18.09, `#722660`, `#722668`):
       заказ приходит полной суммой без `fop_discount`, менеджер подтверждает
       скидку своей кнопкой после оплаты. В служебном комментарии - что выбран
       ФОП и какая сумма показана покупателю; в телеграме строка "Без знижки".
  23 - скриншот оплаты на ФОП: поле `paymentScreenshot` витрины уходит в опенкарт
       полем `payment_screenshot` (добавил их программист 18.09), в телеграме
       строка "Скріншот оплати: доданий". Набор по умолчанию 116 грн.
       Признак ФОП полем `fop: true` в корне - значок F у них теперь по нему.
  24 - пометки про ФОП в комментарии заказа нет (клиент 18.09, `#722721`):
       комментарий только про приз и про расхождения.
  25 - сводка одна на все сайты и называется «Ігри», а не «Барабан». Игра есть
       теперь у каждого проекта (`game` в `PROJECTS`): слот на люксе, «Зупини
       вогник» на топе, барабан на копии, - и витрины люкса и топа тоже шлют
       `type: "wheel"`. Блок на сайт называет свою игру и свой домен, строки
       `site:` в конце больше нет, «Всього прокрутів» стало «Всього ігор»
       («Зупини вогник» не крутят). Строка приза печатается только та, что игра
       выдаёт: 10 мл сегодня не выпадает ни у кого. Игра засчитывается только
       опознанному отправителю: запасной `PROJECTS[0]` остался у заявок, а к
       счётчику, который уходит клиенту числом, чужой POST не допускается.
  26 - проект BEAUTY-PARFUM для сайта на платформе limans-shops, без игры
       до запуска (24.09).
  27 - запуск beauty 24.09: игра «Знайди флакон» в сводке, и тестовый заказ
       не закрывает боевой с тем же transaction_id - у ключа повтора своя
       метка test.
  28 - проект GANDELLA для второго сайта на платформе limans-shops (27.09),
       игра «Безкоштовні призи та подарунки» в сводке.
  29 - сводка игр: вместо «Флакон 5 мл» строка «З них замовили» - заказы
       с призом игры за сутки (клиент 26.09, `#724546`-`#724549`).
  30 - из `game` в `PROJECTS` убрано поле `prizes`, после 29 его никто
       не читал.
  31 - сайт GANDELLA переехал на best-parfum.shop (клиент 28.09, `#724983`,
       `#724996`), новый домен первым в `hosts` - его видит менеджер
       в строке `site:`.
  32 - проект переименован в BEST-PARFUM, источник Best-Parfum; поле `key`
       держит прежние имена свойств GANDELLA_*, алиас GANDELLA оставлен.
  33 - ставки доплат из тела заказа: `bottleFee`, `sprayFee`, `packingFee`
       платформы, когда все три целые от 1, иначе свои 11, 11 и 23 (заказы
       Tilda полей не шлют).
  34 - проект ONE-PARFUM для копии beauty на платформе limans-shops (05.10),
       без игры до запуска.
  35 - ONE-PARFUM запущен на one-parfums.shop (06.10): домен в `hosts`, игра
       «Стрибок за призом» в сводке игр.
  36 - AROMA-PARFUM, копия best-parfum, запущен на aroma-parfum.shop (07.10):
       запись в `PROJECTS`, игра "Лабіринт призів" в сводке игр.
  38 - AROMATEKA, копия aroma-parfum, запущен на aromateka.shop: запись
       в `PROJECTS`, игра "Барабан призів" в сводке игр.
  39 - сертификат коротким блоком комментария заказа в опенкарте.
  40 - FRENSIS, копия aroma-parfum, запущен на frensis.shop: запись
       в `PROJECTS`, игра "Бомби з літака" в сводке игр.
  41 - повтор заказа получает ответ первой отправки целиком, с итогом OpenCart
       (ночь 21.10, "Неизвестно" в админке).
  42 - STELLA, копия frensis, запущен на stella-parfum.shop: запись
       в `PROJECTS`, игра "Бомби з літака" в сводке игр.
  43 - у STELLA своя игра "Сузір'я" вместо бомб, имя в сводке игр (24.10).
  44 - заказ без единого следа рекламы уходит в OpenCart с UTM Source "PRYAMO"
       (27.10, просьба клиента `#726134`).
  45 - подарок личного кабинета `CABINET-GIFT-<5|10|100>ML`: как приз барабана
       уходит в options `wheel_prize`, в комментарии свой блок "Личный кабинет",
       счётчик игр не трогает; вместе с призом барабана остаётся только подарок (02.11).
  46 - отчёт по играм кабинета (`type: "cabinet-games"`, числа считает сервер
       платформы, текст собирает шлюз). Счётчики игр главной, их суточная
       сводка и триггер сняты, `type: "wheel"` принимается и не считается (04.11).
  47 - заявка `type: "payment"` (кнопка "Повідомити про оплату" на limans,
       только имя и телефон): своя шапка в нашем формате и в группе клиента,
       переносится туда, как обратная связь (13.11).
  48 - проект LIMANS для limans.shop (свой счётчик номеров, источник "Limans"),
       позиция заказа с `fee_free: true` (набор) не берёт флакон и спрей,
       упаковка остаётся один раз на заказ; доставка курьером
       (`shipping.type: "courier"`, улица, код улицы НП, дом, квартира) уходит
       в OpenCart и в сообщение своей строкой (13.11).
  49 - подарок пуша `PUSH-GIFT-<5|10|100>ML`: как подарок кабинета уходит в
       options `wheel_prize`, вне товаров и штук; поле `push` ("скидка 20%",
       "5 мл подарок", "бесплатная доставка", "барабан, 10 мл подарок") уходит
       блоком "Пуш: ..." в комментарий OpenCart рядом с "Личный кабинет" и
       строкой "📲 Пуш: ..." в телеграм. Цены строк у заказа со скидкой пуша
       уже со скидкой, шлюз их не пересчитывает (14.11).
  50 - заявка LIMANS "Заміна аромату" (кнопка "Залишити повідомлення") кроме
       группы клиента уходит в OpenCart "Продажі → Повідомлення": адрес заказов
       с `/message` вместо `/create`, тот же ключ и рубильник (20.11, `#735207`).
  51 - у той же заявки поле текста (22.11, `#735614`): текст покупателя идёт
       строкой "📝 Повідомлення" в нашу группу, в `enquiry:` группы клиента под
       темой и в OpenCart темой "Заміна аромату: <текст>" - у адреса сообщений
       своего поля для текста нет. Без текста всё как в 50.
  52 - проект PARFUMER-GEL, копия parfumer под гели для душа (28.11).
  53 - источник заказов PARFUMER-GEL в OpenCart - "EMILORA" (клиент 29.11).
  54 - проект STELLA-GEL (EVELIN), копия stella под гели, источник "EVELIN" (04.12).
  55 - проекта STELLA-GEL больше нет: EVELIN стал сайтом stella, проект STELLA (04.12).
  56 - домен STELLA (EVELIN) - evelin-g.shop, прежний stella-parfum.shop вторым в hosts (04.12).
  57 - подарков пуша в заказе может быть несколько: строки `PUSH-GIFT-<n>ML` со штуками,
       `wheel_prize` - цена всех флаконов вместе, 2 × 5 мл и 100 мл дают 3 (08.12).
  58 - источник заказов STELLA (EVELIN) в OpenCart - "EVELIN", прежние заказы остались под "Stella" (09.12). */
function doGet() {
  return json_({
    ok: true,
    service: 'parfum lead gateway',
    version: 58
  });
}

/**
 * Приём заявки.
 *
 * Возвращает JSON. Сайт сейчас шлёт через sendBeacon и ответ не читает,
 * но ответ осмысленный - это то, на что переключится отправка,
 * когда будем чинить фальшивое «Дякуємо» и показ настоящего номера.
 */
function doPost(e) {
  var data;

  try {
    data = parsePayload_(e);
  } catch (error) {
    return json_({ ok: false, error: 'bad payload: ' + error });
  }

  try {
    var type = text_(data.type).toLowerCase() || 'lead';
    var isTest = isTestLead_(data);

    /* Старые страницы игр главной ещё шлют `wheel`: принимаем и не считаем. */
    if (type === 'wheel') {
      return handleWheel_();
    }

    /* Отчёт кабинета по играм. Не заявка: проекта и своего счётчика у него нет,
       числа приходят готовыми от сервера платформы. */
    if (type === 'cabinet-games') {
      return handleCabinetGames_(data, isTest);
    }

    var project = resolveProject_(data);
    var config = readConfig_();

    if (type === 'order') {
      return handleOrder_(data, project, config, isTest);
    }

    /* ⛔ Формы обратной связи ПЕРЕНОСЯТСЯ в группу клиента, а не дублируются.
       Клиент 10.09 (`#721179`) дословно - "чтобы текущие заявки такого же рода
       падали НЕ В НАШУ Телеграм, а уже в Лимансовскую, существующую, чтобы было
       удобно". Наша группа для них лишняя, там их никто не читает.

       ⚠️ Требование двойной доставки от 01.09 к этому не относится: оно про
       ЗАКАЗЫ, и заказы как шли в нашу группу, так и идут.

       Запасной путь остаётся: не дошло к ним - кладём себе. Потерять заявку
       страшнее, чем прислать лишнюю. */
    var partner = { sent: false, reason: 'не тот тип' };
    var перенос = (type === 'callback' || type === 'message' || type === 'payment');

    if (перенос) {
      partner = sendToPartner_(buildPartnerMessage_(data, project, type), config, isTest);
    }

    if (!перенос || !partner.sent) {
      var message = buildMessage_(data, { project: project, orderNumber: '', isTest: isTest });
      sendToTelegram_(message, project, config, isTest);
    }

    var crm = type === 'callback' ? sendMessageToOpenCart_(data, project, config, isTest) : null;

    /* Причину неотправки отдаём наружу намеренно. Без неё "дубль не ушёл"
       неотличимо от "рубильник выключен", "чата нет" и "токена нет", а свойства
       скрипта снаружи не прочитать. 11.09 на этом потеряли полчаса: проба
       не доходила, и почему - было нечем узнать. */
    return json_({
      ok: true,
      type: type,
      test: isTest || undefined,
      partner: partner.sent || undefined,
      partnerReason: partner.sent ? undefined : partner.reason,
      opencart: crm && crm.ok || undefined,
      opencartReason: crm && !crm.ok ? (crm.reason || crm.error) : undefined
    });
  } catch (error) {
    console.error(error);
    return json_({ ok: false, error: String(error && error.message || error) });
  }
}

/* ------------------------------------------------------------------ */
/* Заказ: номер, защита от повтора, отправка                           */
/* ------------------------------------------------------------------ */

/**
 * Заказ отличается от прочих заявок тем, что ему присваивается номер.
 *
 * Номер покупателю показывает OpenCart: сначала создаём там заказ, его `order_id`
 * печатаем в Telegram и возвращаем витрине, а она ставит его на страницу «Дякую».
 * Так номер у покупателя, у менеджера и в CRM один и тот же, и он сквозной по всем
 * сайтам, потому что выдаёт его одна система. Требование клиента 04.09, 16:33:
 * «клиент по факту увидит номер заказа у себя один при заказе».
 *
 * Не получилось создать заказ в OpenCart - номер выдаёт наш счётчик и получает
 * приставку `T-`. Заявка при этом не теряется: Telegram её получает как обычно,
 * а приставка говорит менеджеру, что в лимансе этого заказа нет.
 */
function handleOrder_(data, project, config, isTest) {
  var cache = tryCache_();
  var dedupeKey = data.transaction_id
    ? 'lead:' + (isTest ? 'test:' : '') + text_(data.transaction_id)
    : '';

  if (cache && dedupeKey) {
    var seen = cache.get(dedupeKey);
    if (seen) {
      return json_(duplicateAnswer_(seen));
    }
  }

  var counter = counterFor_(project, isTest);

  /* Свой номер нужен независимо от OpenCart: он уходит в запрос как order_number
     и служит им ключом дедупликации, а нам - запасным номером. */
  var tildaNumber = nextOrderNumber_(counter);

  /* Метку о повторе ставим ДО обращения к OpenCart. Витрина ждёт ответ 15 секунд
     и, не дождавшись, досылает ту же заявку через sendBeacon. Без метки досыл получит
     свой номер и создаст второй заказ, а их дедупликация по source + order_number
     такую пару не поймает - номера разные. Если в итоге не выйдет ничего, метку снимем. */
  if (cache && dedupeKey) {
    cache.put(dedupeKey, String(tildaNumber), DEDUPE_TTL_SEC);
  }

  var opencart = forwardToOpenCart_(data, project, tildaNumber, isTest, config);
  var orderNumber = orderNumberToShow_(opencart, tildaNumber);

  if (cache && dedupeKey) {
    cache.put(dedupeKey, orderNumber, DEDUPE_TTL_SEC);
  }

  /* Каналы независимы: падение одного не отменяет заказ, номер откатывается,
     только если не принял ни один. */
  var telegram = { ok: false, error: '' };

  try {
    var message = buildMessage_(data, {
      project: project,
      orderNumber: orderNumber,
      isTest: isTest
    });
    sendToTelegram_(message, project, config, isTest);
    telegram.ok = true;
  } catch (error) {
    telegram.error = String(error && error.message || error);
    console.error('Заказ ' + project.name + ' ' + orderNumber + ': Telegram не принял заявку: ' + telegram.error);
  }

  if (!telegram.ok && !opencart.ok) {
    rollbackOrderNumber_(counter, tildaNumber);

    if (cache && dedupeKey && cache.remove) {
      cache.remove(dedupeKey);
    }

    return json_({
      ok: false,
      type: 'order',
      error: telegram.error || 'заявку не принял ни один канал'
    });
  }

  if (telegram.ok && !opencart.ok && !opencart.skipped) {
    warnOpenCartFailed_(orderNumber, opencart, project, config, isTest);
  }

  var answer = {
    ok: true,
    type: 'order',
    orderNumber: orderNumber,
    tildaNumber: tildaNumber,
    telegram: telegram.ok ? undefined : false,
    opencart: opencart,
    test: isTest || undefined
  };

  if (cache && dedupeKey) {
    cache.put(dedupeKey, JSON.stringify(answer), DEDUPE_TTL_SEC);
  }

  return json_(answer);
}

/**
 * Ответ на повтор заявки - ответ первой отправки целиком, с пометкой дубля.
 *
 * Платформа досылает заказ, когда не дождалась первого ответа (ночь 21.10: Телеграм
 * держал шлюз больше минуты). Без итога OpenCart в ответе ей нечего записать,
 * и в админке у заказа остаётся "Неизвестно". Пока первая отправка ещё идёт,
 * в кэше лежит голый номер - тогда отвечаем одним номером, как раньше.
 */
function duplicateAnswer_(seen) {
  var first = null;

  try {
    first = JSON.parse(seen);
  } catch (error) {
    first = null;
  }

  if (!first || typeof first !== 'object') {
    return { ok: true, type: 'order', duplicate: true, orderNumber: seen };
  }

  first.duplicate = true;
  return first;
}

/**
 * Какой номер увидит покупатель.
 *
 * Заказ создан в OpenCart - его номер, один на все сайты. Пересылку не делали вовсе
 * (рубильник выключен, ключи не заданы, в заявке нет позиций) - обычный наш номер:
 * приставка означала бы поломку там, где интеграции просто нет. И только когда
 * пересылку пробовали и она не удалась - приставка `T-`: заказа в CRM нет, а должен был.
 */
function orderNumberToShow_(opencart, tildaNumber) {
  if (opencart.ok && opencart.orderId) {
    return String(opencart.orderId);
  }

  if (opencart.skipped) {
    return String(tildaNumber);
  }

  return FALLBACK_PREFIX + tildaNumber;
}

/**
 * Пересылка заказа в OpenCart со всей обработкой отказов.
 *
 * Никогда не бросает наружу: любая неудача возвращается объектом и попадает в лог.
 * Заявка к этому моменту уже принята, ронять её нельзя.
 */
function forwardToOpenCart_(data, project, orderNumber, isTest, config) {
  try {
    /* ⛔ Пробный заказ до боевой базы клиента НЕ доходит.
   
       До 11.09 доходил: пометка `env: test` меняла телеграм и счётчик номеров,
       а в опенкарт заказ уходил как обычный, только с `source` вида
       `Lux-Parfum-test`. Так появились настоящие заказы 46645 (10.09) и 46657
       (11.09), оба пришлось удалять руками. Пометка в `source` не защищает:
       менеджер видит заказ в общем списке и работает по нему.
   
       Если когда-нибудь понадобится гонять пробы прямо в их базу, это делается
       отдельным свойством, а не молчаливым проходом. */
    if (isTest) {
      /* Состояние рубильника отдаём вместе с отказом. Иначе проба перестаёт
         отвечать на вопрос "включена ли пересылка в опенкарт", а это пункт
         закрытия дня: 04.09 рубильник выключили на время починки и не вернули,
         снаружи всё выглядело рабочим. До 11.09 проверка делалась пробным
         заказом, но он доходил до боевой базы, и это было хуже. */
      var toggle = config.opencart.switchFor(project);
      return {
        skipped: true,
        reason: 'проба: в боевую базу клиента заказы не отправляем',
        switchKey: toggle.key,
        switchValue: toggle.value
      };
    }

    var built = buildOpenCartPayload_(data, project, orderNumber, isTest);

    /* Заказ без позиций их эндпоинт не примет («products is required»),
       а витрина top-parfum ecommerceItems не шлёт вовсе. Отказываемся на месте,
       чтобы не тратить три попытки и не звать менеджера зря. */
    if (!built.payload.products.length) {
      return {
        skipped: true,
        reason: 'в заявке нет позиций: витрина не прислала ecommerceItems'
      };
    }

    var opencart = sendToOpenCart_(built.payload, config, project);

    /* Заказ отклонён из-за товара, которого нет в их каталоге. Их эндпоинт
       перечисляет такие артикулы в тексте ошибки и отклоняет заказ целиком,
       поэтому убираем их и шлём повторно: заказ дойдёт, а выпавшие позиции
       уйдут в комментарий менеджеру. */
    if (!opencart.ok && !opencart.skipped) {
      var missing = parseMissingModels_(opencart.error);
      var retry = missing.length ? dropMissingProducts_(built, missing) : null;

      if (retry) {
        console.warn('Заказ ' + orderNumber + ': нет в каталоге OpenCart - '
          + missing.join(', ') + '. Повтор без этих позиций.');

        /* Итог второй попытки заменяет первый в любом случае: иначе при её провале
           в лог и в ответ уходит ошибка первой, и диагностика ведёт не туда. */
        var second = sendToOpenCart_(retry.payload, config, project);
        second.droppedModels = missing;
        opencart = second;
      }
    }

    if (opencart.ok) {
      console.log('Заказ ' + project.name + ' ' + orderNumber + ' в OpenCart: order_id ' + opencart.orderId
        + (opencart.duplicate ? ' (дубль, новый не создан)' : ''));
    } else if (!opencart.skipped) {
      console.error('Заказ ' + project.name + ' ' + orderNumber + ' в OpenCart не ушёл: ' + opencart.error);
    }

    return opencart;
  } catch (error) {
    console.error('Заказ ' + project.name + ' ' + orderNumber + ': сбой отправки в OpenCart: ' + error);
    return { ok: false, error: 'внутренняя ошибка шлюза при сборке заказа' };
  }
}

/**
 * Предупреждает менеджера, что заказ не доехал до OpenCart.
 *
 * Без этого сбой пересылки не виден никому: в Telegram уходит обычная заявка,
 * а менеджер работает в CRM (клиент 03.09, 11:21) и о пропаже не узнает.
 * Ошибка самой этой отправки глотается - заявка уже принята.
 */
function warnOpenCartFailed_(orderNumber, opencart, project, config, isTest) {
  try {
    var reason = text_(opencart.error) || 'причина неизвестна';

    sendToTelegram_(
      '⚠️ <b>Замовлення ' + esc_(orderNumber) + ' не передано в OpenCart</b>\n'
      + esc_(reason.slice(0, 300)) + '\n\n'
      + 'Оформіть це замовлення в CRM вручну.',
      project, config, isTest
    );
  } catch (error) {
    console.error('Заказ ' + orderNumber
      + ': не удалось предупредить о сбое OpenCart: ' + error);
  }
}

/** У тестовых заявок счётчик свой, боевую нумерацию они не двигают. */
function counterFor_(project, isTest) {
  return isTest ? project.counter + '_TEST' : project.counter;
}

/**
 * Выдаёт следующий номер заказа. Счётчик у каждого проекта свой.
 *
 * Если блокировку взять не удалось, номер всё равно выдаётся: потерять заявку
 * хуже, чем выдать двум заказам один номер. Такой случай попадает в лог.
 */
function nextOrderNumber_(counter) {
  var lock = LockService.getScriptLock();
  var locked = false;

  try {
    locked = lock.tryLock(LOCK_TIMEOUT_MS);
  } catch (ignore) {
    locked = false;
  }

  if (!locked) {
    console.warn('Счётчик ' + counter + ': блокировка не взята, номер выдан без неё');
  }

  try {
    var props = PropertiesService.getScriptProperties();
    var current = Number(props.getProperty(counter) || 0);
    var next = Math.max(ORDER_NUMBER_FLOOR, current) + 1;

    props.setProperty(counter, String(next));

    return next;
  } finally {
    if (locked) {
      lock.releaseLock();
    }
  }
}

/**
 * Возвращает счётчик назад, если заявка так и не ушла.
 * Откат делается только когда наш номер всё ещё последний,
 * иначе мы затрём номер, выданный параллельному заказу.
 */
function rollbackOrderNumber_(counter, orderNumber) {
  var lock = LockService.getScriptLock();
  var locked = false;

  try {
    locked = lock.tryLock(LOCK_TIMEOUT_MS);
  } catch (ignore) {
    locked = false;
  }

  try {
    var props = PropertiesService.getScriptProperties();
    var current = Number(props.getProperty(counter) || 0);

    if (current === orderNumber) {
      props.setProperty(counter, String(orderNumber - 1));
    }
  } catch (error) {
    console.error('Откат счётчика не удался: ' + error);
  } finally {
    if (locked) {
      lock.releaseLock();
    }
  }
}

/* ------------------------------------------------------------------ */
/* Отчёт кабинета по играм                                             */
/* ------------------------------------------------------------------ */

var MONTHS_UK = [
  'січень', 'лютий', 'березень', 'квітень', 'травень', 'червень',
  'липень', 'серпень', 'вересень', 'жовтень', 'листопад', 'грудень'
];

/**
 * Старые страницы игр главной ещё шлют `type: "wheel"`. Отвечаем ok и ничего
 * не считаем: игры главной выключены, отчёт по ним заменён отчётом кабинета.
 */
function handleWheel_() {
  return json_({ ok: true, type: 'wheel', counted: false, reason: 'игры главной не считаются' });
}

/**
 * Суточный отчёт по играм кабинета. Числа считает сервер платформы и шлёт
 * раз в сутки, шлюз ничего не копит: только собирает текст и отправляет его
 * тем же путём, что формы обратной связи. Не ушло - `ok: false`, сервер
 * повторит в тот же день. Шлюз на Node отвечает дольше таймаута сервера, и тот
 * повторяет запрос, пока первый ещё идёт, поэтому день помечаем в кэше
 * и повтор отвечает дублем, не отправляя второй раз.
 */
function handleCabinetGames_(data, isTest) {
  var message = buildCabinetGamesMessage_(data);

  if (!message) {
    return json_({ ok: false, type: 'cabinet-games', error: 'неверное тело отчёта' });
  }

  var cache = tryCache_();
  var dedupeKey = 'cabinet-games:' + (isTest ? 'test:' : '') + data.day;

  if (cache && cache.get(dedupeKey)) {
    return json_({ ok: true, type: 'cabinet-games', duplicate: true });
  }

  console.log(message);

  var sent = sendToPartner_(message, readConfig_(), isTest);

  if (!sent.sent) {
    console.error('Отчёт по играм кабинета за ' + data.day + ' не ушёл: ' + sent.reason);

    return json_({ ok: false, type: 'cabinet-games', error: sent.reason });
  }

  if (cache) {
    cache.put(dedupeKey, '1', DEDUPE_TTL_SEC);
  }

  return json_({ ok: true, type: 'cabinet-games', test: isTest || undefined });
}

/**
 * Текст отчёта по играм кабинета. Чистая функция, её и проверяют пробы.
 * Вид по Владу 24.11, правила - `docs/specs/cabinet-games-report.md`
 * платформы. Пусто, если тело отчёта неверное.
 */
function buildCabinetGamesMessage_(data) {
  var dayMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text_(data.day));

  if (!dayMatch || !data.month || !data.gifts || !Array.isArray(data.projects)) {
    return '';
  }

  var games = 0;
  var ordered = 0;

  PROJECTS.forEach(function (project) {
    data.projects.forEach(function (row) {
      if (text_(row.project).toUpperCase() === project.name) {
        games += Number(row.games) || 0;
        ordered += Number(row.ordered) || 0;
      }
    });
  });

  var month = MONTHS_UK[Number(dayMatch[2]) - 1];
  var monthGames = Number(data.month.games) || 0;
  var monthOrdered = Number(data.month.ordered) || 0;

  return [
    'Ігри кабінету за ' + dayMatch[3] + '.' + dayMatch[2] + '.' + dayMatch[1],
    'Зіграли: ' + games,
    'Замовили з подарунком: ' + ordered,
    'Конверсія за день: ' + conversion_(ordered, games),
    '',
    'За ' + month + ' зіграли: ' + monthGames,
    'За ' + month + ' замовили з подарунком: ' + monthOrdered,
    'Конверсія за ' + month + ': ' + conversion_(monthOrdered, monthGames)
  ].join('\n');
}

function conversion_(ordered, games) {
  return games ? (Math.round(ordered * 1000 / games) / 10).toFixed(1).replace('.', ',') + '%' : '-';
}

/* ------------------------------------------------------------------ */
/* Сборка сообщения                                                    */
/* ------------------------------------------------------------------ */

/**
 * Собирает текст сообщения для Telegram.
 *
 * Чистая функция: ничего не читает из свойств и никуда не ходит.
 * Именно её проверяет gateway/apps-script/test/message.test.js.
 *
 * @param {Object} data payload заявки как его прислал сайт
 * @param {{project: Object, orderNumber: (number|string)}} ctx
 * @return {string} готовый текст, parse_mode HTML
 */
function buildMessage_(data, ctx) {
  var type = text_(data.type).toLowerCase();
  var lines = [];

  if (ctx.isTest) {
    lines.push('🧪 <b>ТЕСТОВА ЗАЯВКА, не обробляти</b>');
  }

  if (type === 'order') {
    appendOrderLines_(lines, data, ctx);
  } else if (type === 'callback') {
    lines.push('📞 <b>ЗВОРОТНИЙ ЗВ’ЯЗОК</b>');
    appendProjectLines_(lines, data, ctx);
    lines.push('');
    appendIfValue_(lines, '👤 <b>Ім’я:</b> ', displayName_(data));
    appendIfValue_(lines, '📞 <b>Телефон:</b> ', data.phone);
    appendIfValue_(lines, '📌 <b>Тема:</b> ', meaningfulSubject_(data.subject));
    appendMessageBody_(lines, data.message);
  } else if (type === 'payment') {
    lines.push('💰 <b>ПОВІДОМЛЕННЯ ПРО ОПЛАТУ</b>');
    appendProjectLines_(lines, data, ctx);
    lines.push('');
    appendIfValue_(lines, '👤 <b>Ім’я:</b> ', displayName_(data));
    appendIfValue_(lines, '📞 <b>Телефон:</b> ', data.phone);
  } else if (type === 'message') {
    lines.push('💬 <b>ПОВІДОМЛЕННЯ ІЗ САЙТУ</b>');
    appendProjectLines_(lines, data, ctx);
    lines.push('');
    appendIfValue_(lines, '👤 <b>Ім’я:</b> ', displayName_(data));
    appendIfValue_(lines, '📞 <b>Телефон:</b> ', data.phone);
    /* С версии 14. Форма "Повідомлення Директору" на копии PARFUMER №1 шлёт
       `message`, и без темы менеджер не отличил бы её от вопроса из подвала.
       Подвалы люкса и топа шлют заголовок формы, он отбрасывается. */
    appendIfValue_(lines, '📌 <b>Тема:</b> ', meaningfulSubject_(data.subject));

    appendMessageBody_(lines, data.message);
  } else if (type === 'test') {
    lines.length = 0;
    lines.push('✅ <b>Telegram підключено</b>');
    lines.push('Шлюз заявок ' + esc_(ctx.project.name) + ' на зв’язку.');
    lines.push('🕒 ' + kyivNow_());
    return lines.join('\n').slice(0, 4096);
  } else {
    lines.push('🔔 <b>НОВА ЗАЯВКА ІЗ САЙТУ</b>');
    lines.push('');
    Object.keys(data).forEach(function (key) {
      if (key === 'contact_url' || key === 'attribution') {
        return;
      }
      appendIfValue_(lines, '<b>' + esc_(key) + ':</b> ', data[key]);
    });
  }

  if (type !== 'order' && type !== 'callback' && type !== 'message' && type !== 'payment') {
    appendIfValue_(lines, '📌 <b>Тема:</b> ', data.subject);
    appendIfValue_(lines, 'ℹ️ ', data.context);
  }

  appendUtmLines_(lines, data, type === 'order');

  if (type !== 'order') {
    lines.push('');
    lines.push('🕒 ' + kyivNow_());
  }

  return lines.join('\n').slice(0, 4096);
}

/**
 * Шапка и тело заказа. Порядок строк - как в эталоне клиента (заявка №10000).
 * Коментар, преміальний набір и знижка ФОП в эталоне отсутствовали,
 * они добавлены на своих местах и печатаются только когда заполнены.
 */
function appendOrderLines_(lines, data, ctx) {
  lines.push('🛒 <b>НОВЕ ЗАМОВЛЕННЯ</b>');

  if (ctx.orderNumber) {
    lines.push('🔢 <b>Номер замовлення:</b> ' + esc_(ctx.orderNumber));
  }

  appendProjectLines_(lines, data, ctx);

  lines.push('');
  appendIfValue_(lines, '👤 <b>Ім’я:</b> ', displayName_(data));
  appendIfValue_(lines, '📞 <b>Телефон:</b> ', data.phone);
  appendIfValue_(lines, '📍 <b>Місто:</b> ', data.city);

  var courier = courierShipping_(data);

  if (courier) {
    appendIfValue_(lines, '🚚 <b>Кур’єр:</b> ', courierAddress_(courier));
  } else if (shippingType_(data) === 'postomat') {
    appendIfValue_(lines, '📮 <b>Нова пошта:</b> ', data.warehouse);
  } else {
    appendIfValue_(lines, '📦 <b>Нова пошта:</b> ', data.warehouse);
  }

  if (isFop_(data)) {
    lines.push('💳 <b>Оплата на ФОП:</b> Так');
  }

  appendIfValue_(lines, '🧴 <b>Що замовив:</b> ', data.items || data.context);

  if (/^так/i.test(text_(data.premiumSet))) {
    lines.push('⭐️ <b>Преміальний набір:</b> ' + esc_(data.premiumSet));
  }

  /* Приз барабана в `items` не попадает: там только коды оплаченных позиций.
     Без этой строки его 1 грн сидела бы в сумме без объяснения. */
  var parts = buildProducts_(data);
  if (parts.hasWheelPrize) {
    lines.push('🎁 <b>Подарунок:</b> флакон ' + parts.wheelPrizeMl + ' мл за '
      + parts.wheelPrizePrice + ' грн, аромат на вибір складу');
  }

  if (parts.hasCabinetGift) {
    lines.push('🎁 <b>Личный кабинет:</b> ' + parts.cabinetGiftMl + ' мл подарок');
  }

  appendIfValue_(lines, '📲 <b>Пуш:</b> ', data.push);

  if (parts.hasCertificate) {
    lines.push('🎫 <b>Сертифікат:</b> харчування 600 грн');
  }

  /* Доплаты. Без них сумма не сходится с составом заказа: три флакона по 193
     это 579, а в сумме 668, и разница ниоткуда. Нужны, когда OpenCart недоступен
     и менеджер собирает заказ из чата руками. Добавлено 04.09 по согласованию
     с клиентом. */
  appendIfValue_(lines, '🧾 <b>Доплати:</b> ', shortFees_(data.fees));

  /* Скидка ФОП. Без неё сумма при оплате на ФОП не сходится с составом:
     товары плюс доплаты дают одно число, а в «Сума» стоит другое, меньше.
     Клиент 02.09 решал только судьбу строки «Оплата на ФОП», про сумму скидки
     речи не было. */
  if (text_(data.fopDiscount)) {
    lines.push('🏷 <b>Знижка ФОП:</b> -' + esc_(text_(data.fopDiscount)));
  }

  appendIfValue_(lines, '💰 <b>Сума:</b> ', data.total);

  /* В опенкарт заказ ушёл без скидки (с версии 22), и менеджер должен видеть
     обе цифры: что обещано покупателю и что стоит в заказе. */
  var discountValue = Math.round(Number(String(text_(data.fopDiscount)).replace(/[^\d.]/g, '')) || 0);
  if (discountValue > 0 && Number(data.value) > 0) {
    lines.push('💰 <b>Без знижки:</b> ' + (Number(data.value) + discountValue) + ' грн');
  }
  appendIfValue_(lines, '💬 <b>Коментар:</b> ', data.comment);

  if (/^data:image\//.test(text_(data.paymentScreenshot))) {
    lines.push('📎 <b>Скріншот оплати:</b> доданий, дивіться в замовленні опенкарту');
  }
}

/**
 * Сжимает строку доплат с витрины до одной короткой.
 *
 * Сайт присылает «Флакон: 3 × 11 = 33 грн; Спрей: 3 × 11 = 33 грн; Пакування: 23 грн».
 * Менеджеру нужны итоги, а не арифметика, поэтому оставляем «флакон 33, спрей 33,
 * пакування 23». Формат строки не разбираем жёстко: не совпал - печатаем как есть,
 * это лучше, чем потерять данные из-за правки текста на витрине.
 */
function shortFees_(value) {
  var raw = text_(value);

  if (!raw) {
    return '';
  }

  var parts = raw.split(';');
  var out = [];

  for (var i = 0; i < parts.length; i++) {
    var part = parts[i].trim();

    if (!part) {
      continue;
    }

    var match = part.match(/^([^:]+):.*?(\d+)\s*грн\s*$/);

    if (match) {
      out.push(match[1].trim().toLowerCase() + ' ' + match[2]);
    } else {
      out.push(part);
    }
  }

  return out.join(', ');
}

/**
 * Название проекта и домен. Печатается у всех типов заявок, а не только
 * у заказов: сайтов на этом скрипте будет полтора десятка, и менеджеру нужно
 * с первой строки видеть, откуда пришло.
 */
function appendProjectLines_(lines, data, ctx) {
  lines.push('<b>' + esc_(ctx.project.name) + '</b>');

  var host = hostFrom_(data.site || data.source);
  if (host) {
    lines.push('🌐 <b>Сайт:</b> ' + esc_(host));
  }
}

/**
 * Форма в подвале приклеивает к тексту служебные строки «Проєкт:» и «Сайт:».
 * Они уже есть в шапке, поэтому из тела убираются - иначе одно и то же
 * написано дважды подряд.
 */
function appendMessageBody_(lines, message) {
  var body = cleanMessageBody_(message);
  if (body) {
    lines.push('📝 <b>Повідомлення:</b>');
    lines.push(esc_(body));
  }
}

function cleanMessageBody_(value) {
  return text_(value)
    .split('\n')
    .filter(function (line) {
      return !/^\s*(Проєкт|Проект|Сайт|Site)\s*:/i.test(line);
    })
    .join('\n')
    .trim();
}

/**
 * Выбрана ли оплата на ФОП.
 *
 * Сайт шлёт fop строкой «Оплата на ФОП - Так» либо «Оплата на ФОП - Ні».
 *
 * Когда галочки нет, строка в сообщение не попадает вовсе.
 * Так распорядился клиент 02.09 в 16:27, голосовым: «Если не выбрал, тогда строку
 * не нужно, чтобы она отправлялась. Если выбрал, тогда строка есть».
 * Сумма скидки (`fopDiscount`) в сообщение не выводится - в эталоне №10000 её нет.
 */
function isFop_(data) {
  if (data.fop === true) {
    return true;
  }

  return /(^|[^а-яіїєґ'’])так\s*$/i.test(text_(data.fop));
}

/**
 * Блок меток.
 *
 * У заказа печатается всегда, даже когда меток нет: клиент жаловался ровно на то,
 * что блока не видно, и «Без міток» отличимо от «скрипт молчит».
 * У обратной связи заглушки нет - это был бы шум в каждом сообщении.
 */
function appendUtmLines_(lines, data, always) {
  var marks = collectMarks_(data);
  var printed = [];

  UTM_FIELDS.concat(CLICK_ID_FIELDS).forEach(function (field) {
    if (marks[field.key]) {
      printed.push('• <b>' + field.label + ':</b> ' + esc_(marks[field.key]));
    }
  });

  if (!printed.length && !always) {
    return;
  }

  lines.push('');
  lines.push('📊 <b>UTM-МІТКИ</b>');

  if (printed.length) {
    printed.forEach(function (line) {
      lines.push(line);
    });
  } else {
    lines.push('• Без міток, прямий захід');
  }
}

/**
 * Метки берутся из трёх мест по убыванию доверия:
 * объект attribution (сайт хранит первое касание в sessionStorage),
 * отдельные поля payload, адрес страницы.
 */
/** Первое касание, как его сохранила витрина. Приходит не объектом - считаем пустым. */
function attributionOf_(data) {
  return data.attribution && typeof data.attribution === 'object'
    ? data.attribution
    : {};
}


function collectMarks_(data) {
  var keys = UTM_FIELDS.concat(CLICK_ID_FIELDS).map(function (field) {
    return field.key;
  });

  var result = {};
  var attribution = attributionOf_(data);
  var fromUrl = marksFromUrl_(data.source || data.site);

  keys.forEach(function (key) {
    var value = text_(attribution[key]) || text_(data[key]) || text_(fromUrl[key]);
    if (value) {
      result[key] = value;
    }
  });

  return result;
}

/** Достаёт метки из query-строки адреса. */
function marksFromUrl_(url) {
  var value = text_(url);
  var result = {};
  var start = value.indexOf('?');

  if (start === -1) {
    return result;
  }

  var query = value.substring(start + 1).split('#')[0];

  query.split('&').forEach(function (part) {
    if (!part) {
      return;
    }

    var eq = part.indexOf('=');
    var key = safeDecode_((eq === -1 ? part : part.substring(0, eq)).replace(/\+/g, ' ')).toLowerCase();
    var raw = eq === -1 ? '' : part.substring(eq + 1);

    result[key] = safeDecode_(raw.replace(/\+/g, ' '));
  });

  return result;
}

/* ------------------------------------------------------------------ */
/* Telegram                                                            */
/* ------------------------------------------------------------------ */

/**
 * Отправка с повторами. Повтор делается на сетевой сбой и на ответ 5xx/429;
 * на 4xx повторять бессмысленно - это наша ошибка, а не сбой связи.
 */
function sendToTelegram_(message, project, config, isTest) {
  var payload = {
    chat_id: config.chatIdFor(project, isTest),
    text: message,
    parse_mode: 'HTML',
    disable_web_page_preview: true
  };

  var threadId = config.threadIdFor(project, isTest);
  if (threadId) {
    payload.message_thread_id = Number(threadId);
  }

  var url = 'https://api.telegram.org/bot' + config.token + '/sendMessage';
  var lastError = '';

  for (var attempt = 1; attempt <= SEND_ATTEMPTS; attempt++) {
    var code = 0;
    var body = '';

    try {
      var response = UrlFetchApp.fetch(url, {
        method: 'post',
        contentType: 'application/json',
        payload: JSON.stringify(payload),
        muteHttpExceptions: true
      });

      code = response.getResponseCode();
      body = response.getContentText() || '';

      if (code === 200) {
        return;
      }

      lastError = 'HTTP ' + code + ' ' + body;

      if (code >= 400 && code < 500 && code !== 429) {
        var refusal = new Error('Telegram отказал: ' + lastError);
        refusal.finalRefusal = true;
        throw refusal;
      }
    } catch (error) {
      if (error && error.finalRefusal) {
        throw error;
      }
      lastError = String(error);
    }

    if (attempt < SEND_ATTEMPTS) {
      Utilities.sleep(attempt * 1000);
    }
  }

  throw new Error('Telegram недоступен после ' + SEND_ATTEMPTS + ' попыток: ' + lastError);
}

/* ------------------------------------------------------------------ */
/* Чужая группа клиента: дубль форм обратной связи                     */
/* ------------------------------------------------------------------ */

/**
 * Сообщение В ИХ ФОРМАТЕ.
 *
 * Их бот пишет в группу с 2023 года, 3568 сообщений. Формат разобран по экспорту
 * чата 11.09. Он такой:
 *
 *   Зворотній дзвінок
 *   <пустая строка>
 *   username: Оксана
 *   user_phone: 0937654321
 *
 * Заголовок украинскими буквами, ключи латиницей, эмодзи нет ни одного,
 * разметки нет. Наш обычный формат другой - с эмодзи и жирными подписями, -
 * и в этой группе он смотрелся бы чужеродно: менеджеры читают её каждый день.
 *
 * ⚠️ `Зворотній звязок` у них написано БЕЗ апострофа. Копируем буква в букву,
 * иначе в группе это читается как другой тип сообщения.
 *
 * Строку `site:` добавляем от себя: до нас в группу писал только лиманс,
 * и вопроса "откуда заявка" не возникало. Прецедент есть - в 12 сообщениях
 * июля 2026 от других сайтов клиента стоит строка `🌐 Сайт:`.
 *
 * Полей `email` и `name` у формы из подвала нет, и подделывать их не будем:
 * у них `email` сгенерированный, `auto_<время>@limans.shop`, это заглушка
 * их опенкарта, а не чьи-то данные.
 */
function buildPartnerMessage_(data, project, type) {
  var lines = [];
  var phone = text_(data.phone);
  var name = displayName_(data);
  var site = partnerSite_(project);
  var тема = meaningfulSubject_(data.subject);

  if (type === 'payment') {
    lines.push('Повідомлення про оплату');
    lines.push('');
    if (name) { lines.push('username: ' + name); }
    lines.push('user_phone: ' + phone);
  } else if (type === 'callback') {
    lines.push('Зворотній дзвінок');
    lines.push('');
    if (name) { lines.push('username: ' + name); }
    lines.push('user_phone: ' + phone);

    var текст = partnerEnquiry_(data.message);
    if (тема || текст) { lines.push('enquiry: ' + [тема, текст].filter(Boolean).join('\n')); }
  } else {
    lines.push('Зворотній звязок');
    lines.push('');
    if (name) { lines.push('name: ' + name); }
    lines.push('phone: ' + phone);
    var enquiry = partnerEnquiry_(text_(data.message) || text_(data.comment));
    /* С версии 14 тема идёт первой строкой `enquiry:`, текст с новой строки.
       Подвалы люкса и топа шлют заголовок формы, темы у них нет. */
    if (тема) { enquiry = enquiry ? тема + '\n' + enquiry : тема; }
    if (enquiry) { lines.push('enquiry: ' + enquiry); }
  }

  lines.push('site: ' + site);
  return lines.join('\n');
}

/**
 * Текст вопроса без нашей служебной шапки.
 *
 * Витрина люкса подставляет в `message` две строки перед текстом покупателя:
 * "Проєкт: LUX-PARFUM" и "Сайт: lux-parfum.shop". В нашей группе это полезно,
 * а в чужой - мусор: мы там и так пишем строку `site:`, и она встала бы дважды.
 * На топе такой шапки нет, там `message` это ровно то, что написал человек.
 */
/* Тема обращения, если она что-то добавляет.

   Форма в подвале открывается не только своей кнопкой: ссылки "Доставка та
   оплата" и "Умови повернення" открывают ту же форму и кладут в `subject`
   тему вопроса. Без этой строки менеджер видел просто заявку на звонок
   и не знал, о чём спрашивали.

   Заголовки самих форм отбрасываются: они не добавляют ничего, что уже
   не написано в шапке сообщения. Префикс проекта ("TOP PARFUM — ") срезаем,
   проект и так виден по полю `site`. */
function meaningfulSubject_(subject) {
  var text = text_(subject);
  var части = text.split('\u2014');

  if (части.length > 1) {
    text = части.slice(1).join('\u2014');
  }

  text = text.trim();

  var ключ = text.toLowerCase().replace(/[\u2019\u02bc'`]/g, '');
  var обычные = ['зворотний звязок', 'зворотній звязок', 'повідомлення з підвалу',
                 'звернення', 'замовлення'];

  for (var i = 0; i < обычные.length; i++) {
    if (ключ === обычные[i]) {
      return '';
    }
  }

  return text;
}

function partnerEnquiry_(message) {
  var lines = String(message == null ? '' : message).split('\n');

  while (lines.length && /^\s*(Проєкт|Проект|Сайт)\s*:/i.test(lines[0])) {
    lines.shift();
  }

  return lines.join('\n').trim();
}

/** Домен сайта для строки `site:`. Менеджер должен видеть, откуда человек.

    Берём первый `hosts` проекта - он же и есть домен витрины. Имя проекта
    (`LUX-PARFUM`) для менеджера хуже: в группе рядом стоят строки от лиманса,
    и там пишут доменами. */
function partnerSite_(project) {
  if (project && project.hosts && project.hosts.length) {
    return String(project.hosts[0]);
  }
  return text_(project && project.name) || 'parfum';
}

/**
 * Отправка в чужую группу. Отдельный бот, отдельный чат, БЕЗ `parse_mode`.
 *
 * ⛔ Никогда не роняет заявку. Если чужая группа недоступна или токен сменили,
 * это не повод терять лид: он уже ушёл в нашу группу, а при включённом
 * опенкарте и туда. Поэтому все ошибки глотаются и только пишутся в журнал.
 *
 * Попытка одна. Повторы здесь не нужны: это дубль, а не доставка.
 */
function sendToPartner_(message, config, isTest) {
  var partner = config.partner;

  if (!partner.enabled) {
    return { sent: false, reason: partner.raw ? 'PARTNER_ENABLED=' + partner.raw : 'выключено' };
  }

  var chatId = partner.chatIdFor(isTest);

  if (isTest && !chatId) {
    return { sent: false, reason: 'проба, а PARTNER_CHAT_ID_TEST не задан' };
  }

  /* ⛔ Сообщение в чужую группу намеренно НЕ несёт пометки пробы: мы там пишем
     их форматом, и лишняя строка означала бы, что проверяем мы не то, что уйдёт
     менеджерам. Значит защита должна быть структурной: если тестовый чат совпал
     с боевым, проба туда не идёт. Опечатка в одном свойстве иначе превращается
     в сообщение живым менеджерам, неотличимое от настоящей заявки. */
  if (isTest && chatId === partner.chatId) {
    console.error('PARTNER_CHAT_ID_TEST совпадает с PARTNER_CHAT_ID - проба не отправлена');
    return { sent: false, reason: 'тестовый чат совпал с боевым' };
  }

  if (!partner.token || !chatId) {
    console.error('PARTNER_ENABLED=on, но нет PARTNER_BOT_TOKEN или PARTNER_CHAT_ID');
    return { sent: false, reason: 'нет токена или чата' };
  }

  try {
    var response = UrlFetchApp.fetch(
      'https://api.telegram.org/bot' + partner.token + '/sendMessage',
      {
        method: 'post',
        contentType: 'application/json',
        payload: JSON.stringify({
          chat_id: chatId,
          text: message,
          disable_web_page_preview: true
        }),
        muteHttpExceptions: true
      }
    );

    var code = response.getResponseCode();
    if (code === 200) { return { sent: true }; }

    /* Текст отказа телеграма кладём в причину целиком: он пишет словами,
       "chat not found", "bot was blocked", "Unauthorized". Без этого остаётся
       голый код, а он одинаков для промаха в чат и для неверного токена. */
    var body = response.getContentText() || '';
    console.error('Чужая группа отказала: HTTP ' + code + ' ' + body);
    return { sent: false, reason: 'HTTP ' + code + ' ' + body.slice(0, 200) };
  } catch (error) {
    console.error('Чужая группа недоступна: ' + String(error));
    return { sent: false, reason: String(error) };
  }
}

/* ------------------------------------------------------------------ */
/* Конфигурация и определение проекта                                  */
/* ------------------------------------------------------------------ */

/** Читает секреты. Падает сразу, если обязательного нет. */
function readConfig_() {
  var props = PropertiesService.getScriptProperties();
  var token = text_(props.getProperty('TELEGRAM_BOT_TOKEN'));
  var chatId = text_(props.getProperty('TELEGRAM_CHAT_ID'));

  if (!token) {
    throw new Error('В свойствах скрипта нет TELEGRAM_BOT_TOKEN');
  }

  if (!chatId) {
    throw new Error('В свойствах скрипта нет TELEGRAM_CHAT_ID');
  }

  return {
    token: token,
    chatIdFor: function (project, isTest) {
      if (isTest) {
        var testChat = text_(props.getProperty('TELEGRAM_CHAT_ID_TEST'));

        if (!testChat) {
          throw new Error(
            'Заявка помечена env:test, но TELEGRAM_CHAT_ID_TEST не задан. '
            + 'В группу лидов такое не отправляется.'
          );
        }

        return testChat;
      }

      return text_(props.getProperty('TELEGRAM_CHAT_ID_' + suffix_(project))) || chatId;
    },
    threadIdFor: function (project, isTest) {
      return (isTest && text_(props.getProperty('TELEGRAM_THREAD_ID_TEST')))
        || text_(props.getProperty('TELEGRAM_THREAD_ID_' + suffix_(project)))
        || text_(props.getProperty('TELEGRAM_THREAD_ID'));
    },
    /* Чужая группа клиента, `LIMANS.SHOP (УВЕДОМЛЕНИЕ)`. Туда дублируется поток
       форм обратной связи - решение клиента 10.09 (#721179), путь со вторым
       отправителем он же предложил 11.09 (#721330).

       Пишем ЕГО ботом: токен и id чата он отдал 10.09. Кода их бота нам не нужно,
       и запрашивать его было ошибкой - у бота в телеграме токен и есть право
       писать от его имени, а логика отправителя живёт у каждого своя.

       ⛔ Заказы сюда НЕ дублируются. Клиент 10.09 дословно - "в Телеграм тот, где
       заявки, никто заходить не будет, они будут по интеграции падать в CRM". */
    partner: {
      token: text_(props.getProperty('PARTNER_BOT_TOKEN')),
      /* Пробная заявка уходит в СВОЙ чат, и только если он задан. Не задан -
         не уходит никуда: в чужой группе живые менеджеры клиента, туда проба
         не летит ни при каких настройках. Тот же порядок, что у нашей группы
         с `TELEGRAM_CHAT_ID_TEST`. */
      chatIdFor: function (isTest) {
        if (isTest) {
          return text_(props.getProperty('PARTNER_CHAT_ID_TEST'));
        }
        return text_(props.getProperty('PARTNER_CHAT_ID'));
      },
      chatId: text_(props.getProperty('PARTNER_CHAT_ID')),
      /* Рубильник той же строгости, что у опенкарта: всё кроме 'on' выключает. */
      enabled: text_(props.getProperty('PARTNER_ENABLED')) === 'on',
      raw: text_(props.getProperty('PARTNER_ENABLED'))
    },
    opencart: {
      url: text_(props.getProperty('OPENCART_ORDER_URL')),
      token: text_(props.getProperty('OPENCART_TOKEN')),
      /* Рубильник: любое значение кроме 'on' полностью выключает пересылку.
         Заявка при этом всё равно принимается и уходит в Telegram.
         Строгость намеренная: опечатка означает «выключено», а это безопасная сторона.
         Поэтому же возвращаем и сырое значение - чтобы отличить «не задан» от «задан не так».

         Рубильник свой на каждый сайт: шлюз с 10.09 общий у люкса и топа, и один
         ключ на двоих означает, что выключить пересылку одного сайта нельзя, не
         выключив второй. Свойство проекта задано - решает оно, общее не смотрим
         вовсе. Иначе `off` у проекта поверх `on` у общего читался бы как «включено»,
         и рубильник врал бы ровно в том случае, ради которого заведён. */
      switchFor: function (project) {
        var own = 'OPENCART_ENABLED_' + suffix_(project || PROJECTS[0]);
        var raw = props.getProperty(own);

        if (raw !== null) {
          return { key: own, value: text_(raw) };
        }

        /* Новый сайт не наследует общий `on`: пересылку ему включают явно. */
        if (project && project.opencartDefaultOff) {
          return { key: own, value: '' };
        }

        return {
          key: 'OPENCART_ENABLED',
          value: text_(props.getProperty('OPENCART_ENABLED'))
        };
      }
    }
  };
}

/* ------------------------------------------------------------------ */
/* Пересылка заказа в OpenCart                                         */
/* ------------------------------------------------------------------ */

/**
 * Собирает позиции заказа для OpenCart из ecommerceItems витрины.
 *
 * Набор (PREMIUM_SET_ID) исключается: такого товара в каталоге OpenCart нет,
 * он уходит отдельной строкой в options.
 *
 * Артикулы обрезаются по краям на всякий случай, но это НЕ лечит висящий пробел
 * в базе OpenCart: поиск у них строгий, и обрезка на нашей стороне товар с пробелом
 * найти не поможет. Безвредно это только потому, что у `00444 ` есть близнец
 * `00444` без пробела - та же карточка Petit Matin 10 мл, - и витрина шлёт
 * именно вариант без пробела. Для сверки остатков разница существенна:
 * брать надо запись без пробела, иначе товар покажется отсутствующим.
 */
function buildProducts_(data) {
  var items = data && data.ecommerceItems;
  var products = [];
  var hasPremiumSet = false;
  var premiumSetPrice = 0;
  var hasWheelPrize = false;
  var wheelPrizeMl = 0;
  var wheelPrizePrice = 0;
  var hasCabinetGift = false;
  var cabinetGiftMl = 0;
  var cabinetGiftPrice = 0;
  var hasPushGift = false;
  var pushGiftMl = 0;
  var pushGiftPrice = 0;
  var hasCertificate = false;
  var units = 0;
  var feeUnits = 0;

  if (!items || !items.length) {
    return {
      products: products, hasPremiumSet: false, premiumSetPrice: 0,
      hasWheelPrize: false, wheelPrizeMl: 0, wheelPrizePrice: 0,
      hasCabinetGift: false, cabinetGiftMl: 0, cabinetGiftPrice: 0,
      hasPushGift: false, pushGiftMl: 0, pushGiftPrice: 0,
      hasCertificate: false, units: 0, feeUnits: 0
    };
  }

  for (var i = 0; i < items.length; i++) {
    var item = items[i] || {};
    var model = text_(item.item_id).trim();

    if (!model) {
      continue;
    }

    if (model === PREMIUM_SET_ID) {
      hasPremiumSet = true;
      premiumSetPrice = Number(item.price) || 0;
      continue;
    }

    /* Приз один на браузер, но если витрина пришлёт два, считаем первый:
       второй флакон за 1 грн никто не выигрывал. */
    var prize = model.match(WHEEL_PRIZE_RE);
    if (prize) {
      if (!hasWheelPrize) {
        hasWheelPrize = true;
        wheelPrizeMl = Number(prize[1]);
        wheelPrizePrice = Number(item.price) || 0;
      }
      continue;
    }

    var gift = model.match(CABINET_GIFT_RE);
    if (gift) {
      if (!hasCabinetGift) {
        hasCabinetGift = true;
        cabinetGiftMl = Number(gift[1]);
        cabinetGiftPrice = Number(item.price) || 0;
      }
      continue;
    }

    /* Подарков пуша может быть несколько (08.12): строка на объём, флаконы - её штуки,
       в options `wheel_prize` уходит цена всех флаконов вместе. */
    var pushGift = model.match(PUSH_GIFT_RE);
    if (pushGift) {
      if (!hasPushGift) {
        hasPushGift = true;
        pushGiftMl = Number(pushGift[1]);
      }
      pushGiftPrice += (Number(item.price) || 0) * Math.max(1, Number(item.quantity) || 1);
      continue;
    }

    if (model === LOTOS_CERT_ID) {
      hasCertificate = true;
      continue;
    }

    var quantity = Math.max(1, Number(item.quantity) || 1);
    units += quantity;

    /* Набор limans несёт `fee_free: true`: идёт в OpenCart своим кодом, флакон
       и спрей за него не берутся, упаковка считается от всех единиц. */
    if (item.fee_free !== true) {
      feeUnits += quantity;
    }

    products.push({
      model: model,
      price: Number(item.price) || 0,
      quantity: quantity
    });
  }

  /* Подарки идут только через кабинет или пуш: приз барабана рядом с подарком молча отбрасывается.
     Заодно он не попадает в options под тем же ключом и не считается в счётчик игр. */
  if (hasCabinetGift || hasPushGift) {
    hasWheelPrize = false;
  }

  return {
    products: products,
    hasPremiumSet: hasPremiumSet,
    premiumSetPrice: premiumSetPrice,
    hasWheelPrize: hasWheelPrize,
    wheelPrizeMl: wheelPrizeMl,
    wheelPrizePrice: wheelPrizePrice,
    hasCabinetGift: hasCabinetGift,
    cabinetGiftMl: cabinetGiftMl,
    cabinetGiftPrice: cabinetGiftPrice,
    hasPushGift: hasPushGift,
    pushGiftMl: pushGiftMl,
    pushGiftPrice: pushGiftPrice,
    hasCertificate: hasCertificate,
    units: units,
    feeUnits: feeUnits
  };
}

/* Все три из тела или все три свои: смесь дала бы сумму, которой нет ни у платформы, ни у прежнего шлюза. */
function feeRates_(data) {
  var fields = [data.bottleFee, data.sprayFee, data.packingFee];

  for (var i = 0; i < fields.length; i++) {
    if (typeof fields[i] !== 'number' || Math.floor(fields[i]) !== fields[i] || fields[i] < 1) {
      return { bottle: FEE_BOTTLE, spray: FEE_SPRAY, packing: FEE_PACKING };
    }
  }

  return { bottle: fields[0], spray: fields[1], packing: fields[2] };
}

/**
 * Считает доплаты по ставкам витрины и сверяет итог с value, который прислал сайт.
 *
 * Считаем сами, а не разбираем строку fees: строка меняется от любой правки текста
 * на витрине, ставки - нет. Но если сумма не сошлась с value, значит ставки всё-таки
 * поменяли, и тогда options не отправляются вовсе: лучше заказ без доплат
 * и с пометкой в комментарии, чем заказ с неверными числами.
 */
function buildFees_(data, parts) {
  var options = {};
  var productsTotal = 0;

  for (var i = 0; i < parts.products.length; i++) {
    productsTotal += parts.products[i].price * parts.products[i].quantity;
  }

  var rates = feeRates_(data);

  if (parts.units > 0) {
    options.bottle = parts.feeUnits * rates.bottle;
    options.spray = parts.feeUnits * rates.spray;
    options.pack = rates.packing;
  }

  if (parts.hasPremiumSet) {
    options.premium_set = Number(parts.premiumSetPrice) || PREMIUM_SET_PRICE_FALLBACK;
  }

  /* Приз в единицы не входит: флакон и спрей за него не берутся, а его цена
     сидит в value. Имя ключа с их программистом ещё не сверено, это пункт запуска. */
  if (parts.hasWheelPrize) {
    options.wheel_prize = parts.wheelPrizePrice;
  }

  if (parts.hasCabinetGift) {
    options.wheel_prize = parts.cabinetGiftPrice;
  }

  if (parts.hasPushGift) {
    options.wheel_prize = parts.pushGiftPrice;
  }

  /* Скидка ФОП в опенкарт НЕ уходит (клиент 18.09, `#722660`, `#722668`): покупатель
     видит сумму со скидкой, а заказ приходит менеджеру полной суммой, и скидку
     он подтверждает своей кнопкой уже после оплаты. Иначе неоплаченные заказы
     приходилось считать назад руками. `value` витрины - со скидкой, поэтому
     сверка идёт по `expected - discount`, а в `total` уходит полная сумма. */
  var discount = Math.round(Number(String(text_(data.fopDiscount)).replace(/[^\d.]/g, '')) || 0);

  var expected = productsTotal;
  for (var key in options) {
    if (options.hasOwnProperty(key)) {
      expected += options[key];
    }
  }

  var value = Number(data.value) || 0;
  var matches = value > 0 && Math.abs(expected - discount - value) < 0.5;

  return {
    options: options,
    matches: matches,
    expected: expected,
    value: value,
    discount: discount
  };
}

/**
 * Комментарий к заказу. Два блока, разделённые пустой строкой:
 * служебное для менеджера и текст самого покупателя.
 *
 * Клиент 04.09: у них на лимансе в комментарии живёт только то, что написал
 * покупатель, и мешать туда служебное нельзя. Постоянное решение - отдельное поле
 * в заказе, его добавляет их программист. До тех пор клиент согласовал временный
 * вид: «Комментарий менеджеру от системы: ...» и ниже «Комментарий клиента: ...».
 * 17.09 клиент укоротил подпись до «Системный комментарий: ...» (`#722384`, `#722403`).
 */
function buildOrderComment_(data, notes) {
  var blocks = [];
  var service = [];

  for (var i = 0; i < notes.length; i++) {
    if (notes[i]) {
      service.push(notes[i]);
    }
  }

  if (service.length) {
    blocks.push('Системный комментарий: ' + service.join(' '));
  }

  /* Клиент 16.10 (`#728590`, `#728591`): сертификат короткой строкой, а не в системном,
     длинная пометка раздувала заказ в списке продаж OpenCart. */
  var parts = buildProducts_(data);

  if (parts.hasCabinetGift) {
    blocks.push('Личный кабинет: ' + parts.cabinetGiftMl + ' мл подарок');
  }

  if (text_(data.push)) {
    blocks.push('Пуш: ' + text_(data.push));
  }

  if (parts.hasCertificate) {
    blocks.push('комментарий: Сертифікат');
  }

  var comment = text_(data.comment);

  if (comment) {
    /* Подпись нужна, только когда блока два и их надо различить. Когда служебного
       блока нет, подпись - единственное, чем заказ с Tilda отличается от обычного
       заказа лиманса, а клиент 04.09 в 15:07 просил, чтобы не отличался.
       Случай не редкий, а основной: служебный блок появляется, только если доплаты
       не сошлись или позиция выпала из каталога. */
    blocks.push(blocks.length
      ? 'Комментарий клиента: ' + comment
      : comment);
  }

  return blocks.join('\n\n');
}

/**
 * Собирает тело запроса к эндпоинту приёма заказов.
 * Контракт приёма заказов OpenCart передаёт владелец отдельно.
 */
/**
 * Имя для телеграма - имя и фамилия одной строкой.
 *
 * Витрины шлют их РАЗДЕЛЬНО, потому что раздельными их хочет опенкарт:
 * `name` в `firstname`, `surname` в `lastname`. А менеджеру в телеграме
 * удобнее видеть строку целиком, поэтому склеиваем здесь, на выводе.
 *
 * Это форматирование для показа, а не починка данных. Чинить данные здесь
 * было бы неправильно - в шлюз должно приходить уже верное.
 */
function displayName_(data) {
  return [text_(data.name), text_(data.surname)]
    .filter(function (part) { return part; })
    .join(' ');
}

/**
 * Доставка курьером (только limans). Платформа шлёт `shipping` с теми же
 * именами, что ждёт OpenCart (их программист 11.11, `#733301`): `type`,
 * `street`, `street_ref` (код улицы из подсказок Новой почты, без него
 * накладную может не создать), `house`, `flat`. Без `type: "courier"`
 * заказ - обычное отделение, как у всех сайтов.
 */
function shippingType_(data) {
  var type = text_(data && data.shipping && data.shipping.type);

  return type === 'warehouse' || type === 'postomat' ? type : '';
}

function courierShipping_(data) {
  var shipping = data && data.shipping;

  if (!shipping || text_(shipping.type) !== 'courier') {
    return null;
  }

  return {
    type: 'courier',
    street: text_(shipping.street),
    street_ref: text_(shipping.street_ref),
    house: text_(shipping.house),
    flat: text_(shipping.flat)
  };
}

function courierAddress_(courier) {
  var address = courier.street + ', буд. ' + courier.house;

  if (courier.flat) {
    address += ', кв. ' + courier.flat;
  }

  return address;
}

function buildOpenCartPayload_(data, project, orderNumber, isTest) {
  var parts = buildProducts_(data);
  var fees = buildFees_(data, parts);
  var notes = [];

  /* Пустой состав - отдельный случай, до отправки дело не дойдёт (forwardToOpenCart_).
     Пометка про доплаты в нём была бы ложной: не сошлось ничего, потому что и не было. */
  if (!fees.matches && parts.products.length) {
    notes.push(
      'Доплаты не совпали с суммой сайта: посчитано ' + fees.expected
      + ', сайт прислал ' + fees.value + '. Отправлено без доплат, проверьте вручную.'
    );
  }

  /* Позиции приза в заказе нет, и без пометки склад о флаконе не узнает. */
  if (parts.hasWheelPrize) {
    notes.push('Приз ' + parts.wheelPrizeMl + ' мл за ' + parts.wheelPrizePrice + ' грн.');
  }

  /* Пометки про ФОП в комментарии нет: клиент 18.09 (`#722721`) - менеджеры и так
     в курсе, комментарий только про приз и про ошибки. Признак ФОП - поле `fop`. */

  var source = project.source || project.name;
  var marks = collectMarks_(data);

  var payload = {
    source: isTest ? source + '-test' : source,
    order_number: String(orderNumber),
    customer: {
      firstname: text_(data.name),
      lastname: text_(data.surname),
      phone: text_(data.phone),
      email: text_(data.email)
    },
    shipping: {
      city: text_(data.city),
      warehouse: text_(data.warehouse),
      comment: buildOrderComment_(data, notes)
    },
    products: parts.products
  };

  var courier = courierShipping_(data);

  if (courier) {
    payload.shipping.warehouse = '';
    payload.shipping.type = courier.type;
    payload.shipping.street = courier.street;
    payload.shipping.street_ref = courier.street_ref;
    payload.shipping.house = courier.house;
    payload.shipping.flat = courier.flat;
  } else if (shippingType_(data)) {
    payload.shipping.type = shippingType_(data);
  }

  /* Скриншот оплаты на ФОП (клиент 18.09, `#722615`). Поле `payment_screenshot`
     в эндпоинт добавил их программист 18.09 (чат интеграции `#27`-`#32`): base64,
     с префиксом data URL или без. Витрина шлёт JPEG до 1280 px. */
  var screenshot = text_(data.paymentScreenshot);
  if (/^data:image\//.test(screenshot)) {
    payload.payment_screenshot = screenshot;
  }

  /* Значок F в опенкарте. Раньше их модуль зажигал его по строке скидки, а она
     с v22 не уходит; программист 18.09 (`#34`) завёл поле в корне: `fop: true`,
     при false можно не слать. */
  if (/так/i.test(text_(data.fop))) {
    payload.fop = true;
  }

  /* Метки в OpenCart. Форму подтвердили опытом 08.09, тестовый заказ 46622:
     UTM они читают ТОЛЬКО вложенным объектом `utm`, плоские `utm_source` рядом
     проиграли вложенным и в колонки не попали. Контракт приёма заказов OpenCart
     передаёт владелец отдельно.

     Идентификаторы клика (gclid, fbclid, ttclid) не шлём: колонок под них
     у них нет, а придумывать имена вслепую - тот же промах, что был с UTM. */
  var utm = {};

  UTM_FIELDS.forEach(function (field) {
    var value = marks[field.key];

    if (value) {
      utm[field.key.substring('utm_'.length)] = value;
    }
  });

  var referer = text_(attributionOf_(data).referer) || text_(data.referer);
  var clicked = CLICK_ID_FIELDS.some(function (field) {
    return marks[field.key];
  });

  if (!Object.keys(utm).length && !clicked && !referer) {
    utm.source = UTM_SOURCE_DIRECT;
  }

  if (Object.keys(utm).length) {
    payload.utm = utm;
  }

  /* Источник перехода - верхним полем, не внутри utm: тестовый заказ 46622
     показал именно такую форму. Витрина кладёт его в attribution первым
     касанием и только чужой, наш же домен туда не попадает.

     Пусто - шлём `missing`, а не пропускаем поле: колонка тогда читается
     как «зашли напрямую», а не как «мы ничего не передали». Разница важная,
     на пустых колонках 09.09 уже был разбор. */
  payload.referer = referer || REFERER_DIRECT;

  if (fees.matches) {
    payload.options = fees.options;
    payload.total = fees.expected;
  }

  /* Пометки возвращаем отдельно: при повторной отправке комментарий собирается
     заново, и служебный блок должен остаться первым. */
  return { payload: payload, notes: notes, data: data };
}

/**
 * Достаёт артикулы из ошибки «Products not found by model: A, B».
 * Проверено на их эндпоинте 04.09: перечисляются только ненайденные,
 * и весь заказ отклоняется целиком, даже если остальные товары настоящие.
 */
function parseMissingModels_(errorText) {
  var text = text_(errorText);
  var marker = 'Products not found by model:';
  var at = text.indexOf(marker);

  if (at === -1) {
    return [];
  }

  var tail = text.slice(at + marker.length);
  var parts = tail.split(',');
  var models = [];

  for (var i = 0; i < parts.length; i++) {
    /* Пунктуация вокруг списка снимается. Формат с точкой в конце живьём
       не видели, но артикул «378.» не совпал бы ни с одной позицией заказа,
       и повтор без выпавших позиций молча не состоялся бы. */
    var model = parts[i].replace(/^[\s"'«]+/, '').replace(/[\s"'».,;:]+$/, '');

    if (model) {
      models.push(model);
    }
  }

  return models;
}

/**
 * Убирает из заказа позиции, которых нет в каталоге OpenCart, и дописывает их
 * в комментарий, чтобы менеджер добавил руками.
 *
 * Требование клиента 03.09: заказ должен доходить, даже если товар на сайте есть,
 * а в OpenCart его завести забыли. Их эндпоинт отклоняет такой заказ целиком,
 * поэтому чиним на своей стороне.
 */
function dropMissingProducts_(built, missing) {
  var payload = built.payload;
  var kept = [];
  var dropped = [];

  for (var i = 0; i < payload.products.length; i++) {
    var product = payload.products[i];
    var isMissing = false;

    for (var j = 0; j < missing.length; j++) {
      if (product.model === missing[j]) {
        isMissing = true;
        break;
      }
    }

    if (isMissing) {
      dropped.push(product);
    } else {
      kept.push(product);
    }
  }

  if (!kept.length || !dropped.length) {
    return null;
  }

  var lines = [];

  for (var k = 0; k < dropped.length; k++) {
    lines.push(
      dropped[k].model + ', ' + dropped[k].quantity + ' шт, '
      + (dropped[k].price * dropped[k].quantity) + ' грн'
    );
  }

  var note = 'НЕ ПЕРЕДАНО, нет в каталоге: ' + lines.join('; ')
    + '. Добавьте вручную.';

  if (payload.total) {
    note += ' Полная сумма заказа: ' + payload.total + ' грн.';
  }

  var next = {
    source: payload.source,
    order_number: payload.order_number,
    customer: payload.customer,
    shipping: {
      city: payload.shipping.city,
      warehouse: payload.shipping.warehouse,
      comment: buildOrderComment_(built.data, built.notes.concat([note]))
    },
    products: kept
  };

  /* Курьерская доставка переезжает вместе с остальным: без улицы и дома
     заказ с выпавшей позицией остался бы без адреса. */
  ['type', 'street', 'street_ref', 'house', 'flat'].forEach(function (key) {
    if (payload.shipping.hasOwnProperty(key)) {
      next.shipping[key] = payload.shipping[key];
    }
  });

  /* Метки переносим тоже: этот объект собирается заново, и без строчки ниже
     заказ с выпавшей позицией уехал бы в OpenCart без источника трафика. */
  if (payload.utm) {
    next.utm = payload.utm;
  }

  if (payload.referer) {
    next.referer = payload.referer;
  }

  /* Доплаты и итог переносим как есть, хотя состав стал короче.
     Иначе в заказе окажется заниженная сумма, и менеджер будет работать по ней,
     а покупатель заплатит другую. Сумма должна быть та, что человек реально
     должен, а недостающую позицию менеджер добавит по комментарию выше.
     Проверено 04.09 на заказе 46553: без этого в «Всего» стояло 193 вместо 767. */
  if (payload.options) {
    next.options = payload.options;
  }

  if (payload.total) {
    next.total = payload.total;
  }

  return { payload: next, dropped: dropped };
}

/**
 * Отправляет заказ в OpenCart.
 *
 * Вызывается ПОСЛЕ Telegram и никогда не роняет заявку: любая неудача попадает
 * в лог и в ответ, но покупатель уже получил подтверждение, а менеджер - сообщение.
 * Возвращает объект с итогом, чтобы вызывающий мог его залогировать.
 */
/* Старый limans.shop клал "Залишити повідомлення" в "Продажі → Повідомлення" OpenCart,
   клиент 19.11 (`#735207`) попросил так же; не дошло - заявка всё равно в группе клиента. */
function sendMessageToOpenCart_(data, project, config, isTest) {
  var subject = text_(data.subject);

  if (!project || project.name !== 'LIMANS' || subject.indexOf('Заміна аромату') === -1) {
    return null;
  }

  if (isTest) {
    return { ok: false, reason: 'проба: в боевую базу клиента не отправляем' };
  }

  if (!/\/create$/.test(config.opencart.url)) {
    return { ok: false, reason: 'адрес заказов OpenCart не кончается на /create' };
  }

  var body = cleanMessageBody_(data.message);
  var result = sendToOpenCart_({
    name: text_(data.name),
    phone: text_(data.phone),
    subject: body ? 'Заміна аромату: ' + body : 'Заміна аромату',
    source: project.source
  }, config, project, config.opencart.url.replace(/\/create$/, '/message'));

  return result.skipped ? { ok: false, reason: result.reason } : result;
}

function sendToOpenCart_(payload, config, project, url) {
  var settings = config.opencart;
  var toggle = settings.switchFor(project);

  if (toggle.value.toLowerCase() !== 'on') {
    return {
      skipped: true,
      reason: toggle.value
        ? toggle.key + ' задан как «' + toggle.value
          + '», а включает только значение on'
        : toggle.key + ' не задан в свойствах скрипта, пересылка выключена'
    };
  }

  var missing = [];

  if (!settings.url) {
    missing.push('OPENCART_ORDER_URL');
  }

  if (!settings.token) {
    missing.push('OPENCART_TOKEN');
  }

  if (missing.length) {
    return {
      skipped: true,
      reason: 'не задано в свойствах скрипта: ' + missing.join(' и ')
    };
  }

  var lastError = '';

  for (var attempt = 1; attempt <= OPENCART_ATTEMPTS; attempt++) {
    try {
      var response = UrlFetchApp.fetch(url || settings.url, {
        method: 'post',
        contentType: 'application/json',
        headers: { Authorization: 'Bearer ' + settings.token },
        payload: JSON.stringify(payload),
        muteHttpExceptions: true
      });

      var code = response.getResponseCode();
      var body = response.getContentText() || '';
      var parsed = null;

      try {
        parsed = JSON.parse(body);
      } catch (ignore) {
        parsed = null;
      }

      if (code === 200 && parsed && parsed.success) {
        return {
          ok: true,
          orderId: parsed.order_id,
          duplicate: parsed.duplicate === true
        };
      }

      /* Тело ответа и текст исключения - только в лог. Адрес скрипта публичный,
         он лежит в коде сайта, и всё, что попадёт в ответ, увидит любой,
         кто в этот адрес постучится. */
      console.error('OpenCart ответил HTTP ' + code + ': ' + body);
      lastError = 'OpenCart ответил HTTP ' + code;

      /* Ошибка данных: повтор не поможет, ответ у них детерминированный.
         Их собственный текст ошибки в ответе нужен - по нему собирается повтор
         без ненайденных позиций и предупреждение менеджеру. */
      if (parsed && parsed.error) {
        return { ok: false, error: parsed.error };
      }
    } catch (error) {
      console.error('OpenCart, попытка ' + attempt + ': ' + error);
      lastError = 'сеть или таймаут при обращении к OpenCart';
    }

    if (attempt < OPENCART_ATTEMPTS) {
      Utilities.sleep(attempt * 500);
    }
  }

  return { ok: false, error: lastError };
}

/** LUX-PARFUM -> LUX_PARFUM, чтобы получалось имя свойства. */
function suffix_(project) {
  return (project.key || project.name).replace(/-/g, '_');
}

/**
 * Опознаёт проект: сначала явное поле project (его шлёт top-parfum),
 * потом домен из site/source, потом левая часть subject до тире.
 * Ничего не совпало - null, никакого запасного проекта.
 */
function matchProject_(data) {
  var byAlias = findProjectByAlias_(normalizeName_(data.project));
  if (byAlias) {
    return byAlias;
  }

  var host = hostFrom_(data.site || data.source);
  for (var i = 0; i < PROJECTS.length; i++) {
    if (PROJECTS[i].hosts.indexOf(host) !== -1) {
      return PROJECTS[i];
    }
  }

  return findProjectByAlias_(normalizeName_(text_(data.subject).split('—')[0]));
}

/**
 * Проект заявки. Ничего не опознали - берём первый проект и пишем в лог:
 * заявку лучше показать менеджеру под чужим именем, чем потерять.
 */
function resolveProject_(data) {
  var project = matchProject_(data);

  if (project) {
    return project;
  }

  console.warn('Проект не опознан: project=' + text_(data.project)
    + ' site=' + text_(data.site) + ' subject=' + text_(data.subject));

  return PROJECTS[0];
}

function findProjectByAlias_(name) {
  if (!name) {
    return null;
  }

  for (var i = 0; i < PROJECTS.length; i++) {
    if (PROJECTS[i].aliases.indexOf(name) !== -1) {
      return PROJECTS[i];
    }
  }

  return null;
}

function normalizeName_(value) {
  return text_(value).toUpperCase().replace(/\s+/g, ' ');
}

/* ------------------------------------------------------------------ */
/* Мелочи                                                              */
/* ------------------------------------------------------------------ */

/** Тело запроса приходит как text/plain с JSON внутри. */
function parsePayload_(e) {
  var raw = e && e.postData && e.postData.contents;

  if (raw) {
    return JSON.parse(raw);
  }

  return (e && e.parameter) || {};
}

/** Добавляет строку, только если значение непустое. */
function appendIfValue_(lines, prefix, value) {
  var text = text_(value);

  if (text) {
    lines.push(prefix + esc_(text));
  }
}

/** https://lux-parfum.shop/store?x=1 -> lux-parfum.shop */
function hostFrom_(url) {
  return text_(url)
    .replace(/^https?:\/\//i, '')
    .split(/[/?#]/)[0]
    .replace(/^www\./i, '')
    .toLowerCase();
}

function safeDecode_(value) {
  try {
    return decodeURIComponent(value);
  } catch (error) {
    return String(value == null ? '' : value);
  }
}

function text_(value) {
  return value == null ? '' : String(value).trim();
}

/** Экранирование под parse_mode: HTML. */
function esc_(value) {
  return text_(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function kyivNow_() {
  return Utilities.formatDate(new Date(), 'Europe/Kyiv', 'dd.MM.yyyy HH:mm');
}

/** CacheService в тестах и в редакторе может быть недоступен. */
function tryCache_() {
  try {
    return CacheService.getScriptCache();
  } catch (error) {
    return null;
  }
}

function json_(value) {
  return ContentService
    .createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ------------------------------------------------------------------ */
/* Ручные операции. Запускаются из редактора, сайтом не вызываются      */
/* ------------------------------------------------------------------ */

/**
 * Отправляет пробное сообщение по одному на проект.
 * Первое, что нужно запустить после установки свойств.
 *
 * Уходит в TELEGRAM_CHAT_ID_TEST, если он задан, и только иначе - в боевую группу.
 * Смысл: настройку можно проверить, не мусоря у менеджеров клиента,
 * и при этом не перекладывая свойства туда-сюда.
 */
function adminSendTestMessage() {
  var config = readConfig_();
  var toTest = Boolean(text_(
    PropertiesService.getScriptProperties().getProperty('TELEGRAM_CHAT_ID_TEST')
  ));

  console.log(toTest
    ? 'Пробные сообщения идут в тестовую группу, TELEGRAM_CHAT_ID_TEST задан.'
    : 'TELEGRAM_CHAT_ID_TEST не задан - пробные сообщения пойдут В БОЕВУЮ ГРУППУ.');

  PROJECTS.forEach(function (project) {
    var message = buildMessage_({ type: 'test' }, {
      project: project,
      orderNumber: '',
      isTest: toTest
    });
    sendToTelegram_(message, project, config, toTest);
    console.log('Пробное сообщение отправлено: ' + project.name);
  });
}

/**
 * Печатает рубильник целиком и по кодам символов.
 *
 * Значение не секретное, а глазами «on» не отличить от «оn» с кириллической о
 * или от «on » с неразрывным пробелом, и тогда рубильник выглядит включённым,
 * а пересылки нет.
 */
function showToggle_(props, key) {
  var raw = props.getProperty(key);

  if (raw === null) {
    console.log(key + ': НЕ ЗАДАН');
    return;
  }

  var codes = [];

  for (var i = 0; i < raw.length; i++) {
    codes.push(raw.charCodeAt(i));
  }

  console.log(key + ': «' + raw + '», ' + raw.length + ' симв., коды ['
    + codes.join(', ') + ']'
    + ' -> ' + (text_(raw).toLowerCase() === 'on' ? 'ВКЛЮЧЕНО' : 'выключено')
    + '. Включает только on, это коды [111, 110]');
}

/**
 * Показывает, что настроено, не раскрывая значений.
 */
function adminShowConfig() {
  var props = PropertiesService.getScriptProperties();

  [
    'TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID', 'TELEGRAM_THREAD_ID',
    'OPENCART_ORDER_URL', 'OPENCART_TOKEN'
  ].forEach(function (key) {
    var value = text_(props.getProperty(key));
    console.log(key + ': ' + (value ? 'задан, ' + value.length + ' символов' : 'НЕ ЗАДАН'));
  });

  showToggle_(props, 'OPENCART_ENABLED');

  PROJECTS.forEach(function (project) {
    showToggle_(props, 'OPENCART_ENABLED_' + suffix_(project));
  });

  /* Что решит на самом деле: свойство проекта старше общего, и глядя на два
     ключа по отдельности это не видно. */
  var config = readConfig_();

  PROJECTS.forEach(function (project) {
    var toggle = config.opencart.switchFor(project);
    console.log(project.name + ' -> решает ' + toggle.key + ', пересылка '
      + (toggle.value.toLowerCase() === 'on' ? 'ВКЛЮЧЕНА' : 'выключена'));
  });

  PROJECTS.forEach(function (project) {
    console.log(project.counter + ': ' + (props.getProperty(project.counter) || 'не засеян'));
  });
}

/**
 * Ставит счётчики заказов. Значение - номер ПОСЛЕДНЕГО выданного заказа,
 * следующая заявка получит на единицу больше.
 * Понижение существующего счётчика не делается: назад нумерация не идёт.
 */
function adminSeedOrderNumbers() {
  var seed = {
    LUX_PARFUM_ORDER_NUMBER: 10030,
    TOP_PARFUM_ORDER_NUMBER: 10030
  };

  var props = PropertiesService.getScriptProperties();

  Object.keys(seed).forEach(function (key) {
    var current = Number(props.getProperty(key) || 0);

    if (current >= seed[key]) {
      console.log(key + ': уже ' + current + ', не трогаем');
      return;
    }

    props.setProperty(key, String(seed[key]));
    console.log(key + ': ' + current + ' -> ' + seed[key]);
  });
}
