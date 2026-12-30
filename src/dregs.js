import { EVENING, hours } from './hours.js';
import { coastal } from './isle.js';
import { PLACES, placesNear, slide } from './places.js';
import { scatter } from './psi.js';
import { squalls } from './squall.js';
import { land } from './world.js';

// Black sand. The waves of a storm run farther up the beach than any others, and as they go they take the light sand with them.
// What is heavy stays: grains of iron ore and garnet, in dark streaks along the line where those waves ended, and in among them
// whatever else is heavy. Lead, iron, coins and gold lie close together there and not deep, and all that is made of thin tin is
// gone. So people who do this go out right after a storm. Then the wind covers it all with light sand again.
//
// Where a streak lies depends on the land and on the number of the storm: no two leave them in the same places.

const CELL = 44, OFTEN = 0.72;   // m. At most one streak begins in a cell, and in so many of those where one could
const APART = 6;                 // m, at least, from one to another
const LEVEL = [0.32, 0.47];      // m above the still sea that they lie: no other wave comes up here
const SLOPE = [0.012, 0.11];     // of the beach there
const LONG = [6, 17];            // m, how far each runs to either side of where it began
const BAND = 0.055, WIDE = [0.8, 2.6]; // m up and down the slope that it covers, and half as wide it is for that, m
const STRAIGHT = 5;              // m to either side over which its course is evened out: a wave that runs up so far does not turn aside for every bump
const COMES = [25, 95], GOES = [1000, 1240]; // s after the storm was nearest, in which they come and go
const SHUFFLE = 41;              // another number, other streaks

// What stays there, and how common each is. The first few are trash, as everywhere.
export const HEAVY = {
  'fishing weight': 8.5, nail: 4.5, 'rusty bolt': 2.8, 'old battery': 0.9, spring: 0.5,
  coin: 3.2, 'nickel coin': 1.6, 'lead ball': 1.1, "ship's nail": 0.8, 'brass button': 0.5, 'old key': 0.5, 'shoe buckle': 0.35, padlock: 0.25, thimble: 0.2, horseshoe: 0.15,
  'silver ring': 0.34, 'gold ring': 0.3, 'piece of eight': 0.24, 'gold nugget': 0.22, 'silver penny': 0.12, 'gold ring with a stone': 0.08, 'gold coin': 0.06, 'iron meteorite': 0.04,
};
// And what the water takes away with the light sand.
const TAKEN = new Set(['ring pull', 'can tab', 'crown cap', 'scrap of foil', 'crushed can', 'hairgrip', 'twist of wire', 'fish hook', 'screw cap', 'tealight cup', 'scrap of can', 'lighter', 'safety pin', 'sardine lid', 'tent peg']);
const total = Object.values(HEAVY).reduce((sum, share) => sum + share, 0);

const mix = (a, b, s) => a + (b - a) * s;
const swell = (x, a, b) => Math.sin(Math.PI / 2 * Math.min(1, Math.max(0, (x - a) / (b - a)))) ** 2;

/** From where it begins as far as the beach is right for it: points about a metre apart, each [x, z, half as wide]. */
function follow({ x, z }, height, long, way) {
  const points = [];
  for (let far = 0; far < long; far += 1) {
    const [h, gx, gz] = land.survey(x, z), steep = Math.hypot(gx, gz);
    if (steep < SLOPE[0] || steep > SLOPE[1]) break;
    points.push([x, z, Math.min(WIDE[1], Math.max(WIDE[0], BAND / steep))]);
    const back = (height - h) / steep;
    x += (-way * gz + back * gx) / steep;
    z += (way * gx + back * gz) / steep;
  }
  return points;
}

/** What storm number n could leave in cell (i, j), if anything. */
function streak(i, j, n) {
  const draw = (k) => scatter(i * 4.43 + j * 7.19 + n * 1.31 + k * 23.7 + SHUFFLE);
  if (draw(0) > OFTEN) return null;
  for (let k = 0; k < 24; k += 6) {
    const height = mix(...LEVEL, draw(k + 3)), at = slide([(i + draw(k + 1)) * CELL, (j + draw(k + 2)) * CELL], height, SLOPE, CELL / 2);
    if (!at || coastal(at.x, at.z) < 1) continue;
    const bent = [...follow(at, height, mix(...LONG, draw(k + 4)), -1).reverse(), ...follow(at, height, mix(...LONG, draw(k + 5)), 1).slice(1)];
    if (bent.length < 12) continue;
    const points = bent.map((_, m) => {
      const far = Math.min(STRAIGHT, m, bent.length - 1 - m), some = bent.slice(m - far, m + far + 1).map((p, k) => [p, Math.cos(Math.PI / 2 * (k - far) / (far + 1)) ** 2]), all = some.reduce((sum, [, share]) => sum + share, 0);
      return [0, 1, 2].map((v) => some.reduce((sum, [p, share]) => sum + p[v] * share, 0) / all);
    });
    const mid = points[points.length >> 1], [x, z] = mid, reach = Math.max(...points.map((p) => Math.hypot(p[0] - x, p[1] - z)));
    if (placesNear(x, z, reach + 24).some(({ kind, away }) => away < reach + (PLACES[kind].core ?? 0) + PLACES[kind].room)) continue;
    // it is narrow at either end
    points.forEach((p, m) => { p[2] *= 0.35 + 0.65 * swell(Math.min(m, points.length - 1 - m), -1, 5); });
    return { i, j, n, x, z, height, reach, points, key: `${i},${j},${n}`, draw };
  }
  return null;
}

/** What lies in it: [name, x, z, key] each. */
export function holds({ i, j, n, points, draw }) {
  return Array.from({ length: 5 + Math.floor(5 * draw(31)) }, (_, k) => {
    const own = (m) => draw(40 + 5 * k + m), at = mix(1, points.length - 2, own(0)), a = points[Math.floor(at)], b = points[Math.floor(at) + 1], s = at % 1;
    const dx = b[0] - a[0], dz = b[1] - a[1], long = Math.hypot(dx, dz), off = 0.75 * (2 * own(1) - 1) * mix(a[2], b[2], s);
    let left = own(2) * total;
    const name = Object.keys(HEAVY).find((one) => (left -= HEAVY[one]) < 0);
    return [name, a[0] + s * dx - off * dz / long, a[1] + s * dz + off * dx / long, `${i},${j},${FIRST + 20 * n + k}`];
  });
}
const FIRST = 1e6;               // greater than any such number in marks.js

/** Whether what has this key lay in black sand that is long gone. */
export const buriedAgain = (key) => { const k = +key.split(',')[2]; return k >= FIRST && 10 * Math.floor((k - FIRST) / 20) + 2 * GOES[1] < hours.time; };

const known = new Map();         // [cell and storm]: what could be there, or null; and `alone`, whether it is
const could = (i, j, n) => {
  const key = `${i},${j},${n}`;
  if (!known.has(key)) known.set(key, streak(i, j, n));
  return known.get(key);
};
/** Whether none of its neighbours that go before it comes too near. */
function alone(one) {
  for (let di = -2; di <= 2; di++) for (let dj = -2; dj <= 2; dj++) {
    const other = (di || dj) && could(one.i + di, one.j + dj, one.n);
    if (!other || other.draw(30) < one.draw(30) || Math.hypot(other.x - one.x, other.z - one.z) > one.reach + other.reach + APART) continue;
    if (one.points.some(([x, z]) => other.points.some(([ox, oz]) => Math.hypot(ox - x, oz - z) < APART))) return false;
  }
  return true;
}
/** Works some of that out, a few cells at a time. Returns whether everything within so many metres is known. */
export function ahead(n, x, z, within) {
  const far = within + LONG[1] + 3 * CELL, from = (v) => Math.floor((v - far) / CELL), to = (v) => Math.floor((v + far) / CELL);
  let left = 3;
  for (let i = from(x); i <= to(x); i++) for (let j = from(z); j <= to(z); j++) if (!known.has(`${i},${j},${n}`)) {
    if (!left--) return false;
    could(i, j, n);
  }
  return true;
}
/** The streaks that a storm left within so many metres of a place. */
export function streaksOf(n, x, z, within) {
  const found = [], far = within + LONG[1] + CELL / 2, from = (v) => Math.floor((v - far) / CELL), to = (v) => Math.floor((v + far) / CELL);
  if (known.size > 4000) known.clear();
  for (let i = from(x); i <= to(x); i++) for (let j = from(z); j <= to(z); j++) {
    const one = could(i, j, n);
    if (one && Math.hypot(one.x - x, one.z - z) < within + one.reach && (one.alone ??= alone(one))) found.push(one);
  }
  return found;
}

/** How far a place is inside a streak: 1 in its middle, 0 at its edge, and below that outside. */
export function inside({ x, z, reach, points }, px, pz) {
  if (Math.hypot(px - x, pz - z) > reach + WIDE[1]) return -1;
  let most = -1;
  for (const [ax, az, half] of points) {
    const off = Math.hypot(px - ax, pz - az);
    if (off < half + 0.5) most = Math.max(most, 1 - Math.sqrt(Math.max(0, off * off - 0.25)) / half); // (they are a metre apart)
  }
  return most;
}

let checked = NaN, storm = null, there = 0; // when that was last looked up; whose black sand lies there, and how much of it
/** The number of the storm whose black sand is out, or null, and how much of it there is, 0..1. */
export function out() {
  const { time } = hours;
  if (!(Math.abs(time - checked) < 1)) {
    checked = time;
    const past = squalls(Math.max(EVENING, time - GOES[1]), time - COMES[0]).at(-1), // (what was before that evening nobody knows)
      next = past && squalls(Math.max(past.time + 1, time - COMES[0]), time + 75)[0];
    storm = past?.n ?? null;     // (the next storm's waves take it away before they bring their own)
    there = past ? swell(time - past.time, ...COMES) * (1 - swell(time - past.time, ...GOES)) * (next ? 1 - swell(time, next.time - 70, next.time + COMES[0] - 5) : 1) : 0;
  }
  return [storm, there];
}

const about = { x: NaN, z: NaN, n: null, all: [] }, STEP = 4;
/** The streaks that lie out now within so many metres of a place. */
export function dregsAt(x, z, within = 1) {
  const [n] = out();
  if (n === null) return [];
  if (within > STEP) return streaksOf(n, x, z, within + WIDE[1]);
  if (n !== about.n || !(Math.hypot(x - about.x, z - about.z) < STEP)) Object.assign(about, { x, z, n, all: streaksOf(n, x, z, 2 * STEP + WIDE[1]) });
  return about.all.length ? about.all.filter((one) => Math.hypot(one.x - x, one.z - z) < one.reach + within + WIDE[1]) : about.all;
}

/** How deep in black sand you are at a place, 0..1. */
export const dark = (x, z) => dregsAt(x, z).reduce((most, one) => Math.max(most, inside(one, x, z)), 0) * out()[1];

/** Whether the storm has taken away what used to lie somewhere. */
export const taken = ({ name, x, z }) => TAKEN.has(name) && dregsAt(x, z).some((one) => inside(one, x, z) > 0);
