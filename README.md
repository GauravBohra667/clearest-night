# Clearest Night

**Live app: [clearest-night.pages.dev](https://clearest-night.pages.dev/)**

People go stargazing on the wrong night. Clearest Night takes a town, a UK postcode or your location and answers one question first: which night this week, and which hours?

It scores every hour of the next seven nights from cloud, moonlight, darkness, humidity and wind, then says how far to trust the forecast. If every night looks poor, it says so. Then it shows what to look for: an interactive sky map, targets for your eyes, binoculars or a small telescope with directions to find them, and realistic meteor shower rates. You can also compare up to five places on the same night, including 14 UK dark sky areas, and get a verdict such as "darker, but cloudier".

There's a red mode for using it outside, a calendar file, a picture or link to send to friends, and a panel that shows the working behind the numbers. Each part has its own section, one tap away in the menu.

![The app on a computer, showing the best night for Keswick with its hours, score and confidence](docs/desktop.png)

![The sky map, with the Pleiades circled above and to the right of Aldebaran](docs/map.png)

![Three places side by side with their scores, hours, cloud and a verdict](docs/compare.png)

![Red night mode, with everything on the page in shades of red](docs/red.png)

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

**Show the maths**, at the bottom of each night, lists these steps with the real numbers for the time you've picked, including each of Newton's guesses. The tests check that the last line is exactly the position the app uses.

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

## How it decides what you can see

1. You say how dark your sky is: city, town, village or countryside. These stand for a faintest visible star of magnitude 4, 5, 5.8 and 6.5. The app never guesses light pollution. Until you choose, it assumes a town and says so.
2. Moonlight brightens that sky using the Krisciunas and Schaefer (1991) model, from the Moon's phase, height and distance from the target. Twilight and the thickness of air you're looking through dim things further.
3. Binoculars add 3.5 magnitudes and a small telescope 5.5. Fuzzy objects must beat the limit by 1 to 2.5 magnitudes, because their light is spread out.
4. A target is listed only while it's high enough and bright enough, under the simplest equipment that works. Directions use fists at arm's length and the nearest bright star, worked out for your place and time.

**Meteor showers:** `rate = ZHR × sin(radiant height) ÷ r^(6.5 − faintest star)`. ZHR is the headline rate for a perfect sky. The app only gives a number on the peak night, because rates on other nights are too uncertain. For example, the 2027 Geminids are listed at 150 an hour, but they peak near full Moon, so the app expects under 50 from Keswick, even with a countryside sky.

The equipment and fuzziness allowances are rules of thumb. The code is in [`src/sky`](src/sky).

## How it compares places

The score covers weather, twilight and the Moon, but not how dark a place is. So the best choice also counts the sky you pick for each place:

1. A place scoring 50 or more always beats one that doesn't. Below 50, only the score counts, because a dark sky is no use under cloud.
2. Above 50, each magnitude of fainter stars you could see overhead adds 20 points. Town to countryside is worth up to 30. Moonlight shrinks this, because it brightens every sky.
3. If another place wins by fewer than 8 points, the app suggests sticking with yours. If a different night at any of your places is at least 8 points better, it says so.

These points are judgements. Until you choose, the app assumes countryside for the official dark sky areas and a town everywhere else, and labels both as assumptions.

**The UK dark sky list** has 14 areas with an official award, each linked to the page we checked on 31 December 2026. It isn't every one in the UK. Each area's forecast is for one village in or beside it, not a viewing spot. Distances are straight lines, never driving times. The list is in [`src/places/darkSky.ts`](src/places/darkSky.ts).

## Red night mode

Your eyes take about 20 minutes to adjust to the dark, and white or blue light undoes it. Red mode uses only the red part of the screen. A browser test reads the pixels of the whole page to check that no green or blue is left. Menus drawn by your device, such as the date picker, may not turn red, and brightness is still up to you.

## Why there's no light pollution data

I looked for a dataset that could say how dark a place is, and didn't find a suitable one:

- The [World Atlas of Artificial Night Sky Brightness](https://doi.org/10.5880/GFZ.1.4.2016.001) (Falchi and others, 2016) is the right kind of data. But it's licensed for non-commercial use only, which doesn't fit code anyone can reuse. The full file is 2.9 GB and available by request.
- [VIIRS satellite maps](https://developers.google.com/earth-engine/datasets/catalog/NOAA_VIIRS_DNB_ANNUAL_V22) are free to use, but they measure light leaving the ground, not how bright the sky looks from below. Turning one into the other needs a model of how light scatters.

So the app asks you instead, and labels its assumptions.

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
| | Bright stars on the sky map | 0.009° |
| | Rises in Tromsø, where the Sun and Moon skim the horizon | 0.5 minutes |
| International Meteor Organization, 2027 calendar | Peak times of 7 showers | 0.4 hours |

The calendar's stated time for an eighth shower, the Eta Aquariids, is 6 hours from what its own solar position gives. That peak lasts days, so it doesn't change the advice.

For scale, the full Moon is about 0.5° wide. The Naval Observatory publishes to the nearest minute, so half a minute is as close as that check can get.

The tests also include worked examples from Jean Meeus' *Astronomical Algorithms*, and cover both hemispheres, all seasons, UK and Lord Howe Island clock changes, midnight sun and polar night. `astronomy-engine`, and `ical.js` for checking calendar files, are used only in the tests. Browser tests run at desktop and phone sizes and cover keyboard use, accessibility rules, offline use, service failures and updates. They use a stand-in weather service, so results don't depend on the day.

## Privacy

No accounts, adverts, cookies or tracking. Scores and sky positions are worked out on your device. Two things are sent to [Open-Meteo](https://open-meteo.com/en/terms): the text you type in a search box, and the coordinates of each place you open or compare, rounded to two decimals (about 1 km). Open-Meteo may keep these in its server logs for up to 90 days. UK postcodes go to [postcodes.io](https://postcodes.io/) instead, which doesn't say how long it keeps searches. Only the first half is saved or shared, such as CA12. Your places, how dark you say they are and up to eight recent forecasts are saved on your device.

If you share a night, the link contains the place's name and its position to about 1 km. They come after a `#`, which browsers don't send to the website's server. The person you send it to can see them.

## Limitations

- Cloud forecasts more than three or four days ahead often change. Local fog, valley mist and thin high cloud are easily missed, so look outside before you set off.
- All 51 ensemble runs come from one weather model, so they can be wrong together.
- The free weather service has no uptime guarantee. If it's down, the app shows your last forecast with its age, or the sky alone. If only the 51 runs are missing, it keeps using ones less than six hours old, then says it couldn't compare runs.
- Postcode search covers the UK. Jersey, Guernsey and the Isle of Man have no positions in the free data, so search for a town there. Some other countries' postcodes work too, but not all.
- It assumes a flat horizon. Hills, trees, buildings and street lights aren't counted.
- Real refraction varies with the weather, which can move sunset by a minute or so, and by more near the poles.
- Whether you can see something is an estimate. Your eyes, your equipment and haze all matter, and the sky choice is your own judgement.
- Dark sky awards can change, and one forecast can't describe a whole national park. Check the area's own page, access and travel before you go.
- The map shows stars to magnitude 6, using positions for the year 2000 corrected for the Earth's wobble but not for the stars' own tiny movements.
- Shower peaks use the 2027 calendar's solar positions for every year. Real peaks shift by a few hours and strengths vary.
- Dates are limited to 2000 to 2049, within the range of JPL's orbital elements.

**Never look at the Sun through binoculars or a telescope.**

## Run it yourself

You need [Node.js](https://nodejs.org) 22 or newer.

```sh
npm install
npm run dev            # start the app
npm test               # engine, scoring, sky, sharing and wording tests
npm run build
npx playwright install chromium
npm run test:browser   # browser tests, using the build
```

## Credits and licences

The code is under the [MIT licence](LICENSE). Data and other people's work keep their own terms, with full details of the sky files in [`public/data/DATA-LICENCES.md`](public/data/DATA-LICENCES.md):

- Weather: [Open-Meteo](https://open-meteo.com/), CC BY 4.0, including [ECMWF](https://www.ecmwf.int/) ensemble data. We turn it into scores
- Place search: [Open-Meteo](https://open-meteo.com/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), using [GeoNames](https://www.geonames.org/) data, CC BY 4.0
- UK postcodes: [postcodes.io](https://postcodes.io/docs/licences), with Ordnance Survey and National Statistics data. Northern Ireland postcodes are free for non-commercial use only. Contains Ordnance Survey data © Crown copyright and database right 2025. Contains Royal Mail data © Royal Mail copyright and database right 2025. Contains National Statistics data © Crown copyright and database right 2025. Contains NRS data © Crown copyright and database right 2025
- Stars: [HYG Database](https://github.com/astronexus/HYG-Database) by David Nash, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), adapted
- Clusters, nebulae and galaxies: [OpenNGC](https://github.com/mattiaverga/OpenNGC) by Mattia Verga, CC BY-SA 4.0, adapted
- Constellation lines: [d3-celestial](https://github.com/ofrohn/d3-celestial) by Olaf Frohn, BSD-3-Clause
- Meteor showers: [International Meteor Organization](https://www.imo.net/), 2027 Meteor Shower Calendar, edited by Jürgen Rendtel
- Dark sky areas: the official pages linked in the app. Village positions from GeoNames, CC BY 4.0
- Planet orbits: [E. M. Standish, NASA JPL](https://ssd.jpl.nasa.gov/planets/approx_pos.html)
- Formulas: Jean Meeus, *Astronomical Algorithms*, 2nd edition
- Test values: [NASA JPL Horizons](https://ssd.jpl.nasa.gov/horizons/) and the [US Naval Observatory](https://aa.usno.navy.mil/data/api)
- Typeface: [Handjet](https://github.com/rosettatype/handjet) and [Chakra Petch](https://github.com/cadsondemak/Chakra-Petch), SIL Open Font Licence 1.1
- Pixel art: drawn in code for this app. The scene is decoration, but it has about one cloud for every 20% of cloud in the best hours
