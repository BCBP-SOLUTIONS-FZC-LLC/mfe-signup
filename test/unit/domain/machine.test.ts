import { describe, expect, it } from '@rstest/core'
import {
  clampPoll, emptyDraft, initialState, MAX_SLUG_ATTEMPTS, SESSION_CAP_MS, SESSION_STATES, signupReducer, type SignupEvent, type SignupState, type SignupStateName,
} from '../../../src/domain/machine/signupMachine'
import type { SignupOutcome } from '../../../src/domain/entities/SignupOutcome'
import { goodDraft, session } from '../../fixtures/domain'

const NOW = 1_000_000
const run = (s: SignupState, ...events: SignupEvent[]) => events.reduce(signupReducer, s)
const form = (over = {}): SignupState => ({ name: 'form', session, draft: goodDraft, fieldErrors: {}, ...over })
const submitting = (over = {}): SignupState => ({ name: 'submitting', session, draft: goodDraft, kind: 'trial', startedAt: NOW, afterRefresh: false, ...over })
const provisioning = (over = {}): SignupState => ({ name: 'provisioning', session, draft: { ...goodDraft, password: '' }, slug: 'acme-corp', email: 'ada@acme.com', kind: 'trial', pollAfterMs: 2000, startedAt: NOW, polls: 0, ...over })
const choose = (over = {}): SignupState => ({ name: 'chooseSlug', session, draft: goodDraft, kind: 'trial', suggestions: [], attemptsLeft: MAX_SLUG_ATTEMPTS, fromProvisioning: false, ...over })
const choosing = (over = {}): SignupState => ({ name: 'choosingSlug', session, draft: goodDraft, kind: 'trial', slug: 'acme-two', attemptsLeft: MAX_SLUG_ATTEMPTS, fromProvisioning: false, ...over })
const failed = (outcome: SignupOutcome): SignupEvent => ({ type: 'failed', outcome, now: NOW })
const name = (s: SignupState) => s.name

describe('loading', () => {
  it('SB-1 ok → form, plan from query, mode only when paid is allowed', () => {
    const s = signupReducer(initialState, { type: 'sessionLoaded', session, planQuery: 'pro', mode: 'paid', paidAllowed: false })
    expect(s).toMatchObject({ name: 'form', draft: { plan: 'pro', mode: 'trial' } })
    expect(signupReducer(initialState, { type: 'sessionLoaded', session, mode: 'paid', paidAllowed: true })).toMatchObject({ draft: { mode: 'paid', plan: 'starter' } })
  })
  it('refresh keeps the draft including the password, and flags the form as refreshed', () => {
    const s = signupReducer({ name: 'loading', reason: 'refresh-keep-draft', draft: goodDraft }, { type: 'sessionLoaded', session })
    expect(s).toMatchObject({ name: 'form', refreshed: true, draft: { password: goodDraft.password, adminEmail: goodDraft.adminEmail } })
  })
  it('refresh falls back to the first plan if the plan vanished', () => {
    const s = signupReducer({ name: 'loading', reason: 'refresh-keep-draft', draft: { ...goodDraft, plan: 'gone' } }, { type: 'sessionLoaded', session })
    expect(s).toMatchObject({ draft: { plan: 'starter' } })
  })
  it('SB-1 failed → tryAgain; 429 → wait scope ip', () => {
    expect(signupReducer(initialState, { type: 'sessionFailed', outcome: { kind: 'unavailable' }, now: NOW })).toMatchObject({ name: 'tryAgain', cause: 'session' })
    expect(signupReducer(initialState, { type: 'sessionFailed', outcome: { kind: 'unexpected', traceId: 't' }, now: NOW })).toMatchObject({ traceId: 't' })
    expect(signupReducer(initialState, { type: 'sessionFailed', outcome: { kind: 'rateLimited', scope: 'ip', retryAfterSeconds: 5 }, now: NOW })).toEqual({ name: 'wait', scope: 'ip', until: NOW + 5000 })
  })
  it('wait without a session goes back to loading', () => {
    expect(signupReducer({ name: 'wait', scope: 'ip', until: 1 }, { type: 'waitElapsed' })).toEqual({ name: 'loading', reason: 'restart' })
  })
})

describe('form', () => {
  it('derives the slug from the company until the address is touched', () => {
    let s: SignupState = form({ draft: emptyDraft(session, null) })
    s = run(s, { type: 'edit', patch: { companyName: 'Café Münster' } })
    expect(s).toMatchObject({ draft: { slug: 'cafe-munster', slugTouched: false } })
    s = run(s, { type: 'edit', patch: { slug: 'my-own' } }, { type: 'edit', patch: { companyName: 'Other Name' } })
    expect(s).toMatchObject({ draft: { slug: 'my-own', slugTouched: true } })
  })
  it('submit with errors stays on the form with every error; focus order is the key order', () => {
    const s = run(form({ draft: emptyDraft(session, null) }), { type: 'submit', now: NOW, seatsMax: 500 })
    expect(s.name).toBe('form')
    expect(Object.keys((s as Extract<SignupState, { name: 'form' }>).fieldErrors)[0]).toBe('companyName')
  })
  it('submit with a good draft → submitting; carries the refreshed flag', () => {
    expect(run(form(), { type: 'submit', now: NOW, seatsMax: 500 })).toMatchObject({ name: 'submitting', kind: 'trial', afterRefresh: false })
    expect(run(form({ refreshed: true }), { type: 'submit', now: NOW, seatsMax: 500 })).toMatchObject({ afterRefresh: true })
  })
  it('blur validates one field; an error re-validates on input and clears when fixed', () => {
    let s = run(form({ draft: { ...goodDraft, adminEmail: 'nope' } }), { type: 'blur', field: 'adminEmail' })
    expect(s).toMatchObject({ fieldErrors: { adminEmail: 'invalid' } })
    s = run(s, { type: 'edit', patch: { adminEmail: 'ok@acme.com' } })
    expect((s as Extract<SignupState, { name: 'form' }>).fieldErrors).toEqual({})
    s = run(form(), { type: 'blur', field: 'adminEmail' })
    expect((s as Extract<SignupState, { name: 'form' }>).fieldErrors).toEqual({})
  })
  it('an edit does not add errors to untouched fields', () => {
    const s = run(form({ draft: emptyDraft(session, null) }), { type: 'edit', patch: { adminName: 'x' } })
    expect((s as Extract<SignupState, { name: 'form' }>).fieldErrors).toEqual({})
  })
  it('ignores events that do not apply', () => {
    const f = form()
    expect(run(f, { type: 'waitElapsed' })).toBe(f)
  })
})

describe('submitting', () => {
  it('201 → done with the slug and no password; email_verification_sent kept', () => {
    expect(run(submitting(), { type: 'submitted', now: NOW, result: { kind: 'completed', emailVerificationSent: false, next: 'check_email' } })).toEqual({ name: 'done', kind: 'trial', email: 'ada@acme.com', slug: 'acme-corp', next: 'check_email', emailVerificationSent: false })
    expect(run(submitting(), { type: 'submitted', now: NOW, result: { kind: 'completed', emailVerificationSent: true, next: 'sign_in', slug: 'server-slug' } })).toMatchObject({ slug: 'server-slug', next: 'sign_in' })
  })
  it('202 → provisioning with the password cleared and the poll clamped', () => {
    const s = run(submitting(), { type: 'submitted', now: NOW, result: { kind: 'provisioning', pollAfterMs: 50 } })
    expect(s).toMatchObject({ name: 'provisioning', slug: 'acme-corp', pollAfterMs: 1000, startedAt: NOW, polls: 0, draft: { password: '' } })
  })
  it('202 payment_action_required → confirmingPayment; confirmed → submitting; failed → form with card cleared', () => {
    const s = run(submitting({ kind: 'paid', draft: { ...goodDraft, mode: 'paid', paymentReady: true } }), { type: 'submitted', now: NOW, result: { kind: 'paymentActionRequired', clientSecret: 'cs' } })
    expect(s).toMatchObject({ name: 'confirmingPayment', clientSecret: 'cs' })
    expect(run(s, { type: 'paymentConfirmed', now: NOW + 1 })).toMatchObject({ name: 'submitting', kind: 'paid', startedAt: NOW + 1 })
    expect(run(s, { type: 'paymentFailed' })).toMatchObject({ name: 'form', draft: { paymentReady: false }, notice: { key: 'outcomes.paymentDeclined' } })
    expect(run(s, failed({ kind: 'chargeExpired' }))).toEqual({ name: 'startAgain', cause: 'expired' })
    expect(run(s, failed({ kind: 'unavailable' }))).toBe(s)
  })
  it('409 SLUG_TAKEN → chooseSlug with valid chips only and 5 attempts', () => {
    const s = run(submitting(), failed({ kind: 'slugTaken', suggestions: ['acme-2', 'BAD'], message: 'taken' }))
    expect(s).toMatchObject({ name: 'chooseSlug', suggestions: ['acme-2'], message: 'taken', attemptsLeft: 5, fromProvisioning: false })
  })
  it('EMAIL_UNAVAILABLE → emailUnavailable, password cleared; use a different email → form', () => {
    const s = run(submitting(), failed({ kind: 'emailUnavailable' }))
    expect(s).toMatchObject({ name: 'emailUnavailable', draft: { password: '' } })
    expect(run(s, { type: 'useDifferentEmail' })).toMatchObject({ name: 'form', draft: { adminEmail: '', password: '' } })
  })
  it('INVALID_STATE details_changed → changedDetails; with retry → form (capped); bare → tryAgain', () => {
    expect(name(run(submitting(), failed({ kind: 'detailsChanged' })))).toBe('changedDetails')
    expect(run(submitting(), failed({ kind: 'invalidStateRetry', retryAfterMs: 3000 }))).toMatchObject({ name: 'form', retryAfterMs: 3000 })
    expect(run(submitting(), failed({ kind: 'invalidState' }))).toMatchObject({ name: 'tryAgain', cause: 'invalid-state' })
  })
  it('stale terms → form, new version, unticked', () => {
    const s = run(submitting(), failed({ kind: 'staleTerms', currentVersion: 'v9' }))
    expect(s).toMatchObject({ name: 'form', session: { currentTermsVersion: 'v9' }, draft: { acceptTerms: false }, notice: { key: 'outcomes.staleTerms' } })
    expect(run(submitting(), failed({ kind: 'staleTerms' }))).toMatchObject({ session: { currentTermsVersion: '2026-11' } })
  })
  it('429 → wait with until; elapsed → form keeping the draft', () => {
    const s = run(submitting(), failed({ kind: 'rateLimited', scope: 'email', retryAfterSeconds: 30 }))
    expect(s).toMatchObject({ name: 'wait', scope: 'email', until: NOW + 30_000 })
    expect(run(s, { type: 'waitElapsed' })).toMatchObject({ name: 'form', draft: { password: goodDraft.password } })
  })
  it('401/403 CSRF refresh once with the draft; a second in a row → tryAgain', () => {
    const expired = failed({ kind: 'sessionEnded', code: 'SESSION_EXPIRED' })
    expect(run(submitting(), expired)).toEqual({ name: 'loading', reason: 'refresh-keep-draft', draft: goodDraft })
    expect(run(submitting(), failed({ kind: 'csrfInvalid' }))).toMatchObject({ name: 'loading', reason: 'refresh-keep-draft' })
    expect(run(submitting({ afterRefresh: true }), expired)).toMatchObject({ name: 'tryAgain', cause: 'session' })
    expect(run(submitting({ afterRefresh: true }), failed({ kind: 'csrfInvalid' }))).toMatchObject({ name: 'tryAgain', cause: 'csrf' })
  })
  it('404 → startAgain not-found; charge expired → startAgain expired', () => {
    expect(run(submitting(), failed({ kind: 'sessionEnded', code: 'SIGNUP_NOT_FOUND' }))).toEqual({ name: 'startAgain', cause: 'not-found' })
    expect(run(submitting(), failed({ kind: 'chargeExpired' }))).toEqual({ name: 'startAgain', cause: 'expired' })
  })
  it('captcha failed, 503, timeout, offline → form with fields kept and a notice', () => {
    for (const [o, key] of [[{ kind: 'captchaFailed' }, 'outcomes.captchaFailed'], [{ kind: 'unavailable' }, 'outcomes.unavailable'], [{ kind: 'timeout' }, 'outcomes.timeout'], [{ kind: 'network', offline: true }, 'outcomes.offline']] as const) {
      expect(run(submitting(), failed(o))).toMatchObject({ name: 'form', draft: goodDraft, notice: { key } })
    }
  })
  it('SB-5 404 → trial form; declined → form with card cleared', () => {
    expect(run(submitting({ kind: 'paid', draft: { ...goodDraft, mode: 'paid' } }), failed({ kind: 'paidDisabled' }))).toMatchObject({ name: 'form', draft: { mode: 'trial' }, notice: { key: 'outcomes.paidDisabled' } })
    expect(run(submitting({ kind: 'paid', draft: { ...goodDraft, mode: 'paid', paymentReady: true } }), failed({ kind: 'paymentDeclined' }))).toMatchObject({ draft: { paymentReady: false, mode: 'paid' } })
  })
  it('400 → form with server field errors mapped and the sentence as given', () => {
    const s = run(submitting(), failed({ kind: 'validation', detail: 'Slug is invalid', fieldErrors: { slug: ['is invalid'], admin_email: ['x'], unknown_field: ['y'] } }))
    expect(s).toMatchObject({ name: 'form', fieldErrors: { slug: 'server', adminEmail: 'server' }, notice: { key: 'outcomes.validation', text: 'Slug is invalid' } })
    expect(run(submitting(), failed({ kind: 'validation', fieldErrors: { slug: ['is required'] } }))).toMatchObject({ notice: { text: 'is required' } })
  })
  it('an unknown or unexpected outcome → tryAgain with its trace id', () => {
    expect(run(submitting(), failed({ kind: 'unexpected', traceId: 'tr' }))).toEqual({ name: 'tryAgain', cause: 'unexpected', traceId: 'tr' })
  })
})

describe('provisioning', () => {
  const poll = (status: Parameters<typeof signupReducer>[1] & { type: 'statusPolled' }) => status
  it('keeps polling and clamps poll_after_ms', () => {
    const s = run(provisioning(), { type: 'statusPolled', now: NOW + 1, status: { kind: 'provisioning', pollAfterMs: 99_999 } })
    expect(s).toMatchObject({ name: 'provisioning', pollAfterMs: 10_000, polls: 1 })
    expect(clampPoll(undefined)).toBe(2000)
  })
  it('completed → done (trial: check email; paid: sign in), slug from the answer else the state', () => {
    expect(run(provisioning(), poll({ type: 'statusPolled', now: NOW, status: { kind: 'completed' } }))).toMatchObject({ name: 'done', next: 'check_email', slug: 'acme-corp' })
    expect(run(provisioning({ kind: 'paid' }), { type: 'statusPolled', now: NOW, status: { kind: 'completed', slug: 's2' } })).toMatchObject({ next: 'sign_in', slug: 's2', kind: 'paid' })
  })
  it('action_required choose_slug → chooseSlug from provisioning', () => {
    expect(run(provisioning(), { type: 'statusPolled', now: NOW, status: { kind: 'actionRequired', action: 'choose_slug', message: 'm' } })).toMatchObject({ name: 'chooseSlug', fromProvisioning: true, message: 'm', attemptsLeft: 5 })
  })
  it('failed → startAgain failed; the 30-minute cap → startAgain expired', () => {
    expect(run(provisioning(), { type: 'statusPolled', now: NOW, status: { kind: 'failed' } })).toEqual({ name: 'startAgain', cause: 'failed' })
    expect(run(provisioning(), { type: 'statusPolled', now: NOW + SESSION_CAP_MS, status: { kind: 'provisioning' } })).toEqual({ name: 'startAgain', cause: 'expired' })
  })
  it('poll failures: 401/404 → startAgain; unexpected → tryAgain; transient or 429 → keep polling', () => {
    expect(run(provisioning(), { type: 'statusFailed', now: NOW, outcome: { kind: 'sessionEnded', code: 'SESSION_EXPIRED' } })).toEqual({ name: 'startAgain', cause: 'expired' })
    expect(run(provisioning(), { type: 'statusFailed', now: NOW, outcome: { kind: 'sessionEnded', code: 'SIGNUP_NOT_FOUND' } })).toEqual({ name: 'startAgain', cause: 'not-found' })
    expect(run(provisioning(), { type: 'statusFailed', now: NOW, outcome: { kind: 'unexpected', traceId: 't' } })).toMatchObject({ name: 'tryAgain' })
    const p = provisioning()
    for (const o of [{ kind: 'rateLimited', scope: 'session', retryAfterSeconds: 3 }, { kind: 'unavailable' }, { kind: 'timeout' }, { kind: 'network', offline: true }] as const) {
      expect(run(p, { type: 'statusFailed', now: NOW, outcome: o })).toBe(p)
    }
  })
})

describe('chooseSlug / choosingSlug', () => {
  it('pick a slug → choosingSlug, trimmed', () => {
    expect(run(choose(), { type: 'chooseSlug', slug: ' acme-two ' })).toMatchObject({ name: 'choosingSlug', slug: 'acme-two' })
  })
  it('201 → done with the chosen slug; 202 → provisioning with it; password cleared', () => {
    expect(run(choosing(), { type: 'submitted', now: NOW, result: { kind: 'completed', emailVerificationSent: true, next: 'check_email' } })).toMatchObject({ name: 'done', slug: 'acme-two' })
    expect(run(choosing(), { type: 'submitted', now: NOW, result: { kind: 'provisioning', pollAfterMs: 2000 } })).toMatchObject({ name: 'provisioning', slug: 'acme-two', draft: { password: '' } })
    expect(run(choosing(), { type: 'submitted', now: NOW, result: { kind: 'paymentActionRequired', clientSecret: 'x' } })).toMatchObject({ name: 'tryAgain' })
  })
  it('409 SLUG_TAKEN again counts down and ends at start again after 5', () => {
    expect(run(choosing({ attemptsLeft: 5 }), failed({ kind: 'slugTaken', suggestions: ['acme-9'] }))).toMatchObject({ name: 'chooseSlug', attemptsLeft: 4, suggestions: ['acme-9'] })
    expect(run(choosing({ attemptsLeft: 1 }), failed({ kind: 'slugTaken', suggestions: [] }))).toEqual({ name: 'startAgain', cause: 'attempts' })
  })
  it('INVALID_STATE (no account yet) re-submits SB-2 with the new slug; never without the password or after provisioning', () => {
    expect(run(choosing(), failed({ kind: 'invalidState' }))).toMatchObject({ name: 'submitting', draft: { slug: 'acme-two', slugTouched: true }, afterRefresh: false })
    expect(run(choosing(), failed({ kind: 'invalidStateRetry', retryAfterMs: 100 }))).toMatchObject({ name: 'submitting' })
    expect(run(choosing({ fromProvisioning: true }), failed({ kind: 'invalidState' }))).toMatchObject({ name: 'tryAgain' })
    expect(run(choosing({ draft: { ...goodDraft, password: '' } }), failed({ kind: 'invalidState' }))).toMatchObject({ name: 'tryAgain' })
  })
  it('session ended, csrf, 429, charge expired', () => {
    expect(run(choosing(), failed({ kind: 'sessionEnded', code: 'SESSION_EXPIRED' }))).toEqual({ name: 'startAgain', cause: 'expired' })
    expect(run(choosing(), failed({ kind: 'sessionEnded', code: 'SIGNUP_NOT_FOUND' }))).toEqual({ name: 'startAgain', cause: 'not-found' })
    expect(run(choosing(), failed({ kind: 'csrfInvalid' }))).toMatchObject({ name: 'tryAgain', cause: 'csrf' })
    expect(run(choosing(), failed({ kind: 'rateLimited', scope: 'ip', retryAfterSeconds: 2 }))).toMatchObject({ name: 'wait', until: NOW + 2000 })
    expect(run(choosing(), failed({ kind: 'chargeExpired' }))).toEqual({ name: 'startAgain', cause: 'expired' })
  })
  it('validation and transient faults return to the picker with the attempts kept', () => {
    for (const o of [{ kind: 'validation', fieldErrors: {} }, { kind: 'unavailable' }, { kind: 'timeout' }, { kind: 'network', offline: false }] as const) {
      expect(run(choosing({ attemptsLeft: 3 }), failed(o))).toMatchObject({ name: 'chooseSlug', attemptsLeft: 3, notice: expect.anything() })
    }
  })
  it('anything else → tryAgain', () => {
    expect(run(choosing(), failed({ kind: 'unexpected', traceId: 'z' }))).toEqual({ name: 'tryAgain', cause: 'unexpected', traceId: 'z' })
    expect(run(choosing(), failed({ kind: 'emailUnavailable' }))).toMatchObject({ name: 'tryAgain' })
  })
})

describe('invariants', () => {
  const states: SignupState[] = [
    initialState, form(), submitting(), { name: 'confirmingPayment', session, draft: goodDraft, clientSecret: 'c' }, provisioning(), choose(), choosing(),
    { name: 'done', kind: 'trial', email: 'e', next: 'check_email', emailVerificationSent: true }, { name: 'startAgain', cause: 'failed' },
    { name: 'emailUnavailable', session, draft: goodDraft }, { name: 'changedDetails' }, { name: 'wait', scope: 'ip', until: 1 }, { name: 'tryAgain', cause: 'unexpected' },
  ]
  it('restart leaves every state for loading', () => {
    for (const s of states) expect(signupReducer(s, { type: 'restart' })).toEqual({ name: 'loading', reason: 'restart' })
  })
  it('done and the outcome pages are terminal except restart', () => {
    const events: SignupEvent[] = [{ type: 'edit', patch: {} }, { type: 'submit', now: 1, seatsMax: 5 }, { type: 'waitElapsed' }, { type: 'statusPolled', now: 1, status: { kind: 'failed' } }, failed({ kind: 'unavailable' })]
    for (const s of states.filter((x) => ['done', 'startAgain', 'changedDetails', 'tryAgain'].includes(x.name))) for (const e of events) expect(signupReducer(s, e)).toBe(s)
  })
  it('every classified outcome from submitting reaches exactly one known state', () => {
    const outcomes: SignupOutcome[] = [
      { kind: 'slugTaken', suggestions: [] }, { kind: 'emailUnavailable' }, { kind: 'detailsChanged' }, { kind: 'invalidStateRetry', retryAfterMs: 1 }, { kind: 'invalidState' }, { kind: 'staleTerms' },
      { kind: 'rateLimited', scope: 'ip', retryAfterSeconds: 1 }, { kind: 'sessionEnded', code: 'SESSION_EXPIRED' }, { kind: 'sessionEnded', code: 'SIGNUP_NOT_FOUND' }, { kind: 'captchaFailed' }, { kind: 'captchaUnavailable' }, { kind: 'paymentIncomplete' }, { kind: 'csrfInvalid' },
      { kind: 'paidDisabled' }, { kind: 'paymentDeclined' }, { kind: 'chargeExpired' }, { kind: 'validation', fieldErrors: {} }, { kind: 'unavailable' }, { kind: 'unexpected' }, { kind: 'network', offline: true }, { kind: 'timeout' },
    ]
    const known: SignupStateName[] = ['form', 'chooseSlug', 'emailUnavailable', 'changedDetails', 'tryAgain', 'wait', 'loading', 'startAgain']
    for (const o of outcomes) expect(known).toContain(run(submitting(), failed(o)).name)
  })
  it('only states that need a session carry one (or are the documented session-less ones)', () => {
    for (const s of states) {
      const has = 'session' in s && s.session !== undefined
      if (SESSION_STATES.includes(s.name)) expect(has).toBe(true)
      else expect(['loading', 'tryAgain', 'startAgain', 'done', 'changedDetails', 'wait']).toContain(s.name)
    }
  })
  it('at most one call in flight: only submitting and choosingSlug start a POST', () => {
    const inflight = states.filter((s) => ['submitting', 'choosingSlug'].includes(s.name)).map(name)
    expect(inflight).toEqual(['submitting', 'choosingSlug'])
    // From a form, one submit gives exactly one submitting state; a second submit while submitting changes nothing.
    const s = run(form(), { type: 'submit', now: 1, seatsMax: 5 })
    expect(signupReducer(s, { type: 'submit', now: 2, seatsMax: 5 })).toBe(s)
  })
  it('the password is cleared on pageHide in every state that holds a draft', () => {
    for (const s of [form(), submitting(), choose(), choosing(), { name: 'emailUnavailable', session, draft: goodDraft } as SignupState]) {
      const r = signupReducer(s, { type: 'pageHide' }) as { draft: { password: string } }
      expect(r.draft.password).toBe('')
    }
    const done = states.find((x) => x.name === 'done')!
    expect(signupReducer(done, { type: 'pageHide' })).toBe(done)
    const f = form({ draft: { ...goodDraft, password: '' } })
    expect(signupReducer(f, { type: 'pageHide' })).toBe(f)
  })
  it('the password is cleared on every exit that LLD §10 lists', () => {
    const pw = (s: SignupState) => ('draft' in s && s.draft ? s.draft.password : '')
    expect(pw(run(submitting(), { type: 'submitted', now: 1, result: { kind: 'provisioning', pollAfterMs: 1 } }))).toBe('')
    expect(pw(run(submitting(), failed({ kind: 'emailUnavailable' })))).toBe('')
    expect(pw(run(choosing(), { type: 'submitted', now: 1, result: { kind: 'provisioning', pollAfterMs: 1 } }))).toBe('')
    // kept across the retry paths
    expect(pw(run(submitting(), failed({ kind: 'unavailable' })))).toBe(goodDraft.password)
    expect(pw(run(submitting(), failed({ kind: 'slugTaken', suggestions: [] })))).toBe(goodDraft.password)
  })
})
