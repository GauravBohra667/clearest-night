import { useEffect, useRef } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'

const CHECK_EVERY = 60 * 60_000
/** An update found this soon after opening is applied before anyone starts reading. */
const JUST_OPENED = 8_000

/**
 * Keeps installed copies up to date. New versions are applied at once if the
 * page has just opened or is in the background; otherwise the person is asked,
 * so the page never reloads under them.
 */
export function UpdateNotice() {
  const openedAt = useRef(0)
  const registration = useRef<ServiceWorkerRegistration | undefined>(undefined)
  const { needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW({
    onRegisteredSW: (_url, found) => {
      registration.current = found
    },
  })

  useEffect(() => {
    openedAt.current = performance.now()
    const check = () => {
      if (navigator.onLine) registration.current?.update().catch(() => undefined)
    }
    const onVisible = () => document.visibilityState === 'visible' && check()
    const timer = setInterval(check, CHECK_EVERY)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  useEffect(() => {
    if (!needRefresh) return
    const apply = () => void updateServiceWorker(true)
    if (performance.now() - openedAt.current < JUST_OPENED || document.hidden) return apply()
    const onHidden = () => document.hidden && apply()
    document.addEventListener('visibilitychange', onHidden)
    return () => document.removeEventListener('visibilitychange', onHidden)
  }, [needRefresh, updateServiceWorker])

  if (!needRefresh) return null
  return (
    <div className="update" role="status">
      <p>A new version is ready.</p>
      <button type="button" className="button" onClick={() => void updateServiceWorker(true)}>Update now</button>
    </div>
  )
}
