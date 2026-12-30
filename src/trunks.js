import { scatter, TAU } from './psi.js';

// How fallen wood is built: of the same lines as a tree that stands (see boughs.js), as shares of its length, only that its trunk
// lies along x, with its roots at 0, and that both its ends are in sight. A stump stands, and its trunk runs from its top down.
// Where it all lies is told in logs.js.

/**
 * `long`: from the shortest to the longest, m. `thick`: at its butt, and what is left of that at the other end. `crook`: how far it
 * winds. `sunk`: how deep it lies in the ground, as a share of its thickness; `lift`: how far its roots hold that end up. `ends`: how
 * splintered both are; `worn`: the sea has rounded them. `plate`: how large a plate of earth its roots still hold; `roots`: how many,
 * how long, how thick against the butt, how far they lean back, and into how many each of them forks. `boughs`: how many, from where
 * on, how long, how thick against the trunk there; `twigs`: whether they still have any. `bark`: whether it has any, and `old`: how
 * much of a pine's height it was, since the bark is thickest at its foot; `moss`: how much grows on it.
 */
export const LAIN = {
  // in the wood: what the last storm threw, what has lain there for years, and what somebody has cut
  thrown: { long: [8.5, 13], thick: [0.0155, 0.34], crook: 0.008, sunk: 0.1, lift: 0.05, ends: [0, 0.5], plate: 0.085, roots: [10, 0.085, 0.24, 0, 4], boughs: [6, 0.5, 0.17, 0.4], twigs: true, old: 0.8, bark: 1, moss: 0.35 },
  log: { long: [3.6, 6.4], thick: [0.038, 0.74], crook: 0.014, sunk: 0.32, lift: 0, ends: [0.8, 1], roots: [0], boughs: [4, 0.22, 0.05, 0.3], old: 0.25, bark: 1, moss: 1 },
  stump: { long: [2, 2.3], thick: [0.082, 1.3], crook: 0.006, stands: 0.27, ends: [0, 0], roots: [8, 0.27, 0.46, 0, 0], boughs: [0], old: 0.1, bark: 1, moss: 0.8 },
  // on the beach: bare, bleached, and rounded by sand and waves
  snag: { long: [3.4, 6], thick: [0.034, 0.5], crook: 0.02, sunk: 0.34, lift: 0.018, ends: [0, 0], worn: true, roots: [9, 0.075, 0.5, 0.75, 1], boughs: [1, 0.55, 0.06, 0.4], bark: 0, moss: 0 },
  pole: { long: [2.6, 5], thick: [0.026, 0.62], crook: 0.034, sunk: 0.36, lift: 0, ends: [0, 0], worn: true, roots: [0], boughs: [2, 0.3, 0.035, 0.4], bark: 0, moss: 0 },
  giant: { long: [6.5, 10], thick: [0.028, 0.42], crook: 0.026, sunk: 0.3, lift: 0.028, ends: [0, 0.6], roots: [11, 0.082, 0.42, 0.6, 2], boughs: [5, 0.42, 0.13, 0.42], bark: 0, moss: 0 },
};
export const SORTS = Object.keys(LAIN);

const { cos, sin, hypot, max, min, exp, sqrt, PI } = Math, mix = (a, b, s) => a + (b - a) * s;
const ENDS = [0, 0.002, 0.005, 0.01, 0.018, 0.03, 0.05]; // where the points on it are: close together at both its ends
const ROUND = [0, 0.42, 0.62, 0.79, 0.92, 0.985, 1];     // how thick it is at those that the sea has worn
const PLATE = [0, 0.84, 1, 0.86, 0.46, 0.2];             // and what holds a plate of earth, against that

/** How high its roots hold it up, s of the way along it, as a share of its length. */
export const lifted = (sort, s) => (LAIN[sort].lift ?? 0) * (1 - s) ** (LAIN[sort].plate ? 1.25 : 2);

/**
 * All the lines of one of them, as { limbs, line, tip }: `limbs` as boughs.js has them, first the trunk, `line` is the trunk as
 * [x, y, z, how thick], and `tip` where something could sit. Those that it has no use for are hidden in the trunk.
 */
export function lain(sort, { rings, boughs: BOUGHS, twigs: TWIGS }) {
  const { thick: [thick, left], crook, sunk = 0, stands = 0, worn, plate = 0, roots: [many, reach, stout, back = 0, forks = 0], boughs: [some, from, long, strong] = [0], twigs } = LAIN[sort];
  let dice = 211 * SORTS.indexOf(sort) + 901;
  const draw = () => scatter(1.37 * dice++), [a, b, c] = [draw(), draw(), draw()].map((v) => TAU * v), last = rings.trunk - 1, even = rings.trunk - 2 * ENDS.length + 1;
  const at = Array.from({ length: rings.trunk }, (_, k) => (k < ENDS.length ? ENDS[k] : k > last - ENDS.length ? 1 - ENDS[last - k] : mix(ENDS.at(-1), 1 - ENDS.at(-1), (k - ENDS.length + 1) / even)));
  const wide = (s) => thick * (1 + (left - 1) * s ** 0.9) * (1 + (stands ? 0 : plate ? 0.5 * exp(-s / 0.05) : many ? 1.1 * exp(-s / 0.028) : 0.12 * exp(-s / 0.08))) * (stands ? 1 + 0.55 * s ** 3 : 1);
  const ends = (k) => { const n = min(k, last - k); return worn ? ROUND[n] ?? 1 : n ? 1 : 0; };
  /** The middle of the trunk, s of the way along it. */
  const axis = (s) => {
    const bend = (own, turns) => crook * (sin(TAU * turns * s + own) - sin(own));
    if (stands) return [bend(a, 0.8), stands * (1 - s) - 0.11 * s, bend(b, 0.8)];
    return [s, wide(s) * (1 - 2 * sunk * (s < 0.5 && many ? s / 0.5 : 1)) + lifted(sort, s), bend(a, 0.75) + 0.45 * bend(b, 1.9) + 0.2 * bend(c, 3.7)];
  };
  const limbs = [{ points: at.map(axis), way: 0, thick: at.map((s, k) => max(wide(s) * ends(k), plate * (PLATE[k] ?? 0))) }];

  /** A line that sets out from a place, in such a direction, and is bent by waves of its own; `knotty`: how much by short ones, too. */
  const line = (start, way, far, points, bent, fall = 0, knotty = 0) => {
    const [p, q] = [TAU * draw(), TAU * draw()], side = [-way[2], 0, way[0]], over = [way[1] * way[0], -(way[0] ** 2 + way[2] ** 2), way[1] * way[2]];
    return Array.from({ length: points }, (_, k) => {
      const t = k / (points - 1), wave = (turns, own) => sin(turns * t + own) - sin(own), u = bent * (wave(3.1, p) + knotty * wave(9.7, q)), v = bent * (wave(4.3, q) + knotty * wave(8.3, p));
      return start.map((from_, n) => from_ + far * (t * way[n] + u * side[n] + v * over[n]) - (n === 1 ? far * fall * t * t : 0));
    });
  };
  const unit = (v) => { const d = hypot(...v); return v.map((one) => one / d); }, heading = (points) => Math.atan2(points.at(-1)[2] - points[0][2], points.at(-1)[0] - points[0][0]);
  const hidden = (points) => { const [x, y, z] = axis(0.5); return { points: Array.from({ length: points }, (_, k) => [x + 0.0004 * k, y, z]), way: 0, thick: Array(points).fill(0) }; };
  const out_ = (round) => [cos(round), -sin(round)];     // across a root that stands out that way
  const blunt = (k, points) => (k === points - 1 ? (worn ? 0.35 : 0.2) : 1);

  // the roots, a golden angle from one to the next. Those of a stump run into the ground. Of what has fallen they stand out all around
  // its butt, or around the earth that they have torn out with them, unequal, crooked, forked, and broken off
  let tip = null;
  for (let n = 0; n < many; n++) {
    const round = 2.39996 * n + 0.8 * (draw() - 0.5) + a, points = rings.bough, butt = wide(stands ? 0.9 : 0.02), out = stands ? 0 : plate ? 0.6 * plate : 0.4 * butt;
    const start = axis(stands ? 0.7 : 0.012).map((v, m) => v + out * [0, sin(round), cos(round)][m]), far = reach * (stands ? 0.7 + 0.6 * draw() : 0.45 + 0.9 * draw() ** 1.4);
    const way = unit(stands ? [cos(round), -0.2 - 0.12 * draw(), sin(round)] : [plate ? 1.1 * (draw() - 0.55) : -back * (0.15 + 1.5 * draw()), sin(round), cos(round)]);
    const root = line(start, way, far, points, stands ? 0.16 : worn ? 0.13 : 0.2, stands ? 0.4 : 0, stands ? 0 : 0.3), thin = stout * butt * (0.6 + 0.7 * draw());
    const taper = (t) => (stands ? 1 - 0.82 * t ** 0.8 : (worn ? 0.42 : 0.25) + (worn ? 0.58 : 0.75) * (1 - t) ** 0.8 + 0.45 * exp(-t / 0.1));
    limbs.push({ points: root, way: heading(root), thick: root.map((_, k) => thin * taper(k / (points - 1)) * blunt(k, points)) });
    if (forks) limbs.at(-1).twigs = [0.34, 0.55, 0.72, 0.86].slice(0, TWIGS).map((t, m) => {
      if (m >= forks) return hidden(rings.twig);
      const at_ = Math.round(t * (points - 1)), on = root[at_], ahead = unit(root[at_ + 1].map((v, k) => v - root[at_ - 1][k])), aside = TAU * draw();
      const twig = line(on, unit([ahead[0] + 0.9 * cos(aside), ahead[1] + 0.9 * sin(aside) * out_(round)[0], ahead[2] + 0.9 * sin(aside) * out_(round)[1]]), far * (0.3 + 0.4 * draw()), rings.twig, 0.2, 0, 0.3);
      return { points: twig, way: heading(twig), thick: twig.map((_, k) => 0.62 * thin * taper(t) * (1 - 0.6 * k / (rings.twig - 1)) * blunt(k, rings.twig)) };
    });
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
