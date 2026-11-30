import type { BrowserPort } from '../../application/ports/browser'
import type { Clock } from '../../application/ports/clock'

export const systemClock: Clock = { now: () => Date.now() }

export function createBrowser(): BrowserPort {
  let active = false
  const guard = (e: BeforeUnloadEvent) => {
    if (!active) return
    e.preventDefault()
    e.returnValue = ''
  }
  window.addEventListener('beforeunload', guard)
  return {
    guardUnload: (on) => {
      active = on
    },
    onPageHide(cb) {
      window.addEventListener('pagehide', cb)
      return () => window.removeEventListener('pagehide', cb)
    },
    async copy(text) {
      try {
        await navigator.clipboard.writeText(text)
        return true
      } catch {
        return false
      }
    },
    embedded() {
      try {
        return window.self !== window.top
      } catch {
        return true // a cross-origin top refuses the comparison: that is a frame
      }
    },
    query() {
      const q = new URLSearchParams(window.location.search)
      return { plan: q.get('plan'), mode: q.get('mode') }
    },
  }
}

/** Removes every query key but `plan` and `mode` from the address bar (LLD §4.2). */
export function stripUnknownQuery(): void {
  const q = new URLSearchParams(window.location.search)
  let changed = false
  for (const k of [...q.keys()]) {
    if (k !== 'plan' && k !== 'mode') {
      q.delete(k)
      changed = true
    }
  }
  if (changed) window.history.replaceState(window.history.state, '', `${window.location.pathname}${q.size ? `?${q}` : ''}${window.location.hash}`)
}

/** The page has no theme picker: it follows the browser's colour scheme (`data-theme` drives the Aura tokens). */
export function followColorScheme(): void {
  const query = window.matchMedia('(prefers-color-scheme: dark)')
  const apply = () => document.documentElement.setAttribute('data-theme', query.matches ? 'dark' : 'light')
  apply()
  query.addEventListener('change', apply)
}
