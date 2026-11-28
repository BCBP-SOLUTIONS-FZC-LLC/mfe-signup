import { describe, expect, it } from '@rstest/core'
import { NetworkError, ProblemError, TimeoutError } from '@bcbp-solutions-fzc-llc/frontend-sdk/problem'
import { classify, DEFAULT_RETRY_SECONDS, problemReader } from '../../../src/infrastructure/api/problem'
import { FAILURE_REASONS } from '../../../src/domain/events/signup-events'

const problem = (status: number, errorCode?: string, extensions: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) =>
  new ProblemError({ type: 'about:blank', title: 't', status, errorCode, traceId: 'trace-1', extensions, ...extra })

describe('classify (LLD §11)', () => {
  it('400 → validation with field errors', () => {
    const o = classify(problem(400, 'VALIDATION_FAILED', {}, { detail: 'bad', validationErrors: [{ field: 'slug', message: 'is invalid' }] }))
    expect(o).toEqual({ kind: 'validation', detail: 'bad', fieldErrors: { slug: ['is invalid'] } })
  })
  it('400/409 with current_version → staleTerms', () => {
    expect(classify(problem(400, 'X', { current_version: 'v2' }))).toEqual({ kind: 'staleTerms', currentVersion: 'v2' })
    expect(classify(problem(409, 'X', { current_version: 'v2' }))).toEqual({ kind: 'staleTerms', currentVersion: 'v2' })
  })
  it('401 → sessionEnded, 404 → sessionEnded not found', () => {
    expect(classify(problem(401, 'SESSION_EXPIRED'))).toEqual({ kind: 'sessionEnded', code: 'SESSION_EXPIRED' })
    expect(classify(problem(404, 'SIGNUP_NOT_FOUND'))).toEqual({ kind: 'sessionEnded', code: 'SIGNUP_NOT_FOUND' })
  })
  it('403 is told apart by errorCode, case-insensitively; unknown → unexpected', () => {
    expect(classify(problem(403, 'captcha_failed'))).toEqual({ kind: 'captchaFailed' })
    expect(classify(problem(403, 'CSRF_INVALID'))).toEqual({ kind: 'csrfInvalid' })
    expect(classify(problem(403, 'NOPE'))).toEqual({ kind: 'unexpected', traceId: 'trace-1' })
  })
  it('409 SLUG_TAKEN keeps message and suggestions as given', () => {
    const o = classify(problem(409, 'SLUG_TAKEN', { signup_id: 's1', suggestions: ['acme-2', 7, 'acme-3'], message: 'taken' }))
    expect(o).toEqual({ kind: 'slugTaken', suggestions: ['acme-2', 'acme-3'], message: 'taken', signupId: 's1' })
  })
  it('EMAIL_UNAVAILABLE and TRIAL_NOT_ELIGIBLE are one outcome (anti-enumeration)', () => {
    expect(classify(problem(409, 'EMAIL_UNAVAILABLE'))).toEqual(classify(problem(409, 'TRIAL_NOT_ELIGIBLE')))
    expect(problemReader.reasonOf(classify(problem(409, 'EMAIL_UNAVAILABLE')))).toBe('email_unavailable')
  })
  it('409 INVALID_STATE variants', () => {
    expect(classify(problem(409, 'INVALID_STATE', { reason: 'details_changed' }))).toEqual({ kind: 'detailsChanged' })
    expect(classify(problem(409, 'INVALID_STATE', { retry_after_ms: 99999 }))).toEqual({ kind: 'invalidStateRetry', retryAfterMs: 10_000 })
    expect(classify(problem(409, 'INVALID_STATE'))).toEqual({ kind: 'invalidState' })
  })
  it('409 with an unknown code → unexpected', () => {
    expect(classify(problem(409, 'WHAT'))).toEqual({ kind: 'unexpected', traceId: 'trace-1' })
  })
  it('paid: 410, 422', () => {
    expect(classify(problem(410, 'CHARGE_EXPIRED'))).toEqual({ kind: 'chargeExpired' })
    expect(classify(problem(410, 'OTHER'))).toEqual({ kind: 'unexpected', traceId: 'trace-1' })
    expect(classify(problem(422, 'PAYMENT_DECLINED', { decline_reason: 'insufficient_funds' }))).toEqual({ kind: 'paymentDeclined', declineReason: 'insufficient_funds' })
    expect(classify(problem(422, 'OTHER'))).toEqual({ kind: 'unexpected', traceId: 'trace-1' })
  })
  it('429 reads scope and retry_after_seconds, with defaults', () => {
    expect(classify(problem(429, 'RATE_LIMITED', { scope: 'email', retry_after_seconds: 30 }))).toEqual({ kind: 'rateLimited', scope: 'email', retryAfterSeconds: 30 })
    expect(classify(problem(429, 'RATE_LIMITED', { scope: 'bogus' }))).toEqual({ kind: 'rateLimited', scope: 'ip', retryAfterSeconds: DEFAULT_RETRY_SECONDS })
  })
  it('503 → unavailable; 500/413/other → unexpected with the trace id', () => {
    expect(classify(problem(503, 'DEPENDENCY_UNAVAILABLE'))).toEqual({ kind: 'unavailable' })
    expect(classify(problem(500))).toEqual({ kind: 'unexpected', traceId: 'trace-1' })
    expect(classify(problem(413))).toEqual({ kind: 'unexpected', traceId: 'trace-1' })
  })
  it('transport errors and anything else', () => {
    expect(classify(new TimeoutError(35000, 'r'))).toEqual({ kind: 'timeout' })
    expect(classify(new NetworkError(true, 'r'))).toEqual({ kind: 'network', offline: true })
    expect(classify(new Error('x'))).toEqual({ kind: 'unexpected' })
  })
  it('every outcome has a metric reason from the closed set and a message key', () => {
    const samples = [
      { kind: 'slugTaken', suggestions: [] }, { kind: 'emailUnavailable' }, { kind: 'detailsChanged' }, { kind: 'invalidStateRetry', retryAfterMs: 1 },
      { kind: 'invalidState' }, { kind: 'staleTerms' }, { kind: 'rateLimited', scope: 'ip', retryAfterSeconds: 1 }, { kind: 'sessionEnded', code: 'SESSION_EXPIRED' },
      { kind: 'captchaFailed' }, { kind: 'captchaUnavailable' }, { kind: 'paymentIncomplete' }, { kind: 'csrfInvalid' }, { kind: 'paidDisabled' }, { kind: 'paymentDeclined' }, { kind: 'chargeExpired' },
      { kind: 'validation', fieldErrors: {} }, { kind: 'unavailable' }, { kind: 'unexpected' }, { kind: 'network', offline: false }, { kind: 'timeout' },
    ] as const
    for (const o of samples) {
      expect(FAILURE_REASONS).toContain(problemReader.reasonOf(o))
      expect(problemReader.messageKey(o)).toMatch(/^outcomes\./)
    }
  })
})
