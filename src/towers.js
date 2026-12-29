import { scatter } from './psi.js';

// How a castle of dripped sand grows, and how it goes again: a height over the beach, the sum of everything that has dripped
// on it. Each drop is a wave packet, and stays where it falls. Only where that is steeper than wet sand can stand does it run
// down until it holds. That is all it takes for towers to grow, with a wart for every drop.
//
// Water does the opposite. It lets the waves of that sum fade, the shorter the sooner: first the warts go, then
// the towers, and at last the hill.

export const N = 256, CELL = 0.004;  // samples each way, and m from one to the next
export const HIGHEST = 0.55;         // m: your hand goes no higher while you sit
const STEEP = [1.9, 4.4];            // how steep it may be under a drop, from the wettest to the best
const HOLDS = 7, YIELDS = 1.3;       // and how steep it stands at all, dry above and with water about its foot
const NOTHING = 0.0004;              // m
export const SOAK = 0.1;             // s, one step of what water does
const FADES = 0.15, SINKS = 0.05;    // how much of a cell goes to each of its neighbours in such a step, and how much is washed away
const SLIDES = 0.09;                 // and how much of what is too steep (more than a quarter with FADES, and it would swing)

const middle = (N - 1) / 2, cellOf = (v) => Math.min(N - 5, Math.max(4, Math.round(v / CELL + middle)));
/** Steps in all directions, about as wide as a drop: [how many cells further, 1 / m]. */
const AROUND = Array.from({ length: 12 }, (_, n) => [Math.round(3 * Math.cos(n * Math.PI / 6)), Math.round(3 * Math.sin(n * Math.PI / 6))]).map(([i, j]) => [i, j, 1 / (CELL * Math.hypot(i, j))]);

export class Towers {
  high = new Float32Array(N * N);
  box = null;                        // [least, most] cell with sand on it, each way: [i, i, j, j]
  most = 0;                          // m, how high it is
  drops = 0;

  /** How high it is there, m; x and z from its middle. */
  at(x, z) {
    const u = x / CELL + middle, v = z / CELL + middle, i = Math.floor(u), j = Math.floor(v), { high } = this;
    if (i < 0 || j < 0 || i > N - 2 || j > N - 2) return 0;
    const [a, b, n] = [u - i, v - j, i + N * j];
    return (1 - b) * ((1 - a) * high[n] + a * high[n + 1]) + b * ((1 - a) * high[n + N] + a * high[n + N + 1]);
  }

  /** A drop falls there, as wide as `r`, m. Tells which cells have changed: [i, i, j, j]. */
  drop(x, z, r) {
    const { high } = this, chance = scatter(++this.drops * 1.7), steep = STEEP[0] + (STEEP[1] - STEEP[0]) * chance, much = 0.6 * r;
    let i = cellOf(x), j = cellOf(z);
    for (let n = 0; n < 160; n++) {
      const here = high[i + N * j];
      let most = here + much > HIGHEST ? 0.2 : steep, to = null;
      for (const [a, b, near] of AROUND) {
        const falls = (here - high[i + a + N * (j + b)]) * near;
        if (falls > most) { most = falls; to = [Math.round(a / 2), Math.round(b / 2)]; }
      }
      if (!to || i + to[0] < 4 || j + to[1] < 4 || i + to[0] > N - 5 || j + to[1] > N - 5) break;
      i += to[0];
      j += to[1];
    }
    const wide = Math.ceil(1.7 * r / CELL), box = [Math.max(1, i - wide), Math.min(N - 2, i + wide), Math.max(1, j - wide), Math.min(N - 2, j + wide)];
    for (let b = box[2]; b <= box[3]; b++) for (let a = box[0]; a <= box[1]; a++) {
      const more = much * Math.exp(-((((a - i) ** 2 + (b - j) ** 2) * (CELL / r) ** 2) ** 1.7));
      if (more > NOTHING / 4) this.most = Math.max(this.most, high[a + N * b] += more);
    }
    this.box = this.box ? this.box.map((v, n) => (n % 2 ? Math.max(v, box[n]) : Math.min(v, box[n]))) : box;
    return box;
  }

  /** Something presses it down there, as wide as `reach`, m, by a share of its height. */
  press(x, z, reach, share) {
    if (!this.box) return null;
    const { high } = this, [i, j] = [x / CELL + middle, z / CELL + middle], wide = 2 * reach / CELL;
    const box = [Math.max(this.box[0], Math.floor(i - wide)), Math.min(this.box[1], Math.ceil(i + wide)), Math.max(this.box[2], Math.floor(j - wide)), Math.min(this.box[3], Math.ceil(j + wide))];
    if (box[0] > box[1] || box[2] > box[3]) return null;
    for (let b = box[2]; b <= box[3]; b++) for (let a = box[0]; a <= box[1]; a++) {
      const n = a + N * b, left = high[n] * (1 - share * Math.exp(-(((a - i) ** 2 + (b - j) ** 2) * (CELL / reach) ** 2)));
      high[n] = left > NOTHING ? left : 0;
    }
    this.measure();
    return box;
  }

  /**
   * Water stands about it for a moment, SOAK s. `wet`: how much there is at its middle, 0..1, and how that changes per m of x and
   * of z. Tells which cells have changed.
   */
  soak([wet, more, further]) {
    if (!this.box) return null;
    const { high, box: [i0, i1, j0, j1] } = this, was = high.slice(), wetness = (i, j) => wet + CELL * (more * (i - middle) + further * (j - middle));
    // where it is wet, and a little more, which may slide down
    const part = (from, to, most) => {
      let first = to + 9, last = from - 9;
      for (let n = from; n <= to; n++) if (most(n) > 0) { first = Math.min(first, n); last = n; }
      return [Math.max(1, from - 1, first - 5), Math.min(N - 2, to + 1, last + 5)];
    };
    const box = [...part(i0, i1, (i) => Math.max(wetness(i, j0), wetness(i, j1))), ...part(j0, j1, (j) => Math.max(wetness(i0, j), wetness(i1, j)))];
    if (box[0] > box[1] || box[2] > box[3]) return null;
    for (let j = box[2]; j <= box[3]; j++) for (let i = box[0]; i <= box[1]; i++) {
      const n = i + N * j, h = was[n], w = Math.min(1, Math.max(0, wetness(i, j))), limit = CELL * (HOLDS + (YIELDS - HOLDS) * w);
      let next = h + w * (FADES * (was[n - 1] + was[n + 1] + was[n - N] + was[n + N] - 4 * h) - SINKS * (h + 0.004));
      for (const step of [1, -1, N, -N]) { // what is too steep comes down
        const over = Math.abs(h - was[n + step]) - limit;
        if (over > 0) next -= SLIDES * Math.sign(h - was[n + step]) * over;
      }
      high[n] = next > NOTHING ? next : 0;
    }
    this.measure();
    return box;
  }

  /** Finds out how high it is now, and how wide. */
  measure() {
    const { high, box: [i0, i1, j0, j1] } = this, least = [N, 0, N, 0];
    this.most = 0;
    for (let j = Math.max(1, j0 - 1); j <= Math.min(N - 2, j1 + 1); j++) for (let i = Math.max(1, i0 - 1); i <= Math.min(N - 2, i1 + 1); i++) {
      const h = high[i + N * j];
      if (h <= 0) continue;
      if (h > this.most) this.most = h;
      if (i < least[0]) least[0] = i;
      if (i > least[1]) least[1] = i;
      if (j < least[2]) least[2] = j;
      if (j > least[3]) least[3] = j;
    }
    this.box = this.most ? least : null;
  }
}

const FINE = 1e-5;                   // m
/** A castle as a few letters, to keep, and back. */
export function pack({ high, box }) {
  if (!box) return null;
  const [i0, i1, j0, j1] = box, heights = new Uint16Array((i1 - i0 + 1) * (j1 - j0 + 1));
  for (let j = j0, n = 0; j <= j1; j++) for (let i = i0; i <= i1; i++) heights[n++] = Math.round(high[i + N * j] / FINE);
  const bytes = new Uint8Array(heights.buffer);
  let text = '';
  for (let n = 0; n < bytes.length; n += 8192) text += String.fromCharCode(...bytes.subarray(n, n + 8192));
  return [...box, btoa(text)];
}
export function unpack(sand) {
  const towers = new Towers();
  if (!sand) return towers;
  const [i0, i1, j0, j1, text] = sand, heights = new Uint16Array(Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0)).buffer);
  for (let j = j0, n = 0; j <= j1; j++) for (let i = i0; i <= i1; i++) towers.most = Math.max(towers.most, towers.high[i + N * j] = heights[n++] * FINE);
  towers.box = [i0, i1, j0, j1];
  return towers;
}
