'use strict';

/**
 * Проверки слоя, который заменил сервисы Apps Script.
 *
 * Логику шлюза проверяет `gateway/apps-script/test/message.test.js` - те же
 * 135 проверок, что и до переезда, и тот же файл `main.gs`. Здесь проверяется
 * только новое: база вместо свойств, транзакция вместо блокировки, синхронный
 * запрос вместо `UrlFetchApp`, маршруты.
 *
 * Запуск: node gateway/gateway/test/gateway.test.js
 */

const assert = require('assert');
const http = require('http');
const path = require('path');

const { createPlatform, formatDate } = require('../src/platform');
const { loadCore } = require('../src/core');
const { createServer } = require('../src/server');
const { stop: stopFetchWorker } = require('../src/sync-fetch');

let passed = 0;
const failures = [];

function check(name, fn) {
  return Promise.resolve()
    .then(fn)
    .then(function () { passed++; })
    .catch(function (error) { failures.push({ name: name, error: error }); });
}

const quiet = { log: function () {}, warn: function () {}, error: function () {} };

function collectingConsole() {
  const lines = [];
  return {
    lines: lines,
    log: function (m) { lines.push(String(m)); },
    warn: function (m) { lines.push(String(m)); },
    error: function (m) { lines.push(String(m)); }
  };
}

/* ------------------------------------------------------------------ */
/* Свойства                                                            */
/* ------------------------------------------------------------------ */

async function propertyChecks() {
  await check('П1 отсутствующее свойство это null, а не пустая строка', function () {
    const platform = createPlatform({ console: quiet });
    assert.strictEqual(platform.properties.getProperty('НЕТ_ТАКОГО'), null);
    platform.close();
  });

  await check('П2 записанное читается, удалённое снова null', function () {
    const platform = createPlatform({ console: quiet });
    platform.properties.setProperty('СЧЁТ', 7);
    assert.strictEqual(platform.properties.getProperty('СЧЁТ'), '7');
    platform.properties.deleteProperty('СЧЁТ');
    assert.strictEqual(platform.properties.getProperty('СЧЁТ'), null);
    platform.close();
  });

  await check('П3 настройки берутся из окружения', function () {
    process.env.TELEGRAM_CHAT_ID = '-100777';
    const platform = createPlatform({ console: quiet });
    assert.strictEqual(platform.properties.getProperty('TELEGRAM_CHAT_ID'), '-100777');
    delete process.env.TELEGRAM_CHAT_ID;
    platform.close();
  });

  await check('П4 счётчик из окружения НЕ читается: иначе он застыл бы навсегда', function () {
    process.env.LUX_PARFUM_ORDER_NUMBER = '99999';
    const platform = createPlatform({ console: quiet });
    assert.strictEqual(platform.properties.getProperty('LUX_PARFUM_ORDER_NUMBER'), null);
    platform.properties.setProperty('LUX_PARFUM_ORDER_NUMBER', '10500');
    assert.strictEqual(platform.properties.getProperty('LUX_PARFUM_ORDER_NUMBER'), '10500');
    delete process.env.LUX_PARFUM_ORDER_NUMBER;
    platform.close();
  });

  await check('П5 пустая строка в окружении не считается заданной настройкой', function () {
    process.env.OPENCART_ENABLED = '';
    const platform = createPlatform({ console: quiet });
    assert.strictEqual(platform.properties.getProperty('OPENCART_ENABLED'), null);
    delete process.env.OPENCART_ENABLED;
    platform.close();
  });
}

/* ------------------------------------------------------------------ */
/* Блокировка и кеш                                                    */
/* ------------------------------------------------------------------ */

async function lockAndCacheChecks() {
  await check('Б1 запись внутри блокировки доезжает до базы', function () {
    const platform = createPlatform({ console: quiet });
    const lock = platform.services.LockService.getScriptLock();

    assert.strictEqual(lock.tryLock(1000), true);
    platform.properties.setProperty('X', '1');
    lock.releaseLock();

    assert.strictEqual(platform.properties.getProperty('X'), '1');
    platform.close();
  });

  await check('Б2 блокировка берётся и отпускается многократно', function () {
    const platform = createPlatform({ console: quiet });
    const lock = platform.services.LockService.getScriptLock();

    for (let i = 0; i < 50; i++) {
      lock.tryLock(1000);
      platform.properties.setProperty('N', String(i));
      lock.releaseLock();
    }

    assert.strictEqual(platform.properties.getProperty('N'), '49');
    platform.close();
  });

  await check('К1 кеш отдаёт положенное и забывает удалённое', function () {
    const platform = createPlatform({ console: quiet });
    const cache = platform.services.CacheService.getScriptCache();

    assert.strictEqual(cache.get('k'), null);
    cache.put('k', 'v', 60);
    assert.strictEqual(cache.get('k'), 'v');
    cache.remove('k');
    assert.strictEqual(cache.get('k'), null);
    platform.close();
  });

  await check('К2 просроченное значение не отдаётся', function () {
    let clock = 1000000;
    const platform = createPlatform({ console: quiet, now: function () { return clock; } });
    const cache = platform.services.CacheService.getScriptCache();

    cache.put('k', 'v', 10);
    clock += 9000;
    assert.strictEqual(cache.get('k'), 'v');
    clock += 2000;
    assert.strictEqual(cache.get('k'), null);
    platform.close();
  });
}

/* ------------------------------------------------------------------ */
/* Даты                                                                */
/* ------------------------------------------------------------------ */

async function dateChecks() {
  await check('Д1 форматы, которые просит шлюз', function () {
    const stamp = new Date('2026-09-20T09:05:07Z');

    assert.strictEqual(formatDate(stamp, 'Europe/Kyiv', 'yyyy-MM-dd'), '2026-09-20');
    assert.strictEqual(formatDate(stamp, 'Europe/Kyiv', 'dd.MM.yyyy'), '20.09.2026');
    assert.strictEqual(formatDate(stamp, 'Europe/Kyiv', 'HH:mm'), '12:05');
    assert.strictEqual(formatDate(stamp, 'Europe/Kyiv', 'dd.MM.yyyy HH:mm'), '20.09.2026 12:05');
  });

  await check('Д2 полночь по Киеву это 00, а не 24, и день уже следующий', function () {
    const stamp = new Date('2026-09-19T21:10:00Z');

    assert.strictEqual(formatDate(stamp, 'Europe/Kyiv', 'HH:mm'), '00:10');
    assert.strictEqual(formatDate(stamp, 'Europe/Kyiv', 'yyyy-MM-dd'), '2026-09-20');
  });

  await check('Д3 зимнее время считается само', function () {
    const winter = new Date('2026-12-20T22:30:00Z');

    assert.strictEqual(formatDate(winter, 'Europe/Kyiv', 'yyyy-MM-dd'), '2026-12-21');
    assert.strictEqual(formatDate(winter, 'Europe/Kyiv', 'HH:mm'), '00:30');
  });
}

/* ------------------------------------------------------------------ */
/* Сквозной заказ, без выхода в сеть                                   */
/* ------------------------------------------------------------------ */

function fakeNetwork() {
  const calls = [];

  return {
    calls: calls,
    UrlFetchApp: {
      fetch: function (url, options) {
        calls.push({ url: url, options: options, payload: JSON.parse(options.payload) });

        if (url.indexOf('api.telegram.org') !== -1) {
          return {
            getResponseCode: function () { return 200; },
            getContentText: function () { return '{"ok":true}'; }
          };
        }

        return {
          getResponseCode: function () { return 200; },
          getContentText: function () {
            return JSON.stringify({ success: true, order_id: 46999 });
          }
        };
      }
    }
  };
}

const ORDER = {
  type: 'order',
  project: 'TOP-PARFUM',
  site: 'https://top-parfum.shop/store',
  name: 'Іван',
  lastName: 'Петренко',
  phone: '+380971112233',
  transaction_id: 'tx-1',
  ecommerceItems: [{ item_id: '00444', item_name: 'Petit Matin 10 ml', price: 250, quantity: 1 }],
  value: 250
};

async function orderChecks() {
  const env = {
    TELEGRAM_BOT_TOKEN: 'тест-токен',
    TELEGRAM_CHAT_ID: '-100111',
    OPENCART_ORDER_URL: 'https://opencart.example/api/order',
    OPENCART_TOKEN: 'ключ',
    OPENCART_ENABLED: 'on'
  };

  function withEnv(fn) {
    const saved = {};
    Object.keys(env).forEach(function (key) {
      saved[key] = process.env[key];
      process.env[key] = env[key];
    });

    try {
      return fn();
    } finally {
      Object.keys(env).forEach(function (key) {
        if (saved[key] === undefined) {
          delete process.env[key];
        } else {
          process.env[key] = saved[key];
        }
      });
    }
  }

  await check('З1 заказ проходит целиком: номер опенкарта, телеграм, счётчик', function () {
    withEnv(function () {
      const net = fakeNetwork();
      const core = loadCore({ console: quiet, overrides: { UrlFetchApp: net.UrlFetchApp } });
      const answer = JSON.parse(
        core.call('doPost', { postData: { contents: JSON.stringify(ORDER) } }).getContent()
      );

      assert.strictEqual(answer.ok, true, 'ответ не ok: ' + JSON.stringify(answer));
      assert.strictEqual(String(answer.orderNumber), '46999', 'номер покупателю - из опенкарта');

      const opencart = net.calls.filter(function (c) { return c.url.indexOf('opencart') !== -1; });
      const telegram = net.calls.filter(function (c) { return c.url.indexOf('telegram') !== -1; });

      assert.strictEqual(opencart.length, 1, 'в опенкарт ушёл ровно один запрос');
      assert.strictEqual(telegram.length, 1, 'в телеграм ушёл ровно один запрос');
      assert.strictEqual(opencart[0].options.headers.Authorization, 'Bearer ключ');
      assert.strictEqual(telegram[0].payload.chat_id, '-100111');
      assert.ok(String(telegram[0].payload.text).indexOf('46999') !== -1, 'номер есть в сообщении');

      assert.strictEqual(
        core.platform.properties.getProperty('TOP_PARFUM_ORDER_NUMBER'),
        '10031',
        'счётчик сдвинулся от нижней границы'
      );

      core.close();
    });
  });

  await check('З2 повтор той же заявки второй заказ не создаёт', function () {
    withEnv(function () {
      const net = fakeNetwork();
      const core = loadCore({ console: quiet, overrides: { UrlFetchApp: net.UrlFetchApp } });
      const body = { postData: { contents: JSON.stringify(ORDER) } };

      core.call('doPost', body);
      const second = JSON.parse(core.call('doPost', body).getContent());

      assert.strictEqual(second.duplicate, true, 'повтор помечен дублем');

      const opencart = net.calls.filter(function (c) { return c.url.indexOf('opencart') !== -1; });
      assert.strictEqual(opencart.length, 1, 'в опенкарт ушёл один запрос, а не два');

      core.close();
    });
  });

  await check('З3 нумерация сквозная и без дыр на десяти заказах подряд', function () {
    withEnv(function () {
      const net = fakeNetwork();
      const core = loadCore({ console: quiet, overrides: { UrlFetchApp: net.UrlFetchApp } });

      for (let i = 0; i < 10; i++) {
        const order = Object.assign({}, ORDER, { transaction_id: 'tx-' + i });
        core.call('doPost', { postData: { contents: JSON.stringify(order) } });
      }

      assert.strictEqual(core.platform.properties.getProperty('TOP_PARFUM_ORDER_NUMBER'), '10040');
      core.close();
    });
  });

  await check('З4 отказ опенкарта не теряет заявку: номер запасной, телеграм получил', function () {
    withEnv(function () {
      const calls = [];
      const core = loadCore({
        console: quiet,
        overrides: {
          UrlFetchApp: {
            fetch: function (url, options) {
              calls.push({ url: url, payload: JSON.parse(options.payload) });

              if (url.indexOf('api.telegram.org') !== -1) {
                return {
                  getResponseCode: function () { return 200; },
                  getContentText: function () { return '{"ok":true}'; }
                };
              }

              return {
                getResponseCode: function () { return 500; },
                getContentText: function () { return 'сломалось'; }
              };
            }
          }
        }
      });

      const answer = JSON.parse(
        core.call('doPost', { postData: { contents: JSON.stringify(ORDER) } }).getContent()
      );

      assert.strictEqual(answer.ok, true);
      assert.ok(
        String(answer.orderNumber).indexOf('T-') === 0,
        'номер с приставкой T-, получено ' + answer.orderNumber
      );
      assert.ok(
        calls.some(function (c) { return c.url.indexOf('telegram') !== -1; }),
        'телеграм всё равно получил заявку'
      );

      core.close();
    });
  });

  await check('З5 заявка с env:test в боевую группу не уходит', function () {
    withEnv(function () {
      const net = fakeNetwork();
      const core = loadCore({ console: quiet, overrides: { UrlFetchApp: net.UrlFetchApp } });
      const test = Object.assign({}, ORDER, { env: 'test', transaction_id: 'tx-test' });
      const answer = JSON.parse(
        core.call('doPost', { postData: { contents: JSON.stringify(test) } }).getContent()
      );

      assert.strictEqual(answer.ok, false, 'без тестового чата заявка отклоняется');
      assert.ok(
        !net.calls.some(function (c) {
          return c.url.indexOf('telegram') !== -1 && c.payload.chat_id === '-100111';
        }),
        'в боевую группу ничего не ушло'
      );

      core.close();
    });
  });
}

/* ------------------------------------------------------------------ */
/* HTTP                                                                */
/* ------------------------------------------------------------------ */

function request(port, method, urlPath, body, headers) {
  return new Promise(function (resolve, reject) {
    const req = http.request(
      { host: '127.0.0.1', port: port, method: method, path: urlPath, headers: headers || {} },
      function (res) {
        let text = '';
        res.on('data', function (chunk) { text += chunk; });
        res.on('end', function () {
          resolve({ code: res.statusCode, headers: res.headers, body: text });
        });
      }
    );

    req.on('error', reject);

    if (body !== undefined && body !== null) {
      req.write(body);
    }

    req.end();
  });
}

async function httpChecks() {
  const core = loadCore({ console: quiet });
  const { server } = createServer({ core: core, console: quiet });

  await new Promise(function (resolve) { server.listen(0, '127.0.0.1', resolve); });
  const port = server.address().port;

  await check('С1 GET отдаёт версию шлюза', async function () {
    const res = await request(port, 'GET', '/');
    assert.strictEqual(res.code, 200);
    assert.strictEqual(JSON.parse(res.body).version, 53);
  });

  await check('С2 заголовок CORS есть: без него витрина не прочитает ответ', async function () {
    const res = await request(port, 'GET', '/');
    assert.strictEqual(res.headers['access-control-allow-origin'], '*');
  });

  await check('С3 OPTIONS отвечает 204 с теми же заголовками', async function () {
    const res = await request(port, 'OPTIONS', '/');
    assert.strictEqual(res.code, 204);
    assert.strictEqual(res.headers['access-control-allow-origin'], '*');
  });

  await check('С4 крутка отвечает ok и ничего не считает', async function () {
    const res = await request(
      port, 'POST', '/',
      JSON.stringify({ type: 'wheel', project: 'TOP-PARFUM', prize: '5' }),
      { 'Content-Type': 'text/plain;charset=UTF-8' }
    );

    const answer = JSON.parse(res.body);
    assert.strictEqual(res.code, 200);
    assert.strictEqual(answer.ok, true);
    assert.strictEqual(answer.counted, false);
    assert.strictEqual(answer.count, undefined);
  });

  await check('С5 битое тело даёт честный отказ, а не падение', async function () {
    const res = await request(port, 'POST', '/', 'не json', { 'Content-Type': 'text/plain' });
    const answer = JSON.parse(res.body);

    assert.strictEqual(res.code, 200);
    assert.strictEqual(answer.ok, false);
    assert.ok(String(answer.error).indexOf('bad payload') === 0);
  });

  await check('С6 /health отвечает и показывает версию', async function () {
    const res = await request(port, 'GET', '/health');
    const answer = JSON.parse(res.body);

    assert.strictEqual(res.code, 200);
    assert.strictEqual(answer.ok, true);
    assert.strictEqual(answer.version, 53);
    assert.strictEqual(answer.database, true);
  });

  await check('С7 чужой метод получает 405', async function () {
    const res = await request(port, 'DELETE', '/');
    assert.strictEqual(res.code, 405);
  });

  await check('С8 слишком большое тело отсекается', async function () {
    const huge = 'x'.repeat(9 * 1024 * 1024);

    try {
      const res = await request(port, 'POST', '/', huge, { 'Content-Type': 'text/plain' });
      assert.strictEqual(res.code, 413);
    } catch (error) {
      /* Сервер рвёт соединение на пределе - это тоже отказ, а не приём. */
      assert.ok(/ECONNRESET|EPIPE/.test(String(error.code || error.message)), String(error));
    }
  });

  await new Promise(function (resolve) { server.close(resolve); });
  core.close();
}

/* ------------------------------------------------------------------ */

async function run() {
  await propertyChecks();
  await lockAndCacheChecks();
  await dateChecks();
  await orderChecks();
  await httpChecks();

  stopFetchWorker();

  if (failures.length) {
    console.error('\nПРОВАЛЫ (' + failures.length + '):\n');
    failures.forEach(function (failure) {
      console.error('  ' + failure.name);
      console.error('    ' + String(failure.error && failure.error.message || failure.error).split('\n').join('\n    '));
    });
    console.error('\nпройдено ' + passed + ', провалено ' + failures.length);
    process.exit(1);
  }

  console.log('Шлюз на Node: пройдено проверок ' + passed + ', провалов нет');

  /* Без этого проверки проходят, а процесс остаётся висеть, и выкат, который
     ждёт его завершения, стоит вечно. Поймано 20.09 на первом выкате шлюза. */
  process.exit(0);
}

run().catch(function (error) {
  console.error(error);
  process.exit(1);
});
