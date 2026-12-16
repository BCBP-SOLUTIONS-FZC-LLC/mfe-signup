# Metrics (Tier 3, `iam_signup_*`)

**Standard:** Enterprise Platform Observability Standard. **Tier:** 3 (service-specific), pattern `<domain>_<service>_<metric>` = `iam_signup_*`. **Owner:** the frontend platform team (sign-up). **Registry:** none of these needs ratification: they are service-owned. No platform_* or domain-shared metric is proposed, and none is emitted; `test/unit/metrics/standard.test.ts` fails the build if one appears.

`domain="iam"`, `service="signup"` and `environment` are added by the SDK from the page identity (`initializeCore`) and are not declared as labels. Prohibited high-cardinality labels (user_id, email, tenant_id, request_id, event_id, session_id, signup_id, slug, company, ip) are never used.

Checked in CI (`npm test`): namespace classification, `_total` on counters, `_seconds` on histograms, no gauges, no high-cardinality or injected labels, closed lower_snake label vocabularies, a cardinality budget of 50 series per metric, and that this inventory matches the code.

**Not applicable to this app:** dashboards, alert rules, recording rules, SLOs and HPA references. The page is a static bundle with no pods to scale, and these metrics are exported by the browser through the SDK (consent-gated, essential-only by default: LLD §16 #11), so there is no legacy metric to migrate or deprecate. Alerts for this page are on the BFF's metrics and the `/csp-report` volume (see `docs/runbooks/startup-failure.md`).

Defined in `src/infrastructure/telemetry/metrics.ts` through the SDK's `getServiceMeter({ mfe: 'signup' })`. No label carries PII (no email, slug, company, `signup_id`, IP). `test/unit/metrics/metrics.test.ts` checks this file against the code.

| Metric | Type | Labels |
|---|---|---|
| `iam_signup_steps_total` | counter | `step`, `kind` |
| `iam_signup_failures_total` | counter | `reason`, `kind` |
| `iam_signup_submit_duration_seconds` | histogram | `kind`, `outcome` |
| `iam_signup_provisioning_duration_seconds` | histogram | `kind`, `outcome` |
| `iam_signup_captcha_duration_seconds` | histogram | `outcome` |

Closed label values: `step` = session_started, form_submitted, provisioning, slug_requested, slug_submitted, completed, started_again; `kind` = trial, paid; `reason` = the 20 values of `FAILURE_REASONS` (18 from LLD §11 plus `payment_action_required`, `charge_expired`); submit `outcome` = success, failure, error; provisioning `outcome` = completed, failed, abandoned; captcha `outcome` = success, failure.

Series bound: 7×2 + 20×2 + 6 + 6 + 2 = 68 per environment (plus buckets).

## Label vocabularies (closed)

- `reason` (20): validation, stale_terms, session_expired, csrf_invalid, captcha_failed, not_found, paid_disabled, slug_taken, email_unavailable, details_changed, invalid_state, rate_limited, unavailable, unexpected, timeout, offline, payment_declined, captcha_unavailable, payment_action_required, charge_expired
- `step` (7): session_started, form_submitted, provisioning, slug_requested, slug_submitted, completed, started_again
- `kind` (2): trial, paid
- `outcome` (submit): success, failure, error; (provisioning): completed, failed, abandoned; (captcha): success, failure
