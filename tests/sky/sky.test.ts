import { DefineStar, Body, Equator, Horizon, Observer as LibraryObserver } from 'astronomy-engine'
import { describe, expect, it } from 'vitest'
import { HOUR, starToHorizontal, sunAltitude, toHorizontal, precess } from '../../src/engine'
import { separation } from '../../src/engine/angles'
import { DOUBLES, OBJECTS, PATTERNS } from '../../src/sky/catalogue'
import { handWidths, nearestGuide, sideOf, whereToLook } from '../../src/sky/guide'
import { airMass, faintestAt, fromNanolamberts, moonlight, starLimit, surfaceFor, toNanolamberts } from '../../src/sky/limits'
import { camera, groundVector, skyTurner, starVector, toDirection } from '../../src/sky/projection'
import { SHOWERS, hourlyRate, isActive, nextShower, peakNear, rateInWords, showerNight, showersOn } from '../../src/sky/showers'
import { nightMoments } from '../../src/sky/targets'
import { Errors, PLACES, place } from '../engine/helpers'
import { SKY, nightAt, targets } from './helpers'

const NO_MOON = { altitude: -30, azimuth: 0, phaseAngle: 180 }

describe('the star data', () => {
  it('has every star and object the app names', () => {
    const names = new Set(SKY.stars.map((s) => s.name))
    for (const name of [...PATTERNS.flatMap((p) => p.stars), ...DOUBLES.map((d) => d.star)]) expect(names, name).toContain(name)
    expect(SKY.objects.map((o) => o.id).sort()).toEqual(Object.keys(OBJECTS).sort())
  })
  it('is sorted brightest first, with nothing listed twice', () => {
    expect(SKY.stars[0]!.name).toBe('Sirius')
    SKY.stars.slice(1).forEach((s, i) => expect(s.magnitude).toBeGreaterThanOrEqual(SKY.stars[i]!.magnitude))
    const bright = SKY.stars.filter((s) => s.magnitude < 3)
    const pairs = bright.flatMap((a, i) => bright.slice(i + 1).filter((b) => separation(a.ra, a.dec, b.ra, b.dec) < 0.001))
    expect(pairs).toEqual([])
  })
  it('draws every constellation line between real stars', () => {
    const points = SKY.constellations.flatMap((c) => c.lines.flat())
    expect(points.length).toBeGreaterThan(800)
    // The faintest line stars are just below the cut, so allow a few.
    const missing = points.filter((p) => !SKY.stars.some((s) => separation(s.ra, s.dec, p.ra, p.dec) < 0.05))
    expect(missing.length / points.length).toBeLessThan(0.02)
  })
})

describe('the map', () => {
  it('puts stars where a trusted library does', () => {
    const errors = new Errors()
    const bright = SKY.stars.filter((s) => s.name && s.magnitude < 2)
    for (const p of PLACES) for (const when of ['2027-01-02T20:00Z', '2027-06-21T23:00Z', '2030-10-05T03:00Z']) {
      const ms = Date.parse(when)
      const turn = skyTurner(p, ms)
      for (const s of bright) {
        DefineStar(Body.Star1, s.ra / 15, s.dec, 1000)
        const where = new LibraryObserver(p.latitude, p.longitude, 0)
        const eq = Equator(Body.Star1, new Date(ms), where, true, true)
        const theirs = Horizon(new Date(ms), where, eq.ra, eq.dec)
        const ours = toDirection(turn(starVector(precess(s, ms))))
        errors.add(separation(ours.azimuth, ours.altitude, theirs.azimuth, theirs.altitude), `${s.name} from ${p.name}`)
      }
    }
    errors.report('Star positions on the map against astronomy-engine', '°')
    expect(errors.max).toBeLessThan(0.02)
  })
  it('agrees with the engine', () => {
    const p = place('Sydney')
    const ms = Date.parse('2027-03-01T12:00Z')
    const s = SKY.stars[0]!
    const a = toDirection(skyTurner(p, ms)(starVector(precess(s, ms))))
    const b = starToHorizontal(s, p, ms)
    expect(separation(a.azimuth, a.altitude, b.azimuth, b.altitude)).toBeLessThan(1e-9)
  })
  it.each([[0, 180, 90], [35, 180, 100], [90, 180, 190], [60, 20, 30]])('turns taps back into directions (height %d, facing %d)', (altitude, azimuth, field) => {
    const c = camera({ altitude, azimuth, field }, 800, 500)
    for (const [dx, dy] of [[0, 0], [90, -40], [-150, 80]] as const) {
      const point = { x: 400 + dx, y: 250 + dy }
      const back = c.project(groundVector(c.unproject(point)))!
      expect(back.x).toBeCloseTo(point.x, 6)
      expect(back.y).toBeCloseTo(point.y, 6)
    }
  })
  it('has west on the right when you face south, and east on the left', () => {
    const c = camera({ altitude: 30, azimuth: 180, field: 100 }, 800, 500)
    expect(c.project(groundVector({ altitude: 30, azimuth: 220 }))!.x).toBeGreaterThan(400)
    expect(c.project(groundVector({ altitude: 30, azimuth: 140 }))!.x).toBeLessThan(400)
    expect(c.project(groundVector({ altitude: 50, azimuth: 180 }))!.y).toBeLessThan(250)
  })
  it('draws the horizon where the horizon is', () => {
    for (const altitude of [5, 40, 90]) {
      const c = camera({ altitude, azimuth: 200, field: 120 }, 900, 500)
      const h = c.horizon
      if (!('radius' in h)) throw new Error('expected a circle')
      for (let azimuth = 0; azimuth < 360; azimuth += 30) {
        const p = c.project(groundVector({ altitude: 0, azimuth }))
        if (p) expect(Math.hypot(p.x - h.x, p.y - h.y) / h.radius).toBeCloseTo(1, 6)
      }
    }
  })
})

describe('how faint you can see', () => {
  it('matches published conversions', () => {
    // Garstang (1989): 79.0 nanolamberts is 21.587 magnitudes per square arcsecond.
    expect(fromNanolamberts(79)).toBeCloseTo(21.587, 2)
    expect(toNanolamberts(fromNanolamberts(500))).toBeCloseTo(500, 6)
    expect(starLimit(surfaceFor(5.2))).toBeCloseTo(5.2, 9)
    // Kasten and Young (1989): 1.994 at 30 degrees and about 38 at the horizon.
    expect(airMass(90)).toBeCloseTo(1, 2)
    expect(airMass(30)).toBeCloseTo(1.994, 2)
    expect(airMass(0)).toBeCloseTo(38, 0)
  })
  it('a full Moon turns a very dark sky into a washed-out one', () => {
    const dark = 79
    const lit = fromNanolamberts(dark + moonlight(0, 60, 45, 60, 0.172))
    expect(lit).toBeGreaterThan(17.5)
    expect(lit).toBeLessThan(18.8)
    const quarter = fromNanolamberts(dark + moonlight(90, 60, 45, 60, 0.172))
    expect(quarter).toBeGreaterThan(lit + 1.5)
    expect(moonlight(0, 60, -1, 60)).toBe(0)
  })
  it('gets worse with street lights, twilight and lower heights', () => {
    const at = (sky: 'city' | 'country', sun: number, altitude: number) => faintestAt(sky, sun, NO_MOON, altitude, 90)
    expect(at('country', -30, 90)).toBeCloseTo(6.5, 2)
    expect(at('city', -30, 90)).toBeCloseTo(4, 2)
    expect(at('country', -10, 90)).toBeLessThan(4)
    expect(at('country', -30, 15)).toBeLessThan(6)
  })
})

describe('directions', () => {
  it('uses hands and compass points', () => {
    expect(handWidths(10)).toBe('one fist')
    expect(handWidths(26)).toBe('two and a half fists')
    expect(handWidths(5)).toBe('three finger-widths')
    expect(whereToLook({ altitude: 31, azimuth: 178 })).toBe('Face south and look three fists up from the horizon (31°)')
    expect(whereToLook({ altitude: 86, azimuth: 10 })).toBe('Almost straight overhead')
  })
  it('knows left from right, even across north', () => {
    expect(sideOf({ altitude: 30, azimuth: 355 }, { altitude: 30, azimuth: 10 })).toBe('to the right of')
    expect(sideOf({ altitude: 30, azimuth: 180 }, { altitude: 45, azimuth: 180 })).toBe('above')
    expect(sideOf({ altitude: 40, azimuth: 180 }, { altitude: 30, azimuth: 165 })).toBe('below and to the left of')
  })
  it('leads to the Pleiades from Aldebaran, flipped in the south', () => {
    const pleiades = SKY.objects.find((o) => o.id === 'M45')!
    const say = (name: string, when: string) => {
      const p = place(name)
      const ms = Date.parse(when)
      return nearestGuide(toHorizontal(precess(pleiades, ms), p, ms), SKY.stars, p, ms)
    }
    expect(say('Keswick', '2027-01-02T20:30Z')).toMatch(/^about one and a half fists .*right of the bright star Aldebaran in Taurus$/)
    expect(say('Sydney', '2027-01-02T11:00Z')).toMatch(/left of the bright star Aldebaran in Taurus$/)
  })
})

describe('what to look at', () => {
  const ids = (list: Array<{ id: string }>) => list.map((t) => t.id)
  it('suits the place and season', () => {
    const north = ids(targets('Keswick', '2027-01-06T20:00Z', 'country'))
    expect(north).toEqual(expect.arrayContaining(['orions-belt', 'M45', 'M42', 'M31', 'jupiter']))
    expect(north).not.toContain('NGC5139')
    expect(north).not.toContain('southern-cross')
    const south = ids(targets('Sydney', '2027-01-06T12:00Z', 'country'))
    expect(south).toEqual(expect.arrayContaining(['orions-belt', 'M42', 'NGC0104', 'ESO056-115']))
    expect(south).not.toContain('plough')
    expect(south).not.toContain('M81')
  })
  it('asks for more equipment under a brighter sky', () => {
    const gear = (sky: 'city' | 'country') => targets('Keswick', '2027-01-06T20:00Z', sky).find((t) => t.id === 'M31')!.gear
    expect(gear('country')).toBe('eyes')
    expect(gear('city')).toBe('binoculars')
    expect(targets('Keswick', '2027-01-06T20:00Z', 'city').length).toBeLessThan(targets('Keswick', '2027-01-06T20:00Z', 'country').length)
  })
  it('drops faint things when the Moon is bright, but keeps bright ones', () => {
    const faint = ['M33', 'M101', 'M51', 'M1']
    const dark = ids(targets('Keswick', '2027-01-07T20:00Z', 'village'))
    const moonlit = ids(targets('Keswick', '2027-01-22T20:00Z', 'village'))
    expect(faint.filter((id) => dark.includes(id)).length).toBeGreaterThan(faint.filter((id) => moonlit.includes(id)).length)
    expect(moonlit).toEqual(expect.arrayContaining(['moon', 'orions-belt', 'M45']))
    expect(dark).not.toContain('moon')
  })
  it('offers no galaxies on a June night that never gets dark', () => {
    const june = targets('Edinburgh', '2027-06-21T22:00Z', 'country')
    expect(ids(june)).not.toContain('M31')
    expect(ids(june)).toContain('summer-triangle')
  })
  it('never directs you to a star from itself', () => {
    const mizar = targets('Keswick', '2027-01-06T20:00Z', 'town').find((t) => t.id === 'mizar')!
    expect(mizar.find).not.toContain('bright star Mizar')
  })
  it('only suggests times when the target is up and the sky is dark enough, everywhere', () => {
    let checked = 0
    for (const p of PLACES) for (const when of ['2027-01-15', '2027-04-15', '2027-07-15', '2027-10-15']) {
      for (const t of targets(p.name, `${when}T12:00Z`, 'town')) {
        checked++
        expect(t.window.end - t.window.start, t.name).toBeGreaterThan(0)
        expect(t.best.ms).toBeGreaterThanOrEqual(t.window.start)
        expect(t.best.ms).toBeLessThanOrEqual(t.window.end)
        expect(t.best.altitude, `${t.name} from ${p.name}`).toBeGreaterThan(t.fixed ? 14.9 : 4.9)
        expect(sunAltitude(t.best.ms, p), t.name).toBeLessThan(-5.9)
        if (t.fixed) for (const ms of [t.window.start, t.window.end]) {
          expect(starToHorizontal(t.fixed, p, ms).altitude, t.name).toBeGreaterThan(14.9)
        }
      }
    }
    expect(checked).toBeGreaterThan(300)
  })
})

describe('meteor showers', () => {
  const shower = (name: string) => SHOWERS.find((s) => s.name === name)!
  it('peaks when the International Meteor Organization says', () => {
    const errors = new Errors()
    // From the text of the 2027 calendar, which rounds most of these to the hour.
    const published = {
      Quadrantids: '2027-01-04T03:25Z', Lyrids: '2027-04-23T01:40Z', Perseids: '2027-08-13T08:00Z',
      Draconids: '2027-10-09T07:00Z', Leonids: '2027-11-18T06:00Z', Geminids: '2027-12-14T20:00Z', Ursids: '2027-12-23T04:00Z',
    }
    for (const [name, when] of Object.entries(published)) {
      errors.add((peakNear(shower(name), Date.parse(when) + 20 * 24 * HOUR) - Date.parse(when)) / HOUR, name)
    }
    errors.report('Meteor shower peaks against the IMO 2027 calendar', 'hours')
    expect(errors.max).toBeLessThan(1.5)
    // The calendar gives 09h for the Eta Aquariids, but its own solar longitude
    // of 45.5 is reached about six hours later. The peak is several days wide.
    const eta = peakNear(shower('Eta Aquariids'), Date.parse('2027-05-06T09:00Z'))
    expect(Math.abs(eta - Date.parse('2027-05-06T09:00Z')) / HOUR).toBeLessThan(7)
  })
  it('gives the headline rate only for a perfect sky', () => {
    expect(hourlyRate({ zhr: 100, r: 2.2 }, 90, 6.5)).toBeCloseTo(100)
    expect(hourlyRate({ zhr: 100, r: 2.2 }, 30, 6.5)).toBeCloseTo(50)
    expect(hourlyRate({ zhr: 100, r: 2 }, 90, 5.5)).toBeCloseTo(50)
    expect(hourlyRate({ zhr: 100, r: 2 }, -5, 6.5)).toBe(0)
  })
  it('is realistic about moonlight: the 2027 Geminids fall at full Moon', () => {
    const geminids = (when: string) => {
      const { night, at } = nightAt('Keswick', when)
      return showerNight(shower('Geminids'), night, nightMoments(night, at), 'country', at)
    }
    const moonlit = geminids('2027-12-14T20:00Z')
    expect(moonlit.isPeakNight).toBe(true)
    expect(moonlit.moonlit).toBe(true)
    expect(moonlit.rate!).toBeLessThan(50)
    // In 2026 the peak came just after new Moon.
    const dark = geminids('2026-12-14T20:00Z')
    expect(dark.isPeakNight).toBe(true)
    expect(dark.rate!).toBeGreaterThan(100)
    expect(dark.rate!).toBeLessThanOrEqual(150)
  })
  it('gives no number away from the peak, and none when the radiant never rises', () => {
    const { night, at } = nightAt('Keswick', '2027-08-05T22:00Z')
    const perseids = showersOn(night, nightMoments(night, at), 'village', at).find((s) => s.shower.name === 'Perseids')!
    expect(perseids).toMatchObject({ isPeakNight: false, rate: null })
    const south = nightAt('Sydney', '2027-12-23T12:00Z')
    expect(showerNight(shower('Ursids'), south.night, nightMoments(south.night, south.at), 'country', south.at).best).toBeNull()
  })
  it('handles showers that cross the new year, and finds the next one', () => {
    expect(isActive(shower('Quadrantids'), '2026-12-31')).toBe(true)
    expect(isActive(shower('Quadrantids'), '2027-01-12')).toBe(true)
    expect(isActive(shower('Quadrantids'), '2027-01-13')).toBe(false)
    expect(nextShower(Date.parse('2027-01-05')).shower.name).toBe('Lyrids')
    const wrap = nextShower(Date.parse('2027-12-28'))
    expect(wrap.shower.name).toBe('Quadrantids')
    expect(new Date(wrap.peakAt).toISOString().slice(0, 10)).toBe('2028-01-04')
  })
  it('words rates loosely', () => {
    expect(rateInWords(0.4)).toBe('one an hour or fewer')
    expect(rateInWords(17)).toBe('about 15 an hour')
    expect(rateInWords(104)).toBe('about 100 an hour')
  })
})
