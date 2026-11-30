// SignupPort over the SDK ApiClient (LLD §3, §4.3, §5.1). Same origin as the page: no tokens, no
// identity headers. `X-CSRF-Token` on every POST and never on a GET. A POST is never retried
// (retry: false): a re-submit is a user action with a new CAPTCHA token. Route templates start at /v1;
// the client adds the `/api` base.
import { createApiClient, type ApiClient } from '@bcbp-solutions-fzc-llc/frontend-sdk/http'
import { isProblemError } from '@bcbp-solutions-fzc-llc/frontend-sdk/problem'
import type { SignupPort, SubmitBody } from '../../domain/repositories/SignupPort'
import { SignupFailure } from '../../domain/entities/SignupOutcome'
import { APP_ID } from '../../shared/constants/app'
import { classify, problemReader } from './problem'
import { MalformedAnswer, toSession, toStatus, toSubmitResult } from './mappers'

const CSRF = 'X-CSRF-Token'

export function createSignupBff(client: ApiClient = createApiClient({ mfe: APP_ID })): SignupPort {
  async function guard<T>(call: () => Promise<T>, paid = false): Promise<T> {
    try {
      return await call()
    } catch (error) {
      if (problemReader.isAborted(error)) throw error
      if (error instanceof SignupFailure) throw error
      if (error instanceof MalformedAnswer) throw new SignupFailure({ kind: 'unexpected' })
      // SB-5 answers 404 when paid sign-up is switched off server-side (LLD §7.6; not in the Swagger, deviation #6).
      if (paid && isProblemError(error) && error.status === 404) throw new SignupFailure({ kind: 'paidDisabled' }, error.traceId)
      throw new SignupFailure(classify(error), isProblemError(error) ? error.traceId : undefined)
    }
  }
  const post = (template: `/${string}`, body: unknown, csrf: string, params?: Record<string, string>) =>
    client.post<unknown>(template, { body, headers: { [CSRF]: csrf }, retry: false, auth: false, ...(params ? { params } : {}) })

  return {
    startSession: () => guard(async () => toSession((await client.get<unknown>('/v1/signup/session', { auth: false })).data)),
    submitTrial: (body: SubmitBody, csrf) =>
      guard(async () => {
        const res = await post('/v1/signup/trial', body, csrf)
        return toSubmitResult(res.data, res.status)
      }),
    submitPaid: (body: SubmitBody, csrf) =>
      guard(async () => {
        const res = await post('/v1/signup/paid', body, csrf)
        return toSubmitResult(res.data, res.status)
      }, true),
    getStatus: (signupId) => guard(async () => toStatus((await client.get<unknown>('/v1/signup/:id/status', { params: { id: signupId }, auth: false })).data)),
    chooseSlug: (signupId, slug, csrf) =>
      guard(async () => {
        const res = await post('/v1/signup/:id/slug', { slug }, csrf, { id: signupId })
        return toSubmitResult(res.data, res.status)
      }),
  }
}
