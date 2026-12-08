import { pushGiftGroups } from '@limans/domain/push-offer'

/** The push bottles by volume, smallest first, none without them: [5, 5, 100] gives [[5, 2], [100, 1]]. */
export function pushGiftGroupsOf(gifts: readonly number[] | null): [volumeMl: number, count: number][] {
  return gifts ? pushGiftGroups(gifts) : []
}

// 1 флакон, 2 флакони, 5 флаконів, 21 флакон
function bottles(count: number): string {
  const ten = count % 10
  const hundred = count % 100
  if (ten === 1 && hundred !== 11) {
    return 'флакон'
  }
  return ten >= 2 && ten <= 4 && (hundred < 12 || hundred > 14) ? 'флакони' : 'флаконів'
}

/**
 * The text of the gift window: one bottle keeps the old wording, several are listed by volume,
 * [5, 5, 100] gives "2 флакони 5 мл і флакон 100 мл за 1 грн кожен - ваші подарунки до замовлення".
 */
export function pushGiftWindowText(gifts: readonly number[]): string {
  const groups = pushGiftGroups(gifts)
  if (gifts.length === 1) {
    return `Флакон ${gifts[0]} мл за 1 грн - ваш подарунок до замовлення`
  }
  const parts = groups.map(([volume, count]) =>
    count === 1 ? `флакон ${volume} мл` : `${count} ${bottles(count)} ${volume} мл`
  )
  const listed = parts.length === 1 ? parts[0]! : `${parts.slice(0, -1).join(', ')} і ${parts.at(-1)}`
  return `${listed.charAt(0).toUpperCase()}${listed.slice(1)} за 1 грн кожен - ваші подарунки до замовлення`
}
