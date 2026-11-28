# Архитектура кода

Как разложен код монорепы, кто кого импортирует и как всё называется. Записано по коду на 26.11.2026. Как работает платформа (путь заказа, серверы, выкат) - [system.md](system.md). Номера правил - из раздела "Правила" в [README](../README.md).

## Декомпозиция

- `packages/domain` - правила бизнеса, чистые функции и Zod-схемы. Без Nuxt, Vue, `fetch` и базы. Общий для витрины, бэкенда и админки.
- `packages/contracts` - типы запросов и ответов API, только `export type`.
- `packages/storefront` - общий Nuxt-слой витрины, всё поведение сайтов.
- `sites/<сайт>` - тонкое Nuxt-приложение с `extends` на общий слой. Данные бренда, тема, семь швов и свои фичи, больше ничего. Правило 1.
- `apps/api` - один бэкенд на все сайты, Hono и Drizzle.
- `apps/admin` - админка, Nuxt SPA. С витриной не делит ни компонентов, ни composables.
- `scripts/` - выкат, стенды, бэкап и проверки, кода приложения нет. `e2e/` - e2e-тесты, вне выката.

## Когда код становится общим

- По умолчанию фича сайта живёт в его `app/components/<фича>/`. Правило 4.
- Второму сайту нужна та же реализация - файл переезжает в общий слой по тому же пути, не копируется. Другое "что" - своя реализация на каждом сайте, другое "как" - проп общей. Правило 4.
- Разница между сайтами - в папке сайта (конфиг, тема, шов), а не `if (site === ...)` в общем коде. Правило 2.
- Правило, нужное бэкенду и витрине или админке разом, - в `packages/domain`. Правило 7.
- Тип ответа API, который читают витрина или админка, - в `packages/contracts`.
- Новый шов - только правкой списка в `scripts/check-overrides.mjs`. Правило 3.

## Топология

Внутри Nuxt-частей (общий слой, сайт, админка) одни и те же папки, каждая создаётся по нужде.

- `pages/` - экраны. `components/` - плоско, подпапка только у компонента со своими частями или у фичи сайта. `components/brand/` - швы.
- `composables/` - запросы и логика экрана. `stores/` - Pinia, только хранение, без запросов. Правило 13.
- `utils/` - мелкие функции без состояния. `plugins/` - начальная загрузка и подключения. `assets/css/` - тема.
- `server/routes/` - только прокси в бэкенд и то, что отдаёт сам сервер сайта (`robots.txt`, `sitemap.xml`, кэш каталога).
- Сайт кладёт `app.config.ts` (данные бренда), `assets/css/theme.css` и `overrides.css`, швы и `components/<фича>/`. Правила 3, 5.

`apps/api`

- `src/routes/` - роутер Hono на группу маршрутов. `src/admin/` - работа админских маршрутов с базой. `src/middleware/` - сайт по `X-Site`, сессия, лимит запросов. `src/db/` - схема и клиент, миграции в `drizzle/`.
- В корне `src/` - то, что делят публичные и админские маршруты. В шлюз шлёт только `gateway.ts`.

## Границы импортов

- Зависимости идут только вниз - сайт, общий слой, пакеты. Правило 6.
- Сайт - общий слой через `extends` и `@limans/domain`. Другой сайт и `apps/*` - никогда.
- Общий слой - `@limans/domain` и `@limans/contracts`. Сайты и `apps/*` - никогда.
- `apps/api` и `apps/admin` - `@limans/domain` и типы `@limans/contracts`. Витрину, сайты и друг друга - никогда, к бэкенду ходят по HTTP.
- `packages/contracts` - только типы из `@limans/domain`. `packages/domain` - только `zod` и `sanitize-html`.
- Между пакетами - только по имени пакета, относительного пути нет. Исключение - `e2e` берёт схему базы `../apps/api/src/db/schema.ts`.

## Стиль импортов

- Пакет - по имени и файлу, `@limans/domain/order-total`. Общего `index.ts` нет, `exports` отдаёт `./*` как `./src/*.ts`.
- Из `@limans/contracts` - только `import type`.
- `domain`, `contracts`, `apps/api` - относительный путь с расширением, `'../db/client.ts'`. Node запускает `.ts` сам, поэтому синтаксис только стираемый, без `enum`.
- Общий слой - автоимпорт, относительный путь только для типов, `~/` нет. Компоненты только автоимпортом, иначе шов сайта их не подменит. Правило 8.
- Сайт и админка - автоимпорт, `~/` только для картинок, типов и `~/lib/help`.

## Именование

- Сайт - папка `sites/<slug>`, слаг из kebab-case, тот же в `X-Site` и в таблице `sites` (`lux-parfum`, `one-parfum`). Класс `site-<slug>` на `html`.
- Компонент - PascalCase, связанные компоненты начинаются с одного слова (`CheckoutDelivery`, `CheckoutFop`, `GameModal`, `HeaderToast`). Окно в админке кончается на `Modal`, таблица на `Table`.
- Папка компонента или фичи - kebab-case от его имени (`header-brand/HeaderBrand.vue`, `super-sale/SuperSaleTimer.vue`, `game-slot/GameSlot.vue`).
- Швы - `Header`, `Intro`, `Game`, `SocialProof`, `CardBadge`, `CardExtra`, `BottomMenu` в `components/brand/`.
- Composable - `useX.ts`, одна функция `useX`. В админке обёртка над группой маршрутов - `useAdmin<Группа>` (`useAdminSettings`, `useAdminStock`).
- Стор - файл по теме в camelCase (`cart.ts`, `liveActivity.ts`), `useXStore`, id равен имени файла.
- `utils/` витрины и админки - camelCase по функции (`cartLine.ts`, `statsFormat.ts`).
- `packages/domain` и `packages/contracts` - kebab-case по теме (`order-total.ts`, `stock-left.ts`). Только для админки - с приставкой `admin-` (`admin-import.ts`, `admin-orders.ts`).
- `apps/api` - файлы kebab-case. Публичный роутер по имени группы (`orders.ts`, `stock.ts`), админский с `admin-` (`admin-orders.ts`), `src/admin/` без приставки (`orders.ts`, `sessions.ts`). Хранилище - `<что>-store.ts`, тело для шлюза - `<что>-gateway-body.ts`.
- Страница - kebab-case по пункту меню (`orders.vue`), карточка - `[sku].vue`.
- Серверный маршрут Nuxt - с методом в имени (`catalog.get.ts`), прокси - `[...].ts`.
- CSS-классы - упрощённый BEM. Блок `menu-list`, элемент `menu-list__label`, модификатор отдельным классом `active`, а не `--active`. Корень компонента - его имя в kebab-case, `SiteFooter.vue` даёт `site-footer`. Правило 14.

## Что это стережёт

- `pnpm lint` - `import/no-restricted-paths` запрещает пакетам брать из сайтов и `apps`, `apps` и сайтам брать друг у друга, сайту брать у другого сайта. `no-restricted-imports` запрещает `@limans/site-*`.
- `pnpm check:overrides` - сайт подменяет только семь швов и `app.config.ts`. Правило 3.
- `pnpm check:site-names` - имён сайтов нет в `packages/` и `apps/`. Правило 2. С сайтом `limans` проверка красная, слаг совпадает с `@limans/` и именем базы, это около 430 ложных находок. Пока проверку не научат их пропускать, смотреть только находки вне этих совпадений.
- `package.json` - чего нет в зависимостях пакета, то не импортируется. Так `domain` не видит Nuxt, а бэкенд и админка не видят витрину.
- `tsc` и `nuxt typecheck` - стираемый синтаксис и `import type`.
- Хук перед коммитом гоняет только тесты. Линтер, проверки и `typecheck` идут руками, `pnpm release` их не зовёт, CI нет.

Ничто не стережёт - фичу сайта в своей папке и запрет копий (правило 4), сторы без запросов (13), BEM (14), `<style scoped>` и переменные темы (9), именование, импорт между `apps/api` и `apps/admin` относительным путём.

## Где код сейчас нарушает

Не исправлено, на 26.11.2026.

- Правило 4. `sites/lux-parfum/app/components/CardReactions.vue`, `ReviewDialog.vue`, `ReviewPlate.vue` и `sites/top-parfum/app/components/LiveOrder.vue` лежат не в папке фичи.
- Правило 4. `header-logo/HeaderLogo.vue` у aroma-parfum, aromateka и best-parfum - три копии одной разметки.
- Правило 14. Те же три `HeaderLogo.vue` называют корень `header-brand`, как общий `HeaderBrand.vue`.
- Правило 13. В админке страницы `accounts`, `features`, `hits`, `journal`, `leads`, `orders`, `stats`, `products/index` и девять окон зовут `useAdminApi()` сами, а не через composable.
- Правило 8 по духу. `apps/admin/app/pages/products/[sku].vue` берёт `ProductEditor.vue` по пути `~/components/`, остальные компоненты админки идут автоимпортом.
- Правило 2. Списки слагов сайтов в общем коде - `CABINET_SOURCES` в `packages/domain/src/cabinet.ts`, `GATEWAY_PROJECTS` в `apps/api/src/cabinet/games-report.ts`, `aromateka` в комментарии `packages/storefront/app/layouts/default.vue`. Новый сайт дописывается в оба списка руками.
