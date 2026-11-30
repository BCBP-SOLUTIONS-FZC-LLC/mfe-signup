// Domain types (LLD §6.1). Wire names are mapped in infrastructure/api/mappers.ts.
import type { RateLimitScope } from '../vocabulary'

export interface Plan {
  readonly code: string
  readonly name: string
  readonly trialDays: number
}

export interface PasswordPolicy {
  readonly minLength: number
  readonly maxLength: number
  readonly requireClasses: number
  readonly notEmail: boolean
}

export interface SlugRules {
  readonly pattern: string
  readonly minLength: number
  readonly maxLength: number
  readonly noDoubleHyphen: boolean
}

export interface SignupSession {
  readonly signupId: string
  /** Kept in memory, never logged. */
  readonly csrfToken: string
  readonly captcha: { readonly provider: string; readonly siteKey: string }
  readonly plans: readonly Plan[]
  readonly passwordPolicy: PasswordPolicy
  readonly slugRules: SlugRules
  readonly currentTermsVersion: string
}

export type SignupMode = 'trial' | 'paid'

export interface SignupDraft {
  readonly mode: SignupMode
  readonly plan: string
  readonly companyName: string
  readonly slug: string
  /** The user edited the address: stops auto-derivation. */
  readonly slugTouched: boolean
  readonly adminName: string
  readonly adminEmail: string
  /** Memory only (ADR 0011). */
  readonly password: string
  readonly acceptTerms: boolean
  /** Raw input of the seats field (paid). */
  readonly seats: string
  /** The Stripe element is complete (paid). */
  readonly paymentReady: boolean
}

export type FieldName = 'plan' | 'companyName' | 'slug' | 'adminName' | 'adminEmail' | 'password' | 'acceptTerms' | 'seats' | 'payment' | 'captcha'

export type SubmitResult =
  | { readonly kind: 'completed'; readonly emailVerificationSent: boolean; readonly next: 'check_email' | 'sign_in'; readonly slug?: string }
  | { readonly kind: 'provisioning'; readonly pollAfterMs: number }
  | { readonly kind: 'paymentActionRequired'; readonly clientSecret: string; readonly expiresAt?: string }

export type SignupStatus =
  | { readonly kind: 'provisioning'; readonly pollAfterMs: number }
  | { readonly kind: 'completed'; readonly slug?: string }
  | { readonly kind: 'actionRequired'; readonly action: 'choose_slug'; readonly message?: string }
  | { readonly kind: 'failed' }

export type { RateLimitScope }
