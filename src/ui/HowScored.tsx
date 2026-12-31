export function HowScored() {
  return (
    <details className="more">
      <summary>How the score works, and its limits</summary>
      <div className="prose">
        <p>
          Each hour starts with 100 points. Cloud, twilight, moonlight, damp air and wind each take away a share of
          what’s left, so one bad thing can’t be hidden by good ones. With 80% cloud or more, an hour can’t score
          above 12.
        </p>
        <ul>
          <li>
            <strong>Cloud</strong> matters most: 25% cover keeps 80% of the points, and 50% cover keeps 40%. The figure
            blends a detailed forecast with the average of 51 runs of another. The average counts for 30% tonight, rising to 80%
            by the end of the week, when single forecasts are less reliable.
          </li>
          <li><strong>Darkness</strong> counts in full once the Sun is 18° below the horizon, and not at all until it’s 6° below.</li>
          <li><strong>The Moon</strong> can take up to 55%, depending on how much is lit and how high it is.</li>
          <li><strong>Humidity</strong> can take up to 25%, and <strong>wind</strong> up to 80% in a storm.</li>
        </ul>
        <p>
          The best hours are the longest run that stays close to the night’s best hour. A night’s score is the average of
          those hours, with up to 15% off if there are fewer than three. 50 or more is worth going
          out for. If fewer than a quarter of the 51 runs back a night, it can’t score above 49, however clear the main
          forecast looks.
        </p>
        <p>
          <strong>Confidence</strong> compares 51 runs of the ECMWF weather model, each started slightly differently, and
          counts how many give the same verdict. It’s capped further ahead because all the runs can be wrong together.
        </p>
        <p>
          These weights are our judgement, not science, and no one has checked them against real observing nights. The
          score doesn’t know about local fog, street lights, hills or trees, and it can’t see thin high cloud any better than
          the forecast can. Always look outside before you set off.
        </p>
      </div>
    </details>
  )
}
