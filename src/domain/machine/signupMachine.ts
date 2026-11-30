// The A1 state machine (LLD §6.4, ADR 0009): a pure reducer, (state, event) → state. Side effects (calls,
// CAPTCHA, timers) are started by useSignupFlow when a state is entered. Screens render a state and never
// decide transitions. Swagger additions (3-D Secure, CHARGE_EXPIRED, validationErrors) are in
// docs/lld-deviations.md #3-#5.
import type { FieldName, RateLimitScope, SignupDraft, SignupMode, SignupSession, SignupStatus, SubmitResult } from '../entities/types'
import type { SignupOutcome } from '../entities/SignupOutcome'
import type { SubmitKind } from '../events/signup-events'
import { planFromQuery, slugFromCompanyName, suggestionsToChips, validateDraft, type FieldFailures } from '../rules/signup-rules'

export const MAX_SLUG_ATTEMPTS = 5
export const SESSION_CAP_MS = 30 * 60 * 1000
export const POLL_DEFAULT_MS = 2000
export const POLL_FLOOR_MS = 1000
export const POLL_CEILING_MS = 10_000

export interface Notice {
  /** Catalogue key. */
  readonly key: string
  /** A server sentence, rendered as text, only where the spec makes it the content (400, SLUG_TAKEN). */
  readonly text?: string
}

export type LoadingReason = 'initial' | 'restart' | 'refresh-keep-draft'
export type StartAgainCause = 'expired' | 'not-found' | 'failed' | 'attempts'
export type TryAgainCause = 'session' | 'csrf' | 'unexpected' | 'invalid-state'

export type SignupState =
  | { readonly name: 'loading'; readonly reason: LoadingReason; readonly draft?: SignupDraft }
  | { readonly name: 'form'; readonly session: SignupSession; readonly draft: SignupDraft; readonly fieldErrors: FieldFailures; readonly notice?: Notice; readonly refreshed?: boolean; readonly retryAfterMs?: number }
  | { readonly name: 'submitting'; readonly session: SignupSession; readonly draft: SignupDraft; readonly kind: SubmitKind; readonly startedAt: number; readonly afterRefresh: boolean }
  | { readonly name: 'confirmingPayment'; readonly session: SignupSession; readonly draft: SignupDraft; readonly clientSecret: string; readonly expiresAt?: string }
  | { readonly name: 'provisioning'; readonly session: SignupSession; readonly draft: SignupDraft; readonly slug: string; readonly email: string; readonly kind: SubmitKind; readonly pollAfterMs: number; readonly startedAt: number; readonly polls: number }
  | { readonly name: 'chooseSlug'; readonly session: SignupSession; readonly draft: SignupDraft; readonly kind: SubmitKind; readonly suggestions: readonly string[]; readonly message?: string; readonly attemptsLeft: number; readonly notice?: Notice; readonly fromProvisioning: boolean }
  | { readonly name: 'choosingSlug'; readonly session: SignupSession; readonly draft: SignupDraft; readonly kind: SubmitKind; readonly slug: string; readonly attemptsLeft: number; readonly fromProvisioning: boolean }
  | { readonly name: 'done'; readonly kind: SubmitKind; readonly email: string; readonly slug?: string; readonly next: 'check_email' | 'sign_in'; readonly emailVerificationSent: boolean }
  | { readonly name: 'startAgain'; readonly cause: StartAgainCause }
  | { readonly name: 'emailUnavailable'; readonly session: SignupSession; readonly draft: SignupDraft }
  | { readonly name: 'changedDetails'; readonly originalEmail?: string }
  | { readonly name: 'wait'; readonly scope: RateLimitScope; readonly until: number; readonly session?: SignupSession; readonly draft?: SignupDraft }
  | { readonly name: 'tryAgain'; readonly cause: TryAgainCause; readonly traceId?: string }

export type SignupStateName = SignupState['name']

export type SignupEvent =
  | { readonly type: 'sessionLoaded'; readonly session: SignupSession; readonly planQuery?: string | null; readonly mode?: SignupMode; readonly paidAllowed?: boolean }
  | { readonly type: 'sessionFailed'; readonly outcome: SignupOutcome; readonly now: number }
  | { readonly type: 'edit'; readonly patch: Partial<SignupDraft> }
  | { readonly type: 'blur'; readonly field: FieldName; readonly seatsMax?: number }
  | { readonly type: 'submit'; readonly now: number; readonly seatsMax: number }
  | { readonly type: 'submitted'; readonly result: SubmitResult; readonly now: number }
  | { readonly type: 'failed'; readonly outcome: SignupOutcome; readonly now: number }
  | { readonly type: 'statusPolled'; readonly status: SignupStatus; readonly now: number }
  | { readonly type: 'statusFailed'; readonly outcome: SignupOutcome; readonly now: number }
  | { readonly type: 'chooseSlug'; readonly slug: string }
  | { readonly type: 'paymentConfirmed'; readonly now: number }
  | { readonly type: 'paymentFailed' }
  | { readonly type: 'waitElapsed' }
  | { readonly type: 'useDifferentEmail' }
  | { readonly type: 'restart' }
  | { readonly type: 'pageHide' }

export const initialState: SignupState = { name: 'loading', reason: 'initial' }

export function emptyDraft(session: SignupSession, planQuery: string | null | undefined, mode: SignupMode = 'trial'): SignupDraft {
  return {
    mode,
    plan: planFromQuery(planQuery, session.plans)?.code ?? '',
    companyName: '',
    slug: '',
    slugTouched: false,
    adminName: '',
    adminEmail: '',
    password: '',
    acceptTerms: false,
    seats: '1',
    paymentReady: false,
  }
}

const clearPassword = (d: SignupDraft): SignupDraft => (d.password === '' ? d : { ...d, password: '' })
const kindOf = (d: SignupDraft): SubmitKind => d.mode
export const clampPoll = (ms: number | undefined): number => Math.min(POLL_CEILING_MS, Math.max(POLL_FLOOR_MS, ms ?? POLL_DEFAULT_MS))

/** Wire field names → draft fields, for server validationErrors. */
const WIRE_FIELDS: Readonly<Record<string, FieldName>> = {
  company_name: 'companyName',
  slug: 'slug',
  admin_name: 'adminName',
  admin_email: 'adminEmail',
  password: 'password',
  accept_terms: 'acceptTerms',
  terms_version: 'acceptTerms',
  plan: 'plan',
  seats: 'seats',
  payment_token: 'payment',
  captcha_token: 'captcha',
}

function fromServerFields(fields: Readonly<Record<string, readonly string[]>>): FieldFailures {
  const out: Record<string, string> = {}
  for (const k of Object.keys(fields)) {
    const f = WIRE_FIELDS[k]
    if (f) out[f] = 'server'
  }
  return out
}

function finishSubmit(state: Extract<SignupState, { name: 'submitting' | 'choosingSlug' }>, result: SubmitResult, now: number, slug: string): SignupState {
  const email = state.draft.adminEmail.trim()
  const draft = clearPassword(state.draft)
  switch (result.kind) {
    case 'completed':
      return { name: 'done', kind: state.kind, email, slug: result.slug ?? slug, next: result.next, emailVerificationSent: result.emailVerificationSent }
    case 'provisioning':
      return { name: 'provisioning', session: state.session, draft, slug, email, kind: state.kind, pollAfterMs: clampPoll(result.pollAfterMs), startedAt: now, polls: 0 }
    case 'paymentActionRequired':
      return state.name === 'submitting'
        ? { name: 'confirmingPayment', session: state.session, draft: state.draft, clientSecret: result.clientSecret, expiresAt: result.expiresAt }
        : { name: 'tryAgain', cause: 'unexpected' }
  }
}

/** The outcome of a refused SB-2/SB-5 from `submitting`. */
function submittingFailed(s: Extract<SignupState, { name: 'submitting' }>, o: SignupOutcome, now: number): SignupState {
  const back = (notice: Notice, extra: Partial<Extract<SignupState, { name: 'form' }>> = {}): SignupState => ({ name: 'form', session: s.session, draft: s.draft, fieldErrors: {}, notice, ...extra })
  switch (o.kind) {
    case 'slugTaken':
      return { name: 'chooseSlug', session: s.session, draft: s.draft, kind: s.kind, suggestions: suggestionsToChips(o.suggestions, s.session.slugRules), message: o.message, attemptsLeft: MAX_SLUG_ATTEMPTS, fromProvisioning: false }
    case 'emailUnavailable':
      return { name: 'emailUnavailable', session: s.session, draft: clearPassword(s.draft) }
    case 'detailsChanged':
      return { name: 'changedDetails' }
    case 'invalidStateRetry':
      return back({ key: 'outcomes.invalidState' }, { retryAfterMs: o.retryAfterMs })
    case 'invalidState':
      return { name: 'tryAgain', cause: 'invalid-state' }
    case 'staleTerms': {
      const session = o.currentVersion ? { ...s.session, currentTermsVersion: o.currentVersion } : s.session
      return { name: 'form', session, draft: { ...s.draft, acceptTerms: false }, fieldErrors: {}, notice: { key: 'outcomes.staleTerms' } }
    }
    case 'rateLimited':
      return { name: 'wait', scope: o.scope, until: now + o.retryAfterSeconds * 1000, session: s.session, draft: s.draft }
    case 'sessionEnded':
      if (o.code === 'SIGNUP_NOT_FOUND') return { name: 'startAgain', cause: 'not-found' }
      return s.afterRefresh ? { name: 'tryAgain', cause: 'session' } : { name: 'loading', reason: 'refresh-keep-draft', draft: s.draft }
    case 'csrfInvalid':
      return s.afterRefresh ? { name: 'tryAgain', cause: 'csrf' } : { name: 'loading', reason: 'refresh-keep-draft', draft: s.draft }
    case 'captchaFailed':
      return back({ key: 'outcomes.captchaFailed' })
    case 'captchaUnavailable':
      return back({ key: 'outcomes.captchaUnavailable' })
    case 'paymentIncomplete':
      return back({ key: 'outcomes.paymentIncomplete' }, { fieldErrors: { payment: 'payment-incomplete' } })
    case 'paidDisabled':
      return { name: 'form', session: s.session, draft: { ...s.draft, mode: 'trial', paymentReady: false }, fieldErrors: {}, notice: { key: 'outcomes.paidDisabled' } }
    case 'paymentDeclined':
      return { name: 'form', session: s.session, draft: { ...s.draft, paymentReady: false }, fieldErrors: {}, notice: { key: 'outcomes.paymentDeclined' } }
    case 'chargeExpired':
      return { name: 'startAgain', cause: 'expired' }
    case 'validation':
      return { name: 'form', session: s.session, draft: s.draft, fieldErrors: fromServerFields(o.fieldErrors), notice: { key: 'outcomes.validation', text: o.detail ?? Object.values(o.fieldErrors).flat()[0] } }
    case 'unavailable':
      return back({ key: 'outcomes.unavailable' })
    case 'timeout':
      return back({ key: 'outcomes.timeout' })
    case 'network':
      return back({ key: 'outcomes.offline' })
    case 'unexpected':
      return { name: 'tryAgain', cause: 'unexpected', traceId: o.traceId }
  }
}

function choosingFailed(s: Extract<SignupState, { name: 'choosingSlug' }>, o: SignupOutcome, now: number): SignupState {
  const again = (notice?: Notice): SignupState => ({ name: 'chooseSlug', session: s.session, draft: s.draft, kind: s.kind, suggestions: [], attemptsLeft: s.attemptsLeft, notice, fromProvisioning: s.fromProvisioning })
  switch (o.kind) {
    case 'slugTaken': {
      const left = s.attemptsLeft - 1
      if (left <= 0) return { name: 'startAgain', cause: 'attempts' }
      return { name: 'chooseSlug', session: s.session, draft: s.draft, kind: s.kind, suggestions: suggestionsToChips(o.suggestions, s.session.slugRules), message: o.message, attemptsLeft: left, fromProvisioning: s.fromProvisioning }
    }
    case 'invalidState':
    case 'invalidStateRetry':
      // The conflict was found before the account existed: re-submit SB-2 with the new slug (needs the password).
      return s.fromProvisioning || s.draft.password === ''
        ? { name: 'tryAgain', cause: 'invalid-state' }
        : { name: 'submitting', session: s.session, draft: { ...s.draft, slug: s.slug, slugTouched: true }, kind: s.kind, startedAt: now, afterRefresh: false }
    case 'sessionEnded':
      return { name: 'startAgain', cause: o.code === 'SIGNUP_NOT_FOUND' ? 'not-found' : 'expired' }
    case 'csrfInvalid':
      return { name: 'tryAgain', cause: 'csrf' }
    case 'rateLimited':
      return { name: 'wait', scope: o.scope, until: now + o.retryAfterSeconds * 1000, session: s.session, draft: s.draft }
    case 'validation':
      return again({ key: 'outcomes.validation', text: o.detail })
    case 'unavailable':
      return again({ key: 'outcomes.unavailable' })
    case 'timeout':
      return again({ key: 'outcomes.timeout' })
    case 'network':
      return again({ key: 'outcomes.offline' })
    case 'chargeExpired':
      return { name: 'startAgain', cause: 'expired' }
    default:
      return { name: 'tryAgain', cause: 'unexpected', traceId: o.kind === 'unexpected' ? o.traceId : undefined }
  }
}

function polled(s: Extract<SignupState, { name: 'provisioning' }>, status: SignupStatus, now: number): SignupState {
  if (now - s.startedAt >= SESSION_CAP_MS && status.kind === 'provisioning') return { name: 'startAgain', cause: 'expired' }
  switch (status.kind) {
    case 'provisioning':
      return { ...s, pollAfterMs: clampPoll(status.pollAfterMs), polls: s.polls + 1 }
    case 'completed':
      return { name: 'done', kind: s.kind, email: s.email, slug: status.slug ?? s.slug, next: s.kind === 'paid' ? 'sign_in' : 'check_email', emailVerificationSent: true }
    case 'actionRequired':
      return { name: 'chooseSlug', session: s.session, draft: s.draft, kind: s.kind, suggestions: [], message: status.message, attemptsLeft: MAX_SLUG_ATTEMPTS, fromProvisioning: true }
    case 'failed':
      return { name: 'startAgain', cause: 'failed' }
  }
}

function edit(s: Extract<SignupState, { name: 'form' }>, patch: Partial<SignupDraft>): SignupState {
  let draft: SignupDraft = { ...s.draft, ...patch }
  if ('slug' in patch && !('companyName' in patch)) draft = { ...draft, slugTouched: true }
  if ('companyName' in patch && !draft.slugTouched) draft = { ...draft, slug: slugFromCompanyName(draft.companyName, s.session.slugRules) }
  // A field that already shows an error re-validates on input.
  const fresh = validateDraft(draft, s.session, Number.MAX_SAFE_INTEGER)
  const fieldErrors: Record<string, string> = {}
  for (const [k, v] of Object.entries(s.fieldErrors)) if (k in fresh) fieldErrors[k] = fresh[k as FieldName] ?? v
  return { ...s, draft, fieldErrors, retryAfterMs: undefined }
}

export function signupReducer(state: SignupState, event: SignupEvent): SignupState {
  if (event.type === 'pageHide') {
    return 'draft' in state && state.draft && state.draft.password !== '' ? ({ ...state, draft: clearPassword(state.draft) } as SignupState) : state
  }
  if (event.type === 'restart') return { name: 'loading', reason: 'restart' }

  switch (state.name) {
    case 'loading': {
      if (event.type === 'sessionLoaded') {
        const mode: SignupMode = event.mode === 'paid' && event.paidAllowed ? 'paid' : 'trial'
        if (state.reason === 'refresh-keep-draft' && state.draft) {
          const plan = event.session.plans.some((p) => p.code === state.draft?.plan) ? state.draft.plan : (planFromQuery(null, event.session.plans)?.code ?? '')
          return { name: 'form', session: event.session, draft: { ...state.draft, plan }, fieldErrors: {}, notice: { key: 'outcomes.sessionRefreshed' }, refreshed: true }
        }
        return { name: 'form', session: event.session, draft: emptyDraft(event.session, event.planQuery, mode), fieldErrors: {} }
      }
      if (event.type === 'sessionFailed') {
        const o = event.outcome
        if (o.kind === 'rateLimited') return { name: 'wait', scope: o.scope, until: event.now + o.retryAfterSeconds * 1000 }
        return { name: 'tryAgain', cause: 'session', traceId: o.kind === 'unexpected' ? o.traceId : undefined }
      }
      return state
    }
    case 'form': {
      if (event.type === 'edit') return edit(state, event.patch)
      if (event.type === 'blur') {
        const all = validateDraft(state.draft, state.session, event.seatsMax ?? Number.MAX_SAFE_INTEGER)
        const v = all[event.field]
        const fieldErrors = { ...state.fieldErrors }
        if (v) fieldErrors[event.field] = v
        else delete fieldErrors[event.field]
        return { ...state, fieldErrors }
      }
      if (event.type === 'submit') {
        const failures = validateDraft(state.draft, state.session, event.seatsMax)
        if (Object.keys(failures).length > 0) return { ...state, fieldErrors: failures, notice: undefined }
        return { name: 'submitting', session: state.session, draft: state.draft, kind: kindOf(state.draft), startedAt: event.now, afterRefresh: state.refreshed === true }
      }
      return state
    }
    case 'submitting': {
      if (event.type === 'submitted') return finishSubmit(state, event.result, event.now, state.draft.slug.trim())
      if (event.type === 'failed') return submittingFailed(state, event.outcome, event.now)
      return state
    }
    case 'confirmingPayment': {
      if (event.type === 'paymentConfirmed') return { name: 'submitting', session: state.session, draft: state.draft, kind: 'paid', startedAt: event.now, afterRefresh: false }
      if (event.type === 'paymentFailed') return { name: 'form', session: state.session, draft: { ...state.draft, paymentReady: false }, fieldErrors: {}, notice: { key: 'outcomes.paymentDeclined' } }
      if (event.type === 'failed') {
        if (event.outcome.kind === 'chargeExpired') return { name: 'startAgain', cause: 'expired' }
        return state
      }
      return state
    }
    case 'provisioning': {
      if (event.type === 'statusPolled') return polled(state, event.status, event.now)
      if (event.type === 'statusFailed') {
        const o = event.outcome
        if (o.kind === 'sessionEnded') return { name: 'startAgain', cause: o.code === 'SIGNUP_NOT_FOUND' ? 'not-found' : 'expired' }
        if (o.kind === 'unexpected') return { name: 'tryAgain', cause: 'unexpected', traceId: o.traceId }
        // Rate limit and transient faults: keep polling (the hook waits); nothing the user did.
        return state
      }
      return state
    }
    case 'chooseSlug': {
      if (event.type === 'chooseSlug') return { name: 'choosingSlug', session: state.session, draft: state.draft, kind: state.kind, slug: event.slug.trim(), attemptsLeft: state.attemptsLeft, fromProvisioning: state.fromProvisioning }
      return state
    }
    case 'choosingSlug': {
      if (event.type === 'submitted') return finishSubmit(state, event.result, event.now, state.slug)
      if (event.type === 'failed') return choosingFailed(state, event.outcome, event.now)
      return state
    }
    case 'wait': {
      if (event.type === 'waitElapsed') return state.session && state.draft ? { name: 'form', session: state.session, draft: state.draft, fieldErrors: {} } : { name: 'loading', reason: 'restart' }
      return state
    }
    case 'emailUnavailable': {
      if (event.type === 'useDifferentEmail') return { name: 'form', session: state.session, draft: { ...state.draft, adminEmail: '', password: '' }, fieldErrors: {} }
      return state
    }
    case 'done':
    case 'startAgain':
    case 'changedDetails':
    case 'tryAgain':
      return state
  }
}

/** Transitions out of `done` and the terminal outcome states are `restart` only (handled above). */
export const SESSION_STATES: readonly SignupStateName[] = ['form', 'submitting', 'confirmingPayment', 'provisioning', 'chooseSlug', 'choosingSlug', 'emailUnavailable']
