// Smoke tests of the served sign-up page (LLD §15): the document, the SPA rule, the hashed assets, the runtime
// config validated by the SDK, the security headers, and, live, the BFF's session cookie. GET only, against
// SMOKE_BASE_URL (test/smoke/README.md).
import { RuntimeConfigError, setRuntimeConfig, tryGetConfig } from '@bcbp-solutions-fzc-llc/frontend-sdk/config'
import { initializeCore } from '@bcbp-solutions-fzc-llc/frontend-sdk/core'
import { beforeAll, describe, expect, it } from '@rstest/core'
import { smokeenv } from './env'

const { baseUrl, mode, environment } = smokeenv
const image = mode === 'image'

interface Fetched {
  url: string
  status: number
  headers: Headers
  text: string
}

async function get(path: string, headers?: Record<string, string>): Promise<Fetched> {
  const url = new URL(path, baseUrl).href
  const res = await fetch(url, { method: 'GET', redirect: 'manual', ...(headers ? { headers } : {}), signal: AbortSignal.timeout(20_000) })
  return { url, status: res.status, headers: res.headers, text: await res.text() }
}
const where = (r: Fetched, what = '') => `GET ${r.url}${what ? `: ${what}` : ''}`
const type = (r: Fetched) => r.headers.get('content-type') ?? ''
const cache = (r: Fetched) => r.headers.get('cache-control') ?? ''
/** nginx's own 404 page is HTML: what matters is that it is not the app document. */
const isAppDocument = (r: Fetched) => /<div id=["']?app\b/.test(r.text)

/** CSP directive → values. */
function directives(csp: string): Map<string, string[]> {
  const out = new Map<string, string[]>()
  for (const part of csp.split(';')) {
    const [name, ...values] = part.trim().split(/\s+/)
    if (name) out.set(name.toLowerCase(), values)
  }
  return out
}

let doc: Fetched
beforeAll(async () => {
  doc = await get('/')
})

describe('the document', () => {
  it('is HTML with the app root, never cached, and loads only external same-origin scripts', () => {
    expect(doc.status, where(doc)).toBe(200)
    expect(type(doc)).toMatch(/^text\/html/i)
    expect(doc.text).toMatch(/<div id=["']?app\b/)
    expect(cache(doc)).toMatch(/\bno-(cache|store)\b/)
    for (const [, attrs = '', body = ''] of doc.text.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
      expect(body.trim(), where(doc, `inline script <script${attrs}>`)).toBe('')
      expect(/\bsrc\s*=\s*["']\//.test(attrs), where(doc, `<script${attrs}> must use a root-absolute src`)).toBe(true)
    }
  })

  it('a deep link and an extension-less path get the document (the SPA rule)', async () => {
    for (const p of ['/anything/else', '/users/john.doe']) {
      const r = await get(p)
      expect(r.status, where(r)).toBe(200)
      expect(type(r)).toMatch(/^text\/html/i)
    }
  })

  it('carries the sign-up CSP: Turnstile, Trusted Types, no framing, and no Stripe unless paid is on', () => {
    const csp = doc.headers.get('content-security-policy')
    if (!csp) {
      expect(image, 'the image must set the CSP itself').toBe(false) // live: CloudFront sets it; the live test below checks it
      return
    }
    const d = directives(csp)
    expect(d.get('default-src')).toEqual(["'none'"])
    expect(d.get('script-src')).toEqual(expect.arrayContaining(["'self'", 'https://challenges.cloudflare.com']))
    expect(d.get('frame-src')).toContain('https://challenges.cloudflare.com')
    // Only the app origin may frame the page (the sign-in page's sign-up panel): one https origin, never * or 'self' alone.
    expect(d.get('frame-ancestors')).toHaveLength(1)
    expect(d.get('frame-ancestors')![0]).toMatch(/^https:\/\/[a-z0-9.-]+$/)
    expect(d.get('require-trusted-types-for')).toEqual(["'script'"])
    expect(d.get('trusted-types')).toContain('signup-third-party')
    expect(d.get('connect-src')).toContain("'self'")
    for (const [name, values] of d) {
      expect(values, `${name} must not allow unsafe-inline/eval`).not.toEqual(expect.arrayContaining(["'unsafe-inline'"]))
      expect(values).not.toEqual(expect.arrayContaining(["'unsafe-eval'"]))
      expect(values.join(' ')).not.toMatch(/auth\.bcbpsolutions\.com/) // no Keycloak origin on this host
    }
    if (image) expect(csp).not.toContain('stripe.com')
  })

  it('has the platform headers', () => {
    expect(doc.headers.get('x-content-type-options')).toBe('nosniff')
    expect(doc.headers.get('x-frame-options'), 'frame-ancestors governs; X-Frame-Options cannot name an origin').toBeNull()
    expect(doc.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin')
    expect(doc.headers.get('server') ?? '').not.toMatch(/nginx\/\d/)
  })
})

describe('assets', () => {
  it('the entry scripts are served as JavaScript, immutable', async () => {
    const srcs = [...doc.text.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/gi)].map((m) => m[1]!)
    expect(srcs.length).toBeGreaterThan(0)
    for (const s of srcs) {
      const r = await get(s)
      expect(r.status, where(r)).toBe(200)
      expect(type(r)).toMatch(/javascript/i)
      expect(cache(r)).toMatch(/immutable/)
    }
  })
  it('no source maps are served', async () => {
    const entry = [...doc.text.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/gi)].map((m) => m[1]!)[0]!
    expect((await get(`${entry}.map`)).status).toBe(404)
  })
  it('a missing asset is a 404, never the page', async () => {
    for (const p of ['/assets/missing.js', '/missing.css', '/config/missing.json']) {
      const r = await get(p)
      expect(r.status, where(r)).toBe(404)
      expect(isAppDocument(r), where(r, 'must not be index.html')).toBe(false)
    }
  })
})

describe('the runtime config', () => {
  let cfg: Fetched
  beforeAll(async () => {
    cfg = await get('/config/runtime.json')
  })
  it('is JSON, never cached, and valid for the SDK, with an https auth.signInUrl', () => {
    expect(cfg.status, where(cfg)).toBe(200)
    expect(type(cfg)).toMatch(/^application\/json/i)
    expect(cache(cfg)).toMatch(/\bno-(cache|store)\b/)
    const body = JSON.parse(cfg.text) as { auth?: { signInUrl?: string }; flags?: Record<string, string> }
    expect(body.auth?.signInUrl, 'auth.signInUrl').toMatch(/^https:\/\//)
    initializeCore({ serviceName: 'signup', domain: 'iam', environment, buildVersion: 'smoke' } as never)
    try {
      setRuntimeConfig(body as never)
    } catch (e) {
      if (!(e instanceof RuntimeConfigError)) throw e
      throw new Error(`${where(cfg)} is not valid for the SDK: ${e.message}`)
    }
    expect(tryGetConfig()).toBeDefined()
  })
  it('paid sign-up is off by default in the image', () => {
    if (!image) return
    expect((JSON.parse(cfg.text) as { flags?: Record<string, string> }).flags?.['signup.paid.enabled']).toBe('false')
  })
})

describe('the edge does not answer the page for BFF, telemetry or report paths', () => {
  it.each(['/api/v1/signup/session', '/otel/v1/traces', '/csp-report'])('%s is never index.html', async (p) => {
    const r = await get(p)
    expect(isAppDocument(r), where(r, 'must not be index.html')).toBe(false)
    if (image) expect(r.status, where(r)).toBe(404)
  })
  it('dotfiles are never routes', async () => {
    expect((await get('/.env')).status).toBe(404)
  })
})

describe.skipIf(image)('live deployment (LLD §15)', () => {
  it('sets HSTS', () => {
    expect(doc.headers.get('strict-transport-security') ?? '').toMatch(/max-age=\d{7,}/)
  })
  it('carries a CSP (CloudFront) with Turnstile, Trusted Types and no framing', () => {
    const csp = doc.headers.get('content-security-policy') ?? ''
    expect(csp).toContain('https://challenges.cloudflare.com')
    expect(csp).toMatch(/frame-ancestors https:\/\/\S+/)
    expect(csp).toContain("require-trusted-types-for 'script'")
  })
  it('SB-1 answers 200 with a strict session cookie and no-store', async () => {
    const r = await get('/api/v1/signup/session')
    expect(r.status, where(r)).toBe(200)
    expect(cache(r)).toMatch(/no-store/)
    const cookie = r.headers.get('set-cookie') ?? ''
    expect(cookie).toMatch(/^sbff_sid=/)
    for (const attr of ['HttpOnly', 'Secure', 'SameSite=Strict']) expect(cookie).toContain(attr)
    expect(cookie).toContain('Path=/api/v1/signup')
  })
  it('the terms URL is configured in prod', async () => {
    if (environment !== 'prod') return
    const body = JSON.parse((await get('/config/runtime.json')).text) as { flags?: Record<string, string> }
    expect(body.flags?.['signup.legal.termsUrl'], 'signup.legal.termsUrl').toMatch(/^https:\/\//)
  })
})
