// Enterprise Platform Observability Standard, enforced in CI (npm test). This app emits Tier 3 only:
// <domain>_<service>_<metric> = iam_signup_*. It never emits platform_* or iam_* (Tier 1/2): inventing
// shared metrics unilaterally is forbidden (rules 11, 12). domain, service and environment are injected by
// the SDK from the page identity (initializeCore), so they are never declared as labels here.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from '@rstest/core'
import { METRICS } from '../../../src/infrastructure/telemetry/metrics'

const defs = Object.values(METRICS)
const doc = readFileSync('docs/observability/metrics.md', 'utf8')
const HIGH_CARDINALITY = ['user_id', 'email', 'tenant_id', 'request_id', 'event_id', 'session_id', 'signup_id', 'slug', 'company', 'ip', 'trace_id']
const INJECTED = ['domain', 'service', 'environment']
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]))

describe('Observability Standard: namespace classification', () => {
  it('every metric is Tier 3: iam_signup_<metric>, never platform_* or a bare iam_*', () => {
    for (const d of defs) {
      expect(d.name, d.name).toMatch(/^iam_signup_[a-z][a-z0-9_]*$/)
      expect(d.name.startsWith('platform_')).toBe(false)
    }
  })
  it('no source file names a platform_* or shared iam_* metric', () => {
    const src = walk('src').filter((f) => /\.tsx?$/.test(f)).map((f) => readFileSync(f, 'utf8')).join('\n')
    expect(src.match(/['"`]platform_[a-z_]+['"`]/g) ?? []).toEqual([])
    expect(src.match(/['"`]iam_(?!signup_)[a-z_]+_(total|seconds)['"`]/g) ?? []).toEqual([])
  })
  it('names are unique', () => expect(new Set(defs.map((d) => d.name)).size).toBe(defs.length))
})

describe('Observability Standard: naming', () => {
  it('counters end in _total, histograms in _seconds, and nothing else does', () => {
    for (const d of defs) {
      if (d.type === 'counter') expect(d.name, d.name).toMatch(/_total$/)
      else expect(d.name, d.name).toMatch(/_seconds$/)
      if (d.type === 'counter') expect(d.name).not.toMatch(/_seconds$/)
    }
  })
  it('no gauge is defined (none is needed)', () => expect(defs.filter((d) => !['counter', 'histogram'].includes(d.type))).toEqual([]))
})

describe('Observability Standard: labels', () => {
  it('no high-cardinality label, and no injected label declared locally', () => {
    for (const d of defs) for (const l of Object.keys(d.labels)) {
      expect(HIGH_CARDINALITY, `${d.name}{${l}}`).not.toContain(l)
      expect(INJECTED, `${d.name}{${l}} is injected by the SDK`).not.toContain(l)
    }
  })
  it('every label has a closed, non-empty value set of lower_snake values', () => {
    for (const d of defs) for (const [l, values] of Object.entries(d.labels)) {
      expect(values.length, `${d.name}{${l}}`).toBeGreaterThan(0)
      expect(new Set(values).size).toBe(values.length)
      for (const v of values) expect(v, `${d.name}{${l}=${v}}`).toMatch(/^[a-z][a-z0-9_]*$/)
    }
  })
  it('series per metric stay bounded (cardinality budget 50)', () => {
    for (const d of defs) expect(Object.values(d.labels).reduce((n, v) => n * v.length, 1), d.name).toBeLessThanOrEqual(50)
  })
})

describe('Observability Standard: registry and inventory', () => {
  it('every metric, label and label value is in the inventory (docs/observability/metrics.md)', () => {
    for (const d of defs) {
      expect(doc, d.name).toContain(`\`${d.name}\``)
      for (const [l, values] of Object.entries(d.labels)) {
        expect(doc, `${d.name}{${l}}`).toContain(`\`${l}\``)
        for (const v of values) expect(doc, `${l}=${v}`).toContain(v)
      }
    }
  })
  it('the inventory states the tier, owner and that no Tier 1/2 ratification is requested', () => {
    expect(doc).toMatch(/Tier 3/)
    expect(doc).toMatch(/iam_signup_/)
    expect(doc).toMatch(/No platform_\* or domain-shared metric is proposed/)
  })
  it('the inventory lists no metric the code does not define', () => {
    const listed = [...doc.matchAll(/`(iam_signup_[a-z_]+)`/g)].map((m) => m[1])
    expect(new Set(listed)).toEqual(new Set(defs.map((d) => d.name)))
  })
})
