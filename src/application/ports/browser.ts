/** Browser behaviour presentation may not touch itself (LLD §3.1): unload guard, page hide, clipboard. */
export interface BrowserPort {
  /** While `active`, leaving the page asks first. */
  guardUnload(active: boolean): void
  /** Runs `cb` when the page is hidden or put in the back/forward cache. Returns the unsubscribe. */
  onPageHide(cb: () => void): () => void
  copy(text: string): Promise<boolean>
  /** The page is shown inside another page's frame (the sign-in page's sign-up panel): chrome is hidden, links leave the frame. */
  embedded(): boolean
  /** The `plan` and `mode` the link carried (LLD §4.2). */
  query(): { plan: string | null; mode: string | null }
}
