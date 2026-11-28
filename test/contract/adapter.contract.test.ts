import { beforeEach, describe, expect, it } from '@rstest/core'
import { setRuntimeConfig } from '@bcbp-solutions-fzc-llc/frontend-sdk/config'
import { createTestPlatform } from '@bcbp-solutions-fzc-llc/frontend-sdk/testing'
import { createSignupBff } from '../../src/infrastructure/api/signupBff'
import { SignupFailure } from '../../src/domain/entities/SignupOutcome'
import type { SubmitBody } from '../../src/domain/repositories/SignupPort'
import { bff, client, conformance, operations, stubServer } from './harness'
import { completed, problem, provisioning, sessionAnswer, statusAnswer, threeDs } from './fixtures'

void setRuntimeConfig

const body: SubmitBody = {
  company_name: 'Acme Corp', slug: 'acme-corp', admin_name: 'Ada Admin', admin_email: 'ada@acme.com', password: 'Correct-Horse-9', plan: 'starter',
  accept_terms: true, terms_version: '2026-11', captcha_token: 'cap-1',
}
const paidBody: SubmitBody = { ...body, seats: 3, payment_token: 'tok_1' }

let server: ReturnType<typeof stubServer>
beforeEach(() => {
  createTestPlatform()
  server = stubServer()
})

/** The adapter call, and the Swagger check of the request it made and the answer it was given. */
async function check<T>(status: number, answer: unknown, call: () => Promise<T>) {
  server.reply(status, answer)
  const result = await call().catch((e) => e)
  const c = server.calls.at(-1)!
  return { result, c, conf: conformance(c, { status, body: withoutExtensions(status, answer) }) }
}

/**
 * The page reads problem extension members (`suggestions`, `scope`, `retry_after_seconds`, …) that the
 * Swagger's ProblemResponse does not declare (docs/lld-deviations.md #15). They are checked against the
 * list the page relies on and then left out of the schema check, so every other field is still strict.
 */
const PROBLEM_KEYS = Object.keys((bff.definitions['http.ProblemResponse'] as { properties: object }).properties)
export const EXTENSIONS_THE_PAGE_READS = ['signup_id', 'suggestions', 'message', 'scope', 'retry_after_seconds', 'retry_after_ms', 'reason', 'current_version', 'decline_reason']
function withoutExtensions(status: number, answer: unknown): unknown {
  if (status < 400 || answer === null || typeof answer !== 'object') return answer
  const extra = Object.keys(answer).filter((k) => !PROBLEM_KEYS.includes(k))
  expect(extra.filter((k) => !EXTENSIONS_THE_PAGE_READS.includes(k))).toEqual([])
  return Object.fromEntries(Object.entries(answer).filter(([k]) => PROBLEM_KEYS.includes(k)))
}

describe('every request exists in the BFF Swagger with a valid body', () => {
  const bffPort = () => createSignupBff(client())

  it('SB-1 GET /session', async () => {
    const { result, conf, c } = await check(200, sessionAnswer, () => bffPort().startSession())
    expect(conf.problems).toEqual([])
    expect(conf.swaggerPath).toBe('/session')
    expect(c.pathname).toBe('/api/v1/signup/session')
    expect(result).toMatchObject({ signupId: 'su_01', slugRules: { minLength: 3, maxLength: 30 }, passwordPolicy: { minLength: 12, notEmail: true } })
  })
  it('SB-2 POST /trial: 201 and 202, CSRF header, no retry', async () => {
    let r = await check(201, completed, () => bffPort().submitTrial(body, 'csrf_01'))
    expect(r.conf.problems).toEqual([])
    expect(r.c.headers['x-csrf-token']).toBe('csrf_01')
    expect(r.result).toMatchObject({ kind: 'completed', emailVerificationSent: true, next: 'check_email' })
    r = await check(202, provisioning, () => bffPort().submitTrial(body, 'csrf_01'))
    expect(r.conf.problems).toEqual([])
    expect(r.result).toEqual({ kind: 'provisioning', pollAfterMs: 2000 })
  })
  it('SB-3 GET /{signup_id}/status for every status', async () => {
    for (const [a, want] of [
      [statusAnswer('provisioning', { poll_after_ms: 3000 }), { kind: 'provisioning', pollAfterMs: 3000 }],
      [statusAnswer('completed'), { kind: 'completed' }],
      [statusAnswer('action_required', { action: 'choose_slug', message: 'taken' }), { kind: 'actionRequired', action: 'choose_slug', message: 'taken' }],
      [statusAnswer('failed'), { kind: 'failed' }],
    ] as const) {
      const r = await check(200, a, () => bffPort().getStatus('su_01'))
      expect(r.conf.problems).toEqual([])
      expect(r.conf.swaggerPath).toBe('/{signup_id}/status')
      expect(r.c.pathname).toBe('/api/v1/signup/su_01/status')
      expect(r.result).toMatchObject(want)
    }
  })
  it('SB-4 POST /{signup_id}/slug: 201, 202', async () => {
    let r = await check(201, completed, () => bffPort().chooseSlug('su_01', 'acme-two', 'csrf_01'))
    expect(r.conf.problems).toEqual([])
    expect(r.c.body).toEqual({ slug: 'acme-two' })
    expect(r.c.headers['x-csrf-token']).toBe('csrf_01')
    r = await check(202, provisioning, () => bffPort().chooseSlug('su_01', 'acme-two', 'csrf_01'))
    expect(r.conf.problems).toEqual([])
  })
  it('SB-5 POST /paid: 201, 202 provisioning, 202 3-D Secure', async () => {
    let r = await check(201, { ...completed, next: 'sign_in' }, () => bffPort().submitPaid(paidBody, 'csrf_01'))
    expect(r.conf.problems).toEqual([])
    expect(r.result).toMatchObject({ kind: 'completed', next: 'sign_in' })
    r = await check(202, provisioning, () => bffPort().submitPaid(paidBody, 'csrf_01'))
    expect(r.conf.problems).toEqual([])
    r = await check(202, threeDs, () => bffPort().submitPaid(paidBody, 'csrf_01'))
    expect(r.conf.problems).toEqual([])
    expect(r.result).toEqual({ kind: 'paymentActionRequired', clientSecret: 'pi_secret_1', expiresAt: '2026-11-28T12:00:00Z' })
  })
  it('covers every operation the Swagger declares', () => {
    expect(operations.sort()).toEqual(['GET /session', 'GET /{signup_id}/status', 'POST /paid', 'POST /trial', 'POST /{signup_id}/slug'].sort())
  })
})

describe('error answers are declared, valid, and classified', () => {
  it('the Swagger declares none of the extension members the page reads (tripwire: when it does, drop the exemption)', () => {
    expect(PROBLEM_KEYS.filter((k) => EXTENSIONS_THE_PAGE_READS.includes(k))).toEqual([])
  })

  const bffPort = () => createSignupBff(client())
  const outcome = (e: unknown) => (e instanceof SignupFailure ? e.outcome : e)

  const cases: [string, number, string, Record<string, unknown>, () => Promise<unknown>, object][] = [
    ['SB-1 429', 429, 'RATE_LIMITED', { scope: 'ip' }, () => bffPort().startSession(), { kind: 'rateLimited', scope: 'ip' }],
    ['SB-1 503', 503, 'DEPENDENCY_UNAVAILABLE', {}, () => bffPort().startSession(), { kind: 'unavailable' }],
    ['SB-2 400', 400, 'VALIDATION_FAILED', { validationErrors: [{ field: 'slug', message: 'is invalid' }] }, () => bffPort().submitTrial(body, 'c'), { kind: 'validation', fieldErrors: { slug: ['is invalid'] } }],
    ['SB-2 401', 401, 'SESSION_EXPIRED', {}, () => bffPort().submitTrial(body, 'c'), { kind: 'sessionEnded', code: 'SESSION_EXPIRED' }],
    ['SB-2 403 captcha', 403, 'CAPTCHA_FAILED', {}, () => bffPort().submitTrial(body, 'c'), { kind: 'captchaFailed' }],
    ['SB-2 403 csrf', 403, 'CSRF_INVALID', {}, () => bffPort().submitTrial(body, 'c'), { kind: 'csrfInvalid' }],
    ['SB-2 409 slug', 409, 'SLUG_TAKEN', { signup_id: 'su_01', suggestions: ['acme-2'], message: 'taken' }, () => bffPort().submitTrial(body, 'c'), { kind: 'slugTaken', suggestions: ['acme-2'] }],
    ['SB-2 409 state', 409, 'INVALID_STATE', { retry_after_ms: 1500 }, () => bffPort().submitTrial(body, 'c'), { kind: 'invalidStateRetry', retryAfterMs: 1500 }],
    ['SB-2 413', 413, 'PAYLOAD_TOO_LARGE', {}, () => bffPort().submitTrial(body, 'c'), { kind: 'unexpected' }],
    ['SB-2 429', 429, 'RATE_LIMITED', { scope: 'email', retry_after_seconds: 90 }, () => bffPort().submitTrial(body, 'c'), { kind: 'rateLimited', scope: 'email', retryAfterSeconds: 90 }],
    ['SB-2 503', 503, 'DEPENDENCY_UNAVAILABLE', {}, () => bffPort().submitTrial(body, 'c'), { kind: 'unavailable' }],
    ['SB-3 404', 404, 'SIGNUP_NOT_FOUND', {}, () => bffPort().getStatus('su_01'), { kind: 'sessionEnded', code: 'SIGNUP_NOT_FOUND' }],
    ['SB-4 409', 409, 'SLUG_TAKEN', { suggestions: [] }, () => bffPort().chooseSlug('su_01', 'x-y-z', 'c'), { kind: 'slugTaken' }],
    ['SB-5 410', 410, 'CHARGE_EXPIRED', {}, () => bffPort().submitPaid(paidBody, 'c'), { kind: 'chargeExpired' }],
    ['SB-5 422', 422, 'PAYMENT_DECLINED', { decline_reason: 'insufficient_funds' }, () => bffPort().submitPaid(paidBody, 'c'), { kind: 'paymentDeclined', declineReason: 'insufficient_funds' }],
  ]
  it.each(cases)('%s', async (_name, status, code, extra, call, want) => {
    const answer = problem(status, code, extra)
    // The SDK's GET retries (429/503) would eat the queued answers: queue enough of them.
    for (let i = 0; i < 2; i++) server.reply(status, answer)
    const { result, conf } = await check(status, answer, call)
    expect(conf.problems).toEqual([])
    expect(outcome(result)).toMatchObject(want)
  })

  it('a POST is sent exactly once, even on 503 (never retried)', async () => {
    server.reply(503, problem(503, 'DEPENDENCY_UNAVAILABLE'))
    server.reply(201, completed)
    await bffPort().submitTrial(body, 'c').catch(() => undefined)
    expect(server.calls.filter((x) => x.method === 'POST')).toHaveLength(1)
  })
  it('a 404 on SB-5 means paid sign-up is off; on SB-3 it means the sign-up is gone', async () => {
    server.reply(404, problem(404, 'NOT_FOUND'))
    expect(outcome(await bffPort().submitPaid(paidBody, 'c').catch((e) => e))).toEqual({ kind: 'paidDisabled' })
    server.reply(404, problem(404, 'SIGNUP_NOT_FOUND'))
    expect(outcome(await bffPort().getStatus('su_01').catch((e) => e))).toMatchObject({ kind: 'sessionEnded', code: 'SIGNUP_NOT_FOUND' })
  })
  it('the 401 path surfaces the problem with no identity provider initialised (LLD §16 #9)', async () => {
    server.reply(401, problem(401, 'SESSION_EXPIRED'))
    expect(outcome(await bffPort().submitTrial(body, 'c').catch((e) => e))).toEqual({ kind: 'sessionEnded', code: 'SESSION_EXPIRED' })
    expect(server.calls).toHaveLength(1)
  })
  it('a malformed answer is unexpected, not a crash', async () => {
    server.reply(200, { signup_id: 'x' })
    expect(outcome(await bffPort().startSession().catch((e) => e))).toEqual({ kind: 'unexpected' })
    server.reply(200, { status: 'weird' })
    expect(outcome(await bffPort().getStatus('su_01').catch((e) => e))).toEqual({ kind: 'unexpected' })
  })
  it('no request carries an identity header or credentials', async () => {
    server.reply(200, sessionAnswer)
    await bffPort().startSession()
    const h = server.calls[0]!.headers
    expect(h.authorization).toBeUndefined()
    expect(Object.keys(h).filter((k) => /^x-(user|tenant|role)/.test(k))).toEqual([])
  })
})
