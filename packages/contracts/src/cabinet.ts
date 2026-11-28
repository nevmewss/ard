import type { CabinetPlates, CabinetTotalRow, GiftVolume, StatusGroup } from '@limans/domain/cabinet'

export type CabinetError =
  | { error: 'wrong_code' }
  | { error: 'try_later' }
  | { error: 'invalid_request' }
  | { error: 'unauthorized' }
  | { error: 'cabinet_unavailable' }
  | { error: 'game_unavailable' }
  | { error: 'X-Site header is missing' }
  | { error: `Unknown site ${string}` }
  | { error: 'client_ip_missing' }

export type CabinetOk = { ok: true }

export type CabinetLine = {
  sku: string
  title: string
  quantity: number
  price: number
  volumeMl: number | null
  image: string | null
}

export type CabinetOrder = {
  number: string
  source: string
  date: string
  total: number
  statusId: number
  statusGroup: StatusGroup
  isFinal: boolean
  paymentCode: string
  isPaid: boolean
  fopDiscount: number
  /** Our FOP discount to show under "Знижка при оплаті на ФОП" and take off the total, 0 when there is none. */
  shownFopDiscount: number
  lines: CabinetLine[]
  /** OpenCart total rows under the lines, classified; empty when OpenCart sent none. */
  totals: CabinetTotalRow[]
  /** First and last name of the buyer, "" when OpenCart has none. */
  buyerName: string
  /** Nova Poshta waybill, "" until there is one. */
  ttn: string
}

export type CabinetWin = { month: string; volumeMl: GiftVolume; used: boolean }

export type CabinetMeResponse = {
  phone: string
  /** Name of the buyer from the newest order that has one, "" when none has. */
  name: string
  orders: CabinetOrder[]
  currentNumber: string | null
  plates: CabinetPlates
  averageCheck: number | null
  giftVolumeMl: GiftVolume | null
  game: { available: boolean; win: CabinetWin | null }
}

export type CabinetPlayResponse = { win: CabinetWin }

export type CabinetGiftResponse = { phone: string; volumeMl: GiftVolume | null }

/** statusGroup is null when the order is unknown or OpenCart did not answer; the page keeps what it showed. */
export type CabinetStatusResponse = { statusGroup: StatusGroup | null }

export type CabinetConfirmationResponse =
  | { state: 'order'; order: CabinetOrder }
  | { state: 'already_confirmed'; order: CabinetOrder }
  | { state: 'dead' }
  | { state: 'down' }

export type CabinetConfirmResponse = { state: 'confirmed'; order: CabinetOrder } | { state: 'dead' } | { state: 'down' }
