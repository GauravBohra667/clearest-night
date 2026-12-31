import { DAY, toLocal, type Night } from '../engine'
import type { Place } from '../places/place'
import type { SkyLevel } from '../sky/limits'
import { nextShower, rateInWords, showersOn, type ShowerNight } from '../sky/showers'
import type { Moment } from '../sky/targets'
import { clock, longDate, shortDate } from './format'
import { Term } from './Term'

/** The date whose evening leads into the peak. */
function peakDate(peakAt: number, zone: string): string {
  const { year, month, day } = toLocal(peakAt - DAY / 2, zone)
  return new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10)
}

function PeakNight({ entry, zone }: { entry: ShowerNight; zone: string }) {
  const { shower, best, rate, moonlit, peakAt } = entry
  return (
    <div className="shower-peak">
      <h4>{shower.name}: peak night</h4>
      {best && rate !== null ? (
        <>
          <p>
            <strong>Expect {rateInWords(rate)} at best</strong>, around {clock(best.ms, zone)}.
            {moonlit && ' Bright moonlight will hide most of them.'}
          </p>
          <p className="muted">
            {shower.zhr >= 10 && (
              <>
                You may read “{shower.zhr} an hour”. That’s the{' '}
                <Term meaning="Astronomers compare showers by the rate one person would see in a perfectly dark sky with the shower’s starting point straight overhead. Real skies always give fewer.">
                  perfect-sky rate
                </Term>
                . Ours allows for your sky, the Moon and how high the shower gets.{' '}
              </>
            )}
            {shower.brief && `The strong part lasts only a few hours, centred on ${clock(peakAt, zone)}, so rates drop quickly either side.`}
          </p>
        </>
      ) : (
        <p>The part of the sky they come from doesn’t get high enough here while it’s dark, so expect very few.</p>
      )}
    </div>
  )
}

interface Props {
  night: Night
  place: Place
  moments: Moment[]
  level: SkyLevel
}

export function Showers({ night, place, moments, level }: Props) {
  const { zone } = place
  const active = showersOn(night, moments, level, place)
  const peaking = active.filter((s) => s.isPeakNight)
  const others = active.filter((s) => !s.isPeakNight)
  const next = nextShower(night.end)
  return (
    <section aria-labelledby="showers-title" className="showers">
      <h3 id="showers-title">Meteor showers</h3>
      {peaking.map((entry) => <PeakNight key={entry.shower.name} entry={entry} zone={zone} />)}
      {others.length > 0 && (
        <>
          <p>{peaking.length > 0 ? 'Also active, but away from their peaks:' : 'No shower peaks tonight. These are active, but expect far fewer than on their peak nights:'}</p>
          <ul>
            {others.map(({ shower, peakAt }) => (
              <li key={shower.name}>
                <strong>{shower.name}</strong>, {peakAt > night.end ? 'peaking on the night of' : 'which peaked on the night of'} {shortDate(peakDate(peakAt, zone))}
              </li>
            ))}
          </ul>
        </>
      )}
      {active.length === 0 && <p>No main showers are active on this night. You might still see a few stray meteors an hour in a dark sky.</p>}
      {!others.some((s) => s.shower === next.shower) && (
        <p>
          Next big one to plan for: <strong>{next.shower.name}</strong>, on the night of {longDate(peakDate(next.peakAt, zone))}.
        </p>
      )}
      <p className="muted">
        To watch meteors, lie back, look at the darkest part of the sky and give your eyes 20 minutes to adjust. You don’t need any equipment.
      </p>
    </section>
  )
}
