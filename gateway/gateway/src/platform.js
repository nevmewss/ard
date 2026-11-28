'use strict';

/**
 * Настоящие реализации сервисов Apps Script, на которые написан `main.gs`.
 *
 * Тестовый стенд `gateway/apps-script/test/message.test.js` подставляет те же
 * имена заглушками. Здесь - то же самое, только за ними SQLite, сеть и системное
 * время. Логика шлюза остаётся ровно той, что крутится на боевой.
 *
 * Что за чем стоит:
 *   PropertiesService - настройки из окружения, счётчики в SQLite;
 *   LockService       - транзакция `BEGIN IMMEDIATE`, а не ожидание чужого замка;
 *   CacheService      - таблица со сроком годности;
 *   UrlFetchApp       - синхронный запрос через рабочий поток (`sync-fetch.js`);
 *   Utilities         - форматирование даты по Киеву и пауза;
 *   ContentService    - объект ответа, который разбирает `server.js`.
 */

const { DatabaseSync } = require('node:sqlite');
const { syncFetch } = require('./sync-fetch');

/**
 * Ключи, которые читаются из окружения. Счётчики заказов и игр под эти
 * приставки не подходят, и это главное: попади счётчик в окружение, он
 * застыл бы навсегда - `setProperty` пишет в базу, а читалось бы окружение.
 */
const ENV_PREFIXES = ['TELEGRAM_', 'OPENCART_', 'PARTNER_'];

function fromEnv(key) {
  for (let i = 0; i < ENV_PREFIXES.length; i++) {
    if (key.indexOf(ENV_PREFIXES[i]) === 0) {
      const value = process.env[key];
      return value === undefined || value === '' ? null : value;
    }
  }

  return null;
}

function openDatabase(file) {
  const db = new DatabaseSync(file);

  db.exec('PRAGMA journal_mode = WAL');
  db.exec('PRAGMA synchronous = FULL');
  db.exec('CREATE TABLE IF NOT EXISTS props (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
  db.exec('CREATE TABLE IF NOT EXISTS cache (key TEXT PRIMARY KEY, value TEXT NOT NULL, expires INTEGER NOT NULL)');

  return db;
}

function createPlatform(options) {
  const opts = options || {};
  const db = opts.db || openDatabase(opts.file || ':memory:');
  const now = opts.now || function () { return Date.now(); };
  const logger = opts.console || console;

  const readProp = db.prepare('SELECT value FROM props WHERE key = ?');
  const writeProp = db.prepare(
    'INSERT INTO props (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  );
  const dropProp = db.prepare('DELETE FROM props WHERE key = ?');

  const readCache = db.prepare('SELECT value, expires FROM cache WHERE key = ?');
  const writeCache = db.prepare(
    'INSERT INTO cache (key, value, expires) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, expires = excluded.expires'
  );
  const dropCache = db.prepare('DELETE FROM cache WHERE key = ?');
  const sweepCache = db.prepare('DELETE FROM cache WHERE expires <= ?');

  const properties = {
    getProperty: function (key) {
      const env = fromEnv(key);

      if (env !== null) {
        return env;
      }

      const row = readProp.get(key);

      /* Именно `null`, а не пустая строка: рубильник опенкарта отличает
         «свойство не задано» от «задано пустым» сравнением с `null`. */
      return row === undefined ? null : row.value;
    },
    setProperty: function (key, value) {
      writeProp.run(key, String(value));
    },
    deleteProperty: function (key) {
      dropProp.run(key);
    }
  };

  const lock = {
    tryLock: function (timeoutMs) {
      db.exec('PRAGMA busy_timeout = ' + Math.max(0, Number(timeoutMs) || 0));
      db.exec('BEGIN IMMEDIATE');

      return true;
    },
    releaseLock: function () {
      db.exec('COMMIT');
    }
  };

  const cache = {
    get: function (key) {
      const row = readCache.get(key);

      if (row === undefined) {
        return null;
      }

      if (row.expires <= now()) {
        dropCache.run(key);
        return null;
      }

      return row.value;
    },
    put: function (key, value, ttlSeconds) {
      sweepCache.run(now());
      writeCache.run(key, String(value), now() + Math.max(1, Number(ttlSeconds) || 1) * 1000);
    },
    remove: function (key) {
      dropCache.run(key);
    }
  };

  const services = {
    PropertiesService: {
      getScriptProperties: function () { return properties; }
    },
    LockService: {
      getScriptLock: function () { return lock; }
    },
    CacheService: {
      getScriptCache: function () { return cache; }
    },
    UrlFetchApp: {
      fetch: function (url, fetchOptions) {
        const result = syncFetch(url, fetchOptions);

        /* `muteHttpExceptions` у нас всегда true, но сетевой сбой это не ответ
           с кодом, а именно исключение - как и в Apps Script. */
        if (result.code === 0) {
          throw new Error(result.error || 'запрос не выполнен');
        }

        return {
          getResponseCode: function () { return result.code; },
          getContentText: function () { return result.body; }
        };
      }
    },
    Utilities: {
      formatDate: formatDate,
      sleep: sleep
    },
    ContentService: {
      MimeType: { JSON: 'application/json', TEXT: 'text/plain' },
      createTextOutput: function (text) {
        const output = {
          isGatewayOutput: true,
          text: String(text),
          mimeType: 'text/plain',
          setMimeType: function (type) {
            output.mimeType = type;
            return output;
          },
          getContent: function () { return output.text; }
        };

        return output;
      }
    },
    console: logger
  };

  /* Подмена нужна проверкам: сквозной заказ прогоняется без выхода в сеть.
     В работе `overrides` никто не передаёт. */
  Object.assign(services, opts.overrides || {});

  return {
    services: services,
    db: db,
    properties: properties,
    close: function () { db.close(); }
  };
}

const FIELD_BY_TOKEN = {
  yyyy: 'year',
  MM: 'month',
  dd: 'day',
  HH: 'hour',
  mm: 'minute',
  ss: 'second'
};

/**
 * `Utilities.formatDate(date, 'Europe/Kyiv', 'dd.MM.yyyy HH:mm')`.
 * Поддерживаются только те шаблоны, которые шлюз действительно просит.
 */
function formatDate(date, timeZone, pattern) {
  const stamp = new Date(typeof date === 'number' ? date : date.getTime());

  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: timeZone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  }).formatToParts(stamp);

  const values = {};

  for (let i = 0; i < parts.length; i++) {
    values[parts[i].type] = parts[i].value;
  }

  /* Полночь Intl отдаёт как `24`, а шлюзу нужен ключ дня вида `2026-09-20`. */
  if (values.hour === '24') {
    values.hour = '00';
  }

  return pattern.replace(/yyyy|MM|dd|HH|mm|ss/g, function (token) {
    return values[FIELD_BY_TOKEN[token]];
  });
}

function sleep(ms) {
  const waiting = Math.max(0, Number(ms) || 0);

  if (waiting === 0) {
    return;
  }

  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, waiting);
}

module.exports = { createPlatform, openDatabase, formatDate, sleep };
