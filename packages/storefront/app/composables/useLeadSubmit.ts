import type { LeadKind } from '@limans/domain/lead'

const TIMEOUT_MS = 25_000

export function useLeadSubmit(kind: LeadKind) {
  const attribution = useAttributionStore()
  const sending = ref(false)
  let attemptId = ''

  async function send(fields: { name?: string; phone: string; message: string }): Promise<boolean> {
    attemptId ||= crypto.randomUUID()
    sending.value = true
    try {
      await $fetch('/api/leads', {
        method: 'POST',
        body: { attemptId, kind, ...fields, pageUrl: location.href, attribution: attribution.forSend() },
        retry: 0,
        timeout: TIMEOUT_MS,
      })
      attemptId = ''
      return true
    } catch {
      return false
    } finally {
      sending.value = false
    }
  }

  return { sending: readonly(sending), send }
}
