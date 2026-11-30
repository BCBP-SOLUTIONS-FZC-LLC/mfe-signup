// The `signup-third-party` Trusted Types policy (LLD §13.3): its createScriptURL accepts only the two
// vendor script URLs and throws on anything else. Without Trusted Types (tests, old browsers) the URL
// passes through the same allow-list check.
export const TURNSTILE_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
export const STRIPE_URL = 'https://js.stripe.com/v3/'
const ALLOWED: readonly string[] = [TURNSTILE_URL, STRIPE_URL]

interface TTPolicy {
  createScriptURL(url: string): unknown
}
let policy: TTPolicy | undefined

function allowed(url: string): string {
  if (!ALLOWED.includes(url)) throw new TypeError('script URL not allowed')
  return url
}

export function trustedScriptUrl(url: string): string {
  const tt = (globalThis as { trustedTypes?: { createPolicy(name: string, rules: { createScriptURL(u: string): string }): TTPolicy } }).trustedTypes
  if (!tt) return allowed(url)
  policy ??= tt.createPolicy('signup-third-party', { createScriptURL: allowed })
  return policy.createScriptURL(url) as string
}

/** Loads a script once per page; resolves when it has run. */
const loading = new Map<string, Promise<void>>()
export function loadScriptOnce(url: string): Promise<void> {
  let p = loading.get(url)
  if (!p) {
    p = new Promise<void>((resolve, reject) => {
      const el = document.createElement('script')
      // The assignment is a Trusted Types sink: the policy returns the TrustedScriptURL.
      ;(el as unknown as { src: unknown }).src = trustedScriptUrl(url)
      el.async = true
      el.crossOrigin = 'anonymous'
      el.onload = () => resolve()
      el.onerror = () => {
        loading.delete(url)
        reject(new Error('script failed to load'))
      }
      document.head.appendChild(el)
    })
    loading.set(url, p)
  }
  return p
}
