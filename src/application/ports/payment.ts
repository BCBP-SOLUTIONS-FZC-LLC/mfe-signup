/** Card entry in the provider's own iframe (LLD §6.2, §7.6): only a token ever reaches our code. */
export interface PaymentPort {
  mount(element: HTMLElement): Promise<void>
  onChange(cb: (state: { complete: boolean; error?: string }) => void): () => void
  /** A payment-method token for SB-5. */
  createToken(): Promise<string>
  /** 3-D Secure: completes the action for `clientSecret`; true when authenticated. */
  confirmAction(clientSecret: string): Promise<boolean>
  clear(): void
  unmount(): void
}
