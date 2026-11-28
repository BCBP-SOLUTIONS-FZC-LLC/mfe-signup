import { describe, expect, it } from '@rstest/core'
import { MalformedAnswer, toSession, toStatus, toSubmitResult } from '../../../src/infrastructure/api/mappers'
import { sessionAnswer } from '../../contract/fixtures'

const bad = (over: Record<string, unknown>) => ({ ...sessionAnswer, ...over })

describe('toSession', () => {
  it('maps the wire to the domain, with the platform slug rule as a constant', () => {
    expect(toSession(sessionAnswer)).toMatchObject({ signupId: 'su_01', csrfToken: 'csrf_01', captcha: { siteKey: '1x00000000000000000000AA' }, slugRules: { minLength: 3, maxLength: 30, noDoubleHyphen: true }, currentTermsVersion: '2026-11' })
  })
  it.each([
    ['not an object', null],
    ['an array', []],
    ['no plans', bad({ plans: [] })],
    ['a plan without a code', bad({ plans: [{ name: 'x', trial_days: 1 }] })],
    ['a plan with fractional days', bad({ plans: [{ code: 'a', name: 'x', trial_days: 1.5 }] })],
    ['no csrf token', bad({ csrf_token: '' })],
    ['no captcha', bad({ captcha: undefined })],
    ['no policy', bad({ password_policy: undefined })],
    ['no slug rules', bad({ slug_rules: { min: 3 } })],
    ['no terms version', bad({ current_terms_version: undefined })],
  ])('refuses %s', (_n, raw) => {
    expect(() => toSession(raw)).toThrow(MalformedAnswer)
  })
})

describe('toSubmitResult', () => {
  it('completed: email_verification_sent defaults to true when absent, false only when false', () => {
    expect(toSubmitResult({ status: 'completed', next: 'check_email' }, 201)).toMatchObject({ kind: 'completed', emailVerificationSent: true, next: 'check_email' })
    expect(toSubmitResult({ status: 'completed', email_verification_sent: false }, 201)).toMatchObject({ emailVerificationSent: false })
    expect(toSubmitResult({ status: 'completed', next: 'sign_in', slug: 'acme' }, 201)).toMatchObject({ next: 'sign_in', slug: 'acme' })
  })
  it('provisioning on 202 or by status; poll_after_ms defaults to 2000', () => {
    expect(toSubmitResult({ status: 'provisioning' }, 202)).toEqual({ kind: 'provisioning', pollAfterMs: 2000 })
    expect(toSubmitResult({}, 202)).toEqual({ kind: 'provisioning', pollAfterMs: 2000 })
    expect(toSubmitResult({ status: 'provisioning', poll_after_ms: 1500 }, 201)).toEqual({ kind: 'provisioning', pollAfterMs: 1500 })
  })
  it('3-D Secure needs a known action with a secret', () => {
    expect(toSubmitResult({ status: 'payment_action_required', action: { type: '3ds', client_secret: 's' } }, 202)).toEqual({ kind: 'paymentActionRequired', clientSecret: 's', expiresAt: undefined })
    expect(() => toSubmitResult({ status: 'payment_action_required', action: { type: 'other', client_secret: 's' } }, 202)).toThrow(MalformedAnswer)
    expect(() => toSubmitResult({ status: 'payment_action_required', action: { type: '3ds' } }, 202)).toThrow(MalformedAnswer)
    expect(() => toSubmitResult({ status: 'payment_action_required' }, 202)).toThrow(MalformedAnswer)
  })
})

describe('toStatus', () => {
  it('maps every status', () => {
    expect(toStatus({ status: 'provisioning' })).toEqual({ kind: 'provisioning', pollAfterMs: 2000 })
    expect(toStatus({ status: 'completed', slug: 's' })).toEqual({ kind: 'completed', slug: 's' })
    expect(toStatus({ status: 'action_required', action: 'choose_slug' })).toEqual({ kind: 'actionRequired', action: 'choose_slug', message: undefined })
    expect(toStatus({ status: 'failed' })).toEqual({ kind: 'failed' })
  })
  it('refuses an unknown status or action', () => {
    expect(() => toStatus({ status: 'weird' })).toThrow(MalformedAnswer)
    expect(() => toStatus({ status: 'action_required', action: 'other' })).toThrow(MalformedAnswer)
  })
})
