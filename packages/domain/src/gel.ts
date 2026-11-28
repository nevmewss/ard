import { volumeFromSku } from './volume.ts'

// a shower gel is told by its SKU alone (GEL-4): G<number> is 250 ml, G0<number> is 30 ml
export const GEL_SECTION_OF_VOLUME: Readonly<Record<number, string>> = { 250: 'gel250', 30: 'gel30' }
export const GEL_KIND = 'Гель для душу'

export function isGelSku(sku: string): boolean {
  const volume = volumeFromSku(sku.trim())
  return volume !== null && volume in GEL_SECTION_OF_VOLUME
}

// the title of a gel: the first word says it is a gel and the volume is the one of its SKU (GEL-5)
export function gelTitle(title: string, volume: number): string {
  let text = title.replace(/\s+/g, ' ').trim()
  text = text.replace(/^(Парфуми|Парфум|Пробник)(?=\s|$)/u, GEL_KIND)
  if (!text.startsWith(GEL_KIND)) {
    text = `${GEL_KIND} ${text}`.trim()
  }
  const volumes = [...text.matchAll(/(\d+)\s*мл(?![\p{L}\d])/gu)]
  const last = volumes.at(-1)
  if (last?.index === undefined) {
    return `${text} ${volume} мл`
  }
  return `${text.slice(0, last.index)}${volume} мл${text.slice(last.index + last[0].length)}`
}

// section and title a product with a gel SKU takes whatever was typed, null for any other SKU
export function gelCard(sku: string, title: string): { section: string; title: string } | null {
  const volume = volumeFromSku(sku.trim())
  const section = volume === null ? undefined : GEL_SECTION_OF_VOLUME[volume]
  return section === undefined || volume === null ? null : { section, title: gelTitle(title, volume) }
}
