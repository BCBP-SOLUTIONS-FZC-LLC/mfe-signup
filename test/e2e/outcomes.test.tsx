import { afterEach, describe, expect, it, rs } from '@rstest/core'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { MockRequest, MockResponse } from '../../dev/mock-bff/handler'
import { renderApp } from '../fixtures/app'
import { fillAndSubmit, headingText } from './helpers'

afterEach(() => rs.unstubAllGlobals())

const problem = (status: number, errorCode: string, extra: Record<string, unknown> = {}): MockResponse => ({
  status,
  headers: { 'content-type': 'application/problem+json' },
  body: { type: 'about:blank', title: errorCode, status, errorCode, traceId: 'trace-xyz', ...extra },
})
const isTrial = (r: MockRequest) => r.method === 'POST' && r.path.endsWith('/trial')
const isSlug = (r: MockRequest) => r.method === 'POST' && r.path.endsWith('/slug')
/** Answers the first `n` matching requests with `make()`, then passes through. */
const first = (n: number, match: (r: MockRequest) => boolean, make: (r: MockRequest, i: number) => MockResponse) => {
  let i = 0
  return (r: MockRequest) => (match(r) && i < n ? make(r, i++) : undefined)
}

/** The first interceptor that answers wins; each keeps its own count. */
const chain = (...fns: ((r: MockRequest) => MockResponse | undefined)[]) => (r: MockRequest) => fns.reduce<MockResponse | undefined>((out, f) => out ?? f(r), undefined)

describe('slug conflicts (A1.4)', () => {
  it('SLUG_TAKEN → chips → one click → SB-4 → Check your email', async () => {
    const app = renderApp({ scenario: 'slug-taken' })
    const user = userEvent.setup()
    await fillAndSubmit(user)
    await headingText('Choose another workspace address')
    expect(screen.getByText('That address is taken.')).toBeInTheDocument()
    expect(screen.getByText('5 tries left')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'app.example.com/t/acme-corp-1' }))
    await headingText('Check your email')
    const slugCall = app.posts().find((r) => r.path.endsWith('/slug'))!
    expect(slugCall.body).toEqual({ slug: 'acme-corp-1' })
    expect(slugCall.headers['x-csrf-token']).toBe('csrf_1')
    expect(slugCall.path).toContain('/su_1/slug')
    expect(app.rec.telemetry).toEqual(expect.arrayContaining(['step:slug_requested:trial', 'step:slug_submitted:trial']))
  })

  it('a hostile suggestion is dropped, never shown', async () => {
    renderApp({ scenario: 'default', intercept: first(1, isTrial, () => problem(409, 'SLUG_TAKEN', { suggestions: ['<img src=x onerror=alert(1)>', 'acme-ok'], message: '<b>taken</b>' })) })
    await fillAndSubmit(userEvent.setup())
    await headingText('Choose another workspace address')
    expect(screen.queryByText(/onerror/)).toBeNull()
    expect(screen.getByRole('button', { name: 'app.example.com/t/acme-ok' })).toBeInTheDocument()
    expect(screen.getByText('<b>taken</b>')).toBeInTheDocument() // as text
  })

  it('a typed address is validated before anything is sent', async () => {
    const app = renderApp({ intercept: first(1, isTrial, () => problem(409, 'SLUG_TAKEN', { suggestions: [] })) })
    const user = userEvent.setup()
    await fillAndSubmit(user)
    await headingText('Choose another workspace address')
    const before = app.posts().length
    await user.type(screen.getByLabelText('Another address'), 'Bad Slug')
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(await screen.findByText(/lower-case letters, numbers and single hyphens/i)).toBeInTheDocument()
    expect(app.posts()).toHaveLength(before)
  })

  it('SLUG_TAKEN → typed slug → INVALID_STATE (no account yet) → SB-2 re-sent with the new slug and a new CAPTCHA token', async () => {
    const app = renderApp({ intercept: chain(first(1, isTrial, () => problem(409, 'SLUG_TAKEN', { suggestions: [] })), first(1, isSlug, () => problem(409, 'INVALID_STATE'))) })
    const user = userEvent.setup()
    await fillAndSubmit(user)
    await headingText('Choose another workspace address')
    await user.type(screen.getByLabelText('Another address'), 'acme-two')
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    await headingText('Check your email')
    const trials = app.posts().filter((r) => r.path.endsWith('/trial'))
    expect(trials).toHaveLength(2)
    expect(trials[1]!.body).toMatchObject({ slug: 'acme-two', password: 'Correct-Horse-9' })
    expect(trials[1]!.body).not.toEqual(trials[0]!.body)
    expect((trials[1]!.body as { captcha_token: string }).captcha_token).not.toBe((trials[0]!.body as { captcha_token: string }).captcha_token)
  })

  it('five taken tries end at Start again', async () => {
    renderApp({ intercept: chain(first(1, isTrial, () => problem(409, 'SLUG_TAKEN', { suggestions: [] })), first(9, isSlug, () => problem(409, 'SLUG_TAKEN', { suggestions: [] }))) })
    const user = userEvent.setup()
    await fillAndSubmit(user)
    for (let i = 1; i <= 5; i++) {
      await headingText('Choose another workspace address')
      await waitFor(() => expect(screen.getByLabelText('Another address')).toBeEnabled())
      await user.type(screen.getByLabelText('Another address'), `taken-${i}`)
      await user.click(screen.getByRole('button', { name: 'Continue' }))
    }
    await headingText('Your sign-up session ended')
    expect(screen.getByText(/couldn't find a free address/)).toBeInTheDocument()
  }, 20000)

  it('SB-3 action_required choose_slug → A1.4', async () => {
    renderApp({ scenario: 'slug-taken-late' })
    await fillAndSubmit(userEvent.setup())
    await headingText('Setting up your workspace…')
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Choose another workspace address' })).toBeInTheDocument(), { timeout: 5000 })
  }, 15000)
})

describe('refusals', () => {
  it('EMAIL_UNAVAILABLE and TRIAL_NOT_ELIGIBLE render identical DOM (anti-enumeration)', async () => {
    const dom: string[] = []
    for (const scenario of ['email-unavailable', 'trial-not-eligible']) {
      const app = renderApp({ scenario })
      await fillAndSubmit(userEvent.setup())
      await headingText("This email can't be used to start a trial")
      dom.push(app.container.innerHTML)
      expect(app.rec.telemetry).toContain('failure:email_unavailable:trial')
      expect(screen.getAllByRole('link', { name: 'Sign in' }).map((a) => a.getAttribute('href'))).toContain('https://app.example.com/login')
      app.unmount()
      rs.unstubAllGlobals()
    }
    expect(dom[0]).toBe(dom[1])
  })

  it('"Use a different email" returns to the form with the email and password cleared', async () => {
    renderApp({ scenario: 'email-unavailable' })
    const user = userEvent.setup()
    await fillAndSubmit(user)
    await headingText("This email can't be used to start a trial")
    await user.click(screen.getByRole('button', { name: 'Use a different email' }))
    await waitFor(() => expect(screen.getByLabelText('Work email')).toHaveValue(''))
    expect(screen.getByLabelText('Password')).toHaveValue('')
    expect(screen.getByLabelText('Company name')).toHaveValue('Acme Corp')
  })

  it('details_changed → A1.8', async () => {
    renderApp({ scenario: 'details-changed' })
    await fillAndSubmit(userEvent.setup())
    await headingText("You've already started a sign-up")
    expect(screen.getByText(/Check your email for a verification email/)).toBeInTheDocument()
  })

  it('429 ip: a countdown, and Try again is disabled until it ends', async () => {
    renderApp({ intercept: first(1, isTrial, () => problem(429, 'RATE_LIMITED', { scope: 'ip', retry_after_seconds: 120 })) })
    await fillAndSubmit(userEvent.setup())
    await headingText('Please wait a moment')
    expect(screen.getByText(/Too many sign-ups from your network — try again in 2 minutes/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeDisabled()
  })

  it('429 email', async () => {
    renderApp({ intercept: first(1, isTrial, () => problem(429, 'RATE_LIMITED', { scope: 'email', retry_after_seconds: 60 })) })
    await fillAndSubmit(userEvent.setup())
    await headingText('Please wait a moment')
    expect(screen.getByText('Too many attempts for this email today.')).toBeInTheDocument()
  })

  it('429 over: Try again returns to the form with every field kept', async () => {
    const app = renderApp({ intercept: first(1, isTrial, () => problem(429, 'RATE_LIMITED', { scope: 'email', retry_after_seconds: 1 })) })
    const user = userEvent.setup()
    await fillAndSubmit(user)
    await headingText('Please wait a moment')
    app.advanceClock(2000)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled(), { timeout: 4000 })
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByLabelText('Work email')).toHaveValue('ada@acme.com')
  }, 15000)

  it('503: nothing was created; same signup, a new CAPTCHA token, no duplicate account', async () => {
    const app = renderApp({ intercept: first(1, isTrial, () => problem(503, 'DEPENDENCY_UNAVAILABLE')) })
    const user = userEvent.setup()
    await fillAndSubmit(user)
    await screen.findByText('Nothing was created. Try again.')
    expect(screen.getByLabelText('Company name')).toHaveValue('Acme Corp')
    await user.click(screen.getByRole('button', { name: 'Start free trial' }))
    await headingText('Check your email')
    const trials = app.posts().filter((r) => r.path.endsWith('/trial'))
    expect(trials).toHaveLength(2) // never retried by the client
    expect(trials[0]!.headers['x-csrf-token']).toBe(trials[1]!.headers['x-csrf-token'])
    expect((trials[0]!.body as { captcha_token: string }).captcha_token).not.toBe((trials[1]!.body as { captcha_token: string }).captcha_token)
    expect(app.rec.requests.filter((r) => r.path.endsWith('/session'))).toHaveLength(1)
  })

  it('CAPTCHA_FAILED: form kept, message shown', async () => {
    renderApp({ intercept: first(1, isTrial, () => problem(403, 'CAPTCHA_FAILED')) })
    await fillAndSubmit(userEvent.setup())
    await screen.findByText("We couldn't verify you're human — try again.")
    expect(screen.getByLabelText('Password')).toHaveValue('Correct-Horse-9')
  })

  it('session expired while on the form: refreshed once, every field kept (password too), submit again works', async () => {
    const app = renderApp({ intercept: first(1, isTrial, () => problem(401, 'SESSION_EXPIRED')) })
    const user = userEvent.setup()
    await fillAndSubmit(user)
    await screen.findByText(/Your session timed out. We've refreshed it/)
    expect(screen.getByLabelText('Company name')).toHaveValue('Acme Corp')
    expect(screen.getByLabelText('Password')).toHaveValue('Correct-Horse-9')
    expect(app.rec.requests.filter((r) => r.path.endsWith('/session'))).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Start free trial' }))
    await headingText('Check your email')
    const trials = app.posts().filter((r) => r.path.endsWith('/trial'))
    expect(trials[1]!.headers['x-csrf-token']).toBe('csrf_2')
  })

  it('a second 401 in a row is A1.10, not a loop', async () => {
    const app = renderApp({ intercept: first(2, isTrial, () => problem(401, 'SESSION_EXPIRED')) })
    const user = userEvent.setup()
    await fillAndSubmit(user)
    await screen.findByText(/We've refreshed it/)
    await user.click(screen.getByRole('button', { name: 'Start free trial' }))
    await headingText('Something went wrong')
    expect(app.rec.requests.filter((r) => r.path.endsWith('/session'))).toHaveLength(2)
  })

  it('stale terms: the checkbox is unticked and the new version is sent after re-accepting', async () => {
    const app = renderApp({ intercept: first(1, isTrial, () => problem(400, 'TERMS_STALE', { current_version: '2026-12' })) })
    const user = userEvent.setup()
    await fillAndSubmit(user)
    await screen.findByText('The terms have changed — please review and accept again.')
    expect(screen.getByLabelText(/I agree to the Terms of Service/)).not.toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Start free trial' }))
    expect((await screen.findAllByText('You need to accept the Terms of Service.')).length).toBeGreaterThan(0)
    await user.click(screen.getByLabelText(/I agree to the Terms of Service/))
    await user.click(screen.getByRole('button', { name: 'Start free trial' }))
    await waitFor(() => expect(app.posts().filter((r) => r.path.endsWith('/trial'))).toHaveLength(2))
    expect((app.posts().filter((r) => r.path.endsWith('/trial'))[1]!.body as { terms_version: string }).terms_version).toBe('2026-12')
  })

  it('a server 400 with field errors lands on the right fields, its sentence shown as text', async () => {
    renderApp({ intercept: first(1, isTrial, () => problem(400, 'VALIDATION_FAILED', { detail: 'Slug <b>bad</b>', validationErrors: [{ field: 'slug', message: 'is invalid' }] })) })
    await fillAndSubmit(userEvent.setup())
    await screen.findByText('Slug <b>bad</b>')
    expect(screen.getByLabelText('Workspace address')).toHaveAttribute('aria-invalid', 'true')
  })

  it('SB-3 failed → Start again with the verification-email hint', async () => {
    renderApp({ scenario: 'provisioning', intercept: (r) => (r.path.endsWith('/status') ? { status: 200, headers: { 'content-type': 'application/json' }, body: { signup_id: 'su_1', status: 'failed' } } : undefined) })
    await fillAndSubmit(userEvent.setup())
    await headingText('Your sign-up session ended', undefined as never).catch(() => undefined)
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Your sign-up session ended' })).toBeInTheDocument(), { timeout: 5000 })
    expect(screen.getByText('If you received a verification email, you can still use it.')).toBeInTheDocument()
  }, 15000)

  it('500 → A1.10 with Copy details and the trace id', async () => {
    const app = renderApp({ intercept: first(1, isTrial, () => problem(500, 'INTERNAL')) })
    const user = userEvent.setup()
    await fillAndSubmit(user)
    await headingText('Something went wrong')
    expect(screen.getByText('Reference: trace-xyz')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Copy details' }))
    expect(app.rec.copied).toEqual(['trace-xyz'])
  })

  it('email_verification_sent false → "Your workspace is being created" with Go to sign in', async () => {
    renderApp({ intercept: first(1, isTrial, () => ({ status: 201, headers: { 'content-type': 'application/json' }, body: { status: 'completed', next: 'check_email', signup_id: 'su_1', email_verification_sent: false } })) })
    await fillAndSubmit(userEvent.setup())
    await headingText('Your workspace is being created')
    expect(screen.getByRole('link', { name: 'Go to sign in' })).toBeInTheDocument()
  })

  it('"Wrong email? Start again" begins a new session with an empty form', async () => {
    const app = renderApp()
    const user = userEvent.setup()
    await fillAndSubmit(user)
    await headingText('Check your email')
    await user.click(screen.getByRole('button', { name: 'Wrong email? Start again' }))
    await screen.findByLabelText('Company name')
    expect(screen.getByLabelText('Company name')).toHaveValue('')
    expect(app.rec.requests.filter((r) => r.path.endsWith('/session'))).toHaveLength(2)
    expect(app.rec.telemetry).toContain('step:started_again:trial')
  })

  it('the password is cleared when the page is hidden', async () => {
    const app = renderApp()
    const user = userEvent.setup()
    await screen.findByLabelText('Password')
    await user.type(screen.getByLabelText('Password'), 'Secret-Passw0rd')
    app.rec.hide.forEach((cb) => cb())
    await waitFor(() => expect(screen.getByLabelText('Password')).toHaveValue(''))
  })
})

describe('provisioning poll failures (SB-3)', () => {
  const status = (res: MockResponse) => (r: MockRequest) => (r.path.endsWith('/status') ? res : undefined)
  const waitHeading = (name: string) => waitFor(() => expect(screen.getByRole('heading', { name })).toBeInTheDocument(), { timeout: 5000 })

  it('401 while polling → Start again', async () => {
    renderApp({ scenario: 'provisioning', intercept: status(problem(401, 'SESSION_EXPIRED')) })
    await fillAndSubmit(userEvent.setup())
    await waitHeading('Your sign-up session ended')
  }, 15000)

  it('404 while polling → Start again', async () => {
    renderApp({ scenario: 'provisioning', intercept: status(problem(404, 'SIGNUP_NOT_FOUND')) })
    await fillAndSubmit(userEvent.setup())
    await waitHeading('Your sign-up session ended')
  }, 15000)

  it('500 while polling → A1.10 with the trace id', async () => {
    renderApp({ scenario: 'provisioning', intercept: status(problem(500, 'INTERNAL')) })
    await fillAndSubmit(userEvent.setup())
    await waitHeading('Something went wrong')
    expect(screen.getByText('Reference: trace-xyz')).toBeInTheDocument()
  }, 15000)

  it('a malformed status keeps the page out of a loop: unexpected → A1.10', async () => {
    renderApp({ scenario: 'provisioning', intercept: status({ status: 200, headers: { 'content-type': 'application/json' }, body: { status: 'weird' } }) })
    await fillAndSubmit(userEvent.setup())
    await waitHeading('Something went wrong')
  }, 15000)
})
