#!/usr/bin/env bash
# Выкат шлюза заявок одной командой.
#
#     ./выкат.sh "что изменилось"
#     ./выкат.sh --проверить        только посмотреть, что сейчас развёрнуто
#
# Порядок: проверки -> заливка кода -> новая версия в ТО ЖЕ развёртывание ->
# проверка, что развернулось.
#
# ⛔ Разворачиваем ВСЕГДА в существующее развёртывание, по его id. `clasp`
# без id заводит новое, и у него будет ДРУГОЙ адрес. Адрес зашит в код обоих
# сайтов, менять его значит перевыкатывать обе витрины.
#
# ⚠️ Последний шаг - настоящая проверка, а не вера. Шлюз отдаёт номер версии
# на GET, и мы сверяем его с числом в исходнике. До появления этого скрипта
# узнать, развернулся ли код, было нечем: редактор Tilda и Apps Script одинаково
# молчаливы, и 10.09 мы уже не могли ответить на вопрос "а фамилия там есть".
#
# Имена переменных латиницей вынужденно: bash допускает в них только латинские
# буквы, цифры и подчёркивание.
set -uo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CLASP="$HERE/node_modules/.bin/clasp"

# Боевое развёртывание. Его адрес зашит в витрины обоих сайтов.
DEPLOYMENT="AKfycbzRunz70-XcSxfWuhvf0dEoN2hDFGkuqomHj5ziL5z7wHtIojDEinQClf1j1uAiTlDd"
EXEC_URL="https://script.google.com/macros/s/$DEPLOYMENT/exec"

cd "$HERE" || exit 1

want_version() {
    grep -oP '^\s*version:\s*\K\d+' src/main.gs | head -1
}

live_version() {
    curl -sL --max-time 25 "$EXEC_URL" 2>/dev/null \
      | grep -oP '"version"\s*:\s*\K\d+' | head -1
}

if [ "${1:-}" = "--проверить" ]; then
    echo "развёрнуто сейчас: версия $(live_version), в исходнике: $(want_version)"
    "$CLASP" list-deployments
    exit 0
fi

WANT="$(want_version)"
[ -n "$WANT" ] || { echo "в src/main.gs не нашёлся номер версии в doGet"; exit 1; }
WAS="$(live_version)"
DESC="${1:-выкат из терминала}"

echo "== было развёрнуто: версия ${WAS:-неизвестно}, зальём: версия $WANT"

echo "== проверки"
node test/message.test.js || { echo "ПРОВАЛ: тесты красные, выката не будет"; exit 1; }

echo "== заливка кода"
"$CLASP" push --force || { echo "ПРОВАЛ: clasp push"; exit 1; }

echo "== новая версия в то же развёртывание"
"$CLASP" create-deployment --deploymentId "$DEPLOYMENT" --description "$DESC" \
  || { echo "ПРОВАЛ: clasp create-deployment"; exit 1; }

echo "== проверка, что развернулось"
for i in 1 2 3 4 5; do
    sleep 3
    NOW="$(live_version)"
    if [ "$NOW" = "$WANT" ]; then
        echo "ок: шлюз отдаёт версию $NOW"
        exit 0
    fi
done

echo "ПРОВАЛ: шлюз отдаёт версию ${NOW:-пусто}, а ждали $WANT"
echo "  код залит, но развёртывание могло не обновиться - проверить руками"
exit 1
