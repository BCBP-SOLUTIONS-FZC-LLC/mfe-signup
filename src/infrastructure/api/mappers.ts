// Wire (snake_case, Swagger `signup-bff.swagger.yaml`) ⇄ domain (LLD §6.1; docs/lld-deviations.md #1, #2, #9).
// A malformed answer is a bug on the other side: the mappers throw `MalformedAnswer`, which the adapter
// reports as `unexpected`.
import type { SignupSession, SignupStatus, SubmitResult } from '../../domain/entities/types'

export class MalformedAnswer extends Error {
  readonly name = 'MalformedAnswer'
}

type Obj = Record<string, unknown>
const obj = (v: unknown, what: string): Obj => {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) throw new MalformedAnswer(`${what} is not an object`)
  return v as Obj
}
const str = (v: unknown, what: string): string => {
  if (typeof v !== 'string' || v === '') throw new MalformedAnswer(`${what} is missing`)
  return v
}
const int = (v: unknown, what: string): number => {
  if (typeof v !== 'number' || !Number.isInteger(v)) throw new MalformedAnswer(`${what} is not an integer`)
  return v
}
const optInt = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
const optStr = (v: unknown): string | undefined => (typeof v === 'string' && v !== '' ? v : undefined)

/** `noDoubleHyphen` is not on the wire (deviation #1): the platform rule is a domain constant. */
const NO_DOUBLE_HYPHEN = true

export function toSession(raw: unknown): SignupSession {
  const r = obj(raw, 'session')
  const captcha = obj(r.captcha, 'captcha')
  const pp = obj(r.password_policy, 'password_policy')
  const sr = obj(r.slug_rules, 'slug_rules')
  if (!Array.isArray(r.plans) || r.plans.length === 0) throw new MalformedAnswer('plans is empty')
  return {
    signupId: str(r.signup_id, 'signup_id'),
    csrfToken: str(r.csrf_token, 'csrf_token'),
    captcha: { provider: str(captcha.provider, 'captcha.provider'), siteKey: str(captcha.site_key, 'captcha.site_key') },
    plans: r.plans.map((p) => {
      const o = obj(p, 'plan')
      return { code: str(o.code, 'plan.code'), name: str(o.name, 'plan.name'), trialDays: int(o.trial_days, 'plan.trial_days') }
    }),
    passwordPolicy: {
      minLength: int(pp.min_length, 'password_policy.min_length'),
      maxLength: int(pp.max_length, 'password_policy.max_length'),
      requireClasses: int(pp.require_classes, 'password_policy.require_classes'),
      notEmail: pp.not_email === true,
    },
    slugRules: { pattern: str(sr.pattern, 'slug_rules.pattern'), minLength: int(sr.min, 'slug_rules.min'), maxLength: int(sr.max, 'slug_rules.max'), noDoubleHyphen: NO_DOUBLE_HYPHEN },
    currentTermsVersion: str(r.current_terms_version, 'current_terms_version'),
  }
}

/** SB-2, SB-4, SB-5 answers (201 and 202). `email_verification_sent` defaults to true when absent (§16 #20). */
export function toSubmitResult(raw: unknown, httpStatus: number): SubmitResult {
  const r = obj(raw, 'answer')
  const status = r.status
  if (status === 'payment_action_required') {
    const action = obj(r.action, 'action')
    if (action.type !== '3ds') throw new MalformedAnswer('unknown payment action')
    return { kind: 'paymentActionRequired', clientSecret: str(action.client_secret, 'action.client_secret'), expiresAt: optStr(r.expires_at) }
  }
  if (httpStatus === 202 || status === 'provisioning') return { kind: 'provisioning', pollAfterMs: optInt(r.poll_after_ms) ?? 2000 }
  const next = r.next === 'sign_in' ? 'sign_in' : 'check_email'
  return { kind: 'completed', emailVerificationSent: r.email_verification_sent !== false, next, slug: optStr(r.slug) }
}

export function toStatus(raw: unknown): SignupStatus {
  const r = obj(raw, 'status')
  switch (r.status) {
    case 'provisioning':
      return { kind: 'provisioning', pollAfterMs: optInt(r.poll_after_ms) ?? 2000 }
    case 'completed':
      return { kind: 'completed', slug: optStr(r.slug) }
    case 'action_required':
      if (r.action !== 'choose_slug') throw new MalformedAnswer('unknown action')
      return { kind: 'actionRequired', action: 'choose_slug', message: optStr(r.message) }
    case 'failed':
      return { kind: 'failed' }
    default:
      throw new MalformedAnswer('unknown status')
  }
}
