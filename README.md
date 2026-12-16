# mfe-signup

Sign-up web app for the Tender Management SaaS platform: free-trial and paid workspace creation with plan selection, workspace address, CAPTCHA and email verification. Built on the Signup BFF, outside the web-shell: it is its own host page on `signup.bcbpsolutions.com`.

The design is `docs/lld/mfe-signup-lld.md`. Where the BFF Swagger and the LLD disagree, the Swagger won; every such decision is in `docs/lld-deviations.md`. `ARCHITECTURE.md` is the short tour.

## Run it

```bash
export NODE_AUTH_TOKEN=<token with read:packages>   # the @bcbp-solutions-fzc-llc packages come from GitHub Packages
npm ci
npm run dev:mock-bff        # port 5009: a Swagger-shaped stand-in for bff-signup (MOCK_BFF_SCENARIO=slug-taken|provisioning|email-unavailable|rate-limited-ip|session-expired|failed|paid|paid-3ds|…)
npm run dev                 # port 5008, proxies /api to the mock
```

Turnstile loads from Cloudflare, so a developer machine needs the internet, or the browser suite's stand-in (below).

## Check it

| Command | What it runs |
|---|---|
| `npm run lint`, `npm run arch-lint`, `npm run build` | ESLint (zero warnings), the layer rules, `tsc` and the production build |
| `npm test`, `npm run test:ci` | Unit, integration, contract and end-to-end tests; the 95% gate and the per-file domain gate |
| `npm run test:contract`, `npm run contracts:check` | The adapter against the pinned Swagger; the pins |
| `npm run test:browser` | Chromium, Firefox and WebKit against the production build under the sign-up CSP with Trusted Types (`npx playwright install` first) |
| `npm run test:smoke` | GET-only checks of a served image or deployment (`test/smoke/README.md`) |
| `npm run budget` | The bundle budget |

## Configure it

Each environment mounts its own `/config/runtime.json` over the image's default, and mounts `nginx/security.d/csp.paid.conf.example` over `csp.conf` where paid sign-up is on. The options are in LLD §14.3.
