import { scatter, TAU } from './psi.js';
import { land } from './world.js';

// Places worth walking to: where they are, and what has been lost there. How they look is told in
// landmarks.js.
//
// They stand on the sites of a wide lattice, well shaken. Each is then let slide over the land
// until it comes to rest at the height that suits it.

const SPACING = 210;        // m, between sites
const SHUFFLE = 18121;      // another number, another coast

// How common each is; those that are not `common` stand where none of the others fits. `height`: of the land it comes
// to rest on, m above the still sea. `steep`: the flattest and steepest slope it stands on. `turned`: which way it
// faces, radians from straight downhill, and how much that varies. `reach`: how far around it people lost things, m;
// `more`: how many times as common those are there; `own`: what lies nowhere else, and its share; nothing lies nearer
// than `core`. `room`: how far from its middle people set out, m. `words`: what you are told when you first come
// within `near` metres, `heart`: what else right in the middle of it.
export const PLACES = {
  wreck: {
    common: 1.4, height: 0.55, steep: [0, 0.12], turned: [TAU / 4, 0.5], reach: 17, room: 8, near: 10,
    words: ['a wreck', 'the sea took the cargo. some of it came back'],
    more: { nail: 6, 'lead ball': 9, 'brass button': 7, 'shoe buckle': 12, 'silver penny': 9, 'gold coin': 12, 'small bell': 4,
      'pocket watch': 3, teaspoon: 3, "ship's nail": 30, compass: 8, padlock: 3, 'bottle with a letter': 3, 'can tab': 0.4, 'ring pull': 0.5, 'screw cap': 0.5, 'scrap of foil': 0.4 },
  },
  jetty: {
    common: 5, height: 0.6, steep: [0.02, 0.2], turned: [0, 0], reach: 22, room: 1, near: 7,
    words: ['an old jetty', 'whatever slipped through the gaps is still down there'],
    more: { 'fishing weight': 4, 'fish hook': 5, 'twist of wire': 2, coin: 3, 'old key': 5, 'gold ring': 3, 'silver ring': 2.5,
      'pocket watch': 3, 'crushed can': 2, spectacles: 7, padlock: 4, 'gold chain': 3, lighter: 3 },
  },
  boat: {
    common: 2, height: 0.75, steep: [0, 0.15], turned: [TAU / 2, 1.1], reach: 9, core: 1.2, room: 2.6, near: 5,
    words: ['a rowing boat', 'nobody has pushed it out for years'],
    more: { 'fishing weight': 5, 'fish hook': 5, nail: 2.5, 'old key': 2, 'brass button': 5, 'small bell': 5,
      compass: 8, whistle: 5, "ship's nail": 6, 'rusty bolt': 4 },
  },
  fire: {
    common: 3, height: 1.0, steep: [0, 0.12], turned: [0, TAU / 2], reach: 10, core: 1, room: 2.2, near: 5,
    words: ['a driftwood fire', 'it burns blue from the salt. somebody left it for you'],
    more: { 'crown cap': 2, 'can tab': 1.5, 'scrap of foil': 2.5, coin: 2.5, 'nickel coin': 2.5, hairgrip: 2, 'toy car': 4,
      'gold earring': 3, 'silver ring': 1.5, 'tealight cup': 4, lighter: 6, 'sardine lid': 4, 'mouth organ': 14, 'music box': 5, 'dog tag': 4,
      'bottle with a letter': 2 },
  },
  buoy: {
    common: 2, height: -0.85, steep: [0, 0.3], turned: [0, TAU / 2], reach: 16, room: 3, near: 8,
    words: ['a bell buoy', 'it broke loose in a storm, and rings for nobody'],
    more: { 'fishing weight': 3, 'twist of wire': 3, nail: 2, 'rusty bolt': 6, 'small bell': 8, 'bottle with a letter': 5 },
  },
  lighthouse: {
    common: 1.4, height: 2.6, steep: [0, 0.3], turned: [0, 0.6], reach: 19, core: 3.4, room: 4.6, near: 11,
    words: ['a lighthouse', 'nobody lives here now, but the light still turns'],
    more: { 'old key': 9, 'pocket watch': 6, 'brass button': 5, thimble: 5, teaspoon: 4, 'toy car': 3, coin: 2, locket: 4,
      padlock: 7, spectacles: 5, compass: 4, 'dog tag': 4, 'music box': 6 },
  },
  organ: {
    height: -0.15, steep: [0.03, 0.12], turned: [0, 0], reach: 16, room: 6, near: 10,
    words: ['a sea organ', 'the waves play it. some people have left them a coin'],
    own: ['tuning fork', 0.05],
    more: { coin: 6, 'nickel coin': 6, 'mouth organ': 9, 'small bell': 6, whistle: 5, 'music box': 5, 'silver ring': 1.5 },
  },
  bones: {
    height: 0.5, steep: [0, 0.12], turned: [TAU / 4, 0.7], reach: 13, core: 0.5, room: 9, near: 10,
    words: ['a whale', 'it lost its way here. these are its bones'],
    own: ['harpoon head', 0.06], heart: 'here beat its heart    it was heavier than you are',
    more: { nail: 2, 'fish hook': 3, 'fishing weight': 2, 'lead ball': 4, "ship's nail": 3 },
  },
};
const COMMON = Object.keys(PLACES).filter((kind) => PLACES[kind].common), RARE = Object.keys(PLACES).filter((kind) => !PLACES[kind].common);
const total = COMMON.reduce((sum, kind) => sum + PLACES[kind].common, 0);

/**
 * Slides from (x, z) up or down to where the land has some height, `within` metres, if it is neither
 * flatter nor steeper there than `steep` says.
 */
export function slide([x0, z0], height, steep, within) {
  let x = x0, z = z0;
  for (let n = 0; n < 40; n++) {
    const [h, gx, gz] = land.survey(x, z), off = h - height, grade = Math.hypot(gx, gz) + 1e-6;
    if (Math.abs(off) < 0.01) return grade > steep[0] && grade < steep[1] ? { x, z, height: h, slope: [gx, gz] } : null;
    const by = Math.sign(off) * Math.min(5, Math.abs(off) / Math.max(grade, 0.02)) / grade;
    x -= gx * by;
    z -= gz * by;
    if (Math.hypot(x - x0, z - z0) > within) return null;
  }
  return null;
}

function settle(i, j) {
  const draw = (n) => scatter(i * 3.91 + j * 7.13 + n * 55.3 + SHUFFLE);
  const from = [i, j].map((n, k) => (n + 0.5 + 0.3 * (draw(k) - 0.5)) * SPACING);
  const some = (n) => { let left = draw(n) * total; return COMMON.find((name) => (left -= PLACES[name].common) < 0); };
  for (const kind of [some(3), some(4), some(5), some(6), ...RARE]) { // what does not fit there is tried with something else
    const { height, steep } = PLACES[kind], at = slide(from, height, steep, 0.27 * SPACING);
    if (!at) continue;
    const [gx, gz] = at.slope, [turned, about] = PLACES[kind].turned;
    let way = Math.atan2(-gz, -gx) + (draw(8) < 0.5 ? -1 : 1) * turned + about * (2 * draw(9) - 1);
    if (kind === 'jetty') {       // it goes out where the water soonest gets deep
      const under = (a) => land.survey(at.x + 17 * Math.cos(a), at.z + 17 * Math.sin(a))[0];
      way = [0, 0.15, -0.15, 0.3, -0.3, 0.5, -0.5].map((a) => way + a).reduce((a, b) => (under(b) < under(a) ? b : a));
      if (under(way) > -0.2) continue;
    }
    return { ...at, way, key: `${i},${j}`, i, j, kind, room: PLACES[kind].room }; // its x axis points along (cos way, sin way)
  }
  return null;
}

const sites = new Map();
function site(i, j) {
  const key = `${i},${j}`;
  if (!sites.has(key)) sites.set(key, settle(i, j));
  return sites.get(key);
}

/** Four of the eight places around one, so that asking all of them finds each pair of neighbours once. */
export const beside = ({ i, j }) => [[1, 0], [0, 1], [1, 1], [1, -1]].flatMap(([di, dj]) => site(i + di, j + dj) ?? []);

/** The places within some metres of (x, z), nearest first, each with `away`. */
export function placesNear(x, z, within) {
  const found = [], n = Math.ceil(within / SPACING), ci = Math.floor(x / SPACING), cj = Math.floor(z / SPACING);
  for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) {
    const place = site(i, j), away = place && Math.hypot(place.x - x, place.z - z);
    if (place && away < within) found.push({ ...place, away });
  }
  return found.sort((a, b) => a.away - b.away);
}
