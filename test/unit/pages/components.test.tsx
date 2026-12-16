// The small screens and fields on their own, for the states the flows rarely reach.
import { afterEach, describe, expect, it, rs } from '@rstest/core'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'
import { SignupServicesProvider, useSignupServices } from '../../../src/presentation/features/services'
import { DonePanel } from '../../../src/presentation/pages/done/DonePanel'
import { FormPanel } from '../../../src/presentation/pages/form/FormPanel'
import { PasswordField } from '../../../src/presentation/pages/form/PasswordField'
import { PlanPicker } from '../../../src/presentation/pages/form/PlanPicker'
import { SubmitBar } from '../../../src/presentation/pages/form/SubmitBar'
import { TermsField } from '../../../src/presentation/pages/form/TermsField'
import { fieldMessage } from '../../../src/presentation/pages/form/messages'
import { ProvisioningPanel } from '../../../src/presentation/pages/progress/ProvisioningPanel'
import { SubmittingPanel } from '../../../src/presentation/pages/progress/SubmittingPanel'
import { PaymentPanel } from '../../../src/presentation/pages/progress/PaymentPanel'
import { ProblemDetails } from '../../../src/presentation/components/ProblemDetails'
import { SignupLayout } from '../../../src/app/layouts/SignupLayout'
import { createHarness } from '../../fixtures/app'
import { goodDraft, session } from '../../fixtures/domain'

afterEach(() => {
  rs.unstubAllGlobals()
  rs.useRealTimers()
})

/** Renders under the services and waits for the message catalogue to load (it loads asynchronously). */
async function mount(ui: ReactElement, o: Parameters<typeof createHarness>[0] = {}) {
  const h = createHarness(o)
  const view = render(<SignupServicesProvider value={h.services}>{ui}</SignupServicesProvider>)
  // The catalogue loads asynchronously: until it has, a screen shows its message keys.
  await waitFor(() => expect(document.body.textContent).not.toMatch(/\b(form|common|done|outcomes|progress|layout|page|slug)\.[a-z][A-Za-z.]+/))
  await act(async () => {})
  return { h, ...view }
}

describe('services', () => {
  it('a screen without the provider fails loudly', () => {
    const Probe = () => (useSignupServices(), null)
    const err = console.error
    console.error = () => undefined
    expect(() => render(<Probe />)).toThrow('SignupServicesProvider')
    console.error = err
  })
})

describe('plan cards', () => {
  it('show static prices only when configured, and report the choice', async () => {
    const picked: string[] = []
    await mount(<PlanPicker plans={session.plans} value="starter" prices={{ pro: '$69 / seat' }} onChange={(c) => picked.push(c)} />)
    expect(screen.getByText('$69 / seat')).toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('radio', { name: /Pro/ }))
    expect(picked).toEqual(['pro'])
  })
})

describe('password field', () => {
  it('shows and hides the password; the checklist leaves out "not your email" when the policy does', async () => {
    const user = userEvent.setup()
    await mount(<PasswordField value="abc" email="" policy={{ ...session.passwordPolicy, notEmail: false }} onChange={() => undefined} onBlur={() => undefined} />)
    const input = screen.getByLabelText('Password')
    expect(input).toHaveAttribute('type', 'password')
    expect(screen.queryByText(/12–128 characters/)).toBeNull() // not before the user clicks into the box
    await user.click(input)
    expect(screen.getByText(/12–128 characters/)).toBeInTheDocument()
    expect(input).toHaveAccessibleDescription(/12–128 characters/)
    expect(screen.queryByText('Not your email')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Show password' }))
    expect(input).toHaveAttribute('type', 'text')
    await user.click(screen.getByRole('button', { name: 'Hide password' }))
    expect(input).toHaveAttribute('type', 'password')
  })
})

describe('terms field', () => {
  it('links the terms and the privacy notice when configured, nothing when not', async () => {
    const a = await mount(<TermsField checked={false} version="v1" onChange={() => undefined} />)
    expect(screen.getByRole('link', { name: 'Terms of Service' })).toHaveAttribute('href', 'https://example.com/terms/v1')
    expect(screen.getByRole('link', { name: 'Privacy' })).toHaveAttribute('rel', 'noopener noreferrer')
    a.unmount()
    await mount(<TermsField checked version="v1" error="You need to accept" onChange={() => undefined} />, { options: { termsUrl: () => undefined, privacyUrl: undefined } })
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getByLabelText(/I agree/)).toBeChecked()
    expect(screen.getByText('You need to accept')).toBeInTheDocument()
  })
})

describe('submit bar', () => {
  it('is disabled and says why while offline', async () => {
    await mount(<SubmitBar mode="trial" />)
    expect(screen.getByRole('button', { name: 'Start free trial' })).toBeEnabled()
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true })
    act(() => void window.dispatchEvent(new Event('offline')))
    expect(screen.getByRole('button', { name: 'Start free trial' })).toBeDisabled()
    expect(screen.getByText("You're offline")).toBeInTheDocument()
    Object.defineProperty(navigator, 'onLine', { value: true, configurable: true })
    act(() => void window.dispatchEvent(new Event('online')))
  })
  it('names the paid action', async () => {
    await mount(<SubmitBar mode="paid" disabled />)
    expect(screen.getByRole('button', { name: 'Subscribe now' })).toBeDisabled()
  })
})

describe('field messages', () => {
  const t = (k: string, v?: Record<string, string | number>) => `${k}${v ? JSON.stringify(v) : ''}`
  it('maps codes to sentences, never to wire codes', async () => {
    expect(fieldMessage(t, 'slug', 'reserved')).toBe('form.err.slug.reserved')
    expect(fieldMessage(t, 'companyName', 'control-chars')).toContain('form.err.invalidChars')
    expect(fieldMessage(t, 'adminEmail', 'required')).toContain('form.err.required')
    expect(fieldMessage(t, 'password', 'server')).toBe('form.err.server')
    expect(fieldMessage(t, 'payment', 'weird')).toBe('form.err.server')
  })
})

describe('progress screens', () => {
  it('submitting says "still working" after the delay', async () => {
    await mount(<SubmittingPanel slowAfterMs={30} />)
    expect(screen.queryByText('Still working…')).toBeNull()
    expect(await screen.findByText('Still working…')).toBeInTheDocument()
  })
  it('provisioning escalates its copy: longer, then you can close this page', async () => {
    await mount(<ProvisioningPanel email="ada@acme.com" longerAfterMs={30} closeAfterMs={90} />)
    expect(screen.getByRole('heading', { name: 'Setting up your workspace…' })).toBeInTheDocument()
    expect(await screen.findByText('This is taking a little longer than usual')).toBeInTheDocument()
    expect(await screen.findByText(/You can close this page — we'll email ada@acme.com/)).toBeInTheDocument()
  })
  it('the card confirmation screen', async () => {
    await mount(<PaymentPanel />)
    expect(screen.getByRole('heading', { name: 'Confirming your card…' })).toBeInTheDocument()
  })
})

describe('done screen', () => {
  it('paid without a known slug links to sign in', async () => {
    await mount(<DonePanel kind="paid" email="a@b.co" emailVerificationSent onStartAgain={() => undefined} />)
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', 'https://app.example.com/login')
    expect(screen.queryByText(/Sign in at/)).toBeNull()
  })
})

describe('problem details', () => {
  it('renders nothing without a trace id; copies with one', async () => {
    const a = await mount(<ProblemDetails />)
    expect(a.container).toBeEmptyDOMElement()
    a.unmount()
    const b = await mount(<ProblemDetails traceId="t-1" />)
    await userEvent.setup().click(screen.getByRole('button', { name: 'Copy details' }))
    expect(await screen.findByText('Copied')).toBeInTheDocument()
    expect(b.h.rec.copied).toEqual(['t-1'])
  })
})

describe('layout', () => {
  it('shows only the footer links that are configured', async () => {
    await mount(<SignupLayout>x</SignupLayout>, { options: { helpUrl: undefined, privacyUrl: undefined } })
    expect(screen.queryByRole('link', { name: 'Help' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Privacy' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Sign in' })).toBeInTheDocument()
  })
})

describe('form panel retry delay', () => {
  const props = { session, draft: goodDraft, fieldErrors: {}, submitCount: 1, onEdit: () => undefined, onBlur: () => undefined }
  it('keeps submit off until retry_after_ms has elapsed, then lets the user submit', async () => {
    await mount(<FormPanel {...props} retryAfterMs={80} notice={{ key: 'outcomes.invalidState' }} onSubmit={() => undefined} />)
    expect(screen.getByRole('button', { name: 'Start free trial' })).toBeDisabled()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Start free trial' })).toBeEnabled())
  })
  it('shows a server sentence as text under the notice, and ignores submit while read-only', async () => {
    const submitted: number[] = []
    await mount(<FormPanel {...props} readOnly notice={{ key: 'outcomes.validation', text: 'Slug <b>bad</b>' }} onSubmit={() => submitted.push(1)} />)
    expect(screen.getByText('Slug <b>bad</b>')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Start free trial' })).toBeDisabled()
    expect(submitted).toEqual([])
  })
})
