// Closed vocabularies of the sign-up contract (LLD §3). Wire codes never appear as user text.
export const SIGNUP_STATUSES = ['provisioning', 'completed', 'action_required', 'failed', 'payment_action_required'] as const
export type SignupStatusCode = (typeof SIGNUP_STATUSES)[number]

export const SIGNUP_ACTIONS = ['choose_slug', '3ds'] as const

/** errorCode values the page acts on (UPPER_SNAKE, compared case-insensitively). */
export const ERROR_CODES = [
  'SESSION_EXPIRED',
  'SIGNUP_NOT_FOUND',
  'CSRF_INVALID',
  'CAPTCHA_FAILED',
  'SLUG_TAKEN',
  'EMAIL_UNAVAILABLE',
  'TRIAL_NOT_ELIGIBLE',
  'INVALID_STATE',
  'RATE_LIMITED',
  'DEPENDENCY_UNAVAILABLE',
  'CHARGE_EXPIRED',
  'PAYMENT_DECLINED',
] as const

export const RATE_LIMIT_SCOPES = ['ip', 'email', 'session'] as const
export type RateLimitScope = (typeof RATE_LIMIT_SCOPES)[number]

/** A hint only: the server's list is configurable and not in SB-1 (LLD §16 #5). */
export const RESERVED_SLUGS: readonly string[] = ['www', 'app', 'api', 'admin', 'auth', 'login', 'signup', 'support', 'help', 'status', 'billing', 'static', 'assets', 'mail', 'trial']
