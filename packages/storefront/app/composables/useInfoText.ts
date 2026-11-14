const texts = new Map<string, string>()

export async function loadInfoText(slug: string): Promise<string> {
  const cached = texts.get(slug)
  if (cached !== undefined) {
    return cached
  }
  const text = await $fetch<string>(`/info/${slug}.html`, { responseType: 'text' })
  texts.set(slug, text)
  return text
}
