export const PHONE_MASK = '+38 (###) ###-##-##'

export function phoneDigits(input: string): string {
  const digits = input.replace(/\D/g, '')
  return digits.length > 10 && digits.startsWith('38') ? digits.slice(2) : digits
}

export function isValidPhone(digits: string): boolean {
  return /^0\d{9}$/.test(digits)
}
