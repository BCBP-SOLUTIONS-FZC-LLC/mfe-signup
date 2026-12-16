// One QueryClient for the page. HTTP retries stay in the SDK ApiClient (GETs only); TanStack Query
// retries nothing (LLD §5.1, §11).
import { QueryClient } from '@tanstack/react-query'

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false, staleTime: Infinity },
      mutations: { retry: false },
    },
  })
}
