// The machine plus its effects (LLD §3, §7). The reducer decides every transition; this hook only starts the
// call a state calls for, once per entry (a ref guards StrictMode's second effect run), and feeds the answer
// back as an event. Nothing here retries a POST: a re-submit is always the user's action.
import { useCallback, useEffect, useReducer, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import { SignupFailure, type SignupOutcome } from '../../domain/entities/SignupOutcome'
import type { FieldName, SignupDraft, SignupStatus } from '../../domain/entities/types'
import { initialState, signupReducer, type SignupEvent, type SignupState } from '../../domain/machine/signupMachine'
import { useSignupServices } from './services'

const outcomeOf = (error: unknown, classify: (e: unknown) => SignupOutcome): SignupOutcome => (error instanceof SignupFailure ? error.outcome : classify(error))

export function useSignupFlow() {
  const s = useSignupServices()
  const [state, dispatchRaw] = useReducer(signupReducer, initialState)
  const latest = useRef<SignupState>(state)
  useEffect(() => {
    latest.current = state
  }, [state])
  const started = useRef<SignupState | null>(null)

  const dispatch = useCallback((e: SignupEvent) => dispatchRaw(e), [])
  /** Delivers an answer only if the state that asked for it is still current. */
  const deliver = useCallback((from: SignupState, e: SignupEvent) => {
    if (latest.current === from) dispatchRaw(e)
  }, [])

  // One call per state entry.
  useEffect(() => {
    if (started.current === state) return
    const now = () => s.clock.now()
    switch (state.name) {
      case 'loading': {
        started.current = state
        const { plan, mode } = s.browser.query()
        s.useCases
          .startSession()
          .then((session) => {
            void s.captcha.ready(session.captcha.siteKey)
            deliver(state, { type: 'sessionLoaded', session, planQuery: plan, mode: mode === 'paid' ? 'paid' : 'trial', paidAllowed: s.options.paidEnabled })
          })
          .catch((error) => deliver(state, { type: 'sessionFailed', outcome: outcomeOf(error, s.problems.classify), now: now() }))
        break
      }
      case 'submitting': {
        started.current = state
        s.useCases
          .submit(state.draft, state.session)
          .then((result) => deliver(state, { type: 'submitted', result, now: now() }))
          .catch((error) => {
            if (!s.problems.isAborted(error)) deliver(state, { type: 'failed', outcome: outcomeOf(error, s.problems.classify), now: now() })
          })
        break
      }
      case 'choosingSlug': {
        started.current = state
        s.useCases
          .chooseSlug(state.session, state.slug, state.kind)
          .then((result) => deliver(state, { type: 'submitted', result, now: now() }))
          .catch((error) => {
            if (!s.problems.isAborted(error)) deliver(state, { type: 'failed', outcome: outcomeOf(error, s.problems.classify), now: now() })
          })
        break
      }
      case 'confirmingPayment': {
        started.current = state
        s.useCases
          .confirmPayment(state.clientSecret)
          .then((ok) => deliver(state, ok ? { type: 'paymentConfirmed', now: now() } : { type: 'paymentFailed' }))
          .catch(() => deliver(state, { type: 'paymentFailed' }))
        break
      }
      case 'chooseSlug':
        started.current = state
        s.telemetry.step('slug_requested', state.kind)
        break
    }
  }, [state, s, deliver])

  // A declined card: the card element is cleared so the user types another one (LLD §7.6).
  const declined = state.name === 'form' && state.notice?.key === 'outcomes.paymentDeclined'
  useEffect(() => {
    if (declined) s.payment.clear()
  }, [declined, state, s.payment])

  // A1.9 "wait": the screen counts down and enables its button at zero; the button sends `waitElapsed`.

  // `INVALID_STATE` with retry_after_ms: the form's submit stays disabled until it elapses (see `retryReady`).

  // Leaving while a call or provisioning is under way asks first; the password goes when the page hides.
  const busy = ['submitting', 'choosingSlug', 'provisioning', 'confirmingPayment'].includes(state.name)
  useEffect(() => {
    s.browser.guardUnload(busy)
    return () => s.browser.guardUnload(false)
  }, [busy, s.browser])
  useEffect(() => s.browser.onPageHide(() => dispatchRaw({ type: 'pageHide' })), [s.browser])

  // Provisioning duration (LLD §12.2): from the 202 to the terminal answer, or page hide.
  const provisioning = useRef<{ finish(o: 'completed' | 'failed' | 'abandoned'): void } | null>(null)
  useEffect(() => {
    if (state.name === 'provisioning') {
      provisioning.current ??= s.telemetry.provisioningStarted(state.kind)
    } else if (provisioning.current) {
      provisioning.current.finish(state.name === 'done' ? 'completed' : state.name === 'startAgain' || state.name === 'tryAgain' ? 'failed' : 'completed')
      provisioning.current = null
    }
  }, [state, s.telemetry])
  useEffect(() => s.browser.onPageHide(() => provisioning.current?.finish('abandoned')), [s.browser])

  // SB-3 polling (never faster than poll_after_ms; a hidden tab still finishes).
  const polling = state.name === 'provisioning' ? state : undefined
  const initialAt = useRef(0)
  const handledAt = useRef(0)
  const status = useQuery<SignupStatus>({
    queryKey: ['signup', 'status', polling?.session.signupId],
    queryFn: () => s.useCases.getStatus(polling!.session.signupId),
    enabled: polling !== undefined,
    initialData: () => {
      initialAt.current = s.clock.now()
      return { kind: 'provisioning', pollAfterMs: polling?.pollAfterMs ?? 2000 } as SignupStatus
    },
    initialDataUpdatedAt: () => initialAt.current || s.clock.now(),
    staleTime: polling?.pollAfterMs ?? 2000,
    refetchInterval: (q) => {
      const err = q.state.error
      if (err instanceof SignupFailure && err.outcome.kind === 'rateLimited') return err.outcome.retryAfterSeconds * 1000
      return polling?.pollAfterMs ?? 2000
    },
    refetchIntervalInBackground: true,
    retry: false,
    gcTime: 0,
  })
  useEffect(() => {
    if (!polling) return
    if (status.dataUpdatedAt > handledAt.current && status.dataUpdatedAt !== initialAt.current && status.data) {
      handledAt.current = status.dataUpdatedAt
      dispatchRaw({ type: 'statusPolled', status: status.data, now: s.clock.now() })
    }
  }, [status.dataUpdatedAt, status.data, polling, s.clock])
  const lastErrorAt = useRef(0)
  useEffect(() => {
    if (!polling || !status.error || status.errorUpdatedAt === lastErrorAt.current) return
    lastErrorAt.current = status.errorUpdatedAt
    if (!s.problems.isAborted(status.error)) dispatchRaw({ type: 'statusFailed', outcome: outcomeOf(status.error, s.problems.classify), now: s.clock.now() })
  }, [status.errorUpdatedAt, status.error, polling, s.problems, s.clock])

  return {
    state,
    edit: (patch: Partial<SignupDraft>) => dispatch({ type: 'edit', patch }),
    blur: (field: FieldName) => dispatch({ type: 'blur', field, seatsMax: s.options.seatsMax }),
    submit: () => dispatch({ type: 'submit', now: s.clock.now(), seatsMax: s.options.seatsMax }),
    chooseSlug: (slug: string) => dispatch({ type: 'chooseSlug', slug }),
    useDifferentEmail: () => dispatch({ type: 'useDifferentEmail' }),
    waitElapsed: () => dispatch({ type: 'waitElapsed' }),
    restart: () => {
      // The funnel's "started again": from the session-ended, done and changed-details screens (not "Try again").
      if (['startAgain', 'done', 'changedDetails'].includes(latest.current.name)) s.telemetry.step('started_again', 'trial')
      dispatch({ type: 'restart' })
    },
  }
}
