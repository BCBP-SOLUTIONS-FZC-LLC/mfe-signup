import { afterEach, describe, expect, it, rs } from '@rstest/core'
import { createStripe } from '../../../src/infrastructure/payment/stripe'

afterEach(() => {
  rs.restoreAllMocks()
  delete (globalThis as { Stripe?: unknown }).Stripe
})

function fake(opts: { pm?: () => Promise<unknown>; confirm?: () => Promise<unknown> } = {}) {
  let change: (e: { complete: boolean; error?: { message: string } }) => void = () => undefined
  const log: string[] = []
  const card = {
    mount: () => log.push('mount'),
    on: (_: string, cb: typeof change) => (change = cb),
    clear: () => log.push('clear'),
    unmount: () => log.push('unmount'),
    destroy: () => log.push('destroy'),
  }
  let n = 0
  const api = {
    elements: () => ({ create: () => card }),
    createPaymentMethod: opts.pm ?? (() => Promise.resolve({ paymentMethod: { id: `pm_${++n}` } })),
    confirmCardPayment: opts.confirm ?? (() => Promise.resolve({ paymentIntent: { status: 'succeeded' } })),
  }
  ;(globalThis as { Stripe?: unknown }).Stripe = (key: string) => (log.push(`key:${key}`), api)
  // The script load is faked: the adapter's loadScriptOnce appends a <script>.
  rs.spyOn(document.head, 'appendChild').mockImplementation(((el: HTMLScriptElement) => (queueMicrotask(() => el.onload?.(new Event('load'))), el)) as never)
  return { log, emit: (e: Parameters<typeof change>[0]) => change(e) }
}

describe('Stripe adapter (LLD §7.6)', () => {
  it('mounts the card element with the publishable key and reports changes', async () => {
    const f = fake()
    const p = createStripe('pk_test_1')
    const seen: unknown[] = []
    const off = p.onChange((s) => seen.push(s))
    await p.mount(document.createElement('div'))
    f.emit({ complete: true })
    f.emit({ complete: false, error: { message: 'Your card number is incomplete.' } })
    off()
    f.emit({ complete: true })
    expect(f.log).toContain('key:pk_test_1')
    expect(seen).toEqual([{ complete: true, error: undefined }, { complete: false, error: 'Your card number is incomplete.' }])
  })
  it('reuses the payment-method id until the card changes (3-D Secure re-POST sends the same body)', async () => {
    const f = fake()
    const p = createStripe('pk_test_1')
    await p.mount(document.createElement('div'))
    expect(await p.createToken()).toBe('pm_1')
    expect(await p.createToken()).toBe('pm_1')
    f.emit({ complete: true })
    expect(await p.createToken()).toBe('pm_2')
    p.clear()
    expect(await p.createToken()).toBe('pm_3')
  })
  it('refuses a token before the card is mounted, and when Stripe refuses the card', async () => {
    fake({ pm: () => Promise.resolve({ error: { message: 'declined' } }) })
    const p = createStripe('pk_test_1')
    await expect(p.createToken()).rejects.toThrow('not ready')
    await p.mount(document.createElement('div'))
    await expect(p.createToken()).rejects.toThrow('refused')
  })
  it('3-D Secure: true when authenticated, false on an error or a failed intent, false without Stripe', async () => {
    fake()
    const p = createStripe('pk_test_1')
    expect(await p.confirmAction('cs')).toBe(false) // not mounted yet
    await p.mount(document.createElement('div'))
    expect(await p.confirmAction('cs')).toBe(true)
    fake({ confirm: () => Promise.resolve({ error: { message: 'x' } }) })
    const q = createStripe('pk_test_1')
    await q.mount(document.createElement('div'))
    expect(await q.confirmAction('cs')).toBe(false)
    fake({ confirm: () => Promise.resolve({ paymentIntent: { status: 'requires_payment_method' } }) })
    const r = createStripe('pk_test_1')
    await r.mount(document.createElement('div'))
    expect(await r.confirmAction('cs')).toBe(false)
  })
  it('unmount destroys the element; a missing Stripe global is an error', async () => {
    const f = fake()
    const p = createStripe('pk_test_1')
    await p.mount(document.createElement('div'))
    p.unmount()
    expect(f.log).toEqual(expect.arrayContaining(['unmount', 'destroy']))
    delete (globalThis as { Stripe?: unknown }).Stripe
    await expect(createStripe('pk_test_1').mount(document.createElement('div'))).rejects.toThrow('missing')
  })
})
