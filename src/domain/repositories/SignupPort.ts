import type { SignupSession, SignupStatus, SubmitResult } from '../entities/types'

/** The one port to the Signup BFF (LLD §6.2). Failures are thrown as `SignupFailure`. */
export interface SubmitBody {
  readonly company_name: string
  readonly slug: string
  readonly admin_name: string
  readonly admin_email: string
  readonly password: string
  readonly plan: string
  readonly accept_terms: true
  readonly terms_version: string
  readonly captcha_token: string
  readonly seats?: number
  readonly payment_token?: string
}

export interface SignupPort {
  startSession(): Promise<SignupSession>
  submitTrial(body: SubmitBody, csrf: string): Promise<SubmitResult>
  submitPaid(body: SubmitBody, csrf: string): Promise<SubmitResult>
  getStatus(signupId: string): Promise<SignupStatus>
  chooseSlug(signupId: string, slug: string, csrf: string): Promise<SubmitResult>
}
