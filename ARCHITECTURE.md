# Architecture

The sign-up page (screen A1) is a standalone React single-page app on `https://signup.bcbpsolutions.com/`. It is its own host page: it runs the platform SDK's start-up itself (Trusted Types, runtime config, telemetry, i18n), has no signed-in user, and talks to exactly one backend, the Signup BFF, same origin, with a cookie session (`sbff_sid`) and an `X-CSRF-Token` header. The LLD (`docs/lld/mfe-signup-lld.md`) is the design; this file is the map.

```
src/
  app/            composition root: bootstrap (the only module that calls the SDK's host-only functions), providers, routes, layout
  presentation/   pages, components, feature hooks: render the machine's state, call use cases through ports
  application/    use cases and ports (no React, no SDK runtime, no browser)
  domain/         entities, rules, the A1 state machine, vocabularies (pure TypeScript)
  infrastructure/ BFF adapter, problem classifier, Turnstile, Stripe, browser, telemetry, runtime options, catalogue
  shared/         constants and hooks
```

`npm run arch-lint` (dependency-cruiser) and `test/unit/architecture/layers.test.ts` enforce who may import whom (LLD §3.1); an ESLint rule keeps the SDK's host-only functions inside `app/bootstrap`.

## The flow is one state machine

`domain/machine/signupMachine.ts` is a pure reducer, `(state, event) → state`. Screens render a state and decide nothing. `useSignupFlow` starts the one call a state calls for (once per entry), and feeds the classified answer back as an event. One route, no per-state URLs, so Back and Reload can never land in a state the BFF does not know (ADR 0009).

```
loading → form → submitting → done | provisioning | chooseSlug | emailUnavailable | changedDetails | wait | startAgain | tryAgain
provisioning → done | chooseSlug | startAgain          (SB-3 polling, never faster than poll_after_ms)
chooseSlug → choosingSlug → done | provisioning | chooseSlug | submitting (SB-2 again)
submitting → confirmingPayment → submitting            (3-D Secure, paid only)
```

## What the page promises the BFF

SB-1 before any POST; the CSRF token on every POST and never on a GET; a fresh single-use CAPTCHA token for every SB-2/SB-5; never more than one POST in flight; a POST is never retried by the client; SB-3 no faster than `poll_after_ms`; at most five SB-4 attempts; no identity headers (the calls use `auth: false`).

## Things worth knowing

- **Password:** memory only, cleared at the points in LLD §10 (pinned by the machine tests), never logged, stored, or put in a URL (an end-to-end test and the browser suite look).
- **Anti-enumeration:** `EMAIL_UNAVAILABLE` and `TRIAL_NOT_ELIGIBLE` are one outcome, one screen and one metric label; a test compares the two DOMs.
- **Third parties:** Turnstile always, Stripe only when paid sign-up is on and a key is configured. Both load only through their adapters, only after first render / only when the card element mounts, through the `signup-third-party` Trusted Types policy from two fixed URLs. The CSP (`nginx/security.d`) is this host's own, wider than the app's by exactly those origins.
- **Contract:** `docs/api/` holds the pinned Swagger files (SHA-256 in `PIN.json`). Contract tests run the real adapter and SDK client against them and have tripwires for the gaps the LLD lists and for the field limits IAM accepts. The Swagger does not declare the problem extension members the page reads; `docs/lld-deviations.md` #15.
- **Mock BFF:** `dev/mock-bff/handler.ts` is Swagger-shaped (a test checks every scenario against the Swagger) and backs the end-to-end tests, the browser suite and `npm run dev:mock-bff`.

## Tests

| Suite | Looks at |
|---|---|
| `test/unit` | domain rules and machine, classifier, mappers, adapters, options, metrics, catalogue, accessibility (axe), screens |
| `test/integration` | the start-up order of LLD §7.1 with a recording fake for every SDK subpath |
| `test/contract` | the adapter and the mock BFF against the pinned Swagger |
| `test/e2e` | the whole page over a fake network: trial, paid, 3-D Secure, slug conflicts, every refusal, polling failures |
| `test/browser` | the production build in real browsers under the sign-up CSP and Trusted Types |
| `test/smoke` | a served image or deployment, GET only |

Coverage gate: 95% on all four metrics, every `src/domain` file above 90%.
