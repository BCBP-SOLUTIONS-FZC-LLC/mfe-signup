// Renders the machine's state (ADR 0009). Screens decide nothing: every transition is the reducer's.
import { useState } from 'react'
import { useRouteTemplate, useT } from '@bcbp-solutions-fzc-llc/frontend-sdk/react'
import type { SignupState } from '../../domain/machine/signupMachine'
import { APP_ID } from '../../shared/constants/app'
import { LiveRegion } from '../components/LiveRegion'
import { useSignupFlow } from '../features/useSignupFlow'
import { DonePanel } from './done/DonePanel'
import { FormPanel } from './form/FormPanel'
import { ChangedDetailsPanel, EmailUnavailablePanel, StartAgainPanel, TryAgainPanel, WaitPanel } from './outcomes/Outcomes'
import { PaymentPanel } from './progress/PaymentPanel'
import { ProvisioningPanel } from './progress/ProvisioningPanel'
import { SubmittingPanel } from './progress/SubmittingPanel'
import { ChooseSlugPanel } from './slug/ChooseSlugPanel'

const live = (state: SignupState, t: (k: string) => string): string => {
  switch (state.name) {
    case 'submitting':
      return t('progress.submitting.title')
    case 'provisioning':
      return t('progress.provisioning.title')
    case 'confirmingPayment':
      return t('progress.payment.title')
    default:
      return ''
  }
}

export function SignupPage() {
  useRouteTemplate('/')
  const t = useT(APP_ID)
  const flow = useSignupFlow()
  const { state } = flow
  const [submits, setSubmits] = useState(0)

  const body = (() => {
    switch (state.name) {
      case 'loading':
        return <p role="status" className="text-sm text-aura-muted">{t('page.loading')}</p>
      case 'form':
      case 'submitting': {
        const form = state.name === 'form' ? state : undefined
        return (
          <div className="flex flex-col gap-4">
            {state.name === 'submitting' ? <SubmittingPanel /> : null}
            <FormPanel
              session={state.session}
              draft={state.draft}
              fieldErrors={form?.fieldErrors ?? {}}
              notice={form?.notice}
              retryAfterMs={form?.retryAfterMs}
              readOnly={state.name === 'submitting'}
              submitCount={submits}
              onEdit={flow.edit}
              onBlur={flow.blur}
              onSubmit={() => {
                setSubmits((n) => n + 1)
                flow.submit()
              }}
            />
          </div>
        )
      }
      case 'confirmingPayment':
        return <PaymentPanel />
      case 'provisioning':
        return <ProvisioningPanel email={state.email} />
      case 'chooseSlug':
      case 'choosingSlug':
        return (
          <ChooseSlugPanel
            // A fresh try (fewer attempts left) starts with an empty field and focus on the heading.
            key={state.attemptsLeft}
            rules={state.session.slugRules}
            suggestions={state.name === 'chooseSlug' ? state.suggestions : []}
            message={state.name === 'chooseSlug' ? state.message : undefined}
            attemptsLeft={state.attemptsLeft}
            notice={state.name === 'chooseSlug' && state.notice ? t(state.notice.key) : undefined}
            busy={state.name === 'choosingSlug'}
            onChoose={flow.chooseSlug}
          />
        )
      case 'done':
        return <DonePanel kind={state.kind} email={state.email} slug={state.slug} emailVerificationSent={state.emailVerificationSent} onStartAgain={flow.restart} />
      case 'startAgain':
        return <StartAgainPanel cause={state.cause} onStartAgain={flow.restart} />
      case 'emailUnavailable':
        return <EmailUnavailablePanel onDifferentEmail={flow.useDifferentEmail} />
      case 'changedDetails':
        return <ChangedDetailsPanel originalEmail={state.originalEmail} onStartAgain={flow.restart} />
      case 'wait':
        return <WaitPanel scope={state.scope} until={state.until} onRetry={flow.waitElapsed} />
      case 'tryAgain':
        return <TryAgainPanel cause={state.cause} traceId={state.traceId} onTryAgain={flow.restart} />
    }
  })()

  return (
    <main className="mx-auto w-full max-w-[560px] px-4 py-6">
      <h1 className="mb-4 text-lg font-semibold text-aura-text">{t(state.name === 'form' && state.draft.mode === 'paid' ? 'page.titlePaid' : 'page.title')}</h1>
      {body}
      <LiveRegion message={live(state, t)} />
    </main>
  )
}
