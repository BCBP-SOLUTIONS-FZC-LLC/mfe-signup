# Changelog

All notable changes to this app are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html) as [VERSIONING.md](VERSIONING.md) applies it.

- Each Git tag `vX.Y.Z` has a dated `## [X.Y.Z] - YYYY-MM-DD` section; `release.yml` refuses a tag without one.
- `package.json` `version` matches the latest section.
- A pull request that changes `src/`, dependencies, the `Dockerfile`, `nginx/`, `rsbuild.config.ts` or `index.html` adds a line under `[Unreleased]`.

## [Unreleased]

### Changed - 2026-12-18 - flat violet button, in the same look as the shell

- The "Start a free trial" button is flat `#8558ec` *(was a pink-to-violet gradient)*: `#8b5cf6` gives white 12px text 4.23:1, under the 4.5:1 AA needs, and axe cannot measure a gradient; `#8558ec` is the same colour 4% darker, at 4.56:1.
- `tailwind.config.js` is the same file as in every other app (synced from web-shell). The page keeps its own tokens and daisyUI: it runs on its own origin and cannot read the shell's CSS.

### Changed (2026-11-30)

- **Sign-in page look:** the brand logo and BCBP / SOLUTIONS logotype on top, the sign-in page's theme (white panel, grey capital labels, pink focus ring, gradient button, purple links; one light theme), and the password's show/hide control is an eye icon inside the box. Image budget raised from 45 to 95 KB for the 42 KB logo (copied from web-shell).
- **Framed by the sign-in page:** the page can be shown in the sign-in page's panel (frame-ancestors for the app origin; docs/lld-deviations.md #21).

### Added (2026-11-28)

- Scaffold from `mfe-me` (LLD §1.2 step 1): the six layers, preset, lint and architecture rules, Rstest, image, CI. The app is its own host page: no federation container, no manifest entry, no sign-in.
- Plumbing (step 2): ports, the RFC 9457 problem classifier, `readSignupOptions`, the `iam_signup_*` metrics (20 failure reasons: the LLD's 18 plus the paid flow's two), the `signup` message catalogue.
- Domain (step 3): entities, rules, and the A1 state machine as one pure reducer, with both-path tests over the whole transition table.
- Adapters (step 4): the Signup BFF adapter, mappers, the Swagger-shaped mock BFF (`dev:mock-bff`), the BFF Swagger and the two IAM Swagger files it is checked against vendored and pinned (`contracts:check`, `contracts:pin`), contract tests with tripwires for the known gaps and the IAM limits.
- Screens (step 5): A1.1 to A1.10, the Turnstile adapter, the flow hook, end-to-end and accessibility tests.
- Subscribe now (step 6), behind `signup.paid.enabled`: the Stripe adapter, seats, 3-D Secure, the paid A1.5. Stripe's script is never loaded when paid sign-up is off.
- Hardening (step 7): the sign-up CSP in the image (`nginx/security.d`), image smoke suite, browser suite under the CSP with Trusted Types enforced (contrast with a light and a dark browser preference, keyboard-only, 360 px), bundle budget, `ARCHITECTURE.md`, ADRs, the deviations log (`docs/lld-deviations.md`).
