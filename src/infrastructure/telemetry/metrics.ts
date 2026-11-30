// The page's Tier 3 metrics (iam_signup_*), through the SDK's /metrics, behind SignupTelemetry
// (LLD §12.2). No label carries PII. Every label has a closed value set (domain/events).
import { getServiceMeter, type Counter, type Histogram } from '@bcbp-solutions-fzc-llc/frontend-sdk/metrics'
import { getLogger } from '@bcbp-solutions-fzc-llc/frontend-sdk/logging'
import type { Measurement, SignupTelemetry } from '../../application/ports/telemetry'
import { CAPTCHA_OUTCOMES, FAILURE_REASONS, PROVISIONING_OUTCOMES, STEPS, SUBMIT_KINDS, SUBMIT_OUTCOMES } from '../../domain/events/signup-events'
import { APP_ID } from '../../shared/constants/app'

export const METRIC_PREFIX = 'iam_signup_'

type Definition = {
  readonly name: string
  readonly type: 'counter' | 'histogram'
  readonly help: string
  readonly labels: Readonly<Record<string, readonly string[]>>
}

export const METRICS = {
  steps: { name: 'iam_signup_steps_total', type: 'counter', help: 'The sign-up funnel the page can see, by step and kind', labels: { step: STEPS, kind: SUBMIT_KINDS } },
  failures: { name: 'iam_signup_failures_total', type: 'counter', help: 'Why a step did not move forward, by reason and kind', labels: { reason: FAILURE_REASONS, kind: SUBMIT_KINDS } },
  submitDuration: { name: 'iam_signup_submit_duration_seconds', type: 'histogram', help: 'SB-2/SB-5 round trip including CAPTCHA execution', labels: { kind: SUBMIT_KINDS, outcome: SUBMIT_OUTCOMES } },
  provisioningDuration: { name: 'iam_signup_provisioning_duration_seconds', type: 'histogram', help: 'From the 202 to the terminal SB-3 answer, or page hide', labels: { kind: SUBMIT_KINDS, outcome: PROVISIONING_OUTCOMES } },
  captchaDuration: { name: 'iam_signup_captcha_duration_seconds', type: 'histogram', help: 'Turnstile token() time', labels: { outcome: CAPTCHA_OUTCOMES } },
} as const satisfies Record<string, Definition>

type Metrics = typeof METRICS
type Labels<K extends keyof Metrics> = { [L in keyof Metrics[K]['labels']]: Metrics[K]['labels'][L] extends readonly (infer V)[] ? V : never }

let warned = false

function instrument(def: Definition): Counter | Histogram | undefined {
  try {
    // No scope: the page's own identity (initializeCore: domain iam, service signup) names the metrics. A scoped
    // meter ({ mfe }) takes its domain from a remote manifest entry, which a host page does not have, and
    // throws (found by test/unit/metrics/sdk-inventory.test.ts against the real SDK).
    const meter = getServiceMeter()
    const labels = Object.keys(def.labels)
    return def.type === 'counter' ? meter.counter(def.name, def.help, labels) : meter.histogram(def.name, def.help, labels)
  } catch (error) {
    if (!warned) getLogger({ mfe: APP_ID }).warn('signup metrics unavailable', { error, metric: def.name })
    warned = true
    return undefined
  }
}

export function recordMetric<K extends keyof Metrics>(key: K, value: number, labels: Labels<K>): void {
  const def: Definition = METRICS[key]
  const inst = instrument(def)
  if (!inst) return
  if (def.type === 'counter') (inst as Counter).add(value, labels as Record<string, string>)
  else (inst as Histogram).record(value, labels as Record<string, string>)
}

export function resetMetricsWarning(): void {
  warned = false
}

export type MonotonicClock = () => number

function measurement<O extends string>(clock: MonotonicClock, record: (outcome: O, seconds: number) => void): Measurement<O> {
  const started = clock()
  let done = false
  return {
    finish(outcome) {
      if (done) return
      done = true
      record(outcome, Math.max(0, (clock() - started) / 1000))
    },
  }
}

export function createMetricsTelemetry(clock: MonotonicClock = () => performance.now()): SignupTelemetry {
  return {
    step: (step, kind) => recordMetric('steps', 1, { step, kind }),
    failure: (reason, kind) => recordMetric('failures', 1, { reason, kind }),
    submitStarted: (kind) => measurement(clock, (outcome, s) => recordMetric('submitDuration', s, { kind, outcome })),
    provisioningStarted: (kind) => measurement(clock, (outcome, s) => recordMetric('provisioningDuration', s, { kind, outcome })),
    captchaStarted: () => measurement(clock, (outcome, s) => recordMetric('captchaDuration', s, { outcome })),
  }
}

export const metricsTelemetry: SignupTelemetry = createMetricsTelemetry()
