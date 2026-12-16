// Closed label sets for the iam_signup_* metrics (LLD §12.2). No label ever carries PII.
export const STEPS = ['session_started', 'form_submitted', 'provisioning', 'slug_requested', 'slug_submitted', 'completed', 'started_again'] as const
export type Step = (typeof STEPS)[number]

export const SUBMIT_KINDS = ['trial', 'paid'] as const
export type SubmitKind = (typeof SUBMIT_KINDS)[number]

/**
 * LLD §11 lists 18 reasons; the Swagger adds two for paid sign-up (3-D Secure, expired charge),
 * so there are 20 (docs/lld-deviations.md #4).
 */
export const FAILURE_REASONS = [
  'validation',
  'stale_terms',
  'session_expired',
  'csrf_invalid',
  'captcha_failed',
  'not_found',
  'paid_disabled',
  'slug_taken',
  'email_unavailable',
  'details_changed',
  'invalid_state',
  'rate_limited',
  'unavailable',
  'unexpected',
  'timeout',
  'offline',
  'payment_declined',
  'captcha_unavailable',
  'payment_action_required',
  'charge_expired',
] as const
export type FailureReason = (typeof FAILURE_REASONS)[number]

export const SUBMIT_OUTCOMES = ['success', 'failure', 'error'] as const
export type SubmitOutcome = (typeof SUBMIT_OUTCOMES)[number]

export const PROVISIONING_OUTCOMES = ['completed', 'failed', 'abandoned'] as const
export type ProvisioningOutcome = (typeof PROVISIONING_OUTCOMES)[number]

export const CAPTCHA_OUTCOMES = ['success', 'failure'] as const
export type CaptchaOutcome = (typeof CAPTCHA_OUTCOMES)[number]
