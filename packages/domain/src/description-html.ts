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
