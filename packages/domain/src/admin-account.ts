export const PASSWORD_MIN_LENGTH = 8
export const PASSWORD_MAX_LENGTH = 200
export const LOGIN_MAX_LENGTH = 32
export const NAME_MAX_LENGTH = 60

const LOGIN_PATTERN = /^[a-z0-9_-]+$/

function length(value: string): number {
  return [...value].length
}

export function normalizeLogin(input: string): string {
  return input.trim().toLowerCase()
}

export function loginProblem(input: string): 'empty' | 'format' | 'too_long' | null {
  const login = normalizeLogin(input)
  if (!login) {
    return 'empty'
  }
  if (length(login) > LOGIN_MAX_LENGTH) {
    return 'too_long'
  }
  return LOGIN_PATTERN.test(login) ? null : 'format'
}

export function nameProblem(input: string): 'empty' | 'too_long' | null {
  const name = input.trim()
  if (!name) {
    return 'empty'
  }
  return length(name) > NAME_MAX_LENGTH ? 'too_long' : null
}

export function passwordProblem(password: string): 'too_short' | 'too_long' | null {
  const size = length(password)
  if (size < PASSWORD_MIN_LENGTH) {
    return 'too_short'
  }
  return size > PASSWORD_MAX_LENGTH ? 'too_long' : null
}
