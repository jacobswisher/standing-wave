import { scatter, TAU } from './psi.js';

// How fallen wood is built: of the same lines as a tree that stands (see boughs.js), as shares of its length, only that its trunk
// lies along x, with its roots at 0, and that both its ends are in sight. A stump stands, and its trunk runs from its top down.
// Where it all lies is told in logs.js.

/**
 * `long`: from the shortest to the longest, m. `thick`: at its butt, and what is left of that at the other end. `crook`: how far it
 * winds. `sunk`: how deep it lies in the ground, as a share of its thickness; `lift`: how far its roots hold that end up. `ends`: how
 * splintered both are; `worn`: the sea has rounded them. `roots`: how many, how long, how thick against the butt, how far they lean
 * back. `boughs`: how many, from where on, how long, how thick against the trunk there; `twigs`: whether they still have any. `bark`:
 * whether it has any; `moss`: how much grows on it.
 */
export const LAIN = {
  // in the wood: what the last storm threw, what has lain there for years, and what somebody has cut
  thrown: { long: [8.5, 13], thick: [0.0155, 0.34], crook: 0.012, sunk: 0.1, lift: 0.03, ends: [0, 0.5], roots: [9, 0.105, 0.5, 0.3], boughs: [7, 0.5, 0.17, 0.4], twigs: true, bark: 1, moss: 0.35 },
  log: { long: [3.6, 6.4], thick: [0.038, 0.74], crook: 0.014, sunk: 0.32, lift: 0, ends: [0.8, 1], roots: [0], boughs: [4, 0.22, 0.05, 0.3], bark: 1, moss: 1 },
  stump: { long: [2, 2.3], thick: [0.082, 1.3], crook: 0.006, stands: 0.27, ends: [0, 0], roots: [8, 0.27, 0.46, 0], boughs: [0], bark: 1, moss: 0.8 },
  // on the beach: bare, bleached, and rounded by sand and waves
  snag: { long: [3.4, 6], thick: [0.034, 0.5], crook: 0.02, sunk: 0.34, lift: 0.018, ends: [0, 0], worn: true, roots: [7, 0.085, 0.62, 0.45], boughs: [1, 0.55, 0.06, 0.4], bark: 0, moss: 0 },
  pole: { long: [2.6, 5], thick: [0.026, 0.62], crook: 0.034, sunk: 0.36, lift: 0, ends: [0, 0], worn: true, roots: [0], boughs: [2, 0.3, 0.035, 0.4], bark: 0, moss: 0 },
  giant: { long: [6.5, 10], thick: [0.028, 0.42], crook: 0.026, sunk: 0.3, lift: 0.028, ends: [0, 0.6], roots: [10, 0.12, 0.46, 0.35], boughs: [5, 0.42, 0.13, 0.42], bark: 0, moss: 0 },
};
export const SORTS = Object.keys(LAIN);

const { cos, sin, hypot, max, min, exp, sqrt, PI } = Math, mix = (a, b, s) => a + (b - a) * s;
const ENDS = [0, 0.002, 0.005, 0.01, 0.018, 0.03, 0.05]; // where the points on it are: close together at both its ends
const ROUND = [0, 0.42, 0.62, 0.79, 0.92, 0.985, 1];     // how thick it is at those that the sea has worn

/**
 * All the lines of one of them, as { limbs, line, tip }: `limbs` as boughs.js has them, first the trunk, `line` is the trunk as
 * [x, y, z, how thick], and `tip` where something could sit. Those that it has no use for are hidden in the trunk.
 */
export function lain(sort, { rings, boughs: BOUGHS, twigs: TWIGS }) {
  const { thick: [thick, left], crook, sunk = 0, lift = 0, stands = 0, worn, roots: [many, reach, stout, back = 0], boughs: [some, from, long, strong] = [0], twigs } = LAIN[sort];
  let dice = 211 * SORTS.indexOf(sort) + 901;
  const draw = () => scatter(1.37 * dice++), [a, b, c] = [draw(), draw(), draw()].map((v) => TAU * v), last = rings.trunk - 1, even = rings.trunk - 2 * ENDS.length + 1;
  const at = Array.from({ length: rings.trunk }, (_, k) => (k < ENDS.length ? ENDS[k] : k > last - ENDS.length ? 1 - ENDS[last - k] : mix(ENDS.at(-1), 1 - ENDS.at(-1), (k - ENDS.length + 1) / even)));
  const wide = (s) => thick * (1 + (left - 1) * s ** 0.9) * (1 + (stands ? 0 : many ? 0.9 * exp(-s / 0.03) : 0.12 * exp(-s / 0.08))) * (stands ? 1 + 0.55 * s ** 3 : 1);
  const ends = (k) => { const n = min(k, last - k); return worn ? ROUND[n] ?? 1 : n ? 1 : 0; };
  /** The middle of the trunk, s of the way along it. */
  const axis = (s) => {
    const bend = (own, turns) => crook * (sin(TAU * turns * s + own) - sin(own));
    if (stands) return [bend(a, 0.8), stands * (1 - s) - 0.05 * s, bend(b, 0.8)];
    return [s, wide(s) * (1 - 2 * sunk * (s < 0.5 && many ? s / 0.5 : 1)) + lift * (1 - s) ** 2 * (many ? 1 : 0), bend(a, 0.75) + 0.45 * bend(b, 1.9) + 0.2 * bend(c, 3.7)];
  };
  const limbs = [{ points: at.map(axis), way: 0, thick: at.map((s, k) => wide(s) * ends(k)) }];

  /** A line that sets out from a place, in such a direction, and is bent by two waves of its own. */
  const line = (start, way, far, points, bent, fall = 0) => {
    const [p, q] = [TAU * draw(), TAU * draw()], side = [-way[2], 0, way[0]], over = [way[1] * way[0], -(way[0] ** 2 + way[2] ** 2), way[1] * way[2]];
    return Array.from({ length: points }, (_, k) => {
      const t = k / (points - 1), u = bent * (sin(3.1 * t + p) - sin(p)), v = bent * (sin(4.3 * t + q) - sin(q));
      return start.map((from_, n) => from_ + far * (t * way[n] + u * side[n] + v * over[n]) - (n === 1 ? far * fall * t * t : 0));
    });
  };
  const unit = (v) => { const d = hypot(...v); return v.map((one) => one / d); }, heading = (points) => Math.atan2(points.at(-1)[2] - points[0][2], points.at(-1)[0] - points[0][0]);
  const hidden = (points) => { const [x, y, z] = axis(0.5); return { points: Array.from({ length: points }, (_, k) => [x + 0.0004 * k, y, z]), way: 0, thick: Array(points).fill(0) }; };
  const blunt = (k, points) => (k === points - 1 ? (worn ? 0.35 : 0.2) : 1);

  // the roots, a golden angle from one to the next: of what has fallen they stand out all around its butt, of a stump they run into the ground
  let tip = null;
  for (let n = 0; n < many; n++) {
    const round = 2.39996 * n + 0.8 * (draw() - 0.5) + a, start = axis(stands ? 0.86 : 0.012), far = reach * (0.7 + 0.6 * draw()), points = rings.bough;
    const way = unit(stands ? [cos(round), -0.16 - 0.1 * draw(), sin(round)] : [-back * (0.5 + draw()), sin(round), cos(round)]);
    const root = line(start, way, far, points, worn ? 0.1 : 0.16, stands ? 0.12 : 0), thin = stout * wide(stands ? 0.9 : 0.02) * (0.6 + 0.5 * draw());
    limbs.push({ points: root, way: heading(root), thick: root.map((_, k) => thin * (1 - (worn ? 0.5 : 0.82) * (k / (points - 1)) ** 0.8) * blunt(k, points)) });
    const end = root.at(-2);
    if (!stands && (!tip || end[1] > tip[1])) tip = [end[0], end[1] + thin * 0.4, end[2]];
  }
  // what is left of its boughs. Those below it have broken off
  for (let n = 0; n < some; n++) {
    const s = min(0.97, mix(from, 0.97, (n + 0.7 * draw()) / some)), round = mix(-0.25, PI + 0.25, (n * 0.618 + 0.3 * draw()) % 1), points = rings.bough, far = long * (0.55 + 0.7 * draw()) * (twigs ? 1.15 - 0.6 * s : 1);
    const bough = line(axis(s), unit([0.55 + 0.4 * draw(), sin(round), cos(round)]), far, points, 0.12), thin = strong * wide(s) * (0.7 + 0.6 * draw());
    limbs.push({ points: bough, way: heading(bough), thick: bough.map((_, k) => thin * (1 - (twigs ? 0.75 : 0.35) * k / (points - 1)) * blunt(k, points)) });
    if (twigs) limbs.at(-1).twigs = [0.28, 0.46, 0.64, 0.82].map((t, m) => {
      const start = bough[Math.round(t * (points - 1))], way = unit([0.5 + 0.5 * draw(), sin(round) + 0.9 * (draw() - 0.35), cos(round) + (m % 2 ? 0.9 : -0.9)]), twig = line(start, way, far * (0.62 - 0.36 * t) * (0.7 + 0.6 * draw()), rings.twig, 0.14);
      return { points: twig, way: heading(twig), thick: twig.map((_, k) => 0.45 * thin * (1 - 0.6 * t) * (1 - 0.75 * k / (rings.twig - 1))) };
    });
  }
  while (limbs.length < 1 + BOUGHS) limbs.push(hidden(rings.bough));
  for (const limb of limbs.slice(1)) limb.twigs ??= Array.from({ length: TWIGS }, () => hidden(rings.twig));
  const top = axis(stands ? 0 : 0.3);
  return { limbs, line: at.map((s, k) => [...axis(s), wide(s) * sqrt(max(0, ends(k)))]), tip: tip ?? [top[0], top[1] + (stands ? 0 : wide(0.3)), top[2]] };
}
