function doGet() {
  return json_({
    ok: true,
    service: 'LIMANS PARFUM Telegram gateway'
  });
}

function doPost(e) {
  try {
    var props = PropertiesService.getScriptProperties();
    var token = props.getProperty('TELEGRAM_BOT_TOKEN');
    var chatId = props.getProperty('TELEGRAM_CHAT_ID');

    if (!token || !chatId) {
      throw new Error('Telegram settings are missing');
    }

    var data = parsePayload_(e);

    // Антиспам-поля. Якщо бот заповнив приховане поле,
    // заявка ігнорується.
    if (data.website || data.email) {
      return json_({
        ok: true,
        ignored: true
      });
    }

    var type = text_(data.type).toLowerCase();
    var lines = [];

    if (type === 'order') {
      var itemCodes = extractItemCodes_(data.items);
      var isFop = isFopChecked_(data);

      lines.push('🛒 <b>НОВЕ ЗАМОВЛЕННЯ</b>');
      lines.push('');
      lines.push('👤 <b>Ім’я:</b> ' + esc_(data.name));
      lines.push('📞 <b>Телефон:</b> ' + esc_(data.phone));
      lines.push('🧴 <b>Що замовив:</b> ' + esc_(itemCodes));

      // Рядок виводиться лише тоді,
      // коли встановлена галочка оплати на ФОП.
      if (isFop) {
        lines.push('💰 <b>Оплата на ФОП:</b> Так');
      }

      lines.push('💰 <b>Сума:</b> ' + esc_(data.total));

    } else if (type === 'callback') {
      lines.push('📞 <b>ЗВОРОТНИЙ ЗВ’ЯЗОК</b>');
      lines.push('');
      lines.push('👤 <b>Ім’я:</b> ' + esc_(data.name));
      lines.push('📞 <b>Телефон:</b> ' + esc_(data.phone));

    } else if (type === 'message') {
      lines.push('💬 <b>ПОВІДОМЛЕННЯ ІЗ САЙТУ</b>');
      lines.push('');
      lines.push('📞 <b>Телефон:</b> ' + esc_(data.phone));
      lines.push('📝 <b>Повідомлення:</b>');
      lines.push(esc_(data.message));

    } else if (type === 'test') {
      lines.push('✅ <b>Telegram підключено</b>');
      lines.push(
        'LIMANS PARFUM готовий приймати заявки із сайту.'
      );

    } else {
      lines.push('🔔 <b>НОВА ЗАЯВКА ІЗ САЙТУ</b>');

      Object.keys(data).forEach(function (key) {
        if (
          key !== 'website' &&
          key !== 'email'
        ) {
          lines.push(
            '<b>' +
            esc_(key) +
            ':</b> ' +
            esc_(data[key])
          );
        }
      });
    }

    if (
      data.subject &&
      type !== 'order' &&
      type !== 'test'
    ) {
      lines.push('');
      lines.push(
        '📌 <b>Тема:</b> ' +
        esc_(data.subject)
      );
    }

    if (data.context) {
      lines.push(
        'ℹ️ ' +
        esc_(data.context)
      );
    }

    // Додаємо UTM-мітки до повідомлення Telegram.
    // Вони беруться з адреси сторінки data.source.
    if (type !== 'test') {
      addUtmLines_(lines, data);
    }

    if (
      data.source &&
      type !== 'order'
    ) {
      lines.push('');
      lines.push(
        '🌐 ' +
        esc_(data.source)
      );
    }

    if (type !== 'order') {
      lines.push(
        '🕒 ' +
        Utilities.formatDate(
          new Date(),
          'Europe/Kyiv',
          'dd.MM.yyyy HH:mm'
        )
      );
    }

    var response = UrlFetchApp.fetch(
      'https://api.telegram.org/bot' +
      token +
      '/sendMessage',
      {
        method: 'post',
        contentType: 'application/json',
        payload: JSON.stringify({
          chat_id: chatId,
          text: lines.join('\n').slice(0, 4096),
          parse_mode: 'HTML',
          disable_web_page_preview: true
        }),
        muteHttpExceptions: true
      }
    );

    var responseText =
      response.getContentText() || '{}';

    var result = JSON.parse(responseText);

    if (!result.ok) {
      throw new Error(
        'Telegram error: ' +
        responseText
      );
    }

    return json_({
      ok: true
    });

  } catch (error) {
    console.error(error);

    return json_({
      ok: false,
      error: String(error)
    });
  }
}

/**
 * Додає UTM-мітки в повідомлення Telegram.
 *
 * Спочатку перевіряє окремі поля payload.
 * Якщо їх немає — витягує мітки з data.source.
 */
function addUtmLines_(lines, data) {
  var utm = getUtmData_(data);

  var fields = [
    {
      key: 'utm_source',
      label: 'UTM Source'
    },
    {
      key: 'utm_medium',
      label: 'UTM Medium'
    },
    {
      key: 'utm_campaign',
      label: 'UTM Campaign'
    },
    {
      key: 'utm_content',
      label: 'UTM Content'
    },
    {
      key: 'utm_term',
      label: 'UTM Term'
    }
  ];

  var availableFields = fields.filter(function (field) {
    return text_(utm[field.key]);
  });

  if (!availableFields.length) {
    return;
  }

  lines.push('');
  lines.push('📊 <b>UTM-МІТКИ</b>');

  availableFields.forEach(function (field) {
    lines.push(
      '• <b>' +
      esc_(field.label) +
      ':</b> ' +
      esc_(utm[field.key])
    );
  });
}

/**
 * Отримує UTM-мітки.
 *
 * Підтримує два варіанти:
 * 1. UTM передані окремими полями.
 * 2. UTM містяться в data.source.
 */
function getUtmData_(data) {
  var keys = [
    'utm_source',
    'utm_medium',
    'utm_campaign',
    'utm_content',
    'utm_term'
  ];

  var result = {};

  keys.forEach(function (key) {
    var directValue = text_(data[key]);

    if (directValue) {
      result[key] = directValue;
    }
  });

  var sourceUtm = getUtmFromUrl_(data.source);

  keys.forEach(function (key) {
    if (
      !result[key] &&
      sourceUtm[key]
    ) {
      result[key] = sourceUtm[key];
    }
  });

  return result;
}

/**
 * Витягує UTM-мітки з URL.
 *
 * Приклад:
 * https://site.com/?utm_source=facebook&utm_campaign=sale
 */
function getUtmFromUrl_(url) {
  var result = {};
  var value = text_(url);

  if (!value) {
    return result;
  }

  var questionMarkPosition =
    value.indexOf('?');

  if (questionMarkPosition === -1) {
    return result;
  }

  var query = value.substring(
    questionMarkPosition + 1
  );

  // Прибираємо частину URL після символу #.
  var hashPosition = query.indexOf('#');

  if (hashPosition !== -1) {
    query = query.substring(
      0,
      hashPosition
    );
  }

  if (!query) {
    return result;
  }

  var allowedKeys = [
    'utm_source',
    'utm_medium',
    'utm_campaign',
    'utm_content',
    'utm_term'
  ];

  query.split('&').forEach(function (part) {
    if (!part) {
      return;
    }

    var separatorPosition =
      part.indexOf('=');

    var rawKey =
      separatorPosition === -1
        ? part
        : part.substring(
            0,
            separatorPosition
          );

    var rawValue =
      separatorPosition === -1
        ? ''
        : part.substring(
            separatorPosition + 1
          );

    var key = safeDecode_(
      rawKey.replace(/\+/g, ' ')
    ).toLowerCase();

    var decodedValue = safeDecode_(
      rawValue.replace(/\+/g, ' ')
    );

    if (
      allowedKeys.indexOf(key) !== -1 &&
      decodedValue
    ) {
      result[key] = decodedValue;
    }
  });

  return result;
}

/**
 * Безпечно декодує частину URL.
 */
function safeDecode_(value) {
  try {
    return decodeURIComponent(value);
  } catch (error) {
    return String(value || '');
  }
}

/**
 * Отримує тільки коди товарів із довгого рядка.
 *
 * Приклад:
 * 05 — Пробник №05 ...;
 * 025 — Пробник №025 ...;
 * 0110 — Пробник №0110 ...
 *
 * Результат:
 * 05, 025, 0110
 */
function extractItemCodes_(items) {
  var value = text_(items);

  if (!value) {
    return '';
  }

  var codes = [];
  var parts = value.split(';');

  parts.forEach(function (item) {
    item = text_(item);

    if (!item) {
      return;
    }

    // Шукаємо цифровий код на початку товару.
    var match = item.match(/^(\d+)/);

    if (match && match[1]) {
      codes.push(match[1]);
    }
  });

  // Прибираємо повтори.
  codes = codes.filter(
    function (code, index, array) {
      return array.indexOf(code) === index;
    }
  );

  // Якщо коди визначити не вдалося,
  // повертаємо початковий рядок.
  if (!codes.length) {
    return value;
  }

  return codes.join(', ');
}

/**
 * Перевіряє, чи встановлена галочка оплати на ФОП.
 *
 * Підтримує різні можливі назви поля.
 */
function isFopChecked_(data) {
  var possibleKeys = [
    'fop',
    'isFop',
    'is_fop',
    'paymentFop',
    'payment_fop',
    'fopPayment',
    'fop_payment',
    'paymentTypeFop',
    'payment_type_fop',
    'Оплата на ФОП',
    'Оплата ФОП',
    'оплата на фоп',
    'оплата фоп'
  ];

  for (
    var i = 0;
    i < possibleKeys.length;
    i++
  ) {
    var key = possibleKeys[i];

    if (
      Object.prototype.hasOwnProperty.call(
        data,
        key
      ) &&
      isTruthyCheckboxValue_(data[key])
    ) {
      return true;
    }
  }

  // Додаткова перевірка:
  // шукаємо будь-яке поле, у назві якого є fop або фоп.
  var keys = Object.keys(data);

  for (
    var j = 0;
    j < keys.length;
    j++
  ) {
    var dataKey = keys[j];

    var normalizedKey =
      text_(dataKey).toLowerCase();

    if (
      normalizedKey.indexOf('fop') !== -1 ||
      normalizedKey.indexOf('фоп') !== -1
    ) {
      if (
        isTruthyCheckboxValue_(
          data[dataKey]
        )
      ) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Перевіряє значення чекбокса.
 */
function isTruthyCheckboxValue_(value) {
  if (
    value === true ||
    value === 1
  ) {
    return true;
  }

  var normalized =
    text_(value).toLowerCase();

  var truthyValues = [
    'true',
    '1',
    'yes',
    'on',
    'checked',
    'так',
    'да',
    'фоп',
    'оплата на фоп'
  ];

  return (
    truthyValues.indexOf(normalized) !== -1
  );
}

/**
 * Отримує дані з JSON або звичайної HTML-форми.
 */
function parsePayload_(e) {
  var raw =
    e &&
    e.postData &&
    e.postData.contents;

  if (raw) {
    try {
      return JSON.parse(raw);
    } catch (ignore) {
      // Якщо прийшов не JSON,
      // використовуємо e.parameter.
    }
  }

  return (e && e.parameter) || {};
}

/**
 * Перетворює значення на рядок.
 */
function text_(value) {
  return value == null
    ? ''
    : String(value).trim();
}

/**
 * Екранує HTML для Telegram parse_mode: HTML.
 */
function esc_(value) {
  return text_(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Повертає JSON-відповідь.
 */
function json_(value) {
  return ContentService
    .createTextOutput(
      JSON.stringify(value)
    )
    .setMimeType(
      ContentService.MimeType.JSON
    );
}