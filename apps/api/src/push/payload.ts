import { randomBytes } from 'node:crypto'

export function newPushToken(): string {
  return randomBytes(32).toString('base64url')
}

export function pushText(body: string, siteTitle: string): string {
  return body.replaceAll('{site}', siteTitle)
}

export function buildPushPayload(input: {
  siteTitle: string
  body: string
  image: string | null
  origin: string
  token: string
}): string {
  return JSON.stringify({
    web_push: 8030,
    notification: {
      title: input.siteTitle,
      body: pushText(input.body, input.siteTitle),
      navigate: `${input.origin}/?push=${input.token}`,
      lang: 'uk',
      icon: `${input.origin}/icon-192.png`,
      ...(input.image && { image: `${input.origin}${input.image}` }),
    },
  })
}
