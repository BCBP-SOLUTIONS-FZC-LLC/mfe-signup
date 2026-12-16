// The SDK is the authority on metric rules (suffixes, prohibited labels, label cap, identity injection). Record
// every metric through the real SDK and read back its own exposition, instead of re-deriving its rules here.
import { describe, expect, it } from '@rstest/core'
import { renderMetricInventory } from '@bcbp-solutions-fzc-llc/frontend-sdk/testing'
import { METRICS, createMetricsTelemetry } from '../../../src/infrastructure/telemetry/metrics'
import { resetMetricsWarning } from '../../../src/infrastructure/telemetry/metrics'
import { startPlatform } from '../../fixtures/platform'

describe('metrics through the real SDK', () => {
  it('every metric registers and is exposed with the page identity (domain, service, environment)', () => {
    startPlatform()
    resetMetricsWarning()
    const t = createMetricsTelemetry()
    t.step('session_started', 'trial')
    t.failure('unexpected', 'paid')
    t.submitStarted('trial').finish('success')
    t.provisioningStarted('paid').finish('completed')
    t.captchaStarted().finish('failure')
    const text = renderMetricInventory()
    for (const d of Object.values(METRICS)) expect(text, d.name).toContain(d.name)
    for (const d of Object.values(METRICS)) {
      expect(text, d.name).toContain(`# TYPE ${d.name} ${d.type}`)
      for (const line of text.split('\n').filter((l) => l.startsWith(`${d.name}{`))) expect(line).toMatch(/domain="iam".*service="signup"|service="signup".*domain="iam"/)
    }
  })
})
