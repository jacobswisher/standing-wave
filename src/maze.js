import { TAU } from './psi.js';

// A labyrinth of the oldest kind, as fishermen laid them out along the shore, stone by stone, and walked them for a good
// wind. There is one way in it and no choice: seven rings about a middle, and it takes them in an order of its own, 3 2 1 4
// 7 6 5. If each ring has a note, and the outermost the lowest, that is a tune, which comes home in the middle.
//
// It is drawn from a cross with an angle in each of its corners and a dot beyond each of those. Where their ends are, on
// a grid whose squares are as wide as the way, one arc after another joins them. An arc here is [x, y, radius, from, to],
// in degrees; everything else is a point.

export const WIDE = 1.04;        // m, the way
const MIDDLE = [0.5, 2.75];      // of all of it, on that grid
/** From the left of the grid over the top to its right, or back: the `n`th of the rings, counted from the innermost. */
const over = (r, back) => [0.5, 2, r, ...(back ? [0, 180] : [180, 0])];
const left = (r, up) => [-2, 2, r, ...(up ? [270, 180] : [180, 270])], right = (r, up) => [2, 2, r, ...(up ? [-90, 0] : [0, -90])];

// Two lines of stones, which cross in the middle of the cross.
const LINES = [
  [[2, -2], right(4, true), over(5.5, true), left(3), [-2, -1], [-1, -1], [-1, -2], [-2, -2, 1, 0, -90], left(5, true), over(7.5), right(6), [2, -2, 2, -90, -180],
    [0, -2], [0, 2], over(0.5), [1, 2], [1, 1], [2, 1], right(1, true), over(2.5, true), [-2, 2]],
  [[2, 2], over(1.5, true), [-1, 2], [-1, 1], [-2, 1], left(1, true), over(3.5), right(2), [2, 0], [-2, 0], left(2, true), over(4.5), right(3), [2, -1], [1, -1],
    [1, -2], [2, -2, 1, 180, 270], right(5, true), over(6.5, true), left(4), [-2, -2]],
];
// And the way between them, ring by ring: which of them it is, from outside, and how it goes on to the next.
const WAY = [
  [0, [-0.5, -4.4], [-0.5, -1], [-1, -1, 0.5, 0, 90], [-2, -0.5]],
  [3, left(2.5, true), over(5), right(3.5), [2, -2, 0.5, 90, 270]],
  [2, right(4.5, true), over(6, true), left(3.5), [-2, -2, 0.5, 90, -90]],
  [1, left(4.5, true), over(7), right(5.5), [2, -2, 1.5, -90, -180], [0.5, -1], [1, -1, 0.5, 180, 90], [2, -0.5]],
  [4, right(2.5, true), over(4, true), left(1.5), [-2, 0.5], [-1, 1, 0.5, -90, 0], [-0.5, 2]],
  [7, over(1), [2, 2, 0.5, 180, 360]],
  [6, over(2, true), [-2, 2, 0.5, 0, -180]],
  [5, over(3), right(1.5), [2, 0.5], [1, 1, 0.5, 270, 180]],
  [8, [0.5, 1], [0.5, 2]],
];

const STEP = 0.2;                // m, from one point to the next
/** Such a line as points in metres about the middle of it all, evenly spaced; `y` of the grid is towards its open side. */
function trace(parts) {
  const rough = [], put = (x, y) => { const last = rough.at(-1), at = [WIDE * (x - MIDDLE[0]), WIDE * (MIDDLE[1] - y)]; if (!last || Math.hypot(at[0] - last[0], at[1] - last[1]) > 1e-6) rough.push(at); };
  for (const [x, y, r, from, to] of parts) {
    if (r === undefined) { put(x, y); continue; }
    const many = Math.ceil(r * WIDE * Math.abs(to - from) * TAU / 360 / STEP);
    for (let n = 0; n <= many; n++) {
      const a = (from + (to - from) * n / many) * TAU / 360;
      put(x + r * Math.cos(a), y + r * Math.sin(a));
    }
  }
  const points = [];
  let at = 0;                    // how far along the way the next point is from where the last piece began
  for (let n = 1; n < rough.length; n++) {
    const [[ax, az], [bx, bz]] = [rough[n - 1], rough[n]], long = Math.hypot(bx - ax, bz - az);
    for (; at < long; at += STEP) points.push([ax + (bx - ax) * at / long, az + (bz - az) * at / long]);
    at -= long;
  }
  return [...points, rough.at(-1)];
}

export const lines = LINES.map(trace);
/** The way in, as points, and where along it each ring begins, as [number of the point, which ring]. */
export const way = [], rings = [];
for (const [ring, ...parts] of WAY) {
  rings.push([way.length, ring]);
  const last = way.at(-1), some = trace(parts);
  way.push(...some.slice(last && Math.hypot(last[0] - some[0][0], last[1] - some[0][1]) < STEP / 2 ? 1 : 0));
}
export const LONG = STEP * (way.length - 1); // m, all of it
export const REACH = Math.max(...lines.flat().map(([x, z]) => Math.hypot(x, z))); // m, from the middle to its farthest stone

const ASTRAY = 0.8 * WIDE;       // m, no farther from the middle of the way are you on it
const AHEAD = 24;                // points, so much of a corner may you cut

/**
 * How far along it somebody at (x, z) is who was at `at`, as the number of a point. Who steps over the stones stays where they
 * were, and can go back there, or begin anew where the way begins.
 */
export function follow(at, x, z) {
  const off = (n) => Math.hypot(way[n][0] - x, way[n][1] - z);
  let best = at, near = ASTRAY;
  for (let n = Math.max(0, at - AHEAD); n <= Math.min(way.length - 1, at + AHEAD); n++) if (off(n) < near) { near = off(n); best = n; }
  return near === ASTRAY && off(0) < ASTRAY ? 0 : best;
}
/** Which of the rings somebody is in who has come so far: 0 before the first, 8 in the middle. */
export const ringAt = (at) => rings.findLast(([from]) => from <= at)[1];
