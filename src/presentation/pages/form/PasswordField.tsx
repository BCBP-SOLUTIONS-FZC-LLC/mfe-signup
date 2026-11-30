import { useState } from 'react'
import { useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import type { PasswordPolicy } from '../../../domain/entities/types'
import { passwordChecklist } from '../../../domain/rules/signup-rules'
import { APP_ID } from '../../../shared/constants/app'
import { Field } from '../../components/Field'
import { input } from '../../components/styles'

/** An eye (shown) or a crossed eye (hidden), drawn inline: no icon package and nothing for the CSP to allow. */
function Eye({ crossed }: { crossed: boolean }) {
  return (
    <svg aria-hidden="true" focusable="false" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
      {crossed ? <path d="M4 4l16 16" /> : null}
    </svg>
  )
}

/** New password with an eye toggle inside the box and the live checklist from SB-1's policy (paste allowed). */
export function PasswordField({ value, email, policy, onChange, onBlur, error }: { value: string; email: string; policy: PasswordPolicy; onChange(v: string): void; onBlur(): void; error?: string }) {
  const t = useT(APP_ID)
  const [shown, setShown] = useState(false)
  // The rules appear under the box once the user clicks into it, and stay (they are what the box is checked against).
  const [active, setActive] = useState(false)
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
          <div className="relative">
            <input
              id="password"
              className={`${input} pe-11`}
              type={shown ? 'text' : 'password'}
              value={value}
              autoComplete="new-password"
              aria-invalid={invalid}
              aria-describedby={[describedBy, active ? 'password-checklist' : ''].filter(Boolean).join(' ') || undefined}
              onFocus={() => setActive(true)}
              onChange={(e) => onChange(e.target.value)}
              onBlur={onBlur}
            />
            <button
              type="button"
              aria-label={shown ? t('form.password.hide') : t('form.password.show')}
              aria-pressed={shown}
              onClick={() => setShown((v) => !v)}
              className="absolute inset-y-0 end-0 flex w-11 cursor-pointer items-center justify-center rounded-e-md border-0 bg-transparent text-aura-muted hover:text-aura-text focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#ff2d9a]"
            >
              <Eye crossed={shown} />
            </button>
          </div>
        )}
      </Field>
      {active ? (
        <ul id="password-checklist" className="m-0 flex list-none flex-col gap-0.5 p-0 text-xs text-aura-muted">
          {items.map((i) => (
            <li key={i.text} data-ok={i.ok}>
              <span aria-hidden="true">{i.ok ? '✓ ' : '○ '}</span>
              {i.text}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
