// Use cases (LLD §3): the one place a sign-up step touches the port, CAPTCHA, payment and telemetry.
// Every failure leaves as a `SignupFailure`. A CAPTCHA token is fetched for every SB-2/SB-5 and reset
// after the answer, whatever it is (single use, LLD §4.3).
import { SignupFailure } from '../../domain/entities/SignupOutcome'
import type { SignupDraft, SignupSession, SignupStatus, SubmitResult } from '../../domain/entities/types'
import type { SubmitKind } from '../../domain/events/signup-events'
import type { SignupPort } from '../../domain/repositories/SignupPort'
import { planSubmit } from '../../domain/rules/signup-rules'
import type { CaptchaPort } from '../ports/captcha'
import type { PaymentPort } from '../ports/payment'
import type { ProblemReader } from '../ports/problems'
import type { SignupOptions } from '../ports/options'
import type { SignupTelemetry } from '../ports/telemetry'

export interface UseCaseDeps {
  readonly signup: SignupPort
  readonly captcha: CaptchaPort
  readonly payment: PaymentPort
  readonly telemetry: SignupTelemetry
  readonly problems: ProblemReader
  readonly options: SignupOptions
}

export interface UseCases {
  startSession(): Promise<SignupSession>
  submit(draft: SignupDraft, session: SignupSession): Promise<SubmitResult>
  getStatus(signupId: string): Promise<SignupStatus>
  chooseSlug(session: SignupSession, slug: string, kind: SubmitKind): Promise<SubmitResult>
  confirmPayment(clientSecret: string): Promise<boolean>
}

export function createUseCases(d: UseCaseDeps): UseCases {
  const record = (error: unknown, kind: SubmitKind) => {
    if (d.problems.isAborted(error)) return
    const outcome = error instanceof SignupFailure ? error.outcome : d.problems.classify(error)
    d.telemetry.failure(d.problems.reasonOf(outcome), kind)
  }
  return {
    async startSession() {
      try {
        const session = await d.signup.startSession()
        d.telemetry.step('session_started', 'trial')
        return session
      } catch (error) {
        record(error, 'trial')
        throw error
      }
    },

    async submit(draft, session) {
      const kind: SubmitKind = draft.mode
      const timer = d.telemetry.submitStarted(kind)
      d.telemetry.step('form_submitted', kind)
      try {
        // Payment first (a declined card must not burn a CAPTCHA token), then the bot check.
        let paymentToken: string | undefined
        if (kind === 'paid') {
          try {
            paymentToken = await d.payment.createToken()
          } catch {
            throw new SignupFailure({ kind: 'paymentIncomplete' })
          }
        }
        const captchaTimer = d.telemetry.captchaStarted()
        let captchaToken: string
        try {
          captchaToken = await d.captcha.token()
          captchaTimer.finish('success')
        } catch {
          captchaTimer.finish('failure')
          throw new SignupFailure({ kind: 'captchaUnavailable' })
        }
        const plan = planSubmit(draft, session, captchaToken, d.options.seatsMax, paymentToken)
        if (!plan.ok) throw new SignupFailure({ kind: 'validation', fieldErrors: {} })
        const result = kind === 'paid' ? await d.signup.submitPaid(plan.body, session.csrfToken) : await d.signup.submitTrial(plan.body, session.csrfToken)
        timer.finish('success')
        if (result.kind === 'completed') d.telemetry.step('completed', kind)
        else if (result.kind === 'provisioning') d.telemetry.step('provisioning', kind)
        return result
      } catch (error) {
        const outcome = error instanceof SignupFailure ? error.outcome : d.problems.classify(error)
        timer.finish(['unavailable', 'unexpected', 'network', 'timeout'].includes(outcome.kind) ? 'error' : 'failure')
        record(error, kind)
        throw error
      } finally {
        d.captcha.reset()
      }
    },

    getStatus: (signupId) => d.signup.getStatus(signupId),

    async chooseSlug(session, slug, kind) {
      d.telemetry.step('slug_submitted', kind)
      try {
        const result = await d.signup.chooseSlug(session.signupId, slug, session.csrfToken)
        if (result.kind === 'completed') d.telemetry.step('completed', kind)
        return result
      } catch (error) {
        record(error, kind)
        throw error
      }
    },

    confirmPayment: (clientSecret) => d.payment.confirmAction(clientSecret),
  }
}
