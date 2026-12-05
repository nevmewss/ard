import { sql } from 'drizzle-orm'
import { sections } from './db/schema.ts'

// a section products can belong to: a combined section (`parts`) only shows the products of its parts
export const ownSection = () => sql`cardinality(${sections.parts}) = 0`
