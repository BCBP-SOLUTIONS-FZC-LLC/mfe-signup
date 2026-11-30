// A1.1 Plan and form (LLD §8.1), also shown read-only under A1.2.
import { useEffect, useState, type FormEvent } from 'react'
import { useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import type { FieldName, SignupDraft, SignupSession } from '../../../domain/entities/types'
import type { FieldFailures } from '../../../domain/rules/signup-rules'
import type { Notice } from '../../../domain/machine/signupMachine'
import { APP_ID } from '../../../shared/constants/app'
import { labelClass } from '../../components/styles'
import { useSignupServices } from '../../features/services'
import { CardField } from './CardField'
import { PasswordField } from './PasswordField'
import { PlanPicker } from './PlanPicker'
import { SubmitBar } from './SubmitBar'
import { TermsField } from './TermsField'
import { TextField } from './TextField'
import { fieldMessage } from './messages'

const ORDER: readonly FieldName[] = ['plan', 'companyName', 'slug', 'adminName', 'adminEmail', 'password', 'acceptTerms', 'seats', 'payment']

export interface FormPanelProps {
  session: SignupSession
  draft: SignupDraft
  fieldErrors: FieldFailures
  notice?: Notice
  retryAfterMs?: number
  readOnly?: boolean
  /** Changes with every failed submit, so the summary takes focus again. */
  submitCount: number
  onEdit(patch: Partial<SignupDraft>): void
  onBlur(field: FieldName): void
  onSubmit(): void
}

export function FormPanel({ session, draft, fieldErrors, notice, retryAfterMs, readOnly, submitCount, onEdit, onBlur, onSubmit }: FormPanelProps) {
  const t = useT(APP_ID)
  const { options } = useSignupServices()
  const msg = (f: FieldName) => (fieldErrors[f] ? fieldMessage(t, f, fieldErrors[f]) : undefined)
  // No summary box: each field says what is wrong under itself, and a failed submit moves focus to the first of them.
  const firstInvalid = ORDER.find((f) => fieldErrors[f])

  // INVALID_STATE with retry_after_ms: submit stays off until it has elapsed (once per failed submit).
  const [elapsedFor, setElapsedFor] = useState<number>()
  const waiting = retryAfterMs !== undefined && elapsedFor !== submitCount
  useEffect(() => {
    if (retryAfterMs === undefined) return
    const id = setTimeout(() => setElapsedFor(submitCount), retryAfterMs)
    return () => clearTimeout(id)
  }, [retryAfterMs, submitCount])

  useEffect(() => {
    if (firstInvalid) document.getElementById(firstInvalid)?.focus()
    // Only a new submit moves focus (submitCount), never an edit that changes the errors.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [submitCount])

  const host = new URL(options.appBaseUrl).host
  const handle = (e: FormEvent) => {
    e.preventDefault()
    if (!readOnly && !waiting) onSubmit()
  }
  return (
    <form noValidate onSubmit={handle} className="flex flex-col gap-5" aria-busy={readOnly}>
      <fieldset disabled={readOnly} className="flex min-w-0 flex-col gap-5 border-0 p-0">
        {notice ? (
          <p role="status" className="rounded-lg border border-aura-border p-3 text-sm text-aura-text">
            {t(notice.key)}
            {notice.text ? <span className="block text-aura-muted">{notice.text}</span> : null}
          </p>
        ) : null}

        {options.paidEnabled ? (
          <fieldset className="flex flex-col gap-1">
            <legend className={labelClass}>{t('form.mode.legend')}</legend>
            <div className="flex gap-4 text-sm">
              {(['trial', 'paid'] as const).map((m) => (
                <label key={m} className="flex items-center gap-2">
                  <input type="radio" name="mode" value={m} checked={draft.mode === m} onChange={() => onEdit({ mode: m, paymentReady: false })} />
                  {t(`form.mode.${m}`)}
                </label>
              ))}
            </div>
          </fieldset>
        ) : null}

        <PlanPicker plans={session.plans} value={draft.plan} onChange={(plan) => onEdit({ plan })} prices={options.staticPrices} />
        <TextField id="companyName" label={t('form.company.label')} value={draft.companyName} autoComplete="organization" error={msg('companyName')} onChange={(companyName) => onEdit({ companyName })} onBlur={() => onBlur('companyName')} />
        <TextField
          id="slug"
          label={t('form.slug.label')}
          prefix={t('form.slug.prefix', { host })}
          value={draft.slug}
          helper={t('form.slug.help')}
          error={msg('slug')}
          onChange={(slug) => onEdit({ slug })}
          onBlur={() => onBlur('slug')}
        />
        {draft.slug ? <p className="-mt-2 text-xs text-aura-muted">{t('form.slug.preview', { url: `${host}${options.workspacePathPrefix}${draft.slug}` })}</p> : null}
        <TextField id="adminName" label={t('form.name.label')} value={draft.adminName} autoComplete="name" error={msg('adminName')} onChange={(adminName) => onEdit({ adminName })} onBlur={() => onBlur('adminName')} />
        <TextField id="adminEmail" label={t('form.email.label')} value={draft.adminEmail} type="email" inputMode="email" autoComplete="email" helper={t('form.email.help')} error={msg('adminEmail')} onChange={(adminEmail) => onEdit({ adminEmail })} onBlur={() => onBlur('adminEmail')} />
        <PasswordField value={draft.password} email={draft.adminEmail} policy={session.passwordPolicy} error={msg('password')} onChange={(password) => onEdit({ password })} onBlur={() => onBlur('password')} />
        {draft.mode === 'paid' ? (
          <>
            <TextField id="seats" label={t('form.seats.label')} value={draft.seats} inputMode="text" error={msg('seats')} onChange={(seats) => onEdit({ seats })} onBlur={() => onBlur('seats')} />
            <CardField error={msg('payment')} onReady={(paymentReady) => onEdit({ paymentReady })} />
          </>
        ) : null}
        <TermsField checked={draft.acceptTerms} version={session.currentTermsVersion} error={msg('acceptTerms')} onChange={(acceptTerms) => onEdit({ acceptTerms })} />
      </fieldset>
      <SubmitBar mode={draft.mode} disabled={readOnly || waiting} />
    </form>
  )
}
