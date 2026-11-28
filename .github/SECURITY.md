# Security Policy

## Supported Versions

| Version | Supported |
|---------|-----------|
| 1.x     | ✅ Active |

Older major versions are not patched. Deploy the latest 1.x image.

## Reporting a Vulnerability

**Do not open a public GitHub issue for security vulnerabilities.**

Email: vijay@bcbpsolutions.com
Subject: `[mfe-signup] Security vulnerability`

Include in your report:
- Description of the vulnerability and the affected component (account UI, session handling, Module Federation expose, static hosting)
- Steps to reproduce
- Potential impact (token leakage, XSS, open redirect, untrusted remote load, privilege escalation)
- Suggested fix or patch (if any)

### Response timeline

| Step | Target |
|------|--------|
| Initial acknowledgement | 48 hours |
| Severity assessment | 5 business days |
| Patch release (critical/high) | 14 days |
| Public disclosure | After patch ships |

We follow responsible disclosure. Reporters will be credited in release notes unless anonymity is requested.

## Scope

Areas of particular sensitivity in this app:

- **Sign-in origin** — `auth.signInUrl` in the environment's `/config/runtime.json` is where the sign-up page sends a prospect to sign in (validated at start-up as an `https` URL). Nothing environment-specific is compiled in.
- **Third-party scripts** — Cloudflare Turnstile always, Stripe only where paid sign-up is on. They run in this page's origin, are loaded only through the `signup-third-party` Trusted Types policy from two fixed URLs, and are the only reason this host's CSP differs from the app's.
- **Password handling** — the password is held in memory only, never logged, stored or put in a URL, and is sent once, in the sign-up request body over TLS.
- **Anti-enumeration** — `EMAIL_UNAVAILABLE` and `TRIAL_NOT_ELIGIBLE` must stay indistinguishable (one screen, one metric label).
- **Build-time configuration** — `PUBLIC_*` values are compiled into the static bundle and are public in the browser.
