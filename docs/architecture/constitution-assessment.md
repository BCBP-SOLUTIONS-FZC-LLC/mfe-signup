# Frontend Architecture Constitution: assessment (mfe-signup)

Assessment of `mfe-signup` against the Frontend Architecture Constitution 1.0, as of 2026-11-30. It was built to the constitution from its first commit, so there is no refactoring to do and no migration roadmap: this records where it complies, where it deviates, and why. The deviations carried over from `mfe-me` have the same ADRs.

## 1. Assessment

| Constitution section | State | Where |
|---|---|---|
| Domain ownership (bounded context) | Compliant: owns only the prospect's sign-up journey (A1). It holds no tender, workflow or IAM business rules; the BFF and IAM re-check every rule and the page never accepts more than they do | LLD §2, §6.3 |
| Required project structure | **Compliant with recorded deviations**: the six layers exist; folders with nothing to hold are absent (below) | ADR 0007 |
| Layers and dependency rules | Compliant and enforced: `npm run arch-lint`, `test/unit/architecture/layers.test.ts`; domain and application have no React, SDK runtime or browser APIs (checked by grep and the import graph) | `.dependency-cruiser.cjs` |
| Presentation, application, domain, infrastructure | Compliant: pages call `useSignupFlow`, which calls use cases; rules and the state machine are in the domain; adapters in infrastructure; presentation imports no infrastructure (implementations are injected by `app/providers/composition.ts`) | ADR 0004 |
| Server state: TanStack Query | Compliant: the one polled read (SB-3). The session (SB-1) and the POSTs are not queries, by design | ADR 0001, deviation #16 |
| Client state: Zustand | **Approved deviation** (carried over): `useReducer` over a pure reducer. The flow is one state machine and nothing is shared between components or persisted | ADR 0002, ADR 0009 |
| Shared cross-MFE state from the shell | **Not applicable**: no shell, no signed-in user, no auth/user/tenant context; nothing is read from or written to other apps | ADR 0008 |
| API access through repositories | Compliant: one domain port (`SignupPort`), one adapter on the SDK `ApiClient`, contract-tested against the pinned Swagger. No component calls `fetch`. The only non-SDK loads are the two vendor `<script>` tags, behind `CaptchaPort` and `PaymentPort` | ADR 0010 |
| Runtime configuration | Compliant: nothing environment-specific is compiled in; the base URL, paid switch, Stripe key, legal links, seats cap and prices are runtime flags read at start-up and validated (an invalid required one is fatal). Build-time `__ENVIRONMENT__` is only the fallback when `runtime.json` has no `environment` | LLD §14.3 |
| Module Federation, runtime-configurable remote | **Not applicable**, deliberately: this is its own host page (the BFF cookie is `SameSite=Strict` on the sign-up host). No container, no manifest entry, no remote URL anywhere | ADR 0008 |
| Authentication centralised in the shell | **Not applicable and not violated**: there is no authentication here. No Keycloak, no MSAL, no token, no identity header (calls use `auth: false`; a contract test fails on any identity header). Sign-in is a link to `auth.signInUrl` | LLD §2.2 |
| Shared libraries: no domain logic shared | Compliant: uses only the platform SDKs; shares no domain code | |
| Design system | **Interim deviation** (carried over): Tailwind and daisyUI with the Aura tokens. Text in brand colours uses the AA `*-ink` tokens | ADR 0003, LLD §16 #16 |
| Observability: OpenTelemetry, correlation IDs, structured logging, error boundaries, tracing | Compliant through the SDK: tracing, logging, metrics and global error handlers started at bootstrap (the SDK's start-up is the `TelemetryProvider`), `MFEErrorBoundary` at the root, trace id shown on A1.10 ("Copy details"). Consent is essential-only by default | LLD §12, §16 #11 |
| Observability Standard (metrics) | Compliant: five Tier 3 `iam_signup_*` metrics, no platform or shared metric, enforced in CI | `docs/observability/metrics.md`, `test/unit/metrics/standard.test.ts` |
| Accessibility (WCAG 2.1 AA) | Verified: axe over every state in happy-dom, and in Chromium for the real page under the CSP, colour contrast included in light and dark, keyboard-only flow, 360 px. Not verified with a real screen reader | `test/unit/a11y`, `test/browser` |
| Security | Compliant: strict CSP with Trusted Types and no Keycloak origin; Turnstile (and Stripe only when paid is on) loaded through a fixed-URL policy; HttpOnly strict session cookie and `X-CSRF-Token` on every POST; no secrets, no browser storage, password in memory only and cleared; BFF text rendered as text; anti-enumeration pinned by a DOM comparison test | LLD §10, §13 |
| Internationalization | **Compliant with the approved framework**: every user-facing string goes through the SDK's `useT('signup')` catalogue (the platform localization framework, not i18next); a test fails on hard-coded text in `presentation/` and on unused or missing keys. English only | `test/unit/i18n` |
| Testing standards | **Approved deviation** (carried over): Rstest instead of Vitest. Otherwise compliant: unit, contract (pinned Swagger), integration, end-to-end, axe, browser (Playwright) and smoke suites; 95% gate, every domain file above 90% | ADR 0005 |
| Deployment: build once, deploy everywhere | Compliant: one image, per-environment `/config/runtime.json` and CSP mounted over the defaults. **Deviation:** the constitution names S3 + CloudFront; this app ships as an nginx image like its siblings, behind the platform's edge | `docs/hosting-without-cloudfront.md` pattern |
| Repository standards | Compliant: builds, deploys and tests independently | |

### Absent folders

| Folder | Why absent |
|---|---|
| `presentation/widgets` | No composite blocks reused across pages: there is one page |
| `application/commands`, `queries`, `services` | One use-case module covers six operations; no read model beyond SB-3 |
| `infrastructure/auth`, `storage`, `federation` | No authentication, browser storage or federation (ADR 0008, ADR 0011) |
| `shared/ui`, `types`, `utilities` | UI is in `presentation/components`; no shared types or utilities needed |
| `tests/` | The suites are under `test/` (`unit`, `integration`, `contract`, `e2e`, `browser`, `smoke`), as in the sibling apps |

## 2. Violations

None found at this assessment. Not-applicable rows are not violations: the constitution's shell, auth and federation rules describe remotes, and this app is not one (ADR 0008). **Open risk, not a violation:** because the app is its own host it runs the SDK's host-only start-up itself; three interim gaps are with platform-reactcommon (`docs/handoff/platform-reactcommon-handoff.md`).

## 3. Target architecture

The built architecture is the target (see `ARCHITECTURE.md` for the layer diagram and the state machine).

## 4. Folder restructuring, dependency cleanup, migration roadmap

Nothing to restructure or migrate. One dependency cleanup was done: a local copy of the SDK's `toFieldErrorMap` was removed.

## 5. ADRs

0001 to 0005 and 0007 carried over from `mfe-me`; 0008 (standalone host page), 0009 (one state machine), 0010 (third-party script through ports) and 0011 (no browser storage) are new. Deviations from the LLD itself: `docs/lld-deviations.md`.

## 6. Ask for the architecture board

Please confirm three things the constitution does not cover: (a) a **public, unauthenticated, non-federated app** is acceptable as a rule exception rather than a violation (ADR 0008); (b) the **two third-party scripts** on a platform page (Turnstile, Stripe); (c) **image hosting** instead of S3 + CloudFront for this app, as for the siblings.
