import { afterEach, describe, expect, it, rs } from '@rstest/core'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { MockRequest, MockResponse } from '../../dev/mock-bff/handler'
import { renderApp, type AppOptions } from '../fixtures/app'
import { fillAndSubmit, headingText } from './helpers'

afterEach(() => rs.unstubAllGlobals())

const PAID: AppOptions['options'] = { paidEnabled: true, stripePublishableKey: 'pk_test_abc' }
const isPaid = (r: MockRequest) => r.method === 'POST' && r.path.endsWith('/paid')
const problem = (status: number, errorCode: string, extra: Record<string, unknown> = {}): MockResponse => ({ status, headers: { 'content-type': 'application/problem+json' }, body: { type: 'about:blank', title: errorCode, status, errorCode, traceId: 't-paid', ...extra } })

/** Opens the paid form, fills it in and completes the card (the Stripe element is faked). */
async function fillPaid(app: ReturnType<typeof renderApp>, user: ReturnType<typeof userEvent.setup>, o: { seats?: string; card?: boolean } = {}) {
  await screen.findByRole('radio', { name: 'Subscribe now' })
  await user.click(screen.getByRole('radio', { name: 'Subscribe now' }))
  await fillAndSubmit(user, { submit: false })
  const seats = screen.getByLabelText('Number of seats')
  await user.clear(seats)
  await user.type(seats, o.seats ?? '3')
  if (o.card !== false) act(() => app.cardComplete())
  await user.click(screen.getByRole('button', { name: 'Subscribe now' }))
}

describe('Subscribe now (SB-5)', () => {
  it('is offered when paid sign-up is on, with the seats field and the card element', async () => {
    renderApp({ options: PAID })
    const user = userEvent.setup()
    await screen.findByRole('radio', { name: 'Start free trial' })
    expect(screen.queryByLabelText('Number of seats')).toBeNull()
    await user.click(screen.getByRole('radio', { name: 'Subscribe now' }))
    expect(screen.getByLabelText('Number of seats')).toBeInTheDocument()
    expect(screen.getByText('Card details')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Subscribe now' })).toBeInTheDocument()
  })

  it('?mode=paid pre-selects it when paid is on', async () => {
    renderApp({ options: PAID, query: { plan: 'pro', mode: 'paid' } })
    expect(await screen.findByRole('radio', { name: 'Subscribe now' })).toBeChecked()
  })

  it('201: card token, CAPTCHA token, one POST to /paid, then "Your workspace is ready" linking to the workspace', async () => {
    const app = renderApp({ options: PAID, scenario: 'paid' })
    const user = userEvent.setup()
    await fillPaid(app, user)
    await headingText('Your workspace is ready')
    expect(screen.getByText('Sign in at https://app.example.com/t/acme-corp/')).toBeInTheDocument()
    expect(within(screen.getByRole('main')).getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', 'https://app.example.com/t/acme-corp/')
    const post = app.posts().find(isPaid)!
    expect(post.body).toMatchObject({ seats: 3, payment_token: 'tok_test', captcha_token: 'cap-1', accept_terms: true })
    expect(post.headers['x-csrf-token']).toBe('csrf_1')
    expect(app.rec.telemetry).toEqual(expect.arrayContaining(['step:completed:paid', 'submit:paid:success']))
  })

  it('an incomplete card or bad seats sends nothing and says what is missing', async () => {
    const app = renderApp({ options: PAID, scenario: 'paid' })
    const user = userEvent.setup()
    await fillPaid(app, user, { seats: '0', card: false })
    expect(await screen.findByText('At least 1 seat.')).toBeInTheDocument()
    expect(screen.getByText('Complete your card details.')).toBeInTheDocument()
    expect(screen.queryByText('Please fix the following')).toBeNull()
    expect(app.posts()).toHaveLength(0)
  })

  it('a card that cannot be tokenised stops before any CAPTCHA or request', async () => {
    const app = renderApp({ options: PAID, scenario: 'paid', payment: { createToken: () => Promise.reject(new Error('incomplete')) } })
    await fillPaid(app, userEvent.setup())
    await screen.findByText('Please complete your card details.')
    expect(app.posts()).toHaveLength(0)
    expect(app.rec.captchaTokens).toHaveLength(0)
  })

  it('SB-5 404 (switched off): back to a trial form, draft kept, notice shown', async () => {
    const app = renderApp({ options: PAID, intercept: (r) => (isPaid(r) ? { status: 404, headers: {} } : undefined) })
    const user = userEvent.setup()
    await fillPaid(app, user)
    await screen.findByText("Paid sign-up isn't available yet — start a free trial instead.")
    expect(screen.getByLabelText('Company name')).toHaveValue('Acme Corp')
    expect(screen.queryByLabelText('Number of seats')).toBeNull()
    expect(screen.getByRole('button', { name: 'Start free trial' })).toBeInTheDocument()
  })

  it('declined card: nothing was charged, the card element is cleared, fields kept', async () => {
    const app = renderApp({ options: PAID, scenario: 'payment-declined' })
    await fillPaid(app, userEvent.setup())
    await screen.findByText('Your card was declined. Nothing was charged and nothing was created.')
    expect(screen.getByLabelText('Company name')).toHaveValue('Acme Corp')
    await waitFor(() => expect(app.rec.telemetry).toContain('card:cleared'))
    expect(app.rec.telemetry).toContain('failure:payment_declined:paid')
  })

  it('3-D Secure: confirm, then the same body again with a fresh CAPTCHA token and the same card token', async () => {
    const app = renderApp({ options: PAID, scenario: 'paid-3ds' })
    await fillPaid(app, userEvent.setup())
    await headingText('Your workspace is ready')
    const posts = app.posts().filter(isPaid)
    expect(posts).toHaveLength(2)
    const [a, b] = posts.map((p) => p.body as Record<string, unknown>)
    expect({ ...a, captcha_token: 0 }).toEqual({ ...b, captcha_token: 0 })
    expect(a!.captcha_token).not.toBe(b!.captcha_token)
    expect(a!.payment_token).toBe(b!.payment_token)
  })

  it('3-D Secure not completed: back to the form with the card cleared, nothing re-sent', async () => {
    const app = renderApp({ options: PAID, scenario: 'paid-3ds', payment: { confirmAction: () => Promise.resolve(false) } })
    await fillPaid(app, userEvent.setup())
    await screen.findByText('Your card was declined. Nothing was charged and nothing was created.')
    expect(app.posts().filter(isPaid)).toHaveLength(1)
  })

  it('charge expired (410): Start again', async () => {
    const app = renderApp({ options: PAID, intercept: (r) => (isPaid(r) ? problem(410, 'CHARGE_EXPIRED') : undefined) })
    await fillPaid(app, userEvent.setup())
    await headingText('Your sign-up session ended')
  })

  it('SLUG_TAKEN on SB-5 reaches A1.4 and a chip finishes through SB-4 as a paid sign-up', async () => {
    const app = renderApp({ options: PAID, scenario: 'paid', intercept: (() => { let n = 0; return (r: MockRequest) => (isPaid(r) && n++ === 0 ? problem(409, 'SLUG_TAKEN', { suggestions: ['acme-corp-9'] }) : undefined) })() })
    const user = userEvent.setup()
    await fillPaid(app, user)
    await headingText('Choose another workspace address')
    await user.click(screen.getByRole('button', { name: 'app.example.com/t/acme-corp-9' }))
    await headingText('Your workspace is ready')
    expect(within(screen.getByRole('main')).getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', 'https://app.example.com/t/acme-corp-9/')
  })
})

describe('3-D Secure edge', () => {
  it('a confirmation that throws is treated as not completed', async () => {
    const app = renderApp({ options: PAID, scenario: 'paid-3ds', payment: { confirmAction: () => Promise.reject(new Error('stripe down')) } })
    await fillPaid(app, userEvent.setup())
    await screen.findByText('Your card was declined. Nothing was charged and nothing was created.')
  })
})
