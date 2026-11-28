// Shared look, from the Aura tokens (ADR 0003).
export const card = 'rounded-[18px] border border-white/70 bg-aura-surface shadow-dash'
export const input =
  'w-full rounded-lg border border-aura-border bg-transparent px-3 py-2 text-sm text-aura-text outline-none ring-1 ring-transparent placeholder:text-aura-muted/50 focus:border-aura-primary/40 focus:ring-aura-primary/25 aria-[invalid=true]:border-red-600'
export const btnPrimary =
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-aura-primary px-4 py-2 text-sm font-semibold text-white shadow-login-btn transition-opacity hover:brightness-90 disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none'
export const btnOutline =
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-aura-border bg-aura-surface px-3 py-1.5 text-sm font-medium text-aura-text transition-colors hover:bg-aura-hover disabled:cursor-not-allowed disabled:opacity-50'
// Text in the brand colour uses the AA ink, not the brand fill (ADR 0003: daisyUI's own colours failed AA on Aura surfaces).
export const link = 'font-medium text-aura-primary-ink underline underline-offset-2 hover:brightness-90'
export const errorInk = 'text-aura-error-ink'
export const heading = 'text-xl font-bold text-aura-text outline-none'
