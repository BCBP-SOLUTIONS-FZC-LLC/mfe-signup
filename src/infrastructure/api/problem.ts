// Classifies every failed answer into a SignupOutcome (LLD §11). Error codes are compared
// case-insensitively; a server `detail` is only kept where the spec makes it the content (SLUG_TAKEN
// message, 400 sentence). The SDK ApiClient does not expose response headers, so a rate limit's wait
// comes from the `retry_after_seconds` extension, else DEFAULT_RETRY_SECONDS (docs/lld-deviations.md #13).
import { AbortedError, isProblemError, NetworkError, TimeoutError, type ProblemError } from '@bcbp-solutions-fzc-llc/frontend-sdk/problem'
import type { ProblemReader } from '../../application/ports/problems'
import type { SignupOutcome } from '../../domain/entities/SignupOutcome'
import type { FailureReason } from '../../domain/events/signup-events'
import { RATE_LIMIT_SCOPES, type RateLimitScope } from '../../domain/vocabulary'

export const DEFAULT_RETRY_SECONDS = 60
export const MAX_INVALID_STATE_RETRY_MS = 10_000

const str = (v: unknown): string | undefined => (typeof v === 'string' && v !== '' ? v : undefined)
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined)

function fieldMap(p: ProblemError): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  for (const e of p.validationErrors ?? []) (out[e.field] ??= []).push(e.message)
  return out
}

function classifyProblem(p: ProblemError): SignupOutcome {
  const code = p.errorCode?.toUpperCase()
  const ext = p.extensions
  switch (p.status) {
    case 400:
      if (str(ext.current_version)) return { kind: 'staleTerms', currentVersion: str(ext.current_version) }
      return { kind: 'validation', detail: p.detail, fieldErrors: fieldMap(p) }
    case 401:
      return { kind: 'sessionEnded', code: 'SESSION_EXPIRED' }
    case 403:
      if (code === 'CAPTCHA_FAILED') return { kind: 'captchaFailed' }
      if (code === 'CSRF_INVALID') return { kind: 'csrfInvalid' }
      return { kind: 'unexpected', traceId: p.traceId }
    case 404:
      return { kind: 'sessionEnded', code: 'SIGNUP_NOT_FOUND' }
    case 409:
      if (str(ext.current_version)) return { kind: 'staleTerms', currentVersion: str(ext.current_version) }
      if (code === 'SLUG_TAKEN') {
        const raw = ext.suggestions
        return {
          kind: 'slugTaken',
          suggestions: Array.isArray(raw) ? raw.filter((s): s is string => typeof s === 'string') : [],
          message: str(ext.message) ?? p.detail,
          signupId: str(ext.signup_id),
        }
      }
      if (code === 'EMAIL_UNAVAILABLE' || code === 'TRIAL_NOT_ELIGIBLE') return { kind: 'emailUnavailable' }
      if (code === 'INVALID_STATE') {
        if (str(ext.reason) === 'details_changed') return { kind: 'detailsChanged' }
        const ms = num(ext.retry_after_ms)
        return ms === undefined ? { kind: 'invalidState' } : { kind: 'invalidStateRetry', retryAfterMs: Math.min(ms, MAX_INVALID_STATE_RETRY_MS) }
      }
      return { kind: 'unexpected', traceId: p.traceId }
    case 410:
      return code === 'CHARGE_EXPIRED' ? { kind: 'chargeExpired' } : { kind: 'unexpected', traceId: p.traceId }
    case 422:
      return code === 'PAYMENT_DECLINED' ? { kind: 'paymentDeclined', declineReason: str(ext.decline_reason) } : { kind: 'unexpected', traceId: p.traceId }
    case 429: {
      const scope = RATE_LIMIT_SCOPES.find((s) => s === str(ext.scope)) as RateLimitScope | undefined
      return { kind: 'rateLimited', scope: scope ?? 'ip', retryAfterSeconds: num(ext.retry_after_seconds) ?? DEFAULT_RETRY_SECONDS }
    }
    case 503:
      return { kind: 'unavailable' }
    default:
      return { kind: 'unexpected', traceId: p.traceId }
  }
}

export function classify(error: unknown): SignupOutcome {
  if (isProblemError(error)) return classifyProblem(error)
  if (error instanceof TimeoutError) return { kind: 'timeout' }
  if (error instanceof NetworkError) return { kind: 'network', offline: error.offline }
  return { kind: 'unexpected' }
}

const REASONS: Record<SignupOutcome['kind'], FailureReason> = {
  slugTaken: 'slug_taken',
  emailUnavailable: 'email_unavailable',
  detailsChanged: 'details_changed',
  invalidStateRetry: 'invalid_state',
  invalidState: 'invalid_state',
  staleTerms: 'stale_terms',
  rateLimited: 'rate_limited',
  sessionEnded: 'session_expired',
  captchaFailed: 'captcha_failed',
  captchaUnavailable: 'captcha_unavailable',
  paymentIncomplete: 'validation',
  csrfInvalid: 'csrf_invalid',
  paidDisabled: 'paid_disabled',
  paymentDeclined: 'payment_declined',
  chargeExpired: 'charge_expired',
  validation: 'validation',
  unavailable: 'unavailable',
  unexpected: 'unexpected',
  network: 'offline',
  timeout: 'timeout',
}

const KEYS: Record<SignupOutcome['kind'], string> = {
  slugTaken: 'outcomes.slugTaken',
  emailUnavailable: 'outcomes.emailUnavailable',
  detailsChanged: 'outcomes.detailsChanged',
  invalidStateRetry: 'outcomes.invalidState',
  invalidState: 'outcomes.invalidState',
  staleTerms: 'outcomes.staleTerms',
  rateLimited: 'outcomes.rateLimited',
  sessionEnded: 'outcomes.sessionEnded',
  captchaFailed: 'outcomes.captchaFailed',
  captchaUnavailable: 'outcomes.captchaUnavailable',
  paymentIncomplete: 'outcomes.paymentIncomplete',
  csrfInvalid: 'outcomes.tryAgain',
  paidDisabled: 'outcomes.paidDisabled',
  paymentDeclined: 'outcomes.paymentDeclined',
  chargeExpired: 'outcomes.chargeExpired',
  validation: 'outcomes.validation',
  unavailable: 'outcomes.unavailable',
  unexpected: 'outcomes.unexpected',
  network: 'outcomes.offline',
  timeout: 'outcomes.timeout',
}

export const problemReader: ProblemReader = {
  classify,
  reasonOf: (o) => REASONS[o.kind],
  messageKey: (o) => KEYS[o.kind],
  isAborted: (e) => e instanceof AbortedError || (e instanceof DOMException && e.name === 'AbortError'),
}
