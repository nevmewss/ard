'use strict';

/**
 * Точка входа службы. Запускается systemd, настройки берёт из окружения.
 *
 *   GATEWAY_PORT  - порт, по умолчанию 8080
 *   GATEWAY_HOST  - адрес, по умолчанию 127.0.0.1 (наружу смотрит Caddy)
 *   GATEWAY_DB    - файл базы, по умолчанию ./data/gateway.db
 *   GATEWAY_CORE  - путь к main.gs, если он лежит не рядом
 *
 * Секреты (TELEGRAM_*, OPENCART_*, PARTNER_*) читаются из того же окружения,
 * файлом `EnvironmentFile` в unit-файле.
 */

const path = require('path');
const fs = require('fs');

const { loadCore } = require('./core');
const { createServer } = require('./server');
const { stop: stopFetchWorker } = require('./sync-fetch');

function main() {
  const port = Number(process.env.GATEWAY_PORT || 8080);
  const host = process.env.GATEWAY_HOST || '127.0.0.1';
  const dbFile = process.env.GATEWAY_DB || path.join(__dirname, '..', 'data', 'gateway.db');

  fs.mkdirSync(path.dirname(dbFile), { recursive: true });

  const core = loadCore({ file: dbFile });
  const { server } = createServer({ core: core });

  server.listen(port, host, function () {
    console.log('Шлюз слушает ' + host + ':' + port);
    console.log('Логика: ' + core.corePath);
    console.log('База: ' + dbFile);
  });

  let closing = false;

  function shutdown(signal) {
    if (closing) {
      return;
    }

    closing = true;
    console.log('Получен ' + signal + ', останавливаемся');

    server.close(function () {
      stopFetchWorker();
      core.close();
      process.exit(0);
    });

    /* Запрос, который уже внутри, может ещё ждать опенкарт. Ждём его, но
       не бесконечно: systemd всё равно прибьёт через свой таймаут. */
    setTimeout(function () {
      process.exit(0);
    }, 20000).unref();
  }

  process.on('SIGTERM', function () { shutdown('SIGTERM'); });
  process.on('SIGINT', function () { shutdown('SIGINT'); });

  process.on('uncaughtException', function (error) {
    console.error('Необработанное исключение: ' + String(error && error.stack || error));
  });

  process.on('unhandledRejection', function (reason) {
    console.error('Необработанный отказ: ' + String(reason));
  });
}

if (require.main === module) {
  main();
}

module.exports = { main };
