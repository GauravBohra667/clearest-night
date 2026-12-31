import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'
import {
  NAKED_EYE_PLANETS, apparentAltitude, compassPoint, darknessAt, moonHorizontal, planetHorizontal, sunAltitude,
  type Horizontal, type Night,
} from '../engine'
import type { Place } from '../places/place'
import type { SkyData } from '../sky/data'
import type { SkyLevel } from '../sky/limits'
import { camera, clampView, skyTurner, starVector, toDirection, type View } from '../sky/projection'
import { whereIs, type Target } from '../sky/targets'
import { drawSky, prepareSky, type Drawn } from './drawSky'
import { clock } from './format'
import { DARKNESS_WORDS } from './NightTimeline'
import { useRedMode } from './redMode'
import type { NightTime } from './useNightTime'

export const WHOLE_SKY: Omit<View, 'azimuth'> = { altitude: 90, field: 205 }
const FACES = [['North', 0], ['East', 90], ['South', 180], ['West', 270]] as const
/** Tilted up a little, so the ground takes up less of the view. */
export const FACING_HEIGHT = 40
/** The cursor's corners squeeze in on a new target. They never go outwards, where its name is. */
const SQUEEZE = [0, -2, -4, -7, -4, -2, 0, 0]
/** How close a tap must be, in pixels. */
const REACH = 26

const heightText = ({ altitude, azimuth }: Horizontal) =>
  altitude < 0 ? 'below the horizon' : `${Math.round(apparentAltitude(altitude))}° up in the ${compassPoint(azimuth)}`

interface Props {
  data: SkyData
  night: Night
  place: Place
  level: SkyLevel
  time: NightTime
  view: View
  onView: (view: View) => void
  targets: Target[]
  selected: Target | null
  mapRef: RefObject<HTMLDivElement | null>
}

export function SkyMap({ data, night, place, level, time, view, onView, targets, selected, mapRef }: Props) {
  const { ms } = time
  const red = useRedMode()
  const canvas = useRef<HTMLCanvasElement>(null)
  const drawn = useRef<Drawn[]>([])
  const chosen = useRef<{ id: string | null; at: number }>({ id: null, at: 0 })
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [fontsReady, setFontsReady] = useState(false)
  /** What was tapped, true only for the moment and target it was tapped with. */
  const [tapped, setTapped] = useState<{ text: string; ms: number; selected: Target | null } | null>(null)
  const sky = useMemo(() => prepareSky(data, night.sun.darkestAt), [data, night.sun.darkestAt])

  useEffect(() => {
    void document.fonts.ready.then(() => setFontsReady(true))
    const box = mapRef.current
    if (!box) return
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect
      setSize({ width: Math.round(width), height: Math.round(height) })
    })
    observer.observe(box)
    return () => observer.disconnect()
  }, [mapRef])

  useEffect(() => {
    const element = canvas.current
    const ctx = element?.getContext('2d')
    if (!element || !ctx || size.width === 0) return
    const ratio = Math.min(3, window.devicePixelRatio || 1)
    element.width = size.width * ratio
    element.height = size.height * ratio
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    const draw = (reach: number) => {
      drawn.current = drawSky(ctx, size.width, size.height, { sky, observer: place, ms, view, level, targets, selected: selected?.id ?? null, red, reach })
    }
    // A new choice gets a cursor that squeezes in on it a few times, to catch the eye.
    const id = selected?.id ?? null
    if (id !== chosen.current.id) chosen.current = { id, at: performance.now() }
    const step = () => Math.floor((performance.now() - chosen.current.at) / 80)
    const moving = () => id !== null && step() < SQUEEZE.length * 3 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    draw(moving() ? SQUEEZE[step() % SQUEEZE.length]! : 0)
    if (!moving()) return
    const timer = setInterval(() => {
      const more = moving()
      draw(more ? SQUEEZE[step() % SQUEEZE.length]! : 0)
      if (!more) clearInterval(timer)
    }, 80)
    return () => clearInterval(timer)
  }, [sky, place, ms, view, level, targets, selected, size, fontsReady, red])

  const change = (next: Partial<View>) => onView(clampView({ ...view, ...next }))
  const turn = (right: number, up: number) => change({ azimuth: view.azimuth + right, altitude: view.altitude + up })
  const zoom = (by: number) => change({ field: view.field * by })
  const stride = view.field / 6

  // Zooming with a trackpad pinch or Ctrl and the wheel. The plain wheel still scrolls the page.
  const zoomRef = useRef(zoom)
  useEffect(() => { zoomRef.current = zoom })
  useEffect(() => {
    const box = mapRef.current
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey) return
      event.preventDefault()
      zoomRef.current(Math.exp(Math.max(-40, Math.min(40, event.deltaY)) / 150))
    }
    box?.addEventListener('wheel', onWheel, { passive: false })
    return () => box?.removeEventListener('wheel', onWheel)
  }, [mapRef])

  const fingers = useRef(new Map<number, { x: number; y: number }>())
  const moved = useRef(0)

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    if (fingers.current.size === 0) moved.current = 0
    fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const before = fingers.current.get(event.pointerId)
    if (!before) return
    const after = { x: event.clientX, y: event.clientY }
    const dx = after.x - before.x
    const dy = after.y - before.y
    moved.current += Math.hypot(dx, dy)
    const perPixel = 1 / camera(view, size.width, size.height).scale
    const other = [...fingers.current].find(([id]) => id !== event.pointerId)?.[1]
    fingers.current.set(event.pointerId, after)
    const next: Partial<View> = {}
    if (other) {
      const gap = (p: { x: number; y: number }) => Math.max(20, Math.hypot(p.x - other.x, p.y - other.y))
      next.field = view.field * (gap(before) / gap(after))
    }
    // Two fingers each report their own movement, so count half of each.
    const share = other ? 0.5 : 1
    // Looking high up, the same drag swings further round. Overhead, just spin gently.
    const spread = Math.max(0.35, Math.cos((view.altitude * Math.PI) / 180))
    next.azimuth = view.azimuth - (dx * perPixel * share) / spread
    // From the whole-sky view, dragging turns it like a dial instead of tipping it.
    if (view.field < 170) next.altitude = view.altitude + dy * perPixel * share
    change(next)
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    if (!fingers.current.delete(event.pointerId) || moved.current > 6 || event.type === 'pointercancel') return
    const box = event.currentTarget.getBoundingClientRect()
    const x = event.clientX - box.left
    const y = event.clientY - box.top
    const near = drawn.current
      .map((d) => ({ d, apart: Math.hypot(d.x - x, d.y - y) }))
      .filter(({ apart }) => apart < REACH)
      .sort((a, b) => a.apart + 3 * a.d.weight - (b.apart + 3 * b.d.weight))[0]?.d
    setTapped(near ? { text: `${near.name}: ${near.what}. It’s ${heightText(near.at)}.`, ms, selected } : null)
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const keys: Record<string, () => void> = {
      ArrowLeft: () => turn(-stride, 0), ArrowRight: () => turn(stride, 0), ArrowUp: () => turn(0, stride), ArrowDown: () => turn(0, -stride),
      '+': () => zoom(1 / 1.3), '=': () => zoom(1 / 1.3), '-': () => zoom(1.3),
    }
    const action = keys[event.key]
    if (!action) return
    event.preventDefault()
    action()
  }

  const tapText = tapped?.ms === ms && tapped.selected === selected ? tapped.text : null
  const isWhole = view.altitude > 80 && view.field > 170
  const facing = isWhole ? 'The whole sky, as if lying on your back' : `Facing ${compassPoint(view.azimuth)}`
  const stage = DARKNESS_WORDS[darknessAt(sunAltitude(ms, place))]
  const chosenText = selected && `${selected.name}: ${heightText(whereIs(selected, ms, place))} at ${clock(ms, place.zone)}.`

  return (
    <div className="map">
      <div
        ref={mapRef} className="map-view" role="group" tabIndex={0} aria-label="Sky map"
        aria-describedby="map-about map-keys" onKeyDown={onKeyDown}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
      >
        <canvas ref={canvas} aria-hidden="true" />
      </div>
      <p id="map-about" className="map-about">
        {facing} at {clock(ms, place.zone)}, {stage}. <span>Dashed circles are clusters, nebulae and galaxies from your list.</span>
      </p>
      <p id="map-keys" className="visually-hidden">
        Use the arrow keys to look around, and plus and minus to zoom. The same information is in the list below the map.
      </p>
      <div className="scrub map-scrub">
        <label className="row-name" htmlFor="map-time">Map time</label>
        <input
          id="map-time" type="range" min={0} max={time.steps} value={time.step}
          aria-valuetext={`${clock(ms, place.zone)}, ${stage}`} onChange={(event) => time.setStep(Number(event.target.value))}
        />
      </div>
      <div className="map-controls">
        <div role="group" aria-label="Which way to face">
          {FACES.map(([name, azimuth]) => (
            <button
              key={name} type="button" className="button" aria-pressed={!isWhole && Math.abs(((view.azimuth - azimuth + 540) % 360) - 180) < 22.5}
              onClick={() => change({ azimuth, altitude: FACING_HEIGHT, field: Math.min(view.field, 100) })}
            >
              {name}
            </button>
          ))}
          <button type="button" className="button" aria-pressed={isWhole} onClick={() => change({ ...WHOLE_SKY })}>Whole sky</button>
        </div>
        <div role="group" aria-label="Move the map">
          <button type="button" className="button" aria-label="Turn left" onClick={() => turn(-stride, 0)}>←</button>
          <button type="button" className="button" aria-label="Turn right" onClick={() => turn(stride, 0)}>→</button>
          <button type="button" className="button" aria-label="Look up" onClick={() => turn(0, stride)} disabled={view.altitude >= 90}>↑</button>
          <button type="button" className="button" aria-label="Look down" onClick={() => turn(0, -stride)} disabled={view.altitude <= 0}>↓</button>
          <button type="button" className="button" aria-label="Zoom in" onClick={() => zoom(1 / 1.4)}>+</button>
          <button type="button" className="button" aria-label="Zoom out" onClick={() => zoom(1.4)}>−</button>
        </div>
      </div>
      <p className="map-reading" role="status">
        {tapText ?? chosenText ?? 'Drag to look around. Tap a star or planet to see its name.'}
      </p>
      <SkyList data={data} place={place} ms={ms} />
    </div>
  )
}

/** The map in words. */
function SkyList({ data, place, ms }: { data: SkyData; place: Place; ms: number }) {
  const [open, setOpen] = useState(false)
  const rows = useMemo(() => {
    if (!open) return []
    const turn = skyTurner(place, ms)
    return [
      { name: 'The Moon', what: 'Moon', at: moonHorizontal(ms, place) as Horizontal },
      ...NAKED_EYE_PLANETS.map((name) => ({ name, what: 'Planet', at: planetHorizontal(name, ms, place) })),
      ...data.stars.filter((s) => s.name && s.magnitude < 1.7).map((s) => ({ name: s.name!, what: 'Star', at: toDirection(turn(starVector(s))) })),
      ...data.constellations.filter((c) => c.rank === 1).map((c) => ({ name: c.name, what: 'Constellation', at: toDirection(turn(starVector(c.label))) })),
    ].filter(({ at }) => at.altitude > 5)
  }, [open, data, place, ms])
  return (
    <details className="more" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>What’s up at {clock(ms, place.zone)}, as a list</summary>
      <div className="table-scroll" tabIndex={0} role="region" aria-label="What’s up, as a list">
        <table>
          <thead><tr><th scope="col">Name</th><th scope="col">What it is</th><th scope="col">Direction</th><th scope="col">Height</th></tr></thead>
          <tbody>
            {rows.map(({ name, what, at }) => (
              <tr key={`${what}${name}`}>
                <th scope="row">{name}</th><td>{what}</td><td>{compassPoint(at.azimuth)}</td><td>{Math.round(apparentAltitude(at.altitude))}°</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted">These are above the horizon, but twilight or street lights may hide the fainter ones.</p>
    </details>
  )
}
