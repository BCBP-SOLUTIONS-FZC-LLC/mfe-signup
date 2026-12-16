// CaptchaPort over Cloudflare Turnstile (LLD §3.2, §13.3): the script is loaded once, only after the first
// render; an invisible widget is executed on demand and resolves a single-use token.
import type { CaptchaPort } from '../../application/ports/captcha'
import { loadScriptOnce, TURNSTILE_URL } from '../security/trustedScript'

interface TurnstileApi {
  render(el: HTMLElement, o: Record<string, unknown>): string
  execute(id: string): void
  reset(id: string): void
  remove?(id: string): void
}
const api = () => (globalThis as { turnstile?: TurnstileApi }).turnstile

export const TOKEN_TIMEOUT_MS = 60_000

export function createTurnstile(): CaptchaPort {
  let widget: string | undefined
  let ok = true
  let loaded: Promise<boolean> | undefined
  let pending: { resolve(t: string): void; reject(e: Error): void; timer: ReturnType<typeof setTimeout> } | undefined

  const settle = (fn: (p: NonNullable<typeof pending>) => void) => {
    if (!pending) return
    const p = pending
    pending = undefined
    clearTimeout(p.timer)
    fn(p)
  }

  return {
    get available() {
      return ok
    },
    ready(siteKey) {
      loaded ??= loadScriptOnce(TURNSTILE_URL)
        .then(() => {
          const t = api()
          if (!t) throw new Error('turnstile missing')
          const host = document.createElement('div')
          host.setAttribute('data-turnstile-host', '')
          document.body.appendChild(host)
          widget = t.render(host, {
            sitekey: siteKey,
            execution: 'execute',
            appearance: 'interaction-only',
            callback: (token: string) => settle((p) => p.resolve(token)),
            'error-callback': () => settle((p) => p.reject(new Error('captcha error'))),
            'expired-callback': () => undefined,
            'timeout-callback': () => settle((p) => p.reject(new Error('captcha timeout'))),
          })
          return true
        })
        .catch(() => {
          ok = false
          return false
        })
      return loaded
    },
    async token() {
      if (!(await (loaded ?? Promise.resolve(false))) || widget === undefined) throw new Error('captcha unavailable')
      const t = api()!
      return new Promise<string>((resolve, reject) => {
        settle((p) => p.reject(new Error('superseded')))
        pending = { resolve, reject, timer: setTimeout(() => settle((p) => p.reject(new Error('captcha timeout'))), TOKEN_TIMEOUT_MS) }
        t.reset(widget!)
        t.execute(widget!)
      })
    },
    reset() {
      if (widget !== undefined) api()?.reset(widget)
    },
  }
}
