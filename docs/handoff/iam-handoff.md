# Handoff to IAM: open items from the `mfe-signup` LLD

| | |
|---|---|
| From | `mfe-signup` (frontend platform team), LLD `0.1.1` §16, implementation of 2026-11-28 |
| To | IAM: Org & Membership (O&M), Realm Provisioner (RP), Token Service, and whoever owns the screen spec (`iam-product-screen-spec.md`) |
| Swagger read | `xpertpms/docs/IAM_swagger`: `iam-realm-provisioner.yaml` (SHA-256 `b673751d…`), `iam-org-membership.yaml` (`aca5fb1f…`), `iam-token-service.yaml`; the first two are vendored and pinned in `docs/api/PIN.json` |
| Blocks | One item changes shipped copy (§1). The rest do not block a first release; each has an interim in the page |

## How the page uses IAM

The browser never calls IAM. The Signup BFF (`bff-signup`) does, on the page's behalf: O&M CR-4 `POST /internal/trial-eligibility`, PUB-1 slug pre-check, RP-1 `POST /tenants/provision-trial` (or RP-2 `provision-direct` for paid), then O&M I-1 `POST /internal/tenants`. The page only shows what the BFF answers. So the items below are about IAM behaviour the page's copy and flows depend on, not about calls the page makes.

## Items for IAM

### 1. Orphaned-sign-up reap vs the I-1 backstop (LLD §16 #19): needs an answer, affects shipped copy

**Two documented behaviours that can contradict each other.**

- **O&M** (`iam-org-membership.yaml`, I-1): if the BFF never completes `POST /internal/tenants`, *"the TenantIdentityProvisioned consumer runs it from RP's event (signup provisioning backstop)"*. So a sign-up whose BFF call failed is **completed later** by IAM.
- **Token Service** (`iam-token-service.yaml`, platform-automation revoke): the call exists *"for the Realm Provisioner's orphaned-signup-reap, whose tenant never reaches O&M and so never gets a purge"*. So RP **reaps** sign-ups whose tenant never reaches O&M.

**Why the page cares.** When SB-3 ends in `failed` (provisioning > 15 minutes), the page tells the prospect (A1.6): *"If you received a verification email, you can still use it."* That is only true if the backstop wins. If the reap runs first, the prospect can verify an email for a workspace that is then deleted, and the sentence is wrong. We also rely on the backstop in two other places: SB-3 `provisioning` for long periods is normal, and the first sign-in can briefly show "workspace being set up" (web-shell G-3).

**Questions.**
1. Which runs first for a sign-up where RP-1 succeeded and I-1 did not complete: the `TenantIdentityProvisioned` backstop, or the reap? After how long does each act?
2. Is a reap ever applied to a realm user whose verification email was already sent?
3. Is "a tenant that never reaches O&M" by definition one the backstop could not create (so the two never meet), or can they race?

**Interim.** The A1.6 `failed` copy stays as the spec writes it. If the answer is "the reap can win", the sentence changes to a neutral "Start again" with no promise about the email: one catalogue key (`outcomes.startAgain.failed`), no code change.

**Acceptance.** A written order and timing from RP and O&M, or a decision on the copy.

### 2. Verification email: resend, and whether A1.5 may link to the workspace (IAM-FE-Q16, LLD §16 #2)

**Today.** After a trial sign-up the page shows "Check your email" with no resend button and a secondary "Go to sign in" (`auth.signInUrl`). RP-1 sends the verification email best effort and returns `email_verification_sent` (boolean), which the page already uses: `false` shows "Your workspace is being created … Go to sign in with {email}, you'll be asked to verify then."

**Questions.**
1. Will there be a **resend verification email** call the BFF can offer? The page has no button until one exists.
2. For trials, may A1.5 link straight to `https://app.bcbpsolutions.com/t/<slug>/`? The prospect would then sign in **before** verifying. Is that acceptable (Keycloak enforces verification at sign-in), or must the first visit come from the email link?
3. RP-2 (paid) sends **no** creation-time email (RP-D19). Confirm paid owners verify at first sign-in; the paid A1.5 says only "Sign in".

**Interim.** No resend; the help text is "Didn't get it? Check spam, or wait a few minutes."

### 3. Password policy: three of four classes or all four (IAM-FE-Q17, LLD §16 #6)

**What the page does.** It reads the policy from SB-1 (`password_policy`: `min_length` 12, `max_length` 128, `require_classes` 3, `not_email` true) and never hard-codes it, so it follows whatever the BFF decides. The HLD §11.4 says all four classes.

**Ask.** Confirm which is the rule, so the BFF returns it and the checklist wording ("At least {n} of: upper-case, lower-case, number, symbol") is right.

**Related, please confirm.** What counts as a "symbol"? The BFF's definition is not in SB-1. The page is deliberately stricter: not a letter, digit or space. If a space or a non-Latin character counts as a symbol for the BFF, the page refuses a password the BFF would accept.

### 4. Plan codes (LLD §16 #21)

I-1 accepts `plan` ∈ `starter`, `pro`, `enterprise` (`422 invalid_plan`), and the BFF's `domain.Plan` enum is the same three. A contract test fails if the two enums ever differ, and if SB-1's plan list contains a code outside it. **Ask:** tell us (and growth, whose pricing links use `?plan=<code>`) before any plan code is added or renamed.

Also note, for support: I-1 creates every tenant **trial-shaped regardless of plan**, including a paid sign-up (RP-2). If that is not intended for paid, it is an IAM question.

### 5. Limits: the page must stay inside what IAM accepts (LLD §6.5, §15)

The page and the BFF are narrower than IAM. A contract test (`test/contract/pin.test.ts`) fails if that ever stops being true against the pinned Swagger:

| Field | Page / BFF | RP-1 / RP-2 |
|---|---|---|
| Workspace slug | 3–30 (SB-1 `slug_rules`) | ≤ 63 |
| Company name | 2–100 | `tenant_name` ≤ 256 |
| Owner name | 1–100 | `admin_name` ≤ 256 |
| Email | ≤ 254 | `admin_email` ≤ 254 |
| Terms version | opaque, from SB-1 | `terms_acceptance.version` 1–32 |
| Plan | enum of three | `plan` ≤ 32; O&M enum |

**Ask:** if any IAM limit is lowered, or a rule tightened (for example a slug pattern or reserved words), tell the BFF and us. Today the **reserved slug list is not in the Swagger or in SB-1**; the page uses a hint list of its own and the server decides (LLD §16 #5 is the BFF's, but the list is IAM's data).

### 6. Terms acceptance record (LLD §16 #22)

RP-1/RP-2 require `terms_acceptance { version, accepted_at, ip_address, user_agent }` (`accepted_at` within [now − 24 h, now + 10 min]) and record it in the Audit Log as `legal.terms.accepted`. The page sends only `accept_terms` and `terms_version`; the BFF stamps the rest. The checkbox carries small print saying the time, IP address and browser are recorded as proof. **Ask:** Legal and IAM confirm that wording and the privacy-notice text; the page cannot ship to production on a guess.

### 7. What the new owner meets after this page (LLD §16 #18): for support, not fixed here

These are downstream of the sign-up page and owned by IAM and web-shell; the page lists them only so support recognises them.

- **G-3, first sign-in before membership exists.** The owner can sign in before I-1/membership has completed and sees "workspace being set up"; web-shell retries at 6, 12 and 24 s. Depends on item 1 (the backstop completing).
- **G-13, owner profile missing.** The owner's profile may not exist yet: "Unknown user", with the `mfe-me` fallback.
- **A4, MFA set-up.** Mandatory MFA enrolment after first sign-in; the A4 route is not built in web-shell yet.

**Ask:** status and owner for each, so the page's hand-off ("open the email, then sign in") does not promise a smoother first sign-in than IAM delivers.

## Already settled by the Swagger (no action)

| LLD item | Outcome |
|---|---|
| §16 #20 `email_verification_sent` | Closed: RP-1/RP-2 return it, and the BFF Swagger carries it in the 201 answers of SB-2 and SB-5 (`TrialSignupResponse`, `PaidSignupResponse`). The page uses it. A tripwire notes it is closed |
| CR-4 email hashing | CR-4 checks an HMAC-SHA256 of the **lower-cased** owner email. The page does not lower-case (the server does); `EMAIL_UNAVAILABLE` and `TRIAL_NOT_ELIGIBLE` render one screen, so the owner cannot learn which it was |
| RP-1 idempotency | `409 operation_in_progress` and `Idempotency-Key` make re-submitting the same details safe; the page never re-sends a POST without the user |

## Items owned by others (for the record, not for IAM)

| # | Item | Owner |
|---|---|---|
| 1, 3, 4, 5, 20 | Slug in the completed answer; SB-1 with a live cookie; vendored BFF Swagger and the declined-payment code; reserved slugs in `slug_rules`; `email_verification_sent` pass-through | `bff-signup` |
| 7, 13 | CSP with Turnstile/Stripe under Trusted Types; edge for `signup.bcbpsolutions.com` | Platform deployment |
| 8, 9, 10 | Runtime config, `ApiClient` without identity, preset role | `platform-reactcommon` (`docs/handoff/platform-reactcommon-handoff.md`) |
| 11, 12, 15, 17 | Consent on a public page; prices; legal links; ownership of A1 | Product / growth / legal |
| 14 | Telemetry identity `signup` vs the BFF's service name | Observability governance |

## Where each item lives

| Item | LLD | Page behaviour / files |
|---|---|---|
| 1 | §6.5, §8.2, §16 #19 | `outcomes.startAgain.failed` in `src/infrastructure/configuration/locales/en/outcomes.json`; `StartAgainPanel` |
| 2 | §8.2, §16 #2, #20 | `src/presentation/pages/done/DonePanel.tsx` |
| 3 | §6.1, §16 #6 | `src/domain/rules/signup-rules.ts` (`passwordChecklist`) |
| 4, 5 | §6.5, §15 | `test/contract/pin.test.ts`, `docs/api/` |
| 6 | §6.5, §8.1, §16 #22 | `form.terms.record` in `locales/en/form.json`, `TermsField` |
| 7 | §16 #18 | none: out of scope of this app |

## Contact and tracking

Owner of the sign-up side: the frontend platform team (LLD signoff condition 1, ownership IAM-FE-Q15, is still open). Please answer on the LLD's open-items table (§16 #2, #6, #18, #19, #21, #22) so each row can be closed. Item 1 is the one that changes shipped copy; please answer it first.
