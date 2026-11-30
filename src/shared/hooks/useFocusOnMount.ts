import { useEffect, useRef } from 'react'

/** Moves focus to the element on mount (state changes land on their heading, LLD §9.2). */
export function useFocusOnMount<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  useEffect(() => {
    ref.current?.focus()
  }, [])
  return ref
}
