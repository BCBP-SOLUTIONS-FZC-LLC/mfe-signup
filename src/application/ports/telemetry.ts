// The port use cases and hooks record through; the adapter (infrastructure/telemetry) turns it into the
// Tier 3 iam_signup_* metrics (LLD §12.2).
import type { CaptchaOutcome, FailureReason, ProvisioningOutcome, Step, SubmitKind, SubmitOutcome } from '../../domain/events/signup-events'

export interface Measurement<O> {
  /** Finish once; a second call is ignored. */
  finish(outcome: O): void
}

export interface SignupTelemetry {
  step(step: Step, kind: SubmitKind): void
  failure(reason: FailureReason, kind: SubmitKind): void
  submitStarted(kind: SubmitKind): Measurement<SubmitOutcome>
  provisioningStarted(kind: SubmitKind): Measurement<ProvisioningOutcome>
  captchaStarted(): Measurement<CaptchaOutcome>
}
