import { describe, expect, it } from '@rstest/core'
import {
  passwordChecklist, planFromQuery, planSubmit, slugFromCompanyName, suggestionsToChips, validateCompanyName, validateDraft, validatePassword,
  validatePersonName, validatePlan, validateSeats, validateSlug, validateTerms, validateWorkEmail,
} from '../../../src/domain/rules/signup-rules'
import { goodDraft, session } from '../../fixtures/domain'

const failure = (r: { ok: boolean; failure?: string }) => (r.ok ? 'ok' : r.failure)

describe('company name', () => {
  it.each([['', 'required'], ['  ', 'required'], ['a', 'too-short'], ['x'.repeat(101), 'too-long'], ['ab\u0007c', 'control-chars'], ['  Acme  ', 'ok']])('%j → %s', (v, want) => {
    expect(failure(validateCompanyName(v))).toBe(want)
  })
  it('trims', () => expect(validateCompanyName('  Acme ')).toEqual({ ok: true, value: 'Acme' }))
})

describe('slugFromCompanyName', () => {
  const r = session.slugRules
  it.each([
    ['Acme Corp', 'acme-corp'],
    ['Café Münster GmbH', 'cafe-munster-gmbh'],
    ['--Acme!!  &  Co--', 'acme-co'],
    ['Acme 🚀 Rockets', 'acme-rockets'],
    ['A', ''],
    ['日本', ''],
    ['x'.repeat(40), 'x'.repeat(30)],
    ['a'.repeat(29) + ' b', 'a'.repeat(29)],
  ])('%j → %j', (name, want) => expect(slugFromCompanyName(name, r)).toBe(want))
})

describe('validateSlug', () => {
  const r = session.slugRules
  it.each([['', 'required'], ['ab', 'too-short'], ['a'.repeat(31), 'too-long'], ['-abc', 'pattern'], ['ABC', 'pattern'], ['abc-', 'pattern'], ['ab--cd', 'double-hyphen'], ['admin', 'reserved'], ['acme-corp', 'ok']])('%j → %s', (v, want) => {
    expect(failure(validateSlug(v, r))).toBe(want)
  })
  it('a broken server pattern refuses rather than throws', () => {
    expect(failure(validateSlug('abc', { ...r, pattern: '(' }))).toBe('pattern')
  })
  it('reserved is a hint that can be switched off', () => expect(validateSlug('admin', r, []).ok).toBe(true))
})

describe('person name and email', () => {
  it.each([['', 'required'], ['x'.repeat(101), 'too-long'], ['a\u0000', 'control-chars'], ['Ada', 'ok']])('name %j → %s', (v, want) => expect(failure(validatePersonName(v))).toBe(want))
  it.each([['', 'required'], [`${'a'.repeat(250)}@b.co`, 'too-long'], ['a@b', 'invalid'], ['a b@c.com', 'invalid'], ['a@@c.com', 'invalid'], ['a@.com', 'invalid'], ['a@c..com', 'invalid'], [' Ada@Acme.com ', 'ok']])('email %j → %s', (v, want) => expect(failure(validateWorkEmail(v))).toBe(want))
  it('does not lower-case the email (the server does)', () => expect(validateWorkEmail(' Ada@Acme.com ')).toEqual({ ok: true, value: 'Ada@Acme.com' }))
})

describe('password', () => {
  const p = session.passwordPolicy
  it.each([
    ['', 'required'],
    ['Short1!', 'too-short'],
    ['A1!'.repeat(50), 'too-long'],
    ['alllowercaseonly', 'too-few-classes'],
    ['lowerUPPERonly', 'too-few-classes'],
    ['Lower-Upper-9', 'ok'],
    ['lower-case-only9', 'ok'], // lower + digit + special = 3 classes
  ])('%j → %s', (v, want) => expect(failure(validatePassword(v, p, 'x@y.com'))).toBe(want))
  it('refuses the email itself, case-insensitively, only when the policy says so', () => {
    expect(failure(validatePassword('Ada@Acme.Com1', { ...p, minLength: 4 }, 'ada@acme.com1'))).toBe('is-email')
    expect(failure(validatePassword('Ada@Acme.Com1', { ...p, minLength: 4, notEmail: false }, 'ada@acme.com1'))).toBe('ok')
  })
  it('checklist for 2, 3 and 4 classes and the length bounds', () => {
    expect(passwordChecklist('abcdefghijkl1', p, '').classCount).toBe(2)
    expect(passwordChecklist('abcdefghijK1', p, '').classCount).toBe(3)
    const four = passwordChecklist('abcdefghijK1!', p, '')
    expect(four).toMatchObject({ classCount: 4, ok: true, lengthOk: true, length: 13 })
    expect(passwordChecklist('Ab1!', p, '').lengthOk).toBe(false)
  })
  it('counts characters, not UTF-16 units', () => {
    expect(passwordChecklist('Ab1!😀😀😀😀😀😀😀😀', p, '').length).toBe(12)
  })
})

describe('terms, seats, plan', () => {
  it('terms', () => {
    expect(failure(validateTerms(false))).toBe('must-accept')
    expect(validateTerms(true).ok).toBe(true)
  })
  it.each([['', 'required'], ['x', 'not-integer'], ['1.5', 'not-integer'], ['0', 'too-few'], ['501', 'too-many'], ['25', 'ok']])('seats %j → %s', (v, want) => expect(failure(validateSeats(v, 500))).toBe(want))
  it('seats accepts a number', () => expect(validateSeats(3, 5)).toEqual({ ok: true, value: 3 }))
  it('plan', () => {
    expect(failure(validatePlan('nope', session.plans))).toBe('unknown-plan')
    expect(validatePlan('pro', session.plans).ok).toBe(true)
  })
  it('planFromQuery is exact and case-sensitive, else the first plan', () => {
    expect(planFromQuery('pro', session.plans)?.code).toBe('pro')
    expect(planFromQuery('PRO', session.plans)?.code).toBe('starter')
    expect(planFromQuery(null, session.plans)?.code).toBe('starter')
    expect(planFromQuery('x', [])).toBeUndefined()
  })
})

describe('validateDraft and planSubmit', () => {
  it('a good draft has no failures', () => expect(validateDraft(goodDraft, session, 500)).toEqual({}))
  it('collects every bad field in form order', () => {
    const f = validateDraft({ ...goodDraft, companyName: '', slug: '', adminName: '', adminEmail: 'x', password: '', acceptTerms: false, plan: 'zz' }, session, 500)
    expect(Object.keys(f)).toEqual(['plan', 'companyName', 'slug', 'adminName', 'adminEmail', 'password', 'acceptTerms'])
  })
  it('paid adds seats and payment', () => {
    expect(validateDraft({ ...goodDraft, mode: 'paid', seats: '0' }, session, 500)).toEqual({ seats: 'too-few', payment: 'payment-incomplete' })
  })
  it('builds the SB-2 body, trimmed, password as typed', () => {
    const r = planSubmit({ ...goodDraft, companyName: ' Acme Corp ', adminEmail: ' ada@acme.com ', password: 'Correct-Horse-9 ' }, session, 'cap', 500)
    expect(r).toEqual({ ok: true, body: { company_name: 'Acme Corp', slug: 'acme-corp', admin_name: 'Ada Admin', admin_email: 'ada@acme.com', password: 'Correct-Horse-9 ', plan: 'starter', accept_terms: true, terms_version: '2026-11', captcha_token: 'cap' } })
  })
  it('refuses a missing captcha token', () => {
    expect(planSubmit(goodDraft, session, '', 500)).toEqual({ ok: false, failures: { captcha: 'captcha-missing' } })
  })
  it('paid body adds seats and payment_token; a missing token fails', () => {
    const paid = { ...goodDraft, mode: 'paid' as const, seats: '3', paymentReady: true }
    expect(planSubmit(paid, session, 'cap', 500, 'tok_1')).toMatchObject({ ok: true, body: { seats: 3, payment_token: 'tok_1' } })
    expect(planSubmit(paid, session, 'cap', 500)).toEqual({ ok: false, failures: { payment: 'payment-incomplete' } })
  })
})

describe('suggestionsToChips', () => {
  it('keeps up to 3 valid distinct slugs and drops the rest', () => {
    expect(suggestionsToChips(['acme-2', 'Bad Slug', 'acme-2', 'acme-3', 'acme-4', 'acme-5'], session.slugRules)).toEqual(['acme-2', 'acme-3', 'acme-4'])
  })
})
