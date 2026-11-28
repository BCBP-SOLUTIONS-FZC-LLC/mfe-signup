import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

export const GOOD = { company: 'Acme Corp', name: 'Ada Admin', email: 'ada@acme.com', password: 'Correct-Horse-9' }

/** Waits for the form, fills it in, ticks the terms, and presses "Start free trial". */
export async function fillAndSubmit(user: ReturnType<typeof userEvent.setup>, over: Partial<typeof GOOD> & { slug?: string; submit?: boolean } = {}) {
  const v = { ...GOOD, ...over }
  await screen.findByLabelText('Company name')
  await user.type(screen.getByLabelText('Company name'), v.company)
  if (over.slug !== undefined) {
    const slug = screen.getByLabelText('Workspace address')
    await user.clear(slug)
    await user.type(slug, over.slug)
  }
  await user.type(screen.getByLabelText('Your name'), v.name)
  await user.type(screen.getByLabelText('Work email'), v.email)
  await user.type(screen.getByLabelText('Password'), v.password)
  await user.click(screen.getByLabelText(/I agree to the Terms of Service/))
  if (over.submit !== false) await user.click(screen.getByRole('button', { name: 'Start free trial' }))
}

export const headingText = async (name: string | RegExp) => waitFor(() => screen.getByRole('heading', { name }))
