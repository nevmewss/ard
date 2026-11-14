/**
 * Прогон настоящих заявок через настоящего бота, без Apps Script и без сайта.
 *
 * Берётся тот же самый src/main.gs, что поедет в Apps Script. Подменяются только
 * четыре обёртки Google: свойства скрипта читаются из локального файла,
 * UrlFetchApp ходит в Telegram через curl, блокировка и кэш живут в памяти.
 * Логика сообщения, нумерации и разбора payload - неподменённая, боевая.
 *
 * Смысл: формулировки и порядок строк видно глазами в реальном чате,
 * правится за секунды, и ничего из этого не требует ни выката, ни правок сайта.
 *
 * Настройка - gateway/apps-script/config.local.json (в gitignore):
 *
 *     {
 *       "TELEGRAM_BOT_TOKEN": "...",
 *       "TELEGRAM_CHAT_ID": "-100...",
 *       "ALLOWED_CHAT_IDS": ["-100..."]
 *     }
 *
 * ⛔ Бот боевой. `ALLOWED_CHAT_IDS` - единственные чаты, куда этой запускалке
 * разрешено писать. Всё остальное она отказывается отправлять, и перед каждой
 * отправкой печатает название чата, чтобы опечатка в id была видна глазом,
 * а не по сообщению в группе клиента.
 *
 * Запуск:
 *     node gateway/apps-script/test/live-send.js --list
 *     node gateway/apps-script/test/live-send.js order-full
 *     node gateway/apps-script/test/live-send.js order-full --dry
 *     node gateway/apps-script/test/live-send.js --all
 *
 * Отдельно - проверка уже задеплоенного скрипта:
 *
 *     node gateway/apps-script/test/live-send.js order-full --exec <адрес /exec>
 *
 * В этом режиме заявка уходит по сети в настоящий Apps Script, и запускалка
 * принудительно проставляет ей `env: "test"`. Скрипт по этой метке шлёт
 * в TELEGRAM_CHAT_ID_TEST и считает отдельным счётчиком, а если тестовый чат
 * не настроен - отказывается отправлять вовсе. В группу лидов такая заявка
 * не попадёт даже при полностью боевых настройках.
 *
 * Счётчики номеров пишутся обратно в config.local.json, поэтому нумерация
 * ведёт себя как на боевой: продолжается от запуска к запуску.
 */

'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const SOURCE = path.join(ROOT, 'src', 'main.gs');
const CONFIG = path.join(ROOT, 'config.local.json');
const FIXTURES = path.join(__dirname, 'fixtures');

/* ------------------------------------------------------------------ */

function readConfig() {
  if (!fs.existsSync(CONFIG)) {
    fail(
      'Нет файла ' + rel(CONFIG) + '\n\n' +
      'Создать с таким содержимым:\n' +
      JSON.stringify({ TELEGRAM_BOT_TOKEN: 'токен', TELEGRAM_CHAT_ID: 'chat_id' }, null, 2) +
      '\n\nЗначения передаёт владелец отдельно. Файл в gitignore, в репозиторий не попадёт.'
    );
  }

  const config = JSON.parse(fs.readFileSync(CONFIG, 'utf8'));

  ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID'].forEach((key) => {
    if (!config[key]) {
      fail('В ' + rel(CONFIG) + ' не заполнено ' + key);
    }
  });

  if (!Array.isArray(config.ALLOWED_CHAT_IDS) || !config.ALLOWED_CHAT_IDS.length) {
    fail(
      'В ' + rel(CONFIG) + ' не заполнен ALLOWED_CHAT_IDS.\n\n' +
      'Бот боевой, поэтому список чатов задаётся явно:\n' +
      '  "ALLOWED_CHAT_IDS": ["' + config.TELEGRAM_CHAT_ID + '"]\n\n' +
      'Дописать сюда боевую группу лидов - осознанное действие, а не побочный эффект.'
    );
  }

  return config;
}

/**
 * Все чаты, куда этот прогон может написать: общий плюс переопределения
 * по проектам. Проверяются до первой отправки, а не по ходу дела.
 */
function targetChats(config) {
  /* `PARTNER_CHAT_ID*` попадают сюда намеренно: с 11.09 шлюз дублирует формы
     обратной связи в ЧУЖУЮ группу клиента, где сидят живые менеджеры. Этот
     сторож - единственное, что стоит между запускалкой и ими. */
  return Object.keys(config)
    .filter((key) => key === 'TELEGRAM_CHAT_ID' || key.indexOf('TELEGRAM_CHAT_ID_') === 0
      || key === 'PARTNER_CHAT_ID' || key.indexOf('PARTNER_CHAT_ID_') === 0)
    .map((key) => String(config[key]))
    .filter((id, index, all) => id && all.indexOf(id) === index);
}

/**
 * Отказывается работать, если цель не в белом списке, и показывает,
 * как чат называется на самом деле. Опечатка в id ловится здесь,
 * а не сообщением в группе клиента.
 */
function assertChatsAllowed(config) {
  const allowed = config.ALLOWED_CHAT_IDS.map(String);

  targetChats(config).forEach((id) => {
    if (allowed.indexOf(id) === -1) {
      fail(
        'Чат ' + id + ' не в ALLOWED_CHAT_IDS - отправка отменена.\n\n' +
        'Разрешены: ' + allowed.join(', ') + '\n' +
        'Если написать туда действительно нужно, дописать id в ' + rel(CONFIG) + '.'
      );
    }

    const chat = describeChat(config.TELEGRAM_BOT_TOKEN, id);
    console.log('цель: ' + id + ' - ' + chat);
  });
}

/** Спрашивает у Telegram, как называется чат. */
function describeChat(token, id) {
  let out;

  try {
    out = execFileSync('curl', [
      '-s', '--max-time', '20', '-G',
      '--data-urlencode', 'chat_id=' + id,
      'https://api.telegram.org/bot' + token + '/getChat'
    ], { encoding: 'utf8' });
  } catch (error) {
    return 'название не спросить: ' + error.message;
  }

  let body;

  try {
    body = JSON.parse(out);
  } catch (error) {
    return 'ответ не разобран';
  }

  if (!body.ok) {
    fail('Telegram не знает чат ' + id + ': ' + (body.description || '?'));
  }

  const chat = body.result || {};

  return (chat.title || chat.username || chat.first_name || '?') + ' (' + (chat.type || '?') + ')';
}

function writeConfig(config) {
  fs.writeFileSync(CONFIG, JSON.stringify(config, null, 2) + '\n', 'utf8');
}

function rel(file) {
  return path.relative(process.cwd(), file);
}

function fail(message) {
  console.error('\n' + message + '\n');
  process.exit(1);
}

/* ------------------------------------------------------------------ */

/**
 * Поднимает боевой main.gs с локальными обёртками.
 *
 * @param {Object} properties свойства скрипта, меняются на месте
 * @param {boolean} dry true - в Telegram не ходим, только печатаем сообщение
 */
function loadScript(properties, dry, liveOpencart) {
  const cache = new Map();
  const sent = [];

  const sandbox = {
    console: {
      log: (m) => console.log('  [log] ' + m),
      warn: (m) => console.warn('  [warn] ' + m),
      error: (m) => console.error('  [error] ' + m)
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (key) => (key in properties ? String(properties[key]) : null),
        setProperty: (key, value) => {
          properties[key] = String(value);
        }
      })
    },
    LockService: {
      getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} })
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
        const body = JSON.parse(params.payload);
        sent.push(body);

        /* Адресов теперь два. Телеграм показываем сообщением, как раньше;
           заказ в OpenCart - целиком, потому что смотреть в нём надо состав,
           доплаты и комментарий, а не текст. */
        const isTelegram = url.indexOf('api.telegram.org') !== -1;

        if (isTelegram) {
          console.log('\n--- сообщение ---\n' + body.text + '\n--- конец ---\n');
        } else {
          console.log('\n--- заказ в OpenCart ---');
          console.log(JSON.stringify(body, null, 2));
          console.log('--- конец ---\n');
        }

        if (dry && isTelegram && body && String(body.chat_id).indexOf('dry-partner') === 0) {
          console.log('\n--- в чужую группу клиента (' + body.chat_id + ') ---');
          console.log(body.text);
          console.log('--- конец ---\n');
        }

        if (dry) {
          /* Ответ должен быть в формате того, к кому обращались, иначе скрипт
             сочтёт сухой прогон отказом OpenCart. */
          return {
            getResponseCode: () => 200,
            /* order_id не 0: из него теперь берётся номер, который увидит покупатель,
               и с нулём сухой прогон показывал бы запасной номер T-, как при отказе. */
            getContentText: () => (isTelegram
              ? '{"ok":true,"dry":true}'
              : '{"success":true,"order_id":' + DRY_ORDER_ID + ',"dry":true}')
          };
        }

        /* Заказ уходит в боевую базу клиента, поэтому нужен отдельный явный флаг.
           Без него печатаем и не отправляем: заявку в телеграме это не ломает. */
        if (!isTelegram && !liveOpencart) {
          console.log('  [пропущено] в OpenCart не отправлено, нужен флаг --opencart\n');
          return {
            getResponseCode: () => 200,
            getContentText: () => '{"success":true,"order_id":' + DRY_ORDER_ID + ',"dry":true}'
          };
        }

        const response = curlPost(url, params);

        if (isTelegram) {
          reportTelegram(response);
        } else {
          console.log('  ответ OpenCart: HTTP ' + response.getResponseCode()
            + ' ' + response.getContentText() + '\n');
        }

        return response;
      }
    },
    Utilities: {
      sleep: (ms) => {
        // Пауза между повторами. Синхронная, как в Apps Script.
        const until = Date.now() + ms;
        while (Date.now() < until) { /* ждём */ }
      },
      formatDate: () => new Date().toLocaleString('ru-RU', {
        timeZone: 'Europe/Kyiv',
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit'
      }).replace(',', '')
    },
    ContentService: {
      MimeType: { JSON: 'JSON' },
      createTextOutput: (text) => ({ setMimeType: () => ({ getContent: () => text }) })
    }
  };

  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(SOURCE, 'utf8'), sandbox, { filename: SOURCE });

  return { sandbox, sent };
}

/**
 * Печатает, что об отправке думает сам Telegram.
 *
 * Ответ sendMessage содержит сохранённое сообщение целиком, поэтому это
 * не догадка о том, как оно отрисовалось, а то, что в чате реально лежит.
 * Кривая HTML-разметка тут же вылезает ошибкой 400 «can't parse entities».
 */
function reportTelegram(response) {
  const code = response.getResponseCode();
  let body;

  try {
    body = JSON.parse(response.getContentText());
  } catch (error) {
    console.log('  telegram: HTTP ' + code + ', ответ не разобран: ' + response.getContentText());
    return;
  }

  if (!body.ok) {
    console.log('  telegram: HTTP ' + code + ' ОТКАЗ - ' + (body.description || '?'));
    return;
  }

  const message = body.result || {};
  const entities = (message.entities || []).length;

  console.log('  telegram: доставлено, message_id ' + message.message_id
    + ', чат ' + ((message.chat || {}).title || (message.chat || {}).id)
    + ', разметка разобрана в ' + entities + ' фрагментов');
}

/** Синхронный POST через curl: UrlFetchApp в Apps Script тоже синхронный. */
function curlPost(url, params) {
  let out;

  const args = [
    '-s', '--max-time', '30',
    '-w', '\n%{http_code}',
    '-X', 'POST',
    '-H', 'Content-Type: ' + (params.contentType || 'application/json')
  ];

  /* Заголовки нужны OpenCart: там ключ уходит в Authorization. */
  const headers = params.headers || {};
  Object.keys(headers).forEach((name) => {
    args.push('-H', name + ': ' + headers[name]);
  });

  args.push('--data-binary', '@-', url);

  try {
    out = execFileSync('curl', args, { input: params.payload, encoding: 'utf8' });
  } catch (error) {
    return { getResponseCode: () => 0, getContentText: () => 'curl: ' + error.message };
  }

  const split = out.lastIndexOf('\n');

  return {
    getResponseCode: () => Number(out.slice(split + 1)) || 0,
    getContentText: () => out.slice(0, split)
  };
}

/* ------------------------------------------------------------------ */

function listFixtures() {
  return fs.readdirSync(FIXTURES)
    .filter((name) => name.endsWith('.json'))
    .map((name) => name.replace(/\.json$/, ''))
    .sort();
}

function loadFixture(name) {
  const file = path.join(FIXTURES, name + '.json');

  if (!fs.existsSync(file)) {
    fail('Нет заявки «' + name + '».\nЕсть: ' + listFixtures().join(', '));
  }

  const fixture = JSON.parse(fs.readFileSync(file, 'utf8'));

  // Свежий transaction_id на каждый запуск, иначе защита от повторов
  // не даст переслать ту же заявку второй раз.
  fixture.payload.transaction_id = String(fixture.payload.transaction_id || 'TEST')
    .replace(/-\d+$/, '') + '-' + Date.now().toString(36).toUpperCase();

  return fixture;
}

/* ------------------------------------------------------------------ */

/**
 * Шлёт заявку в задеплоенный Apps Script, как это делает сайт: тело text/plain.
 * Метка env:test проставляется здесь принудительно и снять её нельзя -
 * это единственная защита боевой группы в этом режиме.
 */
/**
 * Объясняет словами, что случилось с пересылкой в OpenCart.
 * Читать JSON глазами каждый раз - лишняя работа и лишний повод не заметить skipped.
 */
function describeOpenCart(answer) {
  if (answer && answer.duplicate) {
    return 'ПОВТОР: заявка с таким transaction_id уже принималась, ничего не отправлялось';
  }

  const oc = answer && answer.opencart;

  if (!oc) {
    return 'в ответе нет блока opencart: скорее всего на боевой залита старая версия';
  }

  if (oc.skipped) {
    return 'ПРОПУЩЕНО, в OpenCart не ходили. Причина: ' + (oc.reason || 'не названа');
  }

  if (oc.ok) {
    return 'СОЗДАН заказ order_id ' + oc.orderId + (oc.duplicate ? ' (дубль у них)' : '');
  }

  return 'ОТКАЗ OpenCart: ' + (oc.error || 'причина не названа');
}

/** Выдуманный номер заказа для сухого прогона. Заведомо не похож на настоящий. */
const DRY_ORDER_ID = 990001;

function postToDeployed(url, payload) {
  /* Метка повтора живёт 6 часов, а transaction_id в фикстурах постоянный. Без своего
     суффикса второй прогон того же файла за день молча не делает ничего: ни телеграма,
     ни OpenCart, ответ duplicate:true. Для боевой защиты это правильно, для проверки нет. */
  const unique = String(payload.transaction_id || 'LUX-LIVE')
    + '-' + Date.now().toString(36);

  const body = JSON.stringify(Object.assign({}, payload, {
    env: 'test',
    transaction_id: unique
  }));

  console.log('  transaction_id: ' + unique);

  let out;

  try {
    out = execFileSync('curl', [
      // -X POST здесь нельзя: Apps Script на /exec отвечает редиректом
      // на googleusercontent, и curl с -X погнал бы туда снова POST,
      // получив 405. Без -X он сам переключится на GET, как и надо.
      '-s', '--max-time', '60', '-L',
      '-w', '\n%{http_code}',
      '-H', 'Content-Type: text/plain;charset=UTF-8',
      '--data-binary', '@-',
      url
    ], { input: body, encoding: 'utf8' });
  } catch (error) {
    fail('Запрос не ушёл: ' + error.message);
  }

  const split = out.lastIndexOf('\n');
  const code = Number(out.slice(split + 1)) || 0;
  const text = out.slice(0, split);

  console.log('  HTTP ' + code + ': ' + text);

  let answer;

  try {
    answer = JSON.parse(text);
  } catch (error) {
    return { ok: false, error: 'ответ не JSON' };
  }

  console.log('  OpenCart: ' + describeOpenCart(answer));

  return answer;
}

function runAgainstDeployed(url, names) {
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) {
    fail(
      'Ожидается адрес развёртывания вида\n' +
      '  https://script.google.com/macros/s/AKfyc.../exec\n' +
      'Получено: ' + url
    );
  }

  console.log('Задеплоенный скрипт: ' + url);
  console.log('Всем заявкам принудительно проставляется env:test.\n');

  let failed = 0;

  names.forEach((name) => {
    const fixture = loadFixture(name);
    console.log('===== ' + name + ': ' + fixture.about + ' =====');

    const answer = postToDeployed(url, fixture.payload);

    if (!answer.ok) {
      failed++;
    }
  });

  if (failed) {
    fail(
      'Отклонено заявок: ' + failed + '\n\n' +
      'Если в ответе «TELEGRAM_CHAT_ID_TEST не задан» - это не поломка, а защита: ' +
      'задать в свойствах скрипта тестовую группу.'
    );
  }

  console.log('\nГотово. Смотреть в тестовой группе.');
}

function main() {
  const args = process.argv.slice(2);
  const dry = args.includes('--dry');
  const liveOpencart = args.includes('--opencart');
  const execIndex = args.indexOf('--exec');
  const execUrl = execIndex === -1 ? '' : args[execIndex + 1];
  const names = args
    .filter((arg) => !arg.startsWith('--'))
    .filter((arg) => arg !== execUrl);

  if (args.includes('--list') || (!names.length && !args.includes('--all'))) {
    console.log('Готовые заявки:\n');
    listFixtures().forEach((name) => {
      const fixture = JSON.parse(fs.readFileSync(path.join(FIXTURES, name + '.json'), 'utf8'));
      console.log('  ' + name.padEnd(18) + fixture.about);
    });
    console.log('\n  node gateway/apps-script/test/live-send.js <имя> [--dry]');
    console.log('  node gateway/apps-script/test/live-send.js --all');
    console.log('  node gateway/apps-script/test/live-send.js <имя> --exec <адрес /exec>');
    console.log('');
    console.log('  --opencart  разрешить отправку заказа в OpenCart. Без него запрос');
    console.log('              печатается, но не уходит: база клиента боевая');
    console.log('  --заказы-тоже  разрешить заказы в режиме --exec. Без него они');
    console.log('              отклоняются: заказ через боевой шлюз идёт в базу клиента');
    return;
  }

  if (execIndex !== -1) {
    if (!execUrl) {
      fail('После --exec нужен адрес развёртывания.');
    }

    const chosenNames = args.includes('--all') ? listFixtures() : names;

    /* ⛔ Заказы через боевой шлюз - только с явным флагом.
   
       В режиме `--exec` оба здешних предохранителя не работают: заявка уходит
       не через локальный main.gs, а в развёрнутый, поэтому ни `--opencart`,
       ни `ALLOWED_CHAT_IDS` до неё не достают. Так 11.09 появился настоящий
       заказ 46657 в базе клиента, а 10.09 - заказ 46645. Пометка `env: test`
       от этого не спасала.
   
       С 11.09 шлюз пробные заказы в опенкарт не пускает (версия 10), но это
       второй рубеж. Первый - здесь: не дать отправить заказ, не подумав. */
    const orders = chosenNames.filter((name) => {
      const fixture = JSON.parse(fs.readFileSync(path.join(FIXTURES, name + '.json'), 'utf8'));
      return String(fixture.payload && fixture.payload.type) === 'order';
    });

    if (orders.length && !args.includes('--заказы-тоже')) {
      fail(
        'Через боевой шлюз выбраны заказы: ' + orders.join(', ') + '\n\n' +
        'Заказ идёт дальше телеграма - в базу клиента. Так уже появились\n' +
        'настоящие заказы 46645 и 46657, оба удаляли руками.\n\n' +
        'Если это правда нужно, добавить --заказы-тоже.'
      );
    }

    return runAgainstDeployed(execUrl, chosenNames);
  }

  /* В сухом прогоне ничего никуда не уходит, поэтому настройки фиктивные,
     но полные: без тестовой группы отклонялись бы заявки с env:test,
     а без адреса OpenCart не было бы видно тело заказа. */
  const config = dry
    ? {
      TELEGRAM_BOT_TOKEN: 'dry',
      TELEGRAM_CHAT_ID: 'dry',
      TELEGRAM_CHAT_ID_TEST: 'dry-test',
      OPENCART_ORDER_URL: 'https://limans.shop/dry-run',
      OPENCART_TOKEN: 'dry',
      OPENCART_ENABLED: 'on',
      /* Чтобы сухой прогон показывал и дубль в чужую группу, а не молчал. */
      PARTNER_BOT_TOKEN: 'dry',
      PARTNER_CHAT_ID: 'dry-partner',
      PARTNER_CHAT_ID_TEST: 'dry-partner-test',
      PARTNER_ENABLED: 'on'
    }
    : readConfig();

  if (!dry) {
    assertChatsAllowed(config);
  }

  const chosen = args.includes('--all') ? listFixtures() : names;
  let failed = 0;

  chosen.forEach((name) => {
    const fixture = loadFixture(name);

    console.log('\n===== ' + name + ': ' + fixture.about + ' =====');

    const script = loadScript(config, dry, liveOpencart);
    const output = script.sandbox.doPost({
      postData: { contents: JSON.stringify(fixture.payload) }
    });
    const answer = JSON.parse(output.getContent());

    console.log('ответ скрипта: ' + JSON.stringify(answer));

    if (!answer.ok) {
      failed++;
    }
  });

  if (!dry) {
    writeConfig(config);
    console.log('\nСчётчики сохранены в ' + rel(CONFIG));
  }

  if (failed) {
    fail('Не отправлено заявок: ' + failed);
  }

  console.log('\nГотово. Смотреть в чате бота.');
}

main();
