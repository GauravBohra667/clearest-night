import { useCallback, useEffect, useRef, useState } from 'react'
import { HOUR, MINUTE } from '../engine'
import { placeKey, type Place } from '../places/place'
import { BusyError, fetchForecast, isComplete, keepRecentRuns } from './openMeteo'
import { loadForecast, saveForecast } from './saved'
import type { Forecast } from './types'

/** Forecast models update every few hours, so hourly is often enough. */
const FRESH_FOR = HOUR
/** Without its ensemble a forecast is much weaker, so try again soon. */
const PARTIAL_FRESH_FOR = 4 * MINUTE
const freshUntil = (forecast: Forecast) => forecast.fetchedAt + (isComplete(forecast) ? FRESH_FOR : PARTIAL_FRESH_FOR)

export type Problem = 'offline' | 'busy' | 'failed'

export interface ForecastState {
  forecast: Forecast | null
  loading: boolean
  problem: Problem | null
  refresh: () => void
}

/** Mount one per place (use a React key), so old results can't leak across. */
export function useForecast(place: Place): ForecastState {
  const key = placeKey(place)
  const { latitude, longitude } = place
  const [forecast, setForecast] = useState(() => loadForecast(key))
  const [loading, setLoading] = useState(true)
  const [problem, setProblem] = useState<Problem | null>(null)
  const latest = useRef(forecast)
  const running = useRef<AbortController | null>(null)

  const refresh = useCallback(async () => {
    if (running.current) return
    const controller = new AbortController()
    running.current = controller
    setLoading(true)
    try {
      const next = keepRecentRuns(await fetchForecast({ latitude, longitude }, controller.signal), latest.current)
      latest.current = next
      saveForecast(key, next)
      setForecast(next)
      setProblem(null)
    } catch (error) {
      if (controller.signal.aborted) return
      setProblem(!navigator.onLine ? 'offline' : error instanceof BusyError ? 'busy' : 'failed')
    } finally {
      if (running.current === controller) running.current = null
      if (!controller.signal.aborted) setLoading(false)
    }
  }, [key, latitude, longitude])

  useEffect(() => {
    const refreshIfOld = () => {
      if (document.hidden) return
      if (!latest.current || Date.now() > freshUntil(latest.current)) void refresh()
      else setLoading(false)
    }
    // Deferred so a quick remount doesn't send the request twice.
    const first = setTimeout(refreshIfOld, 0)
    const timer = setInterval(refreshIfOld, 5 * MINUTE)
    document.addEventListener('visibilitychange', refreshIfOld)
    window.addEventListener('online', refreshIfOld)
    return () => {
      clearTimeout(first)
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refreshIfOld)
      window.removeEventListener('online', refreshIfOld)
      running.current?.abort()
      running.current = null
    }
  }, [refresh])

  return { forecast, loading, problem, refresh }
}
