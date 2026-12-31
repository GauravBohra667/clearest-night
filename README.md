# Clearest Night

**Live app:** not published yet.

People go stargazing on the wrong night. Clearest Night takes a place and answers one question first: which night this week, and which hours?

It scores every hour of the next seven nights from cloud, moonlight, darkness, humidity and wind, then says how far to trust the forecast. If every night looks poor, it says so. You also get the dark hours, the Moon and the planets you can see with your own eyes.

![The app on a computer, showing the best night for Keswick with its hours, score and confidence](docs/desktop.png)

<img src="docs/mobile.png" alt="The app on a phone" width="320">

## The maths

All the astronomy is written from scratch in [`src/engine`](src/engine), as pure functions with no network, interface or clock access.

| What | How |
|---|---|
| Time | Julian dates, Delta T, and Greenwich and local sidereal time |
| Height and direction | Spherical trigonometry, precession, nutation, and Saemundsson's refraction formula |
| Sun | Meeus' solar theory. Sunset is when the centre is 0.833° below the horizon; twilight ends at 6°, 12° and 18° |
| Moon | The 120 main terms of the ELP-2000/82 lunar theory, then shifted from the Earth's centre to where you're standing |
| Planets | NASA JPL's orbital elements. Kepler's equation, `M = E − e sin E`, is solved with Newton's method: `E ← E − (E − e sin E − M) / (1 − e cos E)` |
| Rise, set and twilight | Sampling every 10 minutes, then repeated halving. Turning points are checked too, so brief polar sunrises aren't missed |

A "night" runs from local noon to noon, so 1am belongs to the evening before and clock changes are handled.

## How the score works

`score = 100 × cloud × darkness × moonlight × humidity × wind`

Each factor runs from 0 to 1. Because they multiply, good conditions can't hide a bad one: with 80% cloud, an otherwise perfect hour scores 12.

| Factor | Keeps all its points | Loses points |
|---|---|---|
| Cloud | 0% cover | 0.8 at 25%, 0.4 at 50%, 0.12 at 80%, 0 at 100% |
| Darkness | Sun 18° or more below the horizon | 0.45 at 12° below, 0 at 6° below |
| Moonlight | Moon below the horizon | Up to 0.45 for a full Moon overhead: `1 − 0.55 × lit × √sin(height)` |
| Humidity | 75% or less | 0.92 at 90%, 0.75 at 100% |
| Wind | 15 km/h or less | 0.85 at 30 km/h, 0.2 at 80 km/h |

- **Best hours** are the longest run that stays close to the night's best hour. The night's score is their average, with up to 15% off if there are fewer than three.
- **50 or more** is worth going out for.
- **Cloud** blends Open-Meteo's detailed forecast with the average of 51 ECMWF ensemble runs. The average counts for 30% tonight, rising to 80% by the end of the week.
- **Confidence** is how many of the 51 runs give the same verdict, with a ceiling that drops for later nights. If fewer than a quarter back a night, it can't score above 49.

The weights, blend and ceilings are judgements. They haven't been checked against real observing nights. The code is in [`src/scoring`](src/scoring).

## How accurate the astronomy is

These are measured by the test suite, not estimated. Run `npm test` to see them.

| Checked against | Quantity | Worst error |
|---|---|---|
| NASA JPL Horizons, 12 dates from 2026 to 2030 | Sun | 0.010° |
| | Moon | 0.002° |
| | Mercury, Venus, Mars, Uranus, Neptune | 0.016° |
| | Jupiter | 0.043° |
| | Saturn | 0.075° |
| | Planet brightness | 0.13 magnitudes |
| US Naval Observatory, 15 place-dates | Sunrise, sunset and civil twilight | 0.5 minutes |
| | Moonrise and moonset | 0.4 minutes |
| [astronomy-engine](https://github.com/cosinekitty/astronomy), 9 places over 5 years | Sun, Moon and all planets | 0.078° (Saturn) |
| | Astronomical twilight | 0.4 minutes |
| | Rises in Tromsø, where the Sun and Moon skim the horizon | 0.5 minutes |

For scale, the full Moon is about 0.5° wide. The Naval Observatory publishes to the nearest minute, so half a minute is as close as that check can get.

The tests also include worked examples from Jean Meeus' *Astronomical Algorithms*, and cover both hemispheres, all seasons, UK and Lord Howe Island clock changes, midnight sun and polar night. `astronomy-engine` is used only in the tests. Browser tests run at desktop and phone sizes and cover keyboard use, accessibility rules, offline use, service failures and updates. They use a stand-in weather service, so results don't depend on the day.

## Privacy

No accounts, adverts, cookies or tracking. Scores and sky positions are worked out on your device. Two things are sent, both to [Open-Meteo](https://open-meteo.com/en/terms): the text you type in the search box, and the place's coordinates rounded to two decimals (about 1 km). Open-Meteo may keep these in its server logs for up to 90 days. Your last place and up to five recent forecasts are saved on your device.

## Limitations

- Cloud forecasts more than three or four days ahead often change. Local fog, valley mist and thin high cloud are easily missed, so look outside before you set off.
- All 51 ensemble runs come from one weather model, so they can be wrong together.
- The free weather service has no uptime guarantee. If it's down, the app shows your last forecast with its age, or the sky alone.
- It assumes a flat horizon. Hills, trees, buildings and street lights aren't counted.
- Real refraction varies with the weather, which can move sunset by a minute or so, and by more near the poles.
- Whether you can see a planet is judged with simple height and twilight rules.
- Dates are limited to 2000 to 2049, within the range of JPL's orbital elements.

**Never look at the Sun through binoculars or a telescope.**

## Run it yourself

You need [Node.js](https://nodejs.org) 22 or newer.

```sh
npm install
npm run dev            # start the app
npm test               # engine, scoring and wording tests
npm run build
npx playwright install chromium
npm run test:browser   # browser tests, using the build
```

## Credits and licences

The code is under the [MIT licence](LICENSE). Data and other people's work keep their own terms:

- Weather: [Open-Meteo](https://open-meteo.com/), CC BY 4.0, including [ECMWF](https://www.ecmwf.int/) ensemble data. We turn it into scores
- Place search: [Open-Meteo](https://open-meteo.com/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), using [GeoNames](https://www.geonames.org/) data, CC BY 4.0
- Planet orbits: [E. M. Standish, NASA JPL](https://ssd.jpl.nasa.gov/planets/approx_pos.html)
- Formulas: Jean Meeus, *Astronomical Algorithms*, 2nd edition
- Test values: [NASA JPL Horizons](https://ssd.jpl.nasa.gov/horizons/) and the [US Naval Observatory](https://aa.usno.navy.mil/data/api)
- Typeface: [Figtree](https://github.com/erikdkennedy/figtree), SIL Open Font Licence 1.1
