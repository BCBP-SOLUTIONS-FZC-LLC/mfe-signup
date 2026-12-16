# Prompt: Implement `mfe-signup` from the LLD

Paste everything below the line into Claude Code, run from `/Users/balaji/BCBP/xpertpms/mfe-signup`.

---

## Role

You are a senior frontend engineer on the XpertPMS platform team. Implement the **mfe-signup** app (screen A1, public sign-up for free trial and paid workspace) exactly as designed in the LLD, in this repository, in small reviewable steps.

## Sources of truth (read in this order, fully, before writing code)

1. **LLD (the design baseline):** `docs/lld/mfe-signup-lld.md` (v0.1.1). Read all 16 sections. Where it says "proposed", follow it unless the Swagger contradicts it. Where it says "inherited", copy the pattern from the sibling apps `mfe-me` / `mfe-admin` if they are available at `../mfe-me`, `../mfe-admin` (look for them; if they are absent, build from the LLD alone and tell me).
2. **Signup BFF contract (the only API the browser calls):** `/Users/balaji/Downloads/swagger 3.yaml` (Swagger 2.0, `basePath: /api/v1/signup`, SB-1…SB-5). First copy it to `docs/api/signup-bff.swagger.yaml` (LLD §16 #4 vendors it for contract tests) and record its SHA-256 in `docs/api/signup-bff.swagger.sha256`.
3. **IAM Swagger (never called by the browser; used for rules, limits, and the contract tripwire, LLD §6.5 and §15):** `/Users/balaji/BCBP/xpertpms/docs/IAM_swagger/`. Only these matter: `iam-realm-provisioner.yaml` (RP-1 `POST /tenants/provision-trial`, RP-2 `POST /tenants/provision-direct`), `iam-org-membership.yaml` (CR-4 `POST /internal/trial-eligibility`, I-1 `POST /internal/tenants`, PUB-1 `GET /public/tenants/resolve`), `iam-token-service.yaml` (orphan reap). Copy the first two into `docs/api/` and pin their SHA-256 the same way. Do not generate any client for IAM.

If any source cannot be read, stop and tell me. Do not guess.

## Known differences between the LLD and the BFF Swagger: the Swagger wins; handle each explicitly

Resolve these in code, tests and a short `docs/adr/` or `docs/lld-deviations.md` note, then list them in your final report:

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

## Hard rules (from the LLD; do not relax)

- **Layers and imports:** `app`, `presentation`, `application`, `domain`, `infrastructure`, `shared`, exactly as LLD §3 / §3.1. `domain/` and `application/` have no React, SDK runtime or browser APIs. Enforce with dependency-cruiser (`npm run arch-lint`) and `test/unit/architecture/layers.test.ts`.
- **One state machine** (`domain/machine/signupMachine.ts`, LLD §6.4, ADR 0009): pure reducer + transition table; screens render a state and never decide transitions. One route `/`, no per-state URLs.
- **SDK:** `@bcbp-solutions-fzc-llc/frontend-sdk`, `webpack-preset`, `eslint-plugin` all pinned **exactly** at `1.0.0-alpha.10`; public subpaths only. Host-only SDK functions (`initialize*`, `loadRuntimeConfig`, `setRuntimeConfig`, `installTrustedTypesPolicy`, `installGlobalErrorHandlers`) only inside `app/bootstrap` (lint rule). Start-up order exactly LLD §7.1; no `/auth`, `/authz`, `/mfe`, `/storage`, `/nav`.
- **API:** same-origin `/api/v1/signup/*` through the SDK `ApiClient` (`baseUrl` `/api`, templates `/v1/signup/...`). SB-1 before any POST; `X-CSRF-Token` on every POST and never on GET; no `Authorization`/identity headers; never retry a POST automatically; at most one POST in flight; fresh Turnstile token for every SB-2/SB-5 (including retries); SB-3 polling no faster than `poll_after_ms` (default 2000, floor 1000, ceiling 10000); ≤ 5 SB-4 attempts; SB-1 is never called on focus/reconnect/timer. TanStack Query `retry: false`.
- **Security / privacy:** password in React state only and cleared at the points in LLD §10; no browser storage, no URL secrets, nothing sensitive in logs/metrics (no password, email, names, company, slug, `csrf_token`, `signup_id`, CAPTCHA/payment tokens); BFF strings rendered as text only; `EMAIL_UNAVAILABLE` and `TRIAL_NOT_ELIGIBLE` render **identical** DOM and one metric label (anti-enumeration); Turnstile/Stripe loaded only by their adapters through the `signup-third-party` Trusted Types policy; CSP exactly per LLD §13.2; no card data in our DOM, state or logs.
- **UX copy and screens:** A1.1–A1.10 exactly per LLD §8, all text through `useT('signup')` with `en.json` + `en/<family>.json`; no hard-coded user-facing text in `presentation/`. WCAG 2.1 AA per LLD §9.2 (error summary, focus to heading on state change, live region, radiogroup plans, reduced motion).
- **Config:** runtime options and defaults exactly LLD §14.3 (`readSignupOptions`; invalid optional option dropped with `warn`, invalid required one fatal). Inert values for the SDK-required `auth.*`/`remotes.*`/`appUpdate.*` keys.
- **Tooling:** React 19, React Router 7, TanStack Query 5, Tailwind 4 + daisyUI 5 + Aura tokens, Rsbuild 2 with `pluginPlatform({ role: 'shell' })`, Rstest + happy-dom + Testing Library + axe + Playwright, nginx-unprivileged on 8080, dev server port **5008**, `APP_ID = 'signup'`, gates: 95% coverage and > 90% per `src/domain` file.
- **Do not** invent prices, call IAM directly, add analytics/attribution, add a resend-verification button, or add any remote-manifest entry.

## Build order (follow LLD §1.2; stop after each step, run its checks, and commit)

| Step | Deliver | Done when |
|---|---|---|
| 0 | Vendor the three Swagger files + SHA-256 pins; `docs/lld-deviations.md` with the table above | Files exist, pins verify (`contracts:check`) |
| 1 | Scaffold (from `mfe-me` if present): `package.json`, tsconfig, Rsbuild, eslint with the SDK plugin, dependency-cruiser, Rstest, Dockerfile, nginx, CI skeletons; bootstrap with an empty page | `npm run build`, `lint`, `arch-lint`, `test` green |
| 2 | Plumbing: `ProblemReader`, `SignupTelemetry` and `iam_signup_*` metrics, `signup` message catalogue, `readSignupOptions` | Unit tests green; `docs/observability/metrics.md` written |
| 3 | Domain: entities, value objects, `signup-rules.ts`, `signupMachine` with the 3-D Secure additions | `rule-paths` and `machine` tests cover every transition both ways |
| 4 | Infrastructure: `signupBff.ts`, `mappers.ts`, `problem.ts`, `dev/mock-bff` (scenarios per LLD §14.1 plus `paid-3ds`, `charge-expired`, `payment-declined`), contract tests against the vendored Swagger | `test:contract` green, including the limits tripwire against the pinned IAM Swagger |
| 5 | Screens: A1.1 → A1.2/A1.3 → A1.5 → A1.4 → A1.6–A1.10; Turnstile adapter; `useSignupFlow` and friends | Unit + a11y tests for every state; e2e trial flows green on the mock BFF |
| 6 | Subscribe now (flag-gated): Stripe adapter, seats, 3DS, A1.5 paid variant | Paid e2e flows green; with the flag off, no Stripe code is loaded |
| 7 | Hardening: remaining e2e (LLD §15 list), browser suite under the sign-up CSP + Trusted Types with Turnstile test keys, smoke, bundle budget, `ARCHITECTURE.md`, ADRs 0001–0011 | `npm run test:ci`, `budget`, `test:browser`, `test:smoke` green |

## Working agreements

- Work on a new branch `feat/mfe-signup-implementation` (do not commit to `main`). Commit per step with a clear message.
- Before each step, state in 3–5 lines what you will build; after it, show the commands you ran and their pass/fail result. Do not claim a step is done unless its checks actually ran green; if something cannot run (missing private npm token, missing sibling repo, Docker unavailable), say so and continue with what can.
- If the LLD is ambiguous or contradicts the Swagger beyond the table above, pick the safer option, record it in `docs/lld-deviations.md`, and keep going. Ask me only if the choice changes the public behaviour or the security posture.
- Respect the open items in LLD §16: implement the interim behaviour the LLD names (e.g. page-sent slug, no reload-resume, reserved-slug hint only, `email_verification_sent` defaulting to `true`) and leave a `// LLD §16 #n` comment where a later BFF change would flip it.
- Keep diffs focused: no unrelated refactors, no extra features, no dependencies the LLD does not list.

## Final report

When all steps are done (or you are blocked), give me: what was built per step; the test, coverage and budget numbers; the deviations log; every LLD §16 open item still affecting behaviour; and anything you could not verify.
