#!/usr/bin/env bash
# Выкат шлюза на VPS одной командой.
#
#     gateway/gateway/deploy.sh "что изменилось"
#     gateway/gateway/deploy.sh --проверить
#
# Порядок тот же, что у витрин: залить непроверенное нельзя. Тесты -> копия
# по ssh в новую папку -> переключение ссылки -> перезапуск -> ПРОВЕРКА
# С ЖИВОГО АДРЕСА -> журнал. Не сошлось - откат на предыдущую папку.
#
# ⚠️ Проверка с живого адреса - не формальность. Служба, которая "перезапустилась",
# но отдаёт старый код или не отвечает вовсе, выглядит точно так же, как удачный выкат.
#
# Имена переменных латиницей: bash кириллицу в именах не принимает.
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
NOTE="${1:-}"

SSH_KEY="$HOME/.ssh/sixnine_vps"
SSH_HOST="root@173.242.48.189"
REMOTE="/opt/sixnine/gateway"
PUBLIC="https://api.storeforge.link/gateway"
LOGFILE="$HERE/выкаты.log"

ssh_do() { ssh -o BatchMode=yes -i "$SSH_KEY" "$SSH_HOST" "$@"; }

состояние() {
  echo "== что сейчас на сервере"
  ssh_do "systemctl is-active gateway 2>/dev/null; readlink -f $REMOTE/current 2>/dev/null"
  echo "== что отдаёт живой адрес"
  curl -s --max-time 10 "$PUBLIC/health" || echo "   не ответил"
  echo
  if [ -f "$LOGFILE" ]; then
    echo "== последняя строка журнала"
    tail -1 "$LOGFILE" | sed 's/^/   /'
  fi
}

if [ "$NOTE" = "--проверить" ]; then
  состояние
  exit 0
fi

if [ -z "$NOTE" ]; then
  echo "первым доводом нужна строка о том, что изменилось - она уйдёт в журнал"
  exit 1
fi

cd "$ROOT" || exit 1

echo "== дерево git"
DIRTY="$(git status --porcelain -- gateway/gateway gateway/apps-script/src gateway/apps-script/test)"
if [ -n "$DIRTY" ]; then
  echo "   ПРОВАЛ: есть незакоммиченные правки в том, что выкатывается"
  echo "$DIRTY" | head -5 | sed 's/^/   /'
  exit 1
fi
COMMIT="$(git rev-parse --short HEAD)"
echo "   чисто, коммит $COMMIT"

echo "== тесты логики шлюза (те же, что до переезда)"
if ! node gateway/apps-script/test/message.test.js > /tmp/выкат-шлюз-логика.txt 2>&1; then
  tail -20 /tmp/выкат-шлюз-логика.txt | sed 's/^/   /'
  echo "   ПРОВАЛ, выкат остановлен"
  exit 1
fi
tail -1 /tmp/выкат-шлюз-логика.txt | sed 's/^/   /'

echo "== тесты слоя Node"
if ! node gateway/gateway/test/gateway.test.js > /tmp/выкат-шлюз-слой.txt 2>&1; then
  tail -20 /tmp/выкат-шлюз-слой.txt | sed 's/^/   /'
  echo "   ПРОВАЛ, выкат остановлен"
  exit 1
fi
tail -1 /tmp/выкат-шлюз-слой.txt | sed 's/^/   /'

RELEASE="$(date +%Y%m%d-%H%M%S)-$COMMIT"
echo "== копия в $REMOTE/releases/$RELEASE"
ssh_do "mkdir -p $REMOTE/releases/$RELEASE/src $REMOTE/data" || exit 1
scp -q -o BatchMode=yes -i "$SSH_KEY" \
  "$HERE"/src/*.js "$SSH_HOST:$REMOTE/releases/$RELEASE/src/" || exit 1
# Логика едет тем же файлом, что исполняется на Apps Script: одна копия на всё.
scp -q -o BatchMode=yes -i "$SSH_KEY" \
  "$ROOT/gateway/apps-script/src/main.gs" "$SSH_HOST:$REMOTE/releases/$RELEASE/src/main.gs" || exit 1
ssh_do "chown -R gateway:gateway $REMOTE/releases/$RELEASE" || exit 1
echo "   залито"

PREVIOUS="$(ssh_do "readlink -f $REMOTE/current 2>/dev/null" | tr -d '\r')"
echo "   прежняя версия: ${PREVIOUS:-нет}"

echo "== переключение и перезапуск"
ssh_do "ln -sfn $REMOTE/releases/$RELEASE $REMOTE/current && systemctl restart gateway" || exit 1

echo "== проверка с живого адреса"
OK=""
for i in $(seq 1 20); do
  sleep 2
  ANSWER="$(curl -s --max-time 8 "$PUBLIC/health")"
  if echo "$ANSWER" | grep -q '"ok":true'; then
    OK="$ANSWER"
    break
  fi
done

if [ -z "$OK" ]; then
  echo "   ПРОВАЛ: живой адрес не подтвердил живость"
  echo "   последний ответ: ${ANSWER:-пусто}"
  if [ -n "$PREVIOUS" ]; then
    echo "   откат на $PREVIOUS"
    ssh_do "ln -sfn $PREVIOUS $REMOTE/current && systemctl restart gateway"
    sleep 4
    curl -s --max-time 8 "$PUBLIC/health" | sed 's/^/   /'
    echo
  fi
  ssh_do "journalctl -u gateway -n 25 --no-pager" | sed 's/^/   /'
  exit 1
fi

echo "   $OK"

echo "== версия логики совпала?"
VERSION_LIVE="$(echo "$OK" | grep -o '"version":[0-9]*' | cut -d: -f2)"
VERSION_LOCAL="$(grep -o 'version: [0-9]*' "$ROOT/gateway/apps-script/src/main.gs" | head -1 | grep -o '[0-9]*')"
if [ "$VERSION_LIVE" != "$VERSION_LOCAL" ]; then
  echo "   ПРОВАЛ: на сервере версия $VERSION_LIVE, в репозитории $VERSION_LOCAL"
  exit 1
fi
echo "   версия $VERSION_LIVE"

echo "== старые версии, оставляем пять"
ssh_do "ls -1dt $REMOTE/releases/*/ | tail -n +6 | xargs -r rm -rf"

echo "== журнал"
LINE="$(date '+%Y-%m-%d %H:%M:%S')	$COMMIT	$RELEASE	version=$VERSION_LIVE	$NOTE"
echo "$LINE" >> "$LOGFILE"
echo "   $LINE" | sed 's/^/   /'

cd "$ROOT" || exit 1
git add "$LOGFILE" >/dev/null 2>&1
git commit -q -m "Выкат шлюза: $NOTE" >/dev/null 2>&1 && echo "== журнал в коммит
   закоммичено"

echo
echo "выкат: ГОТОВО"
