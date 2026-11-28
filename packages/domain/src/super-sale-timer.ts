export type SaleWindow = { endsAt: number; fresh: boolean }

export function openSaleWindow(stored: number | null, now: number, minutes: number): SaleWindow {
  if (stored !== null && stored > now) {
    return { endsAt: stored, fresh: false }
  }
  return { endsAt: now + minutes * 60000, fresh: true }
}

export function saleSecondsLeft(endsAt: number, now: number): number {
  return Math.max(0, Math.ceil((endsAt - now) / 1000))
}

export function isSaleRunning(endsAt: number, now: number): boolean {
  return endsAt > now
}
