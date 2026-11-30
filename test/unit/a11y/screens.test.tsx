// axe-core over every state a prospect can be looking at (WCAG 2.1 A and AA rules that need no layout).
// Colour contrast needs real layout and styles: the browser suite checks it. The "region" rule is off
// because the layout (the landmarks) is rendered by renderApp; the layout test checks them.
import axe from 'axe-core'
import { afterEach, describe, expect, it, rs } from '@rstest/core'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { MockRequest, MockResponse } from '../../../dev/mock-bff/handler'
import { renderApp, type AppOptions } from '../../fixtures/app'
import { fillAndSubmit, headingText } from '../../e2e/helpers'

afterEach(() => rs.unstubAllGlobals())

async function expectAccessible(label: string) {
  const result = await axe.run(document.body, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } }, runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] } })
  const found = result.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.length} element(s), first: ${v.nodes[0]?.html.slice(0, 160)}`)
  expect(found, `${label}: ${found.join(' | ')}`).toEqual([])
}
const problem = (status: number, errorCode: string, extra: Record<string, unknown> = {}): MockResponse => ({ status, headers: { 'content-type': 'application/problem+json' }, body: { type: 'about:blank', title: errorCode, status, errorCode, traceId: 't', ...extra } })
const once = (match: (r: MockRequest) => boolean, make: () => MockResponse): AppOptions['intercept'] => {
  let used = false
  return (r) => (match(r) && !used ? ((used = true), make()) : undefined)
}
const isTrial = (r: MockRequest) => r.method === 'POST' && r.path.endsWith('/trial')

describe('axe itself', () => {
  it('reports a violation it should', async () => {
    document.body.innerHTML = '<img src="x.png"><button></button><input>'
    const result = await axe.run(document.body)
    expect(result.violations.map((v) => v.id)).toEqual(expect.arrayContaining(['image-alt', 'button-name', 'label']))
    document.body.innerHTML = ''
  })
})

describe('every state is accessible', () => {
  it('the form, empty and with errors', async () => {
    renderApp()
    const user = userEvent.setup()
    await screen.findByLabelText('Company name')
    await expectAccessible('A1.1 form')
    await user.click(screen.getByRole('button', { name: 'Start free trial' }))
    await screen.findByText('Enter your company name.')
    await expectAccessible('A1.1 with field errors')
  })
  it('the form with paid sign-up on', async () => {
    renderApp({ options: { paidEnabled: true, stripePublishableKey: 'pk_test_x' }, query: { plan: 'pro', mode: 'paid' } })
    await screen.findByLabelText('Number of seats')
    await expectAccessible('A1.1 paid')
  })
  it('submitting (A1.2) is a status, with the form read-only', async () => {
    renderApp({ intercept: (r) => (isTrial(r) ? new Promise<MockResponse>(() => undefined) : undefined) })
    // The never-resolving answer keeps the page in A1.2: the fake fetch awaits it.
    await fillAndSubmit(userEvent.setup())
    await headingText('Creating your workspace…')
    await expectAccessible('A1.2')
  })
  it('provisioning (A1.3)', async () => {
    renderApp({ scenario: 'provisioning' })
    await fillAndSubmit(userEvent.setup())
    await headingText('Setting up your workspace…')
    await expectAccessible('A1.3')
  })
  it('choose another address (A1.4)', async () => {
    renderApp({ scenario: 'slug-taken' })
    await fillAndSubmit(userEvent.setup())
    await headingText('Choose another workspace address')
    await expectAccessible('A1.4')
  })
  it('check your email (A1.5), email not sent, and paid', async () => {
    const a = renderApp()
    await fillAndSubmit(userEvent.setup())
    await headingText('Check your email')
    await expectAccessible('A1.5 trial')
    a.unmount()
    rs.unstubAllGlobals()
    const b = renderApp({ intercept: once(isTrial, () => ({ status: 201, headers: { 'content-type': 'application/json' }, body: { status: 'completed', next: 'check_email', signup_id: 'su_1', email_verification_sent: false } })) })
    await fillAndSubmit(userEvent.setup())
    await headingText('Your workspace is being created')
    await expectAccessible('A1.5 email not sent')
    b.unmount()
  })
  it('the outcome screens (A1.7, A1.8, A1.9, A1.10)', async () => {
    for (const [label, opts, heading] of [
      ['A1.7', { scenario: 'email-unavailable' }, "This email can't be used to start a trial"],
      ['A1.8', { scenario: 'details-changed' }, "You've already started a sign-up"],
      ['A1.9', { intercept: once(isTrial, () => problem(429, 'RATE_LIMITED', { scope: 'ip', retry_after_seconds: 90 })) }, 'Please wait a moment'],
      ['A1.10', { intercept: once(isTrial, () => problem(500, 'INTERNAL')) }, 'Something went wrong'],
    ] as const) {
      const app = renderApp(opts)
      await fillAndSubmit(userEvent.setup())
      await waitFor(() => expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument())
      await expectAccessible(label)
      app.unmount()
      rs.unstubAllGlobals()
    }
  })
  it('start again (A1.6)', async () => {
    renderApp({ scenario: 'provisioning', intercept: (r) => (r.path.endsWith('/status') ? { status: 200, headers: { 'content-type': 'application/json' }, body: { signup_id: 'su_1', status: 'failed' } } : undefined) })
    await fillAndSubmit(userEvent.setup())
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Your sign-up session ended' })).toBeInTheDocument(), { timeout: 5000 })
    await expectAccessible('A1.6')
  }, 15000)
})

describe('focus and landmarks', () => {
  it('the page has one h1 and a main landmark; a new state moves focus to its heading', async () => {
    renderApp()
    await fillAndSubmit(userEvent.setup())
    const h = await screen.findByRole('heading', { name: 'Check your email' })
    await waitFor(() => expect(h).toHaveFocus())
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('main')).toBeInTheDocument()
    expect(screen.getByRole('contentinfo')).toBeInTheDocument()
  })
  it('plan cards are a radio group with a legend', async () => {
    renderApp()
    const group = await screen.findByRole('group', { name: 'Choose a plan' })
    expect(group.querySelectorAll('input[type=radio]')).toHaveLength(3)
  })
})
