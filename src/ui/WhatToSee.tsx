import { useMemo, useRef, useState } from 'react'
import type { Night } from '../engine'
import { placeKey, type Place } from '../places/place'
import type { NightScore } from '../scoring/week'
import type { Gear } from '../sky/catalogue'
import type { SkyData } from '../sky/data'
import type { SkyLevel } from '../sky/limits'
import type { View } from '../sky/projection'
import { loadSkyLevel, saveSkyLevel } from '../sky/saved'
import { GEAR, nightMoments, targetsFor, type Target } from '../sky/targets'
import { cloudWords } from './answer'
import { clock } from './format'
import { Showers } from './Showers'
import { FACING_HEIGHT, SkyMap } from './SkyMap'
import { Term } from './Term'
import type { NightTime } from './useNightTime'
import { useSky } from './useSky'

const LEVELS: Array<{ level: SkyLevel; name: string; hint: string }> = [
  { level: 'city', name: 'City', hint: 'A handful of stars' },
  { level: 'town', name: 'Town', hint: 'A few dozen stars' },
  { level: 'village', name: 'Village', hint: 'Hundreds of stars' },
  { level: 'country', name: 'Countryside', hint: 'Clear Milky Way' },
]
const GEAR_TITLES: Record<Gear, string> = { eyes: 'With just your eyes', binoculars: 'With binoculars', telescope: 'With a small telescope' }
const SHOW_FIRST = 4

function TargetList({ gear, targets, zone, selected, onShow }: {
  gear: Gear; targets: Target[]; zone: string; selected: string | null; onShow: (target: Target) => void
}) {
  const [all, setAll] = useState(false)
  const shown = all ? targets : targets.slice(0, SHOW_FIRST)
  return (
    <section aria-labelledby={`gear-${gear}`} className="gear">
      <h3 id={`gear-${gear}`}>{GEAR_TITLES[gear]}</h3>
      {targets.length === 0 && (
        <p className="muted">
          Nothing extra stands out in these hours{gear === 'eyes' ? '.' : ' beyond what’s above. Try the whole night, or a darker sky.'}
        </p>
      )}
      <ul>
        {shown.map((t) => (
          <li key={t.id}>
            <div className="target-when">
              <h4>{t.name}</h4>
              <p>{clock(t.window.start, zone)} to {clock(t.window.end, zone)} <span>best at {clock(t.best.ms, zone)}</span></p>
            </div>
            <div>
              <p>{t.see}</p>
              <p className="target-find"><strong>At {clock(t.best.ms, zone)}:</strong> {t.find}</p>
            </div>
            <button
              type="button" className="link" aria-label={`Show on map: ${t.name}`} aria-pressed={t.id === selected}
              onClick={() => onShow(t)}
            >
              Show on map
            </button>
          </li>
        ))}
      </ul>
      {targets.length > SHOW_FIRST && (
        <button type="button" className="button" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? 'Show fewer' : `Show ${targets.length - SHOW_FIRST} more`}
        </button>
      )}
    </section>
  )
}

interface Props {
  night: Night
  place: Place
  time: NightTime
  /** Null for nights without a forecast. */
  forecast: NightScore | null
}

export function WhatToSee(props: Props) {
  const { data, failed, retry } = useSky()
  return (
    <section className="see" aria-labelledby="see-title">
      <h2 id="see-title">What to look for</h2>
      {data ? (
        <SkyGuide {...props} data={data} />
      ) : failed ? (
        <p>The star map didn’t load. <button type="button" className="link" onClick={retry}>Try again</button></p>
      ) : (
        <p className="map-waiting">Loading the star map…</p>
      )}
    </section>
  )
}

function SkyGuide({ night, place, time, forecast, data }: Props & { data: SkyData }) {
  const key = placeKey(place)
  const { zone } = place
  const [saved, setSaved] = useState(() => loadSkyLevel(key))
  const level = saved ?? 'town'
  const best = forecast?.best ?? null
  const cloud = best?.cloud ?? (forecast?.everDark ? 100 : null)
  // On a poor night the "best" hours aren't worth planning around.
  const [span, setSpan] = useState<'best' | 'night' | null>(null)
  const useBest = best !== null && (span ?? (forecast!.rating === 'poor' ? 'night' : 'best')) === 'best'

  const [selected, setSelected] = useState<Target | null>(null)
  const [view, setView] = useState<View>({ altitude: FACING_HEIGHT, azimuth: place.latitude >= 0 ? 180 : 0, field: 100 })
  const mapRef = useRef<HTMLDivElement>(null)

  const moments = useMemo(() => nightMoments(night, place), [night, place])
  const [from, to] = useBest ? [best!.start, best!.end] : [night.start, night.end]
  const targets = useMemo(
    () => targetsFor(night, { start: from, end: to }, moments, level, data, place),
    [night, from, to, moments, level, data, place],
  )

  function show(target: Target) {
    const { altitude, azimuth, ms } = target.best
    setSelected(target)
    time.setMs(ms)
    setView({ altitude: Math.min(80, altitude), azimuth, field: 60 })
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    mapRef.current?.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' })
    mapRef.current?.focus({ preventScroll: true })
  }

  return (
    <>
      <div className="see-options">
        <fieldset>
          <legend>How dark is your sky?</legend>
          <div className="choices">
            {LEVELS.map(({ level: value, name, hint }) => (
              <label key={value}>
                <input
                  type="radio" name="sky-level" value={value} checked={level === value}
                  onChange={() => { setSaved(value); saveSkyLevel(key, value) }}
                />
                <span><strong>{name}</strong>{hint}</span>
              </label>
            ))}
          </div>
          <p className="muted">
            {saved ? 'This is your choice, not a measurement.' : 'We’ve assumed a town. Pick what matches your sky on a clear, moonless night.'}
          </p>
        </fieldset>
        {best && (
          <fieldset>
            <legend>When will you be out?</legend>
            <div className="choices">
              <label>
                <input type="radio" name="sky-span" checked={useBest} onChange={() => setSpan('best')} />
                <span><strong>Best hours</strong>{clock(best.start, zone)} to {clock(best.end, zone)}</span>
              </label>
              <label>
                <input type="radio" name="sky-span" checked={!useBest} onChange={() => setSpan('night')} />
                <span><strong>Any time</strong>The whole night</span>
              </label>
            </div>
          </fieldset>
        )}
      </div>
      {cloud !== null && cloud >= 50 && (
        <p className="note">These are all up, but {cloudWords(cloud)} is forecast, so you may not see them.</p>
      )}

      <SkyMap
        data={data} night={night} place={place} level={level} time={time} view={view} onView={setView}
        targets={targets} selected={selected} mapRef={mapRef}
      />

      <div className="gears">
        {GEAR.map((gear) => (
          <TargetList
            key={gear} gear={gear} zone={zone} selected={selected?.id ?? null} onShow={show}
            targets={targets.filter((t) => t.gear === gear)}
          />
        ))}
      </div>
      <p className="muted see-notes">
        A{' '}
        <Term meaning="Hold your arm out straight and make a fist. It covers about 10° of sky, whatever your size, because people with bigger hands have longer arms.">
          fist at arm’s length
        </Term>{' '}
        covers about 10° of sky, and three fingers about 5°. Whether you’ll see something is our estimate from its brightness,
        height, the Moon, twilight and the sky you chose.

      </p>
      <Showers night={night} place={place} moments={moments} level={level} />
    </>
  )
}
