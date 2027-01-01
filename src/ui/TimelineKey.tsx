import type { ReactNode } from 'react'
import { CLOUD_LEVELS } from './answer'
import { CloudIcon } from './CloudIcon'

interface Props {
  /** There's a forecast, so the chart has scores and cloud. */
  forecast: boolean
  best: boolean
  past: boolean
}

const Item = ({ sign, children }: { sign: ReactNode; children: ReactNode }) => (
  <li><span className="key-sign" aria-hidden="true">{sign}</span>{children}</li>
)

/** What everything on the hourly chart means, row by row. */
export function TimelineKey({ forecast, best, past }: Props) {
  return (
    <section className="key" aria-label="Key">
      <h3>Key</h3>
      <dl>
        {forecast && (
          <>
            <div>
              <dt>Score</dt>
              <dd>
                <p>The taller the bar, the better. 50 or more is worth going out for.</p>
                <ul>
                  {best && <Item sign={<i className="key-bar is-best" />}>Best hours</Item>}
                  <Item sign={<i className="key-bar" />}>{best ? 'Other hours' : 'One hour'}</Item>
                  {past && <Item sign={<i className="key-bar is-past" />}>Already over</Item>}
                </ul>
              </dd>
            </div>
            <div>
              <dt>Cloud</dt>
              <dd>
                <ul>
                  {CLOUD_LEVELS.map(({ level, words }) => <Item key={level} sign={<CloudIcon level={level} />}>{words}</Item>)}
                </ul>
              </dd>
            </div>
          </>
        )}
        <div>
          <dt>Darkness</dt>
          <dd>
            <ul>
              <Item sign={<i className="key-block sky-day" />}>Daylight</Item>
              <Item sign={<i className="key-block key-twilight" />}>Twilight</Item>
              <Item sign={<i className="key-block sky-dark" />}>Fully dark, best for stars</Item>
            </ul>
          </dd>
        </div>
        <div>
          <dt>Moon</dt>
          <dd><ul><Item sign={<i className="key-block key-moon" />}>Moon is up. A bright Moon hides faint stars</Item></ul></dd>
        </div>
      </dl>
    </section>
  )
}
