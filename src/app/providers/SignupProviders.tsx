import { useState, type ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { MFEErrorBoundary } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { SignupServicesProvider, type SignupServices } from '../../presentation/features/services'
import { APP_ID } from '../../shared/constants/app'
import { createQueryClient } from './queryClient'

export function SignupProviders({ services, children }: { services: SignupServices; children: ReactNode }) {
  const [client] = useState(createQueryClient)
  return (
    <MFEErrorBoundary mfe={APP_ID}>
      <QueryClientProvider client={client}>
        <SignupServicesProvider value={services}>{children}</SignupServicesProvider>
      </QueryClientProvider>
    </MFEErrorBoundary>
  )
}
