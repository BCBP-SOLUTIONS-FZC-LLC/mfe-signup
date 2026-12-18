// Shared look, from the Aura tokens (ADR 0003).
export const card = 'rounded-[18px] border border-white/70 bg-aura-surface shadow-dash'
// As the sign-in page (web-shell LoginPage): small grey capitals for labels, a white input with a pink focus ring,
// a full-width violet (#8558ec: #8b5cf6 darkened 4% so white 12px text is 4.56:1) button.
export const labelClass = 'text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-aura-muted'
export const input =
  'box-border w-full rounded-md border border-aura-border bg-white px-3 py-3 text-sm text-gray-900 outline-none transition-[border-color,box-shadow] focus:border-[#ff2d9a] focus:shadow-[0_0_0_3px_rgba(255,45,154,0.12)] aria-[invalid=true]:border-red-600'
export const btnPrimary =
  'inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border-0 bg-[#8558ec] px-4 py-3 text-sm font-semibold text-white shadow-[0_8px_20px_rgba(139,92,246,0.35)] transition-[filter,transform] hover:brightness-105 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-70 disabled:shadow-none'
export const btnOutline =
  'inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-aura-border bg-aura-surface px-3 py-1.5 text-sm font-medium text-aura-text transition-colors hover:bg-aura-hover disabled:cursor-not-allowed disabled:opacity-50'
// Text in the brand colour uses the AA ink, not the brand fill (ADR 0003: daisyUI's own colours failed AA on Aura surfaces).
export const link = 'font-medium text-aura-primary-ink underline underline-offset-2 hover:brightness-90'
export const errorInk = 'text-aura-error-ink'
export const heading = 'text-lg font-semibold text-aura-text outline-none'
