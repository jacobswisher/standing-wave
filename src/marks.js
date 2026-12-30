import { banksNear } from './banks.js';
import { wooded } from './forest.js';
import { coastal, rests, shareOf } from './isle.js';
import { lines, REACH, way as path } from './maze.js';
import { CELL, pegIn } from './pegs.js';
import { placesNear, slide } from './places.js';
import { scatter, TAU } from './psi.js';
import { land, WIND } from './world.js';

// What lies under the beach and shows only from above. A ditch that was filled in long ago stays damp for longer than the sand
// around it, so its line is dark; a wall is dry sooner, and pale. Whoever stands there sees sand. From up high it is a ship.
// There is one near every kite that somebody tied down, and more of them elsewhere: how you see them is told in stains.js, what
// else is left of them in buried.js.

const SHUFFLE = 242;             // another number, other people
const LOW = 0.3, HIGH = 2.7;     // m above the still sea, no lower and no higher lies any of it
const STEEP = 0.19;
const MEADOW = 12;               // m, as high as that under a meadow, where grass grows greener over a ditch
const FREE = 4, APART = 14, QUIET = 26; // m around one: no tree, nothing else worth walking to, no seals
const BETWEEN = 45;              // m, from the middle of one to that of one near a kite
const OFTEN = 0.5;               // how often there is another, in a quarter of a cell

// Half the length and half the beam of the ship, and how far around it the ditch of its mound goes. Its hull is half a wave,
// at rest at both ends.
const SHIP = { long: 11, wide: 2.6, mound: 14.2 };
const hull = (x) => SHIP.wide * Math.max(0, Math.cos(TAU / 4 * x / SHIP.long)) ** 0.8;
const PLANKS = [1, 0.68, 0.36], RIB = 1.15; // where her planks met, as shares of that; m from rib to rib
const HOUSE = { ditch: 5.9, posts: 3.7, door: 0.24 }; // m; half the gap in it, radians
const NAVE = [-6.2, 1.8, 2.7], CHOIR = [4.3, 1.9]; // m: from, to, half as wide; to, half as wide, which is how round its end is

const ring = (r, from = 0, to = TAU, x = 0, z = 0) => {
  const many = Math.ceil(r * Math.abs(to - from) / 0.35);
  return Array.from({ length: many + 1 }, (_, n) => { const a = from + (to - from) * n / many; return [x + r * Math.cos(a), z + r * Math.sin(a)]; });
};
const straight = (...corners) => corners.slice(1).flatMap(([bx, bz], n) => {
  const [ax, az] = corners[n], many = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.35);
  return Array.from({ length: many }, (_, k) => [ax + (bx - ax) * k / many, az + (bz - az) * k / many]);
}).concat([corners.at(-1)]);
const along = (from, to, f) => Array.from({ length: Math.ceil((to - from) / 0.35) + 1 }, (_, n, many = Math.ceil((to - from) / 0.35)) => { const x = from + (to - from) * n / many; return [x, f(x)]; });
const dot = (x, z, r) => [[x - r, z], [x, z], [x + r, z]];

/**
 * The kinds of them. `common`: how common each is; `size`: half as long and half as wide as the ground it needs, m; `faces`: which way
 * its x axis points, if it matters: straight to the sea, or to the sunrise; `words`: what you are told when you stand in it;
 * `drawn`: the lines of it, each as [points, half as wide, how much darker (below 0: paler), and how it is];
 * `holds`: what lies there, as [name, x, z, how often].
 */
export const MARKS = {
  ship: {
    common: 1.3, size: [SHIP.long + 0.6, SHIP.wide + 0.5],
    words: ['a buried ship', 'the wood is long gone. its nails still lie in rows'],
    drawn({ mound }) {
      const { long } = SHIP, strakes = PLANKS.flatMap((share, n) => [1, -1].map((side) => [along(-long, long, (x) => side * share * hull(x)), n ? 0.17 : 0.32, n ? 0.45 : 1]));
      const ribs = Array.from({ length: 17 }, (_, n) => (n - 8) * RIB).map((x) => [straight([x, -hull(x)], [x, hull(x)]), 0.21, 0.6]);
      return [[along(-long, long, () => 0), hull, 0.75, { soft: true }], [straight([-2.1, 0], [2.1, 0]), 1.5, 0.5], ...strakes, ...ribs, [straight([-long - 0.4, 0], [long + 0.4, 0]), 0.24, 0.8],
        ...(mound ? [[ring(SHIP.mound, 0.16, TAU - 0.1), 0.8, 0.6]] : [])];
    },
    holds: (draw) => [
      ...PLANKS.flatMap((share) => [1, -1].flatMap((side) => Array.from({ length: 15 }, (_, n) => { const x = (n - 7) * 1.4; return ['clench nail', x, side * share * hull(x), 0.52]; }))),
      ['gold buckle', 0.9 * draw(1) - 0.2, 0.7 * draw(2) - 0.35, 1], ['spindle whorl', -1.1, 0.5, 0.4],
    ],
  },
  house: {
    common: 2.4, size: [7.2, 7.2], faces: 'sunrise',
    words: ['a round house', 'its door looked to the sunrise. somebody swept this floor every day'],
    drawn({ own }) {
      const { ditch, posts, door } = HOUSE, pits = [[0.9, 0.5], [2.3, 0.62], [3.5, 0.45], [5.1, 0.55]].map(([a, r]) => [dot(6.95 * Math.cos(a + own), 6.95 * Math.sin(a + own), 0.6 * r), r, 0.7]);
      return [[ring(ditch, door, TAU - door), 0.36, 0.9], [ring(ditch - 0.9, door + 0.05, TAU - door - 0.05), 0.12, 0.45],
        ...Array.from({ length: 11 }, (_, n) => TAU * (n + 0.5) / 11).map((a) => [dot(posts * Math.cos(a), posts * Math.sin(a), 0.12), 0.27, 1]),
        ...[1, -1].map((side) => [dot(ditch + 0.9, 1.25 * side, 0.14), 0.3, 1]), [dot(-0.2, 0.15, 0.4), 0.62, 0.85], ...pits];
    },
    holds: (draw) => [
      ['spindle whorl', 1 - 2.4 * draw(1), 0.9, 1], ['spindle whorl', -1.8, -1.6 * draw(2), 0.3],
      ['bronze axe', HOUSE.ditch + 0.2, 0.6 * draw(3) - 0.3, 0.5], ['roman brooch', 2.6 * draw(4), -2.4, 0.35],
    ],
  },
  chapel: {
    common: 1.2, size: [7, 3.6], faces: 'sunrise',
    words: ['a chapel', 'one winter the sand came in at the door, and stayed'],
    drawn() {
      const [west, arch, side] = NAVE, [east, round] = CHOIR;
      return [
        ...[1, -1].map((s) => [straight([west, 0.75 * s], [west, side * s], [arch, side * s], [arch, 1.15 * s]), 0.42, -1]),
        [[...straight([arch, -round], [east, -round]), ...ring(round, -TAU / 4, TAU / 4, east), ...straight([east, round], [arch, round])], 0.42, -1],
        [straight([east + 0.2, -0.65], [east + 0.2, 0.65]), 0.36, -0.9], [straight([west + 0.6, 0], [arch - 0.4, 0]), side - 0.5, -0.24],
      ];
    },
    holds: (draw) => [
      ['pilgrim badge', NAVE[0] + 0.5 + draw(1), 1.2 * draw(2) - 0.6, 1], ['pilgrim badge', -2, 1.6, 0.25], ['small bell', 0.8, -1.9, 0.3],
      ...[0, 1, 2].map((n) => ['silver penny', CHOIR[0] - 1.1 + 1.6 * draw(5 + n), 1.8 * draw(8 + n) - 0.9, 0.5]),
    ],
  },
  labyrinth: {
    common: 1.8, size: [REACH + 0.3, REACH + 0.3], faces: 'sea',
    words: ['a labyrinth', 'fishermen walked it for a good wind    one way in, and no choice'],
    drawn: () => [                // its open side is ahead, and so many feet have worn its way
      [path.filter((_, n) => n % 2 === 0 || n === path.length - 1).map(([x, z]) => [z, x]), 0.36, 0.5, { soft: true }],
      ...lines.map((points) => [points.map(([x, z]) => [z, x]), 0.21, -1, { stones: true }]),
    ],
    holds: () => [['silver ring', 0.78, 0, 1]],
  },
};
const KINDS = Object.keys(MARKS), total = KINDS.reduce((sum, kind) => sum + MARKS[kind].common, 0);

/** Whether ground of such a size, whose x axis points along `way`, is dry, flat and free enough. */
function fits(x, z, way, [long, wide]) {
  const c = Math.cos(way), s = Math.sin(way), spots = [[0, 0, 0]];
  for (const share of [1, 0.55]) for (let n = 0; n < 10; n++) spots.push([share * long * Math.cos(n * TAU / 10), share * wide * Math.sin(n * TAU / 10)]);
  const high = coastal(x, z) > 0.5 ? HIGH : shareOf('meadow', x, z) > 0.6 ? MEADOW : 0, low = Math.max(LOW, rests(x, z)[0] + 0.3);
  if (!spots.every(([a, b]) => { const [h, gx, gz] = land.survey(x + a * c - b * s, z + a * s + b * c); return h > low && h < high && Math.hypot(gx, gz) < STEEP; })) return false;
  if (placesNear(x, z, long + APART).length || banksNear(x, z, long + QUIET).length) return false;
  const apart = long - wide;     // along something long, a few circles
  return (apart > 1 ? [-apart, 0, apart] : [0]).every((a) => !wooded(x + a * c, z + a * s, wide + FREE));
}

const AROUND = [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => [i, j]));
/** The one of cell (i, j) that is the n-th: the first of them is upwind of the kite there, where you see it from that. */
function settle(i, j, n) {
  const draw = (k) => scatter(i * 4.77 + j * 9.53 + n * 21.1 + k * 3.19 + SHUFFLE), peg = n ? null : pegIn(i, j);
  if (n ? draw(1) > OFTEN : !peg) return null;
  const others = n ? AROUND.flatMap(([di, dj]) => mark(i + di, j + dj, 0) ?? []) : [], [qi, qj] = [i + 0.5 * (n >> 1), j + 0.5 * (n & 1)];
  for (let k = 0; k < 40; k++) {
    const chance = (m) => draw(11 * k + m);
    let x, z, left = chance(3) * total;
    if (peg) {
      const wider = 1 + 0.03 * k, back = WIND + TAU / 2 + 1.2 * wider * (chance(1) - 0.5), far = 13 + 16 * wider * chance(2);
      [x, z] = [peg.x + far * Math.cos(back), peg.z + far * Math.sin(back)];
    } else {                     // each has a quarter of the cell
      const from = [(qi + 0.06 + 0.38 * chance(1)) * CELL, (qj + 0.06 + 0.38 * chance(2)) * CELL], at = shareOf('meadow', ...from) > 0.6 ? { x: from[0], z: from[1] } : slide(from, 0.7 + 0.6 * chance(4), [0, 0.12], 25);
      if (!at || Math.abs(at.x / CELL - qi - 0.25) > 0.21 || Math.abs(at.z / CELL - qj - 0.25) > 0.21) continue;
      ({ x, z } = at);
      if (others.some((one) => Math.hypot(one.x - x, one.z - z) < BETWEEN)) continue;
    }
    const [h, gx, gz] = land.survey(x, z), kind = KINDS.find((one) => (left -= MARKS[one].common) < 0), { size, faces } = MARKS[kind];
    if (h < LOW || h > MEADOW) continue;
    const way = faces === 'sunrise' ? TAU / 4 + 0.16 * (chance(5) - 0.5) : faces === 'sea' ? Math.atan2(-gz, -gx) : TAU * chance(5);
    if (!fits(x, z, way, size)) continue;
    const mound = kind === 'ship' && fits(x, z, way, [SHIP.mound + 0.6, SHIP.mound + 0.6]);
    return { key: `m${i},${j},${n}`, i, j, n, kind, x, z, way, mound, own: TAU * chance(6), reach: mound ? SHIP.mound + 0.6 : size[0] };
  }
  return null;
}

const found = new Map();
function mark(i, j, n) {
  const key = `${i},${j},${n}`;
  if (!found.has(key)) found.set(key, settle(i, j, n));
  return found.get(key);
}

/** Finds a place for one more of the marks about (x, z), as that takes a moment. Tells whether all within some metres have theirs. */
export function settled(x, z, within) {
  for (let n = 0; n < 4; n++) {  // the first of all cells around, then the others, which keep away from those
    const wide = within + (n ? 0 : CELL), from = (v) => Math.floor((v - wide) / CELL), to = (v) => Math.floor((v + wide) / CELL);
    for (let i = from(x); i <= to(x); i++) for (let j = from(z); j <= to(z); j++) if (!found.has(`${i},${j},${n}`)) { mark(i, j, n); return false; }
  }
  return true;
}

export { mark as markOf };

/** The marks whose middle is within some metres of (x, z), nearest first, each with `away`. */
export function marksNear(x, z, within) {
  const near = [], from = (v) => Math.floor((v - within) / CELL), to = (v) => Math.floor((v + within) / CELL);
  for (let i = from(x); i <= to(x); i++) for (let j = from(z); j <= to(z); j++) for (let n = 0; n < 4; n++) {
    const one = mark(i, j, n), away = one && Math.hypot(one.x - x, one.z - z);
    if (one && away < within) near.push({ ...one, away });
  }
  return near.sort((a, b) => a.away - b.away);
}

/** A place in the frame of a mark, for one in the world. */
export const within = ({ x, z, way }, [px, pz]) => { const c = Math.cos(way), s = Math.sin(way), dx = px - x, dz = pz - z; return [dx * c + dz * s, dz * c - dx * s]; };
/** And the other way round. */
export const placed = ({ x, z, way }, [a, b]) => { const c = Math.cos(way), s = Math.sin(way); return [x + a * c - b * s, z + a * s + b * c]; };
