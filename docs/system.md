# Как работает платформа

Части платформы, путь заказа, где что живёт и как идёт выкат, на 21.10.2026. Как разложен код - [architecture.md](architecture.md), команды - [README](../README.md).

## Части

- `sites/<сайт>/` - двенадцать тонких Nuxt-приложений, по одному на домен (aroma-parfum, aromateka, beauty, best-parfum, frensis, limans, lux-parfum, one-parfum, parfumer, parfumer-gel, stella, top-parfum). В `nuxt.config.ts` слаг сайта, его разделы каталога и проект шлюза (у parfumer-gel и stella разделы ведутся в админке, таблица `site_sections`, `docs/specs/parfumer-gel.md`, `docs/specs/stella-gel.md`), в `app/app.config.ts` данные бренда, в `app/assets/css/` тема.
- `packages/storefront` - общий Nuxt-слой витрины, его подключает `extends` каждого сайта. Страницы, компоненты, корзина, оформление заказа, игры, пиксели. Его сервер пересылает `/api/**` и `/images/**` в бэкенд и сам ставит заголовки `X-Site`, `X-Site-Sections`, `X-Gateway-Project`, `X-Gateway-Env`, `X-Client-IP`.
- `packages/domain` - чистые функции и Zod-схемы (сумма заказа, остатки, цены, импорт товаров, визиты, настройки сайта). Общие для витрины, бэкенда и админки.
- `packages/contracts` - типы запросов и ответов API, только `type`.
- `apps/api` - один бэкенд на все сайты, Hono и Drizzle на Node. Каталог, остатки, заказы, заявки, картинки и всё `/admin/**`. Сайт определяет по `X-Site` из таблицы `sites` (`src/middleware/site.ts`).
- `apps/admin` - админка, Nuxt SPA (`ssr: false`) на Nuxt UI. Её сервер пересылает только `/api/admin/**` в `/admin/**` бэкенда и стирает заголовки сайта, присланные браузером. Страницы товаров, заказов, заявок, статистики, PWA, настроек, особенностей, хитов, аккаунтов, журнала и помощи (`app/layouts/default.vue`).
- База платформы - PostgreSQL 17, контейнер `db`. Схема `apps/api/src/db/schema.ts`, миграции `apps/api/drizzle`. Товары, бренды, разделы, цены по сайтам (`site_products`), фото, заказы, заявки, визиты, настройки сайтов, аккаунты, сессии и журнал админки.
- Фото товаров - файлы в томе `images` (`IMAGES_DIR`), отдаёт `GET /images` бэкенда.
- Шлюз - `gateway/gateway`. Node-служба `gateway` под systemd, исполняет в `vm` логику из `gateway/apps-script/src/main.gs` и подставляет вместо сервисов Apps Script SQLite, сеть и время (`src/platform.js`). Своя база SQLite `gateway.db` - счётчики номеров, счётчики игр, кэш от повторов.
- OpenCart клиента на `crm.limans.shop` (до переезда limans на платформу жил на `limans.shop`) - принимает заказы от шлюза (`OPENCART_ORDER_URL`), отдаёт остатки бэкенду (`OPENCART_STOCK_URL`) и данные личного кабинета (`OPENCART_ACCOUNT_URL` с ключом `OPENCART_ACCOUNT_KEY`, оба в `api.env`). Его номер заказа - номер, который видит покупатель.
- Личный кабинет - вход по коду из смс, заказы покупателя и подарок из игры через модуль OpenCart (`apps/api/src/routes/cabinet.ts`, `apps/api/src/cabinet/`). Работает на сайте, только если задан `OPENCART_ACCOUNT_KEY` и слаг сайта есть в `CABINET_SOURCES` (`packages/domain/src/cabinet.ts`), иначе 503. Суточный отчёт игр бэкенд шлёт в шлюз, сайты отчёта - `GATEWAY_PROJECTS` в `apps/api/src/cabinet/games-report.ts`. Правила - `docs/specs/cabinet-logic.md`, `cabinet-games-report.md`.
- Telegram - шлюз шлёт заказы и заявки ботом в группу `TELEGRAM_CHAT_ID`, у проекта может быть своя группа и топик (`TELEGRAM_CHAT_ID_<ПРОЕКТ>`, `TELEGRAM_THREAD_ID_<ПРОЕКТ>`). Заявки типа `callback` и `message` идут другим ботом в группу клиента (`PARTNER_*`), не дошли - в группу `TELEGRAM_CHAT_ID`. Кнопку отзывов в админке убрали 26.11.2026, маршрут бэкенда остался: без `FEEDBACK_*` он молча ничего не шлёт.
- Пиксели Meta и TikTok - номера у каждого сайта в настройках админки (`pixels.meta`, `pixels.tiktok`), запускает `usePixels` витрины. Контейнеры Google Tag Manager (`pixels.gtm`) вставляет в HTML `useGtm`. Сайт с `NUXT_GATEWAY_ENV` не равным `live` (стенд, локальный запуск) ничего из этого не грузит. Меняют номера владелец и роль "Байер" (`docs/specs/buyer-role.md`).
- Визиты - витрина спрашивает `/api/stock` каждые 10 секунд с `X-Browser-Id`, бэкенд по этим запросам пишет таблицу `visits`. Админка показывает их на странице "Статистика".
- Приложение (PWA) - у каждого сайта манифест `public/site.webmanifest`, витрина отдаёт `/sw.js` (`install`, `activate`, `push`, `notificationclick`, без `fetch` и кэша) и показывает на телефоне полоску "Встановити додаток". Нажатия и установки пишутся в таблицу `pwa_installs` через `POST /api/pwa/events`, настройки приложения - таблица `pwa_settings`, `GET /api/pwa/config`. При первом открытии с экрана телефона витрина зовёт `POST /api/pwa/open` и показывает экран регистрации и окно уведомлений, подписки на пуши лежат в `push_subscriptions`. Ключи VAPID - `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` в `api.env`, пара одна на все сайты, не менять: новая пара убивает все подписки. Пуши по расписанию шлёт минутная задача API (таблицы `push_templates` и `push_deliveries`, `web-push`), она стартует только при `PUSH_LIVE=true` и ключах VAPID; пуш на одно устройство - `push:send-test`.

## Путь заказа

1. Покупатель жмёт "оформить", витрина шлёт `POST /api/orders` на свой домен с `attemptId` и суммой, которую показала (`expectedTotal`).
2. Сервер сайта пересылает запрос в бэкенд (`http://api:3001/orders`) с заголовками сайта и проекта шлюза.
3. Бэкенд (`apps/api/src/routes/orders.ts`) проверяет тело схемой из `packages/domain`, берёт цены этого сайта из базы и сам считает сумму (`orderTotal`). Неизвестный товар или сумма ниже минимума - 422, сумма разошлась с витриной - 409 с новой суммой. Уже отправленный `attemptId` получает прежний номер.
4. Бэкенд сохраняет заказ вместе с готовым телом для шлюза в `orders` и шлёт тело в шлюз (`GATEWAY_URL`, на сервере `http://host.docker.internal:8080/`, таймаут 20 секунд).
5. Шлюз (`handleOrder_` в `main.gs`) ставит метку от повтора, создаёт заказ в OpenCart (до 3 попыток) и берёт его номер. OpenCart не принял - номер из своего счётчика с приставкой `T-`.
6. Шлюз шлёт сообщение с номером в Telegram. Заказ отклонён, только если его не принял ни один из двух каналов.
7. Бэкенд записывает ответ (номер, создан ли заказ в OpenCart), витрина показывает номер на странице "Дякую". Шлюз не ответил - витрине 502, заказ остаётся в базе.
8. Досылка - раз в минуту бэкенд заново шлёт заказы и заявки со статусом `new` или `failed` не старше 5 часов, с паузой 2 минуты между попытками. Работает только при `NODE_ENV=production` и `GATEWAY_LIVE=true`.

Без `GATEWAY_LIVE=true` бэкенд добавляет в тело `env: "test"`, и шлюз шлёт заказ в тестовый чат, а в OpenCart не шлёт вовсе. Второй переключатель - `NUXT_GATEWAY_ENV` у контейнера сайта в `compose.prod.yml`. Сайт без `live` передаёт заголовком `X-Gateway-Env` режим `test`, и бэкенд кладёт `env: "test"` в тело его заказов при любом `GATEWAY_LIVE`. Выкат проверяет только первый. Заявки (`POST /api/leads`) идут тем же путём, без OpenCart. Игры не идут через бэкенд - браузер шлёт `type: "wheel"` прямо на `https://api.limans.shop/gateway`, шлюз только считает их.

## Каталог и остатки

- Товары, бренды, разделы, цены каждого сайта и фото живут в базе платформы. Меняются в админке, по одному или файлом `.xlsx` / `.csv`.
- Сайт получает каталог из `GET /catalog` - разделы, товары с ценами этого сайта, настройки. Сервер сайта держит его в памяти 60 секунд (`catalogTtlSeconds`), бэкенд недоступен - отдаёт прошлый.
- Остатки живут в OpenCart. Бэкенд спрашивает `OPENCART_STOCK_URL` с таймаутом 3 секунды, держит ответ в памяти 60 секунд (`STOCK_TTL_SECONDS`), при ошибке отдаёт последний удачный.
- Витрина берёт готовый вид остатков из `GET /stock` - что прятать и сколько осталось. Первый раз при рендере на сервере, дальше из браузера каждые 10 секунд.
- Цену из браузера бэкенд не берёт, сумму заказа он считает по своей базе.

```mermaid
flowchart LR
  B[Браузер] -->|"/api/catalog, /api/stock, /api/orders, /api/leads"| S[Сервер сайта]
  B -->|"игра, type wheel"| G
  S -->|"X-Site, X-Gateway-Project"| A[apps/api]
  ADM[Админка] -->|"/api/admin"| A
  A <--> DB[(PostgreSQL)]
  A -->|"остатки, кэш 60 с"| OC[OpenCart]
  A -->|"заказ, заявка"| G[Шлюз]
  G <--> GS[(SQLite gateway.db)]
  G -->|"заказ, номер в ответ"| OC
  G -->|"сообщение с номером"| TG[Telegram]
```

## Где что живёт

- Всё на одном VPS. К нему по ssh ходят `scripts/deploy.sh`, `scripts/stand.sh` и `gateway/gateway/deploy.sh`, адрес записан в самих скриптах.
- Платформа - compose-проект `limans` в `/opt/sixnine/limans` по [compose.prod.yml](../compose.prod.yml). Контейнеры `db`, разовый `migrate`, `api`, `admin` и по одному на сайт.
- Наружу не смотрит ни один порт. Сайты и админка слушают `127.0.0.1`, бэкенд и база видны только внутри сети compose, у бэкенда нет публичного адреса.
- Секреты лежат на сервере в `/opt/sixnine/limans/env/*.env`, в git их нет. Имена переменных - образцы в `docker/env/`.
- HTTPS раздаёт Caddy на хосте. Сниппеты из `docker/caddy/` выкат кладёт в `/opt/sixnine/caddy/`, проверяет `/etc/caddy/Caddyfile` и перезагружает Caddy. Самого `/etc/caddy/Caddyfile` в репе нет.
- Шлюз живёт вне compose - служба systemd `gateway`, `/opt/sixnine/gateway/current` ссылается на папку выпуска в `releases/`, слушает порт 8080 на адресе из `GATEWAY_HOST` в `gateway.env`. В коде по умолчанию `127.0.0.1`, на сервере `0.0.0.0`, потому что бэкенд в контейнере ходит к шлюзу через `host.docker.internal`. Снаружи порт закрыт ufw, правило пускает 8080 только из сети контейнеров `172.19.0.0/16`. Снаружи его открывает Caddy по `gateway/gateway/deploy/Caddyfile` - только `/health` и `/gateway*`, остальное 404. Как этот Caddyfile попадает на сервер, скрипты не показывают.
- Бэкап базы - каждую ночь в 04:30 `scripts/backup.sh` из `/etc/cron.d/limans-backup`, дампы в `/opt/sixnine/limans/backups`, 14 последних, копии только на сервере. Том `images`, `gateway.db` шлюза и файлы окружения не сохраняются.
- Бэкенд ходит к шлюзу на `host.docker.internal:8080`, ufw пускает на 8080 только подсеть сети compose `limans_default`. Выкат в конце проверяет этот путь (`scripts/deploy.sh`, шаг "gateway after"), правило ufw в репозитории не записано.

| Адрес                                      | Что             | Порт на хосте |
| ------------------------------------------ | --------------- | ------------- |
| `beauty-parfum.shop`                       | beauty          | 3100          |
| `best-parfum.shop`                         | best-parfum     | 3101          |
| `admin.limans.shop`                        | админка         | 3102          |
| `parfumer.shop`                            | parfumer        | 3103          |
| `top-parfum.shop`                          | top-parfum      | 3104          |
| `lux-parfum.shop`                          | lux-parfum      | 3105          |
| `one-parfums.shop`                         | one-parfum      | 3106          |
| стенды, адресов нет с 26.11                | стенды          | 3107-3109     |
| `aroma-parfum.shop`                        | aroma-parfum    | 3110          |
| `aromateka.shop`                           | aromateka       | 3111          |
| `frensis.shop`                             | frensis         | 3112          |
| `evelin-g.shop` (был `stella-parfum.shop`) | stella (EVELIN) | 3113          |
| `limans.shop`                              | limans          | 3115          |
| `emilora.shop`                             | parfumer-gel    | 3116          |
| `api.limans.shop/gateway`                  | шлюз            | 8080          |

У каждого домена сайта `www.` уводит на голый домен.

## Как изменение попадает на прод

- `pnpm release` ([scripts/deploy.sh](../scripts/deploy.sh)) везёт бэкенд, админку и все сайты одним выкатом из закоммиченного дерева. Порядок - шлюз жив и его версия не ниже v33 -> сайты собираются на этой машине, бэкенд и админка на сервере -> `up --wait` новой пары `.env.next` и `compose.next.yml` -> проверка витрины -> сниппеты Caddy с проверкой и перезагрузкой -> расписание бэкапа -> шлюз жив после -> уборка старых образов -> git-тег `release-<дата>-<время>`.
- Тег образа - хеш файлов, которые берёт его Dockerfile. Образ без изменений не пересобирается и не перезапускается. Не поднялось - скрипт возвращает прежний выкат, если новый не применил миграций. `--status`, `--rollback` и `--allow-dirty` описаны в [README](../README.md).
- Стенд - `pnpm stand up <n>` ([scripts/stand.sh](../scripts/stand.sh)), пробная копия одного сайта на своём адресе `test-<n>` из `docker/caddy/stands.caddy` (с 26.11.2026 адресов нет, образец в файле), вне выката. Собирается на сервере из исходников текущего выката, ходит в боевой бэкенд и в боевую базу не пишет. Сниппет `(stand)` в `docker/caddy/0-stand.caddy` сам отвечает на `POST /api/orders` и `POST /api/leads` и отклоняет любую другую запись, до бэкенда доходит только чтение.
- Шлюз выкатывается отдельно, `gateway/gateway/deploy.sh "что изменилось"`. Тесты `main.gs` и слоя Node, копия в новую папку `releases/`, переключение `current`, перезапуск, проверка `/health` с живого адреса и совпадение версии, иначе откат на прежнюю папку. Журнал - `gateway/gateway/выкаты.log`, git-тега нет.

## Приложение и пуши

Приложение (PWA) - манифест и маленький `sw.js` без кэша на каждом сайте, пуши шлёт сам бэкенд через `web-push`, управляет всем раздел "PWA" админки. Правила - спеки `docs/specs/pwa-install.md`, `pwa-first-open.md`, `pwa-push-send.md`, `pwa-push-order.md`, `pwa-push-offer-view.md`, `pwa-admin.md`.

- Таблицы. `pwa_installs` - одна строка на сайт и `browserId`: нажатие "Установить", ответ окна, установка, первое открытие, регистрация, имя и телефон, разрешение на уведомления. `pwa_settings` - одна строка, поля регистрации и место полоски, меняются в разделе "PWA". `push_subscriptions` - подписки устройств, `endpoint` уникален, мёртвые выключаются по ответу 404 или 410. `push_templates` - шаблоны пушей, десять базовых кладёт миграция, девять из них выключены. `push_deliveries` - одна строка на отправку: снимок предложения шаблона (`offer_kind`, `gift_ml`, `discount_percent`), текст пуша (`body`), токен для ссылки, `opened_at`, `wheel_ml` и `order_id` предложения. Предложение связано со своими полями проверками базы у шаблона и у доставки.
- Минутная задача. `sendDuePushes` (`apps/api/src/push/send.ts`) раз в минуту без наложения берёт включённые шаблоны, считает, чья отправка наступила не раньше 15 минут назад, и шлёт устройствам с разрешением и живой подпиской. Запись о доставке создаётся прямо перед отправкой, второй пуш не уйдёт. Задача стартует только при `PUSH_LIVE=true` и ключах VAPID в `/opt/sixnine/limans/env/api.env`, иначе рассылки нет. Пропущенное больше чем на 15 минут не досылается. Проверить пуш на своё устройство - `docker compose -f compose.prod.yml exec api node scripts/push-send-test.ts <сайт> <browserId> <id шаблона>`.
- Ключи VAPID - `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (настоящий `mailto:`), одна пара на все сайты, лежат только в `api.env` на сервере, копии нигде нет. Не менять никогда: подписка привязана к открытому ключу, новая пара убивает все подписки, и подписчики теряются без способа вернуть. Потеря ключей - потеря всех подписчиков.
- Картинки шаблонов лежат в `IMAGES_DIR/original/push/<хэш>.jpg`, отдаёт их тот же `GET /images`, имя - хэш содержимого, потому что отдача кэшируется навсегда.

## Новый сайт

- Чеклист запуска - [new-site.md](new-site.md). Сайт - строка в `sites` и цены в `site_products` миграцией, папка `sites/<slug>/`, сервис в `compose.prod.yml`, сниппет Caddy, проект в `PROJECTS` шлюза.
- Сайт отличается от других только данными, темой, семью швами и своими фичами. Правила - в [architecture.md](architecture.md).

## Где читать дальше

- Индекс спек и как они устроены - [specs/README.md](specs/README.md).
- Заказ - [api-orders.md](specs/api-orders.md), [domain-order.md](specs/domain-order.md), [domain-order-total.md](specs/domain-order-total.md), [min-order.md](specs/min-order.md).
- Шлюз - [api-gateway.md](specs/api-gateway.md), [order-opencart-state.md](specs/order-opencart-state.md), [gateway-order-fees.md](specs/gateway-order-fees.md), код в [main.gs](../gateway/apps-script/src/main.gs).
- Заявки и лимит запросов - [api-leads.md](specs/api-leads.md), [api-abuse.md](specs/api-abuse.md).
- Каталог и остатки - [api-catalog.md](specs/api-catalog.md), [api-stock.md](specs/api-stock.md), [domain-stock.md](specs/domain-stock.md), [domain-stock-left.md](specs/domain-stock-left.md).
- Визиты и статистика - [visit-stats.md](specs/visit-stats.md), [domain-visit-attribution.md](specs/domain-visit-attribution.md).
- Пиксели - [site-pixels.md](specs/site-pixels.md).
- Приложение, кнопка "Установить" - [pwa-install.md](specs/pwa-install.md).
- Приложение, первое открытие, регистрация и уведомления - [pwa-first-open.md](specs/pwa-first-open.md).
- Приложение, отправка пушей по расписанию - [pwa-push-send.md](specs/pwa-push-send.md).
- Админка - маршруты в `specs/api-admin-*.md`.
- e2e - [e2e.md](specs/e2e.md).
- Новый сайт - [new-site.md](new-site.md).
