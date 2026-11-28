// The only wiring point (LLD §3): adapters, telemetry, captcha, payment and options become the services the
// screens receive.
import { createApiClient } from '@bcbp-solutions-fzc-llc/frontend-sdk/http'
import { createUseCases } from '../../application/use-cases'
import type { SignupOptions } from '../../application/ports/options'
import { createSignupBff } from '../../infrastructure/api/signupBff'
import { problemReader } from '../../infrastructure/api/problem'
import { createBrowser, systemClock } from '../../infrastructure/browser/browser'
import { createTurnstile } from '../../infrastructure/captcha/turnstile'
import { createStripe } from '../../infrastructure/payment/stripe'
import { unavailablePayment } from '../../infrastructure/payment/unavailable'
import { metricsTelemetry } from '../../infrastructure/telemetry/metrics'
import type { SignupServices } from '../../presentation/features/services'
import { APP_ID } from '../../shared/constants/app'

export function compose(options: SignupOptions): SignupServices {
  const signup = createSignupBff(createApiClient({ mfe: APP_ID }))
  const captcha = createTurnstile()
  // Stripe is only wired (and its script only ever loaded) when paid sign-up is on and a key is configured.
  const payment = options.paidEnabled && options.stripePublishableKey ? createStripe(options.stripePublishableKey) : unavailablePayment
  return {
    useCases: createUseCases({ signup, captcha, payment, telemetry: metricsTelemetry, problems: problemReader, options }),
    captcha,
    payment,
    telemetry: metricsTelemetry,
    problems: problemReader,
    options,
    browser: createBrowser(),
    clock: systemClock,
  }
}
