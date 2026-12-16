// Swagger-shaped answers. Every fixture is validated against its status' schema by the contract test.
export const sessionAnswer = {
  signup_id: 'su_01',
  csrf_token: 'csrf_01',
  captcha: { provider: 'turnstile', site_key: '1x00000000000000000000AA' },
  plans: [
    { code: 'starter', name: 'Starter', trial_days: 14 },
    { code: 'pro', name: 'Pro', trial_days: 14 },
  ],
  password_policy: { min_length: 12, max_length: 128, require_classes: 3, not_email: true },
  slug_rules: { min: 3, max: 30, pattern: '^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$' },
  current_terms_version: '2026-11',
}
export const completed = { status: 'completed', next: 'check_email', signup_id: 'su_01', email_verification_sent: true }
export const provisioning = { status: 'provisioning', signup_id: 'su_01', poll_after_ms: 2000 }
export const threeDs = { status: 'payment_action_required', signup_id: 'su_01', action: { type: '3ds', client_secret: 'pi_secret_1' }, expires_at: '2026-11-28T12:00:00Z' }
export const statusAnswer = (status: string, extra: Record<string, unknown> = {}) => ({ signup_id: 'su_01', status, ...extra })
export const problem = (status: number, errorCode: string, extra: Record<string, unknown> = {}) => ({ type: 'about:blank', title: 'Problem', status, errorCode, traceId: 'trace-1', instance: '/api/v1/signup/trial', timestamp: '2026-11-28T10:00:00Z', ...extra })
