// PaymentPort over Stripe Elements (LLD §3.2, §7.6, §13.3): the script is loaded only when the card element
// is first mounted (the user picked Subscribe now); the card is typed in Stripe's own iframe, so no card
// data is ever in our DOM, state, logs or requests. Only a payment-method id and, for 3-D Secure, the
// authentication result reach our code. The token is reused until the card changes, so that after 3-D
// Secure the BFF receives the same body again (SB-5 202 `payment_action_required`).
import type { PaymentPort } from '../../application/ports/payment'
import { loadScriptOnce, STRIPE_URL } from '../security/trustedScript'

interface StripeCard {
  mount(el: HTMLElement): void
  on(event: 'change', cb: (e: { complete: boolean; error?: { message?: string } }) => void): void
  clear(): void
  unmount(): void
  destroy(): void
}
interface StripeApi {
  elements(): { create(type: 'card', o?: Record<string, unknown>): StripeCard }
  createPaymentMethod(o: { type: 'card'; card: StripeCard }): Promise<{ paymentMethod?: { id: string }; error?: { message?: string } }>
  confirmCardPayment(secret: string): Promise<{ error?: unknown; paymentIntent?: { status: string } }>
}
const factory = () => (globalThis as { Stripe?: (key: string) => StripeApi }).Stripe

export function createStripe(publishableKey: string): PaymentPort {
  let stripe: StripeApi | undefined
  let card: StripeCard | undefined
  let token: string | undefined
  const listeners = new Set<(s: { complete: boolean; error?: string }) => void>()

  return {
    async mount(element) {
      await loadScriptOnce(STRIPE_URL)
      const make = factory()
      if (!make) throw new Error('stripe missing')
      stripe ??= make(publishableKey)
      card = stripe.elements().create('card', { hidePostalCode: true })
      card.mount(element)
      card.on('change', (e) => {
        token = undefined // the card changed: a new token is needed
        for (const l of listeners) l({ complete: e.complete, error: e.error?.message })
      })
    },
    onChange(cb) {
      listeners.add(cb)
      return () => void listeners.delete(cb)
    },
    async createToken() {
      if (token) return token
      if (!stripe || !card) throw new Error('card not ready')
      const r = await stripe.createPaymentMethod({ type: 'card', card })
      if (r.error || !r.paymentMethod) throw new Error('card refused')
      return (token = r.paymentMethod.id)
    },
    async confirmAction(clientSecret) {
      if (!stripe) return false
      const r = await stripe.confirmCardPayment(clientSecret)
      return !r.error && ['succeeded', 'requires_capture', 'processing'].includes(r.paymentIntent?.status ?? '')
    },
    clear() {
      token = undefined
      card?.clear()
      for (const l of listeners) l({ complete: false })
    },
    unmount() {
      token = undefined
      card?.unmount()
      card?.destroy()
      card = undefined
    },
  }
}
