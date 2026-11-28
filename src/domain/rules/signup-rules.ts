// Pure rules (LLD §6.3). Every rule is re-checked by the BFF; the page never accepts more than the BFF
// does, and because the BFF stops at the first bad field the page must catch every field itself.
import type { FieldName, PasswordPolicy, Plan, SignupDraft, SignupSession, SlugRules } from '../entities/types'
import type { SubmitBody } from '../repositories/SignupPort'
import { RESERVED_SLUGS } from '../vocabulary'

export type Result<T, F extends string = string> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly failure: F }
const ok = <T>(value: T): Result<T, never> => ({ ok: true, value })
const bad = <F extends string>(failure: F): Result<never, F> => ({ ok: false, failure })

const CONTROL = /\p{Cc}/u

/** The page's field limits (the BFF's, narrower than IAM's; the contract tripwire compares them with the pinned IAM Swagger, LLD §15). */
export const LIMITS = { companyMin: 2, companyMax: 100, nameMax: 100, emailMax: 254 } as const

export function validateCompanyName(v: string): Result<string, 'required' | 'too-short' | 'too-long' | 'control-chars'> {
  const t = v.trim()
  if (t === '') return bad('required')
  if (CONTROL.test(t)) return bad('control-chars')
  const len = [...t].length
  if (len < LIMITS.companyMin) return bad('too-short')
  if (len > LIMITS.companyMax) return bad('too-long')
  return ok(t)
}

/** Lower-case; NFKD and strip diacritics; non-[a-z0-9] runs → '-'; collapse; trim; cut at max and trim; '' if shorter than min. */
export function slugFromCompanyName(name: string, rules: Pick<SlugRules, 'minLength' | 'maxLength'>): string {
  let s = name
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '')
  s = s.slice(0, rules.maxLength).replace(/-+$/g, '')
  return s.length < rules.minLength ? '' : s
}

export function validateSlug(v: string, rules: SlugRules, reserved: readonly string[] = RESERVED_SLUGS): Result<string, 'required' | 'too-short' | 'too-long' | 'pattern' | 'double-hyphen' | 'reserved'> {
  const t = v.trim()
  if (t === '') return bad('required')
  if (t.length < rules.minLength) return bad('too-short')
  if (t.length > rules.maxLength) return bad('too-long')
  let matches = false
  try {
    matches = new RegExp(rules.pattern).test(t)
  } catch {
    matches = false
  }
  if (!matches) return bad('pattern')
  if (rules.noDoubleHyphen && t.includes('--')) return bad('double-hyphen')
  if (reserved.includes(t)) return bad('reserved')
  return ok(t)
}

export function validatePersonName(v: string): Result<string, 'required' | 'too-long' | 'control-chars'> {
  const t = v.trim()
  if (t === '') return bad('required')
  if (CONTROL.test(t)) return bad('control-chars')
  if ([...t].length > LIMITS.nameMax) return bad('too-long')
  return ok(t)
}

export function validateWorkEmail(v: string): Result<string, 'required' | 'too-long' | 'invalid'> {
  const t = v.trim()
  if (t === '') return bad('required')
  if (t.length > LIMITS.emailMax) return bad('too-long')
  if (!/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(t)) return bad('invalid')
  return ok(t)
}

export interface PasswordChecklist {
  readonly length: number
  readonly classes: { readonly upper: boolean; readonly lower: boolean; readonly digit: boolean; readonly special: boolean }
  readonly classCount: number
  readonly notEmail: boolean
  readonly lengthOk: boolean
  readonly ok: boolean
}

export function passwordChecklist(pw: string, policy: PasswordPolicy, email: string): PasswordChecklist {
  const length = [...pw].length
  const classes = {
    upper: /\p{Lu}/u.test(pw),
    lower: /\p{Ll}/u.test(pw),
    digit: /\p{Nd}/u.test(pw),
    // Stricter than needed on purpose (the BFF's definition is not in SB-1): not a letter, digit or space.
    special: /[^\p{L}\p{N}\s]/u.test(pw),
  }
  const classCount = Object.values(classes).filter(Boolean).length
  const notEmail = !(policy.notEmail && pw !== '' && pw.toLowerCase() === email.trim().toLowerCase())
  const lengthOk = length >= policy.minLength && length <= policy.maxLength
  return { length, classes, classCount, notEmail, lengthOk, ok: lengthOk && classCount >= policy.requireClasses && notEmail }
}

export function validatePassword(pw: string, policy: PasswordPolicy, email: string): Result<true, 'required' | 'too-short' | 'too-long' | 'too-few-classes' | 'is-email'> {
  if (pw === '') return bad('required')
  const c = passwordChecklist(pw, policy, email)
  if (c.length < policy.minLength) return bad('too-short')
  if (c.length > policy.maxLength) return bad('too-long')
  if (c.classCount < policy.requireClasses) return bad('too-few-classes')
  if (!c.notEmail) return bad('is-email')
  return ok(true)
}

export function validateTerms(accepted: boolean): Result<true, 'must-accept'> {
  return accepted ? ok(true) : bad('must-accept')
}

export function validateSeats(v: string | number, max: number): Result<number, 'required' | 'not-integer' | 'too-few' | 'too-many'> {
  if (typeof v === 'string' && v.trim() === '') return bad('required')
  const n = typeof v === 'number' ? v : Number(v.trim())
  if (!Number.isInteger(n)) return bad('not-integer')
  if (n < 1) return bad('too-few')
  if (n > max) return bad('too-many')
  return ok(n)
}

export function validatePlan(code: string, plans: readonly Plan[]): Result<Plan, 'unknown-plan'> {
  const p = plans.find((x) => x.code === code)
  return p ? ok(p) : bad('unknown-plan')
}

/** The plan whose code equals `q` (exact, case-sensitive), else the first plan. */
export function planFromQuery(q: string | null | undefined, plans: readonly Plan[]): Plan | undefined {
  return plans.find((p) => p.code === q) ?? plans[0]
}

export type FieldFailures = Partial<Record<FieldName, string>>

/** Every field rule in form order. Empty when the draft is submittable (apart from CAPTCHA and payment tokens). */
export function validateDraft(draft: SignupDraft, session: SignupSession, seatsMax: number, reserved: readonly string[] = RESERVED_SLUGS): FieldFailures {
  const f: Record<string, string> = {}
  const set = (name: FieldName, r: Result<unknown, string>) => {
    if (!r.ok) f[name] = r.failure
  }
  set('plan', validatePlan(draft.plan, session.plans))
  set('companyName', validateCompanyName(draft.companyName))
  set('slug', validateSlug(draft.slug, session.slugRules, reserved))
  set('adminName', validatePersonName(draft.adminName))
  set('adminEmail', validateWorkEmail(draft.adminEmail))
  set('password', validatePassword(draft.password, session.passwordPolicy, draft.adminEmail))
  set('acceptTerms', validateTerms(draft.acceptTerms))
  if (draft.mode === 'paid') {
    set('seats', validateSeats(draft.seats, seatsMax))
    if (!draft.paymentReady) f.payment = 'payment-incomplete'
  }
  return f
}

export type PlanSubmitFailure = FieldFailures
/** Builds the SB-2 body (plus `seats` and `payment_token` for SB-5). Strings are trimmed, the password is as typed. */
export function planSubmit(draft: SignupDraft, session: SignupSession, captchaToken: string, seatsMax: number, paymentToken?: string): { ok: true; body: SubmitBody } | { ok: false; failures: PlanSubmitFailure } {
  const failures: Record<string, string> = { ...validateDraft(draft, session, seatsMax) }
  if (captchaToken === '') failures.captcha = 'captcha-missing'
  if (draft.mode === 'paid' && !paymentToken) failures.payment = 'payment-incomplete'
  if (Object.keys(failures).length > 0) return { ok: false, failures }
  const body: SubmitBody = {
    company_name: draft.companyName.trim(),
    slug: draft.slug.trim(),
    admin_name: draft.adminName.trim(),
    admin_email: draft.adminEmail.trim(),
    password: draft.password,
    plan: draft.plan,
    accept_terms: true,
    terms_version: session.currentTermsVersion,
    captcha_token: captchaToken,
    ...(draft.mode === 'paid' ? { seats: Number(draft.seats.trim()), payment_token: paymentToken } : {}),
  }
  return { ok: true, body }
}

/** Up to 3 valid, distinct slugs; an invalid suggestion is dropped, never shown. */
export function suggestionsToChips(suggestions: readonly string[], rules: SlugRules): string[] {
  const out: string[] = []
  for (const s of suggestions) {
    if (out.length === 3) break
    if (validateSlug(s, rules, []).ok && !out.includes(s)) out.push(s)
  }
  return out
}
