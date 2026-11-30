import { afterEach, describe, expect, it, rs } from '@rstest/core'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '../fixtures/app'
import { fillAndSubmit, headingText } from './helpers'

afterEach(() => rs.unstubAllGlobals())

describe('embedded in the sign-in page (framed)', () => {
  it('hides the brand header and footer, and its sign-in links leave the frame', async () => {
    renderApp({ embedded: true })
    await screen.findByLabelText('Company name')
    expect(screen.queryByRole('banner')).toBeNull()
    expect(screen.queryByRole('contentinfo')).toBeNull()
    expect(screen.getByRole('heading', { level: 1, name: 'Start your free trial' })).toBeInTheDocument()
    await fillAndSubmit(userEvent.setup())
    await headingText('Check your email')
    expect(screen.getByRole('link', { name: 'Go to sign in' })).toHaveAttribute('target', '_top')
  })
  it('on its own it keeps the header and footer and opens links in the same tab', async () => {
    renderApp()
    await screen.findByLabelText('Company name')
    expect(screen.getByRole('banner')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Sign in' })).not.toHaveAttribute('target')
  })
  it('the refusal screen leaves the frame too', async () => {
    renderApp({ embedded: true, scenario: 'email-unavailable' })
    await fillAndSubmit(userEvent.setup())
    await headingText("This email can't be used to start a trial")
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('target', '_top')
  })
})
