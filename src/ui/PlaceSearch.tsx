import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { searchPlaces, type FoundPlace } from '../places/geocoding'
import { homeCountry } from '../places/home'
import { roundCoordinate, type Place } from '../places/place'
import { readPostcode } from '../places/postcode'

type Status = 'idle' | 'loading' | 'done' | 'offline' | 'error'

interface Props {
  onChoose: (place: Place) => void
  label?: string
  locateLabel?: string
}

export function PlaceSearch({ onChoose, label = 'Search for a place', locateLabel = 'Use my location' }: Props) {
  const id = useId()
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<FoundPlace[]>([])
  const [status, setStatus] = useState<Status>('idle')
  const [active, setActive] = useState(-1)
  const [attempt, setAttempt] = useState(0)
  const [locating, setLocating] = useState(false)
  const [locationError, setLocationError] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const text = query.trim()
  const open = text.length >= 2 && status !== 'idle'

  useEffect(() => {
    if (text.length < 2) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      setStatus('loading')
      try {
        const found = await searchPlaces(text, homeCountry(), controller.signal)
        setResults(found)
        setActive(found.length > 0 ? 0 : -1)
        setStatus('done')
      } catch {
        if (controller.signal.aborted) return
        setResults([])
        setStatus(navigator.onLine ? 'error' : 'offline')
      }
    }, 250)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [text, attempt])

  function reset() {
    setQuery('')
    setResults([])
    setStatus('idle')
    setActive(-1)
  }

  function choose({ name, region, latitude, longitude, zone }: Place) {
    reset()
    setLocationError('')
    onChoose({ name, region, latitude, longitude, zone })
    input.current?.blur()
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') return reset()
    if (results.length === 0) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const move = event.key === 'ArrowDown' ? 1 : -1
      setActive((i) => (i + move + results.length) % results.length)
    } else if (event.key === 'Enter' && results[active]) {
      event.preventDefault()
      choose(results[active])
    }
  }

  function locate() {
    setLocationError('')
    if (!('geolocation' in navigator)) {
      setLocationError('This browser can’t share a location. Search for a place instead.')
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false)
        const latitude = roundCoordinate(coords.latitude)
        const longitude = roundCoordinate(coords.longitude)
        choose({
          name: 'My location',
          region: `${latitude.toFixed(2)}, ${longitude.toFixed(2)}`,
          latitude, longitude,
          zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        })
      },
      (error) => {
        setLocating(false)
        setLocationError(
          error.code === error.PERMISSION_DENIED
            ? 'Location is turned off for this site. Search for a place instead.'
            : 'Your location couldn’t be found. Search for a place instead.',
        )
      },
      { maximumAge: 600_000, timeout: 15_000 },
    )
  }

  return (
    <div className="search">
      <div className="search-field">
        <label className="visually-hidden" htmlFor={id}>{label}</label>
        <input
          ref={input} id={id} type="text" role="combobox" autoComplete="off" spellCheck={false}
          placeholder="Town or UK postcode"
          aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list"
          aria-activedescendant={open && results[active] ? `${id}-${results[active].id}` : undefined}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            if (event.target.value.trim().length < 2) setStatus('idle')
          }}
          onKeyDown={onKeyDown}
          onBlur={() => setStatus('idle')}
          onFocus={() => text.length >= 2 && setAttempt((n) => n + 1)}
        />
        {open && (
          <div className="results" onMouseDown={(event) => event.preventDefault()}>
            <ul id={`${id}-list`} role="listbox" aria-label="Places found">
              {results.map((place, i) => (
                <li
                  key={place.id} id={`${id}-${place.id}`} role="option" aria-selected={i === active}
                  onClick={() => choose(place)} onMouseEnter={() => setActive(i)}
                >
                  <strong>{place.label ?? place.name}</strong> <span>{place.region}</span>
                </li>
              ))}
            </ul>
            <p className="results-note" role="status">
              {status === 'loading' && results.length === 0 && 'Searching…'}
              {status === 'done' && results.length === 0 && (
                readPostcode(text)?.rest
                  ? 'That postcode couldn’t be found. Check it, or try a nearby town.'
                  : `No places called “${text}”. Try a nearby town or a postcode.`
              )}
              {status === 'offline' && 'You’re offline, so search isn’t available. Your last place still works.'}
              {status === 'error' && 'Search isn’t responding.'}
            </p>
            {status === 'error' && (
              <button type="button" className="link" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
            )}
          </div>
        )}
      </div>
      <button type="button" className="button" onClick={locate} disabled={locating}>
        {locating ? 'Finding you…' : locateLabel}
      </button>
      {locationError && <p className="search-error" role="alert">{locationError}</p>}
    </div>
  )
}
