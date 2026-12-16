// Entry. Async boundary before the SDK is used; a fatal start-up failure replaces #app with a static
// message read from the statically imported catalogue (the SDK may not exist yet) (LLD §7.1).
import en from '../../infrastructure/configuration/locales/en.json'

export function showUnavailable(error: unknown): void {
  console.error('the sign-up page could not start', error)
  const box = document.createElement('div')
  box.setAttribute('role', 'alert')
  box.className = 'flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center font-sans'
  const text = document.createElement('p')
  text.textContent = en['app.unavailable']
  const retry = document.createElement('button')
  retry.type = 'button'
  retry.textContent = en['common.tryAgain']
  retry.className = 'cursor-pointer rounded-lg border px-4 py-2 text-sm font-semibold'
  retry.addEventListener('click', () => window.location.reload())
  box.append(text, retry)
  document.getElementById('app')?.replaceChildren(box)
}

export const started: Promise<void> = import('./bootstrap').then((m) => m.bootstrap()).catch(showUnavailable)
