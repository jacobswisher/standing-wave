import { wooded } from './forest.js';
import { DAY, hours } from './hours.js';
import { coastal } from './isle.js';
import { placesNear } from './places.js';
import { scatter, TAU } from './psi.js';
import { land, wrack } from './world.js';

// What the sea leaves once in a while, for whoever has eyes for it. It lies in the open, most of it in the line where
// the highest waves end. No detector hears it. Every night the sea takes what is left and brings something else.
//
// Three in four are glass: bottles, broken, and then rolled in the sand for thirty years or a hundred.

const GLASS = ['shard', 'slab', 'stub'];
const glass = (common, tone, notes, more) => ({ shapes: GLASS, common, tone, clear: 0.8, gloss: 0.12, size: [0.95, 1.5], ring: [2700, 0.05], counted: 'piece of sea glass', notes, ...more });

// `common`: how often, against the others; `dune`: it lies elsewhere. `tone`: see KINDS in strewn.js. `clear`: how much light passes through it, below 0
// if it is hollow. `gloss`: how smooth it is. `great`: a find to remember. `counted`: as what, if not by its name.
// The rest as in buried.js.
export const GIFTS = {
  'white glass': glass(20, [285, 0.16, 1.5, 8, 2], ['a milk bottle, or a window', 'lemonade, or gin', 'it took the sea thirty years to make it this soft']),
  'brown glass': glass(19, [447, 0.9, 0.62, 10, 2], ['a beer bottle, long ago', 'somebody threw it in. the sea made it good', 'medicine, or beer. both helped']),
  'green glass': glass(18, [1318, 0.6, 0.66, 12, 2], ['wine, long finished', 'a bottle that never carried a letter', 'somebody had a good summer, and this is left of it']),
  'pale green glass': glass(8, [1292, 0.32, 1.5, 10, 2], ['nobody makes glass of this green any more', 'old lemonade. it went flat around 9'], { years: [1920, 1961] }),
  'sea blue glass': glass(6, [738, 0.4, 1.7, 8, 2], ['from a jar in some pantry, around 9', 'the iron in the sand made it blue. nobody meant to'], { years: [1880, 1925] }),
  'deep blue glass': glass(2.6, [596, 0.98, 1.05, 8, 2], ['poison came in blue, so that you knew it in the dark', 'a medicine for something, a hundred years ago']),
  'violet glass': glass(1.6, [548, 0.33, 1.8, 6, 2], ['it was white once. a hundred years of sun turned it']),
  'red glass': glass(0.7, [482, 1, 1.4, 5, 2], ['the lantern of a ship, port side', 'they put gold into glass to make it this red'], { great: true, counted: 'piece of red glass' }),

  'piece of amber': { shapes: ['amber'], common: 2.6, tone: [428, 0.93, 1.25, 26, 2], clear: 0.7, gloss: 0.35, size: [0.7, 1.25], ring: [900, 0.012],
    notes: ['forty million years old, and warm in your hand', 'a gnat in it has not moved for forty million years', 'it weighs next to nothing. that is how you know'] },
  'stone with a hole': { shapes: ['holed stone'], common: 4.5, tone: [368, 0.24, 0.62, 26, 2], size: [0.85, 1.5], ring: [1500, 0.012],
    notes: ['people hang them over the door, for luck', 'look through it and you see what is really there', 'a small clam drilled it, and moved out'] },
  "mermaid's purse": { shapes: ["mermaid's purse"], common: 4, tone: [450, 0.6, 0.075, 20, 1], gloss: 0.4, size: [0.85, 1.2],
    notes: ['a skate grew up in it, and then swam off', 'empty. whoever lived in it is a fish now'] },
  'sea urchin': { shapes: ['sea urchin'], common: 4, tone: [553, 0.3, 1.55, 14, 0.5], size: [0.75, 1.3], ring: [2100, 0.012],
    notes: ['the same thing five times, as with a starfish', 'its spines are gone. the pattern stays'] },
  'sherd of a plate': { shapes: ['sherd'], common: 4.5, tone: [290, 0.2, 1.7, 6, 1], gloss: 0.6, size: [0.9, 1.3], ring: [3300, 0.06],
    notes: ['half a willow, and no more plate', 'somebody got into trouble for this'] },
  'clay pipe': { shapes: ['clay pipe'], common: 1.6, tone: [298, 0.34, 1.35, 12, 1], size: [0.95, 1.15], ring: [2600, 0.04],
    notes: ['somebody smoked it by the sea around 9', 'bitten through, by a sailor who had run out of tobacco'], years: [1680, 1840] },
  'glass marble': { shapes: ['marble'], common: 1.3, tone: [748, 0.42, 1.7, 26, 0.5], clear: 0.8, gloss: 0.7, size: [0.95, 1.1], ring: [3800, 0.08],
    notes: ['the stopper of a lemonade bottle. children broke them to get at it'] },
  'sea heart': { shapes: ['sea heart'], common: 1.2, tone: [452, 0.8, 0.2, 16, 1], gloss: 0.85, size: [0.85, 1.15], ring: [700, 0.02],
    notes: ['a bean from a river in the tropics. it drifted for a year or more', 'sailors carried one so as not to drown'] },
  "shark's tooth": { shapes: ["shark's tooth"], common: 1.6, tone: [600, 0.25, 0.16, 30, 3], gloss: 0.7, size: [0.8, 1.4], ring: [2900, 0.03],
    notes: ['ten million years old, and still sharp', 'it had three hundred of them, and lost one every week'] },
  'ammonite': { shapes: ['ammonite'], common: 1.1, tone: [430, 0.72, 0.6, 22, 0.5], gloss: 0.5, size: [0.8, 1.3], ring: [1700, 0.03], great: true,
    notes: ['180 million years old. it liked the sea, too', 'it grew by the same share every day of its life. so waves can draw it'] },
  // no sea brought this. It lies up on the dunes, where the wind lays it free
  'petrified lightning': { shapes: ['fulgurite'], common: 0, dune: true, tone: [344, 0.46, 0.86, 30, 6], gloss: 0.35, size: [0.9, 1.4], ring: [2350, 0.035], great: true, counted: 'piece of petrified lightning',
    notes: ['a lightning struck the sand, and this is the way it took', 'glass, and hollow. a thousandth of a second made it', 'only lightning gets sand this hot'] },
  'glass float': { shapes: ['float'], common: 0.45, tone: [775, 0.5, 1.7, 8, 1], clear: -1, gloss: 1, size: [0.95, 1.2], ring: [1250, 0.5], great: true, large: true,
    notes: ['it held up a net off japan, and then it let go', 'some glassblower\'s breath is still in it'] },
  'rubber duck': { shapes: ['duck'], common: 0.35, tone: [885, 0.6, 1.5, 6, 0.5], gloss: 0.4, size: [1, 1], ring: [640, 0.03], great: true, large: true,
    notes: ['28800 of them fell off a ship in 1992. this one is still on its way'] },
};
const NAMES = Object.keys(GIFTS), LAID = NAMES.filter((name) => GIFTS[name].dune), total = NAMES.reduce((sum, name) => sum + GIFTS[name].common, 0);

const CELL = 5.5;    // metres. At most one in a cell
const OFTEN = 0.2;   // so that the line has one every 25 m or so
const HIGH = 0.025;  // of the cells up on the dunes have one, too: one on every 170 m by 170 m
const DUNE = [2.4, 0.3]; // m, how high up that is at least, and how steep at most
const SHUFFLE = 3;   // another number, other gifts

/** The day they came with: it begins at midnight. */
export const today = () => Math.floor(hours.time / DAY);

/** Whether something with this key would be gone by now anyway. */
export const bygone = (key) => key[0] === 'g' && +key.split(',')[2] < today() - 1;

/** Repeatable chances for whatever has this key. */
export const chances = (key) => { const [i, j, day] = key.slice(1).split(',').map(Number); return (n) => scatter(i * 3.71 + j * 9.13 + day * 29.3 + n * 41.9 + SHUFFLE); };

/** What the sea left in cell (i, j) on some day, if anything. */
function given(i, j, day) {
  const key = `g${i},${j},${day}`, draw = chances(key);
  if (draw(0) > 1 - HIGH) {
    const x = (i + draw(1)) * CELL, z = (j + draw(2)) * CELL, [h, gx, gz] = land.survey(x, z);
    return h > DUNE[0] && Math.hypot(gx, gz) < DUNE[1] && coastal(x, z) > 0.5 && !placesNear(x, z, 1.6).length && !wooded(x, z, 1) ? laid(LAID[Math.floor(draw(5) * LAID.length)], key, draw, x, z) : null;
  }
  if (draw(0) > OFTEN) return null;
  // in the line, or below it, where the sand is still wet: from anywhere in the cell up or down the beach until there
  let x = (i + draw(1)) * CELL, z = (j + draw(2)) * CELL, shift = 0;
  const off = draw(3) < 0.7 ? 0.022 * (2 * draw(4) - 1) : -0.03 - 0.16 * draw(4);
  for (let round = 0; round < 4; round++) {
    const [height, gx, gz] = land.survey(x, z), up = wrack.survey(x, z)[0] + off - height, by = up / (gx * gx + gz * gz);
    if (round === 3 && Math.abs(up) > 0.02) return null; // there is no such place near by
    x += by * gx;
    z += by * gz;
    shift += by * Math.hypot(gx, gz);
  }
  if (!(Math.abs(shift) < CELL / 2) || coastal(x, z) < 0.5 || placesNear(x, z, 1.6).length) return null;
  let left = draw(5) * total;
  return laid(NAMES.find((one) => (left -= GIFTS[one].common) < 0) ?? NAMES[0], key, draw, x, z);
}
/** One of that name, as it lies there. */
function laid(name, key, draw, x, z) {
  const gift = GIFTS[name], { shapes, size, tone, clear = 0, gloss = 0.2, large } = gift, [h, gx, gz] = land.survey(x, z), turn = TAU * draw(6);
  return {
    ...gift, name, key, draw, gift: true, x, z, h, large, tone, clear, gloss, back: false, own: TAU * draw(7),
    shape: shapes[Math.floor(draw(8) * shapes.length)], size: size[0] + (size[1] - size[0]) * draw(9), pose: [Math.cos(turn), Math.sin(turn), gx, gz],
  };
}

const known = new Map();
/** Everything of the kind within so many metres of a place, on one day, or on that which `day` tells for each cell. */
export function giftsNear(x, z, reach, day = today()) {
  const found = [], from = (v) => Math.floor((v - reach) / CELL) - 1, to = (v) => Math.floor((v + reach) / CELL) + 1;
  if (known.size > 20000) known.clear();
  for (let i = from(x); i <= to(x); i++) for (let j = from(z); j <= to(z); j++) {
    const then = typeof day === 'function' ? day(`${i},${j}`) : day, key = `${i},${j},${then}`;
    if (!known.has(key)) known.set(key, given(i, j, then));
    const gift = known.get(key);
    if (gift && Math.hypot(gift.x - x, gift.z - z) < reach) found.push(gift);
  }
  return found;
}

/** The same for somebody who walks about: the sea takes nothing and brings nothing as long as they are near. */
export function giftsAbout(reach) {
  let laid = new Map();        // the day of what lies in each cell
  return (x, z) => {
    const still = new Map(), found = giftsNear(x, z, reach, (cell) => {
      still.set(cell, laid.get(cell) ?? today());
      return still.get(cell);
    });
    laid = still;
    return found;
  };
}

/** One of them as it is on the cloth: the most typical there is. */
export function typical(name) {
  const { shapes, tone, clear = 0, gloss = 0.2 } = GIFTS[name];
  return { shape: shapes[name.length % shapes.length], tone, clear, gloss, own: name.length, back: false };
}
