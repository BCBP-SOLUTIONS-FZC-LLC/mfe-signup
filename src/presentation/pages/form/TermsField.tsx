import { useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import { APP_ID } from '../../../shared/constants/app'
import { ExternalLink } from '../../components/ExternalLink'
import { errorInk } from '../../components/styles'
import { useSignupServices } from '../../features/services'

export function TermsField({ checked, version, onChange, error }: { checked: boolean; version: string; onChange(v: boolean): void; error?: string }) {
  const t = useT(APP_ID)
  const { options } = useSignupServices()
  const terms = options.termsUrl(version)
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-start gap-2 text-sm">
        <input id="acceptTerms" type="checkbox" checked={checked} aria-invalid={Boolean(error)} aria-describedby={error ? 'acceptTerms-err' : undefined} onChange={(e) => onChange(e.target.checked)} className="mt-1" />
        <label htmlFor="acceptTerms">
          {t('form.terms.label')}
          {terms ? (
            <>
              {' ('}
              <ExternalLink href={terms}>{t('form.terms.link')}</ExternalLink>
              {')'}
            </>
          ) : null}
          {options.privacyUrl ? (
            <>
              {' · '}
              <ExternalLink href={options.privacyUrl}>{t('layout.privacy')}</ExternalLink>
            </>
          ) : null}
        </label>
      </div>
      <p className="text-xs text-aura-muted">{t('form.terms.record')}</p>
      {error ? (
        <p id="acceptTerms-err" className={`text-xs font-medium ${errorInk}`}>
          {error}
        </p>
      ) : null}
    </div>
  )
}
