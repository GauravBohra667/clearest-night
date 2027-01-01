import { useEffect, useMemo, useState } from 'react'
import { isValidZone } from '../engine'
import { loadCompared, saveCompared, tidy } from '../places/compared'
import { EXAMPLE_PLACE, loadPlace, placeKey, savePlace, type Place } from '../places/place'
import { readShared, type Shared } from '../share/link'
import { PlaceSearch } from './PlaceSearch'
import { PlaceView, type Origin } from './PlaceView'
import { setRedMode, useRedMode } from './redMode'
import { SectionMenu } from './SectionMenu'
import { useSection } from './sections'
import { UpdateNotice } from './UpdateNotice'

function useNow(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const update = () => setNow(Date.now())
    const timer = setInterval(update, 60_000)
    document.addEventListener('visibilitychange', update)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])
  return now
}

interface Shown {
  place: Place
  origin: Origin
  /** The night a shared link asked for. */
  night: string | null
}

const fromLink = ({ place, night }: Shared): Shown => ({ place, night, origin: 'shared' })

function openingPlace(): Shown {
  const shared = readShared(window.location.hash, isValidZone)
  if (shared) return fromLink(shared)
  const saved = loadPlace(isValidZone)
  return { place: saved ?? EXAMPLE_PLACE, origin: saved ? 'own' : 'example', night: null }
}

export function App() {
  const now = useNow()
  const [{ place, origin, night }, setShown] = useState(openingPlace)
  const red = useRedMode()
  const { section, open, restart } = useSection()
  const [answer, setAnswer] = useState('')
  const [compared, setCompared] = useState(() => loadCompared(isValidZone))
  const others = useMemo(() => tidy(compared, place), [compared, place])

  useEffect(() => {
    const onLink = () => {
      const shared = readShared(window.location.hash, isValidZone)
      if (shared) setShown(fromLink(shared))
    }
    window.addEventListener('hashchange', onLink)
    return () => window.removeEventListener('hashchange', onLink)
  }, [])

  function choosePlace(next: Place) {
    setShown({ place: next, origin: 'own', night: null })
    savePlace(next)
    // A new place starts with its answer, and any shared link no longer applies.
    restart()
  }

  /** Keeps the night on screen, unlike choosing a place afresh. */
  function keepShared() {
    setShown((shown) => ({ ...shown, origin: 'own' }))
    savePlace(place)
    restart()
  }

  function changeCompared(next: Place[]) {
    setCompared(next)
    saveCompared(next)
  }

  /** Swap the main place with one it's compared to, so neither is lost. */
  function makeMain(next: Place) {
    changeCompared([place, ...others.filter((p) => p !== next)])
    choosePlace(next)
  }

  return (
    <>
      <header className="top">
        <p className="brand">
          <img src="/favicon.svg" alt="" width="40" height="40" />
          Clearest Night
        </p>
        <button type="button" className="button red-button" aria-pressed={red} onClick={() => setRedMode(!red)}>Red night mode</button>
        <PlaceSearch onChoose={choosePlace} />
        {red && (
          <p className="red-note">
            Red light helps your eyes stay used to the dark. Turn your screen’s brightness right down too. Menus drawn by your
            device, such as the date picker, may not turn red.
          </p>
        )}
      </header>
      <SectionMenu section={section} onOpen={open} />

      <main>
        <p className="visually-hidden" role="status">{answer}</p>
        <PlaceView
          key={`${placeKey(place)}${place.name}${night}`} place={place} origin={origin} sharedNight={night} onKeep={keepShared} now={now} onAnswer={setAnswer}
          section={section} onOpen={open} others={others} onOthers={changeCompared} onMakeMain={makeMain}
        />
        <p className="warning">
          <strong>Never look at the Sun</strong> through binoculars or a telescope, even when it’s low. It can blind you
          instantly.
        </p>
      </main>

      <footer>
        <p>
          Times are local to {place.name === 'My location' ? 'your location' : place.name} and assume a flat horizon.
          Hills, trees and street lights aren’t counted.
        </p>
        <p>No accounts, adverts or tracking. Made by <a href="https://github.com/GauravBohra667">Gaurav Bohra</a>.</p>
        <details className="more">
          <summary>Your privacy</summary>
          <p>
            Two things are sent to <a href="https://open-meteo.com/en/terms">Open-Meteo</a>: what you type in a search box, and the
            coordinates of each place you open or compare, rounded to about 1 km, to get its weather. Open-Meteo may keep these in its
            server logs for up to 90 days. If you type a UK postcode, it goes to <a href="https://postcodes.io/">postcodes.io</a> instead,
            which doesn’t say how long it keeps searches. Only the first half of a postcode is saved or shared, such as CA12.
            Your places, how dark you say they are and their last forecasts are saved on this device. If you share a night, its place
            goes in the link after a # sign, which browsers don’t send to our server.
          </p>
        </details>
        <details className="more">
          <summary>Credits and licences</summary>
          <p>
            Forecasts by <a href="https://open-meteo.com/">Open-Meteo.com</a>, including{' '}
            <a href="https://www.ecmwf.int/">ECMWF</a> ensemble data (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>),
            turned into scores by us. Place names from <a href="https://www.geonames.org/">GeoNames</a> (CC BY 4.0). UK postcodes from{' '}
            <a href="https://postcodes.io/docs/licences">postcodes.io</a>, and contain Ordnance Survey, Royal Mail, National Statistics and NRS
            data © Crown copyright, Royal Mail copyright and database right 2025. Stars from the{' '}
            <a href="https://github.com/astronexus/HYG-Database">HYG Database</a> and objects from{' '}
            <a href="https://github.com/mattiaverga/OpenNGC">OpenNGC</a> (both adapted,{' '}
            <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>). Constellation lines from{' '}
            <a href="https://github.com/ofrohn/d3-celestial">d3-celestial</a> (<a href="/data/DATA-LICENCES.md">BSD-3-Clause</a>). Meteor shower
            figures from the <a href="https://www.imo.net/">International Meteor Organization</a>’s 2027 calendar. Planet orbits from{' '}
            <a href="https://ssd.jpl.nasa.gov/planets/approx_pos.html">NASA JPL</a>.
          </p>
        </details>
      </footer>
      <UpdateNotice />
    </>
  )
}
