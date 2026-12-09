/**
 * Проверка скрипта заявок без деплоя.
 *
 * Apps Script локально не запускается, поэтому src/main.gs выполняется
 * в песочнице node с заглушками вместо PropertiesService, LockService,
 * CacheService и UrlFetchApp. Это позволяет проверить именно то, что ломалось
 * у предыдущих версий: формат сообщения, нумерацию и поведение при сбое.
 *
 * Запуск: node gateway/apps-script/test/message.test.js
 */

'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const nodeAssert = require('assert');

const SOURCE = path.join(__dirname, '..', 'src', 'main.gs');

let passed = 0;
const failures = [];

function check(name, fn) {
  try {
    fn();
    passed++;
  } catch (error) {
    failures.push({ name, error });
  }
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message || 'условие не выполнено');
  }
}

function assertEqual(actual, expected, message) {
  if (actual !== expected) {
    throw new Error(
      (message || 'значения не совпали') +
      '\n--- ожидалось ---\n' + expected +
      '\n--- получено ---\n' + actual
    );
  }
}

/* ------------------------------------------------------------------ */
/* Песочница                                                           */
/* ------------------------------------------------------------------ */

/**
 * Поднимает свежий экземпляр скрипта.
 *
 * @param {Object} options
 *   properties - начальные свойства скрипта;
 *   responses  - очередь ответов Telegram, каждый {code, body} или Error;
 *   lock       - false, если блокировку взять нельзя.
 */
function loadScript(options) {
  const opts = options || {};
  const properties = Object.assign({}, opts.properties);
  const responses = (opts.responses || []).slice();
  const requests = [];
  const cache = new Map();
  const logs = { warn: [], error: [], log: [] };

  const sandbox = {
    console: {
      log: (m) => logs.log.push(String(m)),
      warn: (m) => logs.warn.push(String(m)),
      error: (m) => logs.error.push(String(m))
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (key) => (key in properties ? properties[key] : null),
        setProperty: (key, value) => {
          properties[key] = String(value);
        },
        deleteProperty: (key) => {
          delete properties[key];
        }
      })
    },
    LockService: {
      getScriptLock: () => ({
        tryLock: () => opts.lock !== false,
        releaseLock: () => {}
      })
    },
    CacheService: {
      getScriptCache: () => ({
        get: (key) => (cache.has(key) ? cache.get(key) : null),
        put: (key, value) => cache.set(key, String(value)),
        remove: (key) => cache.delete(key)
      })
    },
    UrlFetchApp: {
      fetch: (url, params) => {
        requests.push({ url, body: JSON.parse(params.payload) });

        let next = responses.length
          ? responses.shift()
          : { code: 200, body: '{"ok":true}' };

        /* Функция в очереди - способ заглянуть в состояние скрипта в момент запроса,
           а не после него. Нужно для проверок вида «метка о повторе уже стоит». */
        if (typeof next === 'function') {
          next = next();
        }

        if (next instanceof Error) {
          throw next;
        }

        return {
          getResponseCode: () => next.code,
          getContentText: () => next.body
        };
      }
    },
    Utilities: {
      sleep: () => {},
      /* Время в сообщении заявки постоянное - иначе эталон №10000 не сравнить.
         А вот счётчикам барабана нужна настоящая дата: она у них в ключе.
         Киев в сентябре это UTC+3, переводов часов внутри тестов нет. */
      formatDate: (date, zone, format) => {
        const kyiv = new Date(date.getTime() + 3 * 60 * 60 * 1000);
        const year = kyiv.getUTCFullYear();
        const month = String(kyiv.getUTCMonth() + 1).padStart(2, '0');
        const day = String(kyiv.getUTCDate()).padStart(2, '0');
        const hours = String(kyiv.getUTCHours()).padStart(2, '0');
        const minutes = String(kyiv.getUTCMinutes()).padStart(2, '0');

        if (format === 'yyyy-MM-dd') { return year + '-' + month + '-' + day; }
        if (format === 'dd.MM.yyyy') { return day + '.' + month + '.' + year; }
        if (format === 'HH:mm') { return hours + ':' + minutes; }

        return '02.09.2026 21:00';
      }
    },
    ContentService: {
      MimeType: { JSON: 'JSON' },
      createTextOutput: (text) => ({
        setMimeType: () => ({ getContent: () => text })
      })
    }
  };

  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(SOURCE, 'utf8'), sandbox, { filename: SOURCE });

  return { sandbox, properties, requests, logs, cache };
}

/** Убирает теги, чтобы сравнивать с тем, что видит менеджер в Telegram. */
function plain(html) {
  return html.replace(/<\/?b>/g, '');
}

/** Разбирает JSON-ответ doPost. */
function readResponse(output) {
  return JSON.parse(output.getContent());
}

/* ------------------------------------------------------------------ */
/* Данные                                                              */
/* ------------------------------------------------------------------ */

const CONFIGURED = {
  TELEGRAM_BOT_TOKEN: '123:TEST',
  TELEGRAM_CHAT_ID: '-1001'
};

/** Заявка ровно того вида, каким клиент задал эталон №10000. */
function referenceOrder() {
  return {
    type: 'order',
    subject: 'LUX-PARFUM — Замовлення',
    name: 'Тест',
    surname: '',
    phone: '+38 (063) 123-45-67',
    city: 'Тест',
    warehouse: 'Тестове відділення',
    comment: '',
    premiumSet: 'Ні',
    fop: 'Оплата на ФОП - Так',
    fopDiscount: '',
    items: '144',
    fees: '',
    total: '197 грн',
    site: 'https://lux-parfum.shop/store',
    context: '',
    orderNumber: '',
    transaction_id: 'LUX-TEST-0001',
    value: 197,
    currency: 'UAH',
    ecommerceItems: [],
    attribution: {
      utm_source: 'test',
      utm_medium: 'test',
      utm_campaign: 'fop_check',
      utm_content: 'mobile',
      utm_term: 'test_order'
    }
  };
}

const REFERENCE_MESSAGE = [
  '🛒 НОВЕ ЗАМОВЛЕННЯ',
  '🔢 Номер замовлення: 10000',
  'LUX-PARFUM',
  '🌐 Сайт: lux-parfum.shop',
  '',
  '👤 Ім’я: Тест',
  '📞 Телефон: +38 (063) 123-45-67',
  '📍 Місто: Тест',
  '📦 Нова пошта: Тестове відділення',
  '💳 Оплата на ФОП: Так',
  '🧴 Що замовив: 144',
  '💰 Сума: 197 грн',
  '',
  '📊 UTM-МІТКИ',
  '• UTM Source: test',
  '• UTM Medium: test',
  '• UTM Campaign: fop_check',
  '• UTM Content: mobile',
  '• UTM Term: test_order'
].join('\n');

function post(script, payload) {
  return script.sandbox.doPost({
    postData: { contents: JSON.stringify(payload) }
  });
}

/* ------------------------------------------------------------------ */
/* Формат сообщения                                                    */
/* ------------------------------------------------------------------ */

check('эталон №10000 воспроизводится строка в строку', () => {
  const script = loadScript({ properties: CONFIGURED });
  const lux = script.sandbox.PROJECTS[0];

  const message = script.sandbox.buildMessage_(referenceOrder(), {
    project: lux,
    orderNumber: 10000
  });

  assertEqual(plain(message), REFERENCE_MESSAGE);
});

check('премиум-набор и коментар печатаются - то, чего не делал старый скрипт', () => {
  const script = loadScript({ properties: CONFIGURED });
  const data = referenceOrder();
  data.premiumSet = 'Так, 119 грн';
  data.comment = 'Подзвоніть після 18:00';

  const message = plain(script.sandbox.buildMessage_(data, {
    project: script.sandbox.PROJECTS[0],
    orderNumber: 10008
  }));

  assert(message.includes('⭐️ Преміальний набір: Так, 119 грн'), 'нет строки про набор');
  assert(message.includes('💬 Коментар: Подзвоніть після 18:00'), 'нет строки с комментарием');
  assert(
    message.indexOf('⭐️') < message.indexOf('💰 Сума'),
    'набор должен идти перед суммой'
  );
});

check('ФОП: без галочки строки нет вообще - клиент 02.09, 16:27', () => {
  const script = loadScript({ properties: CONFIGURED });
  const project = script.sandbox.PROJECTS[0];

  const off = referenceOrder();
  off.fop = 'Оплата на ФОП - Ні';
  off.fopDiscount = '';
  assert(
    !plain(script.sandbox.buildMessage_(off, { project, orderNumber: 1 })).includes('ФОП'),
    'строка ФОП пришла, хотя галочки нет'
  );

  const on = referenceOrder();
  on.fopDiscount = '15 грн';
  const message = plain(script.sandbox.buildMessage_(on, { project, orderNumber: 1 }));
  assert(message.includes('💳 Оплата на ФОП: Так'), 'строка ФОП пропала при галочке');
  /* Решение клиента 02.09 в 16:27 касалось только строки «Оплата на ФОП»:
     «Если не выбрал, тогда строку не нужно. Если выбрал, тогда строка есть».
     Про сумму скидки он не говорил, и с 04.09 она печатается: без неё сумма
     при ФОП не сходится с составом заказа. */
  assert(message.includes('🏷 Знижка ФОП: -15 грн'), 'скидка нужна, иначе сумма не сходится');
  assert(message.includes('💰 Без знижки: '), 'менеджер должен видеть сумму, которая ушла в опенкарт: ' + message);
});

check('доплаты печатаются коротко, без арифметики витрины', () => {
  const script = loadScript({ properties: CONFIGURED });
  const project = script.sandbox.PROJECTS[0];
  const data = referenceOrder();
  data.fees = 'Флакон: 3 × 11 = 33 грн; Спрей: 3 × 11 = 33 грн; Пакування: 23 грн';

  const message = plain(script.sandbox.buildMessage_(data, { project, orderNumber: 1 }));

  assert(message.includes('🧾 Доплати: флакон 33, спрей 33, пакування 23'), 'доплаты одной строкой');
  assert(!message.includes('× 11'), 'арифметика витрины менеджеру не нужна');
  assert(
    message.indexOf('🧾 Доплати') < message.indexOf('💰 Сума'),
    'доплаты идут перед суммой'
  );
});

check('нераспознанная строка доплат печатается как есть, а не теряется', () => {
  const script = loadScript({ properties: CONFIGURED });
  const project = script.sandbox.PROJECTS[0];
  const data = referenceOrder();
  data.fees = 'Що завгодно, чого ми не очікували';

  const message = plain(script.sandbox.buildMessage_(data, { project, orderNumber: 1 }));

  assert(message.includes('Що завгодно, чого ми не очікували'), 'строка не должна пропасть');
});

check('без доплат строки нет вообще', () => {
  const script = loadScript({ properties: CONFIGURED });
  const project = script.sandbox.PROJECTS[0];
  const data = referenceOrder();
  data.fees = '';

  assert(
    !plain(script.sandbox.buildMessage_(data, { project, orderNumber: 1 })).includes('Доплати'),
    'пустая строка доплат строки не создаёт'
  );
});

check('коды позиций уходят как есть, с повторами по количеству', () => {
  const script = loadScript({ properties: CONFIGURED });
  const data = referenceOrder();
  data.items = '54, 54, 54, 12';

  const message = plain(script.sandbox.buildMessage_(data, {
    project: script.sandbox.PROJECTS[0],
    orderNumber: 10008
  }));

  assert(message.includes('🧴 Що замовив: 54, 54, 54, 12'), 'повторы кодов схлопнулись');
});

check('без меток блок всё равно виден', () => {
  const script = loadScript({ properties: CONFIGURED });
  const data = referenceOrder();
  data.attribution = {};

  const message = plain(script.sandbox.buildMessage_(data, {
    project: script.sandbox.PROJECTS[0],
    orderNumber: 10008
  }));

  assert(message.includes('📊 UTM-МІТКИ'), 'блок меток пропал');
  assert(message.includes('• Без міток, прямий захід'), 'нет пояснения про отсутствие меток');
});

check('метки подхватываются из адреса, когда attribution пуст', () => {
  const script = loadScript({ properties: CONFIGURED });
  const data = referenceOrder();
  data.attribution = {};
  data.source = 'https://lux-parfum.shop/?utm_source=facebook&utm_campaign=sale%20autumn&fbclid=XYZ';

  const message = plain(script.sandbox.buildMessage_(data, {
    project: script.sandbox.PROJECTS[0],
    orderNumber: 10008
  }));

  assert(message.includes('• UTM Source: facebook'), 'utm_source из адреса не подхвачен');
  assert(message.includes('• UTM Campaign: sale autumn'), 'значение не раскодировано');
  assert(message.includes('• Facebook Click ID: XYZ'), 'fbclid не напечатан');
});

check('разметка в данных покупателя экранируется, сообщение не рвётся', () => {
  const script = loadScript({ properties: CONFIGURED });
  const data = referenceOrder();
  data.name = '<b>Тест</b> & Ко';

  const message = script.sandbox.buildMessage_(data, {
    project: script.sandbox.PROJECTS[0],
    orderNumber: 10008
  });

  assert(message.includes('&lt;b&gt;Тест&lt;/b&gt; &amp; Ко'), 'имя не экранировано');
});

check('обратная связь и сообщение из подвала имеют свои шапки', () => {
  const script = loadScript({ properties: CONFIGURED });
  const project = script.sandbox.PROJECTS[0];

  const callback = plain(script.sandbox.buildMessage_({
    type: 'callback',
    name: 'Іван',
    phone: '0675551122',
    subject: 'LUX-PARFUM — Зворотний зв’язок'
  }, { project, orderNumber: '' }));

  assert(callback.startsWith('📞 ЗВОРОТНИЙ ЗВ’ЯЗОК'), 'не та шапка у обратной связи');
  assert(callback.includes('📞 Телефон: 0675551122'), 'нет телефона');
  assert(callback.includes('🕒 02.09.2026 21:00'), 'нет времени');

  const message = plain(script.sandbox.buildMessage_({
    type: 'message',
    phone: '0675551122',
    message: 'Проєкт: LUX-PARFUM\nСайт: lux-parfum.shop\nПитання'
  }, { project, orderNumber: '' }));

  assert(message.startsWith('💬 ПОВІДОМЛЕННЯ ІЗ САЙТУ'), 'не та шапка у сообщения');
  assert(message.includes('Питання'), 'текст сообщения потерян');
});

check('обратная связь и сообщение несут название проекта и домен', () => {
  const script = loadScript({ properties: CONFIGURED });
  const project = script.sandbox.PROJECTS[0];

  const callback = plain(script.sandbox.buildMessage_({
    type: 'callback',
    name: 'Іван',
    phone: '0675551122',
    site: 'https://lux-parfum.shop/'
  }, { project, orderNumber: '' }));

  assert(callback.includes('LUX-PARFUM'), 'нет названия проекта');
  assert(callback.includes('🌐 Сайт: lux-parfum.shop'), 'нет домена');
});

check('служебные строки формы подвала не дублируются в теле', () => {
  const script = loadScript({ properties: CONFIGURED });

  const message = plain(script.sandbox.buildMessage_({
    type: 'message',
    phone: '0675551122',
    site: 'https://lux-parfum.shop/',
    message: 'Проєкт: LUX-PARFUM\nСайт: lux-parfum.shop\nЧи є Baccarat 540?'
  }, { project: script.sandbox.PROJECTS[0], orderNumber: '' }));

  assert(message.includes('Чи є Baccarat 540?'), 'вопрос покупателя потерян');
  assertEqual(
    (message.match(/lux-parfum\.shop/g) || []).length,
    1,
    'домен напечатан больше одного раза'
  );
  assert(!message.includes('Проєкт: LUX-PARFUM'), 'служебная строка осталась в теле');
});

check('у обратной связи без меток блока UTM нет вовсе', () => {
  const script = loadScript({ properties: CONFIGURED });

  const message = plain(script.sandbox.buildMessage_({
    type: 'callback',
    name: 'Іван',
    phone: '0675551122',
    site: 'https://lux-parfum.shop/'
  }, { project: script.sandbox.PROJECTS[0], orderNumber: '' }));

  assert(!message.includes('UTM'), 'заглушка про метки попала в обратную связь');
});

/* ------------------------------------------------------------------ */
/* Нумерация                                                           */
/* ------------------------------------------------------------------ */

check('первый номер выше нижней границы, дальше по одному', () => {
  const script = loadScript({ properties: CONFIGURED });
  const floor = script.sandbox.ORDER_NUMBER_FLOOR;

  const first = readResponse(post(script, referenceOrder()));
  assertEqual(first.orderNumber, String(floor + 1), 'первый номер не ' + (floor + 1));

  const second = referenceOrder();
  second.transaction_id = 'LUX-TEST-0002';
  assertEqual(
    readResponse(post(script, second)).orderNumber,
    String(floor + 2),
    'второй номер не ' + (floor + 2)
  );
});

check('счётчики проектов независимы', () => {
  const script = loadScript({
    properties: Object.assign({}, CONFIGURED, {
      LUX_PARFUM_ORDER_NUMBER: '10050',
      TOP_PARFUM_ORDER_NUMBER: '10200'
    })
  });

  const lux = readResponse(post(script, referenceOrder()));
  assertEqual(lux.orderNumber, '10051', 'счётчик люкса не продолжился');

  const top = referenceOrder();
  top.transaction_id = 'TOP-TEST-0001';
  top.project = 'TOP PARFUM';
  top.site = 'https://top-parfum.shop/';
  assertEqual(readResponse(post(script, top)).orderNumber, '10201', 'счётчик топа не продолжился');
  assertEqual(script.properties.LUX_PARFUM_ORDER_NUMBER, '10051', 'заказ топа сдвинул счётчик люкса');
});

check('номер не выдаётся заявкам без заказа', () => {
  const script = loadScript({ properties: CONFIGURED });

  const answer = readResponse(post(script, {
    type: 'callback',
    name: 'Іван',
    phone: '0675551122',
    site: 'https://lux-parfum.shop/'
  }));

  assertEqual(answer.ok, true);
  assert(!('orderNumber' in answer), 'обратной связи выдан номер заказа');
  assertEqual(script.properties.LUX_PARFUM_ORDER_NUMBER, undefined, 'счётчик сдвинулся зря');
});

check('повтор той же заявки не создаёт второй заказ', () => {
  const script = loadScript({ properties: CONFIGURED });

  const first = readResponse(post(script, referenceOrder()));
  const again = readResponse(post(script, referenceOrder()));

  assertEqual(again.orderNumber, first.orderNumber, 'повтору выдан новый номер');
  assertEqual(again.duplicate, true, 'повтор не помечен');
  assertEqual(script.requests.length, 1, 'сообщение ушло дважды');
});

check('несостоявшаяся отправка не прожигает номер', () => {
  const script = loadScript({
    properties: CONFIGURED,
    responses: [
      { code: 400, body: '{"ok":false,"description":"chat not found"}' }
    ]
  });

  const floor = script.sandbox.ORDER_NUMBER_FLOOR;
  const answer = readResponse(post(script, referenceOrder()));

  assertEqual(answer.ok, false, 'провал отправки выдан за успех');
  assertEqual(script.properties.LUX_PARFUM_ORDER_NUMBER, String(floor), 'счётчик не откачен');

  const next = loadScript({ properties: Object.assign({}, CONFIGURED, script.properties) });
  assertEqual(
    readResponse(post(next, referenceOrder())).orderNumber,
    String(floor + 1),
    'в нумерации осталась дыра'
  );
});

check('заявка не теряется, если блокировку взять не удалось', () => {
  const script = loadScript({ properties: CONFIGURED, lock: false });

  const answer = readResponse(post(script, referenceOrder()));

  assertEqual(answer.ok, true, 'заявка потеряна из-за блокировки');
  assertEqual(answer.orderNumber, String(script.sandbox.ORDER_NUMBER_FLOOR + 1));
  assert(script.logs.warn.some((line) => line.includes('блокировка не взята')), 'случай не залогирован');
});

/* ------------------------------------------------------------------ */
/* Определение проекта                                                 */
/* ------------------------------------------------------------------ */

check('проект определяется по полю, по домену и по теме', () => {
  const script = loadScript({ properties: CONFIGURED });
  const resolve = script.sandbox.resolveProject_;

  assertEqual(resolve({ project: 'TOP PARFUM' }).name, 'TOP-PARFUM', 'поле project не сработало');
  assertEqual(resolve({ site: 'https://www.top-parfum.shop/store?a=1' }).name, 'TOP-PARFUM', 'домен не сработал');
  assertEqual(resolve({ subject: 'LUX-PARFUM — Замовлення' }).name, 'LUX-PARFUM', 'тема не сработала');
});

check('неопознанный проект не роняет заявку, но попадает в лог', () => {
  const script = loadScript({ properties: CONFIGURED });

  const data = referenceOrder();
  delete data.subject;
  data.site = 'https://unknown-shop.example/';

  const answer = readResponse(post(script, data));

  assertEqual(answer.ok, true, 'заявка с чужого домена потеряна');
  assert(script.logs.warn.some((line) => line.includes('Проект не опознан')), 'нет предупреждения в логе');
});

/* ------------------------------------------------------------------ */
/* Защита боевой группы от тестовых заявок                             */
/* ------------------------------------------------------------------ */

check('заявка env:test без TELEGRAM_CHAT_ID_TEST отклоняется, а не летит в боевую группу', () => {
  const script = loadScript({ properties: CONFIGURED });

  const data = referenceOrder();
  data.env = 'test';

  const answer = readResponse(post(script, data));

  assertEqual(answer.ok, false, 'тестовая заявка принята при ненастроенном тестовом чате');
  assert(/TELEGRAM_CHAT_ID_TEST/.test(answer.error), 'ошибка не про тестовый чат: ' + answer.error);
  assertEqual(script.requests.length, 0, 'в Telegram что-то ушло');
});

check('заявка env:test уходит только в тестовый чат и помечена в тексте', () => {
  const script = loadScript({
    properties: Object.assign({}, CONFIGURED, { TELEGRAM_CHAT_ID_TEST: '-1009' })
  });

  const data = referenceOrder();
  data.env = 'test';

  const answer = readResponse(post(script, data));

  assertEqual(answer.ok, true);
  assertEqual(answer.test, true, 'ответ не помечен как тестовый');
  assertEqual(script.requests[0].body.chat_id, '-1009', 'ушло не в тестовый чат');
  assert(
    script.requests[0].body.text.indexOf('🧪') === 0,
    'в самом сообщении нет пометки, что оно тестовое'
  );
});

check('тестовые заявки не двигают боевую нумерацию', () => {
  const script = loadScript({
    properties: Object.assign({}, CONFIGURED, {
      TELEGRAM_CHAT_ID_TEST: '-1009',
      LUX_PARFUM_ORDER_NUMBER: '10050'
    })
  });

  const test = referenceOrder();
  test.env = 'test';
  test.transaction_id = 'LUX-TEST-ENV';
  post(script, test);

  assertEqual(script.properties.LUX_PARFUM_ORDER_NUMBER, '10050', 'боевой счётчик сдвинут тестом');
  assertEqual(
    script.properties.LUX_PARFUM_ORDER_NUMBER_TEST,
    String(script.sandbox.ORDER_NUMBER_FLOOR + 1),
    'тестовый счётчик не завёлся'
  );

  const real = referenceOrder();
  assertEqual(readResponse(post(script, real)).orderNumber, '10051', 'боевая нумерация сбита');
});

check('тестовый заказ не закрывает боевой с тем же transaction_id', () => {
  const script = loadScript({
    properties: Object.assign({}, CONFIGURED, { TELEGRAM_CHAT_ID_TEST: '-1009' })
  });

  const test = referenceOrder();
  test.env = 'test';
  test.transaction_id = 'LUX-SHARED-ID';
  post(script, test);

  const real = referenceOrder();
  real.transaction_id = 'LUX-SHARED-ID';
  const answer = readResponse(post(script, real));

  assert(!answer.duplicate, 'боевой заказ принят за повтор тестового и потерян');
  assertEqual(
    script.requests.filter((r) => r.body && r.body.chat_id === '-1001').length, 1,
    'боевой заказ не дошёл до боевого чата'
  );
});

check('обычная заявка тестовым чатом не пользуется', () => {
  const script = loadScript({
    properties: Object.assign({}, CONFIGURED, { TELEGRAM_CHAT_ID_TEST: '-1009' })
  });

  post(script, referenceOrder());

  assertEqual(script.requests[0].body.chat_id, '-1001', 'боевая заявка ушла в тестовый чат');
  assert(script.requests[0].body.text.indexOf('🧪') === -1, 'боевая заявка помечена тестовой');
});

/* ------------------------------------------------------------------ */
/* Telegram                                                            */
/* ------------------------------------------------------------------ */

check('сетевой сбой переспрашивается, отказ по существу - нет', () => {
  const retried = loadScript({
    properties: CONFIGURED,
    responses: [
      { code: 502, body: 'bad gateway' },
      { code: 200, body: '{"ok":true}' }
    ]
  });

  assertEqual(readResponse(post(retried, referenceOrder())).ok, true, 'повтор после 502 не сделан');
  assertEqual(retried.requests.length, 2, 'ожидались ровно две попытки');

  const refused = loadScript({
    properties: CONFIGURED,
    responses: [{ code: 400, body: '{"ok":false}' }]
  });

  assertEqual(readResponse(post(refused, referenceOrder())).ok, false);
  assertEqual(refused.requests.length, 1, 'на 400 повторять не нужно');
});

check('топик супергруппы подставляется, когда он задан', () => {
  const script = loadScript({
    properties: Object.assign({}, CONFIGURED, {
      TELEGRAM_CHAT_ID_TOP_PARFUM: '-1002',
      TELEGRAM_THREAD_ID_TOP_PARFUM: '77'
    })
  });

  const top = referenceOrder();
  top.project = 'TOP PARFUM';
  top.transaction_id = 'TOP-TEST-0009';
  post(script, top);

  assertEqual(script.requests[0].body.chat_id, '-1002', 'не взят chat_id проекта');
  assertEqual(script.requests[0].body.message_thread_id, 77, 'не подставлен топик');

  post(script, referenceOrder());
  assertEqual(script.requests[1].body.chat_id, '-1001', 'люкс ушёл не в общую группу');
  assert(!('message_thread_id' in script.requests[1].body), 'люксу подставлен чужой топик');
});

check('без токена и chat_id заявка не отправляется молча', () => {
  const script = loadScript({ properties: {} });
  const answer = readResponse(post(script, referenceOrder()));

  assertEqual(answer.ok, false, 'отсутствие настроек выдано за успех');
  assert(/TELEGRAM_BOT_TOKEN/.test(answer.error), 'ошибка не называет причину: ' + answer.error);
  assertEqual(script.requests.length, 0, 'куда-то ушёл запрос без токена');
});

check('битое тело запроса не роняет скрипт', () => {
  const script = loadScript({ properties: CONFIGURED });
  const answer = readResponse(script.sandbox.doPost({ postData: { contents: 'не json' } }));

  assertEqual(answer.ok, false);
  assert(/bad payload/.test(answer.error), 'ошибка не про разбор тела');
});

check('doGet отвечает и ничего не выдаёт наружу', () => {
  const script = loadScript({ properties: CONFIGURED });
  const answer = JSON.parse(script.sandbox.doGet().getContent());

  assertEqual(answer.ok, true);
  assert(!/TELEGRAM|token/i.test(JSON.stringify(answer)), 'в ответ просочились настройки');
});

/* ------------------------------------------------------------------ */
/* Пересылка заказа в OpenCart                                         */
/* ------------------------------------------------------------------ */

/** Настройки, при которых пересылка в OpenCart включена. */
function opencartProps(extra) {
  return Object.assign({
    TELEGRAM_BOT_TOKEN: 'token',
    TELEGRAM_CHAT_ID: '-100',
    LUX_PARFUM_ORDER_NUMBER: '10034',
    OPENCART_ORDER_URL: 'https://limans.shop/create',
    OPENCART_TOKEN: 'oc-token',
    OPENCART_ENABLED: 'on'
  }, extra || {});
}

/** Заказ с тремя флаконами по 193, как в примере из их документации. */
function orderWithItems(extra) {
  return Object.assign(referenceOrder(), {
    transaction_id: 'LUX-OC-' + Math.random(),
    ecommerceItems: [
      { item_id: '213', item_name: 'Парфуми 213', price: 193, quantity: 1 },
      { item_id: '378', item_name: 'Парфуми 378', price: 193, quantity: 1 },
      { item_id: '227', item_name: 'Парфуми 227', price: 193, quantity: 1 }
    ],
    value: 668
  }, extra || {});
}

/** Из запросов песочницы достаём тот, что ушёл в OpenCart, а не в Telegram. */
function opencartRequest(script) {
  return script.requests.filter((r) => r.url.indexOf('limans.shop') !== -1)[0];
}

check('номер заказу выдаёт OpenCart, поэтому он идёт первым', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"success":true,"order_id":1234}' }
    ,
      { code: 200, body: '{"ok":true}' }]
  });

  const answer = readResponse(post(script, orderWithItems()));

  assertEqual(script.requests.length, 2, 'должно быть два запроса');
  assert(
    script.requests[0].url.indexOf('limans.shop') !== -1,
    'OpenCart первым: из его ответа берётся номер, который увидит покупатель'
  );
  assert(script.requests[1].url.indexOf('api.telegram.org') !== -1, 'Telegram вторым');
  assertEqual(answer.orderNumber, '1234', 'покупателю показываем номер заказа OpenCart');
  assertEqual(answer.tildaNumber, 10035, 'свой номер остаётся: он ключ дедупликации у них');
  assert(
    plain(script.requests[1].body.text).indexOf('Номер замовлення: 1234') !== -1,
    'менеджер в Telegram видит тот же номер, что и покупатель'
  );
});

check('позиции собираются из ecommerceItems, набор в них не попадает', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"success":true,"order_id":1}' }
    ,
      { code: 200, body: '{"ok":true}' }]
  });

  post(script, orderWithItems({
    ecommerceItems: [
      { item_id: '213', price: 193, quantity: 2 },
      { item_id: 'PREMIUM-SET', item_name: 'Набір', price: 119, quantity: 1 }
    ],
    /* 386 товары + 22 флакон + 22 спрей + 23 пакування + 119 набір */
    value: 572
  }));

  const body = opencartRequest(script).body;
  assertEqual(body.products.length, 1, 'набор не должен быть позицией заказа');
  assertEqual(body.products[0].model, '213', 'артикул позиции');
  assertEqual(body.products[0].quantity, 2, 'количество');
  assertEqual(body.options.premium_set, 119, 'набор уходит отдельной строкой в options');
});

check('цена набора берётся из заявки, а не из константы шлюза', () => {
  /* 12.09.2026 клиент назвал разные цены для двух сайтов - 129 на люксе
     и 136 на топе. Пока цена жила константой в шлюзе, заказ с набором
     не сходился по итогу, и тогда options не отправлялись вовсе: заказ
     уходил без флакона, спрея, упаковки, набора и скидки ФОП. */
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"success":true,"order_id":1}' },
      { code: 200, body: '{"ok":true}' }]
  });

  post(script, orderWithItems({
    ecommerceItems: [
      { item_id: '213', price: 193, quantity: 2 },
      { item_id: 'PREMIUM-SET', item_name: 'Набір', price: 136, quantity: 1 }
    ],
    /* 386 товары + 22 флакон + 22 спрей + 23 пакування + 136 набір */
    value: 589
  }));

  const body = opencartRequest(script).body;
  assertEqual(body.options.premium_set, 136, 'цена набора - та, что прислала витрина');
  assertEqual(body.options.bottle, 22, 'доплаты не должны потеряться из-за набора');
  assertEqual(body.total, 589, 'итог сошёлся, значит options ушли');
});

check('набор без цены в заявке не роняет доплаты', () => {
  /* Запасное значение на случай старой витрины, которая цену набора
     не присылает. Лучше посчитать по прежней цене, чем потерять доплаты. */
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"success":true,"order_id":1}' },
      { code: 200, body: '{"ok":true}' }]
  });

  post(script, orderWithItems({
    ecommerceItems: [
      { item_id: '213', price: 193, quantity: 2 },
      { item_id: 'PREMIUM-SET', item_name: 'Набір', quantity: 1 }
    ],
    value: 569
  }));

  assertEqual(opencartRequest(script).body.options.premium_set, 116,
    'без цены в заявке берётся запасное значение');
});

check('метки уходят в OpenCart вложенным объектом utm', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"success":true,"order_id":1}' },
      { code: 200, body: '{"ok":true}' }]
  });

  /* Метки берутся из attribution: сайт кладёт туда первое касание,
     и у collectMarks_ этот источник главный. */
  post(script, orderWithItems({
    attribution: {
      utm_source: 'meta',
      utm_medium: 'cpc',
      utm_campaign: 'LUX_perume17.08',
      utm_term: 'ads_03',
      utm_content: 'lux_3'
    }
  }));

  const body = opencartRequest(script).body;
  assertEqual(body.utm.source, 'meta', 'utm_source лежит в utm.source');
  assertEqual(body.utm.medium, 'cpc', 'utm_medium лежит в utm.medium');
  assertEqual(body.utm.campaign, 'LUX_perume17.08', 'utm_campaign лежит в utm.campaign');
  assertEqual(body.utm.term, 'ads_03', 'utm_term лежит в utm.term');
  assertEqual(body.utm.content, 'lux_3', 'utm_content лежит в utm.content');
  assertEqual(body.utm_source, undefined, 'плоских utm_* быть не должно, их они не читают');
});

check('источник перехода уходит верхним полем referer', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"success":true,"order_id":1}' },
      { code: 200, body: '{"ok":true}' }]
  });

  post(script, orderWithItems({
    attribution: { referer: 'https://www.google.com/', utm_source: 'meta' }
  }));

  const body = opencartRequest(script).body;
  assertEqual(body.referer, 'https://www.google.com/', 'referer верхним полем');
  assertEqual(body.utm.referer, undefined, 'внутрь utm он не кладётся');
});

check('прямой заход уходит как referer: missing', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"success":true,"order_id":1}' },
      { code: 200, body: '{"ok":true}' }]
  });

  post(script, orderWithItems({ attribution: { utm_source: 'meta' } }));

  // Так эту колонку заполняет сам опенкарт на лимансе. Пустая колонка
  // читалась бы как «мы ничего не передали», а не как «зашли напрямую».
  assertEqual(opencartRequest(script).body.referer, 'missing',
    'без источника перехода в колонке слово missing');
});

check('missing не подменяет настоящий источник перехода', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"success":true,"order_id":1}' },
      { code: 200, body: '{"ok":true}' }]
  });

  post(script, orderWithItems({ attribution: { referer: 'https://www.google.com/' } }));

  assertEqual(opencartRequest(script).body.referer, 'https://www.google.com/',
    'пришёл чужой домен - идёт он, а не missing');
});

check('R1 без меток, кликов и источника перехода в utm только source PRYAMO', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"success":true,"order_id":1}' },
      { code: 200, body: '{"ok":true}' }]
  });

  post(script, orderWithItems({ attribution: {}, site: 'https://lux-parfum.shop/store' }));

  const body = opencartRequest(script).body;
  assertEqual(JSON.stringify(body.utm), '{"source":"PRYAMO"}',
    'заказ без следа рекламы помечен словом клиента');
  assertEqual(body.referer, 'missing', 'источник перехода - missing');
});

check('R1 тело OpenCart заказа без следа рекламы целиком', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"success":true,"order_id":1}' },
      { code: 200, body: '{"ok":true}' }]
  });
  const fixture = JSON.parse(fs.readFileSync(
    path.join(__dirname, 'fixtures', 'order-direct.json'), 'utf8')).payload;

  /* В файле заказ с ФОП, и скидка 15 грн к его итогу 465 не сходится.
     Убираем ФОП, чтобы доплаты сошлись и в теле не было посторонних пометок:
     398 товары + 22 флакон + 22 спрей + 23 пакування = 465. */
  post(script, Object.assign({}, fixture, {
    fop: 'Оплата на ФОП - Ні',
    fopDiscount: ''
  }));

  nodeAssert.deepStrictEqual(JSON.parse(JSON.stringify(opencartRequest(script).body)), {
    source: 'Lux-Parfum',
    order_number: '10035',
    customer: {
      firstname: 'Марія Іваненко',
      lastname: 'Іваненко',
      phone: '0501112233',
      email: ''
    },
    shipping: {
      city: 'Одеса',
      warehouse: 'Поштомат №23145: вул. Дерибасівська, 1',
      comment: ''
    },
    products: [{ model: '144', price: 199, quantity: 2 }],
    utm: { source: 'PRYAMO' },
    referer: 'missing',
    options: { bottle: 22, spray: 22, pack: 23 },
    total: 465
  });
});

check('артикул с висящим пробелом обрезается', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"success":true,"order_id":1}' }
    ,
      { code: 200, body: '{"ok":true}' }]
  });

  post(script, orderWithItems({
    ecommerceItems: [{ item_id: ' 00444 ', price: 43, quantity: 1 }],
    value: 88
  }));

  assertEqual(opencartRequest(script).body.products[0].model, '00444', 'пробелы по краям сняты');
});

check('доплаты считаются по ставкам витрины', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"success":true,"order_id":1}' }
    ,
      { code: 200, body: '{"ok":true}' }]
  });

  post(script, orderWithItems());

  const options = opencartRequest(script).body.options;
  assertEqual(options.bottle, 33, 'флакон: 11 за каждую из трёх единиц');
  assertEqual(options.spray, 33, 'спрей: 11 за каждую из трёх единиц');
  assertEqual(options.pack, 23, 'пакування один раз на заказ');
  assert(!('premium_set' in options), 'набора в заказе не было');
});

check('скриншот оплаты уходит в опенкарт полем payment_screenshot, мусор - нет', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"success":true,"order_id":1}' },
      { code: 200, body: '{"ok":true}' }]
  });
  const shot = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD';
  post(script, orderWithItems({ fopDiscount: '55 грн', value: 613, paymentScreenshot: shot }));
  const body = opencartRequest(script).body;
  assertEqual(body.payment_screenshot, shot, 'скриншот в поле программиста');
  const noFop = loadScript({ properties: opencartProps(), responses: [{ code: 200, body: '{"success":true,"order_id":3}' }, { code: 200, body: '{"ok":true}' }] });
  post(noFop, orderWithItems({ fop: 'Оплата на ФОП - Ні', fopDiscount: '' }));
  assert(!('fop' in opencartRequest(noFop).body), 'без ФОП поля fop нет');
  const message = plain(script.requests.filter((r) => r.url.indexOf('api.telegram.org') !== -1)[0].body.text);
  assert(message.includes('📎 Скріншот оплати: доданий'), 'менеджер видит, что скрин есть: ' + message);

  const bad = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"success":true,"order_id":2}' },
      { code: 200, body: '{"ok":true}' }]
  });
  post(bad, orderWithItems({ paymentScreenshot: 'javascript:alert(1)' }));
  assert(!('payment_screenshot' in opencartRequest(bad).body), 'не картинка - поля нет');
});

check('скидка ФОП в опенкарт не уходит: полная сумма и пометка менеджеру', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"success":true,"order_id":1}' }
    ,
      { code: 200, body: '{"ok":true}' }]
  });

  post(script, orderWithItems({ fopDiscount: '55 грн', value: 613 }));

  const body = opencartRequest(script).body;
  assert(!('fop_discount' in body.options), 'скидка ушла в опенкарт: ' + JSON.stringify(body.options));
  assertEqual(body.total, 668, 'в опенкарт полная сумма, без скидки');
  assertEqual(body.fop, true, 'признак ФОП в корне для значка F');
  assert(!/ФОП/.test(body.shipping.comment), 'в комментарии про ФОП ничего: ' + body.shipping.comment);
});

check('при расхождении с суммой сайта доплаты не отправляются, а расхождение в комментарии', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"success":true,"order_id":1}' }
    ,
      { code: 200, body: '{"ok":true}' }]
  });

  post(script, orderWithItems({ value: 999 }));

  const body = opencartRequest(script).body;
  assert(!('options' in body), 'при расхождении options не шлём');
  assert(!('total' in body), 'total тоже не шлём');
  assert(
    body.shipping.comment.indexOf('Доплаты не совпали') !== -1,
    'менеджер должен увидеть расхождение в комментарии'
  );
});

check('обычный заказ шлёт чистый source, без суффикса -test', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"ok":true}' },
      { code: 200, body: '{"success":true,"order_id":1}' }
    ]
  });

  post(script, orderWithItems());

  assertEqual(
    opencartRequest(script).body.source, 'Lux-Parfum',
    'живой покупатель не должен попадать в CRM как тест, а тестовый заказ - как боевой'
  );
});

check('ПРОБНЫЙ ЗАКАЗ В БОЕВУЮ БАЗУ КЛИЕНТА НЕ УХОДИТ', () => {
  /* До 11.09 уходил, и так появились настоящие заказы 46645 и 46657, оба
     пришлось удалять руками. Пометка в `source` не защищала: менеджер видит
     заказ в общем списке и работает по нему.

     ⚠️ Прежняя проверка на этом месте закрепляла проход как ожидаемое поведение
     и проверяла `source: 'Lux-Parfum-test'`. Она и была причиной того, что
     дефект жил: набор его не ловил, а защищал. */
  const script = loadScript({
    properties: opencartProps({ TELEGRAM_CHAT_ID_TEST: '-200' }),
    responses: [{ code: 200, body: '{"ok":true}' }]
  });

  const ответ = readResponse(post(script, orderWithItems({ env: 'test' })));

  assertEqual(opencartRequest(script), undefined, 'в опенкарт не ушло ничего');
  assertEqual(ответ.opencart.skipped, true);
  assert(String(ответ.opencart.reason).indexOf('проба') !== -1, ответ.opencart.reason);
  assertEqual(ответ.opencart.switchValue, 'on',
    'состояние рубильника видно в ответе, иначе проверка закрытия дня не работает');
});

check('рубильник OPENCART_ENABLED останавливает пересылку, заявку не ломая', () => {
  const script = loadScript({
    properties: opencartProps({ OPENCART_ENABLED: 'off' }),
    responses: [{ code: 200, body: '{"ok":true}' }]
  });

  const answer = readResponse(post(script, orderWithItems()));

  assertEqual(script.requests.length, 1, 'в OpenCart ничего не ушло');
  assertEqual(answer.ok, true, 'заявка всё равно принята');
  assert(answer.opencart.skipped, 'в ответе видно, что пересылка пропущена');
  assert(
    String(answer.opencart.reason).indexOf('«off»') !== -1,
    'причина называет само значение, иначе непонятно, задан рубильник или нет'
  );
});

check('рубильник проекта старше общего: топ выключен, люкс продолжает уходить', () => {
  const props = opencartProps({
    OPENCART_ENABLED: 'on',
    OPENCART_ENABLED_TOP_PARFUM: 'off',
    TOP_PARFUM_ORDER_NUMBER: '20000'
  });

  const топ = loadScript({
    properties: props,
    responses: [{ code: 200, body: '{"ok":true}' }]
  });
  const ответТопа = readResponse(post(топ, Object.assign(orderWithItems(), {
    project: 'TOP-PARFUM'
  })));

  assertEqual(топ.requests.length, 1, 'с топа в OpenCart ничего не ушло');
  assert(ответТопа.opencart.skipped, 'пересылка топа пропущена');
  assert(
    String(ответТопа.opencart.reason).indexOf('OPENCART_ENABLED_TOP_PARFUM') !== -1,
    'причина называет ключ проекта, иначе искать будут не тот'
  );

  const люкс = loadScript({
    properties: props,
    responses: [{ code: 200, body: '{"ok":true}' }, { code: 200, body: '{"ok":true}' }]
  });
  const ответЛюкса = readResponse(post(люкс, orderWithItems()));

  assertEqual(ответЛюкса.opencart.skipped, undefined, 'люкс не задет рубильником топа');
  assertEqual(opencartRequest(люкс).body.source, 'Lux-Parfum', 'ушёл именно люкс');
});

check('G17 заказ EVELIN (evelin-g.shop) уходит в OpenCart с источником EVELIN, не Stella (09.12)', () => {
  const script = loadScript({
    properties: opencartProps({ STELLA_ORDER_NUMBER: '500' }),
    responses: [{ code: 200, body: '{"ok":true}' }, { code: 200, body: '{"ok":true}' }]
  });
  post(script, orderWithItems({ site: 'https://evelin-g.shop/' }));
  assertEqual(opencartRequest(script).body.source, 'EVELIN', 'источник сайта EVELIN');
});

check('рубильник проекта старше общего и в обратную сторону: on поверх off', () => {
  const script = loadScript({
    properties: opencartProps({
      OPENCART_ENABLED: 'off',
      OPENCART_ENABLED_LUX_PARFUM: 'on'
    }),
    responses: [{ code: 200, body: '{"ok":true}' }, { code: 200, body: '{"ok":true}' }]
  });

  const answer = readResponse(post(script, orderWithItems()));

  assertEqual(answer.opencart.skipped, undefined,
    'общий off не должен перебивать явный on у проекта');
  assertEqual(opencartRequest(script).body.source, 'Lux-Parfum', 'заказ ушёл');
});

check('рубильник проекта задан пустым - это «выключено», а не «не задан»', () => {
  const script = loadScript({
    properties: opencartProps({
      OPENCART_ENABLED: 'on',
      OPENCART_ENABLED_LUX_PARFUM: ''
    }),
    responses: [{ code: 200, body: '{"ok":true}' }]
  });

  const answer = readResponse(post(script, orderWithItems()));

  assert(answer.opencart.skipped, 'пустое значение не включает пересылку');
  assert(
    String(answer.opencart.reason).indexOf('OPENCART_ENABLED_LUX_PARFUM') !== -1,
    'причина называет ключ проекта, а не общий'
  );
});

check('рубильник не задан вовсе - причина отличается от «задан не так»', () => {
  const props = opencartProps();
  delete props.OPENCART_ENABLED;

  const script = loadScript({
    properties: props,
    responses: [{ code: 200, body: '{"ok":true}' }]
  });

  const answer = readResponse(post(script, orderWithItems()));

  assert(
    String(answer.opencart.reason).indexOf('не задан') !== -1,
    'самый частый случай после установки: свойство просто забыли добавить'
  );
});

check('нет адреса или токена - названо, чего именно нет', () => {
  const props = opencartProps();
  delete props.OPENCART_TOKEN;

  const script = loadScript({
    properties: props,
    responses: [{ code: 200, body: '{"ok":true}' }]
  });

  const answer = readResponse(post(script, orderWithItems()));

  assertEqual(
    answer.opencart.reason, 'не задано в свойствах скрипта: OPENCART_TOKEN',
    'называем недостающее свойство поимённо'
  );
});

check('ошибка OpenCart не роняет заявку и не двигает нумерацию', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"error":"Products not found by model: 00461"}' }
    ,
      { code: 200, body: '{"ok":true}' }]
  });

  const answer = readResponse(post(script, orderWithItems()));

  assertEqual(answer.ok, true, 'заявка принята несмотря на отказ OpenCart');
  assertEqual(
    answer.orderNumber, 'T-10035',
    'заказа в CRM нет, и приставка говорит об этом менеджеру'
  );
  assertEqual(answer.opencart.ok, false, 'в ответе видно, что заказ не ушёл');
  assert(
    String(answer.opencart.error).indexOf('Products not found') !== -1,
    'причина отказа сохранена'
  );
  assertEqual(
    script.requests.filter((r) => r.url.indexOf('limans.shop') !== -1).length, 1,
    'артикула 00461 в заказе нет, повторять нечего - второй попытки быть не должно'
  );
});

check('дубль на стороне OpenCart виден в ответе', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"success":true,"order_id":77,"duplicate":true}' }
    ,
      { code: 200, body: '{"ok":true}' }]
  });

  const answer = readResponse(post(script, orderWithItems()));

  assertEqual(answer.opencart.orderId, 77, 'вернулся id существующего заказа');
  assertEqual(answer.opencart.duplicate, true, 'помечено как дубль');
});

check('комментарий покупателя доезжает до заказа', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"success":true,"order_id":1}' }
    ,
      { code: 200, body: '{"ok":true}' }]
  });

  post(script, orderWithItems({ comment: 'Подзвоніть після 18:00' }));

  assertEqual(
    opencartRequest(script).body.shipping.comment,
    'Подзвоніть після 18:00',
    'служебного блока нет, значит и различать нечего: голый текст, как в обычном заказе'
  );
});

check('подпись у текста покупателя появляется только рядом со служебным блоком', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"error":"Products not found by model: 00461"}' },
      { code: 200, body: '{"success":true,"order_id":1}' },
      { code: 200, body: '{"ok":true}' }
    ]
  });

  post(script, orderWithItems({
    comment: 'Подзвоніть після 18:00',
    ecommerceItems: [
      { item_id: '213', price: 193, quantity: 1 },
      { item_id: '00461', price: 46, quantity: 1 }
    ],
    value: 306
  }));

  const comment = script.requests
    .filter((r) => r.url.indexOf('limans.shop') !== -1)[1].body.shipping.comment;

  assert(
    comment.indexOf('Комментарий клиента: Подзвоніть після 18:00') !== -1,
    'когда блока два, подпись нужна: иначе непонятно, где чей текст'
  );
});

check('служебное и текст покупателя разделены пустой строкой', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"error":"Products not found by model: 00461"}' },
      { code: 200, body: '{"success":true,"order_id":1}' }
    ,
      { code: 200, body: '{"ok":true}' }]
  });

  post(script, orderWithItems({
    comment: 'Подзвоніть після 18:00',
    ecommerceItems: [
      { item_id: '213', price: 193, quantity: 1 },
      { item_id: '00461', price: 46, quantity: 1 }
    ],
    value: 306
  }));

  const comment = script.requests.filter((r) => r.url.indexOf('limans.shop') !== -1)[1]
    .body.shipping.comment;

  assert(comment.indexOf('Системный комментарий:') === 0, 'служебное идёт первым');
  assert(comment.indexOf('\n\nКомментарий клиента: Подзвоніть після 18:00') !== -1,
    'текст покупателя отделён пустой строкой');
});

check('повторная отправка не теряет метки', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"error":"Products not found by model: 00461"}' },
      { code: 200, body: '{"success":true,"order_id":56}' },
      { code: 200, body: '{"ok":true}' }]
  });

  post(script, orderWithItems({
    attribution: {
      utm_source: 'meta',
      utm_campaign: 'LUX_perume17.08',
      referer: 'https://www.google.com/'
    },
    ecommerceItems: [
      { item_id: '213', price: 193, quantity: 1 },
      { item_id: '00461', price: 46, quantity: 1 }
    ],
    value: 306
  }));

  /* Тело второй попытки собирается заново, и без переноса меток заказ уехал бы
     в OpenCart без источника трафика. Ловится только здесь: первая попытка
     метки несёт всегда. */
  const requests = script.requests.filter((r) => r.url.indexOf('limans.shop') !== -1);
  assertEqual(requests.length, 2, 'должно быть две попытки');
  assertEqual(requests[1].body.utm.source, 'meta', 'метка пережила повтор');
  assertEqual(requests[1].body.utm.campaign, 'LUX_perume17.08', 'вторая метка тоже');
  assertEqual(requests[1].body.referer, 'https://www.google.com/', 'источник перехода тоже');
});

check('позиция, которой нет в каталоге, выпадает и уходит в комментарий', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"error":"Products not found by model: 00461"}' },
      { code: 200, body: '{"success":true,"order_id":55}' }
    ,
      { code: 200, body: '{"ok":true}' }]
  });

  const answer = readResponse(post(script, orderWithItems({
    ecommerceItems: [
      { item_id: '213', price: 193, quantity: 1 },
      { item_id: '00461', price: 46, quantity: 1 }
    ],
    /* 239 товары + 22 флакон + 22 спрей + 23 пакування */
    value: 306
  })));

  const requests = script.requests.filter((r) => r.url.indexOf('limans.shop') !== -1);
  assertEqual(requests.length, 2, 'должно быть две попытки: полная и без выпавшей позиции');
  assertEqual(requests[1].body.products.length, 1, 'во второй попытке осталась одна позиция');
  assertEqual(requests[1].body.products[0].model, '213', 'осталась настоящая позиция');
  assert(
    requests[1].body.shipping.comment.indexOf('НЕ ПЕРЕДАНО, нет в каталоге: 00461') !== -1,
    'выпавшая позиция названа в комментарии'
  );
  assertEqual(answer.opencart.ok, true, 'заказ в итоге создан');
  assertEqual(answer.opencart.orderId, 55, 'вернулся id созданного заказа');
  assertEqual(
    requests[1].body.total, 306,
    'сумма остаётся полной: менеджер не должен работать по заниженной'
  );
  assert(requests[1].body.options, 'доплаты переносятся в повторную попытку');
});

check('ошибка перечисляет несколько артикулов - выпадают все', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"error":"Products not found by model: 00461, 00470"}' },
      { code: 200, body: '{"success":true,"order_id":56}' }
    ,
      { code: 200, body: '{"ok":true}' }]
  });

  post(script, orderWithItems({
    ecommerceItems: [
      { item_id: '213', price: 193, quantity: 1 },
      { item_id: '00461', price: 46, quantity: 1 },
      { item_id: '00470', price: 46, quantity: 2 }
    ],
    /* 331 товары + 44 флакон + 44 спрей + 23 пакування */
    value: 442
  }));

  const requests = script.requests.filter((r) => r.url.indexOf('limans.shop') !== -1);
  assertEqual(requests[1].body.products.length, 1, 'осталась одна настоящая позиция');
  const comment = requests[1].body.shipping.comment;
  assert(comment.indexOf('00461') !== -1 && comment.indexOf('00470') !== -1, 'обе позиции в комментарии');
  assert(comment.indexOf('00470, 2 шт, 92 грн') !== -1, 'количество и сумма выпавшей позиции');
  assertEqual(requests[1].body.total, 442, 'сумма переносится полной и при двух выпавших');
  assertEqual(requests[1].body.options.bottle, 44, 'доплаты переносятся как были посчитаны');
  assertEqual(requests[1].body.options.pack, 23, 'пакування не пересчитывается по остатку');
});

check('если в каталоге нет ни одной позиции заказа, повтора не делаем', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"error":"Products not found by model: 00461"}' }
    ,
      { code: 200, body: '{"ok":true}' }]
  });

  const answer = readResponse(post(script, orderWithItems({
    ecommerceItems: [{ item_id: '00461', price: 46, quantity: 1 }],
    value: 91
  })));

  const requests = script.requests.filter((r) => r.url.indexOf('limans.shop') !== -1);
  assertEqual(requests.length, 1, 'повторять нечем, отправлять пустой заказ нельзя');
  assertEqual(answer.ok, true, 'заявка всё равно принята');
  assertEqual(answer.opencart.ok, false, 'в ответе видно, что заказ не ушёл');
});

check('без настроек OpenCart заявка работает как раньше', () => {
  const script = loadScript({
    properties: {
      TELEGRAM_BOT_TOKEN: 'token',
      TELEGRAM_CHAT_ID: '-100',
      LUX_PARFUM_ORDER_NUMBER: '10034'
    },
    responses: [{ code: 200, body: '{"ok":true}' }]
  });

  const answer = readResponse(post(script, orderWithItems()));

  assertEqual(script.requests.length, 1, 'никуда кроме Telegram не ходим');
  assertEqual(answer.ok, true, 'заявка принята');
});

check('сбой OpenCart виден менеджеру вторым сообщением', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"error":"Products not found by model: 213, 378, 227"}' },
      { code: 200, body: '{"ok":true}' }
    ,
      { code: 200, body: '{"ok":true}' }]
  });

  post(script, orderWithItems());

  const telegram = script.requests.filter((r) => r.url.indexOf('api.telegram.org') !== -1);
  assertEqual(telegram.length, 2, 'после неудачи в OpenCart уходит второе сообщение');

  const warning = plain(telegram[1].body.text);
  assert(warning.indexOf('10035') !== -1, 'в предупреждении назван номер заказа');
  assert(warning.indexOf('не передано в OpenCart') !== -1, 'сказано, что именно случилось');
  assert(warning.indexOf('вручну') !== -1, 'менеджеру сказано, что делать');
});

check('метка о повторе ставится ДО вызова OpenCart, а не после', () => {
  const state = {};
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      () => {
        state.dedupeKeys = [...script.cache.keys()];
        return { code: 200, body: '{"success":true,"order_id":1}' };
      }
    ,
      { code: 200, body: '{"ok":true}' }]
  });

  post(script, orderWithItems({ transaction_id: 'LUX-DEDUPE-1' }));

  assert(
    state.dedupeKeys && state.dedupeKeys.indexOf('lead:LUX-DEDUPE-1') !== -1,
    'пока шлюз ходит в OpenCart, витрина по таймауту может дослать ту же заявку'
    + ' через sendBeacon - к этому моменту защита от повтора обязана уже стоять'
  );
});

check('досыл той же заявки во время медленного OpenCart второго заказа не создаёт', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      () => {
        /* Витрина не дождалась и дослала ту же заявку, пока мы ещё в OpenCart. */
        const repeat = readResponse(post(script, orderWithItems({
          transaction_id: 'LUX-DEDUPE-2'
        })));
        assertEqual(repeat.duplicate, true, 'досыл должен опознаться как повтор');
        assertEqual(repeat.orderNumber, '10035', 'и вернуть тот же номер');
        return { code: 200, body: '{"success":true,"order_id":1}' };
      }
    ,
      { code: 200, body: '{"ok":true}' }]
  });

  post(script, orderWithItems({ transaction_id: 'LUX-DEDUPE-2' }));

  assertEqual(
    script.requests.filter((r) => r.url.indexOf('limans.shop') !== -1).length, 1,
    'второго заказа в OpenCart быть не должно'
  );
  assertEqual(script.properties.LUX_PARFUM_ORDER_NUMBER, '10035', 'и второго номера тоже');
});

check('пересылка выключена - номер обычный, без приставки', () => {
  const script = loadScript({
    properties: opencartProps({ OPENCART_ENABLED: 'off' }),
    responses: [{ code: 200, body: '{"ok":true}' }]
  });

  const answer = readResponse(post(script, orderWithItems()));

  assertEqual(
    answer.orderNumber, '10035',
    'приставка означала бы поломку там, где интеграции просто нет'
  );
});

check('заявка без позиций - номер тоже обычный', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [{ code: 200, body: '{"ok":true}' }]
  });

  const answer = readResponse(post(script, orderWithItems({ ecommerceItems: [] })));

  assertEqual(answer.orderNumber, '10035', 'в OpenCart не ходили, приставке взяться неоткуда');
});

check('в предупреждении менеджеру стоит тот же номер с приставкой', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"error":"Products not found by model: 213, 378, 227"}' },
      { code: 200, body: '{"ok":true}' },
      { code: 200, body: '{"ok":true}' }
    ]
  });

  post(script, orderWithItems());

  const telegram = script.requests.filter((r) => r.url.indexOf('api.telegram.org') !== -1);
  assert(
    plain(telegram[1].body.text).indexOf('T-10035') !== -1,
    'менеджер должен искать заказ по тому же номеру, что видит покупатель'
  );
});

check('повтор после успеха возвращает номер OpenCart, а не наш', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"success":true,"order_id":46557}' },
      { code: 200, body: '{"ok":true}' }
    ]
  });

  const first = readResponse(post(script, orderWithItems({ transaction_id: 'LUX-N-1' })));
  const again = readResponse(post(script, orderWithItems({ transaction_id: 'LUX-N-1' })));

  assertEqual(first.orderNumber, '46557', 'первый ответ - номер из OpenCart');
  assertEqual(again.duplicate, true, 'второй запрос опознан как повтор');
  assertEqual(again.orderNumber, '46557', 'и вернул тот же номер, а не наш счётчик');
});

check('повтор заявки получает тот же ответ, что и первая отправка, целиком', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"success":true,"order_id":46558}' },
      { code: 200, body: '{"ok":true}' }
    ]
  });

  const first = readResponse(post(script, orderWithItems({ transaction_id: 'LUX-N-WHOLE' })));
  const again = readResponse(post(script, orderWithItems({ transaction_id: 'LUX-N-WHOLE' })));

  const sorted = (value) => JSON.stringify(
    value, (key, item) => (item && typeof item === 'object' && !Array.isArray(item)
      ? Object.keys(item).sort().reduce((acc, name) => { acc[name] = item[name]; return acc; }, {})
      : item)
  );
  assertEqual(
    sorted(again), sorted(Object.assign({}, first, { duplicate: true })),
    'ответ на повтор должен быть ответом на первую отправку плюс duplicate: true'
  );
  assertEqual(first.orderNumber, '46558', 'первый ответ несёт номер OpenCart');
  assertEqual(first.opencart && first.opencart.ok, true, 'в первом ответе OpenCart принял');
  assertEqual(first.opencart && first.opencart.orderId, 46558, 'и вернул orderId');
  assertEqual(script.requests.length, 2, 'повтор не ушёл ни в OpenCart, ни в Telegram');
});

check('не принял никто - метка о повторе снимается, заявка не застревает', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 500, body: 'boom' },
      { code: 500, body: 'boom' },
      { code: 500, body: 'boom' },
      { code: 400, body: '{"ok":false}' }
    ]
  });

  const answer = readResponse(post(script, orderWithItems({ transaction_id: 'LUX-N-2' })));

  assertEqual(answer.ok, false, 'заявку не принял никто');
  assertEqual(
    script.cache.has('lead:LUX-N-2'), false,
    'иначе повтор той же заявки упрётся в метку и не пройдёт уже никогда'
  );
});

check('при удачной пересылке лишних сообщений в Telegram нет', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"success":true,"order_id":1}' }
    ,
      { code: 200, body: '{"ok":true}' }]
  });

  post(script, orderWithItems());

  assertEqual(
    script.requests.filter((r) => r.url.indexOf('api.telegram.org') !== -1).length, 1,
    'предупреждение шлётся только при сбое'
  );
});

check('падение Telegram не отменяет заказ: OpenCart всё равно получает его', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"success":true,"order_id":91}' }
    ,
      { code: 400, body: '{"ok":false,"description":"chat not found"}' }]
  });

  const answer = readResponse(post(script, orderWithItems()));

  assert(opencartRequest(script), 'в OpenCart должен уйти запрос');
  assertEqual(answer.ok, true, 'заявка принята: один канал её взял');
  assertEqual(answer.orderNumber, '91', 'номер взят из OpenCart, хотя Telegram упал');
  assertEqual(answer.telegram, false, 'в ответе видно, что Telegram не принял');
  assertEqual(answer.opencart.orderId, 91, 'заказ создан в OpenCart');
  assertEqual(script.properties.LUX_PARFUM_ORDER_NUMBER, '10035', 'номер не откачен');
});

check('если не принял ни один канал - номер откатывается', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 500, body: 'boom' },
      { code: 500, body: 'boom' },
      { code: 500, body: 'boom' }
    ,
      { code: 400, body: '{"ok":false}' }]
  });

  const answer = readResponse(post(script, orderWithItems()));

  assertEqual(answer.ok, false, 'заявка не принята никем');
  assertEqual(script.properties.LUX_PARFUM_ORDER_NUMBER, '10034', 'номер вернулся на место');
});

check('заявка без позиций в OpenCart не идёт', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [{ code: 200, body: '{"ok":true}' }]
  });

  const answer = readResponse(post(script, orderWithItems({ ecommerceItems: [] })));

  assertEqual(script.requests.length, 1, 'пустой заказ их эндпоинт не примет, не тратим попытки');
  assertEqual(answer.ok, true, 'заявка всё равно принята');
  assert(answer.opencart.skipped, 'пересылка пропущена осознанно');
  assert(
    String(answer.opencart.reason).indexOf('ecommerceItems') !== -1,
    'причина названа: витрина не прислала состав заказа'
  );
});

check('исключение при обращении к OpenCart не роняет заявку', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      new Error('DNS lookup failed'),
      new Error('DNS lookup failed'),
      new Error('DNS lookup failed'),
      { code: 200, body: '{"ok":true}' }
    ,
      { code: 200, body: '{"ok":true}' }]
  });

  const answer = readResponse(post(script, orderWithItems()));

  assertEqual(
    script.requests.filter((r) => r.url.indexOf('limans.shop') !== -1).length, 3,
    'три попытки, как задано OPENCART_ATTEMPTS'
  );
  assertEqual(answer.ok, true, 'заявка принята');
  assertEqual(answer.opencart.ok, false, 'пересылка не удалась');
});

check('провалилась вторая попытка - в ответе её ошибка, а не первой', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"error":"Products not found by model: 00461"}' },
      { code: 200, body: '{"error":"Endpoint is disabled"}' },
      { code: 200, body: '{"ok":true}' }
    ,
      { code: 200, body: '{"ok":true}' }]
  });

  const answer = readResponse(post(script, orderWithItems({
    ecommerceItems: [
      { item_id: '213', price: 193, quantity: 1 },
      { item_id: '00461', price: 46, quantity: 1 }
    ],
    value: 306
  })));

  assertEqual(
    answer.opencart.error, 'Endpoint is disabled',
    'диагностика по ошибке первой попытки увела бы не туда'
  );
});

check('артикул с точкой на конце ошибки всё равно опознаётся', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"error":"Products not found by model: 00461."}' },
      { code: 200, body: '{"success":true,"order_id":58}' }
    ,
      { code: 200, body: '{"ok":true}' }]
  });

  const answer = readResponse(post(script, orderWithItems({
    ecommerceItems: [
      { item_id: '213', price: 193, quantity: 1 },
      { item_id: '00461', price: 46, quantity: 1 }
    ],
    value: 306
  })));

  assertEqual(answer.opencart.orderId, 58, 'повтор состоялся, пунктуация не помешала');
});

check('тело ответа OpenCart наружу не отдаётся', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 500, body: 'Fatal error in /var/www/limans/catalog/controller/x.php on line 42' },
      { code: 500, body: 'Fatal error in /var/www/limans/catalog/controller/x.php on line 42' },
      { code: 500, body: 'Fatal error in /var/www/limans/catalog/controller/x.php on line 42' },
      { code: 200, body: '{"ok":true}' }
    ,
      { code: 200, body: '{"ok":true}' }]
  });

  const answer = readResponse(post(script, orderWithItems()));
  const text = JSON.stringify(answer);

  assert(text.indexOf('/var/www') === -1, 'путь на их сервере в публичный ответ попадать не должен');
  assert(text.indexOf('oc-token') === -1, 'токен тем более');
  assert(
    script.logs.error.join('\n').indexOf('/var/www') !== -1,
    'в лог при этом попасть обязано, иначе чинить будет нечем'
  );
});

check('имя и фамилия уходят в опенкарт раздельно, как их прислали', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"success":true,"order_id":1234}' },
      { code: 200, body: '{"ok":true}' }
    ]
  });

  const order = orderWithItems();
  order.name = 'Тест';
  order.surname = 'Перевірка';

  post(script, order);

  const sent = opencartRequest(script).body;

  assertEqual(sent.customer.firstname, 'Тест', 'имя как прислали, без склейки');
  assertEqual(sent.customer.lastname, 'Перевірка', 'фамилия отдельно');
});

check('в телеграме имя и фамилия одной строкой', () => {
  const script = loadScript({ properties: CONFIGURED });
  const lux = script.sandbox.PROJECTS[0];
  const order = referenceOrder();
  order.name = 'Тест';
  order.surname = 'Перевірка';

  const message = plain(script.sandbox.buildMessage_(order, { project: lux, orderNumber: 10000 }));

  assert(message.indexOf('Ім’я: Тест Перевірка') !== -1, 'склеиваем только для показа');
});

/* ------------------------------------------------------------------ */
/* Чужая группа клиента: дубль форм обратной связи                      */
/* ------------------------------------------------------------------ */

const PARTNER = Object.assign({}, CONFIGURED, {
  PARTNER_BOT_TOKEN: '999:PARTNER',
  PARTNER_CHAT_ID: '-1009',
  PARTNER_ENABLED: 'on'
});

function callbackLead(extra) {
  return Object.assign({
    type: 'callback',
    subject: 'Зворотний зв’язок',
    name: 'Оксана',
    phone: '0937654321',
    site: 'https://top-parfum.shop/'
  }, extra || {});
}

check('форма обратной связи ПЕРЕНОСИТСЯ, в нашу группу не идёт', () => {
  const script = loadScript({
    properties: PARTNER,
    responses: [{ code: 200, body: '{"ok":true}' }]
  });

  post(script, callbackLead());

  assertEqual(script.requests.length, 1, 'только чужая группа, наша лишняя');
  assert(script.requests[0].url.indexOf('bot999:PARTNER') !== -1, 'и это ИХ бот');
});

check('не дошло к клиенту - кладём себе, заявка не теряется', () => {
  const script = loadScript({
    properties: PARTNER,
    responses: [
      { code: 400, body: '{"ok":false,"description":"chat not found"}' },
      { code: 200, body: '{"ok":true}' }
    ]
  });

  const ответ = readResponse(post(script, callbackLead()));

  assertEqual(script.requests.length, 2, 'запасной путь сработал');
  assert(script.requests[1].url.indexOf('bot123:TEST') !== -1, 'вторым пошёл НАШ бот');
  assertEqual(ответ.ok, true);
});

check('рубильник выключен - форма идёт в нашу группу, как раньше', () => {
  const script = loadScript({
    properties: Object.assign({}, PARTNER, { PARTNER_ENABLED: 'off' }),
    responses: [{ code: 200, body: '{"ok":true}' }]
  });

  post(script, callbackLead());

  assertEqual(script.requests.length, 1);
  assert(script.requests[0].url.indexOf('bot123:TEST') !== -1, 'наш бот, наша группа');
});

check('заказ в нашу группу идёт всегда, перенос его не касается', () => {
  const script = loadScript({
    properties: PARTNER,
    responses: [{ code: 200, body: '{"ok":true}' }]
  });

  post(script, referenceOrder());

  assertEqual(script.requests.length, 1);
  assert(script.requests[0].url.indexOf('bot123:TEST') !== -1,
    'требование двойной доставки от 01.09 - про заказы');
});

check('звонок уходит в чужую группу их ботом и их форматом', () => {
  const script = loadScript({
    properties: PARTNER,
    responses: [{ code: 200, body: '{"ok":true}' }, { code: 200, body: '{"ok":true}' }]
  });

  post(script, callbackLead());

  assertEqual(script.requests.length, 1, 'форма переносится, наша группа её не видит');
  const чужой = script.requests[0];
  assert(чужой.url.indexOf('bot999:PARTNER') !== -1, 'шлём ИХ токеном');
  assertEqual(чужой.body.chat_id, '-1009', 'в их чат');
  assertEqual(чужой.body.parse_mode, undefined, 'без разметки, у них её нет');
  assertEqual(
    чужой.body.text,
    'Зворотній дзвінок\n\nusername: Оксана\nuser_phone: 0937654321\nsite: top-parfum.shop'
  );
});

check('форма подвала ложится в "Зворотній звязок" без апострофа', () => {
  const script = loadScript({
    properties: PARTNER,
    responses: [{ code: 200, body: '{"ok":true}' }, { code: 200, body: '{"ok":true}' }]
  });

  post(script, {
    type: 'message',
    subject: 'LUX-PARFUM — Повідомлення з підвалу',
    phone: '0661231231',
    message: 'коли буде доставка',
    site: 'https://lux-parfum.shop/'
  });

  const чужой = script.requests[0];
  assertEqual(
    чужой.body.text,
    'Зворотній звязок\n\nphone: 0661231231\nenquiry: коли буде доставка\nsite: lux-parfum.shop'
  );
});

check('служебная шапка люкса в enquiry не попадает', () => {
  const script = loadScript({
    properties: PARTNER,
    responses: [{ code: 200, body: '{"ok":true}' }, { code: 200, body: '{"ok":true}' }]
  });

  post(script, {
    type: 'message',
    subject: 'LUX-PARFUM — Повідомлення з підвалу',
    phone: '0954445566',
    message: 'Проєкт: LUX-PARFUM\nСайт: lux-parfum.shop\nЧи є Baccarat 540 у 10 мл?',
    site: 'https://lux-parfum.shop/'
  });

  assertEqual(
    script.requests[0].body.text,
    'Зворотній звязок\n\nphone: 0954445566\nenquiry: Чи є Baccarat 540 у 10 мл?\nsite: lux-parfum.shop',
    'строку про сайт мы пишем сами, дважды она не нужна'
  );
});

check('тема вопроса из подвала доезжает до менеджера', () => {
  /* Ссылки "Доставка та оплата" и "Умови повернення" в подвале открывают ту же
     форму обратной связи и кладут тему вопроса в subject. До 11.09 менеджер
     видел просто заявку на звонок и не знал, о чём спрашивали. */
  const script = loadScript({
    properties: PARTNER,
    responses: [{ code: 200, body: '{"ok":true}' }]
  });

  post(script, callbackLead({ subject: 'TOP PARFUM — Питання: доставка та оплата' }));

  assertEqual(
    script.requests[0].body.text,
    'Зворотній дзвінок\n\nusername: Оксана\nuser_phone: 0937654321\n'
      + 'enquiry: Питання: доставка та оплата\nsite: top-parfum.shop',
    'тема вопроса обязана быть в сообщении, иначе заявка бессмысленна'
  );
});

check('заголовок самой формы темой не считается', () => {
  /* Обычная форма обратной связи шлёт subject "Зворотний зв’язок". Печатать его
     отдельной строкой незачем: то же самое написано в шапке сообщения. */
  const script = loadScript({
    properties: PARTNER,
    responses: [{ code: 200, body: '{"ok":true}' }]
  });

  post(script, callbackLead({ subject: 'TOP PARFUM — Зворотний зв’язок' }));

  assertEqual(
    script.requests[0].body.text,
    'Зворотній дзвінок\n\nusername: Оксана\nuser_phone: 0937654321\nsite: top-parfum.shop',
    'формат клиента не должен обрастать пустыми строками'
  );
});

check('в нашем формате тема вопроса тоже видна', () => {
  /* Наш формат остался запасным путём: он уходит, когда до клиента не дошло.
     Терять тему там так же плохо. */
  const script = loadScript({
    properties: Object.assign({}, PARTNER, { PARTNER_ENABLED: 'off' }),
    responses: [{ code: 200, body: '{"ok":true}' }]
  });

  post(script, callbackLead({ subject: 'TOP PARFUM — Питання: повернення товару' }));

  assert(
    String(script.requests[0].body.text).indexOf('Питання: повернення товару') !== -1,
    'тема обязана быть и в нашей группе'
  );
});

check('заказы в чужую группу НЕ дублируются', () => {
  const script = loadScript({
    properties: PARTNER,
    responses: [{ code: 200, body: '{"ok":true}' }]
  });

  post(script, referenceOrder());

  const чужие = script.requests.filter((r) => r.url.indexOf('bot999:PARTNER') !== -1);
  assertEqual(чужие.length, 0, 'для заказов телеграм остаётся запасным путём, требование 01.09');
});

check('шлюз говорит, ПОЧЕМУ дубль не ушёл', () => {
  const script = loadScript({
    properties: Object.assign({}, PARTNER, { PARTNER_ENABLED: 'off' }),
    responses: [{ code: 200, body: '{"ok":true}' }]
  });

  const ответ = readResponse(post(script, callbackLead()));

  assertEqual(ответ.partnerReason, 'PARTNER_ENABLED=off',
    'свойства скрипта снаружи не прочитать, причина обязана быть в ответе');
});

check('рубильник выключен - в чужую группу не идём', () => {
  const script = loadScript({
    properties: Object.assign({}, PARTNER, { PARTNER_ENABLED: 'off' }),
    responses: [{ code: 200, body: '{"ok":true}' }]
  });

  post(script, callbackLead());

  assertEqual(script.requests.length, 1, 'только наша группа');
});

check('опечатка в рубильнике читается как выключено', () => {
  const script = loadScript({
    properties: Object.assign({}, PARTNER, { PARTNER_ENABLED: 'ON ' }),
    responses: [{ code: 200, body: '{"ok":true}' }]
  });

  post(script, callbackLead());

  assertEqual(script.requests.length, 1, 'строгость намеренная, безопасная сторона');
});

check('чужая группа отказала - заявка всё равно принята', () => {
  /* Порядок запросов с 11.09: СНАЧАЛА чужая группа, наша только если не дошло. */
  const script = loadScript({
    properties: PARTNER,
    responses: [
      { code: 400, body: '{"ok":false,"description":"chat not found"}' },
      { code: 200, body: '{"ok":true}' }
    ]
  });

  const ответ = readResponse(post(script, callbackLead()));

  assertEqual(ответ.ok, true, 'лид уже в нашей группе, терять его нельзя');
  assertEqual(ответ.partner, undefined, 'но дубль не ушёл, и это видно в ответе');
  assert(String(ответ.partnerReason).indexOf('chat not found') !== -1,
    'в причине есть слова телеграма, а не только код');
  assert(script.logs.error.length > 0, 'отказ записан в журнал');
});

check('проба без PARTNER_CHAT_ID_TEST в чужую группу не летит', () => {
  const script = loadScript({
    properties: Object.assign({}, PARTNER, { TELEGRAM_CHAT_ID_TEST: '-1002' }),
    responses: [{ code: 200, body: '{"ok":true}' }]
  });

  post(script, callbackLead({ env: 'test' }));

  assertEqual(script.requests.length, 1, 'там живые менеджеры клиента');
});

check('проба уходит в свой чат, если он задан', () => {
  const script = loadScript({
    properties: Object.assign({}, PARTNER, {
      TELEGRAM_CHAT_ID_TEST: '-1002',
      PARTNER_CHAT_ID_TEST: '-1003'
    }),
    responses: [{ code: 200, body: '{"ok":true}' }, { code: 200, body: '{"ok":true}' }]
  });

  post(script, callbackLead({ env: 'test' }));

  assertEqual(script.requests.length, 1, 'проба тоже переносится');
  assertEqual(script.requests[0].body.chat_id, '-1003', 'в тестовый, а не в боевой');
});

check('проба не уходит в чужую группу, если тестовый чат совпал с боевым', () => {
  /* Сообщение в чужую группу намеренно НЕ несёт пометки пробы: мы пишем их
     форматом, и лишняя строка означала бы, что проверяем мы не то, что уйдёт
     менеджерам. Значит защита должна быть структурной. */
  const script = loadScript({
    properties: Object.assign({}, PARTNER, {
      TELEGRAM_CHAT_ID_TEST: '-1002',
      PARTNER_CHAT_ID_TEST: '-1009'
    }),
    responses: [{ code: 200, body: '{"ok":true}' }]
  });

  const ответ = readResponse(post(script, callbackLead({ env: 'test' })));

  const чужие = script.requests.filter((r) => r.url.indexOf('bot999:PARTNER') !== -1);
  assertEqual(чужие.length, 0, 'опечатка в одном свойстве не должна писать менеджерам');
  assertEqual(ответ.partnerReason, 'тестовый чат совпал с боевым');
});

check('проба НИКОГДА не уходит в боевой чужой чат', () => {
  const script = loadScript({
    properties: Object.assign({}, PARTNER, {
      TELEGRAM_CHAT_ID_TEST: '-1002',
      PARTNER_CHAT_ID_TEST: '-1003'
    }),
    responses: [{ code: 200, body: '{"ok":true}' }, { code: 200, body: '{"ok":true}' }]
  });

  post(script, callbackLead({ env: 'test' }));

  const вбоевой = script.requests.filter((r) => r.body.chat_id === '-1009');
  assertEqual(вбоевой.length, 0, 'там живые менеджеры клиента');
});

check('нет токена партнёра при включённом рубильнике - ошибка в журнал, заявка цела', () => {
  const script = loadScript({
    properties: Object.assign({}, PARTNER, { PARTNER_BOT_TOKEN: '' }),
    responses: [{ code: 200, body: '{"ok":true}' }]
  });

  const ответ = readResponse(post(script, callbackLead()));

  assertEqual(ответ.ok, true);
  assertEqual(script.requests.length, 1);
  assert(script.logs.error.length > 0, 'молчать тут нельзя, рубильник включён а отправить нечем');
});

check('GF-8 doGet отдаёт версию 53 - заказ без следа рекламы с PRYAMO', () => {
  const script = loadScript({ properties: PARTNER });
  const ответ = JSON.parse(script.sandbox.doGet().getContent());

  assertEqual(ответ.version, 58, 'версия поднимается тем же коммитом, что и правка');
});

/* ------------------------------------------------------------------ */
/* Копия PARFUMER №1: проект, приз барабана, тема сообщения (версия 14) */
/* ------------------------------------------------------------------ */

/* Заказ с копии, как его собирает витрина: флакон №6 за 159 и приз 5 мл за 1 грн.
   159 товар + 11 флакон + 11 спрей + 23 пакування + 1 приз = 205. */
function parfumerOrder(extra) {
  return Object.assign({
    type: 'order',
    subject: 'PARFUMER №1 — Замовлення',
    project: 'PARFUMER №1',
    name: 'Тест',
    surname: 'Копія',
    phone: '0671234567',
    city: 'Київ',
    warehouse: 'Відділення №1',
    comment: '',
    premiumSet: 'Ні',
    fop: 'Оплата на ФОП - Ні',
    fopDiscount: '',
    items: '6',
    fees: 'Флакон: 1 × 11 = 11 грн; Спрей: 1 × 11 = 11 грн; Пакування: 23 грн',
    total: '205 грн',
    source: 'https://top-parfum.shop/parfumer-test',
    transaction_id: 'PN1-' + Math.random(),
    value: 205,
    currency: 'UAH',
    ecommerceItems: [
      { item_id: '6', item_name: 'Парфум In Red Жіночі 100 мл', price: 159, quantity: 1 },
      { item_id: 'WHEEL-PRIZE-5ML', item_name: 'Флакон 5 мл (приз з барабана)', price: 1, quantity: 1 }
    ],
    attribution: {}
  }, extra || {});
}

check('G1 пробный заказ копии - свой проект и свой тестовый счётчик, в опенкарт не идёт', () => {
  const script = loadScript({
    properties: opencartProps({ TELEGRAM_CHAT_ID_TEST: '-200' }),
    responses: [{ code: 200, body: '{"ok":true}' }]
  });
  const data = parfumerOrder({ env: 'test' });

  assertEqual(script.sandbox.resolveProject_(data).name, 'PARFUMER-1',
    'поле project старше домена top-parfum.shop в source');

  const ответ = readResponse(post(script, data));

  assertEqual(ответ.ok, true);
  assertEqual(script.properties.PARFUMER_1_ORDER_NUMBER_TEST,
    String(script.sandbox.ORDER_NUMBER_FLOOR + 1), 'тестовый счётчик копии не завёлся');
  assertEqual(script.properties.TOP_PARFUM_ORDER_NUMBER_TEST, undefined, 'проба копии сдвинула счётчик топа');
  assertEqual(script.properties.LUX_PARFUM_ORDER_NUMBER, '10034', 'проба копии сдвинула счётчик люкса');
  assertEqual(opencartRequest(script), undefined, 'в опенкарт не ушло ничего');
  assertEqual(ответ.opencart.skipped, true);
  assertEqual(script.requests[0].body.chat_id, '-200', 'только тестовый чат');
  assert(plain(script.requests[0].body.text).indexOf('PARFUMER-1') !== -1, 'в шапке имя проекта копии');
});

check('G12 боевой заказ копии с домена - в строке site домен parfumer.shop', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [{ code: 200, body: '{"ok":true}' }]
  });
  const data = parfumerOrder({ source: 'https://parfumer.shop/', project: '' });

  assertEqual(script.sandbox.resolveProject_(data).name, 'PARFUMER-1', 'домен копии опознаётся без поля project');
  assertEqual(script.sandbox.partnerSite_(script.sandbox.resolveProject_(data)), 'parfumer.shop');
});

check('G2 боевой заказ копии при общем on и незаданном своём рубильнике уходит в опенкарт', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"success":true,"order_id":46701}' },
      { code: 200, body: '{"ok":true}' }
    ]
  });
  const data = parfumerOrder();
  const project = script.sandbox.resolveProject_(data);

  const ответ = readResponse(post(script, data));

  assert(opencartRequest(script), 'копия идёт за общим on, как люкс и топ');
  assertEqual(opencartRequest(script).body.source, 'Parfumer-1', 'source копии');
  assertEqual(script.sandbox.readConfig_().opencart.switchFor(project).key, 'OPENCART_ENABLED',
    'свой рубильник не задан - решает общий');
  assertEqual(ответ.orderNumber, '46701', 'номер из опенкарта');
});

check('G2b свой рубильник копии off поверх общего on - в опенкарт не идёт', () => {
  const script = loadScript({
    properties: opencartProps({ OPENCART_ENABLED_PARFUMER_1: 'off' }),
    responses: [{ code: 200, body: '{"ok":true}' }]
  });

  const ответ = readResponse(post(script, parfumerOrder()));

  assertEqual(opencartRequest(script), undefined, 'выключенный рубильник копии держит пересылку');
  assertEqual(ответ.ok, true, 'заявка всё равно принята');
  assertEqual(ответ.opencart.skipped, true);
});

check('G3 свой рубильник копии on - заказ уходит в опенкарт', () => {
  const script = loadScript({
    properties: opencartProps({ OPENCART_ENABLED_PARFUMER_1: 'on' }),
    responses: [
      { code: 200, body: '{"success":true,"order_id":46700}' },
      { code: 200, body: '{"ok":true}' }
    ]
  });

  const ответ = readResponse(post(script, parfumerOrder()));

  assert(opencartRequest(script), 'в опенкарт должен уйти запрос');
  assertEqual(opencartRequest(script).body.source, 'Parfumer-1', 'source копии');
  assertEqual(ответ.orderNumber, '46700', 'номер из опенкарта');
});

check('G4 топ при общем on и незаданном своём рубильнике по-прежнему уходит в опенкарт', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"success":true,"order_id":1}' },
      { code: 200, body: '{"ok":true}' }
    ]
  });
  const data = orderWithItems({ project: 'TOP PARFUM', site: 'https://top-parfum.shop/' });
  const project = script.sandbox.resolveProject_(data);

  post(script, data);

  assertEqual(project.name, 'TOP-PARFUM');
  assertEqual(script.sandbox.readConfig_().opencart.switchFor(project).key, 'OPENCART_ENABLED',
    'у топа по-прежнему решает общий рубильник');
  assert(opencartRequest(script), 'топ обязан уходить в опенкарт, как до версии 14');
  assertEqual(opencartRequest(script).body.source, 'Top-Parfum');
});

check('G5 приз 5 мл - не позиция, а строка в options, пометка складу и строка менеджеру', () => {
  const script = loadScript({ properties: CONFIGURED });
  const data = parfumerOrder();
  const project = script.sandbox.resolveProject_(data);

  const built = script.sandbox.buildOpenCartPayload_(data, project, 10031, false);
  const payload = built.payload;

  assertEqual(payload.products.length, 1, 'приза в позициях быть не должно');
  assert(payload.products.every((p) => p.model !== 'WHEEL-PRIZE-5ML'), 'приз ушёл позицией');
  assertEqual(JSON.stringify(payload.options), '{"bottle":11,"spray":11,"pack":23,"wheel_prize":1}',
    'флакон и спрей только за оплаченную единицу, приз отдельной строкой');
  assertEqual(payload.total, 205, 'итог сошёлся');
  assert(payload.shipping.comment.indexOf('Доплаты не совпали') === -1, 'расхождения нет');
  assertEqual(payload.shipping.comment, 'Системный комментарий: Приз 5 мл за 1 грн.',
    'склад узнаёт о призе коротко, дословно по клиенту 17.09');

  const message = plain(script.sandbox.buildMessage_(data, { project, orderNumber: 10031 }));
  assert(message.indexOf('🎁 Подарунок: флакон 5 мл за 1 грн, аромат на вибір складу') !== -1,
    'менеджер видит, откуда 1 грн в сумме');
});

check('G6 приз 10 мл со скидкой ФОП - итог сходится, объём из кода', () => {
  const script = loadScript({ properties: CONFIGURED });
  const data = parfumerOrder({
    fop: 'Оплата на ФОП - Так',
    fopDiscount: '14 грн',
    total: '191 грн',
    value: 191,
    ecommerceItems: [
      { item_id: '6', price: 159, quantity: 1 },
      { item_id: 'WHEEL-PRIZE-10ML', price: 1, quantity: 1 }
    ]
  });
  const project = script.sandbox.resolveProject_(data);

  const fees = script.sandbox.buildFees_(data, script.sandbox.buildProducts_(data));

  assertEqual(fees.matches, true, 'посчитано ' + fees.expected + ', сайт прислал ' + fees.value);
  assertEqual(fees.options.wheel_prize, 1);
  assert(!('fop_discount' in fees.options), 'скидка в options');
  assertEqual(fees.discount, 14);

  const message = plain(script.sandbox.buildMessage_(data, { project, orderNumber: 10031 }));
  assert(message.indexOf('🎁 Подарунок: флакон 10 мл за 1 грн') !== -1, 'объём из кода позиции');
  assert(message.indexOf('5 мл') === -1, 'чужого объёма в сообщении нет');
});

check('G16 несколько подарков пуша - wheel_prize сумма всех флаконов, итог сходится', () => {
  const script = loadScript({ properties: CONFIGURED });
  const data = parfumerOrder({
    total: '207 грн',
    value: 207,
    ecommerceItems: [
      { item_id: '6', price: 159, quantity: 1 },
      { item_id: 'PUSH-GIFT-5ML', price: 1, quantity: 2 },
      { item_id: 'PUSH-GIFT-100ML', price: 1, quantity: 1 }
    ]
  });
  const parts = script.sandbox.buildProducts_(data);
  const fees = script.sandbox.buildFees_(data, parts);

  assertEqual(parts.products.length, 1, 'подарки не товары');
  assertEqual(fees.options.wheel_prize, 3);
  assertEqual(fees.matches, true, 'посчитано ' + fees.expected + ', сайт прислал ' + fees.value);
});

check('G7 приз вместе с премиальным набором - обе строки, итог сходится', () => {
  const script = loadScript({ properties: CONFIGURED });
  const data = parfumerOrder({
    premiumSet: 'Так, 136 грн',
    total: '341 грн',
    value: 341,
    ecommerceItems: [
      { item_id: '6', price: 159, quantity: 1 },
      { item_id: 'PREMIUM-SET', item_name: 'Парфумерний набір', price: 136, quantity: 1 },
      { item_id: 'WHEEL-PRIZE-5ML', price: 1, quantity: 1 }
    ]
  });
  const project = script.sandbox.resolveProject_(data);

  const fees = script.sandbox.buildFees_(data, script.sandbox.buildProducts_(data));

  assertEqual(fees.options.premium_set, 136);
  assertEqual(fees.options.wheel_prize, 1);
  assertEqual(fees.matches, true, 'посчитано ' + fees.expected + ', сайт прислал ' + fees.value);

  const message = plain(script.sandbox.buildMessage_(data, { project, orderNumber: 10031 }));
  const набор = message.indexOf('⭐️ Преміальний набір: Так, 136 грн');
  const приз = message.indexOf('🎁 Подарунок: флакон 5 мл за 1 грн');
  assert(набор !== -1, 'строка набора пропала');
  assert(приз > набор, 'строка приза идёт после набора');
});

check('G8 два приза в заявке - считается первый, строка одна', () => {
  const script = loadScript({ properties: CONFIGURED });
  const data = parfumerOrder({
    ecommerceItems: [
      { item_id: '6', price: 159, quantity: 1 },
      { item_id: 'WHEEL-PRIZE-10ML', price: 1, quantity: 1 },
      { item_id: 'WHEEL-PRIZE-5ML', price: 1, quantity: 1 }
    ]
  });
  const project = script.sandbox.resolveProject_(data);

  const payload = script.sandbox.buildOpenCartPayload_(data, project, 10031, false).payload;

  assertEqual(payload.options.wheel_prize, 1, 'второй флакон за 1 грн никто не выигрывал');
  assertEqual(payload.products.length, 1, 'ни один приз не ушёл позицией');
  assertEqual(payload.products[0].model, '6');

  const message = plain(script.sandbox.buildMessage_(data, { project, orderNumber: 10031 }));
  assertEqual((message.match(/Подарунок: флакон/g) || []).length, 1, 'строка приза одна');
  assert(message.indexOf('флакон 10 мл') !== -1, 'взят первый приз');
});

check('G9 тема сообщения директору видна в обоих форматах, тема подвала - нет', () => {
  const лист = {
    type: 'message',
    subject: 'PARFUMER №1 — Повідомлення Директору',
    name: 'Олег',
    phone: '0671112233',
    message: 'Тест',
    project: 'PARFUMER №1',
    source: 'https://top-parfum.shop/parfumer-test'
  };

  const наш = loadScript({
    properties: Object.assign({}, PARTNER, { PARTNER_ENABLED: 'off' }),
    responses: [{ code: 200, body: '{"ok":true}' }]
  });
  post(наш, лист);
  const текст = plain(наш.requests[0].body.text);

  assert(текст.indexOf('📞 Телефон: 0671112233\n📌 Тема: Повідомлення Директору') !== -1,
    'тема сразу после телефона: ' + текст);
  assert(текст.indexOf('Тест') !== -1, 'текст сообщения на месте');

  const чужой = loadScript({
    properties: PARTNER,
    responses: [{ code: 200, body: '{"ok":true}' }]
  });
  post(чужой, лист);

  assert(чужой.requests[0].body.text.indexOf('enquiry: Повідомлення Директору\nТест') !== -1,
    'в формате клиента тема первой строкой enquiry: ' + чужой.requests[0].body.text);

  const подвал = plain(наш.sandbox.buildMessage_({
    type: 'message',
    subject: 'LUX-PARFUM — Повідомлення з підвалу',
    phone: '0954445566',
    message: 'Чи є Baccarat 540 у 10 мл?'
  }, { project: наш.sandbox.PROJECTS[0], orderNumber: '' }));
  assert(подвал.indexOf('📌') === -1, 'заголовок формы подвала темой не считается');
});

check('G10 заявка на замену аромата - тема в обоих форматах', () => {
  const лист = callbackLead({
    subject: 'PARFUMER №1 — Заміна аромату',
    project: 'PARFUMER №1',
    site: '',
    source: 'https://top-parfum.shop/parfumer-test'
  });

  const наш = loadScript({
    properties: Object.assign({}, PARTNER, { PARTNER_ENABLED: 'off' }),
    responses: [{ code: 200, body: '{"ok":true}' }]
  });
  post(наш, лист);
  assert(plain(наш.requests[0].body.text).indexOf('📌 Тема: Заміна аромату') !== -1, 'тема в нашем формате');

  const чужой = loadScript({
    properties: PARTNER,
    responses: [{ code: 200, body: '{"ok":true}' }]
  });
  post(чужой, лист);
  assert(чужой.requests[0].body.text.indexOf('enquiry: Заміна аромату') !== -1, 'тема в формате клиента');
});

check('G11 заказ без приза - ни строки приза, ни wheel_prize', () => {
  const script = loadScript({ properties: CONFIGURED });

  [
    orderWithItems(),
    parfumerOrder({
      total: '204 грн',
      value: 204,
      ecommerceItems: [{ item_id: '6', price: 159, quantity: 1 }]
    })
  ].forEach((data) => {
    const project = script.sandbox.resolveProject_(data);
    const payload = script.sandbox.buildOpenCartPayload_(data, project, 10031, false).payload;
    const message = plain(script.sandbox.buildMessage_(data, { project, orderNumber: 10031 }));

    assert(message.indexOf('Подарунок: флакон') === -1, project.name + ': строка приза без приза');
    assert(payload.options && !('wheel_prize' in payload.options), project.name + ': wheel_prize без приза');
    assert(payload.shipping.comment.indexOf('Приз') === -1, project.name + ': пометка о призе без приза');
  });
});

/* ------------------------------------------------------------------ */
/* Игры: крутка ничего не считает, ночной сводки нет (версия 46)        */
/* ------------------------------------------------------------------ */

/** Сыгранная игра ровно того вида, каким её шлёт витрина копии. */
function spin(extra) {
  return Object.assign({
    type: 'wheel',
    event: 'spin',
    prize: '5',
    project: 'PARFUMER №1',
    source: 'https://parfumer.shop/'
  }, extra || {});
}

check('H3в крутка ничего не считает, от кого бы ни пришла, и отвечает ok', () => {
  const script = loadScript({ properties: CONFIGURED });

  [
    spin(),
    spin({ prize: '10', env: 'test' }),
    spin({ project: 'КТО-ТО', source: 'https://evil.example/x' })
  ].forEach((body) => {
    const ответ = readResponse(post(script, body));

    assertEqual(ответ.ok, true, 'крутка уронила шлюз');
    assertEqual(ответ.counted, false, 'крутка засчитана');
  });

  assertEqual(Object.keys(script.properties).filter((key) => key.indexOf('WHEEL_') === 0).length, 0,
    'крутка завела счётчик');
});

check('H3г заявка от неопознанного отправителя по-прежнему уходит за LUX-PARFUM', () => {
  const script = loadScript({ properties: CONFIGURED });

  assertEqual(script.sandbox.resolveProject_({ project: 'КТО-ТО', site: 'evil.example' }).name,
    'LUX-PARFUM', 'запасной проект заявки отобрали, а он нужен');
  assertEqual(script.sandbox.matchProject_({ project: 'КТО-ТО', site: 'evil.example' }), null,
    'опознание без запасного проекта что-то всё-таки вернуло');
});

check('H5 крутка не пишет в телеграм ни строчки', () => {
  const script = loadScript({ properties: PARTNER });

  const ответ = readResponse(post(script, spin()));

  assertEqual(script.requests.length, 0, 'крутка ушла в телеграм, а их десятки в час');
  assertEqual(ответ.ok, true);
  assertEqual(ответ.type, 'wheel');
});

/* ------------------------------------------------------------------ */
/* BEAUTY-PARFUM: заказ шлёт бэкенд платформы limans-shops (версия 26)  */
/* ------------------------------------------------------------------ */

/* Тело как у бэкенда, пример "Полное тело" из docs/specs/api-orders.md. */
function beautyOrder(extra) {
  return Object.assign({
    type: 'order',
    project: 'BEAUTY-PARFUM',
    subject: 'BEAUTY-PARFUM — Замовлення',
    name: 'Олена',
    surname: 'Коваль',
    phone: '0635818420',
    area: 'Київська',
    city: 'Київ',
    warehouse: 'Відділення №1',
    comment: 'Дзвоніть після 18',
    items: '9202, 210, 210',
    products: '9202 — Парфуми 9202 × 1 = 75 грн; 210 — Парфуми 210 × 2 = 346 грн; '
      + 'WHEEL-PRIZE-5ML — Флакон 5 мл (приз з гри) × 1 = 1 грн; '
      + 'PREMIUM-SET — Преміальний набір 3-4 пробники 5-10 мл × 1 = 129 грн',
    premiumSet: 'Так, 129 грн',
    fees: 'Флакон: 3 × 11 = 33 грн; Спрей: 3 × 11 = 33 грн; Пакування: 23 грн',
    fop: 'Оплата на ФОП - Ні',
    fopDiscount: '',
    total: '640 грн',
    value: 640,
    currency: 'UAH',
    source: 'https://beauty-parfum.shop/catalog/women',
    ecommerceItems: [
      { item_id: '9202', item_name: 'Парфуми 9202', price: 75, quantity: 1 },
      { item_id: '210', item_name: 'Парфуми 210', price: 173, quantity: 2 },
      { item_id: 'WHEEL-PRIZE-5ML', item_name: 'Флакон 5 мл (приз з гри)', price: 1, quantity: 1 },
      { item_id: 'PREMIUM-SET', item_name: 'Преміальний набір 3-4 пробники 5-10 мл', price: 129, quantity: 1 }
    ],
    transaction_id: 'beauty-' + Math.random(),
    attribution: { utm_source: 'ig', referer: 'https://instagram.com/' }
  }, extra || {});
}

check('B1 пробный заказ beauty - свой проект и свой тестовый счётчик, в опенкарт не идёт', () => {
  const script = loadScript({
    properties: opencartProps({ TELEGRAM_CHAT_ID_TEST: '-200' }),
    responses: [{ code: 200, body: '{"ok":true}' }]
  });
  const data = beautyOrder({ env: 'test' });

  assertEqual(script.sandbox.resolveProject_(data).name, 'BEAUTY-PARFUM');

  const ответ = readResponse(post(script, data));

  assertEqual(ответ.ok, true);
  assertEqual(script.properties.BEAUTY_PARFUM_ORDER_NUMBER_TEST,
    String(script.sandbox.ORDER_NUMBER_FLOOR + 1), 'тестовый счётчик beauty не завёлся');
  assertEqual(script.properties.PARFUMER_1_ORDER_NUMBER_TEST, undefined, 'проба beauty сдвинула счётчик копии');
  assertEqual(script.properties.LUX_PARFUM_ORDER_NUMBER, '10034', 'проба beauty сдвинула счётчик люкса');
  assertEqual(opencartRequest(script), undefined, 'в опенкарт не ушло ничего');
  assertEqual(script.requests[0].body.chat_id, '-200', 'только тестовый чат');
  assert(plain(script.requests[0].body.text).indexOf('BEAUTY-PARFUM') !== -1, 'в шапке имя проекта beauty');
});

check('B2 боевой заказ beauty уходит в опенкарт с источником Beauty-Parfum, доплаты сошлись', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"success":true,"order_id":46800}' },
      { code: 200, body: '{"ok":true}' }
    ]
  });

  const ответ = readResponse(post(script, beautyOrder()));
  const body = opencartRequest(script).body;

  assertEqual(body.source, 'Beauty-Parfum', 'source beauty');
  assertEqual(JSON.stringify(body.products.map((p) => p.model)), '["9202","210"]',
    'позициями уходят только товары, без приза и набора');
  assertEqual(JSON.stringify(body.options),
    '{"bottle":33,"spray":33,"pack":23,"premium_set":129,"wheel_prize":1}',
    'доплаты, набор и приз строками в options');
  assert(body.shipping.comment.indexOf('Доплаты не совпали') === -1, 'итог бэкенда не сошёлся со шлюзом');
  assertEqual(ответ.orderNumber, '46800', 'номер из опенкарта');
});

check('B3 заказ beauty с ФОП - скидка из строки бэкенда, итог сходится', () => {
  const script = loadScript({ properties: CONFIGURED });
  const data = beautyOrder({
    items: '210',
    products: '210 — Парфуми 210 × 1 = 173 грн',
    premiumSet: 'Ні',
    fees: 'Флакон: 1 × 11 = 11 грн; Спрей: 1 × 11 = 11 грн; Пакування: 23 грн',
    fop: 'Оплата на ФОП - Так',
    fopDiscount: '15 грн',
    total: '203 грн',
    value: 203,
    ecommerceItems: [{ item_id: '210', item_name: 'Парфуми 210', price: 173, quantity: 1 }]
  });

  const fees = script.sandbox.buildFees_(data, script.sandbox.buildProducts_(data));

  assertEqual(fees.matches, true, 'посчитано ' + fees.expected + ', бэкенд прислал ' + fees.value);
  assertEqual(fees.discount, 15);
});

check('B4 beauty опознаётся по домену без поля project', () => {
  const script = loadScript({ properties: CONFIGURED });
  const data = beautyOrder({ project: '' });

  assertEqual(script.sandbox.resolveProject_(data).name, 'BEAUTY-PARFUM');
  assertEqual(script.sandbox.partnerSite_(script.sandbox.resolveProject_(data)), 'beauty-parfum.shop');
});

/* ------------------------------------------------------------------ */
/* GANDELLA: второй сайт платформы limans-shops (версия 28)            */
/* ------------------------------------------------------------------ */

function gandellaOrder(extra) {
  return beautyOrder(Object.assign({
    project: 'GANDELLA',
    subject: 'GANDELLA — Замовлення',
    source: 'https://best-parfum.shop/catalog/women',
    transaction_id: 'gandella-' + Math.random()
  }, extra || {}));
}

check('G1 пробный заказ gandella - свой проект и свой тестовый счётчик, в опенкарт не идёт', () => {
  const script = loadScript({
    properties: opencartProps({ TELEGRAM_CHAT_ID_TEST: '-200' }),
    responses: [{ code: 200, body: '{"ok":true}' }]
  });
  const data = gandellaOrder({ env: 'test' });

  assertEqual(script.sandbox.resolveProject_(data).name, 'BEST-PARFUM');

  const ответ = readResponse(post(script, data));

  assertEqual(ответ.ok, true);
  assertEqual(script.properties.GANDELLA_ORDER_NUMBER_TEST,
    String(script.sandbox.ORDER_NUMBER_FLOOR + 1), 'тестовый счётчик gandella не завёлся');
  assertEqual(script.properties.BEAUTY_PARFUM_ORDER_NUMBER_TEST, undefined, 'проба gandella сдвинула счётчик beauty');
  assertEqual(opencartRequest(script), undefined, 'в опенкарт не ушло ничего');
  assertEqual(script.requests[0].body.chat_id, '-200', 'только тестовый чат');
  assert(plain(script.requests[0].body.text).indexOf('BEST-PARFUM') !== -1, 'в шапке новое имя проекта');
});

check('G2 боевой заказ gandella уходит в опенкарт с источником Best-Parfum', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"success":true,"order_id":46801}' },
      { code: 200, body: '{"ok":true}' }
    ]
  });

  const ответ = readResponse(post(script, gandellaOrder()));

  assertEqual(opencartRequest(script).body.source, 'Best-Parfum', 'source best-parfum');
  assertEqual(ответ.orderNumber, '46801', 'номер из опенкарта');
});

check('G3 gandella опознаётся по домену без поля project', () => {
  const script = loadScript({ properties: CONFIGURED });
  const data = gandellaOrder({ project: '' });

  assertEqual(script.sandbox.resolveProject_(data).name, 'BEST-PARFUM');
  assertEqual(script.sandbox.partnerSite_(script.sandbox.resolveProject_(data)), 'best-parfum.shop');
});

/* ------------------------------------------------------------------ */
/* ONE-PARFUM: копия beauty на платформе limans-shops (версии 34, 35)  */
/* ------------------------------------------------------------------ */

function oneOrder(extra) {
  return beautyOrder(Object.assign({
    project: 'ONE-PARFUM',
    subject: 'ONE-PARFUM — Замовлення',
    source: 'https://one-parfums.shop/catalog/women',
    transaction_id: 'one-' + Math.random()
  }, extra || {}));
}

check('O1 пробный заказ one-parfum - свой проект и свой тестовый счётчик, в опенкарт не идёт', () => {
  const script = loadScript({
    properties: opencartProps({ TELEGRAM_CHAT_ID_TEST: '-200' }),
    responses: [{ code: 200, body: '{"ok":true}' }]
  });
  const data = oneOrder({ env: 'test' });

  assertEqual(script.sandbox.resolveProject_(data).name, 'ONE-PARFUM');

  const ответ = readResponse(post(script, data));

  assertEqual(ответ.ok, true);
  assertEqual(script.properties.ONE_PARFUM_ORDER_NUMBER_TEST,
    String(script.sandbox.ORDER_NUMBER_FLOOR + 1), 'тестовый счётчик one-parfum не завёлся');
  assertEqual(script.properties.BEAUTY_PARFUM_ORDER_NUMBER_TEST, undefined, 'проба one-parfum сдвинула счётчик beauty');
  assertEqual(opencartRequest(script), undefined, 'в опенкарт не ушло ничего');
  assertEqual(script.requests[0].body.chat_id, '-200', 'только тестовый чат');
  assert(plain(script.requests[0].body.text).indexOf('ONE-PARFUM') !== -1, 'в шапке имя проекта one-parfum');
});

check('O2 боевой заказ one-parfum уходит в опенкарт с источником One-Parfum', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"success":true,"order_id":46901}' },
      { code: 200, body: '{"ok":true}' }
    ]
  });

  const ответ = readResponse(post(script, oneOrder()));

  assertEqual(opencartRequest(script).body.source, 'One-Parfum', 'source one-parfum');
  assertEqual(ответ.orderNumber, '46901', 'номер из опенкарта');
});

check('O3 one-parfum опознаётся по домену без поля project', () => {
  const script = loadScript({ properties: CONFIGURED });
  const data = oneOrder({ project: '' });

  assertEqual(script.sandbox.resolveProject_(data).name, 'ONE-PARFUM');
  assertEqual(script.sandbox.partnerSite_(script.sandbox.resolveProject_(data)), 'one-parfums.shop');
});

/* ------------------------------------------------------------------ */
/* AROMA-PARFUM: копия best-parfum на платформе limans-shops (версия 36) */
/* ------------------------------------------------------------------ */

function aromaOrder(extra) {
  return beautyOrder(Object.assign({
    project: 'AROMA-PARFUM',
    subject: 'AROMA-PARFUM — Замовлення',
    source: 'https://aroma-parfum.shop/catalog/women',
    transaction_id: 'aroma-' + Math.random()
  }, extra || {}));
}

check('AP1 пробный заказ aroma-parfum - свой проект и свой тестовый счётчик, в опенкарт не идёт', () => {
  const script = loadScript({
    properties: opencartProps({ TELEGRAM_CHAT_ID_TEST: '-200' }),
    responses: [{ code: 200, body: '{"ok":true}' }]
  });
  const data = aromaOrder({ env: 'test' });

  assertEqual(script.sandbox.resolveProject_(data).name, 'AROMA-PARFUM');

  const ответ = readResponse(post(script, data));

  assertEqual(ответ.ok, true);
  assertEqual(script.properties.AROMA_PARFUM_ORDER_NUMBER_TEST,
    String(script.sandbox.ORDER_NUMBER_FLOOR + 1), 'тестовый счётчик aroma-parfum не завёлся');
  assertEqual(script.properties.GANDELLA_ORDER_NUMBER_TEST, undefined, 'проба aroma-parfum сдвинула счётчик best-parfum');
  assertEqual(opencartRequest(script), undefined, 'в опенкарт не ушло ничего');
  assertEqual(script.requests[0].body.chat_id, '-200', 'только тестовый чат');
  assert(plain(script.requests[0].body.text).indexOf('AROMA-PARFUM') !== -1, 'в шапке имя проекта aroma-parfum');
});

check('AP2 боевой заказ aroma-parfum уходит в опенкарт с источником Aroma-Parfum', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"success":true,"order_id":46902}' },
      { code: 200, body: '{"ok":true}' }
    ]
  });

  const ответ = readResponse(post(script, aromaOrder()));

  assertEqual(opencartRequest(script).body.source, 'Aroma-Parfum', 'source aroma-parfum');
  assertEqual(ответ.orderNumber, '46902', 'номер из опенкарта');
});

check('AP3 aroma-parfum опознаётся по домену без поля project', () => {
  const script = loadScript({ properties: CONFIGURED });
  const data = aromaOrder({ project: '' });

  assertEqual(script.sandbox.resolveProject_(data).name, 'AROMA-PARFUM');
  assertEqual(script.sandbox.partnerSite_(script.sandbox.resolveProject_(data)), 'aroma-parfum.shop');
});

/* ------------------------------------------------------------------ */
/* Ставки сборов из тела (версия 33)                                    */
/* ------------------------------------------------------------------ */

const R1 = Object.freeze({ bottleFee: 12, sprayFee: 13, packingFee: 25 });
const FEES_OLD_TEXT = 'Флакон: 3 × 11 = 33 грн; Спрей: 3 × 11 = 33 грн; Пакування: 23 грн';

/* O3: B 75 грн одна штука и A 173 грн две штуки - три штуки, товаров на 421 грн. */
function orderO3(extra) {
  return beautyOrder(Object.assign({
    items: '9202, 210, 210',
    premiumSet: 'Ні',
    fees: FEES_OLD_TEXT,
    total: '510 грн',
    value: 510,
    ecommerceItems: [
      { item_id: 'B', item_name: 'Парфуми B', price: 75, quantity: 1 },
      { item_id: 'A', item_name: 'Парфуми A', price: 173, quantity: 2 }
    ]
  }, extra || {}));
}

function feesOf(data) {
  const script = loadScript({ properties: CONFIGURED });

  return script.sandbox.buildFees_(data, script.sandbox.buildProducts_(data));
}

check('GF-1 GF-2 ставки тела действуют: флакон и спрей за штуку, упаковка за заказ', () => {
  const fees = feesOf(orderO3(Object.assign({ value: 521, total: '521 грн' }, R1)));

  assertEqual(fees.matches, true, 'посчитано ' + fees.expected + ', сайт прислал ' + fees.value);
  assertEqual(fees.expected, 521);
  assertEqual(JSON.stringify(fees.options), '{"bottle":36,"spray":39,"pack":25}');
});

check('GF-1 value по прежним ставкам при ставках тела не сходится', () => {
  const fees = feesOf(orderO3(Object.assign({ value: 510, total: '510 грн' }, R1)));

  assertEqual(fees.matches, false, 'сверка по прежним ставкам прошла');
  assertEqual(fees.expected, 521);
  assertEqual(fees.value, 510);
});

check('GF-4 строка fees не разбирается, без полей ставок считаются 11, 11, 23', () => {
  const fees = feesOf(orderO3({
    fees: 'Флакон: 3 × 12 = 36 грн; Спрей: 3 × 13 = 39 грн; Пакування: 25 грн',
    value: 521,
    total: '521 грн'
  }));

  assertEqual(fees.matches, false);
  assertEqual(fees.expected, 510);
});

check('GF-4 тело без полей ставок даёт прежний результат', () => {
  const fees = feesOf(orderO3());

  assertEqual(fees.matches, true);
  assertEqual(fees.expected, 510);
  assertEqual(JSON.stringify(fees.options), '{"bottle":33,"spray":33,"pack":23}');
});

[
  ['только два поля из трёх', { bottleFee: 12, sprayFee: 13 }],
  ['только одно поле packingFee', { packingFee: 25 }],
  ['bottleFee строкой', { bottleFee: '12', sprayFee: 13, packingFee: 25 }],
  ['sprayFee строкой', { bottleFee: 12, sprayFee: '13', packingFee: 25 }],
  ['packingFee строкой', { bottleFee: 12, sprayFee: 13, packingFee: '25' }],
  ['bottleFee дробью', { bottleFee: 12.5, sprayFee: 13, packingFee: 25 }],
  ['sprayFee дробью', { bottleFee: 12, sprayFee: 13.5, packingFee: 25 }],
  ['packingFee нулём', { bottleFee: 12, sprayFee: 13, packingFee: 0 }],
  ['bottleFee нулём', { bottleFee: 0, sprayFee: 13, packingFee: 25 }],
  ['bottleFee минусом', { bottleFee: -12, sprayFee: 13, packingFee: 25 }],
  ['sprayFee минусом', { bottleFee: 12, sprayFee: -13, packingFee: 25 }],
  ['packingFee null', { bottleFee: 12, sprayFee: 13, packingFee: null }],
  ['bottleFee null', { bottleFee: null, sprayFee: 13, packingFee: 25 }],
  ['sprayFee объектом', { bottleFee: 12, sprayFee: {}, packingFee: 25 }],
  ['bottleFee массивом', { bottleFee: [12], sprayFee: 13, packingFee: 25 }]
].forEach(([reason, fields]) => {
  check('GF-3 негодные ставки (' + reason + ') - все три свои, годные поля не берутся', () => {
    const fees = feesOf(orderO3(Object.assign({ value: 510, total: '510 грн' }, fields)));

    assertEqual(fees.matches, true, 'посчитано ' + fees.expected + ', сайт прислал ' + fees.value);
    assertEqual(fees.expected, 510);
    assertEqual(JSON.stringify(fees.options), '{"bottle":33,"spray":33,"pack":23}');
  });
});

check('GF-1 огромная годная ставка не бросает, сверка с value расходится', () => {
  const fees = feesOf(orderO3({ value: 510, total: '510 грн', bottleFee: 1e21, sprayFee: 13, packingFee: 25 }));

  assertEqual(fees.matches, false);
});

check('GF-2 без штук нет сборов при любых ставках, набор считается как раньше', () => {
  const fees = feesOf(orderO3(Object.assign({
    value: 135,
    total: '135 грн',
    ecommerceItems: [{ item_id: 'PREMIUM-SET', item_name: 'Набір', price: 135, quantity: 1 }]
  }, R1)));

  assertEqual(fees.matches, true);
  assertEqual(fees.expected, 135);
  assertEqual(JSON.stringify(fees.options), '{"premium_set":135}');
});

check('GF-2 набор и приз не зависят от ставок, ключи в порядке bottle, spray, pack, premium_set, wheel_prize', () => {
  const fees = feesOf(orderO3(Object.assign({
    value: 359,
    total: '359 грн',
    ecommerceItems: [
      { item_id: 'A', item_name: 'Парфуми A', price: 173, quantity: 1 },
      { item_id: 'PREMIUM-SET', item_name: 'Набір', price: 135, quantity: 1 },
      { item_id: 'WHEEL-PRIZE-5ML', item_name: 'Приз', price: 1, quantity: 1 }
    ]
  }, R1)));

  assertEqual(fees.matches, true, 'посчитано ' + fees.expected);
  assertEqual(JSON.stringify(fees.options), '{"bottle":12,"spray":13,"pack":25,"premium_set":135,"wheel_prize":1}');
});

check('GF-6 скидка ФОП из суммы fopDiscount при ставках тела, в options её нет', () => {
  const fees = feesOf(orderO3(Object.assign({
    fop: 'Оплата на ФОП - Так',
    fopDiscount: '22 грн',
    value: 201,
    total: '201 грн',
    ecommerceItems: [{ item_id: 'A', item_name: 'Парфуми A', price: 173, quantity: 1 }]
  }, R1)));

  assertEqual(fees.matches, true, 'посчитано ' + fees.expected + ', сайт прислал ' + fees.value);
  assertEqual(fees.expected, 223);
  assertEqual(fees.discount, 22);
  assertEqual(JSON.stringify(fees.options), '{"bottle":12,"spray":13,"pack":25}');
});

check('GF-5 сборщик тела опенкарта считает доплаты по ставкам тела, пометки о расхождении нет', () => {
  const script = loadScript({ properties: CONFIGURED });
  const data = orderO3(Object.assign({ value: 521, total: '521 грн' }, R1));
  const project = script.sandbox.resolveProject_(data);

  const built = script.sandbox.buildOpenCartPayload_(data, project, 10031, false);

  assertEqual(JSON.stringify(built.payload.options), '{"bottle":36,"spray":39,"pack":25}');
  assertEqual(built.payload.total, 521);
  assertEqual(built.payload.shipping.comment.indexOf('Доплаты не совпали'), -1);
  assertEqual(built.notes.join('\n').indexOf('Доплаты не совпали'), -1);
});

check('GF-7 строка Доплати берётся из fees тела, а не из полей ставок', () => {
  const script = loadScript({ properties: CONFIGURED });
  const data = orderO3(Object.assign({
    fees: 'Флакон: 2 × 11 = 22 грн; Спрей: 2 × 11 = 22 грн; Пакування: 23 грн',
    ecommerceItems: [{ item_id: 'A', item_name: 'Парфуми A', price: 173, quantity: 2 }]
  }, R1));
  const project = script.sandbox.resolveProject_(data);

  const message = plain(script.sandbox.buildMessage_(data, { project, orderNumber: 10031 }));

  assert(message.indexOf('Доплати: флакон 22, спрей 22, пакування 23') !== -1,
    'строка не из fees:\n' + message);
});

/* ------------------------------------------------------------------ */
/* Отзыв с платформы                                                   */
/* ------------------------------------------------------------------ */

function platformReview() {
  return {
    type: 'review',
    subject: 'Новий відгук LUX-PARFUM',
    name: 'Олена',
    message: 'Дуже гарний аромат',
    project: 'LUX-PARFUM',
    source: 'https://lux-parfum.shop/'
  };
}

check('GR-1 отзыв с платформы при включённой чужой группе уходит одним запросом нашим ботом', () => {
  const script = loadScript({
    properties: PARTNER,
    responses: [{ code: 200, body: '{"ok":true}' }, { code: 200, body: '{"ok":true}' }]
  });

  const answer = readResponse(post(script, platformReview()));

  assertEqual(answer.ok, true);
  assertEqual(answer.type, 'review');
  assertEqual(script.requests.length, 1, 'ровно один запрос, в чужую группу отзыв не переносится');
  assert(script.requests[0].url.indexOf('bot123:TEST') !== -1, 'бот своей группы');
  assertEqual(script.requests[0].url.indexOf('bot999:PARTNER'), -1, 'не бот партнёра');
});

check('GR-2 сообщение отзыва: шапка, имя, текст и проект, без строки телефона', () => {
  const script = loadScript({ properties: CONFIGURED });
  const lux = script.sandbox.PROJECTS[0];

  const message = plain(script.sandbox.buildMessage_(platformReview(), {
    project: lux,
    orderNumber: '',
    isTest: false
  }));

  assertEqual(message.split('\n')[0], '🔔 НОВА ЗАЯВКА ІЗ САЙТУ');
  assert(message.split('\n').indexOf('name: Олена') !== -1, 'нет строки имени:\n' + message);
  assert(message.split('\n').indexOf('message: Дуже гарний аромат') !== -1,
    'нет строки текста:\n' + message);
  assert(message.split('\n').indexOf('project: LUX-PARFUM') !== -1,
    'нет строки проекта:\n' + message);
  assertEqual(message.indexOf('phone'), -1, 'телефона у отзыва нет:\n' + message);
  assertEqual(message.indexOf('Телефон'), -1, 'телефона у отзыва нет:\n' + message);
});

/* ------------------------------------------------------------------ */
/* Сертификат LOTOS: CT-9, CT-10, CT-11                                */
/* ------------------------------------------------------------------ */

const CERT_ITEM = { item_id: 'LOTOS-CERT-600', item_name: 'Сертифікат харчування 600 грн', price: 0, quantity: 1 };

function withCertificate(data) {
  return Object.assign({}, data, { ecommerceItems: data.ecommerceItems.concat([CERT_ITEM]) });
}

check('CT-10 сертификат вместе с призом - отдельный блок после системного, точная строка комментария', () => {
  const script = loadScript({ properties: CONFIGURED });
  const data = withCertificate(parfumerOrder());
  const project = script.sandbox.resolveProject_(data);

  const payload = script.sandbox.buildOpenCartPayload_(data, project, 10031, false).payload;

  assertEqual(payload.shipping.comment,
    'Системный комментарий: Приз 5 мл за 1 грн.\n\nкомментарий: Сертифікат');
});

check('CT-10 сертификат без приза - в комментарии только блок сертификата', () => {
  const script = loadScript({ properties: CONFIGURED });
  const data = withCertificate(parfumerOrder({
    total: '204 грн',
    value: 204,
    ecommerceItems: [{ item_id: '6', item_name: 'Парфум In Red Жіночі 100 мл', price: 159, quantity: 1 }]
  }));
  const project = script.sandbox.resolveProject_(data);

  const payload = script.sandbox.buildOpenCartPayload_(data, project, 10031, false).payload;

  assertEqual(payload.shipping.comment, 'комментарий: Сертифікат');
});

check('CT-10 комментарий покупателя идёт последним с подписью, когда есть блок сертификата', () => {
  const script = loadScript({ properties: CONFIGURED });
  const data = withCertificate(parfumerOrder({ comment: 'Подзвоніть після 18:00' }));
  const project = script.sandbox.resolveProject_(data);

  const payload = script.sandbox.buildOpenCartPayload_(data, project, 10031, false).payload;

  assertEqual(payload.shipping.comment,
    'Системный комментарий: Приз 5 мл за 1 грн.\n\nкомментарий: Сертифікат\n\nКомментарий клиента: Подзвоніть після 18:00');
});

check('CT-10 сертификат не уходит товаром, options и total те же, что у заказа без него', () => {
  const script = loadScript({ properties: CONFIGURED });
  const without = parfumerOrder();
  const withCert = withCertificate(without);
  const project = script.sandbox.resolveProject_(without);

  const before = script.sandbox.buildOpenCartPayload_(without, project, 10031, false).payload;
  const after = script.sandbox.buildOpenCartPayload_(withCert, project, 10031, false).payload;

  assertEqual(JSON.stringify(after.products), JSON.stringify(before.products), 'позиции не изменились');
  assertEqual(after.products.length, 1);
  assert(after.products.every((p) => p.model !== 'LOTOS-CERT-600'), 'сертификат ушёл позицией');
  assertEqual(JSON.stringify(after.options), '{"bottle":11,"spray":11,"pack":23,"wheel_prize":1}');
  assertEqual(JSON.stringify(after.options), JSON.stringify(before.options));
  assertEqual(after.total, 205);
  assertEqual(after.total, before.total);
  assert(after.shipping.comment.indexOf('Доплаты не совпали') === -1, 'расхождения нет');
});

check('CT-11 строка сертификата в Telegram стоит сразу после строки подарка, до доплат', () => {
  const script = loadScript({ properties: CONFIGURED });
  const data = withCertificate(parfumerOrder());
  const project = script.sandbox.resolveProject_(data);

  const lines = plain(script.sandbox.buildMessage_(data, { project, orderNumber: 10031 })).split('\n');

  const gift = lines.indexOf('🎁 Подарунок: флакон 5 мл за 1 грн, аромат на вибір складу');
  assert(gift !== -1, 'строка подарка пропала:\n' + lines.join('\n'));
  assertEqual(lines[gift + 1], '🎫 Сертифікат: харчування 600 грн');
  assert(lines.filter((l) => l.indexOf('Сертифікат') !== -1).length === 1, 'строка сертификата одна');
});

check('CT-9 шлюз узнаёт сертификат только по item_id, одноимённое название товаром остаётся', () => {
  const script = loadScript({ properties: CONFIGURED });
  const data = parfumerOrder({
    total: '364 грн',
    value: 364,
    ecommerceItems: [
      { item_id: '6', item_name: 'Парфум In Red Жіночі 100 мл', price: 159, quantity: 1 },
      { item_id: '7', item_name: 'Сертифікат харчування 600 грн', price: 159, quantity: 1 }
    ]
  });
  const project = script.sandbox.resolveProject_(data);

  const payload = script.sandbox.buildOpenCartPayload_(data, project, 10031, false).payload;

  assertEqual(payload.products.length, 2, 'оба товара на месте');
  assert(payload.shipping.comment.indexOf('Сертифікат') === -1, 'заметки о сертификате нет без его кода');
});

/* ------------------------------------------------------------------ */
/* Подарок личного кабинета CABINET-GIFT-<5|10|100>ML (версия 45)       */
/* ------------------------------------------------------------------ */

function cabinetGiftOrder(giftId, extraItems) {
  return parfumerOrder({
    ecommerceItems: [
      { item_id: '6', item_name: 'Парфум In Red Жіночі 100 мл', price: 159, quantity: 1 },
      { item_id: giftId, item_name: 'Подарунок з кабінету', price: 1, quantity: 1 }
    ].concat(extraItems || [])
  });
}

function orderedCounters(script) {
  return Object.keys(script.properties).filter((key) => key.indexOf('_ORDERED') !== -1);
}

check('CB-15а подарок кабинета не идёт позицией и не считается в units, цена уходит в options.wheel_prize', () => {
  const script = loadScript({ properties: CONFIGURED });
  const data = cabinetGiftOrder('CABINET-GIFT-10ML');
  const project = script.sandbox.resolveProject_(data);

  const payload = script.sandbox.buildOpenCartPayload_(data, project, 10031, false).payload;
  const fees = script.sandbox.buildFees_(data, script.sandbox.buildProducts_(data));

  assertEqual(JSON.stringify(payload.products), '[{"model":"6","price":159,"quantity":1}]',
    'подарок ушёл позицией или пропал товар');
  assertEqual(JSON.stringify(payload.options), '{"bottle":11,"spray":11,"pack":23,"wheel_prize":1}',
    'флакон и спрей только за одну оплаченную единицу, подарок отдельной строкой');
  assertEqual(payload.total, 205, 'итог');
  assertEqual(fees.matches, true, 'посчитано ' + fees.expected + ', сайт прислал ' + fees.value);
  assert(payload.shipping.comment.indexOf('Доплаты не совпали') === -1, 'расхождения нет');
});

check('CB-15а чужой CABINET-GIFT-7ML не подарок и ведёт себя как любой неизвестный товар', () => {
  const script = loadScript({ properties: CONFIGURED });
  const build = (giftId) => {
    const data = cabinetGiftOrder(giftId);
    const project = script.sandbox.resolveProject_(data);

    return script.sandbox.buildOpenCartPayload_(data, project, 10031, false).payload;
  };

  const seven = build('CABINET-GIFT-7ML');
  const unknown = build('SOME-UNKNOWN-ITEM');

  assertEqual(JSON.stringify(seven.products),
    '[{"model":"6","price":159,"quantity":1},{"model":"CABINET-GIFT-7ML","price":1,"quantity":1}]',
    'неизвестная модель обязана уйти позицией');
  assert(!seven.options || !('wheel_prize' in seven.options), 'wheel_prize у не-подарка');
  assert(seven.shipping.comment.indexOf('Личный кабинет') === -1, 'блок подарка у не-подарка');
  assert(seven.shipping.comment.indexOf('Доплаты не совпали') !== -1,
    'две единицы в units, доплаты не сходятся с 205, как у любого неизвестного товара');
  nodeAssert.deepStrictEqual(
    JSON.parse(JSON.stringify(seven).split('CABINET-GIFT-7ML').join('X')),
    JSON.parse(JSON.stringify(unknown).split('SOME-UNKNOWN-ITEM').join('X')),
    'CABINET-GIFT-7ML и неизвестный товар обработаны по-разному'
  );
});

check('CB-16 комментарий заказа: отдельный блок «Личный кабинет: N мл подарок», пометки о призе нет', () => {
  const script = loadScript({ properties: CONFIGURED });
  const data = cabinetGiftOrder('CABINET-GIFT-10ML');
  const project = script.sandbox.resolveProject_(data);

  const payload = script.sandbox.buildOpenCartPayload_(data, project, 10031, false).payload;

  assertEqual(payload.shipping.comment, 'Личный кабинет: 10 мл подарок');
  assert(payload.shipping.comment.indexOf('Системный комментарий') === -1, 'блок внутри системного комментария');
  assert(payload.shipping.comment.indexOf('Приз') === -1, 'пометка «Приз N мл за ... грн.»');
});

check('GIFT-R4 сообщение в Telegram: строка подарка с «Личный кабинет» и объёмом', () => {
  const script = loadScript({ properties: CONFIGURED });
  const data = cabinetGiftOrder('CABINET-GIFT-10ML');
  const project = script.sandbox.resolveProject_(data);

  const lines = plain(script.sandbox.buildMessage_(data, { project, orderNumber: 10031 })).split('\n');
  const gift = lines.filter((l) => l.indexOf('Личный кабинет') !== -1);

  assertEqual(gift.length, 1, 'строка подарка одна:\n' + lines.join('\n'));
  assert(gift[0].indexOf('10 мл') !== -1, 'объём подарка в строке: ' + gift[0]);
  assert(lines.every((l) => l.indexOf('Подарунок: флакон') === -1), 'строка приза барабана у подарка');
});

check('CB-17 приз барабана вместе с подарком кабинета - остаётся только подарок, счётчик игр не сдвигается', () => {
  const script = loadScript({ properties: CONFIGURED });
  const data = cabinetGiftOrder('CABINET-GIFT-100ML', [
    { item_id: 'WHEEL-PRIZE-5ML', item_name: 'Приз', price: 1, quantity: 1 }
  ]);
  const project = script.sandbox.resolveProject_(data);

  const payload = script.sandbox.buildOpenCartPayload_(data, project, 10031, false).payload;
  const message = plain(script.sandbox.buildMessage_(data, { project, orderNumber: 10031 }));

  assertEqual(payload.shipping.comment, 'Личный кабинет: 100 мл подарок', 'пометки о призе быть не должно');
  assertEqual(payload.options.wheel_prize, 1, 'wheel_prize равен цене подарка');
  assertEqual(payload.total, 205, 'один рубль, а не два');
  assertEqual(JSON.stringify(payload.products), '[{"model":"6","price":159,"quantity":1}]');
  assert(message.indexOf('Подарунок: флакон') === -1, 'строка приза барабана осталась');

  const ответ = readResponse(post(script, data));

  assertEqual(ответ.ok, true, 'заказ принят');
  assertEqual(orderedCounters(script).length, 0,
    'счётчик заказов с призом сдвинут: ' + orderedCounters(script).join(', '));
});

check('GIFT-R6 один подарок кабинета счётчик заказов с призом не сдвигает', () => {
  const script = loadScript({ properties: CONFIGURED });

  const ответ = readResponse(post(script, cabinetGiftOrder('CABINET-GIFT-5ML')));

  assertEqual(ответ.ok, true, 'заказ принят');
  assertEqual(orderedCounters(script).length, 0,
    'счётчик заказов с призом сдвинут: ' + orderedCounters(script).join(', '));
});

check('GIFT-INT тело OpenCart для товара и CABINET-GIFT-10ML целиком', () => {
  const script = loadScript({
    properties: opencartProps(),
    responses: [
      { code: 200, body: '{"success":true,"order_id":46800}' },
      { code: 200, body: '{"ok":true}' }]
  });

  post(script, cabinetGiftOrder('CABINET-GIFT-10ML'));

  nodeAssert.deepStrictEqual(JSON.parse(JSON.stringify(opencartRequest(script).body)), {
    source: 'Parfumer-1',
    order_number: '10031',
    customer: {
      firstname: 'Тест',
      lastname: 'Копія',
      phone: '0671234567',
      email: ''
    },
    shipping: {
      city: 'Київ',
      warehouse: 'Відділення №1',
      comment: 'Личный кабинет: 10 мл подарок'
    },
    products: [{ model: '6', price: 159, quantity: 1 }],
    utm: { source: 'PRYAMO' },
    referer: 'missing',
    options: { bottle: 11, spray: 11, pack: 23, wheel_prize: 1 },
    total: 205
  });
});

/* ------------------------------------------------------------------ */
/* LIMANS: «Заміна аромату» уходит в OpenCart сообщением (версия 50)    */
/* ------------------------------------------------------------------ */

const LIMANS_MESSAGE_URL = 'https://crm.limans.shop/index.php?route=extension/order/tilda_order/message';

function limansProps(extra) {
  return Object.assign({}, PARTNER, {
    OPENCART_ORDER_URL: 'https://crm.limans.shop/index.php?route=extension/order/tilda_order/create',
    OPENCART_TOKEN: 'oc-token',
    OPENCART_ENABLED_LIMANS: 'on'
  }, extra || {});
}

function limansAroma(extra) {
  return Object.assign({
    type: 'callback',
    subject: 'LIMANS — Заміна аромату',
    name: 'Світлана',
    phone: '+380968251712',
    project: 'LIMANS',
    source: 'https://limans.shop/'
  }, extra || {});
}

/**
 * Скрипт, у которого запросы в OpenCart (crm.limans.shop) отвечают заданным ответом
 * и записываются целиком вместе с параметрами, а всё остальное идёт обычной очередью
 * песочницы. Так порядок «Telegram или OpenCart первым» ни на что не влияет.
 */
function loadLimans(properties, opencartAnswer) {
  const script = loadScript({ properties, responses: [{ code: 200, body: '{"ok":true}' }] });
  const opencart = [];
  const original = script.sandbox.UrlFetchApp.fetch;

  script.sandbox.UrlFetchApp.fetch = (url, params) => {
    if (url.indexOf('https://crm.limans.shop') !== 0) {
      return original(url, params);
    }

    opencart.push({
      url,
      method: params.method,
      contentType: params.contentType,
      authorization: params.headers && params.headers.Authorization,
      payload: params.payload
    });

    const answer = opencartAnswer || { code: 200, body: '{"success":true}' };

    return {
      getResponseCode: () => answer.code,
      getContentText: () => answer.body
    };
  };

  return { script, opencart };
}

function toPartnerGroup(script) {
  return script.requests.filter((r) => r.url.indexOf('bot999:PARTNER') !== -1);
}

check('LIMANS «Заміна аромату»: один POST в /message с Bearer и телом из четырёх полей, в ответе opencart: true', () => {
  const { script, opencart } = loadLimans(limansProps());

  const ответ = readResponse(post(script, limansAroma()));

  assertEqual(opencart.length, 1, 'ровно один запрос в OpenCart');
  assertEqual(opencart[0].url, LIMANS_MESSAGE_URL, '/create заменён на /message');
  assertEqual(opencart[0].method, 'post');
  assertEqual(opencart[0].contentType, 'application/json');
  assertEqual(opencart[0].authorization, 'Bearer oc-token');
  nodeAssert.deepStrictEqual(JSON.parse(opencart[0].payload), {
    name: 'Світлана',
    phone: '+380968251712',
    subject: 'Заміна аромату',
    source: 'Limans'
  });
  assertEqual(ответ.ok, true);
  assertEqual(ответ.opencart, true);
});

check('LIMANS «Заміна аромату» всё равно переносится в партнёрскую группу клиента', () => {
  const { script } = loadLimans(limansProps());

  readResponse(post(script, limansAroma()));

  assertEqual(toPartnerGroup(script).length, 1, 'одно сообщение в группу клиента');
});

check('та же тема с другого проекта (FRENSIS) в /message не уходит', () => {
  const { script, opencart } = loadLimans(limansProps({ OPENCART_ENABLED_FRENSIS: 'on' }));

  post(script, limansAroma({ project: 'FRENSIS', source: 'https://frensis.shop/', subject: 'FRENSIS — Заміна аромату' }));

  assertEqual(opencart.length, 0);
});

check('LIMANS callback с другой темой в /message не уходит', () => {
  const { script, opencart } = loadLimans(limansProps());

  post(script, limansAroma({ subject: 'Зворотний зв’язок' }));

  assertEqual(opencart.length, 0);
});

check('проба (env: test) в OpenCart не уходит, причина в ответе', () => {
  const { script, opencart } = loadLimans(limansProps({ PARTNER_CHAT_ID_TEST: '-1003' }));

  const ответ = readResponse(post(script, limansAroma({ env: 'test' })));

  assertEqual(opencart.length, 0);
  assertEqual(ответ.ok, true);
  assert(typeof ответ.opencartReason === 'string' && ответ.opencartReason.length > 0,
    'причина, почему не ушло, должна быть в ответе');
});

check('OPENCART_ENABLED_LIMANS не равно on - в /message ничего не уходит', () => {
  ['off', 'true', ''].forEach((value) => {
    const { script, opencart } = loadLimans(limansProps({ OPENCART_ENABLED_LIMANS: value }));

    post(script, limansAroma());

    assertEqual(opencart.length, 0, 'значение "' + value + '" не включает пересылку');
  });
});

check('OPENCART_ORDER_URL без /create на конце - в OpenCart ничего не уходит, причина в ответе', () => {
  const { script, opencart } = loadLimans(limansProps({
    OPENCART_ORDER_URL: 'https://crm.limans.shop/index.php?route=extension/order/tilda_order/other'
  }));

  const ответ = readResponse(post(script, limansAroma()));

  assertEqual(opencart.length, 0);
  assertEqual(ответ.ok, true);
  assert(typeof ответ.opencartReason === 'string' && ответ.opencartReason.length > 0,
    'причина, почему не ушло, должна быть в ответе');
});

check('OpenCart ответил HTTP 500 - ответ ok: true и перенос в группу клиента состоялся', () => {
  const { script } = loadLimans(limansProps(), { code: 500, body: 'Internal Server Error' });

  const ответ = readResponse(post(script, limansAroma()));

  assertEqual(ответ.ok, true);
  assert(ответ.opencart !== true, 'отказ не выдаётся за успех');
  assertEqual(toPartnerGroup(script).length, 1, 'заявка клиенту дошла');
});

check('OpenCart ответил success: false (Invalid api_key) - ответ ok: true и перенос в группу клиента состоялся', () => {
  const { script } = loadLimans(limansProps(), {
    code: 200,
    body: '{"success":false,"error":"Invalid api_key"}'
  });

  const ответ = readResponse(post(script, limansAroma()));

  assertEqual(ответ.ok, true);
  assert(ответ.opencart !== true, 'отказ не выдаётся за успех');
  assertEqual(toPartnerGroup(script).length, 1, 'заявка клиенту дошла');
});

check('G51-1 callback с текстом: после темы строка "Повідомлення:" и экранированный текст, служебные строки отброшены; без текста сообщение как в версии 50', () => {
  const script = loadScript({ properties: CONFIGURED });
  const lead = limansAroma({ message: 'Проєкт: LIMANS\nСайт: limans.shop\nХочу <b>інший</b> & свіжіший аромат' });
  const project = script.sandbox.resolveProject_(lead);

  const html = script.sandbox.buildMessage_(lead, { project, orderNumber: '' });
  const withText = plain(html);

  assert(withText.indexOf('📌 Тема: Заміна аромату\n📝 Повідомлення:\nХочу &lt;b&gt;інший&lt;/b&gt; &amp; свіжіший аромат') !== -1,
    'строка и экранированный текст сразу после темы: ' + withText);
  assert(html.indexOf('📝 <b>Повідомлення:</b>') !== -1, 'заголовок строки жирным');
  assert(withText.indexOf('Проєкт: LIMANS') === -1, 'служебная строка "Проєкт:" осталась');
  assertEqual((withText.match(/Сайт: limans\.shop/g) || []).length, 1, 'служебная строка "Сайт:" дублирует шапку');

  const without = plain(script.sandbox.buildMessage_(limansAroma(), { project, orderNumber: '' }));
  const onlyService = plain(script.sandbox.buildMessage_(
    limansAroma({ message: 'Проєкт: LIMANS\nСайт: limans.shop' }), { project, orderNumber: '' }
  ));

  assert(without.indexOf('📝') === -1 && without.indexOf('Повідомлення:') === -1, 'без текста строки быть не должно');
  assertEqual(onlyService, without, 'после очистки текста нет - сообщение как без текста');
});

check('G51-2 группа клиента: callback с текстом - "enquiry: <тема>" и текст строкой ниже, без текста - только тема, без обоих - нет строки enquiry', () => {
  const script = loadScript({ properties: PARTNER });
  const project = script.sandbox.resolveProject_(limansAroma());
  const build = (extra) => String(script.sandbox.buildPartnerMessage_(limansAroma(extra), project, 'callback')).split('\n');

  const withText = build({ message: 'Хочу інший аромат' });
  const at = withText.indexOf('enquiry: Заміна аромату');
  assert(at !== -1, 'строка enquiry с темой: ' + withText.join(' | '));
  assertEqual(withText[at + 1], 'Хочу інший аромат', 'текст на новой строке сразу после темы');

  const withoutText = build();
  assert(withoutText.indexOf('enquiry: Заміна аромату') !== -1, 'тема без текста: ' + withoutText.join(' | '));
  assert(withoutText.indexOf('Хочу інший аромат') === -1);

  const neither = build({ subject: '' });
  assertEqual(neither.filter((line) => line.indexOf('enquiry:') === 0).length, 0, 'без темы и текста строки enquiry нет');
});

check('G51-3 LIMANS «Заміна аромату» с текстом: в /message уходит тело { name, phone, subject: "Заміна аромату: <текст>", source }, без текста тема прежняя', () => {
  const { script, opencart } = loadLimans(limansProps());

  readResponse(post(script, limansAroma({ message: 'Хочу інший аромат' })));

  assertEqual(opencart.length, 1, 'ровно один запрос в OpenCart');
  assertEqual(opencart[0].url, LIMANS_MESSAGE_URL);
  nodeAssert.deepStrictEqual(JSON.parse(opencart[0].payload), {
    name: 'Світлана',
    phone: '+380968251712',
    subject: 'Заміна аромату: Хочу інший аромат',
    source: 'Limans'
  });

  const empty = loadLimans(limansProps());

  readResponse(post(empty.script, limansAroma({ message: '' })));

  nodeAssert.deepStrictEqual(JSON.parse(empty.opencart[0].payload), {
    name: 'Світлана',
    phone: '+380968251712',
    subject: 'Заміна аромату',
    source: 'Limans'
  });
});

/* ------------------------------------------------------------------ */

if (failures.length) {
  console.error('\nПРОВАЛЕНО ' + failures.length + ' из ' + (passed + failures.length) + '\n');
  failures.forEach((failure) => {
    console.error('✗ ' + failure.name);
    console.error('  ' + String(failure.error.message).split('\n').join('\n  ') + '\n');
  });
  process.exit(1);
}

console.log('Пройдено проверок: ' + passed);
