import { useState, type ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { MFEErrorBoundary } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { APP_ID } from '../../shared/constants/app'
import { createQueryClient } from './queryClient'

export function SignupProviders({ children }: { children: ReactNode }) {
  const [client] = useState(createQueryClient)
  return (
    <MFEErrorBoundary mfe={APP_ID}>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </MFEErrorBoundary>
  )
}
