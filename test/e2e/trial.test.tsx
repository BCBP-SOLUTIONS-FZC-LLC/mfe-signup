import { afterEach, describe, expect, it, rs } from '@rstest/core'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '../fixtures/app'
import { fillAndSubmit, headingText } from './helpers'

afterEach(() => {
  rs.unstubAllGlobals()
  rs.useRealTimers()
})

describe('trial sign-up', () => {
  it('201: SB-1 then SB-2 with the CSRF header and a fresh CAPTCHA token, then Check your email', async () => {
    const app = renderApp()
    const user = userEvent.setup()
    await fillAndSubmit(user)
    await headingText('Check your email')
    expect(screen.getByText(/We've sent a link to ada@acme.com/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /resend/i })).toBeNull()
    expect(screen.getByRole('link', { name: 'Go to sign in' })).toHaveAttribute('href', 'https://app.example.com/login')

    const [session, trial] = app.rec.requests
    expect(session).toMatchObject({ method: 'GET', path: '/api/v1/signup/session' })
    expect(trial!.headers['x-csrf-token']).toBe('csrf_1')
    expect(trial!.body).toMatchObject({ company_name: 'Acme Corp', slug: 'acme-corp', admin_email: 'ada@acme.com', plan: 'starter', accept_terms: true, terms_version: '2026-11', captcha_token: 'cap-1' })
    expect(app.rec.resets).toBe(1)
    expect(app.rec.requests.filter((r) => r.method === 'GET' && r.headers['x-csrf-token'])).toEqual([])
    expect(app.rec.telemetry).toEqual(expect.arrayContaining(['step:session_started:trial', 'step:form_submitted:trial', 'step:completed:trial', 'submit:trial:success', 'captcha:success']))
  })

  it('derives the workspace address from the company name until it is edited', async () => {
    renderApp()
    const user = userEvent.setup()
    await screen.findByLabelText('Company name')
    await user.type(screen.getByLabelText('Company name'), 'Café Münster GmbH')
    expect(screen.getByLabelText('Workspace address')).toHaveValue('cafe-munster-gmbh')
    expect(screen.getByText(/app.example.com\/t\/cafe-munster-gmbh/)).toBeInTheDocument()
    await user.type(screen.getByLabelText('Workspace address'), 'x')
    await user.type(screen.getByLabelText('Company name'), ' more')
    expect(screen.getByLabelText('Workspace address')).toHaveValue('cafe-munster-gmbhx')
  })

  it('a submit with errors sends nothing, says what is wrong under each field (no summary box), and focuses the first', async () => {
    const app = renderApp()
    const user = userEvent.setup()
    await screen.findByLabelText('Company name')
    await user.click(screen.getByRole('button', { name: 'Start free trial' }))
    expect(await screen.findByText('Enter your company name.')).toBeInTheDocument()
    expect(screen.queryByText('Please fix the following')).toBeNull()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByLabelText('Company name')).toHaveFocus()
    expect(screen.getByLabelText('Company name')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Company name')).toHaveAccessibleDescription('Enter your company name.')
    expect(screen.getByText('Enter your work email.')).toBeInTheDocument()
    expect(screen.getByText('You need to accept the Terms of Service.')).toBeInTheDocument()
    expect(app.posts()).toHaveLength(0)
  })

  it('the password checklist follows the BFF policy; the password is never in a URL or storage', async () => {
    renderApp()
    const user = userEvent.setup()
    await screen.findByLabelText('Password')
    expect(screen.queryByText('12–128 characters')).toBeNull() // hidden until the user clicks into the box
    await user.click(screen.getByLabelText('Password'))
    expect(screen.getByText('12–128 characters')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Password'), 'Abcdefghij1!')
    expect(screen.getByText('12–128 characters').closest('li')).toHaveAttribute('data-ok', 'true')
    expect(JSON.stringify(localStorage) + JSON.stringify(sessionStorage) + location.href).not.toContain('Abcdefghij1!')
  })

  it('202: polls SB-3 no faster than poll_after_ms, then Check your email', async () => {
    const app = renderApp({ scenario: 'provisioning' })
    const user = userEvent.setup()
    await fillAndSubmit(user)
    await headingText('Setting up your workspace…')
    const statusCalls = () => app.rec.requests.filter((r) => r.path.endsWith('/status')).length
    expect(statusCalls()).toBe(0)
    await new Promise((r) => setTimeout(r, 600))
    expect(statusCalls()).toBe(0) // poll_after_ms is 1000: not before
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Check your email' })).toBeInTheDocument(), { timeout: 8000 })
    expect(statusCalls()).toBe(3)
    expect(app.rec.telemetry).toContain('provisioning:trial:completed')
  }, 15000)

  it('the unload guard is on while working and off at the end', async () => {
    const app = renderApp()
    await fillAndSubmit(userEvent.setup())
    await headingText('Check your email')
    expect(app.rec.unload).toContain(true)
    expect(app.rec.unload.at(-1)).toBe(false)
  })

  it('pre-selects the plan from ?plan=; an unknown plan selects the first', async () => {
    const a = renderApp({ query: { plan: 'pro', mode: null } })
    expect(await screen.findByRole('radio', { name: /Pro/ })).toBeChecked()
    a.unmount()
    renderApp({ query: { plan: 'nope', mode: null } })
    expect(await screen.findByRole('radio', { name: /Starter/ })).toBeChecked()
  })

  it('Subscribe now is not offered when paid sign-up is off, and ?mode=paid is ignored', async () => {
    renderApp({ query: { plan: null, mode: 'paid' } })
    await screen.findByLabelText('Company name')
    expect(screen.queryByText('Subscribe now')).toBeNull()
    expect(screen.getByRole('button', { name: 'Start free trial' })).toBeInTheDocument()
  })

  it('CAPTCHA unavailable: nothing is sent and the form says why, fields kept', async () => {
    const app = renderApp({ captchaFails: true })
    await fillAndSubmit(userEvent.setup())
    await screen.findByText(/couldn't load the security check/)
    expect(app.posts()).toHaveLength(0)
    expect(screen.getByLabelText('Company name')).toHaveValue('Acme Corp')
    expect(app.rec.telemetry).toContain('failure:captcha_unavailable:trial')
  })

  it('SB-1 failing shows Try again, and Try again starts a new session', async () => {
    const app = renderApp({ scenario: 'unavailable' })
    await headingText('Something went wrong')
    app.setScenario('default')
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }))
    await screen.findByLabelText('Company name')
  }, 15000)
})
