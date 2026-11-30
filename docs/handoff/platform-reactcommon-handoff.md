# Handoff to platform-reactcommon: what `mfe-signup` needs from the SDK and preset

| | |
|---|---|
| From | `mfe-signup` (frontend platform team), LLD `0.1.1` §16 #8, #9, #10, plus two findings from the implementation |
| To | `platform-reactcommon` (SDK, `webpack-preset`, `eslint-plugin`) |
| Versions tested | `@bcbp-solutions-fzc-llc/frontend-sdk`, `webpack-preset`, `eslint-plugin` all `1.0.0-alpha.10`, pinned exactly |
| Date | 2026-11-28 |
| Blocks | Nothing. Every item has an interim that works today. Signoff condition 3 of the LLD asks you to confirm the interim is acceptable |

## Context in one paragraph

`mfe-signup` is the public sign-up page on `signup.bcbpsolutions.com`. It runs **outside web-shell** and is its own host page: it calls the SDK's host-only start-up (`installTrustedTypesPolicy`, `loadRuntimeConfig`, `initializeCore`, tracing, logging, metrics, flags, i18n) from one module, `src/app/bootstrap/bootstrap.tsx`. It has **no signed-in user**: no `/auth`, `/authz`, `/mfe`, `/storage`, `/nav`, and no session hook. It talks to one same-origin BFF with a cookie and a CSRF header. The SDK and preset are built for a shell that signs users in, so an anonymous host page meets a few gaps. Nothing in the app depends on you fixing them; we only want the interim to be a deliberate, supported use.

## Items for you

### 1. Runtime config requires keys an anonymous host never uses (LLD §16 #8)

**What we see.** `setRuntimeConfig` validates the whole schema. We removed each unused block in turn from our `runtime.json` (SDK alpha.10) and every removal fails:

| Removed | Error |
|---|---|
| `auth` | `runtime config is invalid: auth: expected a object` |
| `auth.idleTimeoutMs` | `auth.idleTimeoutMs: expected a number` |
| `auth.redirectPath` | `auth.redirectPath: expected a string` |
| `remotes` | `remotes: expected a object` |
| `appUpdate` | `appUpdate: expected a object` |

**What we do today.** The image's `public/config/runtime.json` and `config/runtime.local.json` carry inert but valid values for `auth.*` (`idpOrigin`, `trialRealm`, `paidRealmPrefix`, `clientId`, `scopes`, `idleTimeoutMs`, `redirectPath`), `remotes.*` and `appUpdate.pollIntervalMs`, copied from web-shell's image defaults. The one `auth` key we do use is `auth.signInUrl` (A1.5, A1.7 and the footer link to sign in); we also read `auth.workspacePathPrefix` for the paid hand-off link.

**Ask.** Either make `auth`, `remotes` and `appUpdate` optional in the runtime config schema for a host that never signs in, or document the inert values as the supported way to run an anonymous host. If `auth` becomes optional, `signInUrl` and `workspacePathPrefix` still need a home we can read through `getConfig()` (today they are `auth.*`).

**Why it matters.** Every environment's mounted `runtime.json` has to carry sign-in plumbing for a page that has none, and a future required key in those blocks breaks this page for no reason it can act on. Our start-up smoke test (`test/smoke`) validates the served file with the SDK, so a new required key fails our CI first, which is the intended tripwire.

**Acceptance.** `setRuntimeConfig` accepts a config without `remotes` and `appUpdate` and without the `auth` keys that only sign-in reads (or you confirm the inert values are supported and will not gain new required keys without a minor bump).

### 2. `ApiClient` without an identity provider (LLD §16 #9): verified, one gap

**Verified (no action needed).** With no token source initialised, a `401` surfaces as a `ProblemError` unchanged; `onUnauthorized` is not required. This is pinned by `test/contract/adapter.contract.test.ts` ("the 401 path surfaces the problem with no identity provider") and by the end-to-end "session expired while on the form" flow, which relies on it. Please keep this behaviour and treat it as a contract for anonymous hosts. You can close #9 on your side.

**Gap found: the access token is attached by default.** `RequestOptions.auth` defaults to `true`, and under `createTestPlatform()` (which signs a test user in) every request carried `Authorization: Bearer test-access-token`. In production there is no token source, so nothing is sent, but a public page should not depend on that. We set `auth: false` on every call in `src/infrastructure/api/signupBff.ts`, and a contract test fails if any request carries an identity header.

**Ask (optional).** Let `createApiClient` take a client-level `auth: false` (an anonymous client), so a host page cannot attach a token by omission. Today the safe use is a per-call option.

### 3. Preset role for a standalone app (LLD §16 #10): the LLD's concern did not materialise

**What the LLD assumed.** `pluginPlatform({ role: 'shell' })` for a page with no remotes would emit an unused federation container.

**What we observe (alpha.10).** The production build has **no federation container**: no `remoteEntry.js`, no `__platform_mfe_*` global in `dist/`. We get what we wanted from the preset (chunk integrity on the entry and lazy chunks, the Trusted Types `platform-webpack` policy, `crossOriginLoading: 'anonymous'`, hidden source maps, `/assets/` output). The interim is therefore clean today.

**Ask.** Confirm that `role: 'shell'` without `remotes` is a supported configuration for a standalone page and will keep emitting no container. If you would rather offer `role: 'app'`, we will move to it; there is no urgency.

### 4. Response headers are not available on errors (new, affects the rate-limit wait)

**What we see.** `ProblemError` has no access to response headers, so a `Retry-After` header on `429` (and `503`) cannot be read by a caller. The sign-up spec says the wait for A1.9 comes from `Retry-After` or the `retry_after_seconds` problem member. We read only `retry_after_seconds` (default 60 s): `docs/lld-deviations.md` #13. On the success path, `ApiResponse.headers` exists; on the error path it does not.

**Ask.** Expose the response headers (at least `Retry-After`) on `ProblemError`, for example `error.headers` or `error.retryAfterSeconds`. The client already parses `Retry-After` (≤ 30 s) for its own GET retries, so the value is known inside the client.

### 5. Interim use of the SDK worth confirming (no change expected)

These are things the page does with the SDK that are not the shell's use. Please confirm they are fine, or tell us to change:

- **Host-only functions outside a shell, from one module.** We call `installTrustedTypesPolicy`, `initializeCore({ serviceName: 'signup', domain: 'iam' })`, `initializeTracing/Logging/Metrics`, `installGlobalErrorHandlers`, `startWebVitals`, `setFlagProvider(runtimeConfigFlagProvider())` and `initializeI18n`. An ESLint rule restricts them to `src/app/bootstrap`. Order is web-shell's minus sign-in: `test/integration/bootstrap.test.tsx`.
- **Essential-only consent.** We never call `setConsentProvider`; the SDK default grants `essential` (errors and essential warnings). Traces and metrics may therefore not export from this anonymous page. That is a product decision (LLD §16 #11), not an SDK one, but it is the reason `iam_signup_*` may be empty in production.
- **Metric identity (a finding).** `getServiceMeter({ mfe: 'signup' })` throws on a host page: `remote "signup" is not in the remote manifest, so it has no owning domain for its metrics`, so every `iam_signup_*` point was silently dropped until we noticed (test platform; `test/unit/metrics/sdk-inventory.test.ts`). We now call `getServiceMeter()` with no scope after `initializeCore({ serviceName: 'signup', domain: 'iam' })`; the SDK then names metrics from the page identity (`iam_signup_*`) and injects `domain`, `service` and `environment`. **Ask:** confirm this is the supported way for a manifest-less host page, and consider documenting it next to `getServiceMeter` (today the doc comment mentions only remotes and shell code). LLD §16 #14 asks observability governance to check that service `signup` does not collide with the BFF's own service name.
- **Trusted Types.** The page installs its own policy `signup-third-party` (two fixed script URLs: Cloudflare Turnstile, and Stripe when paid is on) next to the SDK's `platform-sdk` / `platform-webpack` / `dompurify`. The CSP lists all four names with `'allow-duplicates'` (`nginx/security.d/csp.conf`). If the SDK ever narrows `trusted-types` names, tell us.
- **Tests.** `createTestPlatform`, `/testing`: used for every test. Note it signs a user in by default (item 2).

## What we do not need

No new SDK API is required for the page to work. We do not need `/auth`, `/authz`, `/mfe`, `/storage` or `/nav` for an anonymous host, and we never import them (a test fails if any file does).

## How to check our claims

```bash
git clone <mfe-signup> && cd mfe-signup && export NODE_AUTH_TOKEN=<read:packages>
npm ci
npm run build && ls dist                    # item 3: no remoteEntry.js
npm run test:contract                       # item 2: the 401 path; no identity header on any call
npm run test:smoke                          # item 1: runtime.json validated by the SDK (needs SMOKE_BASE_URL)
node -e "…"                                 # item 1: remove a block from public/config/runtime.json and call setRuntimeConfig
```

## Where each item lives in the sign-up repo

| Item | LLD | Files |
|---|---|---|
| 1 | §14.3, §16 #8 | `public/config/runtime.json`, `config/runtime.local.json`, `src/infrastructure/configuration/options.ts` |
| 2 | §5.1, §16 #9 | `src/infrastructure/api/signupBff.ts`, `test/contract/adapter.contract.test.ts` |
| 3 | §14.1, §16 #10 | `rsbuild.config.ts` |
| 4 | §11, `docs/lld-deviations.md` #13 | `src/infrastructure/api/problem.ts` |
| 5 | §5, §12, §13.3 | `src/app/bootstrap/bootstrap.tsx`, `src/infrastructure/telemetry/metrics.ts`, `src/infrastructure/security/trustedScript.ts` |

## Contact and tracking

Owner of the sign-up side: the frontend platform team (LLD signoff condition 1 is still open on ownership: IAM-FE-Q15). Please reply on the LLD's open-items table (§16 #8, #9, #10) so the three rows can be closed or re-scoped; items 2 (gap), 4 and 5 are new and have no row yet.
