# Metrics (Tier 3, `iam_signup_*`)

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
