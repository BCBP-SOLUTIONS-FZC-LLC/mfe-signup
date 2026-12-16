# Runbook: the sign-up page could not start

**Symptom:** prospects see "Sign-up is unavailable right now. Please try again later." Logs carry `error 'the sign-up page could not start'` (alert: more than 5 in 5 minutes).

1. **Runtime config.** `GET /config/runtime.json` on the host. Is it JSON (not the page), valid for the SDK (`auth.*`, `remotes.*`, `appUpdate.*` keys are required even though unused), and is `auth.signInUrl` an `https` URL? The log's `error` names the field.
2. **Options.** `signup.appBaseUrl` must be an exact `https` origin. A wrong optional option only logs a `warn` (`sign-up option ignored`); a missing terms URL logs `terms URL is not configured` (a release blocker in `prod`).
3. **CSP and Trusted Types.** A `/csp-report` spike after a deploy means the edge CSP differs from `nginx/security.d/csp.conf` (LLD §13.2). The page cannot start under a CSP that blocks its own scripts.
4. **Edge routing.** `/assets/*` must reach the image; a 404 or HTML answer for an entry script is a routing fault.
5. **Smoke.** `SMOKE_BASE_URL=https://signup.bcbpsolutions.com SMOKE_MODE=live npm run test:smoke`.

If only the form works but submitting fails with "We couldn't load the security check", Turnstile is blocked: check the CSP's `script-src` and `frame-src` for `https://challenges.cloudflare.com` (`iam_signup_failures_total{reason="captcha_unavailable"}`).
