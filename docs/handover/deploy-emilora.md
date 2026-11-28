# Выкат EMILORA (emilora.shop) с компьютера

Инструкция для человека и для Claude Code, который запускается в корне этого репозитория на компьютере с SSH-ключом к серверу. Что сделано и почему - `docs/specs/parfumer-gel.md`. Общие правила выката - `README.md` (абзац о выкате) и `docs/handover/guide-full.pdf`, раздел 14; если что-то здесь им противоречит, верны они.

Что едет этим выкатом: новый сайт `sites/parfumer-gel` (домен `emilora.shop`, порт `127.0.0.1:3116`), страница "Разделы" в админке, гели для душа `G<номер>`/`G0<номер>`, две миграции (`0072_site_sections.sql`, `0073_parfumer_gel_site.sql`), шлюз версии 52 с проектом `PARFUMER-GEL`. Выкат платформы обновляет все 12 сайтов разом (правило 10).

## 0. Что нужно на компьютере

- bash, ssh, git, curl, tar. На Windows - WSL (Ubuntu); Git Bash не проверялся.
- Node 24.21.0 (`.node-version`) и pnpm 12.5.1 (`corepack enable && corepack prepare pnpm@12.5.1 --activate` или `npm i -g pnpm@12.5.1`).
- Docker на компьютере не нужен: сайты собираются здесь `pnpm build`, образы - на сервере.
- Ключ `~/.ssh/sixnine_vps`, права 600. Проверка, ничего не меняет:

```
ssh -o BatchMode=yes -i ~/.ssh/sixnine_vps root@173.242.48.189 "echo ok"
```

Должно ответить `ok`. Иначе дальше не идти.

## 1. Зависимости

```
pnpm install
```

Если `pnpm install` падает на `cdn.sheetjs.com` (пакет `xlsx` в `apps/api/package.json` берётся оттуда), это сеть компьютера, а не проект: нужен доступ к этому адресу. Подменять версию `xlsx` в коммите нельзя, она едет в образ бэкенда.

## 2. Проверить, что на сервере то, что ожидается (только чтение)

```
pnpm release --status
ssh -i ~/.ssh/sixnine_vps root@173.242.48.189 "ls /opt/sixnine/caddy/; cat /opt/sixnine/limans/compose.prod.yml | grep -n '127.0.0.1:31'"
curl -s https://api.limans.shop/gateway/health
```

Сверить:

- в `/opt/sixnine/limans/compose.prod.yml` на сервере нет сервисов, которых нет в `compose.prod.yml` этого репозитория (выкат идёт с `--remove-orphans` и снимет их);
- порт 3116 на сервере свободен (`ssh ... "ss -ltn | grep 3116"` ничего не выводит);
- в `/opt/sixnine/caddy/` нет другого файла с `emilora.shop`;
- шлюз отвечает, версия 51 или 52.

Что-то не сходится - остановиться и показать человеку.

## 3. DNS

У `emilora.shop` и `www.emilora.shop` A-записи на `173.242.48.189` (аккаунт клиента на ukraine.com.ua, делает человек). Проверка: `dig +short emilora.shop` и `dig +short www.emilora.shop` отвечают `173.242.48.189`. Без этого сайт поднимется, но Caddy не выпустит сертификат, пока DNS не переключится; выкат это не роняет.

## 4. Шлюз (раньше платформы)

```
bash gateway/gateway/deploy.sh "PARFUMER-GEL: копия parfumer под гели, emilora.shop"
bash gateway/gateway/deploy.sh --проверить
```

После - `curl -s https://api.limans.shop/gateway/health` показывает `"version": 52`.

## 5. Дамп базы (выкат применяет миграции, откат только дампом)

```
ssh -i ~/.ssh/sixnine_vps root@173.242.48.189 "/opt/sixnine/limans/src/scripts/backup.sh && ls -lt /opt/sixnine/limans/backups | head -3"
```

Запомнить имя свежего дампа.

## 6. Выкат платформы

Дерево должно быть закоммичено (`git status` пустой). Выкат ставит git-тег и делает `git push origin` - `origin` этого репозитория указывает на GitHub `nevmewss/ard`, нужен доступ на запись; без него выкат пройдёт, но упадёт на последнем шаге с тегом, это не страшно.

```
pnpm release
```

Первый выкат из этого репозитория пересобирает все образы (`.dockerignore` отличается от прошлых выкатов), это дольше обычного. Лог сборки сайтов - `/tmp/limans-release-build.log`.

Если выкат остановился: миграции не применены - скрипт сам вернул прежнюю версию; применены - откат только дампом из шага 5 (`gunzip -c <дамп> | psql`, раздел 16 полного руководства), без человека этого не делать.

## 7. Проверка после выката

```
pnpm release --status
curl -sI https://emilora.shop | head -3
curl -sI https://www.emilora.shop | head -3          # 301 на https://emilora.shop
curl -s -A "TelegramBot (like TwitterBot)" https://emilora.shop | grep -o '<meta property="og:[a-z]*"[^>]*>'
curl -sI https://parfumer.shop | head -1               # остальные сайты живы
```

В админке (`admin.limans.shop`): в списке сайтов есть EMILORA, в меню "Разделы", у EMILORA гели 250 и 30 мл, женские, мужские, унисекс, 5 и 10 мл - всё включено.

## 8. После выката, в админке (делает человек)

- "Разделы" - выключить парфюмерные разделы у EMILORA, если сайт только для гелей.
- "Настройки" - пиксели Meta/TikTok/GTM у EMILORA скопированы с parfumer, поменять на свои; "Склад товару" заполнить; "Наличие без опенкарта, разделы" - гели (уже стоит).
- Фото гелей - "Фото пачкой", имя файла = артикул (`G144.webp`, `G0144.webp`). Гель без фото на сайте не виден.
- Цены гелей скопированы с ароматов - поправить в "Товарах".
- Потом "Разделы" - "Удалить товары без фото" для обоих разделов гелей.

## Что не входит

Иконки (`sites/parfumer-gel/public/*.png`, `favicon.ico`) и шапка (директор, "Працюємо з 2009 року") пока от parfumer. Меняются файлами в `sites/parfumer-gel/` и следующим выкатом.
