// Renders the whole page as it runs: real use cases, adapter, SDK ApiClient and reducer, over a fake
// network backed by the Swagger-shaped mock BFF (dev/mock-bff), a fake CAPTCHA, a fake card and a fake
// browser. Everything the BFF received is recorded so a test can assert on requests.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { rs } from '@rstest/core'
import { createTestPlatform } from '@bcbp-solutions-fzc-llc/frontend-sdk/testing'
import { createApiClient } from '@bcbp-solutions-fzc-llc/frontend-sdk/http'
import { handle, newState, type MockRequest, type MockResponse } from '../../dev/mock-bff/handler'
import { createUseCases } from '../../src/application/use-cases'
import type { SignupOptions } from '../../src/application/ports/options'
import type { CaptchaPort } from '../../src/application/ports/captcha'
import type { PaymentPort } from '../../src/application/ports/payment'
import type { SignupTelemetry } from '../../src/application/ports/telemetry'
import { createSignupBff } from '../../src/infrastructure/api/signupBff'
import { problemReader } from '../../src/infrastructure/api/problem'
import { registerSignupMessages } from '../../src/infrastructure/configuration/messages'
import { SignupLayout } from '../../src/app/layouts/SignupLayout'
import { SignupServicesProvider, type SignupServices } from '../../src/presentation/features/services'
import { SignupPage } from '../../src/presentation/pages/SignupPage'

export const defaultOptions: SignupOptions = {
  paidEnabled: false,
  appBaseUrl: 'https://app.example.com',
  workspacePathPrefix: '/t/',
  signInUrl: 'https://app.example.com/login',
  termsUrl: (v) => `https://example.com/terms/${v ?? ''}`,
  privacyUrl: 'https://example.com/privacy',
  helpUrl: 'https://example.com/help',
  seatsMax: 500,
  staticPrices: {},
}

export interface Recorded {
  requests: (MockRequest & { at: number })[]
  captchaTokens: string[]
  resets: number
  telemetry: string[]
  unload: boolean[]
  hide: (() => void)[]
  copied: string[]
}

export interface AppOptions {
  scenario?: string
  options?: Partial<SignupOptions>
  /** Overrides the BFF for a route: return a response to take over, or undefined to pass through. */
  intercept?: (req: MockRequest) => MockResponse | undefined | Promise<MockResponse | undefined>
  captchaFails?: boolean
  payment?: Partial<PaymentPort>
  query?: { plan: string | null; mode: string | null }
  now?: () => number
}

export function createHarness(o: AppOptions = {}) {
  const platform = createTestPlatform()
  registerSignupMessages()
  const state = newState()
  let scenario = o.scenario ?? 'default'
  const rec: Recorded = { requests: [], captchaTokens: [], resets: 0, telemetry: [], unload: [], hide: [], copied: [] }
  let cookie = ''
  let clock = Date.now()

  rs.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = input instanceof Request ? input : new Request(new URL(String(input), 'http://localhost/'), init)
    const url = new URL(req.url)
    const text = await req.text()
    const mock: MockRequest = {
      method: req.method,
      path: url.pathname + url.search,
      headers: { ...Object.fromEntries([...new Headers(init?.headers ?? req.headers).entries()]), cookie },
      body: text ? JSON.parse(text) : undefined,
    }
    rec.requests.push({ ...mock, at: clock })
    const r = (await o.intercept?.(mock)) ?? handle(mock, state, scenario)
    const sc = r.headers['set-cookie']
    if (sc) cookie = sc.split(';')[0]!
    return r.body === undefined ? new Response(null, { status: r.status }) : new Response(JSON.stringify(r.body), { status: r.status, headers: { 'content-type': r.headers['content-type'] ?? 'application/json' } })
  })

  let n = 0
  const captcha: CaptchaPort = {
    available: !o.captchaFails,
    ready: () => Promise.resolve(!o.captchaFails),
    token: () => (o.captchaFails ? Promise.reject(new Error('blocked')) : Promise.resolve((rec.captchaTokens.push(`cap-${++n}`), `cap-${n}`))),
    reset: () => void rec.resets++,
  }
  const cardListeners = new Set<(s: { complete: boolean; error?: string }) => void>()
  const payment: PaymentPort = {
    mount: () => Promise.resolve(),
    onChange: (cb) => (cardListeners.add(cb), () => void cardListeners.delete(cb)),
    createToken: () => Promise.resolve('tok_test'),
    confirmAction: () => Promise.resolve(true),
    clear: () => void rec.telemetry.push('card:cleared'),
    unmount: () => undefined,
    ...o.payment,
  }
  const telemetry: SignupTelemetry = {
    step: (s, k) => void rec.telemetry.push(`step:${s}:${k}`),
    failure: (r, k) => void rec.telemetry.push(`failure:${r}:${k}`),
    submitStarted: (k) => ({ finish: (out) => void rec.telemetry.push(`submit:${k}:${out}`) }),
    provisioningStarted: (k) => ({ finish: (out) => void rec.telemetry.push(`provisioning:${k}:${out}`) }),
    captchaStarted: () => ({ finish: (out) => void rec.telemetry.push(`captcha:${out}`) }),
  }
  const options = { ...defaultOptions, ...o.options }
  const signup = createSignupBff(createApiClient({ mfe: 'signup' }))
  const services: SignupServices = {
    useCases: createUseCases({ signup, captcha, payment, telemetry, problems: problemReader, options }),
    captcha,
    payment,
    telemetry,
    problems: problemReader,
    options,
    browser: {
      guardUnload: (on) => void rec.unload.push(on),
      onPageHide: (cb) => (rec.hide.push(cb), () => undefined),
      copy: (text) => (rec.copied.push(text), Promise.resolve(true)),
      query: () => o.query ?? { plan: null, mode: null },
    },
    clock: { now: o.now ?? (() => clock) },
  }
  return { platform, services, rec, state, cardComplete: (complete = true) => cardListeners.forEach((l) => l({ complete })), setScenario: (sc: string) => void (scenario = sc), advanceClock: (ms: number) => void (clock += ms) }
}

export function renderApp(o: AppOptions = {}) {
  const h = createHarness(o)
  const { services, rec, platform, state } = h
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  const view = render(
    <QueryClientProvider client={client}>
      <SignupServicesProvider value={services}>
        <MemoryRouter initialEntries={['/']}>
          <SignupLayout>
            <SignupPage />
          </SignupLayout>
        </MemoryRouter>
      </SignupServicesProvider>
    </QueryClientProvider>,
  )
  return {
    ...view,
    rec,
    platform,
    state,
    cardComplete: h.cardComplete,
    setScenario: h.setScenario,
    advanceClock: h.advanceClock,
    posts: () => rec.requests.filter((r) => r.method === 'POST'),
  }
}
