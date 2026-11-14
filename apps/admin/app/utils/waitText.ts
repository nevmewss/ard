export function waitText(retryAfter: string | null | undefined): string {
  const minutes = Math.max(1, Math.ceil(Number(retryAfter || 60) / 60))
  return `Слишком много попыток. Попробуйте через ${plural(minutes, 'минуту', 'минуты', 'минут')}`
}
