// When the SDK cannot give a meter (an identity the registry refuses, a missing manifest), recording is a
// logged no-op, once, and never an error for the page.
import { beforeEach, describe, expect, it, rs } from '@rstest/core'
import { createMetricsTelemetry, recordMetric, resetMetricsWarning } from '../../../src/infrastructure/telemetry/metrics'

const state = { warns: 0, throws: true, counters: [] as unknown[] }
rs.mock('@bcbp-solutions-fzc-llc/frontend-sdk/metrics', () => ({
  getServiceMeter: () => {
    if (state.throws) throw new Error('no meter')
    return { counter: () => ({ add: (...a: unknown[]) => state.counters.push(a) }), histogram: () => ({ record: (...a: unknown[]) => state.counters.push(a) }) }
  },
}))
rs.mock('@bcbp-solutions-fzc-llc/frontend-sdk/logging', () => ({ getLogger: () => ({ warn: () => void state.warns++ }) }))

beforeEach(() => {
  state.warns = 0
  state.throws = true
  state.counters = []
  resetMetricsWarning()
})

describe('metrics without a meter', () => {
  it('warns once and records nothing', () => {
    const t = createMetricsTelemetry()
    t.step('session_started', 'trial')
    t.failure('unexpected', 'trial')
    t.submitStarted('paid').finish('success')
    expect(state.warns).toBe(1)
    expect(state.counters).toEqual([])
  })
  it('records counters and histograms when there is a meter', () => {
    state.throws = false
    recordMetric('steps', 1, { step: 'completed', kind: 'trial' })
    recordMetric('captchaDuration', 0.5, { outcome: 'success' })
    expect(state.counters).toEqual([[1, { step: 'completed', kind: 'trial' }], [0.5, { outcome: 'success' }]])
  })
})
