export type AdminFeedbackRequest = { text: string; page: string }

export type AdminFeedbackResponse =
  | { ok: true }
  | { error: 'invalid_request' }
  | { error: 'too_many_requests' }
  | { error: 'unauthorized' }
  | { error: 'not_found' }
