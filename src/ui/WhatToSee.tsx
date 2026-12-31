import { useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { Night } from '../engine'
import { placeKey, type Place } from '../places/place'
import type { NightScore } from '../scoring/week'
import type { Gear } from '../sky/catalogue'
import type { SkyData } from '../sky/data'
import type { View } from '../sky/projection'
import { saveSkyLevel } from '../sky/saved'
import { GEAR, nightMoments, targetsFor, type Target } from '../sky/targets'
import { cloudWords } from './answer'
import { clock } from './format'
import { GearIcon } from './GearIcon'
import type { Section } from './sections'
import { Showers } from './Showers'
import { FACING_HEIGHT, SkyMap } from './SkyMap'
import { Term } from './Term'
import type { NightTime } from './useNightTime'
import { useSky } from './useSky'
import { LEVELS, useSkyChoices } from './useSkyLevel'

const GEAR_TITLES: Record<Gear, string> = { eyes: 'With just your eyes', binoculars: 'With binoculars', telescope: 'With a small telescope' }
const GEAR_CHOICES: Record<Gear, string> = { eyes: 'Just your eyes', binoculars: 'Binoculars', telescope: 'Small telescope' }
const SHOW_FIRST = 4

function TargetList({ gear, targets, zone, selected, onShow }: {
  gear: Gear; targets: Target[]; zone: string; selected: string | null; onShow: (target: Target) => void
}) {
  const [all, setAll] = useState(false)
  const shown = all ? targets : targets.slice(0, SHOW_FIRST)
  return (
    <section aria-labelledby={`gear-${gear}`} className="gear">
      <h3 id={`gear-${gear}`}><GearIcon gear={gear} />{GEAR_TITLES[gear]}</h3>
      {targets.length === 0 && (
        <p className="muted">
          {gear === 'eyes' ? 'Nothing stands out' : 'Nothing more to find with these'} in these hours. Try the whole night, or a darker sky.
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
  section: Section
  onOpen: (section: Section) => void
}

export function WhatToSee(props: Props) {
  const { data, failed, retry } = useSky()
  return (
    <div className="see" hidden={props.section !== 'look' && props.section !== 'map'}>
      {data ? (
        <SkyGuide {...props} data={data} />
      ) : failed ? (
        <p>The star map didn’t load. <button type="button" className="link" onClick={retry}>Try again</button></p>
      ) : (
        <p className="map-waiting">Loading the star map…</p>
      )}
    </div>
  )
}

/** The map, then the choices both sections share, then the list. */
function SkyGuide({ night, place, time, forecast, data, section, onOpen }: Props & { data: SkyData }) {
  const key = placeKey(place)
  const { zone } = place
  const { level, chosen } = useSkyChoices([key])[0]!
  const best = forecast?.best ?? null
  const cloud = best?.cloud ?? (forecast?.everDark ? 100 : null)
  // On a poor night the "best" hours aren't worth planning around.
  const [span, setSpan] = useState<'best' | 'night' | null>(null)
  const useBest = best !== null && (span ?? (forecast!.rating === 'poor' ? 'night' : 'best')) === 'best'

  const [gear, setGear] = useState<Gear>('eyes')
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
    // Open the map first, so it's there to move to.
    flushSync(() => {
      setSelected(target)
      time.setMs(ms)
      setView({ altitude: Math.min(80, altitude), azimuth, field: 60 })
      onOpen('map')
    })
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    mapRef.current?.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' })
    mapRef.current?.focus({ preventScroll: true })
  }

  return (
    <>
      <div hidden={section !== 'map'}>
        <SkyMap
          data={data} night={night} place={place} level={level} time={time} view={view} onView={setView}
          targets={targets} selected={selected} mapRef={mapRef}
        />
        <p className="map-list-link">
          <button type="button" className="link" onClick={() => onOpen('look')}>See the list of what’s worth finding</button>
        </p>
      </div>

      <div className="see-options">
        <fieldset>
          <legend>How dark is your sky?</legend>
          <div className="choices">
            {LEVELS.map(({ level: value, name, hint }) => (
              <label key={value}>
                <input
                  type="radio" name="sky-level" value={value} checked={level === value}
                  onChange={() => saveSkyLevel(key, value)}
                />
                <span><strong>{name}</strong>{hint}</span>
              </label>
            ))}
          </div>
          <p className="muted">
            {chosen
              ? 'This is your choice, not a measurement.'
              : `We’ve assumed ${level === 'country' ? 'countryside, as this is an official dark sky place' : 'a town'}. Pick what matches your sky on a clear, moonless night.`}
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
            <p className="muted">Weather data by <a href="https://open-meteo.com/">Open-Meteo.com</a></p>
          </fieldset>
        )}
      </div>
      {cloud !== null && cloud >= 50 && (
        <p className="note">Everything here is up, but {cloudWords(cloud)} is forecast, so you may not see it.</p>
      )}

      <div hidden={section !== 'look'}>
        <fieldset className="gear-choice">
          <legend>What will you use?</legend>
          <div className="choices">
            {GEAR.map((value) => {
              const count = targets.filter((t) => t.gear === value).length
              return (
                <label key={value}>
                  <input type="radio" name="gear" checked={gear === value} onChange={() => setGear(value)} />
                  <span><strong>{GEAR_CHOICES[value]}</strong>{count === 0 ? 'Nothing to add' : `${count} ${value === 'eyes' ? 'to find' : 'more to find'}`}</span>
                </label>
              )
            })}
          </div>
        </fieldset>
        <TargetList
          key={gear} gear={gear} zone={zone} selected={selected?.id ?? null} onShow={show}
          targets={targets.filter((t) => t.gear === gear)}
        />
        <p className="muted see-notes">
          A{' '}
          <Term meaning="Hold your arm out straight and make a fist. It covers about 10° of sky, whatever your size, because people with bigger hands have longer arms.">
            fist at arm’s length
          </Term>{' '}
          covers about 10° of sky, and three fingers about 5°. Whether you’ll see something is our estimate from its brightness,
          height, the Moon, twilight and the sky you chose.
        </p>
        <Showers night={night} place={place} moments={moments} level={level} />
      </div>
    </>
  )
}
