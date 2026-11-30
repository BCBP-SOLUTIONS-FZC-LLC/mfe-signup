# mfe-signup — Low-Level Design

## Tender Management SaaS Platform — Sign-up App (A1)

| | |
|---|---|
| Repository | `BCBP-SOLUTIONS-FZC-LLC/mfe-signup` (to be created; no code yet) |
| Status | **Draft for review, before any code.** Written from the IAM product and screen spec v0.1 (`xpertpms/docs/iam-product-screen-spec.md`, screen **A1**, §5.1–§5.3, §11.5, §12, §14), the platform SDK design and LLD (`platform-reactcommon` `docs/design/frontend-sdk-design.md`, `docs/lld/platform-reactcommon-lld.md`, SDK `1.0.0-alpha.10`), web-shell LLD (`v0.5.0`) for everything a host page owns, and the structure, tooling and test approach of the sibling apps `mfe-admin` (LLD `0.1.17`) and `mfe-me` (LLD `0.2`). Where this document says "inherited", the rule comes from those siblings; where it says "proposed", it is a decision for review (§16). Once code exists, the code wins |
| Deliverables | Container image `ghcr.io/bcbp-solutions-fzc-llc/mfe-signup` and the release `dist` tarball. `package.json` private; nothing is published to npm. **No remote-manifest entry**: this app is not loaded by web-shell (§2.3) |
| Version | `0.1`, 28 November 2026. First release target: none set |
| Narrative | `ARCHITECTURE.md` (to be written with the scaffold); decisions in `docs/adr` (§3.3); metrics in `docs/observability/metrics.md` (§12) |
| Backend | **Signup BFF** (`XPertPMS/BFF/bff-signup`, LLD `docs/lld/signup-bff-lld.md` v0.7), routes SB-1…SB-5 under `https://signup.bcbpsolutions.com/api/v1/signup`. Same origin as the page: no CORS, no tokens, no Keycloak in the browser. SB-1…SB-4 **Built and live**; SB-5 **Built, switched off** (`404` until Billing exists, `PAID_SIGNUP_ENABLED`) |
| Host | **None — this app is its own host page.** It is served on `https://signup.bcbpsolutions.com/` (+ `?plan=<code>` from pricing links), outside web-shell and outside the app origin `app.bcbpsolutions.com` |
| Platform SDK | `@bcbp-solutions-fzc-llc/frontend-sdk` `1.0.0-alpha.10`, bundled (not shared: there is no shell to provide it); `webpack-preset` and `eslint-plugin` `1.0.0-alpha.10`, all three pinned exactly on one version |
| Runtime | React 19, React Router 7, TanStack Query 5, Tailwind 4 + daisyUI 5 with the Aura tokens; Rsbuild 2 (Rspack); nginx on port 8080 (inherited from `mfe-me`) |
| Third parties in the page | Cloudflare **Turnstile** (invisible CAPTCHA, required by SB-2/SB-5); **Stripe Elements** (card token for SB-5 only, loaded only when paid sign-up is switched on) |
| Siblings | `web-shell` (where the new owner signs in, A2/A3/A4), `mfe-admin`, `mfe-me`, `mfe-dashboard` (first-run onboarding checklist, spec §5.3 step 4) |
| Not in this app | Sign-in, find workspace, Keycloak pages, MFA set-up (A2/A3/A4: web-shell and the Keycloak theme), the first-run checklist (dashboard), trial upgrade (A5, Billing F1), invitations (E1a, `mfe-admin`), prices from Billing (not built). Reasoning in §2.2 |

### Revision history

| Version | Date | Change |
|---|---|---|
| 0.1 | 2026-11-28 | First draft, before any code. Structure and tooling carried over from `mfe-me` `0.2` / `mfe-admin` `0.1.17`; host-page duties taken from web-shell `0.5.0`; contract from spec §5.2 and §11.5; open items §16 |
| 0.1.1 | 2026-11-28 | Checked against the pinned IAM Swagger (`xpertpms/docs/IAM_swagger`): what the BFF does with the page's input (§6.5), terms-acceptance record (§8.1, §13.1), `email_verification_sent: false` (§8.2), limits tripwire (§15), open items #19–#22 |

### Signoff conditions

Signoff accepts this document as the design baseline. It does not close every open item in §16. Conditions:

1. **Ownership (IAM-FE-Q15):** the frontend platform team owns A1 in this repository (proposed). Product / growth confirms, or names the owner and this document moves with it.
2. **Scope (proposed):** A1.1–A1.10 for the **free trial** (SB-1…SB-4). **Subscribe now** (SB-5, Stripe) is designed (§7.6) and built behind the runtime flag `signup.paid.enabled`, off by default, until Billing exists. **Not this release:** prices from Billing (static copy until then, §16 #12), a resend-verification button (IAM-FE-Q16), marketing analytics and attribution (§16 #11).
3. **Host page on the SDK (§16 #8, #9, #10):** the SDK and preset are built for a shell that signs users in. This app uses them as an anonymous host page; platform-reactcommon confirms the three gaps listed there are acceptable as interim (inert `auth`/`remotes` config, `ApiClient` with no identity provider, preset `role: 'shell'` for a page with no remotes).
4. **CSP with third parties (§16 #7):** platform deployment agrees the sign-up host's CSP (§13.2), which differs from the app's by Turnstile (and Stripe when on). The browser suite proves it with Trusted Types enforced before the first release.
5. **Before the affected parts are built:** bff-signup answers §16 #1 (slug in the completed answer, spec §D6 G), #3 (SB-1 with a live cookie) and #4 (vendored Swagger for contract tests).

### Table of Contents

1. [Document Overview](#1-document-overview)
2. [Responsibilities and Boundaries](#2-responsibilities-and-boundaries)
3. [Architecture and Source Layout](#3-architecture-and-source-layout)
4. [Page Contract: Host, Routes and Deployment Topology](#4-page-contract-host-routes-and-deployment-topology)
5. [Platform SDK Usage](#5-platform-sdk-usage)
6. [Domain Model](#6-domain-model)
7. [Key Flows](#7-key-flows)
8. [Screens and UI Specification](#8-screens-and-ui-specification)
9. [i18n and Accessibility](#9-i18n-and-accessibility)
10. [State and Storage](#10-state-and-storage)
11. [Failure Handling](#11-failure-handling)
12. [Observability](#12-observability)
13. [Security](#13-security)
14. [Build, Image, Configuration and Release](#14-build-image-configuration-and-release)
15. [Testing](#15-testing)
16. [Opgive en Items](#16-open-items)

---

## 1. Document Overview

This LLD records how the sign-up app is to be built and what it promises: the page it serves, the routes, its start-up order as a host page, the BFF contract it consumes, the domain rules, the state machine behind A1.1–A1.10, and how it fails. Once code exists, the code wins over this document.

Like `mfe-admin` and `mfe-me`, **every route this app calls is Built** (spec §11.5), so it has a real backend from the first commit. Unlike them, it:

| Difference | Consequence |
|---|---|
| Runs **outside web-shell**, on its own origin | It is its own host page: it runs the SDK start-up (Trusted Types, runtime config, identity, telemetry, i18n) that web-shell runs for the remotes (§7.1). No Module Federation container, no `RemoteBoundary`, no manifest |
| Has **no signed-in user** | No `/auth`, no token, no session context, no roles. Every SDK hook that reads a session is unused (§5) |
| Talks to **one BFF**, not IAM | Cookie session (`sbff_sid`) + `X-CSRF-Token` + same-origin `Origin`. IAM's internal provisioning routes (O&M CR-4, I-1; Realm Provisioner RP-1/RP-2; PUB-1 slug pre-check) are reached **only** through the BFF (spec §11.6) |
| Is **public and anonymous** | Abuse controls live in the BFF and the edge (CAPTCHA, rate limits); the page must never weaken anti-enumeration (A1.7) and never hold the password longer than needed (§13) |
| Has **third-party script** | Turnstile always, Stripe when paid sign-up is on. The only third-party code in the platform's pages; CSP is widened for this host only (§13.2) |

### 1.1 Relationship to other documents

| Document | What this LLD takes from it |
|---|---|
| `iam-product-screen-spec.md` v0.1 | A1 (§6), the BFF contract (§5.2.1), sequence (§5.2.2), states A1.1–A1.10 (§5.2.3), fields and validation (§5.2.4), re-submission (§5.2.5), limits (§5.2.6), Subscribe now (§5.2.7), first sign-in (§5.3), API map (§11.5), corrections to v0.2 A1 (§12), open questions IAM-FE-Q15/Q16/Q17 (§14) |
| `frontend-sdk-design.md` | §C1 `/auth` "Entry links" (the hand-off to `app.bcbpsolutions.com/t/<slug>/` and why it needs the slug, §D6 G), "First sign-in after signup" (G-3), §C2 bootstrap order, §C3 distribution (SPA rule, cache, CSP) |
| `platform-reactcommon-lld.md` | §5.1 "host page" functions, §5.2 ordering rules, §5.4.1 `ApiClient` behaviour, §6.2 initialisation order, §10 security and CSP, §12.1 `runtime.json` schema (incl. `auth.signInUrl`), §13 preset and lint plugin |
| `web-shell-lld.md` `v0.5.0` | The host-page bootstrap (§5), the async boundary and `showUnavailable`, the nginx SPA rule and headers (§10.1), image (§10.2), CSP mounting until CloudFront (§10.1, `hosting-without-cloudfront.md`), smoke and browser suites (§12), CI/CD (§13) |
| `mfe-me-lld.md` / `mfe-admin-lld.md` | Layering, folder layout, ADRs 0001–0005 and 0007, problem-to-outcome map, Tier 3 metrics pattern, Rstest/axe/Playwright stack, budget, image, release |
| IAM Swagger (`xpertpms/docs/IAM_swagger`) | The routes the BFF calls for the page, never the browser (spec §11.6): Org & Membership `iam-org-membership.yaml` CR-4 `POST /internal/trial-eligibility`, I-1 `POST /internal/tenants`, PUB-1 `GET /public/tenants/resolve`; Realm Provisioner `iam-realm-provisioner.yaml` RP-1 `POST /tenants/provision-trial`, RP-2 `POST /tenants/provision-direct`; Token Service `iam-token-service.yaml` (the orphaned-sign-up reap). Used for §6.5, never called |
| bff-signup LLD v0.7 (not in this folder) | §5.4, §5.5 (sequence, idempotent re-submission), §8.2 (limits), §10.4 (hosting on `signup.bcbpsolutions.com`), §17 (older error envelope; **the code's RFC 9457 wins**, spec §5.2.1) |

### 1.2 Build order (proposed)

| Step | Content |
|---|---|
| 1 | Scaffold from `mfe-me` (§3, §14): layers, preset, lint, arch-lint, Rstest, image, CI; `APP_ID = 'signup'`; the host-page bootstrap (§7.1) with an empty page |
| 2 | Plumbing: `ProblemReader`, `SignupTelemetry` and the `iam_signup_*` metrics, the `signup` catalogue, runtime options (§14.3) |
| 3 | Domain: entities, value objects, `signup-rules.ts`, the `signupMachine` reducer (§6.4) with both-path tests |
| 4 | Adapters and mappers; the mock BFF (`dev/mock-bff`) with scenario switches; contract tests against the vendored bff-signup Swagger (§16 #4) |
| 5 | Screens: A1.1 form → A1.2/A1.3 → A1.5 → A1.4 → A1.6–A1.10; Turnstile adapter |
| 6 | Subscribe now behind `signup.paid.enabled`: Stripe adapter, seats, A1.5 paid variant |
| 7 | Hardening: e2e flows, axe, browser suite under the sign-up CSP with Turnstile test keys, smoke, `ARCHITECTURE.md`, constitution assessment |

## 2. Responsibilities and Boundaries

### 2.1 In scope

| Screen / state | Purpose | Backend |
|---|---|---|
| A1.1 Plan and form | Plan cards, company, workspace address with preview, name, work email, password with live checklist, terms; "Start free trial" (and "Subscribe now" when on) | SB-1 |
| A1.2 Submitting | Disable submit, progress while CAPTCHA, hashing and account creation run | SB-2 / SB-5 |
| A1.3 Finishing set-up | "Setting up your workspace…", poll SB-3 at `poll_after_ms` | SB-3 |
| A1.4 Choose another address | `SLUG_TAKEN` / `action: choose_slug`: suggestions as chips, a free field, ≤ 5 attempts | SB-4 (or SB-2 again on `INVALID_STATE`) |
| A1.5 Check your email (trial) / Workspace ready (paid) | Final state; links to sign in | — |
| A1.6 Start again | Session ended, sign-up not found, provisioning failed | SB-1 (new session) |
| A1.7 Can't use this email | One neutral text for `EMAIL_UNAVAILABLE` and `TRIAL_NOT_ELIGIBLE` | — |
| A1.8 Changed details | `INVALID_STATE` + `details_changed` | — |
| A1.9 Wait | `429 RATE_LIMITED` with `scope` and `Retry-After` | — |
| A1.10 Try again | `503`, `CAPTCHA_FAILED`, `CSRF_INVALID`, `500` | SB-1 / SB-2 |
| Host page | SDK start-up, the `signup` catalogue, telemetry identity, global error handlers, the fatal "unavailable" page | — |
| Static image | nginx, SPA rule, security headers; CSP mounted until CloudFront | — |

### 2.2 Out of scope (owned elsewhere)

| Concern | Owner |
|---|---|
| Account, tenant, realm and membership creation; eligibility; slug uniqueness; password hashing and policy; rate limits; CAPTCHA verification; payment capture | bff-signup and, behind it, IAM (O&M CR-4/I-1, Realm Provisioner RP-1/RP-2) and Billing |
| Verification email (trial) and its link `app.bcbpsolutions.com/t/<slug>/` | Keycloak via Realm Provisioner (RP #41, §D6 F) |
| First sign-in: PUB-1 for the trial slug, Keycloak login and email verification, mandatory MFA enrolment, "workspace being set up" retries (G-3) | web-shell (A2), Keycloak theme (A3), A4 (web-shell, not built yet), SDK `/auth` |
| First-run onboarding checklist | Dashboard (spec §5.3 step 4) |
| Upgrade a trial (conversion), A5 | Billing F1 (Proposed), web-shell A5 |
| Prices | Billing (not built). Static marketing copy until then (§16 #12) |
| Marketing site, pricing page, `?plan=` links | web/growth |
| Edge routing of `signup.bcbpsolutions.com`, WAF, CloudFront, TLS | Platform deployment |

### 2.3 Why a separate app and not a remote

| Option | Verdict |
|---|---|
| A route in web-shell | **No.** The BFF and its cookie live on `signup.bcbpsolutions.com` (BFF LLD §10.4); the session cookie is `SameSite=Strict; Path=/api/v1/signup` and the BFF checks `Origin` = the sign-up host. A page on `app.bcbpsolutions.com` would need CORS and cross-site cookies, which the BFF deliberately refuses. web-shell also boots `/auth` first, which a prospect does not need |
| A federated remote mounted by web-shell | **No**, for the same reason, and remotes have no anonymous host |
| A page on the marketing site | Possible (v0.2 says web/growth), but the platform's CSP, Trusted Types, SDK telemetry and problem handling would have to be rebuilt there. Kept as the fallback answer to IAM-FE-Q15 |
| **A standalone SPA on the sign-up origin, built with the platform stack** | **Chosen (proposed).** Same toolchain, lint, layering and tests as the remotes; the SDK as a host page (platform LLD §12.1 "a remote's own standalone page … is its own host") |

The repository keeps the `mfe-` prefix for team convention and tooling (CODEOWNERS, CI templates); it builds no federation container that anything loads.

### 2.4 Hand-offs

| From → to                        | What crosses                              | How                                                                                                                                                                                                                                                                                                   |
| -------------------------------- | ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pricing page → this app          | Chosen plan                               | `?plan=<code>`; accepted only if it is one of SB-1 `plans[].code`, else ignored (no error)                                                                                                                                                                                                            |
| This app → owner's inbox (trial) | Verification link                         | Sent by Keycloak; this app shows A1.5 only                                                                                                                                                                                                                                                            |
| This app → web-shell             | The new workspace                         | A top-level link: trial — "Open the email to continue" with a secondary "Go to sign in" → `auth.signInUrl`; paid — "Sign in to " → `https://app.bcbpsolutions.com/t/<slug>/` (spec §5.2.7). The slug is the one the page last submitted and the BFF accepted (§7.4); §16 #1 asks the BFF to return it |
| A1.7 → web-shell                 | "Sign in if you already have a workspace" | Link to `auth.signInUrl` (A2)                                                                                                                                                                                                                                                                         |
| This app → nothing else          | —                                         | It writes no cookie, storage or cache another origin reads (SDK §C1 "Entry links": it cannot write the app's workspace cache)                                                                                                                                                                         |

## 3. Architecture and Source Layout

The Frontend Architecture Constitution's layers, exactly as `mfe-me` §3: six components (`app`, `presentation`, `application`, `domain`, `infrastructure`, `shared`), import directions in brackets, enforced by `npm run arch-lint` (dependency-cruiser) and `test/unit/architecture/layers.test.ts`. One port per backend.

```
src/
├── env.d.ts
├── app/                              composition root (may import every layer)
│   ├── bootstrap/                    index.ts (entry: async boundary → bootstrap(); showUnavailable on a throw),
│   │                                 bootstrap.tsx (the host-page start-up, §7.1: the only module that wires infrastructure/)
│   ├── providers/                    composition.ts (adapters, telemetry, captcha, payment, options: the only wiring point),
│   │                                 SignupProviders.tsx (one QueryClient for the page), queryClient.ts (retry: false; §11)
│   ├── routes/index.tsx              SignupRoutes: `/` → SignupPage; any other extension-less path → `/` (query kept)
│   ├── layouts/                      SignupLayout (brand header, page column, legal footer, MFEErrorBoundary)
│   └── styles/                       index.css, aura.css, daisyAuraBridge.css (copied from mfe-me)
├── presentation/                     UI (application, domain, shared)
│   ├── pages/                        SignupPage (renders the machine's state); one folder per state family:
│   │                                 form/ (PlanPicker, CompanyField, SlugField + SlugPreview, NameField, EmailField,
│   │                                 PasswordField + PasswordChecklist, TermsField, SeatsField, CardField, SubmitBar),
│   │                                 progress/ (SubmittingPanel, ProvisioningPanel), slug/ (ChooseSlugPanel, SuggestionChips),
│   │                                 done/ (CheckEmailPanel, WorkspaceReadyPanel), outcomes/ (StartAgainPanel,
│   │                                 EmailUnavailablePanel, ChangedDetailsPanel, WaitPanel, TryAgainPanel)
│   ├── components/                   styles.ts, ErrorSummary, FieldMessage, LiveRegion, ProblemDetails (Copy details),
│   │                                 Countdown, Spinner, ExternalLink
│   └── features/                     services.tsx (useSignupServices), useSignupFlow.ts (the machine + use cases + queries),
│                                     useSession.ts (SB-1 query), useStatusPolling.ts (SB-3), useCaptcha.ts, usePayment.ts,
│                                     useProblemText.ts, tracked.ts (measured queries and mutations)
├── application/                      use cases and ports, no React, browser or SDK runtime (domain, shared)
│   ├── ports/                        telemetry.ts (SignupTelemetry), problems.ts (ProblemReader), captcha.ts (CaptchaPort),
│   │                                 payment.ts (PaymentPort), options.ts (SignupOptions), links.ts (ExternalLinks), clock.ts
│   └── use-cases/                    StartSession, SubmitTrial, SubmitPaid, GetStatus, ChooseSlug; createUseCases in index.ts
├── domain/                           pure TypeScript (nothing)
│   ├── entities/                     SignupSession, Plan, PasswordPolicy, SlugRules, SignupDraft, SignupOutcome, SignupStatus
│   ├── value-objects/                Slug, WorkEmail, CompanyName, PersonName, TermsVersion, Seats
│   ├── vocabulary.ts                 SIGNUP_STATUSES, SIGNUP_ACTIONS, ERROR_CODES, RATE_LIMIT_SCOPES, RESERVED_SLUGS (hint only)
│   ├── rules/signup-rules.ts         validate*, slugFromCompanyName, passwordChecklist, planFromQuery (§6.3)
│   ├── machine/signupMachine.ts      the A1 state machine: pure reducer + transition table (§6.4)
│   ├── events/signup-events.ts       STEPS, OUTCOMES, FAILURE_REASONS, SUBMIT_KINDS (closed metric label sets)
│   └── repositories/                 SignupPort
├── infrastructure/                   implementations (application, domain, shared)
│   ├── api/                          signupBff.ts (SDK ApiClient, route templates, CSRF header), mappers.ts,
│   │                                 problem.ts (errorCode → outcome, message key; §11)
│   ├── captcha/turnstile.ts          CaptchaPort over Cloudflare Turnstile (script loaded once, invisible widget, execute/reset)
│   ├── payment/stripe.ts             PaymentPort over Stripe Elements (loaded only when paid is on; returns a payment-method token)
│   ├── configuration/                messages.ts, locales/en.json, locales/en/<state>.json, options.ts (SignupOptions from
│   │                                 runtime flags, §14.3), standalone.ts
│   ├── browser/                      clock.ts, unloadGuard.ts (beforeunload while submitting / provisioning)
│   └── telemetry/metrics.ts          Tier 3 instruments and the SignupTelemetry adapter
└── shared/                           constants/app.ts (APP_ID = 'signup'), hooks/useFocusOnMount.ts
```

Rules carried over from `mfe-me` §3 and §5: `domain/` and `application/` free of React, the SDK and browser APIs; the SDK's config and metrics only in `infrastructure/` and `app/`; browser APIs that are not React (`window.turnstile`, Stripe, `beforeunload`, `crypto`) only in `infrastructure/`. A new folder joins a component in the same PR.

### 3.1 Dependency rules

| Layer | May import | Never |
|---|---|---|
| `domain/` | nothing | React, the SDK, the browser, any other layer |
| `application/` | `domain/`, `shared/`; SDK **types** only | React, browser globals, `infrastructure/`, `presentation/`, `app/` |
| `infrastructure/` | `application/`, `domain/`, `shared/`, SDK subpaths | `presentation/`, `app/` |
| `presentation/` | `application/` (types, ports via hooks), `domain/`, `shared/`, SDK `/react` (`useT`, `MFEErrorBoundary`, `useRouteTemplate`, `useOnlineStatus`) and `/i18n` | `infrastructure/`, `fetch`, storage, `location`, `window.turnstile`, Stripe |
| `app/` | everything | — |

### 3.2 Two things this app has that the remotes do not

1. **A bootstrap.** `app/bootstrap/` follows web-shell's (§7.1) minus `/auth`, `/authz`, `/mfe` and the session context. It is the only module allowed to call the SDK's "host page only" functions (platform LLD §5.1); a lint rule (`no-restricted-imports` on `initialize`*, `loadRuntimeConfig`, `setRuntimeConfig`, `installTrustedTypesPolicy`, `installGlobalErrorHandlers` outside `app/bootstrap`) enforces it.
2. **Third-party adapters.** `infrastructure/captcha` and `infrastructure/payment` are the only modules that may reference `window.turnstile` / `Stripe`; they load their scripts through the Trusted Types policy (§13.3) and expose plain ports, so screens and use cases are tested with fakes.

### 3.3 ADRs

Carried over from `mfe-me` and re-recorded with this app's name: **0001** server state with TanStack Query, **0002** client state in React state, **0003** interim UI (Tailwind/daisyUI/Aura) — without the identity components, which this app does not need, **0004** feature hooks call use cases, **0005** Rstest, **0007** constitution folder mapping (absent: `infrastructure/auth`, `infrastructure/storage`, `infrastructure/federation`, `application/queries`; added: `infrastructure/captcha`, `infrastructure/payment`, `domain/machine`).

New, proposed:

| ADR | Decision |
|---|---|
| **0008 — A standalone host page on the platform stack** | §2.3. The app is its own SDK host; no federation, no `/auth` |
| **0009 — The A1 flow is one explicit state machine** | All of A1.1–A1.10 is a pure reducer in `domain/machine` (§6.4) driven by BFF answers; screens render a state, never decide transitions. One route, no per-state URLs, so Back/Reload can never land in a state the BFF does not know |
| **0010 — Third-party script only through ports** | Turnstile and Stripe are loaded lazily by their adapters, under the sign-up host's CSP, never imported as npm packages that bundle their own copy |
| **0011 — No browser storage, password in memory only** | The page writes nothing to `localStorage`/`sessionStorage`/IndexedDB; the password exists only in the draft in React state and is dropped at the points in §10 |

## 4. Page Contract: Host, Routes and Deployment Topology

### 4.1 Origin and routing at the edge

```mermaid
flowchart LR
    U[Browser] -->|https://signup.bcbpsolutions.com| E[Edge: CloudFront / ingress + WAF]
    E -->|/api/v1/signup/*| B[bff-signup]
    E -->|/otel/*| C[OTel Collector gateway]
    E -->|/csp-report| R[CSP report sink]
    E -->|everything else| N[mfe-signup nginx image]
    B --> IAM[IAM: O&M CR-4, I-1, PUB-1 · Realm Provisioner RP-1/RP-2]
    B --> T[Cloudflare Turnstile siteverify]
    B -.->|paid only| BL[Billing / Stripe]
    U -.->|widget| TS[challenges.cloudflare.com]
    U -.->|paid only| ST[js.stripe.com / api.stripe.com]
```

| Path on `signup.bcbpsolutions.com` | Served by | Notes |
|---|---|---|
| `/api/v1/signup/*` | bff-signup | `Cache-Control: no-store` on every answer (spec §11.5). Never `index.html` |
| `/otel/v1/{traces,logs,metrics}` | Collector | Same as the app origin (SDK `telemetry.otlpBaseUrl` default `/otel`) |
| `/csp-report` | Report sink | As web-shell |
| `/config/runtime.json`, `/version.json` | nginx (environment-mounted `runtime.json`) | `no-cache` |
| `/assets/*` | nginx | `immutable`, 1 year |
| `/`, any extension-less path | nginx → `index.html` | The SPA rule (platform `spa-rewrite.js`) |

The edge for this host is new (§16 #13). Until CloudFront exists, the path routing is an ingress, and the CSP is the mounted `security.d/csp.conf` of §13.2 (as `hosting-without-cloudfront.md`).

### 4.2 Routes

| Path | Renders | Notes |
|---|---|---|
| `/` | `SignupPage` | `?plan=<code>` pre-selects a plan; `?mode=paid` pre-selects Subscribe now when it is switched on (ignored otherwise). Unknown query keys are ignored and **removed from the address bar** with `history.replaceState` after start-up, so nothing a link carried stays visible or is sent anywhere |
| any other extension-less path | redirect to `/` keeping `plan` and `mode` | No other pages. Legal pages are external links (§14.3) |

`useRouteTemplate('/')` names the page for telemetry. There are no per-state routes (ADR 0009).

### 4.3 What the page promises the BFF

| Promise | Why |
|---|---|
| SB-1 before any `POST`; the `csrf_token` from SB-1 on every `POST` as `X-CSRF-Token` | Spec §5.2.1 |
| Requests only to same-origin `/api/v1/signup/*` with default `credentials: 'same-origin'` | The cookie `sbff_sid` is `HttpOnly; Secure; SameSite=Strict; Path=/api/v1/signup` |
| A **fresh Turnstile token for every SB-2/SB-5**, including retries | Tokens are single-use (spec §5.2.4) |
| Never more than one `POST` in flight; submit disabled meanwhile | Spec §5.2.5: the page needs no other guard |
| SB-3 no faster than `poll_after_ms` (default 2 000 ms) and never more than 60 a minute | Spec §5.2.6 |
| ≤ 5 SB-4 attempts per sign-up | Spec §5.2.3 A1.4 |
| Bodies below 16 KB | Spec §5.2.6 (a full SB-5 body is < 2 KB) |
| No identity headers, no `Authorization` | There is no identity; lint `no-identity-headers` anyway |

## 5. Platform SDK Usage

The rule is inherited: anything the SDK provides is used from the SDK through public subpaths only, enforced by `@bcbp-solutions-fzc-llc/eslint-plugin` `configs.recommended` (`no-sdk-root-import`, `no-sdk-deep-import`, `no-identity-headers`, `no-raw-storage`, `no-unsafe-html`, `no-runtime-css-in-js`, `api-route-template`) and `test/unit/sdk/dependency-rules.test.ts`. Because this page is its own host, it also calls the host-only functions (platform LLD §5.1), from `app/bootstrap` only.

| Concern | SDK API | Used in |
|---|---|---|
| Trusted Types policy | `installTrustedTypesPolicy()` (`/security`) | bootstrap step 1 |
| Runtime config | `loadRuntimeConfig()`, `setRuntimeConfig()`, `getConfig()` (`/config`) | bootstrap; `infrastructure/configuration/options.ts` |
| Page identity | `initializeCore({ serviceName: 'signup', domain: 'iam', environment, buildVersion })` (`/core`) | bootstrap (§12.1; §16 #14) |
| Consent | SDK default (essential only); no `setConsentProvider` in v1 | §12.3, §16 #11 |
| Telemetry | `initializeTracing`, `initializeLogging`, `initializeMetrics`, `installGlobalErrorHandlers` (`/react`), `startWebVitals` | bootstrap |
| Flags | `setFlagProvider(runtimeConfigFlagProvider())`, `getFlag` (`/flags`) | bootstrap; options |
| API calls | `createApiClient({ baseUrl: cfg.api.baseUrl, mfe: 'signup' })` (`/http`) with templates `/v1/signup/...`; `isOnline`, `subscribeOnline` | `infrastructure/api/signupBff.ts` |
| API errors | `isProblemError`, `ProblemError`, `TimeoutError`, `NetworkError` (`/problem`) | `problem.ts` |
| Messages, dates, numbers | `registerNamespace('signup', …)`, `initializeI18n`, `setLocale`, `useT('signup')`, `formatNumber`, `formatDate`, `useLocale` (`/i18n`, `/react`) | components |
| Route naming | `useRouteTemplate('/')` | `SignupPage` |
| Logs | `getLogger({ mfe: 'signup' })` | features, adapters (never the password, the email or the CSRF token, §13) |
| Metrics | `getServiceMeter({ mfe: 'signup' })`: Tier 3 `iam_signup_*` | `infrastructure/telemetry/metrics.ts` via `SignupTelemetry` |
| Online state | `useOnlineStatus()` | `SubmitBar` (offline: submit disabled with "You're offline") |
| Render errors | `MFEErrorBoundary` (`mfe="signup"`) | `SignupLayout` |
| Safe outbound links | `isSafeRedirect` is **not** used (links leave the origin); outbound URLs are validated as exact https URLs from config (§13) | `ExternalLinks` |
| Tests | `createTestPlatform`, `mockApi`, `mockProblem` (`/testing`) | `test/fixtures` |

**Not used:** `/auth` (no sign-in on this origin), `/authz` (no roles), `/mfe` (no remotes, no manifest, no version polling — the page is short-lived; a new deploy is picked up at the next load), `/storage` (ADR 0011), `/nav` (no other app on this origin), and every `/react` hook that reads a session (`useSession`, `useCurrentUser`, `useWorkspace`, `useSessionContext`, `useReadOnly`, `useStepUp`, `useApi`'s auth behaviour).

### 5.1 `ApiClient` behaviour that matters here (platform LLD §5.4.1)

| Aspect                                                                               | Effect on sign-up                                                                                                                                                                                        |
| ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Retries `GET` on timeout, network error, 429, 502–504 (2 more, `Retry-After` ≤ 30 s) | SB-1 and SB-3 get transport retries for free. TanStack Query adds none (`retry: false`)                                                                                                                  |
| **Never retries** `POST` (no `retry: { unsafe: true }` here)                         | SB-2/SB-4/SB-5 are never re-sent by the client. A re-submit is always a user action with a new CAPTCHA token (A1.10) — even though the BFF would dedupe it (§5.2.5), the CAPTCHA token would not survive |
| `GET` de-duplication                                                                 | Two SB-3 polls never overlap                                                                                                                                                                             |
| Timeout 35 s per attempt (`api.timeoutMs`)                                           | Covers SB-2's worst case (CAPTCHA verify + Argon/bcrypt hash + Keycloak user creation). The UI shows A1.2 progress copy after 3 s and "Still working…" after 10 s                                        |
| Sends `x-request-id`, `traceparent`, `x-session-id` (RUM id, not the BFF cookie)     | Same-origin, harmless to the BFF; lets support join a sign-up's browser and BFF traces by `traceId`                                                                                                      |
| Sends `Idempotency-Key` only when `RequestOptions.idempotencyKey` is set             | Not set: the BFF's idempotency is the `signup_id` on the session (spec §5.2.5)                                                                                                                           |
| **401** answer                                                                       | The client's refresh path assumes an identity provider. With none initialised it must surface the `ProblemError` (`SESSION_EXPIRED`) unchanged. **To verify** (§16 #9); `test/contract` pins it          |
| Problem parsing (1 MiB cap, extension members kept)                                  | `signup_id`, `suggestions[]`, `message`, `scope`, `retry_after_seconds`, `reason`, `retry_after_ms`, `current_version` are read from the `ProblemError`'s extensions                                     |
| `X-CSRF-Token` header                                                                | Not in `FORBIDDEN_REQUEST_HEADERS` (identity headers only); set per call in `signupBff.ts`                                                                                                               |

## 6. Domain Model

### 6.1 Types (`src/domain/entities`)

| Type | Fields / values (wire name where it differs) |
|---|---|
| `SignupSession` | `signupId` (`signup_id`), `csrfToken` (`csrf_token`; kept in memory, never logged), `captcha` `{ provider: 'turnstile', siteKey }` (`site_key`), `plans: Plan[]`, `passwordPolicy`, `slugRules`, `currentTermsVersion` (`current_terms_version`) |
| `Plan` | `code`, `name`, `trialDays` (`trial_days`). **No price** (spec §12) |
| `PasswordPolicy` | `minLength` (12), `maxLength` (128), `requireClasses` (3) of `upper`, `lower`, `digit`, `special`; `notEmail` (true). Read from SB-1, never hard-coded (IAM-FE-Q17) |
| `SlugRules` | `pattern` (`^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$`), `minLength` 3, `maxLength` 30, `noDoubleHyphen` true. Reserved words are **not** in SB-1 (§16 #5) |
| `SignupDraft` | `mode` (`trial` / `paid`), `plan`, `companyName`, `slug`, `slugTouched` (the user edited it; stops auto-derivation), `adminName`, `adminEmail`, `password` (memory only, ADR 0011), `acceptTerms`, `seats` (paid), `paymentReady` (paid; the Stripe element is complete) |
| `SubmitResult` | `completed { emailVerificationSent, next: 'check_email' \| 'sign_in', slug? }` (201) · `provisioning { pollAfterMs }` (202) |
| `SignupStatus` | SB-3: `provisioning { pollAfterMs }` · `completed { slug? }` · `action_required { action: 'choose_slug' }` · `failed` |
| `SignupOutcome` (a classified failure) | `slugTaken { suggestions[≤3], message }` · `emailUnavailable` (both `EMAIL_UNAVAILABLE` and `TRIAL_NOT_ELIGIBLE`) · `detailsChanged` · `invalidStateRetry { retryAfterMs }` · `staleTerms { currentVersion }` · `rateLimited { scope: 'ip' \| 'email' \| 'session', retryAfterSeconds }` · `sessionEnded` (`SESSION_EXPIRED`, `SIGNUP_NOT_FOUND`) · `captchaFailed` · `csrfInvalid` · `paidDisabled` (SB-5 `404`) · `paymentDeclined` (paid) · `validation { detail }` (`400`, first bad field only) · `unavailable` (`503 DEPENDENCY_UNAVAILABLE`) · `unexpected { traceId }` (`500`, anything unknown) · `network` / `timeout` |

Value objects: `Slug` (lower-case ASCII, rules above), `WorkEmail` (trimmed, ≤ 254, one `@`, a dot in the domain, no whitespace; lower-casing is the server's), `CompanyName` (trimmed, 2–100, no control characters), `PersonName` (trimmed, 1–100, no control characters), `TermsVersion` (opaque string), `Seats` (integer ≥ 1, ≤ a configured UI cap, §14.3).

### 6.2 Ports

| Port | Operations |
|---|---|
| `SignupPort` (`domain/repositories`) | `startSession()` → SB-1 · `submitTrial(body, csrf)` → SB-2 · `submitPaid(body, csrf)` → SB-5 · `getStatus(signupId)` → SB-3 · `chooseSlug(signupId, slug, csrf)` → SB-4. Each returns a `SubmitResult`/`SignupStatus` or throws a `SignupFailure` carrying the classified `SignupOutcome` (the adapter classifies; §11) |
| `CaptchaPort` | `ready(siteKey)` (loads the widget once) · `token(): Promise<string>` (executes the invisible widget, resolves a single-use token) · `reset()` · `available` |
| `PaymentPort` | `mount(element)` · `onChange(cb)` (complete / error) · `createToken(): Promise<string>` (a Stripe payment-method token) · `unmount()` |
| `SignupOptions` | `paidEnabled`, `stripePublishableKey?`, `appBaseUrl`, `signInUrl` (`auth.signInUrl`), `termsUrl(version)`, `privacyUrl`, `helpUrl`, `seatsMax`, `staticPrices?` (§14.3) |
| `ExternalLinks`, `Clock`, `ProblemReader`, `SignupTelemetry` | As named |

### 6.3 Rules (`domain/rules/signup-rules.ts`)

Pure functions returning `{ ok: true, … }` or `{ ok: false, failure }` (inherited style). Every rule is **re-checked by the BFF**; the page never accepts more than the BFF does, and because the BFF stops at the first bad field and returns only a sentence (spec §5.2.1), the page must catch every field itself.

| Rule | Refuses | Accepts with |
|---|---|---|
| `validateCompanyName(v)` | `required`, `too-short` (< 2), `too-long` (> 100), `control-chars` | trimmed value |
| `slugFromCompanyName(name, rules)` | — | Lower-case; NFKD and strip diacritics; non-`[a-z0-9]` runs → `-`; collapse `--`; trim `-`; cut at 30 and trim again; `''` if shorter than 3 (then the field is empty and required) |
| `validateSlug(v, rules, reserved)` | `required` (the UI always sends one, §7.4), `too-short`, `too-long`, `pattern`, `double-hyphen`, `reserved` (a **hint**: the server's list is configurable, §16 #5) | the slug |
| `validatePersonName(v)` | `required`, `too-long` (> 100), `control-chars` | trimmed |
| `validateWorkEmail(v)` | `required`, `too-long` (> 254), `invalid` | trimmed |
| `passwordChecklist(pw, policy, email)` | — | `{ length, classes: { upper, lower, digit, special }, classCount, notEmail, ok }` for the live checklist |
| `validatePassword(pw, policy, email)` | `required`, `too-short`, `too-long`, `too-few-classes` (`< requireClasses`), `is-email` (equals the email, case-insensitive) | — (never returned; the draft keeps it) |
| `validateTerms(accepted)` | `must-accept` | — |
| `validateSeats(n, max)` (paid) | `required`, `not-integer`, `too-few` (< 1), `too-many` (> `seatsMax`, UI cap only) | n |
| `validatePlan(code, plans)` | `unknown-plan` | the plan |
| `planFromQuery(q, plans)` | — | the plan whose `code` equals `q` (exact, case-sensitive), else the first plan |
| `planSubmit(draft, session, captchaToken, paymentToken?)` | any field rule above; `captcha-missing`; paid: `payment-incomplete` | The SB-2 body `{ company_name, slug, admin_name, admin_email, password, plan, accept_terms: true, terms_version, captcha_token }`, plus `seats`, `payment_token` for SB-5. Strings trimmed, password as typed |
| `suggestionsToChips(suggestions)` | — | Up to 3 valid, distinct slugs (an invalid suggestion is dropped, never shown) |

`test/unit/domain/rule-paths.test.ts` pins each rule both ways; every `src/domain/` file above 90% coverage (inherited).

### 6.4 The A1 state machine (`domain/machine/signupMachine.ts`, ADR 0009)

States carry the data their screen needs; events are user actions and classified BFF answers. The reducer is pure (`(state, event) → state`); side effects (calls, CAPTCHA, timers) are started by `useSignupFlow` when a state is entered.

```mermaid
stateDiagram-v2
    [*] --> Loading
    Loading --> Form: SB-1 ok
    Loading --> TryAgain: SB-1 failed (503/500/network)
    Form --> Submitting: submit (all rules ok, captcha token)
    Submitting --> Done: 201 completed
    Submitting --> Provisioning: 202 provisioning
    Submitting --> ChooseSlug: 409 SLUG_TAKEN
    Submitting --> Form: 400 validation / stale terms / CAPTCHA_FAILED / 503 (fields kept)
    Submitting --> EmailUnavailable: 409 EMAIL_UNAVAILABLE / TRIAL_NOT_ELIGIBLE
    Submitting --> ChangedDetails: 409 INVALID_STATE details_changed
    Submitting --> Wait: 429
    Submitting --> Loading: 401 SESSION_EXPIRED / 403 CSRF_INVALID (fields kept, §7.7)
    Submitting --> StartAgain: 404 SIGNUP_NOT_FOUND
    Provisioning --> Provisioning: SB-3 provisioning (after poll_after_ms)
    Provisioning --> Done: SB-3 completed
    Provisioning --> ChooseSlug: SB-3 action_required choose_slug
    Provisioning --> StartAgain: SB-3 failed / 401 / 404 / session cap
    ChooseSlug --> ChoosingSlug: pick chip or type (≤ 5 attempts)
    ChoosingSlug --> Done: 201
    ChoosingSlug --> Provisioning: 202
    ChoosingSlug --> ChooseSlug: 409 SLUG_TAKEN again
    ChoosingSlug --> Submitting: 409 INVALID_STATE (no account yet) → SB-2 with the new slug
    ChooseSlug --> StartAgain: 5 attempts used
    Wait --> Form: Retry-After elapsed
    EmailUnavailable --> Form: use a different email
    ChangedDetails --> Loading: start again
    StartAgain --> Loading: start again
    TryAgain --> Loading: try again
    Done --> Loading: wrong email? start again
```

| State | Data | Screen |
|---|---|---|
| `loading` | `reason` (`initial`, `restart`, `refresh-keep-draft`) | Skeleton form; A1.10 after SB-1 fails |
| `form` | `session`, `draft`, `fieldErrors`, `notice?` (e.g. "Your session timed out — press Start free trial again", "The terms have changed — please review and accept again", "We couldn't verify you're human — try again") | A1.1 |
| `submitting` | `session`, `draft`, `kind` (`trial` / `paid`), `startedAt` | A1.2 |
| `provisioning` | `session`, `slug`, `email`, `kind`, `pollAfterMs`, `startedAt`, `polls` | A1.3 |
| `chooseSlug` / `choosingSlug` | `session`, `draft` (password kept only while an SB-2 re-submit may still be needed, §10), `suggestions`, `message`, `attemptsLeft` | A1.4 |
| `done` | `kind`, `email`, `slug?`, `next` (`check_email` / `sign_in`) | A1.5 |
| `startAgain` | `cause` (`expired`, `not-found`, `failed`, `attempts`) | A1.6 (`failed` adds "If you received a verification email, you can still use it") |
| `emailUnavailable` | `draft` (password cleared) | A1.7 |
| `changedDetails` | `originalEmail?` | A1.8 |
| `wait` | `scope`, `until` | A1.9 with a countdown |
| `tryAgain` | `cause`, `traceId?` | A1.10 |

Invariants (tested by `test/unit/domain/machine.test.ts` over the whole table): no state is reachable without a session except `loading`/`tryAgain`/`startAgain`; at most one call in flight; `done` is terminal except "start again"; every BFF answer the spec lists maps to exactly one transition; an unknown `errorCode` maps to `tryAgain` with its `traceId`.

### 6.5 What happens behind the BFF (from the IAM Swagger)

The page never calls these routes (spec §11.6), but their contracts explain several of the page's rules and outcomes. Read from the pinned Swagger in `xpertpms/docs/IAM_swagger`.

```mermaid
sequenceDiagram
    participant S as bff-signup
    participant OM as Org & Membership
    participant RP as Realm Provisioner
    participant KC as Keycloak
    S->>OM: CR-4 POST /internal/trial-eligibility {email_hash}
    OM-->>S: 200 eligible / 409 TRIAL_ALREADY_USED
    S->>OM: PUB-1 slug pre-check
    S->>RP: RP-1 POST /tenants/provision-trial (Idempotency-Key)
    RP->>KC: trial realm user, verification email (best effort)
    RP-->>S: 201 {tenant_id, realm, strategy, keycloak_user_id, email_verification_sent}
    S->>OM: I-1 POST /internal/tenants {tenant_id, slug, name, plan, owner_user_id, default_locale}
    OM-->>S: 201 fresh / 200 replay / 409 slug_already_taken or TRIAL_ALREADY_USED
    Note over OM,RP: If I-1 never completes, O&M's TenantIdentityProvisioned consumer runs it (backstop)
```

| Fact in the Swagger | Consequence for the page |
|---|---|
| **CR-4** checks the HMAC-SHA256 of the **lower-cased** owner email; `409 TRIAL_ALREADY_USED`. I-1 can also answer `TRIAL_ALREADY_USED` | The page does not lower-case the email (the server does); `TRIAL_NOT_ELIGIBLE` and `EMAIL_UNAVAILABLE` share A1.7 (§13.1). Changing only the case of an email does not make a new trial |
| **RP-1** `409 email_already_registered` | Surfaces as `EMAIL_UNAVAILABLE` (A1.7) |
| **RP-1/RP-2** `409 operation_in_progress`; idempotent on `Idempotency-Key` | Surfaces as `202` or `409 INVALID_STATE` + `retry_after_ms` (§11). Why re-submitting the same details is safe (spec §5.2.5) |
| **RP-1/RP-2** `503 db_unavailable / keycloak_unavailable / token_service_unavailable` | Surface as `503 DEPENDENCY_UNAVAILABLE` → "Nothing was created. Try again." |
| **RP-1** `tenant_slug` ≤ 63, `tenant_name` ≤ 256, `admin_name` ≤ 256, `admin_email` ≤ 254, `plan` ≤ 32 | The BFF's limits are narrower (slug 3–30, company 2–100, name 1–100). **The page follows SB-1 / the BFF**, never these; the contract tripwire (§15) fails if the BFF ever allows more than IAM accepts |
| **RP-1** takes `hashed_password_seed`, never a password | The BFF hashes before IAM sees anything, so the BFF's policy is the only password check at sign-up (spec §5.2.4) |
| **RP-1/RP-2** require `terms_acceptance { version (1–32), accepted_at, ip_address, user_agent }`; `accepted_at` within [now − 24 h, now + 10 min]; recorded in the Audit Log as `legal.terms.accepted` per tenant, owner and version | The page sends only `accept_terms` + `terms_version` (SB-1 `current_terms_version`); the BFF stamps time, IP and user agent. The checkbox text says the acceptance is recorded (§8.1). A form left open > 24 h is already caught by the 30-minute session (§7.7) |
| **RP-1** result has `email_verification_sent` (boolean); the email is best-effort (SDK design §D6 F) | A1.5 has a variant for `false` (§8.2). §16 #20 asks the BFF to pass the flag through in SB-2 `201` and SB-3 `completed` |
| **RP-2** (paid) sends no creation-time email (RP-D19) | A1.5 paid variant: "Sign in", no "check your email" (§7.6) |
| **I-1** creates every tenant **trial-shaped regardless of plan**, with the 5 default departments, 3 level labels and `tenant_owner` for the owner; `plan` ∈ `starter`, `pro`, `enterprise` (`422 invalid_plan`) | Plan codes from SB-1 are the only ones offered (`validatePlan`); an unknown `?plan=` is ignored (§2.4) |
| **I-1** takes an optional BCP-47 `default_locale` | Comes from the browser's `Accept-Language` via the BFF (spec §5.2.4); the page adds no language field |
| **I-1** `slug` "immutable once set" | The "can't be changed later" warning on the address field |
| **I-1** backstop: if the BFF never completes I-1, O&M runs it from RP's `TenantIdentityProvisioned` event | Why SB-3 `failed` says "If you received a verification email, you can still use it" (spec A1.6), and why the first sign-in can briefly see "workspace being set up" (G-3, web-shell) |
| **Token Service** documents a Realm Provisioner **orphaned-signup reap** for tenants that "never reach O&M" | Conflicts with the A1.6 promise above if the reap runs before the backstop: a user could verify an email for a workspace that is then deleted. §16 #19 asks IAM for the order and timing; until answered, the A1.6 `failed` copy stays as the spec writes it |

## 7. Key Flows

### 7.1 Page start-up (host page)

`src/app/bootstrap/index.ts` does `import('./bootstrap').then(m => m.bootstrap())` and catches into `showUnavailable`, which replaces `#app` with "Sign-up is unavailable right now. Please try again later." (text from the statically imported `en.json`; the SDK may not exist yet). Order (web-shell LLD §5, minus sign-in):

| # | Call | Notes |
|---|---|---|
| 1 | `installTrustedTypesPolicy()` | Before the Turnstile adapter can create a script element |
| 2 | `cfg = await loadRuntimeConfig()` | Strict SDK schema (§14.3). On a throw: `initializeCore` with the build-time environment so the failure can be logged, then fatal |
| 3 | `initializeCore({ serviceName: 'signup', domain: 'iam', environment: cfg.environment ?? __ENVIRONMENT__, buildVersion: __BUILD_VERSION__ })` → `setRuntimeConfig(cfg)` | Any later throw is logged `error 'the sign-up page could not start'` and is fatal |
| 4 | (consent) | SDK default, essential only (§12.3) |
| 5 | `initializeTracing`, `initializeLogging`, `initializeMetrics` (`cfg.telemetry`), `installGlobalErrorHandlers()`, `startWebVitals()` | |
| 6 | `setFlagProvider(runtimeConfigFlagProvider())`; `options = readSignupOptions(cfg)` | Options validated (§14.3); an invalid optional option is dropped with a `warn`, an invalid required one is fatal |
| 7 | `registerSignupMessages()`; `initializeI18n({ defaultLocale, supported, detect: () => navigator.languages })` | No user locale exists; the browser's languages decide. The BFF takes the workspace language from `Accept-Language`, which the browser sends itself |
| 8 | `api = createApiClient({ baseUrl: cfg.api.baseUrl, mfe: 'signup' })`; `composition = compose(api, options, …)` | Adapters created; Turnstile and Stripe **not** loaded yet |
| 9 | `createRoot(#app).render(<StrictMode><SignupProviders composition>…</SignupProviders></StrictMode>)` | The machine starts in `loading` and fires SB-1 (§7.2) |
| 10 | After the first render: strip unknown query keys (§4.2) | |

Not called: `initializeAuth`, `createOidcProvider`, `setAuthorizer`, `loadManifest`, `startVersionPolling`. `test/integration/bootstrap.test.tsx` asserts this order with every SDK subpath replaced by a recording fake.

### 7.2 Session (SB-1)

1. On entering `loading`: `GET /v1/signup/session` (query `signupKeys.session`, `staleTime: Infinity`, no refetch on focus or reconnect).
2. `200` → map to `SignupSession`; pick the plan (`planFromQuery`); `captcha.ready(siteKey)` starts loading Turnstile in the background; → `form`. The draft is kept when the reason is `refresh-keep-draft` (§7.7), else empty.
3. Failure → `tryAgain` (A1.10). `429` (sessions per IP: 20 an hour) → `wait` with scope `ip`.
4. SB-1 is called again only on "Start again", "Try again", or a session refresh (§7.7). **Never** on focus, reconnect or a timer (each call is counted against the per-IP session limit).

### 7.3 Trial sign-up (SB-2)

```mermaid
sequenceDiagram
    participant U as User
    participant P as Page (useSignupFlow)
    participant C as CaptchaPort (Turnstile)
    participant S as bff-signup
    U->>P: Start free trial
    P->>P: planSubmit draft - every field rule, focus first error and stop if any
    P->>C: token, invisible, may show an interactive challenge
    C-->>P: captcha_token (single use)
    P->>S: SB-2 POST /v1/signup/trial (X-CSRF-Token, body)
    alt 201 completed
        S-->>P: {status: completed, email_verification_sent, next: check_email}
        P->>P: clear password → done (A1.5)
    else 202 provisioning
        S-->>P: {status: provisioning, poll_after_ms}
        P->>P: clear password → provisioning (A1.3, §7.5)
    else 409 SLUG_TAKEN
        S-->>P: problem {signup_id, suggestions, message}
        P->>P: chooseSlug (A1.4, §7.4)
    else other problem
        P->>P: classify §11, transition §6.4, captcha reset
    end
```

- Before the call: `captcha.token()`. If Turnstile cannot load (blocked script, offline) the submit shows "We couldn't load the security check. Turn off blockers for this page or try another browser." and nothing is sent (`failures_total{reason="captcha_unavailable"}`).
- During: `submitting` (A1.2). `beforeunload` guard on (`infrastructure/browser/unloadGuard.ts`).
- After any answer: `captcha.reset()` so the next submit gets a new token.

### 7.4 Workspace address (slug) and A1.4

**The page always sends a slug** (proposed; spec allows omitting it). It is pre-filled from the company name as the user types (`slugFromCompanyName`) until the user edits the address field (`slugTouched`), shown as `app.bcbpsolutions.com/t/<slug>` with "This can't be changed later". Sending it means the page knows the workspace address for the A1.5 hand-off even before the BFF returns it (§16 #1).

On `409 SLUG_TAKEN` (from SB-2) or SB-3 `action_required` + `choose_slug`:

1. Show `message` as given (it may explain that an address belongs to a closed workspace; it is the BFF's text, rendered as text) and up to 3 `suggestions` as one-click chips, plus a free field validated with `validateSlug`.
2. Submit → `POST /v1/signup/{signup_id}/slug` `{ slug }` (SB-4, `X-CSRF-Token`, no CAPTCHA).
   - `201` → `done`; `202` → `provisioning`; `409 SLUG_TAKEN` → `chooseSlug` with the new suggestions, `attemptsLeft − 1`.
   - `409 INVALID_STATE` (the conflict was found **before** the account was created) → re-submit **SB-2** with the new slug and a new CAPTCHA token (needs the password, which is why it is kept until here, §10).
3. After 5 attempts → `startAgain` (`attempts`).
4. The slug the BFF last accepted (the one in the successful SB-2/SB-4) is the `slug` carried into `provisioning` and `done`.

### 7.5 Provisioning (SB-3)

- `GET /v1/signup/{signup_id}/status` after `poll_after_ms` (from the last answer; default 2 000, floor 1 000, ceiling 10 000), via `useStatusPolling` (`refetchInterval` driven by the last answer, `refetchIntervalInBackground: true` so a hidden tab still finishes; `retry: false` — the client's own GET retries apply).
- `provisioning` → keep polling. `completed` → `done`. `action_required` + `choose_slug` → `chooseSlug`. `failed` → `startAgain` (`failed`).
- `401 SESSION_EXPIRED`, `404 SIGNUP_NOT_FOUND` → `startAgain`. `429` → wait `Retry-After`, then resume polling (not A1.9; nothing the user did).
- **Copy over time (proposed):** 0–10 s "Setting up your workspace…"; after 10 s "This is taking a little longer than usual"; after 60 s "Still working. You can close this page — we'll email {email} when your workspace is ready." Polling continues until the 30-minute session cap, then `startAgain` (spec A1.3).
- Duration observed into `iam_signup_provisioning_duration_seconds` (§12).

### 7.6 Subscribe now (SB-5, behind `signup.paid.enabled`)

Same session, CAPTCHA, states and slug handling as the trial (spec §5.2.7), plus:

| Step | Detail |
|---|---|
| Show | "Subscribe now" only when `options.paidEnabled` **and** a Stripe key is configured. A `404` from SB-5 (switched off server-side) → `paidDisabled`: hide the option, keep the draft, show "Paid sign-up isn't available yet — start a free trial instead" |
| Fields | `seats` (integer ≥ 1); a Stripe **Card Element** mounted in its own iframe by `PaymentPort` (no card data in our DOM, state, logs or requests) |
| Submit | Field rules → `payment.createToken()` → `captcha.token()` → `POST /v1/signup/paid` with SB-2's body + `seats`, `payment_token` |
| Answers | `201`/`202`/`409 SLUG_TAKEN` as the trial. A declined charge (BFF problem, code to be confirmed: §16 #4) → back to `form` with "Your card was declined. Nothing was charged and nothing was created." and the Stripe element cleared; "a failed charge leaves nothing behind" (spec) |
| Done | A1.5 paid variant: "Your workspace is ready" with a primary button **Sign in** → `https://app.bcbpsolutions.com/t/<slug>/` (no email is sent at creation, RP-D19; the owner verifies at first sign-in) |

### 7.7 Session expiry and CSRF while the user is still on the form (proposed refinement of A1.6/A1.10)

The session is 30 minutes, sliding (spec §5.2.1). A prospect who fills the form slowly can submit after it expired. The spec routes `401 SESSION_EXPIRED` to "Start again" and `403 CSRF_INVALID` to "reload the form (new SB-1)". Because **no account exists yet** when SB-2 is refused this way, the page:

1. Calls SB-1 again (`loading`, reason `refresh-keep-draft`), keeping every typed field **including the password** (still the same page, still memory only).
2. Returns to `form` with the notice "Your session timed out. We've refreshed it — press Start free trial again." The user presses submit again (new CAPTCHA token, new CSRF token).
3. Only once per submit: a second `401`/`403` in a row → A1.10.

After an account may exist (states `provisioning`, `chooseSlug`, `done`), the spec's A1.6 applies unchanged.

### 7.8 Re-submitting and leaving

| Situation | Behaviour |
|---|---|
| Double click | Impossible: submit disabled while a `POST` is in flight (spec §5.2.5 needs nothing else) |
| `503`/`CAPTCHA_FAILED` then submit again | Same `signup_id`, new CAPTCHA token; the BFF resumes, nothing duplicated |
| Edit an email after `503` and submit | "Different details before the account exists" → the BFF treats it as a new attempt |
| Edit after the account exists | `409 INVALID_STATE details_changed` → A1.8 |
| Reload / Back during `submitting` or `provisioning` | `beforeunload` asks first. After a reload the page starts at `loading`; whether SB-1 resumes the same `signup_id` from the live cookie is §16 #3. Until answered, the page does not try to resume: the user sees a fresh form, and re-submitting the same details is safe (spec §5.2.5) or lands on A1.7/A1.8 |
| Two tabs | Both share the cookie. SB-1 in the second tab may replace the session; the first tab's next call gets `404`/`401` → A1.6. Accepted (rare); §16 #3 |
| Wrong email? Start again (A1.5) | New SB-1 (new session), empty draft |

## 8. Screens and UI Specification

One page, one column (max 560 px) beside a plan summary on wide screens (≥ 1024 px), stacked on narrow ones; desktop-first, responsive to 360 px with no sideways scroll. Layouts are indicative (spec §0.1); wireframes come from product design.

### 8.1 A1.1 Plan and form

| Element | Content and behaviour |
|---|---|
| Plan cards | From SB-1 `plans`: `name`, "{trialDays}-day free trial". Price line from `options.staticPrices[code]` when configured, else none (no prices from the BFF; spec §12 corrects v0.2's $35/$69/$179). Radio group semantics. Pre-selected by `?plan=` |
| Mode switch | "Start free trial" (default) / "Subscribe now" — the second only when paid is on (§7.6) |
| Company name | `autocomplete="organization"`; becomes the workspace name |
| Workspace address | Prefix text `app.bcbpsolutions.com/t/` + input; live preview; helper "Lower-case letters, numbers and hyphens. This can't be changed later." Errors from `validateSlug` |
| Your name | `autocomplete="name"` |
| Work email | `type="email"`, `autocomplete="email"`, `inputmode="email"`; helper "You'll sign in with this email" |
| Password | `type="password"`, `autocomplete="new-password"`, show/hide toggle; live checklist from `passwordChecklist` with SB-1's policy: "{min}–{max} characters", "At least {n} of: upper-case, lower-case, number, symbol", "Not your email". Paste allowed |
| Terms | Checkbox "I agree to the Terms of Service" linking to `options.termsUrl(currentTermsVersion)` (new tab, `noopener noreferrer`); Privacy link beside it. Small print under it: "We record when you accepted, with your IP address and browser, as proof of acceptance" (RP-1 `terms_acceptance`, §6.5) |
| Seats + Card (paid only) | §7.6 |
| CAPTCHA | Invisible; Turnstile's own notice/branding as Cloudflare requires; an interactive challenge, if Turnstile decides one is needed, appears in its own iframe |
| Submit | "Start free trial" / "Subscribe now"; disabled while offline or while a call is in flight |
| Footer | "Already have a workspace? Sign in" → `auth.signInUrl`; Help, Privacy links (§14.3) |

Validation timing: a field validates on blur and on submit; once a field has shown an error it re-validates on input. On submit with errors: an `ErrorSummary` at the top lists each problem as a link to its field, and focus moves to it. Server `400` (one sentence, no field map): shown in the summary as given and logged `warn` with the `errorCode` only — it means the page's rules missed something (a bug to fix).

### 8.2 Other states

| State | Heading | Body and actions |
|---|---|---|
| A1.2 Submitting | "Creating your workspace…" | Spinner; after 10 s "Still working…". Form read-only (not removed: the user can still see what they sent) |
| A1.3 Provisioning | "Setting up your workspace…" | §7.5 copy over time; no actions |
| A1.4 Choose address | "Choose another workspace address" | BFF `message`; chips (≤ 3); free field with preview; "{n} tries left"; Continue |
| A1.5 Trial | "Check your email" | "We've sent a link to **{email}**. Open it to verify your address and sign in." · "Wrong email? Start again". **No resend button** (IAM-FE-Q16) · "Didn't get it? Check spam, or wait a few minutes." · secondary "Go to sign in" → `auth.signInUrl` |
| A1.5 Trial, email not sent | "Your workspace is being created" | When the answer says `email_verification_sent: false` (§6.5, §16 #20): "We couldn't send the verification email just now. Go to sign in with {email} — you'll be asked to verify then." Primary **Go to sign in** → `auth.signInUrl` |
| A1.5 Paid | "Your workspace is ready" | "Sign in at app.bcbpsolutions.com/t/{slug}" + button **Sign in** |
| A1.6 | "Your sign-up session ended" | "Start again." For `failed`: "If you received a verification email, you can still use it." (IAM's backstop may finish the workspace) |
| A1.7 | "This email can't be used to start a trial" | "Sign in if you already have a workspace, or use a different email." · **Sign in** → `auth.signInUrl` · **Use a different email** → `form`, email field focused, password cleared. **One text for both codes** (anti-enumeration) |
| A1.8 | "You've already started a sign-up" | "…with different details. Check {originalEmail} for a verification email, or start again." (`originalEmail` only if the page itself sent it in this tab; otherwise "your email") |
| A1.9 | "Please wait a moment" | `ip`: "Too many sign-ups from your network — try again in {n} minutes. If several colleagues are signing up from one office, one of you can invite the others after the workspace is ready." · `email`: "Too many attempts for this email today." Live countdown from `Retry-After`/`retry_after_seconds`; Try again enabled at zero |
| A1.10 | "Something went wrong" | `503`/CAPTCHA: "Nothing was created. Try again." (back to the form, fields kept). CSRF (after §7.7's one refresh): reload the form. `500`/unknown: plus "Copy details" with `traceId` |

## 9. i18n and Accessibility

### 9.1 i18n

Namespace `signup` (`APP_ID`), inherited layout: chrome in `locales/en.json`, each state family in `locales/en/<family>.json` (`form`, `progress`, `slug`, `done`, `outcomes`) with keys prefixed by the family. The catalogue is registered and loaded before the first render (as web-shell's `shell` namespace, §7.1 step 7). `en` only at first (`i18n.supportedLocales` follows the platform); the browser's languages pick among the supported ones. Wire codes never appear as text. **A server** `detail` **is never the main message** except the two cases the spec makes the BFF's text the content: the `SLUG_TAKEN` `message` and a `400` validation sentence. Numbers and the countdown use `formatNumber`; plural forms through the SDK's ICU-lite. `test/unit/i18n/catalog.test.ts` and `messages.test.ts` carried over (every key used exists, no unused keys, no hard-coded user-facing text in `presentation/`).

### 9.2 Accessibility (WCAG 2.1 AA)

| Concern | Rule |
|---|---|
| Labels | Every input has a visible `<label>`; helpers and errors linked with `aria-describedby`; `aria-invalid` on error |
| Error summary | Focus moves to it on a failed submit; each item links to its field |
| Live updates | One polite `LiveRegion`: the password checklist's count, the slug preview, A1.2/A1.3 progress text changes, the A1.9 countdown at minute boundaries only |
| State changes | On entering a new state, focus moves to its heading (`useFocusOnMount`) |
| Plan cards | `radiogroup` with arrow-key navigation |
| Chips | Buttons with the full address as the accessible name |
| CAPTCHA / card | Third-party iframes keep their own a11y; Turnstile's interactive fallback is keyboard-operable (Cloudflare's); the card element is labelled by our visible label |
| Colour | Aura message inks (ADR 0003): daisyUI's own colours failed AA on Aura surfaces in `mfe-me` |
| Motion | Spinner respects `prefers-reduced-motion` |
| Timeouts | The session's 30-minute limit is softened by §7.7 (no data loss on expiry while typing), satisfying WCAG 2.2.1's intent |

## 10. State and Storage

| State | Where | Lifetime |
|---|---|---|
| `SignupSession` (incl. `csrfToken`) | TanStack Query cache (`signupKeys.session`), mirrored into the machine state | Until "Start again" or reload |
| SB-3 answers | TanStack Query (`signupKeys.status(signupId)`) | While polling |
| Machine state, draft, field errors | React state (`useReducer`) | The page |
| **Password** | The draft, React state only | Cleared (set to `''`) on: `201`/`202` from SB-2/SB-5, `201`/`202` from SB-4, entering `emailUnavailable`, `changedDetails`, `startAgain`, `done`, and on `pagehide`. Kept across `form` ↔ `submitting` (retries) and through `chooseSlug` (the `INVALID_STATE` path re-sends SB-2) |
| Turnstile token | `CaptchaPort` closure | One request; `reset()` after each |
| Stripe token | Local variable in the submit use case | One request |

**Nothing is stored** in browser storage, cookies (other than the BFF's `HttpOnly` one), IndexedDB or the URL: no `storage('signup')`, no remembered email, no draft autosave (ADR 0011). Raw storage is rejected by lint. The SDK itself keeps its RUM session id in `localStorage` (platform LLD §12.3) — not personal data.

## 11. Failure Handling

Rendering rules inherited (spec §9): RFC 9457 `application/problem+json`; `errorCode` UPPER_SNAKE, compared case-insensitively; `traceId` behind "Copy details". Retries are the SDK `ApiClient`'s alone (GETs only); TanStack Query and the screens retry nothing automatically. **Never re-send a** `POST` **without the user** (CAPTCHA tokens are single-use).

`infrastructure/api/problem.ts` classifies every answer into a `SignupOutcome` (§6.1):

| Answer | Outcome → state | Log / metric |
|---|---|---|
| `400` (validation, first bad field) | `validation` → `form` with the sentence in the summary | `warn` (code only); `failures_total{reason="validation"}` |
| `400`/`409` with `current_version` (stale terms) | `staleTerms` → `form`: update `currentTermsVersion`, untick the checkbox, notice "The terms have changed — please review and accept again" | `stale_terms` |
| `401 SESSION_EXPIRED` | on `submitting` from `form`: §7.7 refresh; else `startAgain` | `session_expired` |
| `403 CSRF_INVALID` | on `submitting` from `form`: §7.7 refresh; else `tryAgain` | `csrf_invalid` (`warn`: should not happen) |
| `403 CAPTCHA_FAILED` | `form` + notice "We couldn't verify you're human — try again"; new token on next submit | `captcha_failed` |
| `404 SIGNUP_NOT_FOUND` | `startAgain` (`not-found`) | `not_found` |
| `404` on SB-5 | `paidDisabled` → `form` in trial mode | `paid_disabled` |
| `409 SLUG_TAKEN` | `chooseSlug` (§7.4) | `slug_taken` |
| `409 EMAIL_UNAVAILABLE`, `409 TRIAL_NOT_ELIGIBLE` | `emailUnavailable` (**one** outcome; the metric label is also one value `email_unavailable`, so not even telemetry distinguishes them) | `email_unavailable` |
| `409 INVALID_STATE` + `reason: details_changed` | `changedDetails` | `details_changed` |
| `409 INVALID_STATE` + `retry_after_ms` | Stay, wait `retry_after_ms` (≤ 10 s), then let the user retry (button re-enabled) | `invalid_state` |
| `409 INVALID_STATE` on SB-4 | Re-submit SB-2 with the new slug (§7.4) | — |
| `429 RATE_LIMITED` | `wait` (`scope`, `Retry-After` header or `retry_after_seconds`) | `rate_limited` |
| `503 DEPENDENCY_UNAVAILABLE` | `form` + "Nothing was created. Try again." | `unavailable` |
| `500`, unknown `errorCode`, unparseable answer | `tryAgain` with `traceId` | `error` log; `unexpected` |
| `TimeoutError` on a `POST` | `form` + "We didn't hear back. Your sign-up may still be in progress — press the button again; nothing will be duplicated." (the BFF resumes, §5.2.5) | `timeout` |
| `NetworkError { offline }` | Submit disabled with "You're offline"; nothing sent | `offline` |
| Payment declined (paid) | `form`, card cleared (§7.6) | `payment_declined` |
| Turnstile unavailable | `form`, message §7.3 | `captcha_unavailable` |
| Render error | `MFEErrorBoundary` fallback ("Something went wrong" + Retry + Copy details) | SDK `remote failed to render` |
| Start-up failure | `showUnavailable` | `error 'the sign-up page could not start'` |

## 12. Observability

### 12.1 Identity

`service.name` `signup`, domain `iam`, environment from `runtime.json`, version `__BUILD_VERSION__` (§16 #14 for the domain choice). Telemetry to same-origin `/otel`, consent-gated by the SDK.

### 12.2 Metrics (Tier 3, `iam_signup_*`)

Defined in `infrastructure/telemetry/metrics.ts` through `getServiceMeter({ mfe: 'signup' })`, behind `SignupTelemetry`; inventory in `docs/observability/metrics.md`; checked in CI as `mfe-me` (`test/unit/metrics/metrics.test.tsx`). No label carries PII (no email, slug, company, `signup_id`, IP).

| Metric | Type | Labels (closed values) | Meaning |
|---|---|---|---|
| `iam_signup_steps_total` | counter | `step`: `session_started`, `form_submitted`, `provisioning`, `slug_requested`, `slug_submitted`, `completed`, `started_again`; `kind`: `trial`, `paid` | The funnel the page can see |
| `iam_signup_failures_total` | counter | `reason`: the 18 values in §11; `kind` | Why a step did not move forward |
| `iam_signup_submit_duration_seconds` | histogram | `kind`; `outcome`: `success`, `failure`, `error` | SB-2/SB-5 round trip (incl. CAPTCHA execution) |
| `iam_signup_provisioning_duration_seconds` | histogram | `kind`; `outcome`: `completed`, `failed`, `abandoned` | From the `202` to the terminal SB-3 answer (or page hide) |
| `iam_signup_captcha_duration_seconds` | histogram | `outcome`: `success`, `failure` | Turnstile `token()` time; catches interactive-challenge spikes |

At most 7×2 + 18×2 + 6 + 6 + 2 = 64 series per environment (+ buckets).

### 12.3 Logs and consent

| Event | Level | When |
|---|---|---|
| `the sign-up page could not start` | `error` | §7.1 |
| `sign-up answer unexpected` | `error` | `500`, unknown code, unparseable body (`error_code`, `status`, `trace_id`) |
| `sign-up validation refused by the server` | `warn` (essential) | `400` the page's rules let through (`error_code` only) |
| `security check unavailable` | `warn` (essential) | Turnstile failed to load (`reason`) |
| `csrf refused` | `warn` (essential) | `CSRF_INVALID` |

Never logged: password, email, names, company, slug, `csrf_token`, `signup_id`, CAPTCHA and payment tokens. The SDK's redaction (gincommon's rule: `password`, `token`, `secret`, `session`, `*_key`, …) is the second line of defence; `test/unit/infrastructure/no-pii-logs.test.ts` asserts every log call's attributes against an allow-list.

v1 runs with the SDK's **essential-only** consent (as web-shell): only `error` and essential `warn` logs leave the page; traces and metrics export only if the platform's consent decision for anonymous public pages allows it (§16 #11). Marketing analytics, attribution (UTM) and conversion pixels are **out of scope** and would need a consent manager first.

### 12.4 Alerts and SLOs (proposed, owned by platform observability)

| Signal | Proposed alert |
|---|---|
| `iam_signup_failures_total{reason="unexpected"}` rate | > 2% of `form_submitted` over 15 min |
| `reason="captcha_unavailable"` | > 5% over 15 min (Turnstile outage or CSP regression) |
| `provisioning_duration_seconds` p95 | > 60 s over 30 min (IAM provisioning slow; runbook: check O&M I-1 and RP-1/RP-2, platform `runbooks.md` "workspace being set up") |
| `completed` / `form_submitted` | Dashboard only (business KPI); a drop is investigated with BFF metrics |
| Start-up failures | Any `the sign-up page could not start` > 5 in 5 min (runbook `docs/runbooks/startup-failure.md`, from web-shell's) |

## 13. Security

### 13.1 Threats and controls

| Threat | Control | Where it holds |
|---|---|---|
| Bot / mass sign-up | Turnstile on every SB-2/SB-5 (verified server-side); per-IP and per-email limits; WAF at the edge | BFF, edge; page only obtains a fresh token |
| Account / email enumeration | One neutral text and one metric value for `EMAIL_UNAVAILABLE` and `TRIAL_NOT_ELIGIBLE` (A1.7); the duplicate check runs only after the CAPTCHA (BFF) | `problem.ts` maps both to one outcome; test asserts identical DOM |
| CSRF | `SameSite=Strict` cookie, `X-CSRF-Token` from SB-1, `Origin` check | BFF; the page sends the header on every `POST` |
| Clickjacking | `frame-ancestors 'none'`, `X-Frame-Options: DENY` | CSP / nginx |
| XSS | No inline script or style, Trusted Types enforced, no `dangerouslySetInnerHTML`; BFF strings (`message`, `detail`, suggestions) rendered as text; suggestions re-validated as slugs before display | Lint `no-unsafe-html`; CSP; `suggestionsToChips` |
| Password exposure | Memory only, cleared at the points in §10; `autocomplete="new-password"`; never in a URL, log, metric, error report or storage; the page sends it only in the SB-2/SB-5 body over TLS | ADR 0011; `no-pii-logs` test; e2e asserts storage and URL are clean |
| Card data exposure | Stripe Elements iframe; only the payment-method token reaches our code and the BFF (PCI SAQ A scope) | `PaymentPort` |
| Open redirect / link injection | No `returnUrl`; `?plan=` only selects among SB-1 codes; every outbound URL comes from config, validated as exact `https` URLs at start-up | `readSignupOptions` |
| Third-party script compromise | Only two third-party origins, pinned in CSP; Stripe loaded only when paid is on; no npm copy of either (ADR 0010); scripts loaded through the TT policy with a fixed URL | §13.2 |
| Data in transit to telemetry | Same-origin `/otel`; redaction; no PII labels | §12 |
| Supply chain | Digest-pinned bases, uid 101, no source maps, Trivy, SBOM, SLSA provenance, Cosign, `npm audit` (inherited) | CI |

### 13.2 Content Security Policy for `signup.bcbpsolutions.com`

The platform CSP (`examples/cloudfront/csp.mjs`, web-shell's `csp.conf.example`) with these differences: **no Keycloak origin** (no sign-in, no sign-out form POST here); **Turnstile** added; **Stripe** added only in environments where paid sign-up is on.

```
default-src 'none';
script-src 'self' https://challenges.cloudflare.com [https://js.stripe.com];
style-src 'self';
img-src 'self' data:;
font-src 'self';
connect-src 'self' [https://api.stripe.com];
frame-src https://challenges.cloudflare.com [https://js.stripe.com https://hooks.stripe.com];
manifest-src 'self'; worker-src 'self'; base-uri 'none';
form-action 'self';
frame-ancestors 'none'; object-src 'none'; upgrade-insecure-requests;
require-trusted-types-for 'script';
trusted-types platform-sdk platform-webpack dompurify signup-third-party 'allow-duplicates';
report-uri /csp-report; report-to csp
```

Bracketed parts only with Stripe. Whether Turnstile's and Stripe's loader scripts run clean under `require-trusted-types-for 'script'` (they create iframes and may touch DOM sinks in our document) is **not yet proven** (§16 #7). The browser suite runs the production build under exactly this policy with Cloudflare's test site keys and Stripe test mode; any CSP or TT report fails the build. If a vendor script violates TT, the fallback for review is a report-only TT on this host, not a weaker policy on the app origin.

### 13.3 Loading third-party scripts

`infrastructure/captcha/turnstile.ts` creates one `<script>` whose `src` is the fixed `https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit` passed through a dedicated Trusted Types policy `signup-third-party` whose `createScriptURL` accepts **only** that URL (and `https://js.stripe.com/v3/` in `stripe.ts`) and throws otherwise. Scripts are loaded with `crossorigin="anonymous"`, no SRI (both vendors version in place and forbid pinning), once per page, and only after the first render (Turnstile) or after the user picks Subscribe now (Stripe).

## 14. Build, Image, Configuration and Release

### 14.1 Build

| Item | Value |
|---|---|
| Bundler | Rsbuild 2 with `pluginReact()` and `pluginPlatform({ role: 'shell' })` (proposed): it brings `ChunkIntegrityPlugin` (sha384 on the entry and every lazy chunk), the Trusted Types `platform-webpack` policy, `GlobalThisOnlyPlugin`, `crossOriginLoading: 'anonymous'`, hidden source maps and `/assets/` output. The federation container it also emits is unused (§16 #10) |
| Entry | `./src/app/bootstrap/index.ts` → `index.html` |
| `source.define` | `__ENVIRONMENT__` (fallback only), `__BUILD_VERSION__` |
| Inline | `inlineScripts: false`, `inlineStyles: false` (CSP) |
| Fonts | Self-hosted (`@fontsource-variable/inter`), `font-src 'self'` |
| Dev server | Port **5008** (`strictPort`; web-shell 5001, remotes 5002–5007), `hmr: false`, `liveReload: true`; `dev/mock-bff` serves `/api/v1/signup/`* with switchable scenarios (`MOCK_BFF_SCENARIO=slug-taken|provisioning|email-unavailable|rate-limited-ip|session-expired|failed|paid`), `/config/runtime.json` from `config/runtime.local.json`, and `/otel/*` → `204` |
| SDK | `SdkVersionPlugin` fails the build unless the installed SDK equals the preset's |
| Bundle budget | `npm run budget`, gzip -9. Start: entry 12 KB, all JS + CSS 230 KB, largest file 85 KB, CSS 60 KB; tighten 20% over the first measured build. A prospect's first paint matters: the form must be interactive without Turnstile having loaded |
| Scripts | `dev`, `dev:mock-bff`, `build` (`tsc` → `rsbuild build`), `test`, `test:unit`, `test:integration`, `test:e2e`, `test:coverage`, `test:ci`, `test:contract`, `contracts:check`, `contracts:pin`, `test:browser`, `test:smoke`, `lint`, `arch-lint`, `budget` (as `mfe-me`, without `remote-manifest-entry.mjs`) |

### 14.2 Image and hosting

Builder `node:26-bookworm@sha256:…` (`npm ci` with the `npm_token` BuildKit secret, `npm run build`, delete `*.map`); runtime `nginxinc/nginx-unprivileged:1.31-alpine@sha256:…`, `dist/` as uid 101, port 8080. `nginx/default.conf` is web-shell's (§10.1) with these changes: no `/remotes/` location; `~ ^/(api|otel|csp-report|config|assets)(/|$)` → 404 when absent (never `index.html`, so a mis-routed `/api/v1/signup` call fails loudly instead of returning the page); `Permissions-Policy` additionally `payment=(self "https://js.stripe.com")` when paid is on. CSP and HSTS come from CloudFront, or until then from the mounted `/etc/nginx/security.d/csp.conf` (§13.2) and `hsts.conf`.

### 14.3 Runtime configuration (`/config/runtime.json`)

Validated strictly by the SDK (platform LLD §12.1). The schema requires `auth.*`, `remotes.*` and `appUpdate.*` keys this page does not use; they are set to inert valid values (§16 #8). App options live in `flags` (strings, opaque to the SDK) and are validated by `readSignupOptions`:

| Key | Image default | Rule / use |
|---|---|---|
| `environment` | none (each deployment writes its own) | Identity |
| `api` | `/api`, 35000, `[]` | Templates `/v1/signup/…` |
| `telemetry` | `/otel`, 0.1, `info`, `sendSessionHeader: true` | |
| `auth.signInUrl` | `https://app.bcbpsolutions.com/login` | **Used**: A1.5, A1.7, footer |
| `auth.*` (others), `remotes.*`, `appUpdate.*` | Same values as web-shell's image defaults | Inert: required by the schema, never read |
| `i18n` | `en` / `["en"]` | |
| `flags["signup.appBaseUrl"]` | `https://app.bcbpsolutions.com` | Exact https origin; slug preview and the paid A1.5 link (`<appBaseUrl><workspacePathPrefix><slug>/`) |
| `flags["signup.paid.enabled"]` | `false` | Shows Subscribe now (also needs the key below) |
| `flags["signup.stripe.publishableKey"]` | unset | `pk_live_…` / `pk_test_…` only |
| `flags["signup.legal.termsUrl"]` | unset | Exact https URL; `{version}` replaced by `current_terms_version` if present. Unset → the terms checkbox has no link and a `warn` is logged at start-up (release blocker in prod, smoke `live` checks it) |
| `flags["signup.legal.privacyUrl"]`, `["signup.helpUrl"]` | unset | Hidden when unset (as web-shell §15 #1) |
| `flags["signup.prices"]` | unset | `code=label;code=label` static price copy per plan (until Billing) |
| `flags["signup.seats.max"]` | `500` | UI cap for the seats field (the BFF/Billing decide the real limit) |

### 14.4 CI and release

Copied from `mfe-me` (`ci.yml`, `release.yml`, `changelog-check.yml`): tests with the 95% gate and the domain gate (> 90% per file), build, lint `--max-warnings 0`, arch-lint, metrics check, typecheck, budget, `npm audit --omit=dev --audit-level=high`, Hadolint, Trivy, smoke against the image, the browser suite (gates `push`); on `main` GHCR branch and `sha-<short>` tags, Cosign keyless. Release on `vX.Y.Z`: image by digest with SBOM and SLSA provenance, Cosign, then semver tags and `latest`; GitHub Release with `dist` and checksums. **No manifest entry, no contract run against web-shell.** No deploy job: operators roll out the image with the environment's `runtime.json` and CSP.

**Compatibility.** Independent of web-shell's version: the two share no runtime. They share only URLs (`auth.signInUrl`, `/t/<slug>/`) and the BFF's contract. A BFF contract change is caught by `test/contract` against the vendored Swagger.

## 15. Testing

Stack as `mfe-me` §14: Rstest with `@rstest/coverage-istanbul`, happy-dom 21, Testing Library, `createTestPlatform`, `mockApi`, `mockProblem`, axe-core, Playwright. Gate: 95% statements, branches, functions and lines; every `src/domain/` file above 90%.

| Suite | Covers |
|---|---|
| `test/unit/domain` | Every rule both ways (company, slug incl. derivation edge cases: diacritics, emoji, leading/trailing hyphens, 30-char cut, reserved hint; email; password checklist with 2/3/4 classes, length bounds, equals-email; seats; plan from query); the **machine**: every transition in §6.4, the invariants, unknown codes → `tryAgain` |
| `test/unit/infrastructure` | Mappers (snake ⇄ camel); `problem.ts` (every row of §11, case-insensitive codes, extension members, `Retry-After` header vs `retry_after_seconds`); `signupBff.ts` sends `X-CSRF-Token` on every `POST` and never on `GET`; options validation; Turnstile and Stripe adapters against fake globals (script URL through the TT policy only, `reset` after each token, one load per page); `no-pii-logs` |
| `test/unit/features`, `pages`, `a11y` | Every state's screen; focus management; error summary; live region; axe over every state (loaded, errors, each outcome, paid on/off) |
| `test/unit/architecture`, `sdk`, `i18n`, `metrics` | Layer rules, folder mapping (ADR 0007), SDK subpath rules, host-only functions only in `app/bootstrap`, catalogue checks, metric inventory |
| `test/integration` | `bootstrap.test.tsx`: the start-up order of §7.1 with recording fakes, fatal paths, no `/auth`/`/mfe` call |
| `test/e2e` | The whole page against the mock BFF (Swagger-shaped, failures injectable) and fake CAPTCHA/payment: trial `201`; trial `202` → 3 polls → completed; `SLUG_TAKEN` → chip → `201`; `SLUG_TAKEN` → typed slug → `INVALID_STATE` → SB-2 re-sent with a new CAPTCHA token; 5 slug attempts → A1.6; `EMAIL_UNAVAILABLE` and `TRIAL_NOT_ELIGIBLE` render **identical** DOM; `details_changed`; `429` `ip` and `email` with countdown; `503` then success with the same `signup_id` and a new token; `CAPTCHA_FAILED`; session expired while on the form → refresh keeps every field (§7.7); SB-3 `failed` → A1.6 copy; stale terms; `?plan=pro` and an unknown plan; paid off → no Subscribe now; paid on → seats + card → `201` → Sign in link; SB-5 `404` → back to trial. After each flow: storage empty, URL without query secrets, password field empty and no password in any recorded request except the one SB-2/SB-5 body |
| `test/contract` | `signupBff.ts` through the real SDK client with a stubbed `fetch`, against a **vendored, SHA-256-pinned** copy of the bff-signup Swagger (`contracts:check`, `contracts:pin` carried over): every request exists with a valid body and no unknown field; every fixture is a valid answer; the `401` path surfaces a `ProblemError` with no identity provider (§16 #9); tripwires for §16 #1 (slug in completed answers), #5 (reserved words in `slug_rules`) and #20 (`email_verification_sent`) so a Swagger change that closes one fails loudly. **Limits tripwire:** the BFF's field limits (SB-1 rules and the BFF Swagger) must stay within RP-1/RP-2/I-1's in the vendored, SHA-256-pinned `iam-realm-provisioner.yaml` and `iam-org-membership.yaml` (slug ≤ 63, names ≤ 256, email ≤ 254, terms version ≤ 32, plan enum) — a page that accepts what IAM refuses fails the build |
| `test/browser` | Chromium, Firefox, WebKit over HTTPS with the **sign-up CSP of §13.2 and Trusted Types enforced**: Turnstile with Cloudflare's test site keys (always-pass, always-fail, forced interactive), Stripe in test mode when paid is on; no CSP or TT report; full keyboard-only trial flow; WCAG 2.1 A/AA with colour contrast in light and dark; no sideways scroll at 360 px; the form usable before Turnstile loads; a blocked Turnstile script shows the §7.3 message |
| `test/smoke` | GET-only. `image` mode: SPA rule, `/api/*` → 404 from nginx (never `index.html`), Cache-Control, entry integrity, no maps, `/healthz`. `live` mode: CloudFront's CSP equals §13.2 for the environment, HSTS, `GET /api/v1/signup/session` answers `200` with `Set-Cookie: sbff_sid` (`HttpOnly`, `Secure`, `SameSite=Strict`) and `Cache-Control: no-store`, the terms URL is configured in `prod` |

## 16. Open Items

| #   | Item                                                                                                                                                                                                                                                                                                                                                      | Owner                          | Blocks                    |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ | ------------------------- |
| 1   | **Slug in the completed answer** (SDK design §D6 G, unchanged): SB-2/SB-4 `201` and SB-3 `completed` should return the workspace `slug`. Until then the page uses the slug it last sent (§7.4), which is right unless the BFF ever rewrites it                                                                                                            | bff-signup                     | Paid A1.5 link certainty  |
| 2   | **IAM-FE-Q16:** resend the verification email; and for trials, whether A1.5 may link straight to `/t/<slug>/` (the user would then sign in before verifying)                                                                                                                                                                                              | IAM / bff-signup               | A1.5 "Didn't get it?"     |
| 3   | **SB-1 with a live** `sbff_sid` **cookie:** does it resume the same `signup_id` (so a reload during A1.2/A1.3 can resume by polling SB-3) or start a new one? And what happens to a second tab?                                                                                                                                                           | bff-signup                     | §7.8 reload behaviour     |
| 4   | **Vendored bff-signup Swagger** for `test/contract` (not in `xpertpms/docs`), and the payment-declined `errorCode` for SB-5. The BFF LLD §17 still shows the old `{error, details}` envelope; update it to RFC 9457                                                                                                                                       | bff-signup                     | Contract tests; §7.6      |
| 5   | **Reserved slugs** are server-configurable but not in SB-1 `slug_rules`. Ask the BFF to return them; until then the page uses the spec's list as a hint only                                                                                                                                                                                              | bff-signup                     | —                         |
| 6   | **IAM-FE-Q17:** password classes 3 of 4 (BFF) vs all four (HLD §11.4). The page shows SB-1's `require_classes`, so it follows whatever the BFF decides                                                                                                                                                                                                    | IAM                            | —                         |
| 7   | **CSP + Trusted Types with Turnstile (and Stripe):** prove in the browser suite; agree the sign-up host CSP (§13.2) with platform deployment                                                                                                                                                                                                              | Platform deployment, this repo | Signoff condition 4       |
| 8   | **SDK** `runtime.json` **for an anonymous host page:** `auth.idleTimeoutMs`, `auth.redirectPath`, `remotes.`*, `appUpdate.pollIntervalMs` are required though unused. Ask platform-reactcommon to make `auth`/`remotes`/`appUpdate` optional for hosts without sign-in (or document inert values)                                                         | platform-reactcommon           | — (interim: inert values) |
| 9   | `ApiClient` **without an identity provider:** confirm a `401` surfaces as `ProblemError` and `onUnauthorized` is not required                                                                                                                                                                                                                             | platform-reactcommon           | §7.7                      |
| 10  | **Preset role for a standalone app:** `role: 'shell'` emits an unused federation container. Ask for `role: 'app'` (CSP-safe output and chunk integrity without federation)                                                                                                                                                                                | platform-reactcommon           | — (interim: `shell`)      |
| 11  | **Consent on a public page:** essential-only means traces/metrics may not export; product decides whether anonymous funnel metrics need consent, and whether a consent manager (and marketing attribution) is wanted                                                                                                                                      | Product / legal, platform      | §12 metrics in prod       |
| 12  | **Prices:** Billing does not exist; static copy from `signup.prices` until it does. Who owns the copy (growth) and its currency/locale                                                                                                                                                                                                                    | Product / growth               | A1.1 price line           |
| 13  | **Edge for** `signup.bcbpsolutions.com`**:** path routing (§4.1), `/otel` and `/csp-report` on this host, WAF rules, CloudFront distribution; until then ingress + mounted CSP                                                                                                                                                                            | Platform deployment            | First environment         |
| 14  | **Telemetry identity:** domain `iam` + service `signup` (A1 is an IAM-spec screen, like `mfe-me`'s `iam`) vs `bff` (the BFF's domain). Check `signup` does not collide with the BFF's own service name in the registry                                                                                                                                    | Observability governance       | Metric names              |
| 15  | **Legal links** (Terms with version, Privacy, Help): official URLs, as web-shell §15 #1                                                                                                                                                                                                                                                                   | Product / legal                | Prod release              |
| 16  | **Design system:** interim Aura copy (ADR 0003); marketing brand alignment for a public page                                                                                                                                                                                                                                                              | Design                         | —                         |
| 17  | **IAM-FE-Q15 ownership** (signoff condition 1)                                                                                                                                                                                                                                                                                                            | Product / growth               | Signoff                   |
| 18  | **Downstream gaps the new owner meets after this app** (not fixed here, listed so support recognises them): G-3 first sign-in before membership exists ("workspace being set up", web-shell retries 6/12/24 s); G-13 owner profile missing ("Unknown user", `mfe-me` fallback); A4 MFA set-up route not built in web-shell                                | IAM, web-shell                 | —                         |
| 19  | **Orphaned-sign-up reap vs the I-1 backstop:** Token Service documents a Realm Provisioner reap for sign-ups whose tenant never reaches O&M; O&M documents a backstop that completes I-1 from RP's event. Which wins, after how long? If the reap can delete a realm user whose verification email is already out, A1.6's "you can still use it" is wrong | IAM (Realm Provisioner, O&M)   | A1.6 `failed` copy        |
| 20  | `email_verification_sent`**:** RP-1 returns it and the email is best-effort; ask the BFF to pass it through in SB-2 `201` and SB-3 `completed` so A1.5 can show its `false` variant (§8.2). Until then the page assumes `true`                                                                                                                            | bff-signup                     | A1.5 variant              |
| 21  | **Plan codes:** I-1 accepts only `starter`, `pro`, `enterprise`; SB-1 `plans[]` should never offer another. Pricing-page links must use these codes                                                                                                                                                                                                       | bff-signup, growth             | `?plan=` links            |
| 22  | **Terms record notice:** RP-1/RP-2 record IP address and user agent with the acceptance. Legal confirms the small print under the checkbox (§8.1) and the privacy-notice wording                                                                                                                                                                          | Legal                          | A1.1 copy                 |
