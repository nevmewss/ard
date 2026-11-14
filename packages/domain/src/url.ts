type ParsedUrl = { hostname: string; searchParams: { get(name: string): string | null } }

// the domain package has no DOM or node types, but every consumer runs where URL exists
const UrlParser = (globalThis as unknown as { URL: new (value: string) => ParsedUrl }).URL

export function parseUrl(value: string): ParsedUrl | null {
  try {
    return new UrlParser(value)
  } catch {
    return null
  }
}
