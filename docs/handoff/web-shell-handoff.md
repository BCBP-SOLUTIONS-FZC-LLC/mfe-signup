# Handoff to web-shell: open items from the `mfe-signup` LLD

| | |
|---|---|
| From | `mfe-signup` (frontend platform team), LLD `0.1.1` §2.2, §2.4, §16 #1, #2, #18, implementation of 2026-11-28 |
| To | `web-shell` (sign-in A2, session screens, A4 MFA set-up, the `app.bcbpsolutions.com` entry points) |
| Read | `web-shell` `docs/lld/web-shell-lld.md`, `src/app/bootstrap/bootstrap.tsx`, `public/config/runtime.json`, `nginx/` |
| Blocks | Nothing in the sign-up page. Items 1 and 2 decide what two links on it point to; items 3 to 5 decide how smooth the owner's first sign-in is |

## How the two apps relate

`mfe-signup` is **not a remote** and shares no runtime with web-shell. It is a separate page on `https://signup.bcbpsolutions.com/` (the BFF's cookie is `SameSite=Strict` on that host, so it cannot live on the app origin). The two meet only through **URLs**:

| From → to | What crosses | Where in the sign-up app |
|---|---|---|
| Sign-up → web-shell, trial | "Go to sign in" → `auth.signInUrl`. The verification email (sent by Keycloak) links to `https://app.bcbpsolutions.com/t/<slug>/` | `DonePanel`, `EmailUnavailablePanel`, footer |
| Sign-up → web-shell, paid | "Sign in" → `<appBaseUrl>/t/<slug>/` (no email is sent at creation) | `DonePanel` (paid) |
| Sign-up → web-shell, existing owner | "Already have a workspace? Sign in" → `auth.signInUrl` | `SignupLayout` footer, A1.7 |
| Marketing / web-shell → sign-up | `https://signup.bcbpsolutions.com/?plan=<starter|pro|enterprise>` and `?mode=paid` | `src/infrastructure/browser/browser.ts` |

The sign-up app writes no cookie, storage or cache that web-shell reads. It runs **no contract test against web-shell**, and web-shell needs none against it: the only coupling is the URL shapes above. Please treat them as a contract and tell us before changing them.

## Items for web-shell

### 1. What `auth.signInUrl` should be, and where it lands (needs an answer)

**What we did.** LLD §14.3 gives the image default as `https://app.bcbpsolutions.com/login`, and our `public/config/runtime.json` ships that. We could not find a `/login` route in web-shell: web-shell shows its sign-in page (A2) to an anonymous visitor on **any** path (the nginx SPA rule serves `index.html`, then bootstrap finds no session and asks for the email or workspace), and web-shell's own `public/config/runtime.json` sets no `auth.signInUrl` (that key exists, from SDK alpha.5, for standalone remotes).

**Questions.**
1. Which URL do you want published as the entry link: `https://app.bcbpsolutions.com/`, `/login`, or something else? `/login` works today only because every path shows A2, and it is not a route you own.
2. After sign-in from that URL, where does the user land? We need a sensible answer for a prospect who is **not** on a workspace path (an existing owner who clicked "Sign in" from the sign-up footer).
3. SDK `slugFromPath` / `chooseWorkspace` read the workspace from the path (`auth.workspacePathPrefix`, `/t/`). Is a path with no slug handled by asking for the email (as in a plain visit), and is a returning owner's cached workspace used?

**Interim.** `/login` as the default; each environment overrides `auth.signInUrl` in its mounted `runtime.json`. The page only requires an `https` URL (validated at start-up; a missing or non-https value is fatal).

**Acceptance.** A named URL we put in the image default and in the deployment docs.

### 2. The paid hand-off: `<appBaseUrl>/t/<slug>/` and the slug (LLD §16 #1)

After a paid sign-up, A1.5 says "Your workspace is ready" with a **Sign in** button to `https://app.bcbpsolutions.com/t/<slug>/`. For that to work:

- web-shell must resolve `<slug>` for a **dedicated paid realm** (`tenant-<slug>`, `auth.paidRealmPrefix`) as well as a trial one, including via PUB-1 (`GET /public/tenants/resolve`) for a brand-new workspace.
- The slug in the link is the one **the page last sent and the BFF accepted** (the BFF's answers do not yet return it: `bff-signup` is asked to, §16 #1). If the BFF ever rewrote a slug, the link would point at the wrong workspace. Until then there is a wrong-workspace risk of exactly one kind, and web-shell's `isWrongWorkspace` check is the safety net.
- No creation-time email is sent for paid (RP-D19), so this link is the owner's only prompt.

**Ask.** Confirm `/t/<slug>/` works for a paid workspace that was created seconds ago (see item 3), and that a wrong slug lands on "workspace not found" (A2) rather than another tenant's sign-in.

### 3. First sign-in right after sign-up: "workspace being set up" (G-3)

**Today (LLD §6.5, §16 #18).** The owner can sign in before IAM has finished creating the membership (the I-1 backstop, or a slow RP), and web-shell shows "workspace being set up", retrying the session context at 6, 12 and 24 seconds.

**Why we raise it.** The sign-up page's own SB-3 polling can run for up to **15 minutes** before it reports `failed`, and it tells the prospect "you can close this page, we'll email you when your workspace is ready" after 60 s. Someone who follows that advice and returns from the email may meet the web-shell retry window (about 42 s in total) and then a dead end if provisioning is still running. Whether that is acceptable depends on how long the backstop really takes, which is an open IAM question (`docs/handoff/iam-handoff.md` §1).

**Questions.**
1. After the last retry, what does the owner see, and can it offer "Try again" without a full sign-in?
2. Can the retry window be longer, or user-driven, for a workspace that is known to be new (for example when the sign-in came from a `/t/<slug>/` link right after sign-up)?
3. What is the exact wording, so support can recognise it? (The sign-up page lists G-3 in its runbook text.)

**Interim.** None on our side. We deliberately promise only "open the email, then sign in".

### 4. A4: mandatory MFA set-up is not built (LLD §16 #18)

The owner's first sign-in must enrol MFA (Keycloak, A3), and the A4 route in web-shell is not built. The sign-up page says nothing about MFA. **Ask:** an owner and a date for A4, and confirmation that until it exists a new owner can still reach the dashboard (or what they see), so we do not send prospects into a dead end. If A4 is not coming soon, product may want a line on A1.5 ("you will be asked to set up two-step sign-in").

### 5. A2 is the natural place to link to sign-up (new)

web-shell's sign-in page is where an owner who has no workspace ends up. There is no link from A2 to sign-up in the spec we read.

**Ask.** Decide whether A2 gets a "Start a free trial" link to `https://signup.bcbpsolutions.com/` (optionally `?plan=`). If yes, we need the URL to be a runtime flag in web-shell (we will not hard-code another host in our docs), and the plan codes are fixed: `starter`, `pro`, `enterprise` (an unknown `?plan=` is ignored silently; an unknown `?mode=paid` is ignored unless paid sign-up is on).

### 6. G-13: the owner's profile may be missing (for support)

The owner's profile can be missing right after sign-up ("Unknown user", with the `mfe-me` fallback). That is IAM's and `mfe-me`'s, but the owner sees it in web-shell first. **Ask:** confirm web-shell's header tolerates it, so the first screen after sign-in is not an error.

## Things web-shell does not need to do

- **No change to remotes, manifest or `/auth`** for this app. It is never loaded by web-shell, has no manifest entry, and has no federation container (the build emits none).
- **No CORS or cookie change.** The sign-up page never calls the app origin; the BFF is on `signup.bcbpsolutions.com`.
- **CSP.** The sign-up host has its own CSP (`nginx/security.d/csp.conf`), the same mounting pattern as web-shell's `hosting-without-cloudfront.md` and `security.d/csp.conf.example`, but with Turnstile (and Stripe when paid is on) and **no Keycloak origin**, because there is no sign-in on that host. Nothing to copy back.

## Conventions we copied from web-shell (please keep stable)

`nginx` SPA rule and pass-through prefixes (`/api`, `/otel`, `/csp-report`, `/config`), `security-headers.conf` / `document-headers.conf` split, `/healthz`, the image layout (`nginxinc/nginx-unprivileged`, uid 101, port 8080), `/config/runtime.json` mounted per environment, and the CI/release pipeline from `mfe-me`. If web-shell changes one of these for the platform, the sign-up image should follow.

## Where each item lives in the sign-up repo

| Item | LLD | Files |
|---|---|---|
| 1 | §2.4, §14.3 | `public/config/runtime.json`, `config/runtime.local.json`, `src/infrastructure/configuration/options.ts` |
| 2 | §2.4, §7.6, §16 #1 | `src/presentation/pages/done/DonePanel.tsx`, `src/application/ports/links.ts` |
| 3, 4, 6 | §6.5, §16 #18 | none: after this app; the A1.3 copy is `locales/en/progress.json` |
| 5 | §2.4 | none yet; the inbound URL is read in `src/infrastructure/browser/browser.ts` |

## Contact and tracking

Owner of the sign-up side: the frontend platform team (LLD signoff condition 1, ownership IAM-FE-Q15, is still open). Item 1 is the one we need first, because it fixes the production default for `auth.signInUrl`. Please answer on the LLD's open-items table (§16 #2, #18) so the rows can be closed; items 1, 2 and 5 have no row of their own yet.
