import type { PaymentPort } from '../../application/ports/payment'

/** Used while paid sign-up is switched off: nothing mounts and every call refuses. */
export const unavailablePayment: PaymentPort = {
  mount: () => Promise.resolve(),
  onChange: () => () => undefined,
  createToken: () => Promise.reject(new Error('payment unavailable')),
  confirmAction: () => Promise.resolve(false),
  clear: () => undefined,
  unmount: () => undefined,
}
