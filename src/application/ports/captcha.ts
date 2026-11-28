/** Bot check (LLD §6.2). A token is single use: `reset()` after every request. */
export interface CaptchaPort {
  readonly available: boolean
  /** Starts loading the widget in the background; resolves when ready. Never rejects. */
  ready(siteKey: string): Promise<boolean>
  /** Executes the invisible widget and resolves a fresh single-use token; rejects when unavailable or failed. */
  token(): Promise<string>
  reset(): void
}
