import { hours } from './hours.js';
import { PLACES, placesNear } from './places.js';
import { re, scatter } from './psi.js';
import { land, landWaves } from './world.js';

// What lies in the sand, and how it answers a detector.
//
// A detector's coil sends out a sine wave of a few kilohertz. Metal answers with the same wave,
// weaker and late: how much weaker tells size and distance, how late tells the metal. Detectors
// print the lateness as a "target ID", here from -9 to 40. Iron is below zero, foil just above,
// silver at the top; and gold rings sit in the middle, right where the ring pulls are.
// That overlap is real, and it is why people dig so much trash.

export const TRASH = 0, KEEPER = 1, TREASURE = 2;

// kind; how common on dry sand and in the wet; ID and its spread; strength (a coin is 1);
// depth in cm; how it rings when the scoop hits it (Hz, seconds). And, where it applies:
// `edge`, the ID off centre; `broken`, how much the signal breaks up; `notes`, with a year; `missed`,
// what is said about it where it was lost.
const THINGS = {
  'ring pull': { kind: TRASH, common: [15, 9], id: [13, 2], strength: 0.8, depth: [2, 16], ring: [2600, 0.12],
    notes: ['from when they still came off the can'] },
  'can tab': { kind: TRASH, common: [11, 5], id: [15, 2], strength: 0.6, depth: [1, 12], ring: [3100, 0.1],
    notes: ['it sings like a gold ring. they all do'] },
  'crown cap': { kind: TRASH, common: [17, 9], id: [19, 3], edge: -5, broken: 0.35, strength: 1.4, depth: [1, 14], ring: [1700, 0.08],
    notes: ['somebody had a good evening'] },
  'scrap of foil': { kind: TRASH, common: [12, 3], id: [3, 2.5], strength: 0.4, depth: [1, 9],
    notes: ['somebody had chocolate'] },
  'nail': { kind: TRASH, common: [8, 6], id: [-6, 2], broken: 0.85, strength: 0.9, depth: [3, 20], ring: [2100, 0.09],
    notes: ['the driftwood it held is gone'] },
  'crushed can': { kind: TRASH, common: [3, 3], id: [30, 3], strength: 9, depth: [5, 28], ring: [620, 0.12],
    notes: ['a loud one. it always is'] },
  'hairgrip': { kind: TRASH, common: [4, 3], id: [-3, 2], broken: 0.7, strength: 0.4, depth: [1, 8],
    notes: ['the wind took the rest'] },
  'twist of wire': { kind: TRASH, common: [4, 4], id: [10, 7], strength: 0.5, depth: [2, 14],
    notes: ['for tying something to something'] },
  'tent peg': { kind: TRASH, common: [2.2, 0.8], id: [-5, 2], broken: 0.5, strength: 2.2, depth: [4, 20], ring: [1450, 0.3],
    notes: ['the tent left without it'] },
  'old battery': { kind: TRASH, common: [1.3, 1.3], id: [11, 3], edge: -4, broken: 0.2, strength: 2.4, depth: [2, 14], ring: [900, 0.05],
    notes: ['good that this is out of the sand'] },
  'fishing weight': { kind: TRASH, common: [3, 16], id: [20, 4], strength: 1, depth: [4, 22], ring: [480, 0.05],
    notes: ['the one that got away took the rest'] },
  'fish hook': { kind: TRASH, common: [1.7, 7], id: [-2, 2], broken: 0.6, strength: 0.35, depth: [1, 10],
    notes: ['better here than in a foot'] },
  'screw cap': { kind: TRASH, common: [4, 3], id: [22, 2], strength: 1.5, depth: [2, 14], ring: [1300, 0.07],
    notes: ['no message, no bottle'] },

  'coin': { kind: KEEPER, common: [4.2, 4], id: [25, 1.5], strength: 1, depth: [3, 22], ring: [3900, 0.5],
    notes: ['9, worn thin by the sand', '9, and only just legible', '9. it has bought nothing since'], years: [1931, 1998] },
  'nickel coin': { kind: KEEPER, common: [2.6, 2.4], id: [13, 1], strength: 1, depth: [3, 20], ring: [4300, 0.45],
    notes: ['9. it sounded just like a ring pull', '9, pitted by the salt'], years: [1946, 2009] },
  'old key': { kind: KEEPER, common: [1, 0.7], id: [21, 2], strength: 1.4, depth: [6, 24], ring: [2300, 0.35],
    notes: ['whatever it opened is long gone', 'heavy for its size. a front door, once'] },
  'toy car': { kind: KEEPER, common: [0.9, 0.3], id: [17, 2], strength: 2.6, depth: [3, 18], ring: [1100, 0.08],
    notes: ['most of the red is still there', 'the front wheels still turn'] },
  'brass button': { kind: KEEPER, common: [0.7, 0.6], id: [18, 2], strength: 0.8, depth: [8, 24], ring: [3300, 0.25],
    notes: ["an anchor, off a sailor's coat"] },
  'thimble': { kind: KEEPER, common: [0.35, 0.2], id: [24, 2], strength: 1, depth: [6, 22], ring: [4700, 0.5],
    notes: ['silver, and too small for your finger'] },
  'teaspoon': { kind: KEEPER, common: [0.5, 0.5], id: [28, 2], strength: 2.4, depth: [5, 22], ring: [2700, 0.7],
    notes: ['silver plate. somebody had a picnic'] },
  'small bell': { kind: KEEPER, common: [0.3, 0.3], id: [23, 2], strength: 2, depth: [6, 24], ring: [1568, 2.6],
    notes: ['it still rings'] },
  'lead ball': { kind: KEEPER, common: [0.6, 0.8], id: [18, 2], strength: 1.1, depth: [10, 26], ring: [420, 0.05],
    notes: ['a musket ball, flat where it hit something'] },
  'shoe buckle': { kind: KEEPER, common: [0.4, 0.4], id: [20, 3], strength: 1.3, depth: [10, 26], ring: [2500, 0.25],
    notes: ['brass, from about 9'], years: [1720, 1790] },

  'silver ring': { kind: TREASURE, common: [0.6, 1.2], id: [23, 4], strength: 1.1, depth: [5, 24], ring: [5200, 0.7],
    notes: ['black outside, bright where a finger was', 'hallmarked 9'], years: [1897, 1966], missed: 'a silver ring slipped off here' },
  'gold ring': { kind: TREASURE, common: [0.45, 1], id: [12, 5], strength: 0.9, depth: [5, 24], ring: [4900, 0.8],
    notes: ['engraved inside: always, 9', 'eighteen carat, and heavier than it looks'], years: [1919, 1988], missed: 'a wedding ring was lost here' },
  'gold ring with a stone': { kind: TREASURE, common: [0.15, 0.35], id: [8, 3], strength: 0.7, depth: [5, 20], ring: [5600, 0.7],
    notes: ['a sapphire. somebody searched for days'], missed: 'a gold ring with a blue stone was lost here' },
  'gold earring': { kind: TREASURE, common: [0.4, 0.5], id: [3, 2], strength: 0.3, depth: [2, 10], ring: [6100, 0.3],
    notes: ['the other one is still out here somewhere'], missed: 'somebody went home from here with one gold earring' },
  'silver penny': { kind: TREASURE, common: [0.35, 0.3], id: [16, 3], strength: 0.6, depth: [12, 26], ring: [5900, 0.4],
    notes: ['struck by hand, with a hammer, about 9'], years: [1247, 1351], missed: 'very old silver has turned up here before' },
  'gold coin': { kind: TREASURE, common: [0.15, 0.15], id: [21, 1], strength: 1.1, depth: [12, 26], ring: [4100, 1],
    notes: ['9. gold comes up as bright as it went in'], years: [1794, 1869], missed: 'they say there is a gold coin in the sand here' },
  'locket': { kind: TREASURE, common: [0.35, 0.35], id: [22, 3], strength: 1, depth: [6, 22], ring: [3700, 0.4],
    notes: ['two faces inside, too faded to know'], missed: 'a locket came off its chain here' },
  'pocket watch': { kind: TREASURE, common: [0.3, 0.2], id: [27, 2], strength: 3, depth: [8, 26], ring: [1900, 0.3],
    notes: ['silver. it stopped at twelve past four'], missed: 'somebody dropped a silver watch here' },
  'iron meteorite': { kind: TREASURE, common: [0.25, 0.15], id: [-7, 1], broken: 0.3, strength: 5, depth: [8, 28], ring: [760, 0.2],
    notes: ['older than the beach, older than the sea'], missed: 'one night something fell out of the sky here' },
};

const NAMES = Object.keys(THINGS);

/** One of the things, drawn by weight; `chance` in 0..1. `more`: some of them are commoner here. */
function pick(chance, zone, more = {}) {
  const weights = NAMES.map((name) => THINGS[name].common[zone] * (more[name] ?? 1));
  let left = chance * weights.reduce((sum, weight) => sum + weight);
  return NAMES[Math.max(0, weights.findIndex((weight) => (left -= weight) < 0))];
}

const CELL = 3.5;    // metres. At most one thing per cell
const SHUFFLE = 255; // another number, another beach
const drawing = (i, j) => (n) => scatter(i * 5.17 + j * 8.39 + n * 77.7 + SHUFFLE);
const WIDEST = Math.max(...Object.values(PLACES).map(({ reach }) => reach));

/** What was lost in cell (i, j), seen from an observer at (x, z), if anything. */
function lost(i, j, x, z, places = placesNear) {
  const key = `${i},${j}`, draw = drawing(i, j);
  const at = { x: (i + 0.04 + 0.92 * draw(1)) * CELL, z: (j + 0.04 + 0.92 * draw(2)) * CELL };
  const height = land.at(at.x - x, at.z - z)[0];
  // people lose things where they sit and swim: just above the water's edge, less and less inland,
  // and wherever there is something to see
  const place = places(at.x, at.z, WIDEST).map(({ kind, away }) => ({ ...PLACES[kind], away })).find(({ away, reach }) => away < reach);
  const often = Math.max(0.9 * Math.exp(-(((height - 0.4) / 1.5) ** 2)), place ? 0.65 : 0);
  if (draw(3) > often || height < -0.7 || place?.away < place?.core) return null;
  const name = pick(draw(4), height < 0.12 ? 1 : 0, place?.more), thing = THINGS[name];
  const [shallow, deep] = thing.depth;
  return {
    ...thing, ...at, key, name, draw,
    id: thing.id[0] + thing.id[1] * (2 * draw(5) - 1),
    deep: (shallow + (deep - shallow) * draw(6) ** 1.2) / 100,
  };
}

/** Everything within `reach` metres of a place, for an observer at `you`. */
export function around(place, you, reach = 0.8) {
  const found = [], from = (v) => Math.floor((v - reach) / CELL), to = (v) => Math.floor((v + reach) / CELL);
  for (let i = from(place.x); i <= to(place.x); i++) for (let j = from(place.z); j <= to(place.z); j++) {
    const thing = pouch.dug.has(`${i},${j}`) ? null : lost(i, j, you.x, you.z);
    if (thing && Math.hypot(thing.x - place.x, thing.z - place.z) < reach) found.push(thing);
  }
  return found;
}

/**
 * What somebody still misses at one of the places, if anything: the thing, and what you are told: what
 * it is, which way from there, and what number to look for.
 */
export function missing({ kind, x, z }, you) {
  const [thing] = around({ x, z }, you, PLACES[kind].reach).filter(({ missed }) => missed).sort((a, b) => a.draw(9) - b.draw(9));
  if (!thing) return null;
  let gx = 0, gz = 0;             // which way the land rises, all in all
  for (let a = 0; a < 2 * Math.PI; a += Math.PI / 8) for (const r of [12, 24, 36]) {
    const c = Math.cos(a), s = Math.sin(a), height = Math.min(3, Math.max(-1, land.survey(x + r * c, z + r * s)[0]));
    gx += height * c;
    gz += height * s;
  }
  const dx = thing.x - x, dz = thing.z - z, far = Math.hypot(dx, dz), up = (dx * gx + dz * gz) / far / Math.hypot(gx, gz);
  const whither = up > 0.7 ? 'towards the dunes' : up < -0.7 ? 'towards the sea'
    : `along the shore, the sea on your ${dz * gx > dx * gz ? 'right' : 'left'}`;
  const steps = 5 * Math.max(1, Math.round(far / 1.05 / 5)); // as long as they are when you stroll
  return { ...thing, words: [thing.missed, `some ${steps} steps ${whither}    it should read about ${THINGS[thing.name].id[0]}`] };
}

const A2 = 0.14 ** 2; // the coil's radius, squared
const PHASE = Math.PI / 44; // radians per step of ID
const FAINTEST = 0.003;

/**
 * The wave the coil at `place` receives: the sum of what every thing around it sends back.
 * `clear` tells how deep the sand has been dug away at a place, `above` how high over the sand
 * the coil is held, `wet` 0..1 whether salt water washes round it, `damp` 0..1 whether rain has soaked
 * the sand. Then, people who do this say, you hear a little deeper.
 *
 * `level` is how loud that is, `id` which metal it means, and `deep` how far down it is, in metres, if it is
 * a coin and right under the coil. Large things seem shallower, small ones and those off to a side deeper.
 */
export function listen(place, you, t, { clear = () => 0, above = 0, wet = 0, damp = 0 } = {}) {
  let x = 0, y = 0;
  for (const thing of around(place, you)) {
    const dx = thing.x - place.x, dz = thing.z - place.z, off = Math.hypot(dx, dz);
    const down = 0.03 + above + Math.max(0, thing.deep - clear(thing.x, thing.z));
    // the field weakens on its way down, and its echo again on the way up
    let a = (1 + 0.5 * damp) * thing.strength * (A2 / (A2 + off * off + down * down)) ** 3, id = thing.id;
    if (thing.edge !== undefined) id += (thing.edge - id) * (1 - Math.exp(-((off / 0.1) ** 2)));
    if (thing.broken) a *= 1 - thing.broken * (0.5 + 0.5 * Math.cos(75 * dx + 50 * dz + 9 * t + thing.id));
    x += re(a, id * PHASE);
    y += re(a, id * PHASE - Math.PI / 2);
  }
  // the circuit's own noise, and salt water, which conducts a little
  const hiss = 0.0004 + 0.001 * wet;
  x += re(hiss, 41 * t) + re(hiss, 67.3 * t + 1);
  y += re(hiss, 53.1 * t + 2) + re(hiss, 29.7 * t);

  const size = Math.hypot(x, y);
  return {
    x, y,
    level: Math.min(1, Math.max(0, Math.log10(size / FAINTEST) / 2.2)),
    deep: Math.max(0, Math.sqrt(A2 * Math.max(0, size ** (-1 / 3) - 1)) - 0.03 - above),
    id: Math.round(Math.min(40, Math.max(-9, Math.atan2(y, x) / PHASE))),
  };
}

/** What to say about a thing once it is out: a note, with its year filled in. */
export function describe({ notes = [], years, draw }) {
  const note = notes[Math.floor(draw(7) * notes.length)] ?? '';
  return years ? note.replace('9', Math.round(years[0] + (years[1] - years[0]) * draw(8))) : note;
}

// What you carry, and where and when you left. Kept in this browser if it allows that.
//
// dug: cells that are empty now. found: how many of each thing. kept: [name, cell] of everything
// that is not trash, in the order you found it; the cell tells the rest of its story. places: [key,
// kind] of those you have been to. missed: the cells of what you were told somebody still misses.
const KEY = 'standing-wave';
export const pouch = { dug: new Set(), found: {}, kept: [], places: [], missed: [], at: null };
try {
  const { dug, found, kept, places, missed, at, time } = JSON.parse(localStorage.getItem(KEY)) ?? {};
  hours.time = time ?? hours.time;
  Object.assign(pouch, { dug: new Set(dug), found: found ?? {}, places: places ?? [], missed: missed ?? [], at: at ?? null });
  pouch.kept = kept ?? remember();
} catch { /* a new pouch, then */ }

/** For pouches from before there was `kept`: works out which cell held which of the finds. */
function remember() {
  const left = Object.fromEntries(Object.entries(pouch.found).filter(([name]) => THINGS[name]?.kind > TRASH));
  const kept = [], others = [];
  for (const cell of pouch.dug) {
    const [i, j] = cell.split(',').map(Number), x = i * CELL, z = j * CELL;
    landWaves.observe(x, z, 0);
    const name = lost(i, j, x, z, () => [])?.name; // nor were there places then
    if (left[name] > 0) { left[name]--; kept.push([name, cell]); } else others.push(cell);
  }
  for (const [name, n] of Object.entries(left)) for (let k = 0; k < n; k++) kept.push([name, others.pop() ?? '0,0']);
  return kept;
}

/** Puts a thing in the pouch. Returns how many of its kind you have now. */
export function take({ name, kind, key }) {
  pouch.dug.add(key);
  if (kind !== TRASH) pouch.kept.push([name, key]);
  return pouch.found[name] = (pouch.found[name] ?? 0) + 1;
}

/** Every kind of thing worth keeping that the beach holds, with the stories of those you have. */
export const collection = () => NAMES.filter((name) => THINGS[name].kind !== TRASH).map((name) => ({
  ...THINGS[name], name,
  stories: pouch.kept.filter(([one]) => one === name)
    .map(([, cell]) => describe({ ...THINGS[name], draw: drawing(...cell.split(',').map(Number)) })),
}));

export function keep({ x, z, yaw }) {
  pouch.at = { x, z, yaw };
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...pouch, dug: [...pouch.dug], time: Math.round(hours.time) }));
  } catch { /* it lasts until you leave */ }
}

const several = (name) => name.replace(/(ny|ty|ch|)(?= with|$)/, (end) => ({ ny: 'nies', ty: 'ties', ch: 'ches' })[end] ?? 's');

/** Where you have been, in at most `most` letters. */
function travels(most) {
  const kinds = [...new Set(pouch.places.map(([, kind]) => kind))].filter((kind) => PLACES[kind]);
  const words = kinds.map((kind) => {
    const [name] = PLACES[kind].words, n = pouch.places.filter(([, one]) => one === kind).length;
    return n > 1 ? `${n} ${several(name.replace(/^an? /, ''))}` : name;
  });
  const all = `been to ${words.join(', ').replace(/, ([^,]*)$/, ' and $1')}`;
  return !words.length ? '' : all.length > most ? `been to ${pouch.places.length} places` : all;
}

/** What you have, as lines of at most `most` letters. */
export function tally(most) {
  const have = Object.entries(pouch.found).filter(([name]) => THINGS[name]);
  const trash = have.reduce((sum, [name, n]) => sum + (THINGS[name].kind === TRASH ? n : 0), 0);
  const kept = have.filter(([name]) => THINGS[name].kind !== TRASH)
    .sort(([a], [b]) => THINGS[b].kind - THINGS[a].kind).map(([name, n]) => (n > 1 ? `${n} ${several(name)}` : name));
  const lines = trash ? [`${trash} bit${trash > 1 ? 's' : ''} of trash off the beach`] : [];
  for (const words of kept) {
    if (lines.length > 1 && `${lines.at(-1)}, ${words}`.length <= most) lines.push(`${lines.pop()}, ${words}`);
    else lines.push(words);
  }
  const been = travels(most);
  return been ? [...lines.slice(0, 4), been] : lines.slice(0, 5);
}
