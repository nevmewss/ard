# Аккаунты админки, `/admin/accounts`, `POST /admin/me/password` (`AA`)

Экран "Аккаунты" для владельцев - список, новый аккаунт, имя, роль (владелец, менеджер, байер), отключение, пароль другому. И смена своего пароля для всех. Вход и сессии - `api-admin-auth.md`, правила полей - `domain-admin-account.md`.

Решения. 25.09 - два уровня, владельцы видят "Аккаунты", остальные нет; отключённый аккаунт не входит, его записи в журнале остаются; забытый пароль ставит владелец в списке. 28.09 - себе владелец может только поменять имя, снять с себя владельца или отключить себя нельзя. 29.09 - свой пароль меняет каждый, и менеджер тоже, с вводом текущего; новый пароль закрывает остальные входы этого аккаунта, при смене своего - кроме текущего.

Тесты: `apps/api/test/admin-accounts.test.ts`

## Интерфейс модуля

```ts
type AccountRow = { login: string; name: string; isOwner: boolean; isActive: boolean; isBuyer?: true } // isBuyer is present only for a buyer
type Problems = {
  login?: 'empty' | 'format' | 'too_long' | 'taken'
  name?: 'empty' | 'too_long'
  password?: 'too_short' | 'too_long'
}

GET /admin/accounts
// 200
{ accounts: AccountRow[] } // in creation order, disabled ones included

POST /admin/accounts
{ login: string, name: string, password: string, isOwner: boolean, isBuyer?: boolean }
// 201
{ account: AccountRow }
// 422
{ error: 'invalid_account', problems: Problems }

PATCH /admin/accounts/:login
{ name?: string, isOwner?: boolean, isBuyer?: boolean, isActive?: boolean } // at least one field
// 200
{ account: AccountRow }

PUT /admin/accounts/:login/password
{ password: string }
// 204

POST /admin/me/password
{ currentPassword: string, newPassword: string }
// 204

// errors of these routes
400 { error: 'invalid_request' } // body not JSON, wrong types, no fields in PATCH, isOwner and isBuyer both true
401 { error: 'unauthorized' } // no live session, as AU-6
403 { error: 'owners_only' } // a manager on /admin/accounts
403 { error: 'buyers_pixels_only' } // a buyer on any /admin/accounts route and on POST /admin/me/password, buyer-role.md rule 11
403 { error: 'not_for_self' } // an owner changes his own isOwner, isBuyer, isActive or password through /admin/accounts
404 { error: 'account_not_found' }
422 { error: 'invalid_account', problems: Problems }
422 { error: 'wrong_current_password' }
429 { error: 'too_many_attempts' } // POST /admin/me/password, AA-12, with Retry-After
500 { error: 'client_ip_missing' } // POST /admin/me/password without X-Client-IP, as AU-5
```

`:login` в адресе сравнивается после `normalizeLogin`. Импорт в тесте, заведение аккаунтов, куки и таблицы - как в `api-admin-auth.md`, раздел "Интерфейс модуля": `app` из `../src/app.ts`, `createAccount` из `../src/admin/accounts.ts`, `db` и схема. Сессию для запроса тест получает входом `POST /admin/login` со своим `X-Client-IP`, тот же адрес шлёт и в `POST /admin/me/password`. Каждый тест заводит свои аккаунты со своими логинами, счётчик попыток общий с входом и живёт в памяти процесса, как в `api-admin-auth.md`.

## Правила

- **AA-1.** Все адреса `/admin/accounts` - только для владельца. Менеджер получает 403 `owners_only`, без сессии - 401 `unauthorized`, ничего не меняется. Эти две проверки идут раньше всех остальных - раньше тела, поиска аккаунта и полей. Почему - управление аккаунтами только у владельцев (решение 25.09).
- **AA-2.** `GET /admin/accounts` - все аккаунты в порядке создания, с отключёнными, поля `AccountRow`. Хеша пароля и `id` в ответе нет. Почему - владелец видит, кого включить обратно; хеш наружу не уходит.
- **AA-3.** `POST /admin/accounts` заводит аккаунт через `createAccount` из `api-admin-auth.md` (AU-11). Успех - 201 с новой строкой, проблемы полей - 422 `invalid_account` со всеми проблемами сразу. Почему - та же проверка, что у команды на сервере, форма подсвечивает все поля за раз.
- **AA-4.** `PATCH` меняет только переданные поля. Имя обрезается по краям и проверяется `nameProblem`, проблема - 422 `invalid_account` с `problems.name`, ничего не меняется. Ответ - строка после изменения. Почему - переименование не должно задевать владельца и включённость, и наоборот.
- **AA-5.** Владелец не может через `PATCH` поменять себе `isOwner` или `isActive` - 403 `not_for_self`, даже если значение то же. Своё имя - может. Почему - иначе последний владелец снимает себя или отключает себя, и управлять аккаунтами становится некому (решение 28.09).
- **AA-6.** `isActive: false` - аккаунт не входит (AU-2), все его сессии удалены и на любом адресе админки получают 401. `isActive: true` - снова входит со старым паролем, но сессии, закрытые отключением, не оживают. Почему - отключённый аккаунт вылетает сразу, а не через 30 дней (решение 29.09); сессия на потерянном телефоне не должна заработать, когда владелец включит аккаунт обратно.
- **AA-7.** `isOwner` меняет доступ сразу - снятый владелец на следующем запросе к `/admin/accounts` получает 403 `owners_only`, `GET /admin/me` показывает новый `isOwner`. Почему - права берутся из базы на каждый запрос, а не из того, что было при входе.
- **AA-8.** `PUT /admin/accounts/:login/password` ставит другому аккаунту новый пароль без старого. Пароль проверяется `passwordProblem`, проблема - 422 `invalid_account` с `problems.password`. После успеха входит только новый пароль, а все сессии этого аккаунта закрыты. Себе этим адресом пароль не поставить - 403 `not_for_self`. Почему - забытый пароль ставит владелец (решение 25.09); кто знал старый пароль, вылетает сразу (решение 29.09); свой пароль без текущего по украденной сессии не поменять.
- **AA-9.** `POST /admin/me/password` - любой аккаунт с живой сессией. Текущий пароль неверный - 422 `wrong_current_password`, ничего не меняется. Новый проверяется `passwordProblem`, проблема - 422 `invalid_account` с `problems.password`. После успеха входит только новый пароль, все сессии аккаунта, кроме той, с которой пришёл запрос, закрыты. Почему - свой пароль меняет каждый (решение 29.09); ввод текущего не даёт сменить пароль по забытой открытой вкладке; текущее устройство не выкидывает человека, который только что сменил пароль.
- **AA-10.** Неизвестный `:login` - 404 `account_not_found`. `:login` с другим регистром и пробелами по краям находит аккаунт. Почему - адрес собирает экран из логина строки, но руками его набирают как угодно.
- **AA-11.** На всех адресах тело не JSON, поле не того типа или без обязательного поля, `PATCH` без единого поля - 400 `invalid_request`. Лишние поля не ошибка и ничего не меняют. Почему - кривой запрос - ошибка экрана; лишнее поле вроде `login` в `PATCH` не должно переименовать логин.

- **AA-12.** Неверный текущий пароль в `POST /admin/me/password` считается неверной попыткой входа этого логина и этого `X-Client-IP` по AU-4. После 10 неверных попыток за 15 минут и смена пароля, и вход отвечают 429 `too_many_attempts` с `Retry-After`, даже с верным текущим паролем. Текущий пароль проверяется раньше нового: неверный текущий - 422 `wrong_current_password` и попытка, даже если новый тоже не подходит. Без `X-Client-IP` - 500 `client_ip_missing`. `PUT /admin/accounts/:login/password` владельца счётчик не трогает - там нет текущего пароля. Почему - иначе по украденной сессии текущий пароль подбирают без предела, а угаданный меняет пароль и выкидывает хозяина со всех устройств; пауза та же, что у входа (решение 29.09).
- **AA-13.** Роль "Байер" (`buyer-role.md`, правила 8 и 11). У аккаунта три роли - владелец (`isOwner`), менеджер (ни `isOwner`, ни `isBuyer`), байер (`isBuyer`). `POST` без `isBuyer` создаёт не байера, с `isBuyer: true` и `isOwner: false` - байера; `isOwner` и `isBuyer` вместе `true` - 400 `invalid_request`, аккаунт не создаётся. `PATCH` с `isBuyer` меняет роль, итог по `isOwner` и `isBuyer` после правки (переданное поле или прежнее значение) обоих `true` не бывает - 400 `invalid_request`, ничего не меняется. Себе владелец `isBuyer`, как `isOwner`, менять не может - 403 `not_for_self`. Смена роли пишется в журнал одной записью на смену: "Сделал байером <имя>", "Снял байера у <имя>", вместе со "Сделал владельцем" или "Снял владельца у", когда меняются оба признака. Строка списка и `GET /admin/me` несут `isBuyer: true` только у байера, у остальных поля нет. Байеру закрыты все адреса `/admin/accounts` и `POST /admin/me/password` с 403 `buyers_pixels_only` (запрет по умолчанию, `buyer-role.md` правило 11); `GET /admin/me` и выход ему открыты. Почему - байеру нужны только пиксели, остальное ему не показывают, а смену его пароля делает владелец (`PUT /admin/accounts/:login/password`); пара `isOwner` и `isBuyer` в базе защищена ограничением `admin_accounts_buyer_not_owner` (миграция `0059_admin_buyer.sql`).

## Примеры

| Правило | Данные                                                                          | Запрос                                                                                                                                                                                   | Итог                                                                                                               |
| ------- | ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| AA-1    | менеджер `mgr` вошёл                                                            | `POST /admin/accounts` `{ login: 'boss2', name: 'X', password: 'boss2-pass', isOwner: true }`                                                                                            | 403 `owners_only`, аккаунта `boss2` нет                                                                            |
| AA-1    | владелец `own`, менеджер `mgr` вошёл                                            | `PUT /admin/accounts/own/password` `{ password: 'mgr-owns-it' }`                                                                                                                         | 403, `own` входит старым паролем                                                                                   |
| AA-1    | менеджер `mgr` вошёл, есть аккаунт `olga`                                       | `PATCH /admin/accounts/olga` `{ isActive: false }`                                                                                                                                       | 403, `olga` включена                                                                                               |
| AA-1    | -                                                                               | `GET /admin/accounts` без куки                                                                                                                                                           | 401 `unauthorized`                                                                                                 |
| AA-1    | менеджер `mgr` вошёл                                                            | `PATCH /admin/accounts/ghost` `{ name: 'X' }`                                                                                                                                            | 403 `owners_only`, а не 404                                                                                        |
| AA-2    | сначала отключённый менеджер `zoe`, потом владелец `ann`, `ann` вошёл           | `GET /admin/accounts`                                                                                                                                                                    | `zoe` с `isActive: false`, потом `ann`; у строк ровно поля `login`, `name`, `isOwner`, `isActive`                  |
| AA-3    | владелец `own` вошёл                                                            | `POST` `{ login: ' Nina ', name: 'Нина', password: 'nina-pass-1', isOwner: true }`                                                                                                       | 201, `account` `{ login: 'nina', name: 'Нина', isOwner: true, isActive: true }`, `nina` входит с `nina-pass-1`     |
| AA-3    | владелец `own` вошёл, есть `nina`                                               | `POST` `{ login: 'NINA', name: '', password: 'short', isOwner: false }`                                                                                                                  | 422, `problems` `{ login: 'taken', name: 'empty', password: 'too_short' }`                                         |
| AA-4    | владелец `own` вошёл, отключённый владелец `own2` с именем `Олег`               | `PATCH /admin/accounts/own2` `{ name: '  Олег Петрович ' }`                                                                                                                              | 200, `name` `'Олег Петрович'`, `isOwner: true`, `isActive: false`                                                  |
| AA-4    | то же                                                                           | `PATCH /admin/accounts/own2` `{ name: '  ' }`                                                                                                                                            | 422, `problems.name` `'empty'`, имя `Олег`                                                                         |
| AA-5    | владелец `own` вошёл                                                            | `PATCH /admin/accounts/OWN` `{ isOwner: false }`                                                                                                                                         | 403 `not_for_self`, `own` владелец                                                                                 |
| AA-5    | владелец `own` вошёл                                                            | `PATCH /admin/accounts/own` `{ isActive: true }`                                                                                                                                         | 403 `not_for_self`                                                                                                 |
| AA-5    | владелец `own` вошёл                                                            | `PATCH /admin/accounts/own` `{ name: 'Сергей' }`                                                                                                                                         | 200, имя `Сергей`                                                                                                  |
| AA-6    | владельцы `own` и `own2` вошли, менеджер `kate` вошла                           | `own` делает `PATCH /admin/accounts/own2` `{ isActive: false }`, потом `own2` своей сессией `GET /admin/accounts`                                                                        | 200; `own2` - 401, вход `own2` - 401; сессии `kate` и `own` - 200                                                  |
| AA-6    | владелец `own` вошёл, менеджер `mgr` вошёл                                      | `own` делает `PATCH /admin/accounts/mgr` `{ isActive: false }`, потом `{ isActive: true }`, потом `GET /admin/me` сессией `mgr`, открытой до отключения, потом вход `mgr` старым паролем | старая сессия - 401; вход - 200                                                                                    |
| AA-7    | два владельца `own` и `own2`, `own2` вошёл                                      | `own` снимает владельца с `own2`, потом `own2` делает `GET /admin/accounts` и `GET /admin/me`                                                                                            | 403 `owners_only`; `me` - `isOwner: false`                                                                         |
| AA-8    | владелец `own`, менеджер `mgr` вошёл на двух устройствах, менеджер `kate` вошла | `PUT /admin/accounts/mgr/password` `{ password: 'new-mgr-pass' }`                                                                                                                        | 204; обе сессии `mgr` - 401; сессия `kate` и сессия `own` - 200; вход `mgr` со старым паролем - 401, с новым - 200 |
| AA-8    | то же                                                                           | `PUT /admin/accounts/mgr/password` `{ password: 'short' }`                                                                                                                               | 422, `problems.password` `'too_short'`, старый пароль входит                                                       |
| AA-8    | владелец `own` вошёл                                                            | `PUT /admin/accounts/OWN/password` `{ password: 'new-own-pass' }`                                                                                                                        | 403 `not_for_self`, старый пароль входит                                                                           |
| AA-9    | менеджер `mgr` вошёл на устройствах A и B, менеджер `kate` вошла                | с A `POST /admin/me/password` `{ currentPassword: <верный>, newPassword: 'mgr-new-pass' }`                                                                                               | 204; A - `GET /admin/me` 200, B - 401, сессия `kate` - 200; вход со старым - 401, с новым - 200                    |
| AA-9    | менеджер `mgr` вошёл                                                            | `{ currentPassword: 'wrong-pass-1', newPassword: 'mgr-new-pass' }`                                                                                                                       | 422 `wrong_current_password`, старый пароль входит                                                                 |
| AA-9    | менеджер `mgr` вошёл                                                            | `{ currentPassword: <верный>, newPassword: 'short' }`                                                                                                                                    | 422, `problems.password` `'too_short'`                                                                             |
| AA-9    | -                                                                               | `POST /admin/me/password` без куки                                                                                                                                                       | 401                                                                                                                |
| AA-10   | владелец `own`, менеджер `mgr` с именем `Влад`                                  | `PATCH /admin/accounts/%20MGR%20` `{ name: 'Владислав' }`                                                                                                                                | 200, имя `Владислав`                                                                                               |
| AA-10   | владелец `own` вошёл                                                            | `PATCH /admin/accounts/ghost` `{ name: 'X' }`                                                                                                                                            | 404 `account_not_found`                                                                                            |
| AA-11   | владелец `own`, менеджер `mgr`                                                  | `PATCH /admin/accounts/mgr` `{}`                                                                                                                                                         | 400 `invalid_request`                                                                                              |
| AA-11   | то же                                                                           | `PATCH /admin/accounts/mgr` `{ isActive: 'no' }`                                                                                                                                         | 400, `mgr` включён                                                                                                 |
| AA-11   | то же                                                                           | `PATCH /admin/accounts/mgr` `{ name: 'Влад', login: 'hacker' }`                                                                                                                          | 200, логин `mgr`                                                                                                   |
| AA-11   | владелец `own` вошёл                                                            | `POST /admin/accounts` с телом `'not json'`                                                                                                                                              | 400 `invalid_request`                                                                                              |
| AA-11   | владелец `own` вошёл, менеджер `mgr`                                            | `PUT /admin/accounts/mgr/password` `{ password: 12345678 }`                                                                                                                              | 400, старый пароль `mgr` входит                                                                                    |
| AA-11   | владелец `own` вошёл                                                            | `POST /admin/accounts` `{ login: 'nina', name: 'Нина', password: 'nina-pass-1' }` без `isOwner`                                                                                          | 400, аккаунта `nina` нет                                                                                           |
| AA-12   | менеджер `mgr` вошёл с `10.6.0.1`                                               | 10 раз `POST /admin/me/password` с неверным текущим с `10.6.0.1`, потом с верным текущим с `10.6.0.3`                                                                                    | 429 `too_many_attempts` с `Retry-After`, пароль прежний                                                            |
| AA-12   | менеджер `mgr` вошёл с `10.6.0.1`, менеджер `kate`                              | после тех же 10 неверных смен вход `kate` верным паролем с `10.6.0.1`                                                                                                                    | 429, счётчик адреса общий с входом                                                                                 |
| AA-12   | менеджер `mgr` вошёл                                                            | 40 одновременных `POST /admin/me/password` с неверным текущим с одного адреса                                                                                                            | ровно 10 ответов 422 `wrong_current_password`, 30 ответов 429                                                      |
| AA-12   | то же                                                                           | после тех же 10 неверных вход `mgr` верным паролем с `10.6.0.2`                                                                                                                          | 429, счётчик логина общий с входом                                                                                 |
| AA-12   | менеджер `mgr` вошёл                                                            | `POST /admin/me/password` с верным текущим без `X-Client-IP`                                                                                                                             | 500 `client_ip_missing`, пароль прежний                                                                            |
| AA-12   | менеджер `mgr` вошёл                                                            | `{ currentPassword: 'wrong-pass-1', newPassword: 'short' }`                                                                                                                              | 422 `wrong_current_password`                                                                                       |

## Проверка руками

- Менеджер не видит в меню "Аккаунты" и "Журнал", прямая ссылка `/accounts` ведёт в товары.
- Окно "Сменить пароль" (кнопка с именем и шестерёнкой внизу меню) с разными "новый" и "новый ещё раз" не отправляет запрос и пишет "Пароли не совпадают". То же в окне "Новый пароль" у владельца.
- Окно "Сменить пароль" на неверный текущий пишет под полем "Неверный текущий пароль", на 429 - "Слишком много попыток. Попробуйте через N минут" по `Retry-After`, как экран входа.
- Отключение аккаунта спрашивает своим окном "Отключить аккаунт <имя>?" с красной "Отключить" и "Отмена", "Отмена" ничего не меняет.
- Свой аккаунт в списке - только "Изменить имя", без "Сменить пароль" и "Отключить", роль своя видна текстом, а не выбором.
- В списке у чужого аккаунта роль - выбор "Владелец / Менеджер / Байер", смена сохраняется сразу с сообщением "Роль изменена"; в окне "Новый аккаунт" тот же выбор вместо галочки "Владелец", по умолчанию "Менеджер".

## Ошибки

Маршруты не бросают наружу, сбой базы - 500 без хешей и токенов в теле. Запись в журнал - `api-admin-journal.md`, здесь её нет. Защиты от одновременной правки нет - остаётся последняя правка (решение 25.09).
