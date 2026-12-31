/**
 * Cuts the star, constellation and deep-sky catalogues down to what the app
 * uses and writes public/data. Only needed when changing that data:
 *
 *   node scripts/prepare-sky-data.mjs <folder with the downloads below>
 *
 *   hygdata_v40.csv.gz        github.com/astronexus/HYG-Database (hyg/CURRENT)
 *   constellations.lines.json github.com/ofrohn/d3-celestial (data)
 *   constellations.json       github.com/ofrohn/d3-celestial (data)
 *   NGC.csv, addendum.csv     github.com/mattiaverga/OpenNGC (database_files)
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'

const folder = process.argv[2]
if (!folder) throw new Error('Say which folder holds the downloads')
const OUT = 'public/data'
/** About the faintest star most people can see from the countryside. */
const FAINTEST = 6
const read = (name) => readFileSync(join(folder, name))
const round = (x, places) => Number(x.toFixed(places))
const norm = (deg) => ((deg % 360) + 360) % 360

function* table(text, separator) {
  const split = (line) => {
    const cells = ['']
    let quoted = false
    for (const char of line) {
      if (char === '"') quoted = !quoted
      else if (char === separator && !quoted) cells.push('')
      else cells[cells.length - 1] += char
    }
    return cells
  }
  const [header, ...lines] = text.trim().split(/\r?\n/)
  const keys = split(header)
  for (const line of lines) {
    const cells = split(line)
    yield Object.fromEntries(keys.map((key, i) => [key, cells[i] ?? '']))
  }
}
const degreesApart = (a, b) => Math.hypot((((a[0] - b[0] + 540) % 360) - 180) * Math.cos((b[1] * Math.PI) / 180), a[1] - b[1])

// Stars, brightest first: [right ascension, declination, magnitude, colour index].
const stars = []
const names = {}
const candidates = [...table(gunzipSync(read('hygdata_v40.csv.gz')).toString(), ',')]
  .filter((s) => s.id !== '0' && Number(s.mag) <= FAINTEST)
  .sort((a, b) => Number(a.mag) - Number(b.mag))
for (const s of candidates) {
  const star = [round(Number(s.ra) * 15, 3), round(Number(s.dec), 3), round(Number(s.mag), 2), round(Number(s.ci || 0.6), 2)]
  // Close companions are listed separately but look like one star.
  if (!s.proper && stars.some((other) => degreesApart(star, other) < 0.01)) continue
  if (s.proper) names[stars.length] = [s.proper, s.con]
  stars.push(star)
}

// Constellations: name, label position and lines.
const lines = new Map(JSON.parse(read('constellations.lines.json')).features.map((f) => [f.id, f.geometry.coordinates]))
const point = ([ra, dec]) => [round(norm(ra), 2), round(dec, 2)]
const constellations = JSON.parse(read('constellations.json')).features.map((f) => ({
  id: f.id,
  // The official spellings, where the source differs.
  name: (f.properties.la ?? f.properties.name).replace('Maior', 'Major').replace('Bootes', 'Boötes'),
  rank: Number(f.properties.rank),
  label: point(f.geometry.coordinates),
  lines: (lines.get(f.id) ?? []).map((line) => line.map(point)),
}))

// Star clusters, nebulae and galaxies, hand-picked to suit beginners.
const WANTED = [
  'M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7', 'M8', 'M11', 'M13', 'M15', 'M17', 'M22', 'M27', 'M31', 'M33', 'M34', 'M35',
  'M37', 'M41', 'M42', 'M44', 'M45', 'M46', 'M47', 'M51', 'M57', 'M64', 'M81', 'M82', 'M92', 'M101', 'M104',
  'NGC0104', 'NGC0253', 'NGC0292', 'NGC0457', 'NGC0869', 'NGC2070', 'NGC2516', 'NGC3372', 'NGC3532', 'NGC5139',
  'ESO056-115',
]
const KINDS = {
  OCl: 'cluster', '*Ass': 'cluster', GCl: 'globular', G: 'galaxy', PN: 'planetary', SNR: 'remnant',
  Neb: 'nebula', HII: 'nebula', 'Cl+N': 'nebula',
}
const catalogue = ['NGC.csv', 'addendum.csv'].flatMap((file) => [...table(read(file).toString(), ';')])
const sexagesimal = (text) => {
  const [a, b, c] = text.replace(/^[+-]/, '').split(':').map(Number)
  return (text.startsWith('-') ? -1 : 1) * (a + b / 60 + c / 3600)
}
const objects = WANTED.map((id) => {
  const o = catalogue.find((row) => (/^M\d+$/.test(id) ? Number(row.M) === Number(id.slice(1)) && row.Type !== 'Dup' : row.Name === id))
  if (!o) throw new Error(`${id} isn't in the catalogue`)
  const visual = o['V-Mag'] === '' ? NaN : Number(o['V-Mag'])
  const blue = o['B-Mag'] === '' ? NaN : Number(o['B-Mag'])
  // Some visual magnitudes are missing, or cover only part of the object.
  const magnitude = Number.isNaN(visual) || visual - blue > 1 && o.Type === 'G' ? blue : visual
  if (Number.isNaN(magnitude) || !KINDS[o.Type] || !Number(o.MajAx)) throw new Error(`${id} is missing data`)
  return {
    id, kind: KINDS[o.Type], ra: round(sexagesimal(o.RA) * 15, 3), dec: round(sexagesimal(o.Dec), 3),
    magnitude, size: Number(o.MajAx), constellation: o.Const.replace(/^Se\d$/, 'Ser'),
  }
})

mkdirSync(OUT, { recursive: true })
const save = (name, data) => {
  const text = JSON.stringify(data)
  writeFileSync(join(OUT, name), `${text}\n`)
  console.log(`${name}: ${(text.length / 1024).toFixed(0)} KB`)
}
save('stars.json', { licence: 'CC BY-SA 4.0, see DATA-LICENCES.md', stars, names })
save('constellations.json', { licence: 'BSD-3-Clause, see DATA-LICENCES.md', constellations })
save('objects.json', { licence: 'CC BY-SA 4.0, see DATA-LICENCES.md', objects })
console.log(`${stars.length} stars (${Object.keys(names).length} named), ${constellations.length} constellations, ${objects.length} objects`)
