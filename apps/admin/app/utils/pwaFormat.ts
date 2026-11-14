const KYIV_SECONDS = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Kyiv',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
})

function kyivParts(iso: string): Record<string, string> {
  return Object.fromEntries(KYIV_SECONDS.formatToParts(new Date(iso)).map(part => [part.type, part.value]))
}

// "13.11.2026 14:56:21", seconds because the client asked for them
export function formatKyivSeconds(iso: string): string {
  const part = kyivParts(iso)
  return `${part.day}.${part.month}.${part.year} ${part.hour}:${part.minute}:${part.second}`
}

export function kyivDateInput(iso: string): string {
  const part = kyivParts(iso)
  return `${part.year}-${part.month}-${part.day}`
}

export function kyivTimeInput(iso: string): string {
  const part = kyivParts(iso)
  return `${part.hour}:${part.minute}`
}

// "60,0%", a dash when nobody registered in the period
export function formatShare(percent: number | null): string {
  return percent === null ? '-' : `${percent.toFixed(1).replace('.', ',')}%`
}
