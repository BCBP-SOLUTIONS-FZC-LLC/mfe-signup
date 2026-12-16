// How a failed call is read (LLD §11). The implementation knows the SDK's error classes
// (infrastructure/api/problem.ts); hooks and screens only see this port.
import type { SignupOutcome } from '../../domain/entities/SignupOutcome'
import type { FailureReason } from '../../domain/events/signup-events'

export interface ProblemReader {
  /** The classified outcome of any thrown value; unknown things are `unexpected`. */
  classify(error: unknown): SignupOutcome
  /** The metric reason for an outcome. */
  reasonOf(outcome: SignupOutcome): FailureReason
  /** The catalogue key for an outcome's message. */
  messageKey(outcome: SignupOutcome): string
  /** True when the caller aborted: not a failure at all. */
  isAborted(error: unknown): boolean
}
