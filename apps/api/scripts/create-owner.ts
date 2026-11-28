import { text } from 'node:stream/consumers'
import { createAccount } from '../src/admin/accounts.ts'

const [login, name] = process.argv.slice(2)
if (!login || !name) {
  console.error('Usage: printf %s "$PASSWORD" | node scripts/create-owner.ts <login> <name>')
  process.exit(1)
}

if (process.stdin.isTTY) {
  console.error('The password is read from a pipe, not typed here: printf %s "$PASSWORD" | ...')
  process.exit(1)
}

const password = (await text(process.stdin)).replace(/\r?\n$/, '')
const result = await createAccount({ login, name, password, isOwner: true })
if (!result.ok) {
  console.error('Owner not created:', result.problems)
  process.exit(1)
}
console.log(`Owner ${result.account.login} created`)
process.exit(0)
