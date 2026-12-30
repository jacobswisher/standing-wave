import { hours } from './hours.js';
import { landOf, lands, LANDS } from './isle.js';
import { TAU } from './psi.js';
import { land } from './world.js';

// What you know of the island. It is ruled into squares, and each of them is blank until you have been near it, or have looked
// down on it from somewhere high. The map (see chart.js) shows the others.

/** Where the first square begins, m, how wide they are, and how many there are from south to north, and from west to east. */
export const SHEET = { south: -2080, west: -384, cell: 32, rows: 126, columns: 102 };
const { south, west, cell, rows, columns } = SHEET, ALL = rows * columns;

const FAR = 95, MORE = 13, MOST = 340; // m: how far you see on level ground; how much farther for each metre that you are above it; and at most
const EYE = 1.7, ABOUT = [80, 230]; // m, how high your eyes are over it; and how far around you it is measured
const DRY = -0.9;                  // m: what lies deeper is sea

/** What the lands are called, and what there is to say about them when you first come there. */
export const NAMES = {
  black: ['the black shore', 'a volcano made this sand'], shore: ['the shore', ''], dunes: ['the great dunes', 'the wind is still building them'],
  heath: ['the heath', 'heather, peat, and paths that somebody else has trodden'], wood: ['the pine wood', 'it was planted to hold the sand. nobody has counted the trees since'],
  salt: ['the salt flats', 'once in a while the sea comes in, and forgets to leave'], marsh: ['the marsh', 'the tide goes in and out along its creeks'],
  meadow: ['the meadows', 'grass and wind, all the way to the sea'], shallows: ['the shallows', 'white sand, and nowhere deep'],
};

const middle = (n) => [south + cell * (Math.floor(n / columns) + 0.5), west + cell * (n % columns + 0.5)];

/** How far you see the land about you from somewhere, with your eyes at such a height, m. */
export function sight(x, z, eye) {
  let about = 0;
  for (const wide of ABOUT) for (let n = 0; n < 8; n++) about += Math.max(0, land.survey(x + wide * Math.cos(n * TAU / 8), z + wide * Math.sin(n * TAU / 8))[0]) / 16;
  return Math.min(MOST, FAR + MORE * Math.max(0, eye - EYE - about)) * (1 - 0.45 * hours.mist);
}

/** Remembers the squares whose middle is within `far` metres of a place. Tells how many of them are new. */
export function look(seen, x, z, far) {
  let fresh = 0;
  const from = (v, first) => Math.max(0, Math.ceil((v - far - first) / cell - 0.5)), to = (v, first, many) => Math.min(many - 1, Math.floor((v + far - first) / cell - 0.5));
  for (let i = from(x, south); i <= to(x, south, rows); i++) for (let j = from(z, west); j <= to(z, west, columns); j++) {
    const n = i * columns + j;
    if (seen[n] || Math.hypot(south + cell * (i + 0.5) - x, west + cell * (j + 0.5) - z) > far) continue;
    seen[n] = 1;
    fresh++;
  }
  return fresh;
}

/** The same through a spyglass, [dx, dz] being the way it points: only what no land hides is remembered, but from farther off. */
export function peer(seen, x, z, eye, [dx, dz], far) {
  let fresh = 0, steep = -Infinity;
  for (let r = 12; r < far; r += 12) {
    const [px, pz] = [x + r * dx, z + r * dz], rise = (Math.max(0, land.survey(px, pz)[0]) - eye) / r;
    if (rise >= steep) fresh += look(seen, px, pz, 0.72 * cell);
    steep = Math.max(steep, rise);
  }
  return fresh;
}

/** The squares as text, eight to a letter, and back again. */
export const fold = (seen) => btoa(Array.from({ length: Math.ceil(ALL / 8) }, (_, n) => String.fromCharCode([0, 1, 2, 3, 4, 5, 6, 7].reduce((sum, bit) => sum + (seen[8 * n + bit] ? 1 << bit : 0), 0))).join(''));
export function unfold(text) {
  const seen = new Uint8Array(ALL), bytes = atob(text ?? '');
  for (let n = 0; n < ALL && n >> 3 < bytes.length; n++) seen[n] = bytes.charCodeAt(n >> 3) >> (n & 7) & 1;
  return seen;
}

// Which land each square belongs to: 0 is the sea, and 1 the first of LANDS.
const belongs = new Uint8Array(ALL), many = new Uint16Array(LANDS.length), sums = LANDS.map(() => [0, 0]);
let counted = 0;
/** Counts them, which takes a moment: for later(). */
export function* count() {
  while (counted < ALL) {
    const [x, z] = middle(counted);
    if (land.survey(x, z)[0] > DRY) {
      const n = LANDS.indexOf(landOf(x, z)), much = lands(x, z)[n];
      belongs[counted] = n + 1;
      many[n]++;
      sums[n][0] += x * (much > 0.9);
      sums[n][1] += z * (much > 0.9);
      sums[n][2] = (sums[n][2] ?? 0) + (much > 0.9);
    }
    if (++counted % 100 === 0) yield;
  }
}
/** Whether they have been counted. */
export const isCounted = () => counted === ALL;

/** How much of the island you have seen, 0..1, or of one of its lands. */
export function share(seen, name) {
  const n = name ? LANDS.indexOf(name) + 1 : 0;
  let have = 0, all = 0;
  for (let k = 0; k < counted; k++) if (n ? belongs[k] === n : belongs[k]) { all++; have += seen[k]; }
  return all ? have / all : 0;
}

/** Where the middle of a land is, [x, z]. The shore goes all round the others, so that its middle is where a visit begins. */
export function heart(name) {
  const [x, z, of] = sums[LANDS.indexOf(name)];
  return name === 'shore' || !of ? [-85, 470] : [x / of, z / of];
}
