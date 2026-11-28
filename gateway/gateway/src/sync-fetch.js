'use strict';

/**
 * Синхронный HTTP-запрос для кода шлюза.
 *
 * Логика шлюза (`main.gs`) написана под `UrlFetchApp.fetch`, который в Apps
 * Script синхронный: `var response = fetch(...)` и сразу `response.getResponseCode()`.
 * В Node такого нет. Переписывать 2400 строк на async значит трогать каждую
 * функцию по цепочке от `doPost` до отправки - то есть менять код, который
 * сейчас работает на боевой и покрыт 135 проверками.
 *
 * Поэтому запрос уезжает в рабочий поток, а основной ждёт его `Atomics.wait`.
 * Основной поток на это время стоит. Это допустимо здесь и только здесь:
 * HTTP у шлюза бывает на заказах и заявках - десятки в сутки, - а сыгранные
 * игры, которых десятки в час, до сети не доходят вовсе, им хватает счётчика.
 */

const path = require('path');
const { Worker, MessageChannel, receiveMessageOnPort } = require('worker_threads');

const WORKER = path.join(__dirname, 'fetch-worker.js');
const DEFAULT_TIMEOUT_MS = 20000;
const WAIT_MARGIN_MS = 5000;

let worker = null;
let port = null;
let signal = null;

function start() {
  signal = new Int32Array(new SharedArrayBuffer(4));

  const channel = new MessageChannel();

  worker = new Worker(WORKER, {
    workerData: { signal: signal, port: channel.port2 },
    transferList: [channel.port2]
  });
  worker.unref();

  port = channel.port1;
  /* `unref` и отсутствие слушателя `message` намеренны: порт читается только
     `receiveMessageOnPort`, а подписка перевела бы его в событийный режим. */
  port.unref();
}

function stop() {
  if (worker) {
    worker.terminate();
    worker = null;
  }
  if (port) {
    port.close();
    port = null;
  }
  signal = null;
}

/**
 * @param {string} url
 * @param {Object} options - method, contentType, headers, payload, timeoutMs
 * @returns {{code: number, body: string, error: string}}
 */
function syncFetch(url, options) {
  if (!worker) {
    start();
  }

  const opts = options || {};

  Atomics.store(signal, 0, 0);
  port.postMessage({ url: url, options: opts });

  /* Ждём дольше, чем сам запрос: таймаут держит рабочий поток, и если ждать
     ровно столько же, гонка отдаёт «нет ответа» на пришедший ответ. */
  const budget = (opts.timeoutMs || DEFAULT_TIMEOUT_MS) + WAIT_MARGIN_MS;

  if (Atomics.wait(signal, 0, 0, budget) === 'timed-out') {
    /* Поток остался с незакрытым запросом. Следующий вызов получил бы чужой
       ответ, поэтому поток выбрасываем целиком. */
    stop();
    return { code: 0, body: '', error: 'ожидание ответа превысило ' + budget + ' мс' };
  }

  const received = receiveMessageOnPort(port);

  if (!received) {
    stop();
    return { code: 0, body: '', error: 'рабочий поток не вернул ответ' };
  }

  return received.message;
}

module.exports = { syncFetch, stop, DEFAULT_TIMEOUT_MS };
