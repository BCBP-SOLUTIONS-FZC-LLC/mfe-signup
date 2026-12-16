// Page options from the runtime configuration (LLD §6.2, §14.3).
export interface SignupOptions {
  readonly paidEnabled: boolean
  readonly stripePublishableKey?: string
  readonly appBaseUrl: string
  readonly workspacePathPrefix: string
  readonly signInUrl: string
  /** The terms URL for a version, or undefined when none is configured. */
  termsUrl(version: string | undefined): string | undefined
  readonly privacyUrl?: string
  readonly helpUrl?: string
  readonly seatsMax: number
  readonly staticPrices: Readonly<Record<string, string>>
}
