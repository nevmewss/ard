# Откуда пришёл покупатель - метки в короткую подпись (`TS`)

Чистая функция: метки входа заказа или заявки (`attribution`, `domain-order.md` OR-12) и, для старых записей, адрес страницы превращаются в короткую подпись для колонки "Откуда" в админке и в выгрузке. Работает под `api-admin-orders.md` (AD-23), решение 01.10.

Решения 01.10. Колонка "Откуда" полезна, а на незнакомую рекламу надо показать, что список источников надо дополнить. Ссылка на страницу не показывается нигде.

Тесты: `packages/domain/test/traffic-source.test.ts`

## Интерфейс модуля

Импорт в тесте - `../src/traffic-source.ts`.

```ts
import type { AttributionKey } from './order.ts'

export type TrafficSource = {
  label: string
  unknown: boolean // true only for an unknown utm_source, the admin shows it in yellow
}

export function trafficSource(input: {
  attribution: Partial<Record<AttributionKey, string>>
  pageUrl?: string // used only when attribution has no non-empty value, TS-7
}): TrafficSource
```

Значения `attribution` - уже обрезанные строки после OR-12, но функция сама обрезает пробелы по краям и считает пустую строку отсутствием значения: в базе у старых записей лежит то, что прислал браузер.

## Правила

- **TS-1.** Непустой `utm_source` (после обрезки) без учёта регистра: `meta`, `facebook`, `fb`, `instagram`, `ig` - `Реклама Meta`; `tiktok` - `Реклама TikTok`; `google` - `Реклама Google`. `unknown` - `false`. Почему - так клиент называет источники и так метки приходят с рекламных кабинетов; регистр и пробелы в метке набирает человек, они не должны давать "неизвестный источник".
- **TS-2.** Непустой `utm_source`, которого нет в TS-1, - `Реклама: <utm_source>` с обрезанными пробелами и регистром как пришёл, `unknown` - `true`. Почему - новый тип рекламы надо видеть сразу и добавить его в список (01.10), а не получить молчаливое "Напрямую".
- **TS-3.** Непустой `utm_source` решает всегда, даже если click id говорит о другом источнике: `utm_source` `google` при `fbclid` - `Реклама Google`; неизвестный `utm_source` при `fbclid` - TS-2, а не Meta. Почему - `utm_source` расставляет человек по кампании, click id ставит сама площадка при любом переходе с неё, включая органический; метка кампании точнее. Поле из одних пробелов - то же, что отсутствие, и решают click id.
- **TS-4.** Нет `utm_source`, есть click id: `fbclid` - `Реклама Meta`, `ttclid` - `Реклама TikTok`, `gclid` - `Реклама Google`. Когда непустых несколько, порядок `fbclid`, `ttclid`, `gclid`. `unknown` - `false`. Почему - на проде 3 заказа из 158 пришли с одним `fbclid` без метки; несколько click id в одной записи бывают редко, а порядок нужен, чтобы подпись не зависела от порядка ключей.
- **TS-5.** Нет `utm_source` и click id, непустой `referer`: хост адреса в нижнем регистре, без одного ведущего `www.`, `m.`, `l.` или `lm.` (так приложения Facebook и Instagram прячут ссылку-переходник), без порта и пути - `facebook.com`, `instagram.com`. `referer`, который не разбирается как адрес, считается отсутствием. `unknown` - `false`. Почему - органический переход из соцсети клиент тоже хочет отличать от прямого (на проде `m.facebook.com` 6 заказов), а `m.facebook.com`, `l.facebook.com` и `facebook.com` - один источник (решение 01.10).
- **TS-6.** Ничего из TS-1 - TS-5 - `Напрямую`, `unknown` `false`. Метки, которые источника не дают (`utm_medium`, `utm_campaign`, `utm_content`, `utm_term`), сами по себе подписи не меняют. Почему - без источника сказать нечего, а "Напрямую" - единственная честная подпись.
- **TS-7.** Откат на адрес страницы. Когда в `attribution` нет ни одного непустого значения (старая запись, `{}`) и задан `pageUrl`, источник считается по строке запроса `pageUrl` теми же правилами TS-1 - TS-4: `utm_source`, `fbclid`, `ttclid`, `gclid` из query. `referer` из адреса не берётся, хост самой страницы тоже. Адрес, который не разбирается, и адрес без этих параметров - `Напрямую`. Когда в `attribution` есть хотя бы одно непустое значение, `pageUrl` не читается. Почему - заявки до колонки `attribution` метки не хранили, но адрес страницы у них есть, и на нём стоят метки рекламы (`utm_source=meta`, `tiktok`; 01.10); если метки у записи уже есть, адрес страницы - страница отправки формы, а не вход, и источником он не служит.

## Примеры

В `attribution` указаны только непустые ключи, остальных нет, если не сказано иное.

| Правило | Вход                                                                                       | Итог                                            |
| ------- | ------------------------------------------------------------------------------------------ | ----------------------------------------------- |
| TS-1    | `utm_source: 'meta'`                                                                       | `{ label: 'Реклама Meta', unknown: false }`     |
| TS-1    | `utm_source: ' Facebook '`                                                                 | `Реклама Meta`, `unknown` `false`               |
| TS-1    | `utm_source: 'IG'`                                                                         | `Реклама Meta`                                  |
| TS-1    | `utm_source: 'fb'`, потом `'instagram'`                                                    | `Реклама Meta` на каждую                        |
| TS-1    | `utm_source: 'TikTok'`                                                                     | `Реклама TikTok`                                |
| TS-1    | `utm_source: 'GOOGLE'`                                                                     | `Реклама Google`                                |
| TS-2    | `utm_source: ' Snapchat '`                                                                 | `{ label: 'Реклама: Snapchat', unknown: true }` |
| TS-2    | `utm_source: 'tiktok-ads'`                                                                 | `Реклама: tiktok-ads`, `unknown` `true`         |
| TS-3    | `utm_source: 'google', fbclid: 'x'`                                                        | `Реклама Google`                                |
| TS-3    | `utm_source: 'meta', gclid: 'x', ttclid: 'y'`                                              | `Реклама Meta`                                  |
| TS-3    | `utm_source: 'snapchat', fbclid: 'x'`                                                      | `Реклама: snapchat`, `unknown` `true`           |
| TS-3    | `utm_source: '   ', ttclid: 'x'`                                                           | `Реклама TikTok`                                |
| TS-3    | `utm_source: 'meta', referer: 'https://google.com/'`                                       | `Реклама Meta`                                  |
| TS-4    | `fbclid: 'x'`                                                                              | `Реклама Meta`, `unknown` `false`               |
| TS-4    | `ttclid: 'x'`                                                                              | `Реклама TikTok`                                |
| TS-4    | `gclid: 'x'`                                                                               | `Реклама Google`                                |
| TS-4    | `gclid: 'x', ttclid: 'y', fbclid: 'z'` (ключи в таком порядке)                             | `Реклама Meta`                                  |
| TS-4    | `gclid: 'x', ttclid: 'y'`                                                                  | `Реклама TikTok`                                |
| TS-4    | `fbclid: 'x', referer: 'https://google.com/'`                                              | `Реклама Meta`, referer не решает               |
| TS-5    | `referer: 'https://m.facebook.com/'`                                                       | `{ label: 'facebook.com', unknown: false }`     |
| TS-5    | `referer: 'https://www.Instagram.com/p/abc?x=1'`                                           | `instagram.com`                                 |
| TS-5    | `referer: 'https://l.facebook.com:443/l.php?u=x'`                                          | `facebook.com`                                  |
| TS-5    | `referer: 'https://lm.facebook.com/'`                                                      | `facebook.com`                                  |
| TS-5    | `referer: 'https://l.instagram.com/?u=x'`                                                  | `instagram.com`                                 |
| TS-5    | `referer: 'https://l.m.facebook.com/'`                                                     | `m.facebook.com`, срез один раз                 |
| TS-5    | `referer: 'https://lamoda.ua/'`                                                            | `lamoda.ua`, срезается только префикс-точка     |
| TS-5    | `referer: 'https://m.www.example.com/'`                                                    | `www.example.com`, срез один раз                |
| TS-5    | `referer: 'не адрес'`                                                                      | `Напрямую`                                      |
| TS-6    | `{}`, без `pageUrl`                                                                        | `{ label: 'Напрямую', unknown: false }`         |
| TS-6    | `utm_campaign: 'spring', utm_medium: 'cpc'`                                                | `Напрямую`                                      |
| TS-6    | `utm_source: ''`, `fbclid: ' '`, `referer: ''`                                             | `Напрямую`                                      |
| TS-7    | `{}`, `pageUrl: 'https://shop.example/?utm_source=Meta&utm_campaign=x'`                    | `Реклама Meta`                                  |
| TS-7    | `{}`, `pageUrl: 'https://shop.example/?utm_source=snapchat'`                               | `Реклама: snapchat`, `unknown` `true`           |
| TS-7    | `{}`, `pageUrl: 'https://shop.example/?gclid=abc'`                                         | `Реклама Google`                                |
| TS-7    | `{}`, `pageUrl: 'https://shop.example/catalog/dior'`                                       | `Напрямую`                                      |
| TS-7    | `{}`, `pageUrl: 'https://facebook.com/?x=1'`                                               | `Напрямую`, хост страницы не источник           |
| TS-7    | `{}`, `pageUrl: 'не адрес'`                                                                | `Напрямую`                                      |
| TS-7    | `utm_campaign: 'x'`, `pageUrl: 'https://shop.example/?utm_source=meta'`                    | `Напрямую`, `pageUrl` не читается               |
| TS-7    | `referer: 'https://m.facebook.com/'`, `pageUrl: 'https://shop.example/?utm_source=tiktok'` | `facebook.com`                                  |

## Ошибки

Функция не бросает. Что значения в `attribution` - строки, она не проверяет: тип гарантирует OR-12 при записи, значение другого типа считается отсутствием.
