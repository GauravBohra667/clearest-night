# Clearest Night

**Live app:** not published yet.

People go stargazing on the wrong night. Clearest Night takes a place and tells you when it's worth going out.

This first version covers the sky itself: when it gets properly dark, what the Moon is doing and which planets you can see with your own eyes. Cloud forecasts and a "best night this week" answer come next.

![The app on a computer, showing dark hours and the Moon for Keswick](docs/desktop.png)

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

## How accurate it is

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

The tests also include worked examples from Jean Meeus' *Astronomical Algorithms*, and cover both hemispheres, all seasons, UK and Lord Howe Island clock changes, midnight sun and polar night. `astronomy-engine` is used only in the tests. Browser tests run at desktop and phone sizes and cover keyboard use, accessibility rules, offline use, service failures and updates.

## Privacy

No accounts, adverts, cookies or tracking. Everything is worked out on your device. The only thing sent is the text you type in the search box, which goes to [Open-Meteo](https://open-meteo.com/en/terms). Your last place is saved on your device, rounded to about 1 km.

## Limitations

- There's no weather yet, so check a forecast before going out.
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
npm test               # engine and wording tests
npm run build
npx playwright install chromium
npm run test:browser   # browser tests, using the build
```

## Credits and licences

The code is under the [MIT licence](LICENSE). Data and other people's work keep their own terms:

- Place search: [Open-Meteo](https://open-meteo.com/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), using [GeoNames](https://www.geonames.org/) data, CC BY 4.0
- Planet orbits: [E. M. Standish, NASA JPL](https://ssd.jpl.nasa.gov/planets/approx_pos.html)
- Formulas: Jean Meeus, *Astronomical Algorithms*, 2nd edition
- Test values: [NASA JPL Horizons](https://ssd.jpl.nasa.gov/horizons/) and the [US Naval Observatory](https://aa.usno.navy.mil/data/api)
- Typeface: [Figtree](https://github.com/erikdkennedy/figtree), SIL Open Font Licence 1.1
