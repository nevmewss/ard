'use strict';

/**
 * HTTP-обёртка шлюза. Витрина знает один адрес и шлёт на него POST с JSON
 * в теле и `Content-Type: text/plain`, как это было у Apps Script.
 *
 * Внутри вызывается `doPost` из `main.gs` - тот же код, что на боевой.
 * Сервер добавляет к нему только то, чего у Apps Script не было своего:
 * маршруты, заголовки CORS, предел размера тела и проверку живости.
 */

const http = require('http');

const { loadCore } = require('./core');
const { formatDate } = require('./platform');

/* Скриншот оплаты на ФОП приходит картинкой в base64 прямо в теле заявки
   (`скрипт-7.js`, `canvas.toDataURL`). Обычное тело - единицы килобайт. */
const MAX_BODY_BYTES = 8 * 1024 * 1024;

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'POST, GET, OPTIONS',
  'access-control-allow-headers': 'Content-Type',
  'access-control-max-age': '86400'
};

function createServer(options) {
  const opts = options || {};
  const log = opts.console || console;
  const core = opts.core || loadCore({ file: opts.file, console: log });
  const started = Date.now();

  const server = http.createServer(function (req, res) {
    const url = (req.url || '/').split('?')[0];

    if (req.method === 'OPTIONS') {
      res.writeHead(204, CORS);
      res.end();
      return;
    }

    if (url === '/health') {
      return health(res, core, started, log);
    }

    /* Шлюз слушает порт 8080 на адресе из GATEWAY_HOST, снаружи порт закрыт ufw,
       публичный адрес только через Caddy на хосте. Бэкенд ходит к нему через
       host.docker.internal и заголовок x-gateway-secret не шлёт, поэтому
       GATEWAY_SHARED_SECRET в gateway.env задавать нельзя, иначе все запросы получат 403. */
    const secret = process.env.GATEWAY_SHARED_SECRET;

    if (secret && req.headers['x-gateway-secret'] !== secret) {
      log.warn('Запрос без секрета с ' + (req.socket.remoteAddress || 'неизвестно'));
      send(res, 403, JSON.stringify({ ok: false, error: 'forbidden' }));
      return;
    }

    if (req.method === 'GET') {
      return runAndSend(res, log, function () { return core.call('doGet'); });
    }

    if (req.method !== 'POST') {
      send(res, 405, JSON.stringify({ ok: false, error: 'method not allowed' }));
      return;
    }

    readBody(req, function (error, body) {
      if (error) {
        log.warn('Тело запроса не прочитано: ' + error.message);
        send(res, error.tooLarge ? 413 : 400, JSON.stringify({ ok: false, error: error.message }));
        return;
      }

      runAndSend(res, log, function () {
        return core.call('doPost', { postData: { contents: body } });
      });
    });
  });

  server.keepAliveTimeout = 65000;
  server.headersTimeout = 70000;

  return { server: server, core: core };
}

function readBody(req, done) {
  const chunks = [];
  let size = 0;
  let finished = false;

  function fail(message, tooLarge) {
    if (finished) return;
    finished = true;
    const error = new Error(message);
    error.tooLarge = Boolean(tooLarge);
    done(error);
  }

  req.on('data', function (chunk) {
    if (finished) return;

    size += chunk.length;

    if (size > MAX_BODY_BYTES) {
      fail('тело запроса больше ' + MAX_BODY_BYTES + ' байт', true);
      req.destroy();
      return;
    }

    chunks.push(chunk);
  });

  req.on('end', function () {
    if (finished) return;
    finished = true;
    done(null, Buffer.concat(chunks).toString('utf8'));
  });

  req.on('error', function (error) {
    fail(String(error && error.message || error));
  });
}

function runAndSend(res, log, run) {
  let output;

  try {
    output = run();
  } catch (error) {
    /* Наружу только факт отказа: адрес шлюза публичный, он лежит в коде
       витрины, и всё, что попадёт в ответ, увидит любой, кто туда постучится. */
    log.error('Шлюз не обработал запрос: ' + String(error && error.stack || error));
    send(res, 500, JSON.stringify({ ok: false, error: 'internal error' }));
    return;
  }

  send(res, 200, output && output.getContent ? output.getContent() : String(output));
}

function health(res, core, started, log) {
  let version = null;
  let database = false;

  try {
    version = JSON.parse(core.call('doGet').getContent()).version;
    core.platform.db.prepare('SELECT 1 AS ok').get();
    database = true;
  } catch (error) {
    log.error('Проверка живости не прошла: ' + String(error && error.message || error));
  }

  const ok = database && version !== null;

  send(res, ok ? 200 : 503, JSON.stringify({
    ok: ok,
    version: version,
    database: database,
    uptimeSeconds: Math.round((Date.now() - started) / 1000),
    kyivTime: formatDate(new Date(), 'Europe/Kyiv', 'dd.MM.yyyy HH:mm')
  }));
}

function send(res, code, body) {
  res.writeHead(code, Object.assign({
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store'
  }, CORS));
  res.end(body);
}

module.exports = { createServer, MAX_BODY_BYTES };
