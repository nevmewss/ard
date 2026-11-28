import type { AdminAccountProblems } from '@limans/contracts/admin-accounts'

const texts = {
  login: {
    empty: 'Введите логин',
    format: 'Логин - латиница, цифры, дефис и подчёркивание',
    too_long: 'Логин не длиннее 32 символов',
    taken: 'Такой логин уже есть',
  },
  name: {
    empty: 'Введите имя',
    too_long: 'Имя не длиннее 60 символов',
  },
  password: {
    too_short: 'Пароль не короче 8 символов',
    too_long: 'Пароль не длиннее 200 символов',
  },
} as const

export function accountProblemTexts(problems: AdminAccountProblems) {
  return {
    login: problems.login && texts.login[problems.login],
    name: problems.name && texts.name[problems.name],
    password: problems.password && texts.password[problems.password],
  }
}
