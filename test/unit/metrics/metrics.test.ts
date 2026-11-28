import { readFileSync } from 'node:fs'
import { describe, expect, it } from '@rstest/core'
import { METRICS, METRIC_PREFIX, createMetricsTelemetry } from '../../../src/infrastructure/telemetry/metrics'
import { FAILURE_REASONS } from '../../../src/domain/events/signup-events'

const doc = readFileSync('docs/observability/metrics.md', 'utf8')
const PII = ['email', 'slug', 'company', 'signup_id', 'ip', 'name', 'password', 'token']

describe('metric inventory', () => {
  it('every metric is prefixed, documented, and has no PII label', () => {
    for (const def of Object.values(METRICS)) {
      expect(def.name.startsWith(METRIC_PREFIX)).toBe(true)
      expect(doc).toContain(`\`${def.name}\``)
      for (const label of Object.keys(def.labels)) expect(PII).not.toContain(label)
    }
  })
  it('documents the failure reason count', () => {
    expect(doc).toContain(`${FAILURE_REASONS.length} values`)
    expect(doc).toContain(`7×2 + ${FAILURE_REASONS.length}×2 + 6 + 6 + 2`)
  })
  it('a measurement finishes once and never throws without an SDK identity', () => {
    let t = 0
    const tel = createMetricsTelemetry(() => (t += 1000))
    const m = tel.submitStarted('trial')
    m.finish('success')
    m.finish('error')
    tel.step('session_started', 'trial')
    tel.failure('unexpected', 'paid')
    tel.captchaStarted().finish('success')
    tel.provisioningStarted('trial').finish('completed')
  })
})
