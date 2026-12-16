import type { SignupDraft, SignupSession } from '../../src/domain/entities/types'

export const session: SignupSession = {
  signupId: 's-1',
  csrfToken: 'csrf-1',
  captcha: { provider: 'turnstile', siteKey: 'site' },
  plans: [
    { code: 'starter', name: 'Starter', trialDays: 14 },
    { code: 'pro', name: 'Pro', trialDays: 14 },
  ],
  passwordPolicy: { minLength: 12, maxLength: 128, requireClasses: 3, notEmail: true },
  slugRules: { pattern: '^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$', minLength: 3, maxLength: 30, noDoubleHyphen: true },
  currentTermsVersion: '2026-11',
}

export const goodDraft: SignupDraft = {
  mode: 'trial',
  plan: 'starter',
  companyName: 'Acme Corp',
  slug: 'acme-corp',
  slugTouched: false,
  adminName: 'Ada Admin',
  adminEmail: 'ada@acme.com',
  password: 'Correct-Horse-9',
  acceptTerms: true,
  seats: '1',
  paymentReady: false,
}
