export const CERTIFICATE_ENTRY_DELAY_MS = 7000
export const CERTIFICATE_RETRY_DELAY_MS = 60_000
export const CERTIFICATE_MAX_REFUSALS = 2

const STORAGE_KEY = 'certificate'

function read(): Record<string, unknown> | null {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    return typeof saved === 'object' && saved !== null ? (saved as Record<string, unknown>) : null
  } catch {
    return null
  }
}

export function startCertificate() {
  const certificate = useCertificateStore()
  if (useSiteConfig().certificate) {
    certificate.inCart = read()?.inCart === true
    certificate.taken = certificate.inCart
  }
  certificate.ready = true
}

export function useCertificate() {
  const certificate = useCertificateStore()

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ inCart: certificate.inCart }))
    } catch {
      return
    }
  }

  function take() {
    certificate.taken = true
    certificate.inCart = true
    save()
  }

  function refuse() {
    certificate.refusals += 1
    certificate.refusedAt = Date.now()
  }

  function remove() {
    certificate.inCart = false
    save()
  }

  return { take, refuse, remove }
}
