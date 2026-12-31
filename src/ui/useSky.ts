import { useCallback, useEffect, useState } from 'react'
import { loadSky, type SkyData } from '../sky/data'

/** The star data, loaded after the answer is on screen. */
export function useSky(): { data: SkyData | null; failed: boolean; retry: () => void } {
  const [data, setData] = useState<SkyData | null>(null)
  const [failed, setFailed] = useState(false)
  const load = useCallback(() => loadSky().then(setData, () => setFailed(true)), [])
  useEffect(() => void load(), [load])
  return {
    data, failed,
    retry: () => {
      setFailed(false)
      void load()
    },
  }
}
