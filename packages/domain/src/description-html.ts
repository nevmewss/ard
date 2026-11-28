import sanitizeHtml from 'sanitize-html'

const options: sanitizeHtml.IOptions = {
  allowedTags: [
    'p',
    'br',
    'strong',
    'b',
    'em',
    'i',
    'u',
    's',
    'h2',
    'h3',
    'h4',
    'ul',
    'ol',
    'li',
    'blockquote',
    'hr',
    'a',
  ],
  allowedAttributes: { a: ['href', 'target', 'rel'] },
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  allowProtocolRelative: false,
  transformTags: {
    a: (tagName, { target, ...attribs }) => ({
      tagName,
      attribs: target === '_blank' ? { ...attribs, target } : attribs,
    }),
  },
}

export function cleanDescriptionHtml(html: string): string {
  return sanitizeHtml(html, options)
}

export const DESCRIPTION_PLACEHOLDERS = { oils: '{масла}', longevity: '{стойкость}' } as const

export function fillDescriptionPlaceholders(html: string, values: { oils: number; longevity: number }): string {
  return html
    .replaceAll(DESCRIPTION_PLACEHOLDERS.oils, String(values.oils))
    .replaceAll(DESCRIPTION_PLACEHOLDERS.longevity, String(values.longevity))
}

// lines a shower gel does not have: the notes of the perfume, the country and the oils (DH-SHORT-1)
const PERFUME_ONLY_LINE =
  /^(Початкові ноти|Середні ноти|Кінцеві ноти|Верхні ноти|Ноти серця|Базові ноти|Країна|Масла)/iu
const GROUP_LINE = /^Група аромату/iu

function lineText(html: string): string {
  return html
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function escapeText(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
}

// the description of a shower gel from the description of its perfume: the aroma group and "who it suits" stay,
// the notes, the country and the oils go, and a "Склад товару" block stands where they were (DH-SHORT-1 - DH-SHORT-3)
export function shortDescriptionHtml(html: string, composition: string): string {
  const block = composition === '' ? '' : `<p><strong>Склад товару:</strong> ${escapeText(composition)}</p>`
  let placed = block === ''
  const place = () => {
    if (placed) {
      return ''
    }
    placed = true
    return block
  }

  // paragraphs first, then lines inside a paragraph or the bare text split by <br>
  const withoutParagraphs = html.replace(/<p\b[^>]*>([\s\S]*?)<\/p>/giu, (paragraph, inner: string) => {
    const lines = inner.split(/<br\s*\/?>/iu)
    if (lines.length === 1) {
      const text = lineText(inner)
      if (PERFUME_ONLY_LINE.test(text)) {
        return place()
      }
      return GROUP_LINE.test(text) ? paragraph + place() : paragraph
    }
    const kept = keepLines(lines, place)
    return kept === '' ? '' : `<p>${kept}</p>`
  })
  if (/<p\b/iu.test(html)) {
    return withoutParagraphs.trim() + (placed ? '' : place())
  }
  const kept = keepLines(html.split(/<br\s*\/?>/iu), place)
  return kept + (placed ? '' : place())
}

function keepLines(lines: string[], place: () => string): string {
  const out: string[] = []
  let groupSeen = false
  for (const line of lines) {
    const text = lineText(line)
    if (PERFUME_ONLY_LINE.test(text)) {
      if (groupSeen) {
        const block = place()
        if (block) {
          out.push(block)
        }
      }
      continue
    }
    if (GROUP_LINE.test(text)) {
      groupSeen = true
    }
    out.push(line)
  }
  // empty lines left behind by the removed ones collapse to one break
  return out
    .join('<br />')
    .replace(/(<br \/>\s*){3,}/g, '<br /><br />')
    .replace(/^(\s*<br \/>)+|(<br \/>\s*)+$/g, '')
}
