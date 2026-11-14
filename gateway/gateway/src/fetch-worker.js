'use strict';

/**
 * Рабочий поток для `sync-fetch.js`. Делает один запрос за раз и будит
 * основной поток через `Atomics.notify`.
 */

const { workerData } = require('worker_threads');

const signal = workerData.signal;
const port = workerData.port;

port.on('message', function (task) {
  run(task).then(function (result) {
    port.postMessage(result);
    Atomics.store(signal, 0, 1);
    Atomics.notify(signal, 0);
  });
});

async function run(task) {
  const options = task.options || {};
  const headers = Object.assign({}, options.headers || {});

  if (options.contentType) {
    headers['Content-Type'] = options.contentType;
  }

  const controller = new AbortController();
  const timer = setTimeout(function () {
    controller.abort();
  }, options.timeoutMs || 20000);

  try {
    const response = await fetch(task.url, {
      method: (options.method || 'get').toUpperCase(),
      headers: headers,
      body: options.payload === undefined ? undefined : options.payload,
      redirect: 'follow',
      signal: controller.signal
    });

    const body = await response.text();

    return { code: response.status, body: body, error: '' };
  } catch (error) {
    const reason = error && error.name === 'AbortError'
      ? 'таймаут запроса'
      : String(error && error.message || error);

    return { code: 0, body: '', error: reason };
  } finally {
    clearTimeout(timer);
  }
}
