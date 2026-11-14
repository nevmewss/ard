export function apiErrorBody<T>(error: unknown): T | undefined {
  return typeof error === 'object' && error !== null && 'data' in error ? (error.data as T) : undefined
}

export function apiErrorRetryAfter(error: unknown): string | null {
  const response =
    typeof error === 'object' && error !== null && 'response' in error && error.response instanceof Response
      ? error.response
      : undefined
  return response?.headers.get('Retry-After') ?? null
}
