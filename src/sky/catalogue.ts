/** What to look at, and an honest line on what you'll see. */
import type { PlanetName } from '../engine'

export type Gear = 'eyes' | 'binoculars' | 'telescope'

export interface Entry {
  name: string
  see: string
  /** 1 is a showpiece, 3 is for when you've seen the rest. */
  rank: 1 | 2 | 3
  /** Least equipment worth trying, however bright it is. */
  from?: Gear
  /** Extra magnitudes needed because its light is spread thin. */
  faint?: number
}

/** Star patterns, named by their stars. */
export const PATTERNS: Array<Entry & { id: string; stars: string[] }> = [
  { id: 'orions-belt', name: 'Orion’s Belt', rank: 1, stars: ['Alnitak', 'Alnilam', 'Mintaka'], see: 'Three bright stars in a short, straight row. Orange Betelgeuse sits on one side and blue-white Rigel on the other.' },
  { id: 'plough', name: 'The Plough', rank: 1, stars: ['Dubhe', 'Merak', 'Phecda', 'Megrez', 'Alioth', 'Mizar', 'Alkaid'], see: 'Seven stars in the shape of a saucepan. The two at the end of the pan, Merak then Dubhe, point to the North Star.' },
  { id: 'cassiopeia', name: 'Cassiopeia', rank: 2, stars: ['Caph', 'Schedar', 'Cih', 'Ruchbah', 'Segin'], see: 'Five stars in a clear W or M shape.' },
  { id: 'summer-triangle', name: 'The Summer Triangle', rank: 1, stars: ['Vega', 'Deneb', 'Altair'], see: 'Three bright stars far apart. In a dark sky the Milky Way runs between them.' },
  { id: 'winter-triangle', name: 'The Winter Triangle', rank: 2, stars: ['Sirius', 'Procyon', 'Betelgeuse'], see: 'Three bright stars, almost evenly spaced. Sirius is the brightest star in the night sky and often seems to flash with colour.' },
  { id: 'great-square', name: 'The Great Square of Pegasus', rank: 3, stars: ['Markab', 'Scheat', 'Algenib', 'Alpheratz'], see: 'Four stars marking a big, fairly empty square.' },
  { id: 'leo', name: 'Leo’s two bright stars', rank: 3, stars: ['Regulus', 'Denebola'], see: 'Regulus marks the lion’s heart, at the end of a hook of fainter stars. Denebola is the tail.' },
  { id: 'gemini', name: 'Castor and Pollux', rank: 2, stars: ['Castor', 'Pollux'], see: 'Two bright stars side by side, the heads of the twins in Gemini. Pollux is slightly brighter and more golden.' },
  { id: 'southern-cross', name: 'The Southern Cross', rank: 1, stars: ['Acrux', 'Mimosa', 'Gacrux', 'Imai'], see: 'A small, bright cross. Its long side points roughly towards the south pole of the sky.' },
  { id: 'pointers', name: 'The Pointers', rank: 2, stars: ['Rigil Kentaurus', 'Hadar'], see: 'Two bright stars that point to the Southern Cross. The brighter one, Alpha Centauri, belongs to the closest star system to the Sun.' },
  { id: 'scorpius', name: 'The Scorpion’s heart and sting', rank: 2, stars: ['Antares', 'Shaula'], see: 'Antares is clearly orange. A curving line of stars leads from it to Shaula in the tail.' },
]

/** Pairs that split into two stars through a small telescope. */
export const DOUBLES: Array<Entry & { id: string; star: string }> = [
  { id: 'albireo', name: 'Albireo', star: 'Albireo', rank: 1, from: 'telescope', see: 'One star to the eye, two in a telescope: one golden and one blue.' },
  { id: 'mizar', name: 'Mizar and Alcor', star: 'Mizar', rank: 2, from: 'binoculars', see: 'The middle star of the Plough’s handle. Binoculars easily show fainter Alcor beside it, and a telescope splits Mizar itself in two.' },
  { id: 'acrux', name: 'Acrux', star: 'Acrux', rank: 2, from: 'telescope', see: 'The brightest star of the Southern Cross splits into a close, blue-white pair.' },
]

export const PLANET_NOTES: Record<Exclude<PlanetName, 'Uranus' | 'Neptune'>, string> = {
  Mercury: 'A bright dot low in the twilight. It’s only easy to see for a few weeks a year.',
  Venus: 'The brightest thing in the sky after the Sun and Moon. A telescope shows it as a small disc, half or crescent.',
  Mars: 'A steady orange dot. Even in a telescope it’s small, and most detail only shows when it’s closest.',
  Jupiter: 'Bright and steady. Binoculars held still can show up to four moons as dots in a line, and a small telescope shows cloud bands.',
  Saturn: 'A steady, yellowish dot. You need a telescope, at about 30 times magnification or more, to see the rings.',
}

export const OUTER_PLANETS: Array<Entry & { planet: PlanetName }> = [
  { planet: 'Uranus', name: 'Uranus', rank: 2, from: 'binoculars', see: 'Looks like a faint star in binoculars. A telescope shows a tiny blue-green disc.' },
  { planet: 'Neptune', name: 'Neptune', rank: 3, from: 'telescope', see: 'A faint, bluish dot. You’ll need a detailed chart to tell it from the stars around it.' },
]

export const MOON_NOTE = 'Look along the line between light and dark, where long shadows make the craters stand out. Binoculars show the bigger ones.'

export const OBJECTS: Record<string, Entry> = {
  M45: { name: 'The Pleiades (M45)', rank: 1, see: 'A tight little group. Most people count six stars by eye, and binoculars show dozens.' },
  M44: { name: 'The Beehive Cluster (M44)', rank: 1, see: 'A misty patch by eye in a dark sky. Binoculars turn it into a scatter of stars.' },
  M31: { name: 'The Andromeda Galaxy (M31)', rank: 1, see: 'A long, soft smudge, not the swirl you see in photos. Its light left about 2.5 million years ago.' },
  M42: { name: 'The Orion Nebula (M42)', rank: 1, see: 'A glowing grey-green cloud around a few stars, in the sword that hangs from Orion’s Belt. Stars are forming there now.' },
  'ESO056-115': { name: 'The Large Magellanic Cloud', rank: 1, see: 'A detached piece of Milky Way to the eye. It’s a small galaxy next to ours.' , faint: 2.5 },
  NGC0292: { name: 'The Small Magellanic Cloud', rank: 2, see: 'A smaller, fainter cloud. It’s another companion galaxy to ours.', faint: 1 },
  NGC5139: { name: 'Omega Centauri', rank: 1, see: 'A big, round, misty ball. A telescope begins to split it into countless stars.' },
  NGC0104: { name: '47 Tucanae', rank: 1, see: 'A round glow with a bright centre, close to the Small Magellanic Cloud in the sky.' },
  NGC3372: { name: 'The Carina Nebula', rank: 1, see: 'A large glowing cloud split by dark lanes. It looks best in binoculars.' },
  NGC2070: { name: 'The Tarantula Nebula', rank: 2, from: 'binoculars', see: 'A fuzzy knot in the Large Magellanic Cloud. A telescope shows spidery loops.' },
  NGC3532: { name: 'The Wishing Well Cluster', rank: 2, see: 'A rich oval of stars, like coins at the bottom of a well.' },
  NGC2516: { name: 'The Southern Beehive', rank: 2, see: 'A bright, loose cluster with a few orange stars in it.' },
  NGC0253: { name: 'The Sculptor Galaxy', rank: 2, from: 'binoculars', see: 'A long, faint streak. It’s one of the brighter galaxies outside our neighbourhood.' },
  NGC0869: { name: 'The Double Cluster', rank: 1, from: 'binoculars', see: 'Two sparkling clusters side by side in the same view.' },
  M7: { name: 'Ptolemy’s Cluster (M7)', rank: 1, see: 'A bright, wide cluster near the Scorpion’s sting.' },
  M6: { name: 'The Butterfly Cluster (M6)', rank: 2, from: 'binoculars', see: 'A small cluster. Some people see a butterfly with open wings.' },
  M8: { name: 'The Lagoon Nebula (M8)', rank: 1, from: 'binoculars', see: 'A soft grey glow with a small group of stars beside it.' },
  M22: { name: 'M22, a globular cluster', rank: 2, from: 'binoculars', see: 'A round, misty ball of very old stars. A telescope starts to show single stars.' },
  M13: { name: 'The Hercules Cluster (M13)', rank: 1, from: 'binoculars', see: 'A small fuzzy ball in binoculars. In a telescope its edges break up into tiny stars.' },
  M3: { name: 'M3, a globular cluster', rank: 2, from: 'binoculars', see: 'A small, round fuzzy spot holding hundreds of thousands of stars.' },
  M5: { name: 'M5, a globular cluster', rank: 2, from: 'binoculars', see: 'A small, round fuzzy spot with a bright middle.' },
  M15: { name: 'M15, a globular cluster', rank: 2, from: 'binoculars', see: 'A small, round fuzzy spot with a very bright centre.' },
  M2: { name: 'M2, a globular cluster', rank: 3, from: 'binoculars', see: 'Like an out-of-focus star. A telescope shows it’s a ball of stars.' },
  M4: { name: 'M4, a globular cluster', rank: 2, from: 'binoculars', faint: 0.7, see: 'A dim, round patch right next to orange Antares.' },
  M92: { name: 'M92, a globular cluster', rank: 3, from: 'binoculars', see: 'A smaller neighbour of the Hercules Cluster.' },
  M35: { name: 'M35, a star cluster', rank: 2, from: 'binoculars', see: 'A misty patch by the feet of Gemini that breaks into faint stars.' },
  M37: { name: 'M37, a star cluster', rank: 3, from: 'binoculars', see: 'A soft glow in binoculars and a rich dusting of stars in a telescope.' },
  M34: { name: 'M34, a star cluster', rank: 3, from: 'binoculars', see: 'A loose, bright sprinkle of stars.' },
  M41: { name: 'M41, a star cluster', rank: 2, from: 'binoculars', see: 'A bright cluster just south of Sirius.' },
  M47: { name: 'M47, a star cluster', rank: 3, from: 'binoculars', see: 'A coarse handful of bright stars.' },
  M46: { name: 'M46, a star cluster', rank: 3, from: 'binoculars', faint: 0.7, see: 'A faint, even mist of stars next to the brighter M47.' },
  M11: { name: 'The Wild Duck Cluster (M11)', rank: 2, from: 'binoculars', see: 'A compact, hazy wedge. A telescope shows a dense crowd of stars.' },
  NGC0457: { name: 'The Owl Cluster', rank: 2, from: 'telescope', see: 'Two bright stars for eyes, with a body and wings of fainter ones.' },
  M27: { name: 'The Dumbbell Nebula (M27)', rank: 2, from: 'binoculars', see: 'The glowing shell of a dying star. A telescope shows an apple-core shape.' },
  M57: { name: 'The Ring Nebula (M57)', rank: 1, from: 'telescope', see: 'A tiny grey smoke ring, the shell thrown off by a dying star.' },
  M17: { name: 'The Swan Nebula (M17)', rank: 2, from: 'binoculars', see: 'A streak of glowing gas shaped a little like a swan or a tick.' },
  M1: { name: 'The Crab Nebula (M1)', rank: 3, from: 'telescope', faint: 0.8, see: 'A dim oval smudge, left by a star that people saw explode in 1054.' },
  M33: { name: 'The Triangulum Galaxy (M33)', rank: 3, from: 'binoculars', faint: 2.2, see: 'A big, very faint glow that needs a properly dark sky.' },
  M81: { name: 'Bode’s Galaxy (M81)', rank: 1, from: 'binoculars', see: 'A small oval glow. In a telescope it often shares the view with M82.' },
  M82: { name: 'The Cigar Galaxy (M82)', rank: 2, from: 'telescope', see: 'A thin, bright sliver beside M81.' },
  M51: { name: 'The Whirlpool Galaxy (M51)', rank: 2, from: 'telescope', see: 'Two soft spots close together. The spiral arms need a large telescope and a dark sky.' },
  M101: { name: 'The Pinwheel Galaxy (M101)', rank: 3, from: 'telescope', faint: 1.3, see: 'A large, ghostly glow that’s easily lost in a bright sky.' },
  M104: { name: 'The Sombrero Galaxy (M104)', rank: 2, from: 'telescope', see: 'A small streak with a bright middle.' },
  M64: { name: 'The Black Eye Galaxy (M64)', rank: 3, from: 'telescope', see: 'A small oval glow. The dark “eye” needs a larger telescope.' },
}
