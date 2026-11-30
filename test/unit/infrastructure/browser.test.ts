import { afterEach, describe, expect, it, rs } from '@rstest/core'
import { createBrowser, stripUnknownQuery, systemClock } from '../../../src/infrastructure/browser/browser'
import { TURNSTILE_URL, STRIPE_URL, loadScriptOnce, trustedScriptUrl } from '../../../src/infrastructure/security/trustedScript'
import { createTurnstile, TOKEN_TIMEOUT_MS } from '../../../src/infrastructure/captcha/turnstile'
import { unavailablePayment } from '../../../src/infrastructure/payment/unavailable'

afterEach(() => {
  rs.restoreAllMocks()
  rs.useRealTimers()
  history.replaceState(null, '', '/')
  delete (globalThis as { turnstile?: unknown }).turnstile
})

describe('browser adapter', () => {
  it('clock', () => expect(Math.abs(systemClock.now() - Date.now())).toBeLessThan(50))
  it('guards unload only while active', () => {
    const b = createBrowser()
    const ev = (): BeforeUnloadEvent => Object.assign(new Event('beforeunload', { cancelable: true }), { returnValue: 'x' }) as BeforeUnloadEvent
    const idle = ev()
    window.dispatchEvent(idle)
    expect(idle.defaultPrevented).toBe(false)
    b.guardUnload(true)
    const busy = ev()
    window.dispatchEvent(busy)
    expect(busy.defaultPrevented).toBe(true)
    b.guardUnload(false)
  })
  it('page hide subscribes and unsubscribes', () => {
    const cb = rs.fn()
    const off = createBrowser().onPageHide(cb)
    window.dispatchEvent(new Event('pagehide'))
    off()
    window.dispatchEvent(new Event('pagehide'))
    expect(cb).toHaveBeenCalledTimes(1)
  })
  it('copies, and says so when the clipboard refuses', async () => {
    const write = rs.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: write }, configurable: true })
    expect(await createBrowser().copy('abc')).toBe(true)
    write.mockRejectedValueOnce(new Error('denied'))
    expect(await createBrowser().copy('abc')).toBe(false)
  })
  it('reads plan and mode, and strips every other query key', () => {
    history.replaceState(null, '', '/?plan=pro&mode=paid&utm_source=x&token=secret#h')
    expect(createBrowser().query()).toEqual({ plan: 'pro', mode: 'paid' })
    stripUnknownQuery()
    expect(location.search).toBe('?plan=pro&mode=paid')
    expect(location.hash).toBe('#h')
    history.replaceState(null, '', '/?utm=1')
    stripUnknownQuery()
    expect(location.search).toBe('')
    stripUnknownQuery() // nothing to strip: no-op
  })
})

describe('Trusted Types policy for third-party scripts (LLD §13.3)', () => {
  it('accepts only the two vendor URLs, and throws on anything else', () => {
    expect(trustedScriptUrl(TURNSTILE_URL)).toBe(TURNSTILE_URL)
    expect(trustedScriptUrl(STRIPE_URL)).toBe(STRIPE_URL)
    expect(() => trustedScriptUrl('https://evil.example/x.js')).toThrow(TypeError)
    expect(() => trustedScriptUrl(`${TURNSTILE_URL}&x=1`)).toThrow(TypeError)
  })
  it('uses the signup-third-party policy when Trusted Types exist', () => {
    const createPolicy = rs.fn((_n: string, rules: { createScriptURL(u: string): string }) => ({ createScriptURL: (u: string) => `tt:${rules.createScriptURL(u)}` }))
    ;(globalThis as { trustedTypes?: unknown }).trustedTypes = { createPolicy }
    expect(trustedScriptUrl(STRIPE_URL)).toBe(`tt:${STRIPE_URL}`)
    expect(trustedScriptUrl(STRIPE_URL)).toBe(`tt:${STRIPE_URL}`)
    expect(createPolicy).toHaveBeenCalledTimes(1)
    expect(createPolicy.mock.calls[0]![0]).toBe('signup-third-party')
    delete (globalThis as { trustedTypes?: unknown }).trustedTypes
  })
})

/** Intercepts script elements appended to <head>: `result` decides if they load or fail. */
function fakeScripts(result: 'load' | 'error') {
  const added: HTMLScriptElement[] = []
  rs.spyOn(document.head, 'appendChild').mockImplementation(((el: HTMLScriptElement) => {
    added.push(el)
    queueMicrotask(() => (result === 'load' ? el.onload?.(new Event('load')) : el.onerror?.(new Event('error'))))
    return el
  }) as never)
  return added
}

describe('loadScriptOnce', () => {
  it('loads a script once per page, anonymous, async', async () => {
    const added = fakeScripts('load')
    await Promise.all([loadScriptOnce(STRIPE_URL), loadScriptOnce(STRIPE_URL)])
    expect(added).toHaveLength(1)
    expect(added[0]).toMatchObject({ crossOrigin: 'anonymous', async: true })
  })
  it('a failed load can be tried again', async () => {
    fakeScripts('error')
    await expect(loadScriptOnce(TURNSTILE_URL)).rejects.toThrow('failed')
    const added = fakeScripts('load')
    await loadScriptOnce(TURNSTILE_URL)
    expect(added.length).toBeGreaterThan(0)
  })
  it('refuses a URL that is not allowed before touching the DOM', async () => {
    await expect(loadScriptOnce('https://evil.example/x.js')).rejects.toThrow(TypeError)
  })
})

describe('Turnstile adapter', () => {
  const install = () => {
    const calls: string[] = []
    let options: Record<string, (t?: string) => void> & { sitekey?: string } = {}
    ;(globalThis as { turnstile?: unknown }).turnstile = {
      render: (_el: HTMLElement, o: typeof options) => ((options = o), calls.push('render'), 'w1'),
      execute: () => calls.push('execute'),
      reset: () => calls.push('reset'),
    }
    return { calls, opts: () => options }
  }

  it('ready() loads once and renders one invisible widget; token() executes it and resolves the callback token', async () => {
    fakeScripts('load')
    const t = install()
    const c = createTurnstile()
    expect(await Promise.all([c.ready('site'), c.ready('site')])).toEqual([true, true])
    expect(t.calls.filter((x) => x === 'render')).toHaveLength(1)
    expect(t.opts()).toMatchObject({ sitekey: 'site', execution: 'execute', appearance: 'interaction-only' })
    const p = c.token()
    await Promise.resolve()
    await Promise.resolve()
    t.opts().callback!('tok-1')
    expect(await p).toBe('tok-1')
    expect(t.calls).toContain('execute')
    c.reset()
    expect(t.calls.at(-1)).toBe('reset')
  })
  it('an error callback rejects the token', async () => {
    fakeScripts('load')
    const t = install()
    const c = createTurnstile()
    await c.ready('site')
    const p = c.token()
    await Promise.resolve()
    await Promise.resolve()
    t.opts()['error-callback']!()
    await expect(p).rejects.toThrow('captcha error')
  })
  it('a token that never comes times out', async () => {
    fakeScripts('load')
    install()
    const c = createTurnstile()
    await c.ready('site')
    rs.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const p = c.token()
    p.catch(() => undefined)
    await Promise.resolve()
    await Promise.resolve()
    await rs.advanceTimersByTimeAsync(TOKEN_TIMEOUT_MS + 1)
    await expect(p).rejects.toThrow('timeout')
  })
  it('a second token() supersedes the first', async () => {
    fakeScripts('load')
    const t = install()
    const c = createTurnstile()
    await c.ready('site')
    const a = c.token()
    a.catch(() => undefined)
    await Promise.resolve()
    await Promise.resolve()
    const b = c.token()
    await Promise.resolve()
    await Promise.resolve()
    t.opts().callback!('tok-2')
    await expect(a).rejects.toThrow('superseded')
    expect(await b).toBe('tok-2')
  })
  it('an expired callback is ignored; a timeout callback rejects the token', async () => {
    fakeScripts('load')
    const t = install()
    const c = createTurnstile()
    await c.ready('site')
    t.opts()['expired-callback']!()
    const p = c.token()
    await Promise.resolve()
    await Promise.resolve()
    t.opts()['timeout-callback']!()
    await expect(p).rejects.toThrow('timeout')
  })
  it('a blocked script makes it unavailable: ready() is false and token() rejects', async () => {
    fakeScripts('error')
    const c = createTurnstile()
    expect(c.available).toBe(true)
    expect(await c.ready('site')).toBe(false)
    expect(c.available).toBe(false)
    await expect(c.token()).rejects.toThrow('unavailable')
    c.reset() // never throws
  })
  it('a script that loads but defines no global is unavailable', async () => {
    fakeScripts('load')
    const c = createTurnstile()
    expect(await c.ready('site')).toBe(false)
  })
})

describe('payment placeholder while paid is off', () => {
  it('refuses everything', async () => {
    await unavailablePayment.mount(document.body)
    unavailablePayment.onChange(() => undefined)()
    await expect(unavailablePayment.createToken()).rejects.toThrow()
    expect(await unavailablePayment.confirmAction('x')).toBe(false)
    unavailablePayment.clear()
    unavailablePayment.unmount()
  })
})

describe('colour scheme', () => {
  it('sets data-theme from the browser preference and follows changes', async () => {
    const { followColorScheme } = await import('../../../src/infrastructure/browser/browser')
    let listener: () => void = () => undefined
    const query = { matches: true, addEventListener: (_: string, cb: () => void) => (listener = cb) }
    rs.spyOn(window, 'matchMedia').mockReturnValue(query as never)
    followColorScheme()
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
    query.matches = false
    listener()
    expect(document.documentElement.getAttribute('data-theme')).toBe('light')
  })
})

describe('embedded', () => {
  it('is true inside a frame, false at the top, true when a cross-origin top refuses the comparison', () => {
    const b = createBrowser()
    expect(b.embedded()).toBe(false)
    const top = Object.getOwnPropertyDescriptor(window, 'top')
    Object.defineProperty(window, 'top', { value: {}, configurable: true })
    expect(b.embedded()).toBe(true)
    Object.defineProperty(window, 'top', { get: () => { throw new Error('cross-origin') }, configurable: true })
    expect(b.embedded()).toBe(true)
    if (top) Object.defineProperty(window, 'top', top)
  })
})
