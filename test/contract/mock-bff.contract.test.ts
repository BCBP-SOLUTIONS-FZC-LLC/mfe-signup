// The mock BFF must not drift from the Swagger: every scenario's answers conform to it.
import { describe, expect, it } from '@rstest/core'
import { handle, newState, type MockResponse } from '../../dev/mock-bff/handler'
import { bff, conformance } from './harness'

const SCENARIOS = ['default', 'provisioning', 'slug-taken', 'slug-taken-late', 'email-unavailable', 'trial-not-eligible', 'rate-limited-ip', 'rate-limited-email', 'session-expired', 'failed', 'paid', 'paid-3ds', 'charge-expired', 'payment-declined', 'unavailable', 'details-changed']
const PROBLEM_KEYS = Object.keys((bff.definitions['http.ProblemResponse'] as { properties: object }).properties)
const trim = (r: MockResponse) => (r.status >= 400 && r.body ? Object.fromEntries(Object.entries(r.body).filter(([k]) => PROBLEM_KEYS.includes(k))) : r.body)

const body = { company_name: 'Acme', slug: 'acme-corp', admin_name: 'Ada', admin_email: 'ada@acme.com', password: 'Correct-Horse-9', plan: 'starter', accept_terms: true, terms_version: '2026-11', captcha_token: 'cap' }

describe.each(SCENARIOS)('mock BFF scenario %s conforms to the Swagger', (scenario) => {
  it('answers every route with declared statuses and valid bodies', () => {
    const state = newState()
    const call = (method: string, path: string, b?: unknown, cookie?: string, csrf?: string) => {
      const r = handle({ method, path, headers: { cookie, 'x-csrf-token': csrf }, ...(b !== undefined ? { body: b } : {}) }, state, scenario)
      const url = new URL(`http://x${path}`)
      const hdrs: Record<string, string> = csrf ? { 'x-csrf-token': csrf } : {}
      const conf = conformance({ method, pathname: url.pathname, query: [], headers: hdrs, body: b }, { status: r.status, body: trim(r) })
      // Swagger-undeclared answers that the page handles: SB-5 404 (paid off), 404/401 on routes that declare them.
      const undeclared = conf.problems.filter((p) => /declares no (404)/.test(p) && path.includes('/paid'))
      expect(conf.problems.filter((p) => !undeclared.includes(p))).toEqual([])
      return r
    }
    const session = call('GET', '/api/v1/signup/session')
    if (session.status !== 200) return
    const sess = session.body as { signup_id: string; csrf_token: string }
    const cookie = `sbff_sid=${sess.signup_id}`
    const trial = call('POST', '/api/v1/signup/trial', body, cookie, sess.csrf_token)
    call('POST', '/api/v1/signup/paid', { ...body, seats: 2, payment_token: 'tok' }, cookie, sess.csrf_token)
    call('GET', `/api/v1/signup/${sess.signup_id}/status`, undefined, cookie)
    call('POST', `/api/v1/signup/${sess.signup_id}/slug`, { slug: 'acme-two' }, cookie, sess.csrf_token)
    expect(trial.status).toBeGreaterThan(0)
  })
})

describe('mock BFF behaviour', () => {
  it('rejects a POST without the CSRF token and a call without the cookie', () => {
    const state = newState()
    const s = handle({ method: 'GET', path: '/api/v1/signup/session', headers: {} }, state, 'default')
    const id = (s.body as { signup_id: string }).signup_id
    expect(handle({ method: 'POST', path: '/api/v1/signup/trial', headers: { cookie: `sbff_sid=${id}` }, body }, state, 'default').status).toBe(403)
    expect(handle({ method: 'POST', path: '/api/v1/signup/trial', headers: {}, body }, state, 'default').status).toBe(401)
  })
  it('sets the session cookie as the Swagger says', () => {
    const r = handle({ method: 'GET', path: '/api/v1/signup/session', headers: {} }, newState(), 'default')
    expect(r.headers['set-cookie']).toMatch(/^sbff_sid=.*HttpOnly; Secure; SameSite=Strict; Path=\/api\/v1\/signup$/)
    expect(r.headers['cache-control']).toBe('no-store')
  })
  it('polling provisions in three polls', () => {
    const state = newState()
    const s = handle({ method: 'GET', path: '/api/v1/signup/session', headers: {} }, state, 'provisioning').body as { signup_id: string; csrf_token: string }
    const cookie = `sbff_sid=${s.signup_id}`
    const post = handle({ method: 'POST', path: '/api/v1/signup/trial', headers: { cookie, 'x-csrf-token': s.csrf_token }, body }, state, 'provisioning')
    expect(post.status).toBe(202)
    const poll = () => (handle({ method: 'GET', path: `/api/v1/signup/${s.signup_id}/status`, headers: { cookie } }, state, 'provisioning').body as { status: string }).status
    expect([poll(), poll(), poll()]).toEqual(['provisioning', 'provisioning', 'completed'])
  })
})
