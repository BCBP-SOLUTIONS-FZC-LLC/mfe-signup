import { afterEach, describe, expect, it, rs } from '@rstest/core'
import { render, screen } from '@testing-library/react'
import { SignupProviders } from '../../../src/app/providers/SignupProviders'
import { createQueryClient } from '../../../src/app/providers/queryClient'
import { SignupRoutes } from '../../../src/app/routes'
import { createHarness } from '../../fixtures/app'

afterEach(() => {
  rs.unstubAllGlobals()
  history.replaceState(null, '', '/')
})

describe('routes (LLD §4.2)', () => {
  it('any other extension-less path goes to / keeping the query', async () => {
    history.replaceState(null, '', '/pricing/thanks?plan=pro')
    const h = createHarness()
    render(
      <SignupProviders services={h.services}>
        <SignupRoutes />
      </SignupProviders>,
    )
    await screen.findByLabelText('Company name')
    expect(location.pathname).toBe('/')
    expect(location.search).toBe('?plan=pro')
    expect(screen.getByRole('contentinfo')).toBeInTheDocument()
  })
})

describe('query client (LLD §5.1, §11)', () => {
  it('retries nothing and never refetches on focus or reconnect', () => {
    const d = createQueryClient().getDefaultOptions()
    expect(d.queries).toMatchObject({ retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false, staleTime: Infinity })
    expect(d.mutations).toMatchObject({ retry: false })
  })
})
