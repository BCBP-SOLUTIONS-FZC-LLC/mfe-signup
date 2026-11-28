import type { RateLimitScope } from '../vocabulary'

/** A classified failure (LLD §6.1; Swagger additions: docs/lld-deviations.md #3, #4, #5). */
export type SignupOutcome =
  | { kind: 'slugTaken'; suggestions: readonly string[]; message?: string; signupId?: string }
  | { kind: 'emailUnavailable' }
  | { kind: 'detailsChanged' }
  | { kind: 'invalidStateRetry'; retryAfterMs: number }
  | { kind: 'invalidState' }
  | { kind: 'staleTerms'; currentVersion?: string }
  | { kind: 'rateLimited'; scope: RateLimitScope; retryAfterSeconds: number }
  | { kind: 'sessionEnded'; code: 'SESSION_EXPIRED' | 'SIGNUP_NOT_FOUND' }
  | { kind: 'captchaFailed' }
  | { kind: 'captchaUnavailable' }
  | { kind: 'paymentIncomplete' }
  | { kind: 'csrfInvalid' }
  | { kind: 'paidDisabled' }
  | { kind: 'paymentDeclined'; declineReason?: string }
  | { kind: 'chargeExpired' }
  | { kind: 'validation'; detail?: string; fieldErrors: Readonly<Record<string, readonly string[]>> }
  | { kind: 'unavailable' }
  | { kind: 'unexpected'; traceId?: string }
  | { kind: 'network'; offline: boolean }
  | { kind: 'timeout' }

export type SignupOutcomeKind = SignupOutcome['kind']

/** Thrown by the SignupPort adapter; carries the classified outcome. */
export class SignupFailure extends Error {
  readonly name = 'SignupFailure'
  readonly outcome: SignupOutcome
  readonly traceId?: string
  constructor(outcome: SignupOutcome, traceId?: string) {
    super(outcome.kind)
    this.outcome = outcome
    this.traceId = traceId
  }
}
