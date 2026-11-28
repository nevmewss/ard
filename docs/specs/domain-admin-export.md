# Выгрузка заказов и заявок в Excel - чистые функции (`XP`)

Что из заказа и заявки попадает в ячейку, как называется файл, что пишется в журнал и как поиск разбирает строку запроса.

Решения. 28.09 (`#725054`, п.7) - клиент просит выгружать в Excel все заказы или за период из фильтра, в выгрузке ФИО и телефон. 01.10 - время везде по зоне браузера.

Тесты: `packages/domain/test/admin-export.test.ts` (XP-4, 01.10: двузначный статус и русский тип заявки)

## Интерфейс модуля

Импорт в тесте - `../src/admin-export.ts`.

```ts
export function exportPhone(stored: string): string

export type ExportLine = { sku: string; title: string; price: number; quantity: number }
export function orderLinesText(lines: ExportLine[]): string

export function exportFileName(input: { kind: 'orders' | 'leads'; site: string; from?: string; to?: string }): string

export type ExportJournalInput = {
  kind: 'orders' | 'leads'
  sites: string[] // slugs of the filter, [] - every site
  from?: string // YYYY-MM-DD
  to?: string
  status?: string
  leadKind?: string // leads only
  search: boolean // a search text was given
  rows: number
}
export function exportJournalAction(input: ExportJournalInput): string

export type SearchTerms = { orderNumber: string; phone: string | null }
export function searchTerms(query: string): SearchTerms | null
```

## Правила

- **XP-1.** `exportPhone` - десять цифр, как они лежат в базе, превращает в `+38` и эти десять цифр, без пробелов и скобок. Любую другую строку, и короче десяти цифр, и длиннее, и с не-цифрами, и пустую, отдаёт как пришла. Почему - в базе номер десять цифр с нулём впереди (AL-3, `domain-phone.md`); в таблице он идёт текстовой ячейкой, и `+380635818420` однозначен для мессенджера и звонка. Строка, которая не похожа на номер, не должна пропасть из выгрузки или превратиться в `+38` с мусором - это резервная копия, она показывает то, что лежит в базе.
- **XP-2.** `orderLinesText` - одна строка текста на позицию, `<sku> - <title> × <quantity> = <price × quantity> грн`, строки через `\n`, в порядке `lines`, без `\n` в конце. Пустой список - пустая строка. Почему - состав заказа идёт одной ячейкой (решение 01.10, см. `api-admin-orders.md` AD-15); сумма позиции нужна, чтобы по ячейке было видно, откуда итог; порядок позиций - как в заказе.
- **XP-3.** `exportFileName` - `<kind>_<site>_<период>.xlsx`. Период - `<from>_<to>`, когда заданы обе даты; `from-<from>`, когда задана только первая; `to-<to>`, когда только вторая; `all`, когда ни одной. `site` вставляется как есть. Почему - по имени файла в папке видно, что в нём; `all` вместо пустого места, чтобы имя не распадалось на `__`.
- **XP-4.** `exportJournalAction` - `Выгрузил заказы в Excel (<части>)` для `orders` и `Выгрузил заявки в Excel (<части>)` для `leads`. Части через `; ` в таком порядке. 1) сайты - слаги через `, ` в порядке `sites`, при пустом `sites` - `все сайты`. 2) период - `<from>..<to>`, или `с <from>`, или `по <to>`, или `весь период`. 3) `в опенкарте` или `не в опенкарте` для `orders` и `в Telegram` или `не в Telegram` для `leads` по `status` `forwarded` или `not_forwarded`, только если `status` задан; другое значение `status` - как пришло, без перевода. 4) `тип <подпись>`, только если `leadKind` задан: `footer` - `Вопрос внизу сайта`, `chat` - `Чат`, `director` - `Сообщение директору`, `replace` - `Замена аромата`, `callback` - `Обратная связь`, `review` - `Отзыв`; другое значение - как пришло. 5) `есть поиск`, только если `search` - `true`; сам текст поиска в запись не попадает. 6) `строк: <rows>`, всегда последней. Почему - запись журнала читает человек, и слова совпадают с подписями колонок и фильтров выгрузки (AD-13, 01.10); запись журнала должна ответить, что именно ушло и сколько; текст поиска - это номер телефона клиента, а журнал не место для него.
- **XP-5.** `searchTerms` обрезает пробелы по краям. Пустую строку отдаёт как `null`. Иначе `orderNumber` - обрезанная строка как есть, а `phone` - цифры строки, только если в строке одни цифры и знаки маски (пробел, `+`, `(`, `)`, `-`); из цифр, когда их больше десяти и они начинаются с `38`, убираются первые две; результат, в котором меньше четырёх цифр, - `null`. Для любой другой строки `phone` - `null`. Почему - один ввод ищет и по номеру заказа, и по телефону; номер заказа шлюза бывает и `GW-17`, и просто числом (`47998`), и тогда ищутся оба; три цифры совпали бы с половиной базы, а `GW-17` не телефон, хоть в нём и есть цифры.

## Примеры

| Правило | Вход                                                                                                                                  | Итог                                                                                              |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| XP-1    | `exportPhone('0635818420')`                                                                                                           | `'+380635818420'`                                                                                 |
| XP-1    | `exportPhone('635818420')`                                                                                                            | `'635818420'`                                                                                     |
| XP-1    | `exportPhone('06358184201')`                                                                                                          | `'06358184201'`                                                                                   |
| XP-1    | `exportPhone('063581842a')`                                                                                                           | `'063581842a'`                                                                                    |
| XP-1    | `exportPhone('')`                                                                                                                     | `''`                                                                                              |
| XP-2    | одна позиция `{ sku: 'A1', title: 'Парфуми', price: 120, quantity: 3 }`                                                               | `'A1 - Парфуми × 3 = 360 грн'`                                                                    |
| XP-2    | две позиции: `A1`, `Парфуми`, цена 100, 1 шт.; `PREMIUM-SET`, `Набір`, цена 116, 1 шт.                                                | `'A1 - Парфуми × 1 = 100 грн\nPREMIUM-SET - Набір × 1 = 116 грн'`                                 |
| XP-2    | две позиции в порядке `B2`, `A1`                                                                                                      | порядок `B2`, `A1` не меняется                                                                    |
| XP-2    | `[]`                                                                                                                                  | `''`                                                                                              |
| XP-3    | `{ kind: 'orders', site: 'alpha', from: '2026-09-01', to: '2026-09-30' }`                                                             | `'orders_alpha_2026-09-01_2026-09-30.xlsx'`                                                       |
| XP-3    | `{ kind: 'leads', site: 'all', from: '2026-09-01' }`                                                                                  | `'leads_all_from-2026-09-01.xlsx'`                                                                |
| XP-3    | `{ kind: 'orders', site: 'alpha', to: '2026-09-30' }`                                                                                 | `'orders_alpha_to-2026-09-30.xlsx'`                                                               |
| XP-3    | `{ kind: 'orders', site: 'selected' }`                                                                                                | `'orders_selected_all.xlsx'`                                                                      |
| XP-4    | `{ kind: 'orders', sites: ['alpha', 'beta'], from: '2026-09-01', to: '2026-09-30', status: 'not_forwarded', search: false, rows: 3 }` | `'Выгрузил заказы в Excel (alpha, beta; 2026-09-01..2026-09-30; не в опенкарте; строк: 3)'`       |
| XP-4    | `{ kind: 'leads', sites: [], leadKind: 'chat', search: true, rows: 0 }`                                                               | `'Выгрузил заявки в Excel (все сайты; весь период; тип Чат; есть поиск; строк: 0)'`               |
| XP-4    | `{ kind: 'orders', sites: ['alpha'], from: '2026-09-01', search: false, rows: 1 }`                                                    | `'Выгрузил заказы в Excel (alpha; с 2026-09-01; строк: 1)'`                                       |
| XP-4    | `{ kind: 'orders', sites: ['alpha'], to: '2026-09-30', search: false, rows: 2 }`                                                      | `'Выгрузил заказы в Excel (alpha; по 2026-09-30; строк: 2)'`                                      |
| XP-4    | `{ kind: 'orders', sites: ['alpha'], status: 'forwarded', search: false, rows: 1 }`                                                   | `'Выгрузил заказы в Excel (alpha; весь период; в опенкарте; строк: 1)'`                           |
| XP-4    | `{ kind: 'leads', sites: ['alpha'], status: 'not_forwarded', leadKind: 'footer', search: false, rows: 2 }`                            | `'Выгрузил заявки в Excel (alpha; весь период; не в Telegram; тип Вопрос внизу сайта; строк: 2)'` |
| XP-4    | `{ kind: 'leads', sites: ['alpha'], status: 'forwarded', leadKind: 'director', search: false, rows: 1 }`                              | `'Выгрузил заявки в Excel (alpha; весь период; в Telegram; тип Сообщение директору; строк: 1)'`   |
| XP-4    | `{ kind: 'leads', sites: ['alpha'], leadKind: 'replace', search: false, rows: 1 }`                                                    | `'Выгрузил заявки в Excel (alpha; весь период; тип Замена аромата; строк: 1)'`                    |
| XP-4    | `{ kind: 'leads', sites: ['alpha'], leadKind: 'callback', search: false, rows: 1 }`                                                   | `'Выгрузил заявки в Excel (alpha; весь период; тип Обратная связь; строк: 1)'`                    |
| XP-4    | `{ kind: 'leads', sites: ['alpha'], leadKind: 'review', search: false, rows: 1 }`                                                     | `'Выгрузил заявки в Excel (alpha; весь период; тип Отзыв; строк: 1)'`                             |
| XP-5    | `searchTerms('   ')`                                                                                                                  | `null`                                                                                            |
| XP-5    | `searchTerms(' GW-17 ')`                                                                                                              | `{ orderNumber: 'GW-17', phone: null }`                                                           |
| XP-5    | `searchTerms('4799')`                                                                                                                 | `{ orderNumber: '4799', phone: '4799' }`                                                          |
| XP-5    | `searchTerms('+38 (063) 581-84-20')`                                                                                                  | `{ orderNumber: '+38 (063) 581-84-20', phone: '0635818420' }`                                     |
| XP-5    | `searchTerms('380635818420')`                                                                                                         | `{ orderNumber: '380635818420', phone: '0635818420' }`                                            |
| XP-5    | `searchTerms('(063) 581')`                                                                                                            | `{ orderNumber: '(063) 581', phone: '063581' }`                                                   |
| XP-5    | `searchTerms('063')`                                                                                                                  | `{ orderNumber: '063', phone: null }`                                                             |
| XP-5    | `searchTerms('GW-1234')`                                                                                                              | `{ orderNumber: 'GW-1234', phone: null }`                                                         |
| XP-5    | `searchTerms('38063581')`                                                                                                             | `{ orderNumber: '38063581', phone: '38063581' }`                                                  |

## Ошибки

Функции не бросают. Что `site` в `exportFileName` - известный слаг, а `from` и `to` - верные даты, функции не проверяют, это делает маршрут (`api-admin-orders.md`).
