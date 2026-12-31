import { useEffect, useState } from 'react'

/** The parts of the app, in menu order. One shows at a time. */
export const SECTIONS = [
  { id: 'best', label: 'Best night' },
  { id: 'hours', label: 'Hourly' },
  { id: 'look', label: 'What to see' },
  { id: 'map', label: 'Sky map' },
  { id: 'compare', label: 'Compare' },
] as const
export type Section = (typeof SECTIONS)[number]['id']

const read = (): Section => {
  const saved = (window.history.state as { section?: string } | null)?.section
  return SECTIONS.find((s) => s.id === saved)?.id ?? 'best'
}

/** The section on screen. It's kept in the browser's history, so Back works and a reload stays put, but never in the address. */
export function useSection() {
  const [section, setSection] = useState(read)
  useEffect(() => {
    const onBack = () => setSection(read())
    window.addEventListener('popstate', onBack)
    return () => window.removeEventListener('popstate', onBack)
  }, [])

  function open(next: Section) {
    if (next !== section) window.history.pushState({ section: next }, '')
    setSection(next)
    window.scrollTo(0, 0)
  }
  /** Back to the opening section, forgetting any shared link in the address. */
  function restart() {
    window.history.replaceState(null, '', window.location.pathname)
    setSection('best')
    window.scrollTo(0, 0)
  }
  return { section, open, restart }
}
