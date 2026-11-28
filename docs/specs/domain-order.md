# Заказ от витрины (`OR`)

Схема тела заказа, которое браузер шлёт в `POST /api/orders`. Одна схема Zod на витрину и бэкенд - витрина проверяет форму до отправки, бэкенд проверяет то же самое на входе и работает уже с разобранным телом.

Цен в теле нет. Сервер берёт цены из своей базы и считает итог сам (`domain-order-total.md`), а `expectedTotal` - только сумма, которую видел покупатель, для сверки.

Денежная часть игры живёт в двух спеках - здесь какой приз можно заказать, что приз в заказе один (`prize` - одно поле, а не строка `lines`) и что без покупки его не заказать, в `domain-order-total.md` - его цена. Одна крутка на браузер - состояние витрины, стор игры, а не схема.

Тесты: `packages/domain/test/order.test.ts`

## Интерфейс модуля

Импорт в тесте - `../src/order.ts`. `zod` - новая зависимость `packages/domain`.

```ts
export const orderRequestSchema: z.ZodType<OrderRequest>
export type OrderRequest = {
  attemptId: string
  customer: { name: string; surname: string; phone: string }
  delivery: { area: string; city: string; warehouse: string; comment: string }
  lines: { sku: string; quantity: number; sale?: boolean }[] // sale only as true in the parsed result, OR-16
  prize: '5' | null
  premiumSet: boolean
  fop: boolean
  paymentScreenshot: string | null
  expectedTotal: number
  pageUrl: string
  attribution: Partial<Record<AttributionKey, string>>
  browserId: string | null // a uuid or null, never an error, visit-stats.md VT-9
  pushToken?: string // OR-17, absent in the parsed result when absent in the body
  fromApp?: boolean // OR-17
}
export type AttributionKey =
  'utm_source' | 'utm_medium' | 'utm_campaign' | 'utm_content' | 'utm_term' | 'gclid' | 'fbclid' | 'ttclid' | 'referer'
```

Тест зовёт `orderRequestSchema.safeParse(body)`. Успех - `data` в виде `OrderRequest`. Ошибка - `error.issues`, у каждой `path` - путь поля, например `['customer', 'phone']`.

Базовое тело для примеров.

```json
{
  "attemptId": "3f6c2a9e-8b1d-4c7a-9e2f-5d4b8a1c0e7f",
  "customer": { "name": "Олена", "surname": "Коваль", "phone": "+38 (063) 581-84-20" },
  "delivery": { "area": "Київська", "city": "Київ", "warehouse": "Відділення №1", "comment": "" },
  "lines": [{ "sku": "210", "quantity": 1 }],
  "prize": null,
  "premiumSet": false,
  "fop": false,
  "paymentScreenshot": null,
  "expectedTotal": 218,
  "pageUrl": "https://shop.example/catalog/women",
  "attribution": { "utm_source": "fb" }
}
```

## Правила

- **OR-1.** Базовое тело проходит, в ответе телефон `0635818420`, остальное как во входе. Почему - форма, которую шлёт оформление, должна проходить без правок.
- **OR-2.** `attemptId` - UUID в обычной записи с дефисами (`z.uuid()`), витрина делает его `crypto.randomUUID()`. Почему - это ключ повтора заказа, он уходит в `transaction_id` шлюза и в уникальный ключ базы; случайный UUID не совпадёт ни у двух покупателей, ни у двух заказов одного покупателя (решение 23.09).
- **OR-3.** `customer.name` и `customer.surname` обрезаются по краям, оба обязательны и не длиннее 32 знаков после обрезки. Почему - опенкарт кладёт их в два разных поля, оформление требует оба; 32 - длина поля имени в стандартном опенкарте, решение 23.09 (сборка клиента не проверена).
- **OR-4.** `customer.phone` проходит через `phoneDigits` и должен пройти `isValidPhone` (`domain-phone.md`). В ответе - десять цифр. Почему - наружу номер уходит только цифрами.
- **OR-5.** `delivery.city` и `delivery.warehouse` обрезаются, обязательны и не длиннее 200 знаков. `delivery.area` может быть пустой. Почему - при недоступной Новой почте покупатель вписывает город и отделение руками, а область тогда не выбрана, и такой заказ принимается.
- **OR-6.** `delivery.comment` обрезается, может быть пустым, не длиннее 1000 знаков. Почему - комментарий покупателя идёт менеджеру как есть (`main.gs` `buildOrderComment_`), а предел держит мусор.
- **OR-7.** `lines` - от 1 до 50 строк. `sku` обрезается и не пустой, `quantity` - целое от 1 до 100 000. Артикулы после обрезки не повторяются. Почему - заказ без товара не бывает, одна строка на товар; 50 разных ароматов в одном заказе живой покупатель не набирает, граница держит мусорные тела; 100 000 выше самого большого остатка опенкарта (14 572) и держит число в границах базы.
- **OR-8.** У строки в ответе только `sku`, `quantity` и, у строки по акции, `sale: true` (OR-16), любые другие ключи строки и тела отбрасываются. Почему - присланная браузером цена не должна дойти до расчёта.
- **OR-9.** `prize` - `'5'` или `null`, другое - ошибка. Почему - десятку клиент убрал из выигрышей (`#722288`), приз всегда идёт вместе с покупкой, потому что строк минимум одна (OR-7).
- **OR-10.** `paymentScreenshot` при `fop` - `null`, пустая строка (в ответе `null`) или `data:image/jpeg;base64,` и символы base64, всего не длиннее 3 000 000 знаков; другое - ошибка. Без `fop` он в ответе `null`, что бы ни пришло, и ошибки из-за него нет. Почему - скриншот при ФОП необязателен, как у парфюмера (`скрипт-7.js:888`, покупатель может оплатить позже), витрина всегда пережимает его в JPEG 1280 px, а скриншот без оплаты на ФОП ничего не значит, и терять из-за него заказ нельзя.
- **OR-11.** `expectedTotal` - целое число от 0, строка с числом - ошибка. Почему - это сумма в гривнах, и сверять с ней можно только число.
- **OR-12.** `attribution` оставляет только ключи из `AttributionKey`, значения обрезаются, пустые и не строки выкидываются, длинные режутся до 500 знаков. Не объект - `{}`. Ошибки не бывает никогда. Почему - метки нужны менеджеру, но не стоят потерянного заказа; ключ `referer` с одной `r`, его читает шлюз (`main.gs:1925`).
- **OR-13.** `pageUrl` обрезается и режется до 2000 знаков, не строка - пустая строка. Ошибки не бывает. Почему - адрес страницы только подпись для менеджера.
- **OR-14.** Необязательные поля, которых нет в теле, получают значения - `delivery.area` и `delivery.comment` пустые, `prize` `null`, `premiumSet` и `fop` `false`, `paymentScreenshot` `null`, `pageUrl` пустой, `attribution` `{}`, `browserId` `null` (он же, когда пришёл не uuid, `visit-stats.md` VT-9). У `pushToken` и `fromApp` значений по умолчанию нет (OR-17). Почему - бэкенд работает с полной формой без проверок на `undefined`.
- **OR-16.** У строки `lines` может быть необязательный ключ `sale`. `sale: true` остаётся в ответе схемы; ключа нет или `sale: false` - в ответе у строки ключа `sale` нет; любое другое значение (строка, число, `null`, объект) - ошибка с путём `lines.<номер>.sale`. OR-8 при этом читается так: у строки в ответе только `sku`, `quantity` и, у строки по акции, `sale: true`; остальные ключи, в том числе `price`, по-прежнему отбрасываются. Повтор артикула в `lines` остаётся ошибкой (OR-7) и тогда, когда у одной из двух строк `sale: true`. Почему - пометку ставит витрина люкса, когда товар положен в корзину во время таймера, и сервер по ней берёт цену акции (`api-orders.md`, AO-24); цены в теле по-прежнему нет, пометка - только выбор между двумя ценами, которые сервер знает сам; ключ есть только со значением `true`, чтобы тело заказа остальных сайтов и прежние проверки OR-1 и OR-8 не изменились ни на один ключ; `null` и `false` не равны: `null` - ошибка, чтобы общий код корзины, положивший в строку `null` вместо отсутствия ключа, ломал заказ в тестах витрины (`L13`, `L16`), а не пропускал мусор; две строки одного товара с разной пометкой дали бы покупателю обе цены в одном заказе.
- **OR-17.** Необязательные `pushToken` и `fromApp` (`pwa-push-order.md`, PO-4, PO-14). `pushToken` - строка из 43 знаков `A-Z a-z 0-9 - _` (токен доставки пуша, `pushTokenSchema`), другое (короче, длиннее, другие знаки, не строка, `null`) - ошибка с путём `pushToken`. `fromApp` - булево, другое - ошибка с путём `fromApp`. Ключей нет в теле - их нет и в ответе схемы, значений по умолчанию у них нет: разобранное тело старой формы не меняется. Почему - старый заказ без пуша должен разбираться ровно как раньше, а подделанный токен не доходит до базы.

## Примеры

Каждая строка - правка базового тела. Итог "ошибка" значит `success: false` и issue с этим путём - по пути бэкенд отвечает 400 со списком полей, и витрина показывает, что не так.

| Правка                                                                                                               | Итог                                                                   |
| -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| без правок                                                                                                           | успех, `customer.phone` = `0635818420`                                 |
| `attemptId: "abc"`                                                                                                   | ошибка `attemptId`                                                     |
| `attemptId: "BP-LX3K9Q-7F2KA"`                                                                                       | ошибка `attemptId`                                                     |
| `customer.name: " Олена "`                                                                                           | успех, `customer.name` = `Олена`                                       |
| `customer.surname: "   "`                                                                                            | ошибка `customer.surname`                                              |
| `customer.name` из 33 букв                                                                                           | ошибка `customer.name`                                                 |
| `customer.phone: "+38 (063) 581-84"`                                                                                 | ошибка `customer.phone`                                                |
| `delivery.area: ""`                                                                                                  | успех, `delivery.area` пустая                                          |
| `delivery.city: "  "`                                                                                                | ошибка `delivery.city`                                                 |
| `delivery.city` из 201 знака                                                                                         | ошибка `delivery.city`                                                 |
| `delivery.warehouse: "  "`                                                                                           | ошибка `delivery.warehouse`                                            |
| `delivery.comment` из 1001 знака                                                                                     | ошибка `delivery.comment`                                              |
| `lines: []`                                                                                                          | ошибка `lines`                                                         |
| `lines` из 51 строки с разными артикулами                                                                            | ошибка `lines`                                                         |
| `lines: [{ sku: " 210 ", quantity: 2 }]`                                                                             | успех, `lines` = `[{ sku: "210", quantity: 2 }]`                       |
| `lines: [{ sku: "  ", quantity: 1 }]`                                                                                | ошибка `lines.0.sku`                                                   |
| `lines: [{ sku: "210", quantity: 1 }, { sku: " 210", quantity: 1 }]`                                                 | ошибка `lines`                                                         |
| `lines: [{ sku: "210", quantity: 0 }]`                                                                               | ошибка `lines.0.quantity`                                              |
| `lines: [{ sku: "210", quantity: 1.5 }]`                                                                             | ошибка `lines.0.quantity`                                              |
| `lines: [{ sku: "210", quantity: 100001 }]`                                                                          | ошибка `lines.0.quantity`                                              |
| `lines: [{ sku: "210", quantity: 1, price: 1 }]`, в теле ещё `total: 1`                                              | успех, `lines` = `[{ sku: "210", quantity: 1 }]`, `total` в ответе нет |
| `prize: "5"`                                                                                                         | успех, `prize` = `"5"`                                                 |
| `prize: "10"`                                                                                                        | ошибка `prize`                                                         |
| `fop: true`, `paymentScreenshot: "data:image/jpeg;base64,/9j/4AAQ"`                                                  | успех, скриншот как во входе                                           |
| `fop: true`, `paymentScreenshot: null`                                                                               | успех, `paymentScreenshot` = `null`                                    |
| `fop: true`, `paymentScreenshot: ""`                                                                                 | успех, `paymentScreenshot` = `null`                                    |
| `fop: true`, `paymentScreenshot: "data:image/png;base64,iVBORw0K"`                                                   | ошибка `paymentScreenshot`                                             |
| `fop: true`, скриншот JPEG длиной 3 000 003 знака                                                                    | ошибка `paymentScreenshot`                                             |
| `fop: false`, `paymentScreenshot: "data:image/png;base64,iVBORw0K"`                                                  | успех, `paymentScreenshot` = `null`                                    |
| `expectedTotal: -1`                                                                                                  | ошибка `expectedTotal`                                                 |
| `expectedTotal: "218"`                                                                                               | ошибка `expectedTotal`                                                 |
| `expectedTotal: 218.5`                                                                                               | ошибка `expectedTotal`                                                 |
| `attribution: { utm_source: " fb ", evil: "x", gclid: "", fbclid: 5 }`                                               | успех, `attribution` = `{ utm_source: "fb" }`                          |
| `attribution: { referer: "https://google.com/" + 600 букв }`                                                         | успех, `referer` - первые 500 знаков                                   |
| `attribution: "fb"`                                                                                                  | успех, `attribution` = `{}`                                            |
| `attribution: null`                                                                                                  | успех, `attribution` = `{}`                                            |
| `pageUrl: 5`                                                                                                         | успех, `pageUrl` пустая                                                |
| `pageUrl` из 2001 знака                                                                                              | успех, `pageUrl` - первые 2000 знаков                                  |
| без `delivery.area`, `delivery.comment`, `prize`, `premiumSet`, `fop`, `paymentScreenshot`, `pageUrl`, `attribution` | успех, значения по OR-14                                               |

`" 210"` во второй строке `lines` ловит проверку повтора до обрезки. Скриншот длиной 3 000 003 знака - `data:image/jpeg;base64,` и 2 999 980 букв `A`, верный base64 с длиной, кратной 4, - ошибку даёт только предел длины. `fop: false` с PNG ловит и схему без сброса, и проверку формата на поле раньше сброса.

Примеры. Базовое тело, меняются только `lines`.

| Правило | `lines`                                                                  | Итог                                                               |
| ------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------ |
| OR-16   | `[{ sku: '210', quantity: 1, sale: true }]`                              | успех, строка в ответе та же                                       |
| OR-16   | `[{ sku: '210', quantity: 1, sale: false }]`                             | успех, `lines` = `[{ sku: '210', quantity: 1 }]`, ключа `sale` нет |
| OR-16   | `[{ sku: '210', quantity: 1, sale: 'true' }]`                            | ошибка `lines.0.sale`                                              |
| OR-16   | `[{ sku: '210', quantity: 1, sale: null }]`                              | ошибка `lines.0.sale`                                              |
| OR-16   | `[{ sku: '210', quantity: 1, sale: true }, { sku: '210', quantity: 1 }]` | ошибка `lines`                                                     |

Имя ключа - `sale` (решение 10 в `api-admin-super-sale.md`). Строгость к `null` - место, где схема может уронить заказ целиком: поле строки корзины заводится в общем `useCart.ts` (`L16`), и если общий код положит в строку `sale: null` вместо отсутствия ключа, заказ не пройдёт ни на одном сайте; это поймают e2e заказа всех сайтов из `L13` и `L16`. Число штук у строки с пометкой схема не ограничивает сверх OR-7: после таймера добавление того же товара увеличивает штуки по цене акции, как на Tilda (решение 12).

## Ошибки

Схема ничего не бросает при `safeParse`. Существование артикула на сайте, цену и сумму она не проверяет - это `POST /orders`.

## Отложенные правила

Отложено 24.09 вместе с полем-ловушкой; подробности и условие возврата - раздел "Отложенные правила" в `api-abuse.md`. ID `OR-15` не переиспользуется, поля `trap` в схеме нет.

- **OR-15.** [postponed] `trap` обрезается по краям, не строка или нет поля - пустая строка. Ошибки не бывает. Почему - поле-ловушку формы читает `POST /orders` (`api-abuse.md`), а схема не должна ни отбрасывать его, ни ронять заказ из-за его вида.
