import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { db } from '../src/db/client.ts'

await migrate(db, { migrationsFolder: 'drizzle' })
await db.$client.end()
