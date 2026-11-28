import { drizzle } from 'drizzle-orm/node-postgres'
import { env } from '../env.ts'

export const db = drizzle(env.DATABASE_URL)

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]
