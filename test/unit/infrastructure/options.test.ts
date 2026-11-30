import { describe, expect, it } from '@rstest/core'
import type { RuntimeConfig } from '@bcbp-solutions-fzc-llc/frontend-sdk/config'
import { exactHttpsOrigin, httpsUrl, parsePrices, readSignupOptions } from '../../../src/infrastructure/configuration/options'
import local from '../../../config/runtime.local.json'

const cfg = (flags: Record<string, string> = {}, auth: Record<string, unknown> = {}) =>
  ({ ...local, environment: 'prod', flags, auth: { ...local.auth, signInUrl: 'https://app.example.com/login', ...auth } }) as unknown as RuntimeConfig

describe('readSignupOptions (LLD §14.3)', () => {
  it('has safe defaults', () => {
    const o = readSignupOptions(cfg())
    expect(o).toMatchObject({ paidEnabled: false, appBaseUrl: 'https://app.bcbpsolutions.com', seatsMax: 500, staticPrices: {} })
    expect(o.termsUrl('v1')).toBeUndefined()
    expect(o.privacyUrl).toBeUndefined()
  })
  it('paid needs the flag and a valid publishable key', () => {
    expect(readSignupOptions(cfg({ 'signup.paid.enabled': 'true' })).paidEnabled).toBe(false)
    expect(readSignupOptions(cfg({ 'signup.paid.enabled': 'true', 'signup.stripe.publishableKey': 'sk_live_x' })).paidEnabled).toBe(false)
    expect(readSignupOptions(cfg({ 'signup.paid.enabled': 'true', 'signup.stripe.publishableKey': 'pk_test_abc123' })).paidEnabled).toBe(true)
  })
  it('terms URL substitutes {version}; non-https is dropped', () => {
    expect(readSignupOptions(cfg({ 'signup.legal.termsUrl': 'https://x.com/t/{version}' })).termsUrl('2026 1')).toBe('https://x.com/t/2026%201')
    expect(readSignupOptions(cfg({ 'signup.legal.privacyUrl': 'http://x.com/p' })).privacyUrl).toBeUndefined()
  })
  it('a bad required option is fatal', () => {
    expect(() => readSignupOptions(cfg({ 'signup.appBaseUrl': 'https://app.example.com/path' }))).toThrow()
    expect(() => readSignupOptions(cfg({}, { signInUrl: 'http://insecure' }))).toThrow()
  })
  it('seats cap and prices', () => {
    expect(readSignupOptions(cfg({ 'signup.seats.max': '20' })).seatsMax).toBe(20)
    expect(readSignupOptions(cfg({ 'signup.seats.max': '5000' })).seatsMax).toBe(500)
    expect(readSignupOptions(cfg({ 'signup.prices': 'starter=$35;pro=$69;bad;x=' })).staticPrices).toEqual({ starter: '$35', pro: '$69' })
  })
  it('helpers', () => {
    expect(exactHttpsOrigin('https://a.com')).toBe('https://a.com')
    expect(exactHttpsOrigin('https://a.com/')).toBeUndefined()
    expect(httpsUrl('https://u:p@a.com')).toBe(false)
    expect(parsePrices(undefined)).toEqual({})
  })
})

describe('http is for local, dev and test only', () => {
  const withEnv = (environment: string, signInUrl: string) => ({ ...cfg({}, { signInUrl }), environment }) as unknown as RuntimeConfig
  it('accepts an http sign-in URL in local, dev and test, never in staging or prod', () => {
    for (const e of ['local', 'dev', 'test']) expect(readSignupOptions(withEnv(e, 'http://localhost:5001/')).signInUrl).toBe('http://localhost:5001/')
    for (const e of ['staging', 'prod']) expect(() => readSignupOptions(withEnv(e, 'http://localhost:5001/'))).toThrow()
  })
  it('exactHttpsOrigin and httpsUrl honour the environment', () => {
    expect(exactHttpsOrigin('http://localhost:5001', 'local')).toBe('http://localhost:5001')
    expect(exactHttpsOrigin('http://localhost:5001')).toBeUndefined()
    expect(httpsUrl('http://x.test/a', 'dev')).toBe(true)
    expect(httpsUrl('http://x.test/a', 'prod')).toBe(false)
  })
})
