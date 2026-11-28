'use strict';

/**
 * Загрузка логики шлюза.
 *
 * ⛔ Отдельной копии логики тут НЕТ, и это сознательно. Пока шлюз живёт
 * в двух местах - на Apps Script и на нашем сервере, - две копии разошлись бы
 * на первой же правке, и разошлись бы молча. Поэтому исполняется один и тот же
 * файл `gateway/apps-script/src/main.gs`, тот самый, который проверяют
 * 135 проверок `gateway/apps-script/test/message.test.js`.
 *
 * Найти его можно тремя способами, по порядку: переменная `GATEWAY_CORE`,
 * репозиторий, папка рядом (туда его кладёт выкат).
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const { createPlatform } = require('./platform');

function resolveCorePath() {
  const candidates = [
    process.env.GATEWAY_CORE,
    path.join(__dirname, '..', '..', 'apps-script', 'src', 'main.gs'),
    path.join(__dirname, 'main.gs')
  ];

  for (let i = 0; i < candidates.length; i++) {
    if (candidates[i] && fs.existsSync(candidates[i])) {
      return candidates[i];
    }
  }

  throw new Error(
    'не найден main.gs: задайте GATEWAY_CORE или положите файл рядом с src/core.js'
  );
}

/**
 * @param {Object} options - file (путь к базе), console, now, corePath
 * @returns {{call: Function, has: Function, platform: Object, corePath: string, close: Function}}
 */
function loadCore(options) {
  const opts = options || {};
  const corePath = opts.corePath || resolveCorePath();
  const platform = createPlatform(opts);

  const sandbox = Object.assign({}, platform.services);
  const context = vm.createContext(sandbox);

  vm.runInContext(fs.readFileSync(corePath, 'utf8'), context, {
    filename: corePath,
    displayErrors: true
  });

  return {
    corePath: corePath,
    platform: platform,
    has: function (name) {
      return typeof sandbox[name] === 'function';
    },
    call: function (name) {
      if (typeof sandbox[name] !== 'function') {
        throw new Error('в main.gs нет функции ' + name);
      }

      return sandbox[name].apply(null, Array.prototype.slice.call(arguments, 1));
    },
    value: function (name) {
      return sandbox[name];
    },
    close: function () {
      platform.close();
    }
  };
}

module.exports = { loadCore, resolveCorePath };
