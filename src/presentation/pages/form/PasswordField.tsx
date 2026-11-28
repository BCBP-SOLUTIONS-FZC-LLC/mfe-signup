import { useState } from 'react'
import { useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import type { PasswordPolicy } from '../../../domain/entities/types'
import { passwordChecklist } from '../../../domain/rules/signup-rules'
import { APP_ID } from '../../../shared/constants/app'
import { Field } from '../../components/Field'
import { btnOutline, input } from '../../components/styles'

/** New password with a show/hide toggle and the live checklist from SB-1's policy (paste allowed). */
export function PasswordField({ value, email, policy, onChange, onBlur, error }: { value: string; email: string; policy: PasswordPolicy; onChange(v: string): void; onBlur(): void; error?: string }) {
  const t = useT(APP_ID)
  const [shown, setShown] = useState(false)
  const c = passwordChecklist(value, policy, email)
  const items = [
    { ok: c.lengthOk, text: t('form.password.length', { min: policy.minLength, max: policy.maxLength }) },
    { ok: c.classCount >= policy.requireClasses, text: t('form.password.classes', { n: policy.requireClasses }) },
    ...(policy.notEmail ? [{ ok: c.notEmail, text: t('form.password.notEmail') }] : []),
  ]
  return (
    <div className="flex flex-col gap-2">
      <Field id="password" label={t('form.password.label')} error={error}>
        {({ describedBy, invalid }) => (
          <div className="flex gap-2">
            <input
              id="password"
              className={input}
              type={shown ? 'text' : 'password'}
              value={value}
              autoComplete="new-password"
              aria-invalid={invalid}
              aria-describedby={[describedBy, 'password-checklist'].filter(Boolean).join(' ')}
              onChange={(e) => onChange(e.target.value)}
              onBlur={onBlur}
            />
            <button type="button" className={btnOutline} aria-pressed={shown} onClick={() => setShown((v) => !v)}>
              {shown ? t('form.password.hide') : t('form.password.show')}
            </button>
          </div>
        )}
      </Field>
      <ul id="password-checklist" className="flex flex-col gap-0.5 text-xs text-aura-muted">
        {items.map((i) => (
          <li key={i.text} data-ok={i.ok}>
            <span aria-hidden="true">{i.ok ? '✓ ' : '○ '}</span>
            {i.text}
          </li>
        ))}
      </ul>
    </div>
  )
}
