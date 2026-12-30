import { banksNear } from './banks.js';
import { wooded } from './forest.js';
import { coastal, exposed } from './isle.js';
import { atOnce } from './later.js';
import { marksNear, settled } from './marks.js';
import { placesNear, slide } from './places.js';
import { scatter, TAU } from './psi.js';
import { land } from './world.js';

// Ledges of rock at the water's edge: where they are, how they are shaped, and where water stays on them when the tide
// goes out. How they look is told in rock.js, and who lives there in pools.js.
//
// Their beds were laid down flat, one on the other, and have been tilted since. So they stick out one behind the other,
// each with a steep side towards the land: a wave with a steep side. Longer waves bend it, and beds widen, narrow and end.
// There are none where great waves would wash over them: nothing that lives in a pool could stay.

const CELL = 170;                 // m
const LIES = 0.05;                // m above the still sea, the middle of one
const STEEP = [0.036, 0.1];
const FREE = 13.5;                // m, from trees
const QUIET = { places: 33, seals: 52, marks: 46 }; // m, from there
const APART = 120;                // m, two of them at least
const COAST = 77;                 // another number, other ledges

export const HALF = [7.2, 10.2];  // m, half of what is worked out of one: towards the sea, and along the shore
export const GRAIN = 0.06;        // m, how fine that is
export const MANY = HALF.map((half) => Math.round(2 * half / GRAIN) + 1); // numbers, so many
export const NONE = -9;           // the level of water where there is none

const { sin, cos } = Math;
const packet = (kappa, cosine) => Math.exp(kappa * (cosine - 1)); // see psi.js
const soft = (s) => { const t = Math.min(1, Math.max(0, s)); return t * t * (3 - 2 * t); };

/** Looks for a place for a ledge in cell (i, j). */
function* settle(i, j) {
  let best = null;
  for (let k = 0; k < 16; k++) {
    yield;
    const draw = (n) => scatter(i * 6.13 + j * 8.71 + k * 2.93 + n * 37.7 + COAST);
    const at = slide([(i + 0.06 + 0.88 * draw(0)) * CELL, (j + 0.06 + 0.88 * draw(1)) * CELL], LIES, STEEP, 40);
    if (!at || coastal(at.x, at.z) < 1 || exposed(at.x, at.z) > 0.01) continue;
    const { x, z, slope: [gx, gz] } = at, way = Math.atan2(-gz, -gx), c = cos(way), s = sin(way), high = (a, b) => land.survey(x + a * c - b * s, z + a * s + b * c)[0];
    const [back, , , front] = [-6, -3, 3, 6].map((a) => high(a, 0)), bent = Math.max(...[-8, -4, 4, 8].map((b) => Math.abs(high(0, b) - LIES)));
    if (back < 0.24 || back > 0.9 || front > -0.2 || bent > Math.min(0.2, best?.bent ?? 1)) continue; // the straightest shore will do best
    if (placesNear(x, z, QUIET.places).length || wooded(x, z, FREE)) continue;
    yield;
    if (banksNear(x, z, QUIET.seals).length) continue;
    while (!settled(x, z, QUIET.marks)) yield;
    if (marksNear(x, z, QUIET.marks).length) continue;
    best = { key: `l${i},${j}`, i, j, x, z, way, bent, own: draw(2) };
  }
  return best;
}

const cells = new Map();
function cell(i, j) {
  const key = `${i},${j}`;
  if (!cells.has(key)) cells.set(key, atOnce(settle(i, j)));
  return cells.get(key);
}
export { cell as ledgeOf };
/** Finds out bit by bit where there are ledges within some metres of (x, z), so that ledgesNear need not. */
export function* scout(x, z, within) {
  const from = (v) => Math.floor((v - within) / CELL) - 1, to = (v) => Math.floor((v + within) / CELL) + 1;
  for (let i = from(x); i <= to(x); i++) for (let j = from(z); j <= to(z); j++) {
    const key = `${i},${j}`;
    if (!cells.has(key)) cells.set(key, yield* settle(i, j));
  }
}

/** Of two that are too close to each other there is only one. */
function kept({ i, j, x, z, own }) {
  for (let k = 0; k < 9; k++) {
    const other = k === 4 ? null : cell(i + k % 3 - 1, j + Math.floor(k / 3) - 1);
    if (other && other.own < own && Math.hypot(other.x - x, other.z - z) < APART) return false;
  }
  return true;
}

/** The ledges within some metres of (x, z), nearest first, each with `away`. `way`: straight out to sea. */
export function ledgesNear(x, z, within) {
  const found = [], from = (v) => Math.floor((v - within) / CELL), to = (v) => Math.floor((v + within) / CELL);
  for (let i = from(x); i <= to(x); i++) for (let j = from(z); j <= to(z); j++) {
    const ledge = cell(i, j), away = ledge && Math.hypot(ledge.x - x, ledge.z - z);
    if (ledge && away < within && (ledge.kept ??= kept(ledge))) found.push({ ...ledge, away });
  }
  return found.sort((a, b) => a.away - b.away);
}

/** How high the rock of a ledge is `a` m from its middle towards the sea and `b` m along the shore, m above the still sea; `whole`: as if it had no basins. */
export function rockOf({ own }) {
  const draw = (n) => scatter(own * 91.7 + n * 12.9 + 3), f = Array.from({ length: 24 }, (_, n) => TAU * draw(n + 10));
  const strike = (draw(1) < 0.5 ? -1 : 1) * (0.3 + 0.28 * draw(2)), c = cos(strike), s = sin(strike);
  // basins that the surf has ground out, where it caught a few stones: how far along and across the beds, how large and deep
  const basins = [[0.2, -1.6, 1.15, 0.62, 0.34], [2.3, 2.1, 0.9, 0.55, 0.3], [-1.4, 2.6, 0.7, 0.5, 0.26], [1.6, -5, 0.75, 0.5, 0.28]].map(([a, b, long, wide, deep], n) => {
    const at = [a + 1.2 * (draw(40 + 2 * n) - 0.5), b + 1.6 * (draw(41 + 2 * n) - 0.5)];
    return [at[1] * c - at[0] * s, at[0] * c + at[1] * s, long, wide, deep];
  });
  return (a, b, whole = false) => {
    const p = b * c - a * s, q = a * c + b * s; // along the beds, and across them
    const bend = 1.25 * sin(TAU * p / 9.5 + 0.35 * q + f[0]) + 0.7 * sin(TAU * p / 4.3 - 0.8 * q + f[1]) + 0.28 * sin(TAU * p / 1.7 + 1.1 * q + f[2]);
    let theta = TAU * q / 1.25 + bend + f[3], steep = 0;
    for (let n = 1; n < 6; n++) steep += sin(n * theta) / n * (1 - ((n - 1) / 6) ** 2);
    theta = TAU * q / 0.42 + 1.7 * bend + f[5]; // each is made of thinner ones
    const thin = sin(theta) + 0.45 * sin(2 * theta);
    const cracked = packet(26, cos(0.5 * (TAU * p / 2.7 + 0.8 * sin(1.3 * q + f[6]) + f[7]))) * (0.5 + 0.5 * sin(1.7 * q + 0.8 * p + f[8]));
    const lumps = 0.03 * sin(2.1 * p + 1.3 * q + f[9]) + 0.02 * sin(3.7 * p - 2.9 * q + bend + f[10]) + 0.013 * sin(6.3 * p + 5.1 * q - 1.6 * bend + f[11]) + 0.009 * sin(-9.1 * p + 8.3 * q + 2.1 * bend + f[12]);
    const worn = Math.max(0, sin(TAU * p / 3.4 + f[14]) * sin(TAU * q / 2.6 + f[15] + 0.6 * sin(p + f[16]))) ** 2;
    let ground = 0;
    if (!whole) for (const [bp, bq, long, wide, deep] of basins) {
      const dp = (p - bp) / long, dq = (q - bq) / wide, r = dp * dp + dq * dq;
      if (r < 4) ground += deep * Math.exp(-((r * (1 + 0.22 * sin(3 * Math.atan2(dq, dp) + f[17]) + 0.1 * sin(5 * Math.atan2(dq, dp) + f[18]))) ** 2));
    }
    // it breaks off towards the sea, and goes under the sand on all other sides
    const edge = 1 - (a / 5.4) ** 2 - (b / 8.6) ** 2 + 0.22 * sin(TAU * b / 6.7 + f[19]) + 0.13 * sin(TAU * b / 3.1 + 1.7 * a + f[20]) + 0.08 * sin(TAU * a / 2.3 + f[21]);
    return 0.21 - 0.047 * a + 0.105 * (0.62 + 0.38 * sin(TAU * p / 6.1 + 0.9 * q + f[4])) * steep + 0.012 * thin + lumps - 0.08 * cracked - 0.09 * worn - ground
      - 0.5 * soft((0.36 - edge) / 0.7) - 0.4 * Math.max(0, -edge);
  };
}

const known = new Map();
/** How high rock stands out of the sand at a place in the world, m; below 0: under how much sand it lies; null: there is none about. */
export function rockAt(x, z) {
  const [ledge] = ledgesNear(x, z, Math.hypot(...HALF));
  if (!ledge) return null;
  const dx = x - ledge.x, dz = z - ledge.z, c = cos(ledge.way), s = sin(ledge.way), a = dx * c + dz * s, b = dz * c - dx * s;
  if (Math.abs(a) > HALF[0] || Math.abs(b) > HALF[1]) return null;
  if (!known.has(ledge.key)) known.set(ledge.key, rockOf(ledge));
  return known.get(ledge.key)(a, b, true) - land.survey(x, z)[0];
}

/** Lowest first. */
function makeHeap(high) {
  const all = [];
  return {
    get size() { return all.length; },
    push(n) {
      let k = all.length;
      for (all.push(n); k;) {
        const over = (k - 1) >> 1;
        if (high[all[over]] <= high[n]) break;
        all[k] = all[over];
        k = over;
      }
      all[k] = n;
    },
    pop() {
      const [top] = all, last = all.pop(), size = all.length;
      if (!size) return top;
      for (let k = 0; ;) {
        let under = 2 * k + 1;
        if (under + 1 < size && high[all[under + 1]] < high[all[under]]) under++;
        if (under >= size || high[all[under]] >= high[last]) { all[k] = last; return top; }
        all[k] = all[under];
        k = under;
      }
    },
  };
}

/** Averages over so many numbers to every side, twice, which leaves no corners. */
function* blurred(values, reach) {
  const [na, nb] = MANY;
  let from = Float32Array.from(values), to = new Float32Array(values.length);
  for (let round = 0; round < 2; round++) for (const [step, many, across, lines] of [[1, na, na, nb], [na, nb, 1, na]]) {
    for (let line = 0; line < lines; line++) {
      const first = line * across;
      let sum = 0;
      for (let n = -reach; n <= reach; n++) sum += from[first + step * Math.min(many - 1, Math.max(0, n))];
      for (let n = 0; n < many; n++) {
        to[first + step * n] = sum / (2 * reach + 1);
        sum += from[first + step * Math.min(many - 1, n + reach + 1)] - from[first + step * Math.max(0, n - reach)];
      }
    }
    [from, to] = [to, from];
    yield;
  }
  return from;
}

const LEAST = 0.004;              // m of water make a pool
const ROOM = 0.06;                // m², and that much of it
const RIM = 3;                    // so far beyond its edge the level of a pool is known, in grains
const WASHED = 0.2;               // m of sand that are gone from it

/**
 * Works out what a ledge looks like, bit by bit: `rock`, `sand` that lies on it or about it, `level` of the water that stays there
 * (NONE where there is none near), and `tread`: how high your foot stands. All of them are m above the still sea, row by row along the
 * shore. And its `pools`: { a, b, level, deep, area, cells }, the largest first.
 */
export function* shape(ledge) {
  const [na, nb] = MANY, size = na * nb, { x, z, way } = ledge, c = cos(way), s = sin(way), high = rockOf(ledge);
  const rock = new Float32Array(size), sand = new Float32Array(size), level = new Float32Array(size).fill(NONE), around = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const beside = function* (n) { const i = n % na, j = (n - i) / na; for (const [di, dj] of around) if (i + di >= 0 && i + di < na && j + dj >= 0 && j + dj < nb) yield n + di + dj * na; };

  // the sand is so smooth that every tenth will do
  const wide = 10, ma = Math.ceil((na - 1) / wide) + 1, mb = Math.ceil((nb - 1) / wide) + 1, coarse = new Float32Array(ma * mb);
  for (let j = 0, n = 0; j < mb; j++) for (let i = 0; i < ma; i++, n++) {
    const a = i * wide * GRAIN - HALF[0], b = j * wide * GRAIN - HALF[1];
    [coarse[n]] = land.survey(x + a * c - b * s, z + a * s + b * c);
  }
  yield;
  for (let j = 0, n = 0; j < nb; j++) {
    const v = j / wide, m = Math.min(mb - 2, Math.floor(v)) * ma, t = v - Math.min(mb - 2, Math.floor(v));
    for (let i = 0; i < na; i++, n++) {
      const u = i / wide, k = m + Math.min(ma - 2, Math.floor(u)), r = u - Math.min(ma - 2, Math.floor(u));
      sand[n] = (1 - t) * ((1 - r) * coarse[k] + r * coarse[k + 1]) + t * ((1 - r) * coarse[k + ma] + r * coarse[k + ma + 1]);
      rock[n] = high(i * GRAIN - HALF[0], j * GRAIN - HALF[1]);
    }
    if (j % 8 === 7) yield;
  }

  // Water runs off the lowest way there is. It is found by a flood that comes in from the rim: sand lets it through, rock does not
  const full = new Float32Array(size), seen = new Uint8Array(size), heap = makeHeap(full), come = (n, h) => { full[n] = h; seen[n] = 1; heap.push(n); };
  for (let n = 0; n < size; n++) if (n % na === 0 || n % na === na - 1 || n < na || n >= size - na) come(n, rock[n]);
  for (let turn = 0; heap.size; turn++) {
    const n = heap.pop();
    for (const m of beside(n)) if (!seen[m]) come(m, Math.max(rock[m], full[n]));
    if (turn % 3000 === 2999) yield;
  }

  // under water the surf has washed it out, all the more the deeper that is
  for (let n = 0; n < size; n++) if (full[n] > sand[n]) sand[n] -= WASHED * soft((full[n] - sand[n]) / 0.12);
  for (let n = 2 * na + 2; n < size - 2 * na - 2; n++) if (full[n] > sand[n] && sand[n] > rock[n]) { // and does not leave the odd handful
    let much = 0;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) much += Number(sand[n + j * na + i] > rock[n + j * na + i]);
    if (much < 12) sand[n] = rock[n] - 0.07;
  }
  yield;

  // each pool, and its level a little beyond its edge, so that this can be found between two grains
  const pools = [], deep = (n) => full[n] - Math.max(rock[n], sand[n]);
  seen.fill(0);
  for (let first = 0; first < size; first++) {
    if (seen[first] || deep(first) < LEAST) continue;
    const cells = [first], pool = { a: 0, b: 0, level: full[first], deep: 0, cells };
    seen[first] = 1;
    for (let k = 0; k < cells.length; k++) for (const m of beside(cells[k])) if (!seen[m] && deep(m) >= LEAST) { seen[m] = 1; cells.push(m); }
    pool.area = cells.length * GRAIN * GRAIN;
    if (pool.area < ROOM) continue;
    let all = 0;
    for (const n of cells) {      // its middle is where it is deepest
      const d = deep(n);
      pool.a += d * d * (n % na);
      pool.b += d * d * Math.floor(n / na);
      all += d * d;
      pool.deep = Math.max(pool.deep, d);
      level[n] = pool.level;
    }
    pool.a = pool.a / all * GRAIN - HALF[0];
    pool.b = pool.b / all * GRAIN - HALF[1];
    pools.push(pool);
  }
  yield;
  let rim = pools.flatMap(({ cells }) => cells);
  for (let round = 0; round < RIM; round++) {
    const next = [];
    for (const n of rim) for (const m of beside(n)) if (level[m] === NONE) {
      const top = Math.max(rock[m], sand[m]);
      level[m] = top < level[n] - LEAST ? top - 0.04 : level[n]; // (behind a thin wall it is dry)
      next.push(m);
    }
    rim = next;
    yield;
  }
  const tread = yield* blurred(rock.map((h, n) => Math.max(h, sand[n])), 3);
  return { rock, sand, level, tread, pools: pools.sort((one, other) => other.area - one.area) };
}
