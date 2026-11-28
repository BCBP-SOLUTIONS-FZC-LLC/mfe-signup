// The host-page start-up (LLD §7.1): the web-shell order minus sign-in. The only module that calls the
// SDK's host-only functions. Not called: initializeAuth, createOidcProvider, setAuthorizer,
// loadManifest, startVersionPolling.
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import { installTrustedTypesPolicy } from '@bcbp-solutions-fzc-llc/frontend-sdk/security'
import { loadRuntimeConfig, setRuntimeConfig, type RuntimeConfig } from '@bcbp-solutions-fzc-llc/frontend-sdk/config'
import { initializeCore } from '@bcbp-solutions-fzc-llc/frontend-sdk/core'
import { initializeTracing } from '@bcbp-solutions-fzc-llc/frontend-sdk/tracing'
import { getLogger, initializeLogging } from '@bcbp-solutions-fzc-llc/frontend-sdk/logging'
import { initializeMetrics, startWebVitals } from '@bcbp-solutions-fzc-llc/frontend-sdk/metrics'
import { runtimeConfigFlagProvider, setFlagProvider } from '@bcbp-solutions-fzc-llc/frontend-sdk/flags'
import { initializeI18n } from '@bcbp-solutions-fzc-llc/frontend-sdk/i18n'
import { installGlobalErrorHandlers } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { readSignupOptions } from '../../infrastructure/configuration/options'
import { registerSignupMessages } from '../../infrastructure/configuration/messages'
import { followColorScheme, stripUnknownQuery } from '../../infrastructure/browser/browser'
import { compose } from '../providers/composition'
import { SignupProviders } from '../providers/SignupProviders'
import { SignupRoutes } from '../routes'
import '../styles/index.css'

const DEFAULT_OTLP_BASE_URL = '/otel'

export async function bootstrap(): Promise<void> {
  let core = false
  let otlpBaseUrl = DEFAULT_OTLP_BASE_URL
  const identify = (environment: string) => {
    initializeCore({ serviceName: 'signup', domain: 'iam', environment, buildVersion: __BUILD_VERSION__ })
    core = true
  }
  try {
    installTrustedTypesPolicy() // 1
    let cfg: RuntimeConfig
    try {
      cfg = await loadRuntimeConfig() // 2
    } catch (error) {
      identify(__ENVIRONMENT__)
      throw error
    }
    identify(cfg.environment ?? __ENVIRONMENT__) // 3
    setRuntimeConfig(cfg)
    otlpBaseUrl = cfg.telemetry.otlpBaseUrl
    // 4: consent stays the SDK default (essential only, LLD §12.3).
    const { sampleRatio, logLevel } = cfg.telemetry // 5
    initializeTracing({ otlpBaseUrl, sampleRatio, propagationAllowlist: cfg.api.propagationAllowlist })
    initializeLogging({ otlpBaseUrl, level: logLevel })
    initializeMetrics({ otlpBaseUrl })
    installGlobalErrorHandlers()
    startWebVitals()
    setFlagProvider(runtimeConfigFlagProvider()) // 6
    const options = readSignupOptions(cfg) // invalid required option is fatal
    registerSignupMessages() // 7
    await initializeI18n({
      defaultLocale: cfg.i18n.defaultLocale,
      supported: cfg.i18n.supportedLocales,
      detect: () => navigator.languages?.[0],
    })
    const services = compose(options) // 8: adapters created; Turnstile and Stripe are not loaded yet
    const root = document.getElementById('app') // 9
    if (!root) throw new Error('Root element #app not found')
    createRoot(root).render(
      <StrictMode>
        <SignupProviders services={services}>
          <SignupRoutes />
        </SignupProviders>
      </StrictMode>,
    )
    stripUnknownQuery() // 10
    followColorScheme()
  } catch (error) {
    if (core) reportStartupFailure(error, otlpBaseUrl)
    throw error
  }
}

function reportStartupFailure(error: unknown, base: string): void {
  try {
    initializeLogging({ otlpBaseUrl: base, level: 'error' })
    getLogger({ mfe: 'signup' }).error('the sign-up page could not start', { error })
  } catch {
    // Reporting must never hide the unavailable page.
  }
}
