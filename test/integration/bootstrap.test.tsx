// The host-page start-up order of LLD §7.1, with every SDK subpath replaced by a recording fake, the fatal
// paths, and "no /auth, /authz, /mfe, /storage, /nav" (they are never imported).
import { afterEach, beforeEach, describe, expect, it, rs } from '@rstest/core'
import local from '../../config/runtime.local.json'
import * as actualReact from '@bcbp-solutions-fzc-llc/frontend-sdk/react' with { rstest: 'importActual' }

const calls: string[] = []
const rec = (name: string) => (...args: unknown[]) => {
  calls.push(name)
  const hook = (globalThis as { __hooks?: Record<string, (...a: unknown[]) => unknown> }).__hooks?.[name]
  return hook ? hook(...args) : undefined
}

rs.mock('@bcbp-solutions-fzc-llc/frontend-sdk/security', () => ({ installTrustedTypesPolicy: rec('installTrustedTypesPolicy') }))
rs.mock('@bcbp-solutions-fzc-llc/frontend-sdk/config', () => ({
  loadRuntimeConfig: rec('loadRuntimeConfig'),
  setRuntimeConfig: rec('setRuntimeConfig'),
  getConfig: () => ({ ...local, flags: {}, auth: { ...local.auth, signInUrl: 'https://app.example.com/login' } }),
  tryGetConfig: () => undefined,
}))
rs.mock('@bcbp-solutions-fzc-llc/frontend-sdk/core', () => ({ initializeCore: rec('initializeCore') }))
rs.mock('@bcbp-solutions-fzc-llc/frontend-sdk/tracing', () => ({ initializeTracing: rec('initializeTracing') }))
rs.mock('@bcbp-solutions-fzc-llc/frontend-sdk/logging', () => ({
  initializeLogging: rec('initializeLogging'),
  getLogger: () => ({ warn: () => undefined, error: rec('logger.error'), info: () => undefined, debug: () => undefined }),
}))
rs.mock('@bcbp-solutions-fzc-llc/frontend-sdk/metrics', () => ({ initializeMetrics: rec('initializeMetrics'), startWebVitals: rec('startWebVitals'), getServiceMeter: () => ({ counter: () => ({ add: () => undefined }), histogram: () => ({ record: () => undefined }) }) }))
rs.mock('@bcbp-solutions-fzc-llc/frontend-sdk/flags', () => ({ setFlagProvider: rec('setFlagProvider'), runtimeConfigFlagProvider: () => ({}) }))
rs.mock('@bcbp-solutions-fzc-llc/frontend-sdk/i18n', () => ({ initializeI18n: rec('initializeI18n'), registerNamespace: rec('registerNamespace') }))
rs.mock('@bcbp-solutions-fzc-llc/frontend-sdk/react', () => ({ ...actualReact, installGlobalErrorHandlers: rec('installGlobalErrorHandlers') }))
rs.mock('react-dom/client', () => ({ createRoot: () => ({ render: rec('render') }) }))

const hooks = (h: Record<string, (...a: unknown[]) => unknown>) => ((globalThis as { __hooks?: unknown }).__hooks = h)
const config = { ...local, flags: {}, auth: { ...local.auth, signInUrl: 'https://app.example.com/login' } }

beforeEach(() => {
  calls.length = 0
  document.body.innerHTML = '<div id="app"></div>'
  history.replaceState(null, '', '/?plan=pro&utm_source=ad')
  rs.resetModules()
})
afterEach(() => {
  delete (globalThis as { __hooks?: unknown }).__hooks
  rs.unstubAllGlobals()
})

describe('bootstrap (LLD §7.1)', () => {
  it('runs the steps in order and strips unknown query keys after the first render', async () => {
    hooks({ loadRuntimeConfig: () => Promise.resolve(config), initializeI18n: () => Promise.resolve('en') })
    const { bootstrap } = await import('../../src/app/bootstrap/bootstrap')
    await bootstrap()
    expect(calls).toEqual([
      'installTrustedTypesPolicy',
      'loadRuntimeConfig',
      'initializeCore',
      'setRuntimeConfig',
      'initializeTracing',
      'initializeLogging',
      'initializeMetrics',
      'installGlobalErrorHandlers',
      'startWebVitals',
      'setFlagProvider',
      'registerNamespace',
      'initializeI18n',
      'render',
    ])
    expect(location.search).toBe('?plan=pro')
  })

  it('identifies the page as service signup in domain iam, with the config\'s environment', async () => {
    let identity: unknown
    hooks({ loadRuntimeConfig: () => Promise.resolve({ ...config, environment: 'staging' }), initializeCore: (i: unknown) => (identity = i), initializeI18n: () => Promise.resolve('en') })
    const { bootstrap } = await import('../../src/app/bootstrap/bootstrap')
    await bootstrap()
    expect(identity).toMatchObject({ serviceName: 'signup', domain: 'iam', environment: 'staging' })
  })

  it('a runtime config that cannot load is fatal, after identifying with the build-time environment so it can be logged', async () => {
    hooks({ loadRuntimeConfig: () => Promise.reject(new Error('no config')) })
    const { bootstrap } = await import('../../src/app/bootstrap/bootstrap')
    await expect(bootstrap()).rejects.toThrow('no config')
    expect(calls).toEqual(['installTrustedTypesPolicy', 'loadRuntimeConfig', 'initializeCore', 'initializeLogging', 'logger.error'])
  })

  it('an invalid required option is fatal and reported as essential error', async () => {
    hooks({ loadRuntimeConfig: () => Promise.resolve({ ...config, flags: { 'signup.appBaseUrl': 'http://not-https' } }), initializeI18n: () => Promise.resolve('en') })
    const { bootstrap } = await import('../../src/app/bootstrap/bootstrap')
    await expect(bootstrap()).rejects.toThrow()
    expect(calls).toContain('logger.error')
    expect(calls).not.toContain('render')
  })

  it('a throw before the identity exists is not reported (nothing to report under)', async () => {
    hooks({ installTrustedTypesPolicy: () => { throw new Error('tt') } })
    const { bootstrap } = await import('../../src/app/bootstrap/bootstrap')
    await expect(bootstrap()).rejects.toThrow('tt')
    expect(calls).toEqual(['installTrustedTypesPolicy'])
  })

  it('a missing #app root is fatal', async () => {
    document.body.innerHTML = ''
    hooks({ loadRuntimeConfig: () => Promise.resolve(config), initializeI18n: () => Promise.resolve('en') })
    const { bootstrap } = await import('../../src/app/bootstrap/bootstrap')
    await expect(bootstrap()).rejects.toThrow('#app')
  })

  it('never imports sign-in, authorization, remotes, storage or navigation', async () => {
    const { readFileSync, readdirSync, statSync } = await import('node:fs')
    const { join } = await import('node:path')
    const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]))
    const src = walk('src').filter((f) => /\.tsx?$/.test(f)).map((f) => readFileSync(f, 'utf8').replace(/\/\/.*$/gm, '')).join('\n')
    for (const sub of ['auth', 'authz', 'mfe', 'storage', 'nav']) expect(src).not.toContain(`frontend-sdk/${sub}'`)
    for (const fn of ['initializeAuth', 'createOidcProvider', 'setAuthorizer', 'loadManifest', 'startVersionPolling']) expect(src).not.toContain(fn)
  })

  it('host-only SDK functions are called from app/bootstrap only', async () => {
    const { readFileSync, readdirSync, statSync } = await import('node:fs')
    const { join } = await import('node:path')
    const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]))
    const offenders = walk('src')
      .filter((f) => /\.tsx?$/.test(f) && !f.includes(join('app', 'bootstrap')))
      .filter((f) => /\b(initializeCore|initializeTracing|initializeLogging|initializeMetrics|initializeI18n|loadRuntimeConfig|setRuntimeConfig|installTrustedTypesPolicy|installGlobalErrorHandlers)\b/.test(readFileSync(f, 'utf8').replace(/\/\/.*$/gm, '')))
    // telemetry/metrics.ts only reads; options.ts imports getConfig. The one exception is reportStartupFailure-style
    // logging, which lives in bootstrap too.
    expect(offenders).toEqual([])
  })
})
