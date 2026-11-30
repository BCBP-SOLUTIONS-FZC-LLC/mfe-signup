# LLD deviations

Where the LLD (v0.1.1) and the vendored BFF Swagger (`docs/api/signup-bff.swagger.yaml`) disagree, the Swagger wins. Pins: `docs/api/SHA256SUMS`.

| # | LLD says | Swagger says | What to do |
|---|---|---|---|
| 1 | `SlugRules` has `minLength`/`maxLength` | SB-1 `slug_rules` wire keys are `min`, `max`, `pattern` | Mapper reads `min`/`max`; domain keeps the LLD names. `noDoubleHyphen` is not on the wire: keep it as a domain constant |
| 2 | `PasswordPolicy`: `minLength`, `maxLength`, `requireClasses`, `notEmail` | Wire: `min_length`, `max_length`, `require_classes`, `not_email` | Snake → camel in `mappers.ts` |
| 3 | `400` returns one sentence, first bad field only | Problem schema has `validationErrors[] {field, message}` | Map `validationErrors` to per-field errors when present (field → form control), else fall back to the single sentence in the ErrorSummary. Never echo values |
| 4 | SB-5 answers: `201`, `202 provisioning`, `409 SLUG_TAKEN`, declined charge "code TBC" | SB-5 also has **`202` with `status: payment_action_required`** (`action.type: "3ds"`, `action.client_secret`, `expires_at`), **`410 CHARGE_EXPIRED`**, **`422 PAYMENT_DECLINED`** (+ top-level `decline_reason`), `413`, `503` (retry same body after `Retry-After`) | Add outcomes `paymentActionRequired`, `chargeExpired` → `startAgain`, `paymentDeclined` (use `decline_reason` only to pick a safe message key). 3-D Secure: `PaymentPort.confirmAction(clientSecret)`, then re-POST the same body with a **fresh CAPTCHA token** (never re-send automatically). Add machine states/transitions and tests. The paid flow stays behind `signup.paid.enabled` |
| 5 | `403` = `CSRF_INVALID` and/or `CAPTCHA_FAILED` | Both are `403` (distinguish by `errorCode`) | Classify by `errorCode`, case-insensitive; unknown `403` → `tryAgain` |
| 6 | SB-5 `404` means "switched off" | `404` on SB-5 is not documented in the Swagger (the LLD says it is built-but-off) | Keep the LLD behaviour (`paidDisabled`), mark the fixture as "not in Swagger" in the contract test |
| 7 | SB-3 returns `{status, poll_after_ms}` | `StatusResponse` also has `message` and `action`; after 15 min of `provisioning` the status becomes `failed` | Map both; `failed` → `startAgain(failed)` |
| 8 | `slug` is always sent by the page | `slug` is optional in both request bodies | Keep "always send" (LLD §7.4) |
| 9 | `email_verification_sent`, `next` in 201/202 | Present on `TrialSignupResponse` and `PaidSignupResponse` | Use `email_verification_sent: false` → A1.5 "email not sent" variant (LLD §8.2). Default to `true` only when the field is absent |
| 10 | Plan codes from SB-1 | `plan` enum is `starter`, `pro`, `enterprise` | `validatePlan`/`planFromQuery` use SB-1 `plans[]`; the contract test asserts SB-1 codes ⊆ this enum |
| 11 | SB-1 / SB-3 rate limit text | 20 sessions/IP/h, 3 signups/IP/h, 5 attempts/email/24h, 60 polls/session/min | Use these numbers in comments and tests only; the UI reads `Retry-After` / `retry_after_seconds` |
| 12 | Body < 16 KB | `413` documented on SB-2 | Treat `413` as `unexpected` → `tryAgain` |

## Found during implementation

| # | LLD says | Reality | What was done |
|---|---|---|---|
| 13 | A1.9 countdown uses the `Retry-After` header or `retry_after_seconds` | The SDK `ApiClient` surfaces a `ProblemError` without response headers | Only the `retry_after_seconds` extension is read; default 60 s. Ask bff-signup to always include it, or ask platform-reactcommon to expose headers (LLD §16 #9 family) |
| 14 | 18 failure reasons (§11, §12.2) | Paid flow adds `payment_action_required` and `charge_expired` | 20 reasons; series bound 68; `docs/observability/metrics.md` updated |
| 15 | A1.4 reads `suggestions`, `message`, `signup_id`; A1.9 reads `scope`, `retry_after_seconds`; also `retry_after_ms`, `reason`, `current_version`, `decline_reason` (LLD §5.1) | The Swagger's `ProblemResponse` declares none of these extension members | The adapter reads them defensively; the contract test exempts exactly this list from the schema check and has a tripwire that fails when the Swagger starts declaring them. Ask bff-signup to document them (LLD §16 #4) |
| 16 | Session in a TanStack Query (`signupKeys.session`) (§3, §10) | The session lives in the machine state; TanStack Query is used for SB-3 polling only | Simpler and equivalent: SB-1 is called from the `loading` state, once per entry |
| 17 | A1.9 "Try again enabled at zero" and `wait → form` after the delay (§6.4) | The two together imply a timer-driven transition | No timer: the countdown enables the button, the button sends `waitElapsed` |
| 18 | One component file per form field (§3) | `TextField` serves company, address, name and email | Same behaviour; fewer files |
| 19 | Bundle budget starts at entry 12 KB, all JS+CSS 230 KB, largest 85 KB, CSS 60 KB (§14.1) | First build: entry 8.4, total 271.4, largest 67.2, CSS 27.1 KB (React 68.9 KB gzip alone is a quarter of it) | Budget set 20% over the measurement: entry 10, total 330, largest 85, CSS 33, images 45 KB, as the LLD says to tighten after the first measured build |
| 20 | Meters from `getServiceMeter({ mfe: 'signup' })` (§12.2) | A scoped meter takes its domain from a remote manifest entry; a host page has none, so it threw and nothing was recorded | `getServiceMeter()` with no scope: the page identity names the metrics (`iam_signup_*`). Found by testing against the SDK's own `renderMetricInventory` |
| 21 | The page is never framed: `frame-ancestors 'none'`, `X-Frame-Options: DENY` (§13.2) | The sign-in page swaps its login panel for this page in a frame, so one origin must be allowed | `frame-ancestors https://app.bcbpsolutions.com` (set per environment by mounting `csp.conf`), no `X-Frame-Options` (it cannot name an origin). Framed, the page hides its header and footer and its sign-in links use `target="_top"`. web-shell sandboxes the frame and needs `frame-src` for this origin |
