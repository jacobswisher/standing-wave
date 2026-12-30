// What the sea leaves on the sand, and the birds that come for it: drawn here, turned into waves by
// forms.mjs. Everything lies with its upper side towards +y. Lengths are millimetres.
import { blunt, drawn, ramp, sheet, turned } from './skins.mjs';

const { PI, abs, cos, sin, min, max, hypot, sqrt } = Math;

/**
 * Half of a bivalve: a fan spread from its beak, which points to −z. `round`: 1 makes it a circle, less
 * a fan. Its ribs are a single wave across it. v runs down its outside and back up its inside.
 */
export const valve = ({ long, wide, high, round = 1, ribs = 0, deep = 0, lean = 0, ...skin }) => sheet((s, v) => {
  const a = PI * (s - 0.5), q = (1 - cos(v)) / 2, fan = max(0, cos(a)) ** round;
  const rib = deep * cos(2 * PI * ribs * s) * q * fan ** 0.3, r = long * q * fan * (1 + rib / 60);
  const dome = high * sin(PI * min(1, q) ** 0.55) ** 0.8 * fan ** 0.45;
  return [wide / long * r * sin(a) * 1.15 + lean * r * r / long, dome + rib + 0.7 * sin(v), r * cos(a) - long / 2];
}, { open: true, rounds: 7, n: ribs ? 64 : 16, u: ribs ? 3 * ribs : 14, v: 12, ...skin });

/** A tube wound round the x axis, every turn `by` times as large as the one before: a snail. */
const snail = ({ turns, by, tall, across, tube, squat = 1, ...skin }) => {
  const g = (th) => by ** (th / (2 * PI) - turns), path = [], sizes = [];
  for (let i = 0; i <= 700; i++) {
    const th = 2 * PI * turns * (i / 700) ** 0.8, k = g(th);
    path.push([tall * (k - 1), across * k * cos(th), across * k * sin(th)]);
    sizes.push(tube * k);
  }
  const at = [0]; // `drawn` spaces its points evenly along the tube; this tells how thick it is there
  path.slice(1).forEach((p, i) => at.push(at[i] + hypot(...p.map((v, c) => v - path[i][c]))));
  const thick = (s) => { let i = 1; while (i < 700 && at[i] < s * at[700]) i++; return sizes[i]; };
  return drawn(path, { up: [1, 0, 0], wide: blunt((s) => thick(s) * squat, 0.001, 0.035), thin: blunt(thick, 0.001, 0.035), n: 72, u: 64, v: 10, ...skin });
};

/** A pebble: a ball that a few waves have pushed out of shape. */
const pebble = (x, y, z, dents) => sheet((s, v) => {
  const c = cos(PI * s), r = sin(PI * s), out = 1 + dents.reduce((sum, [a, k, p], n) => sum + a * cos(k * PI * s + n * v + p) * r, 0);
  return [x * r * cos(v) * out, y * (c * out + 0.55), z * r * sin(v) * out];
}, { rounds: 4, n: 10, u: 10, v: 14 });

/** A strand of weed that lies as the last wave left it. */
const strand = (from, way, long, bends, wide, skin) => drawn(Array.from({ length: 90 }, (_, i) => {
  const s = i / 89, a = way + bends.reduce((sum, [b, k, p]) => sum + b * sin(k * s + p), 0);
  return [a, s];
}).reduce((path, [a]) => {
  const [x, y, z] = path.at(-1);
  return [...path, [x + long / 90 * cos(a), 4 + 2.5 * sin(path.length * 0.19 + way), z + long / 90 * sin(a)]];
}, [from]), { up: [0, 1, 0], wide: blunt(1.3, 0.02), thin: blunt((s) => wide * (1 - 0.35 * s) * (1 + 0.35 * cos(34 * s)), 0.02), n: 40, u: 26, v: 6, ...skin });

/**
 * Something flat that the sea has rolled for years: `round(v)` is its outline, 1 on average, `edge` how blunt it is
 * at the rim, up to 1, and `bent` how much it curves, as a piece of a bottle does.
 */
const worn = (x, y, z, { round = () => 1, edge = 0.5, bent = 0, wedge = 0, ...skin } = {}) => sheet((s, v) => {
  const r = sin(PI * s) ** edge * round(v), c = cos(PI * s), px = x * r * cos(v), pz = z * r * sin(v);
  return [px, y * (c * (1 + wedge * r * cos(v)) + 1) - bent * px * px / (2 * x), pz];
}, { rounds: 8, n: 16, u: 14, v: 28, ...skin });

/** A smooth ring along points, lying flat: [x, z]…, and how high it lies. */
const loop = (points, skin) => drawn(points.map(([x, z, y = 0]) => [x, y, z]), { loop: true, up: [0, 1, 0], ...skin });
const round = (f, n = 72) => Array.from({ length: n }, (_, i) => f(2 * PI * i / n));

/** A snail's shell that never left the plane, with ribs: what a squid's cousin lived in. */
const ammonite = () => {
  const turns = 3.6, by = 2.05, R = 23, path = [], sizes = [], ribs = [];
  for (let i = 0; i <= 900; i++) {
    const th = 2 * PI * turns * (i / 900) ** 0.85, r = R * by ** (th / (2 * PI) - turns);
    path.push([r * cos(th), 0, r * sin(th)]);
    sizes.push(0.36 * r);
    ribs.push(cos(27 * th));
  }
  const at = [0];
  path.slice(1).forEach((p, i) => at.push(at[i] + hypot(p[0] - path[i][0], p[2] - path[i][2])));
  const there = (list) => (s) => { let i = 1; while (i < 900 && at[i] < s * at[900]) i++; return list[i]; };
  const size = there(sizes), rib = there(ribs);
  return drawn(path, { up: [0, 1, 0], wide: blunt((s) => 0.86 * size(s) * (1 + 0.075 * rib(s)), 0.001, 0.02), thin: blunt((s) => size(s) * (1 + 0.05 * rib(s)), 0.001, 0.02), n: 170, u: 230, v: 10, faint: 0.006 });
};

const duck = () => {
  const body = sheet((s, v) => { // from the tail, which it holds up, to the breast
    const x = -40 + 74 * s, wide = 27 * sin(PI * min(1, s * 0.96 + 0.04) ** 0.8) ** 0.62, high = 21 * sin(PI * min(1, s + 0.02) ** 0.72) ** 0.7;
    const up = sin(v), flat = up < 0 ? 0.8 : 1; // its belly is flatter
    return [x, 21 + high * up * flat + 19 * max(0, 1 - s / 0.34) ** 2, wide * cos(v) * (1 + 0.08 * up)];
  }, { rounds: 6, n: 20, u: 22, v: 24 });
  const ball = (x, y, z, a, b, c, skin) => sheet((s, v) => [x + a * cos(PI * s), y + b * sin(PI * s) * cos(v), z + c * sin(PI * s) * sin(v)], { rounds: 2, n: 8, u: 12, v: 16, ...skin });
  return [
    body, ball(17, 50, 0, 19, 18.5, 18.5), ball(15, 35, 0, 15, 14, 14.5),
    ball(38, 46, 0, 9.5, 3.4, 9.5, { coat: 'orange' }), ball(36, 42.6, 0, 7, 2, 7, { coat: 'orange' }),
    ...[1, -1].map((side) => ball(29.5, 54.5, 10.6 * side, 2.6, 3.4, 2.6, { coat: 'black', u: 6, v: 8 })),
    ...[1, -1].map((side) => sheet((s, v) => { // a wing
      const r = sin(PI * s), a = 17 * cos(PI * s);
      return [-6 + a, 29 + 8 * r * cos(v) - 0.2 * a, side * (23 + 5 * r * sin(v) - 0.02 * a * a)];
    }, { rounds: 2, n: 8, u: 10, v: 12 })),
  ];
};

/** A ball of blown glass that held up a net, with what is left of that. */
const float = () => {
  const R = 47, cord = { wide: 1.4, thin: 1.4, pure: true, n: 5, u: 44, v: 5, coat: 'cord' };
  const around = (at, turned) => loop(round((a) => { const y = at + 5 * cos(6 * a + turned), r = sqrt((R + 1) ** 2 - y * y); return [r * cos(a), r * sin(a), y]; }, 144), { ...cord, n: 33, u: 72 });
  return [
    sheet((s, v) => [R * sin(PI * s) * cos(v), R * cos(PI * s), R * sin(PI * s) * sin(v)], { rounds: 1, pure: true, n: 13, u: 24, v: 36 }),
    around(0, 0), around(27, PI), around(-27, PI),
    ...[0, 1, 2].map((k) => drawn(round((a) => [(R + 1) * cos(a) * cos(k * PI / 3), (R + 1) * sin(a), (R + 1) * cos(a) * sin(k * PI / 3)]),
      { loop: true, up: [-sin(k * PI / 3), 0, cos(k * PI / 3)], ...cord })),
  ].map((skin) => skin.placed(0, 24)); // it has rolled
};

const pipe = () => [ // of clay, broken off where it was bitten most
  drawn([[-34, 0, 3], [-10, 0, 0.6], [12, 0, 0], [21, 0, -1.4]], { up: [0, 1, 0], wide: blunt((s) => 3.5 + 1.6 * s, 0.02), n: 14, u: 18, v: 12 }),
  turned([[0, 0], [0.6, 5.4], [6, 8.3], [16, 9.6], [27, 9.3], [33, 8.1], [33.4, 7.2], [32.4, 6.5], [22, 7.4], [10, 6.4], [6, 0]], { n: 24, u: 30, v: 20 }).placed(1, 66, [17, 0, 4.4]),
  drawn([[15, 0, 1.6], [16, 0, 8]], { up: [0, 1, 0], wide: blunt(2.2, 0.2), n: 8, u: 6, v: 8 }), // it stood on this
];

/** What a lightning leaves in the sand: glass along the way that it took, rough with the grains that stuck to it, and hollow. */
const fulgurite = () => {
  /** The middle of a tube after so much of its length. */
  const middle = ({ at: [x, y, z], way, long, own }, q) => {
    const off = (p) => 6.5 * sin(5.6 * p + own) + 2.6 * sin(15 * p + 2 * own), high = (p) => 1.8 * sin(9 * p + own);
    const aside = (off(q) - off(0)) * min(1, long / 70), c = cos(way), n = sin(way);
    return [x + c * long * q - n * aside, y + high(q) - high(0), z + n * long * q + c * aside];
  };
  const tube = (one, { from, to, inside = 0, ...skin }) => sheet((s, v) => {
    const e = 0.13, end = min(s, 1 - s), t = end < e ? 0.17 * (1 - end / e) : (end - e) / (1 - 2 * e); // from inside it to its mouth, and back along its outside
    const q = s < 0.5 ? t : 1 - t, wide = end < e ? 0.6 * sqrt(end / e) : 0.6 + 0.4 * ramp(0, 0.05, t), { own, way } = one;
    const knots = 1 + 0.15 * cos(3 * v + 9 * q + own) + 0.13 * cos(2 * v - 21 * q + 2 * own) + 0.09 * cos(5 * v + 33 * q) + 0.12 * cos(v + 47 * q + own);
    const r = (from + (to - from) * q) * wide * knots, [x, y, z] = middle(one, q);
    return [x - sin(way) * r * cos(v), y + r * sin(v), z + cos(way) * r * cos(v)];
  }, { rounds: 6, n: 34, u: 40, v: 12, ...skin });
  const stem = { at: [-58, 8.5, 0], way: 0, long: 118, own: 1 };
  return [
    tube(stem, { from: 8.6, to: 6.4 }),
    tube({ at: middle(stem, 0.5), way: 0.75, long: 56, own: 2.4 }, { from: 6.2, to: 3.8, n: 26, u: 24 }),
    tube({ at: middle(stem, 0.3), way: -0.95, long: 31, own: 4 }, { from: 5.4, to: 4, n: 22, u: 18 }),
  ];
};

const plate = () => { // a corner of it, with some of the pattern
  const bowl = (x, z) => 4.4 + 0.0045 * (x * x + 0.4 * z * z), on = (...points) => points.map(([x, z]) => [x, bowl(x, z) + 0.05, z]);
  const stroke = (wide, ...points) => drawn(on(...points), { up: [0, 1, 0], wide: blunt(0.22, 0.05), thin: blunt(wide, 0.09), n: 12, u: 12, v: 6, coat: 'blue' });
  const leaf = (x, z, a, r = 4.4) => drawn(on([x, z], [x + r * cos(a), z + r * sin(a)]), { up: [0, 1, 0], wide: blunt(0.24, 0.05), thin: (s) => 1.35 * sin(PI * s) ** 0.8, n: 8, u: 7, v: 6, coat: 'blue' });
  const arch = (r, from, to) => Array.from({ length: 9 }, (_, i) => { const a = from + (to - from) * i / 8; return [-26 + r * cos(a), 4 + r * sin(a)]; });
  return [
    sheet((s, v) => {
      const e = 1 + 0.13 * cos(4 * v + 0.5) + 0.07 * cos(3 * v) + 0.04 * cos(5 * v + 2), r = sin(PI * s) ** 0.34 * e, x = 21 * r * cos(v), z = 16 * r * sin(v);
      return [x, bowl(x, z) - 2.2 + 2.2 * cos(PI * s), z];
    }, { rounds: 8, n: 18, u: 14, v: 32 }),
    stroke(0.75, ...arch(41, -0.27, 0.13)), stroke(0.4, ...arch(38.6, -0.3, 0.16)),
    stroke(0.5, [-14, 6], [-7, 2.4], [0, 1.2], [8, -1.6]), stroke(0.4, [-3, 1.6], [0, 5.4], [1.4, 9]),
    ...[[-11, 4.4, -1.2], [-6.6, 2.4, 1.9], [-3, 1.6, -1.7], [1.6, 0.8, -0.9], [4.6, -0.4, 0.9], [0.4, 5.8, 0.4], [-0.2, 5.4, 2.7], [1.4, 9, 1.7]].map((at) => leaf(...at)),
  ];
};

const purse = () => { // four horns held it in the weed
  const out = { up: [0, 1, 0], wide: blunt((s) => 2.7 - 1.9 * s, 0.02, 0.05), thin: blunt((s) => 4.2 - 3.5 * s, 0.02, 0.05), n: 14, u: 16, v: 8 };
  const superellipse = (v) => (abs(cos(v)) ** 3.4 + abs(sin(v)) ** 3.4) ** (-1 / 3.4);
  return [
    worn(26, 5.2, 16.5, { edge: 0.4, round: (v) => superellipse(v) * (1 - 0.05 * cos(v) ** 2), rounds: 12, n: 18, u: 16, v: 40 }),
    ...[[1, 1, 9, 1], [1, -1, 6, 0.8], [-1, 1, 7, 1.25], [-1, -1, 10, 1.1]].map(([a, b, y, far]) =>
      drawn([[17 * a, 5.4, 11.8 * b], [25 * a, 5.6, 14 * b], [25 * a + 11 * far * a, 6, 15.4 * b], [25 * a + 20 * far * a, y, 14 * b], [25 * a + 26 * far * a, y + 1, 10.4 * b]], out)),
  ];
};

export const strewn = {
  // ------------------------------------------------------------ what it leaves once in a while
  shard: [worn(17, 2.9, 14, { round: (v) => 1 + 0.17 * cos(3 * v) + 0.05 * cos(2 * v + 1), edge: 0.42, bent: 0.24 })],
  slab: [worn(15.5, 2.5, 13, { round: (v) => 1 + 0.13 * cos(4 * v + 0.4) + 0.06 * cos(3 * v + 2) + 0.05 * cos(v), edge: 0.38, bent: 0.34 })],
  stub: [worn(13.5, 4.6, 12, { round: (v) => 1 + 0.09 * cos(2 * v + 0.6) + 0.08 * cos(3 * v + 1), edge: 0.55, wedge: 0.34 })],
  amber: [sheet((s, v) => {
    const c = cos(PI * s), r = sin(PI * s) ** 0.85, out = 1 + r * (0.16 * cos(2 * v + 3 * s) + 0.1 * cos(3 * v + 1 - 4 * s) + 0.05 * cos(5 * v + 6 * s));
    return [16 * r * cos(v) * out, 8.6 * (c * (1 + 0.14 * cos(3 * PI * s)) + 1), 11.5 * r * sin(v) * out];
  }, { rounds: 8, n: 16, u: 16, v: 26 })],
  "shark's tooth": [
    sheet((s, v) => { // a blade, bent a little to one side
      const w = 11.8 * s ** 0.8, end = sqrt(max(0, 1 - max(0, (s - 0.9) / 0.1) ** 2)), e = cos(v);
      return [-24 + 29 * s + 2.4 * s * e * e, 3.6 + 2.9 * s ** 0.6 * sin(v) * end * (1 - 0.4 * e * e), w * e * end + 3.4 * (1 - s) ** 2];
    }, { rounds: 5, n: 16, u: 24, v: 18 }),
    sheet((s, v) => { // its root has two lobes
      const a = 2 * s - 1, end = sqrt(max(0, 1 - a ** 6)), c = cos(v);
      return [7.6 + 4.2 * a * a + 3.9 * c * end * (1 + 0.35 * a * a), 3.6 + 3.6 * sin(v) * end, 14.6 * a];
    }, { rounds: 3, n: 16, u: 20, v: 14, coat: 'root' }),
  ],
  'sea heart': [worn(25, 9, 23, { round: (v) => 1 + 0.05 * cos(2 * v) - 0.2 * Math.exp(5 * (cos(v - 1.2) - 1)) + 0.07 * cos(v + 2), edge: 0.8, n: 14, u: 18, v: 32 })],
  'holed stone': (() => { // the hole is where a clam sat, not in the middle
    const thick = (a) => 9.4 + 3.9 * cos(a - 0.6) + 1.5 * cos(2 * a + 1.3) + 0.7 * cos(3 * a);
    const path = round((a) => { const r = 4 + 0.5 * cos(2 * a) + thick(a); return [r * cos(a), r * sin(a), 7.6]; }), at = [0];
    [...path.slice(1), path[0]].forEach((p, i) => at.push(at[i] + hypot(p[0] - path[i][0], p[1] - path[i][1])));
    const angle = (s) => { let i = 1; while (i < 72 && at[i] < s * at[72]) i++; return 2 * PI * (i - 1 + (s * at[72] - at[i - 1]) / (at[i] - at[i - 1])) / 72; };
    return [loop(path, { wide: (s) => 7.8 + 0.9 * cos(angle(s) + 2) + 0.4 * cos(3 * angle(s)), thin: (s) => thick(angle(s)), n: 13, u: 44, v: 20 })];
  })(),
  sherd: plate(),
  float: float(),
  "mermaid's purse": purse(),
  'sea urchin': [sheet((s, v) => {
    const c = cos(PI * s), r = sin(PI * s), rows = 0.95 * cos(20 * v) * cos(18 * PI * s) * r ** 1.5 + 0.5 * cos(10 * v) * r;
    return [(24 + rows) * r ** 0.85 * cos(v), 13.2 * (c * (1 - 0.16 * c ** 8) + 1) + rows * c, (24 + rows) * r ** 0.85 * sin(v)];
  }, { rounds: 22, n: 30, u: 40, v: 80, faint: 0.01 })],
  ammonite: [ammonite()],
  marble: [sheet((s, v) => [8.6 * sin(PI * s) * cos(v), 8.6 * (cos(PI * s) + 1), 8.6 * sin(PI * s) * sin(v)], { rounds: 1, pure: true, n: 13, u: 16, v: 24 })],
  'clay pipe': pipe(),
  fulgurite: fulgurite(),
  duck: duck(),

  // ------------------------------------------------------------ and what lies about everywhere
  cockle: [valve({ long: 38, wide: 40, high: 13, round: 0.9, ribs: 13, deep: 0.75 })],
  scallop: [valve({ long: 62, wide: 56, high: 11, round: 0.45, ribs: 11, deep: 1.5 })],
  mussel: [valve({ long: 60, wide: 30, high: 12, round: 0.8, lean: 0.16 })],
  whelk: [snail({ turns: 4.6, by: 1.62, tall: 44, across: 11, tube: 11.5, squat: 1.35 })],
  'moon snail': [snail({ turns: 3.6, by: 2.0, tall: 15, across: 13, tube: 10.5, squat: 1.15 }).placed(2, -62)],
  starfish: [sheet((s, v) => { // five arms, each broad where it begins; e runs from the tip to the notch between two
    const arm = Math.round(5 * v / (2 * PI)), e = 5 * v / PI - 2 * arm, a = 2 * PI * arm / 5, c = cos(PI * s), q = sin(PI * s);
    const d = q * (60 - 46.4 * abs(e) ** 1.6), w = q * 9.9 * e;
    return [d * cos(a) - w * sin(a), 11 * max(c, 0) ** 0.8 * (1 - 0.3 * abs(e) * q) + 1, d * sin(a) + w * cos(a)];
  }, { rounds: 39, n: 14, u: 14, v: 70 })],
  pebble: [pebble(24, 11, 18, [[0, 0, 0], [0.09, 1, 0.4], [0.08, 2, 1.9], [0.04, 1, 4]])],
  cobble: [pebble(33, 17, 27, [[0, 0, 0], [0.12, 1, 2.1], [0.07, 2, 0.3], [0.06, 2, 1.2]])],
  weed: [
    strand([-130, 4, 14], 0.1, 330, [[0.7, 7, 0], [0.5, 15, 1]], 9),
    strand([-95, 5, -22], 0.3, 250, [[0.9, 6, 2], [0.4, 17, 0]], 8),
    strand([-70, 6, 34], -0.4, 260, [[1.0, 5, 1], [0.5, 13, 3]], 9),
    strand([70, 5, -14], 2.9, 220, [[0.8, 8, 4], [0.4, 14, 1]], 8),
    strand([20, 6, 30], -0.9, 170, [[1.1, 6, 0], [0.3, 19, 2]], 7),
    strand([110, 4, 6], 3.4, 200, [[0.9, 7, 3], [0.5, 12, 0]], 7),
  ],
  stick: [drawn([[-190, 8, 14], [-90, 9, -3], [-20, 10, -8], [60, 11, 4], [150, 9, 20], [205, 7, 16]],
    { up: [0, 1, 0], wide: blunt((s) => 9 - 3.5 * s + 1.1 * cos(23 * s), 0.03), thin: blunt((s) => 9.5 - 4 * s + 1.3 * sin(19 * s), 0.03), n: 28, u: 22, v: 8 })],
  branch: [ // long enough to write with: its thin end at +x, and what is left of a twig
    drawn([[-650, 14, 0], [-560, 15, -9], [-420, 17, -26], [-250, 17, -20], [-90, 15, 8], [70, 14, 27], [230, 15, 24], [380, 15, 5], [520, 14, -8], [650, 13, 0]],
      { up: [0, 1, 0], wide: blunt((s) => 14 - 6.5 * s + 1.5 * cos(29 * s) * (1 - s), 0.012), thin: blunt((s) => 14.5 - 7 * s + 1.7 * sin(23 * s) * (1 - s), 0.012), n: 40, u: 44, v: 8 }),
    drawn([[-262, 16, -18], [-228, 24, -44], [-206, 33, -78]], { up: [0, 1, 0], wide: blunt((s) => 7 - 1.5 * s, 0.05), thin: blunt((s) => 7 - 2 * s, 0.05), n: 14, u: 8, v: 6 }),
  ],
};

/** A value that runs smoothly through [[s, value]…]. */
const course = (points) => (s) => {
  const i = max(1, points.findIndex(([at]) => at >= s)), [a, p] = points[i - 1], [b, q] = points[i < 1 ? points.length - 1 : i];
  return p + (q - p) * ramp(a, b, s);
};

// Birds: they look along +x and stand on y = 0, or fly at it. `coat` tells the part; wings and legs are
// moved by birds.js, which goes by where on them a point lies.
const both = (f) => [1, -1].map(f);
const wings = (path, chord, thick, skin) => both((side) => drawn(path.map(([x, y, z]) => [x, y, side * z]),
  { up: [1, 0, 0], wide: blunt(course(chord), 0.01, 0.05), thin: blunt(course(thick), 0.02), n: 24, u: 16, v: 8, coat: 'wing', ...skin }));
const legs = (hip, z, r, skin) => both((side) => drawn([[0, hip, side * z], [0, 0, side * z * 1.1]], { wide: blunt(r, 0.05), n: 10, u: 5, v: 5, coat: 'leg', ...skin }));

export const birds = {
  gull: [
    drawn([[182, 10, 0], [150, 13, 0], [105, 9, 0], [50, 2, 0], [-10, 0, 0], [-90, 4, 0], [-160, 10, 0], [-215, 13, 0]],
      { up: [0, 1, 0], wide: blunt(course([[0, 20], [0.09, 30], [0.2, 29], [0.42, 50], [0.6, 46], [0.8, 20], [0.9, 8], [1, 4]]), 0.03, 0.02),
        thin: blunt(course([[0, 18], [0.09, 26], [0.2, 27], [0.42, 48], [0.6, 46], [0.8, 27], [1, 52]]), 0.03, 0.02), n: 28, u: 26, v: 12, coat: 'body' }),
    drawn([[174, 9, 0], [200, 7, 0], [226, -1, 0]], { up: [0, 1, 0], wide: blunt((s) => 9 - 5 * s, 0.1), thin: blunt((s) => 6.5 - 4 * s, 0.1), n: 12, u: 6, v: 6, coat: 'beak' }),
    ...wings([[34, 22, 26], [66, 36, 130], [84, 42, 250], [64, 40, 350], [-10, 32, 490], [-92, 20, 640]],
      [[0, 78], [0.35, 72], [0.55, 58], [0.8, 34], [1, 12]], [[0, 11], [0.5, 7], [1, 2]]),
  ],
  'gull at rest': [
    drawn([[130, 299, 0], [102, 305, 0], [83, 280, 0], [70, 232, 0], [18, 186, 0], [-70, 178, 0], [-150, 184, 0], [-212, 190, 0]],
      { up: [0, 1, 0], wide: blunt(course([[0, 28], [0.08, 29], [0.17, 25], [0.36, 46], [0.55, 55], [0.75, 36], [0.9, 13], [1, 6]]), 0.075, 0.03),
        thin: blunt(course([[0, 25], [0.08, 26], [0.17, 25], [0.36, 45], [0.55, 52], [0.75, 38], [0.9, 24], [1, 22]]), 0.075, 0.03), n: 34, u: 48, v: 18, coat: 'body' }),
    drawn([[116, 302, 0], [142, 299, 0], [168, 289, 0]], { up: [0, 1, 0], wide: blunt((s) => 9 - 5 * s, 0.1), thin: blunt((s) => 6.5 - 4 * s, 0.1), n: 12, u: 10, v: 8, coat: 'beak' }),
    ...both((side) => drawn([[70, 226, 34 * side], [20, 206, 50 * side], [-60, 196, 49 * side], [-150, 192, 28 * side], [-225, 192, 9 * side], [-262, 190, 4 * side]],
      { up: [0, 1, -0.45 * side], wide: blunt(course([[0, 18], [0.25, 36], [0.55, 32], [0.8, 14], [1, 5]]), 0.04), thin: blunt(course([[0, 9], [0.4, 10], [1, 4]]), 0.04), n: 20, u: 22, v: 8, coat: 'folded' })),
    ...legs(140, 19, 4.2, { v: 7 }),
    ...both((side) => drawn([[-8, 3, 21 * side], [18, 3, 21 * side], [44, 2, 21 * side]], { up: [0, 1, 0], wide: blunt(3, 0.1), thin: blunt((s) => 3 + 15 * s, 0.05, 0.12), n: 10, u: 6, v: 6, coat: 'foot' })),
  ],
  sanderling: [
    drawn([[66, 5, 0], [52, 7, 0], [36, 5, 0], [10, 0, 0], [-26, 0, 0], [-62, 4, 0], [-90, 6, 0]],
      { up: [0, 1, 0], wide: blunt(course([[0, 10], [0.1, 14], [0.22, 14], [0.45, 23], [0.65, 20], [0.85, 9], [1, 3]]), 0.04),
        thin: blunt(course([[0, 9], [0.1, 12.5], [0.22, 13], [0.45, 22], [0.65, 20], [0.85, 11], [1, 15]]), 0.04), n: 22, u: 18, v: 10, coat: 'body' }),
    drawn([[62, 6, 0], [77, 5, 0], [90, 3, 0]], { up: [0, 1, 0], wide: blunt((s) => 3 - 1.6 * s, 0.1), n: 10, u: 4, v: 5, coat: 'beak' }),
    ...wings([[14, 9, 12], [27, 13, 48], [22, 13, 90], [-4, 9, 140], [-36, 5, 196]], [[0, 27], [0.4, 22], [0.7, 14], [1, 4]], [[0, 4.5], [1, 1]], { u: 12, v: 6 }),
  ],
  'sanderling at rest': [
    drawn([[63, 97, 0], [50, 101, 0], [38, 92, 0], [20, 76, 0], [-16, 66, 0], [-56, 68, 0], [-92, 72, 0]],
      { up: [0, 1, 0], wide: blunt(course([[0, 10], [0.09, 14.5], [0.21, 14], [0.42, 24], [0.62, 27], [0.84, 13], [1, 3]]), 0.04),
        thin: blunt(course([[0, 9], [0.09, 13], [0.21, 13], [0.42, 23], [0.62, 25], [0.84, 13], [1, 6]]), 0.04), n: 22, u: 18, v: 10, coat: 'body' }),
    drawn([[59, 99, 0], [74, 98, 0], [88, 96, 0]], { up: [0, 1, 0], wide: blunt((s) => 3 - 1.6 * s, 0.1), n: 10, u: 4, v: 5, coat: 'beak' }),
    ...both((side) => drawn([[26, 84, 17 * side], [2, 78, 24 * side], [-36, 74, 23 * side], [-78, 75, 10 * side], [-104, 75, 3 * side]],
      { up: [0, 1, -0.6 * side], wide: blunt(course([[0, 9], [0.3, 15], [0.6, 12], [1, 2.5]]), 0.05), thin: blunt(4, 0.05), n: 16, u: 10, v: 6, coat: 'folded' })),
    ...legs(50, 9, 1.9),
  ],
  // A ghost crab. It looks along +x and runs along z; its eight legs stand by twos, from the front to the back.
  'crab at rest': [
    drawn([[19, 21, 0], [12, 22, 0], [0, 22, 0], [-10, 21, 0], [-17, 18, 0]],
      { up: [0, 1, 0], wide: blunt(course([[0, 6], [0.25, 9.5], [0.7, 9], [1, 5]]), 0.1), thin: blunt(course([[0, 17], [0.2, 21], [0.55, 21.5], [0.85, 17], [1, 12]]), 0.1), corner: 0.05, n: 14, u: 12, v: 16, coat: 'shell' }),
    ...[[11, 16, 1], [5, 6, 1.08], [-2, -7, 1.06], [-9, -21, 0.86]].flatMap(([x, fan, long]) => both((side) =>
      drawn([[x, 17, 15], [x + 0.35 * fan, 27, 15 + 14 * long], [x + 0.62 * fan, 25, 15 + 27 * long], [x + 0.85 * fan, 13, 15 + 39 * long], [x + fan, 0, 15 + 47 * long]].map(([a, b, c]) => [a, b, side * c]),
        { up: [1, 0, 0], wide: blunt(course([[0, 4.2], [0.35, 4.4], [0.6, 3], [0.85, 1.9], [1, 0.8]]), 0.05), thin: blunt(course([[0, 2.8], [0.35, 2.6], [0.7, 1.8], [1, 0.7]]), 0.05), n: 14, u: 9, v: 6, coat: 'walker' }))),
    ...both((side) => { // one claw is the larger
      const k = side > 0 ? 1.3 : 0.95;
      return drawn([[10, 18, 14], [22, 17, 25], [32, 15, 24], [32 + 9 * k, 14, 24 - 8 * k], [32 + 17 * k, 11, 24 - 16 * k]].map(([a, b, c]) => [a, b, side * c]),
        { up: [0, 1, 0], wide: blunt(course([[0, 3.4], [0.35, 3.6], [0.5, 4 * k], [0.72, 7.5 * k], [1, 1.6]]), 0.05), thin: blunt(course([[0, 3.2], [0.4, 3.4], [0.72, 4.4 * k], [1, 1.4]]), 0.05), n: 16, u: 13, v: 8, coat: 'claw' });
    }),
    ...both((side) => drawn([[15, 26, 8.5], [16.5, 34, 9.8], [17, 44, 10.4]].map(([a, b, c]) => [a, b, side * c]),
      { wide: blunt(course([[0, 1.5], [0.4, 1.6], [0.6, 3.5], [0.85, 3.5], [1, 2.4]]), 0.08), n: 14, u: 9, v: 8, coat: 'stalk' })),
  ],
};

/** A smooth curve through [[x, value]…], x rising, that never overshoots. */
const smooth = (points) => {
  const grade = points.slice(1).map(([x, y], i) => (y - points[i][1]) / (x - points[i][0]));
  const slope = points.map((_, i) => {
    const a = grade[i - 1], b = grade[i];
    return a === undefined ? b : b === undefined ? a : a * b <= 0 ? 0 : 2 * a * b / (a + b);
  });
  return (x) => {
    let i = 0;
    while (i < points.length - 2 && points[i + 1][0] < x) i++;
    const [a, p] = points[i], [b, q] = points[i + 1], h = b - a, t = min(1, max(0, (x - a) / h));
    return p * (1 + 2 * t) * (1 - t) ** 2 + q * t * t * (3 - 2 * t) + h * (slope[i] * t * (1 - t) ** 2 - slope[i + 1] * t * t * (1 - t));
  };
};

// A seal stretched out straight, its nose towards +x. seals.js lays it on the sand, bends it, and tells how
// high its middle line lies then. Of the points along it nearly half belong to its head.
const station = smooth([[0, 872], [0.05, 862], [0.13, 826], [0.22, 776], [0.31, 716], [0.39, 640], [0.47, 540], [0.56, 390], [0.65, 210], [0.74, 0], [0.83, -230], [0.9, -440], [0.96, -620], [1, -715]]);
const above = smooth([[-715, 14], [-600, 50], [-440, 104], [-230, 162], [0, 198], [210, 190], [390, 150], [540, 112], [640, 101], [700, 98], [745, 84], [785, 57], [825, 43], [855, 33], [872, 20]]);
const below = smooth([[-715, 14], [-600, 44], [-440, 94], [-230, 152], [0, 186], [210, 176], [390, 138], [540, 106], [640, 88], [700, 78], [760, 64], [800, 53], [835, 45], [860, 31], [872, 14]]);
const beside = smooth([[-715, 24], [-600, 72], [-440, 142], [-230, 218], [0, 256], [210, 240], [390, 178], [540, 119], [640, 101], [700, 95], [745, 80], [785, 62], [812, 59], [842, 54], [862, 41], [872, 24]]);
const flipper = (path, up, wide, thin, coat, skin) => both((side) => drawn(path.map(([x, y, z]) => [x, y, side * z]),
  { up: up.map((v, i) => (i === 2 ? side * v : v)), wide, thin, n: 16, u: 10, v: 8, coat, ...skin }));

export const seal = [
  sheet((s, v) => {
    const x = station(s), close = s < 0.05 ? sqrt(max(0, 1 - (1 - s / 0.05) ** 2)) : s > 0.985 ? sqrt(max(0, 1 - ((s - 0.985) / 0.015) ** 2)) : 1, c = cos(v);
    return [x, close * (c > 0 ? above(x) * c ** 0.92 : -below(x) * (-c) ** 0.8), close * beside(x) * sin(v)];
  }, { rounds: 7, n: 54, u: 46, v: 24, coat: 'body', faint: 0.05 }),
  ...flipper([[400, -62, 128], [352, -104, 196], [290, -126, 250], [214, -134, 284]], [0.6, 0, 0.55],
    blunt(course([[0, 48], [0.4, 52], [0.8, 50], [1, 34]]), 0.04, 0.16), blunt(course([[0, 24], [0.5, 15], [1, 8]]), 0.05, 0.1), 'fore'),
  ...flipper([[-600, 0, 32], [-720, 2, 42], [-820, 4, 50], [-925, 8, 64]], [0, 1, 0],
    blunt(course([[0, 34], [0.35, 42], [0.7, 74], [1, 112]]), 0.04, 0.1), blunt(course([[0, 22], [0.5, 13], [1, 7]]), 0.05, 0.08), 'hind'),
  ...both((side) => sheet((s, v) => [770 + 19 * cos(PI * s), 37 + 19 * sin(PI * s) * cos(v), side * 54 + 19 * sin(PI * s) * sin(v)], { rounds: 2, n: 8, u: 10, v: 12, coat: 'eye' })),
];

// A dog, every part of it drawn out straight along its own line, which gait.js bends: its trunk with the neck, from the
// rump to where the head begins, the tail from its root on, and each leg from the shoulder or the hip down to the
// toes, the way it goes towards +y. The head with all that is on it is drawn as it is, from where the neck ends.
const round_ = (s, a, b) => sqrt(max(0, 1 - max(0, 1 - s / a, 1 - (1 - s) / b) ** 2)); // closes both ends
/** A part whose half-widths are given at places along x: over the line, under it, and to either side. `keel`: how much narrower it is below. */
const trunk = (station, over, under, beside, { keel = 0, ends = [0.04, 0.04], ...skin }) => {
  const [at, o, u, b] = [station, over, under, beside].map(smooth);
  return sheet((s, v) => {
    const x = at(s), close = round_(s, ...ends), c = cos(v);
    return [x, close * (c > 0 ? o(x) * c ** 0.95 : -u(x) * (-c) ** 0.85), close * b(x) * sin(v) * (1 - keel * max(0, -c) ** 1.5)];
  }, skin);
};
/**
 * A leg: [how far down it, half as wide from front to back, and from side to side, how much farther ahead than its bones]…, mm. `grows`: how far out its skin has to be
 * at a place of it, so far down, so far ahead and so far out, to be that of the trunk where the trunk comes near; `edge`: 0 where it ends, seen from the side.
 */
const limb = (coat, long, girths, grows, skin) => both((side) => {
  const [deep, broad, ahead] = [1, 2, 3].map((n) => smooth(girths.map((one) => [one[0], one[n] ?? 0])));
  return sheet((s, v) => {
    const x = long * s, close = round_(s, 0.05, 0.045), c = cos(v), d = sin(v), square = 1 + 0.1 * smooth([[0, 0], [0.8 * long, 0], [0.9 * long, 1], [long, 1]])(x) * sin(2 * v) ** 2; // paws are squarer
    const y = close * deep(x) * c * square + ahead(x), z = close * broad(x) * d * square;
    return [x, y, grows ? z + side * ramp(-0.6, 0, side * d) * (grows(x, y, side * z, min(max(0, side * d), 6 * s)) - side * z) : z];
  }, { rounds: 6, n: 26, u: 26, v: 12, coat, faint: 0.03, ...skin });
});
/** A smooth line through points: where it is at s, counted in points, and which way it goes there. As in hides.js, where all of this is bent along such lines. */
const through = (points) => (s) => {
  const k = min(points.length - 2, max(0, Math.floor(s))), t = s - k, b = points[k], c = points[k + 1], a = points[k - 1] ?? b.map((v, i) => 2 * v - c[i]), d = points[k + 2] ?? c.map((v, i) => 2 * v - b[i]);
  const each = (f) => b.map((_, i) => f(a[i], b[i], c[i], d[i])), m = each((a_, b_, c_) => (c_ - a_) / 2), o = each((a_, b_, c_, d_) => (d_ - b_) / 2), q = each((a_, b_, c_) => 3 * (c_ - b_)).map((v, i) => v - 2 * m[i] - o[i]), r = each((a_, b_, c_) => 2 * (b_ - c_)).map((v, i) => v + m[i] + o[i]);
  const at = b.map((v, i) => v + t * (m[i] + t * (q[i] + t * r[i]))), way = m.map((v, i) => v + t * (2 * q[i] + 3 * t * r[i])), far = hypot(...way);
  return { at, way: way.map((v) => v / far) };
};
/**
 * See `limb`. `rest`: where the points of both lines are when it just stands there, seen from the side, mm; from which point of its trunk the first of them starts, and how
 * far it is from one to the next; the bones of the leg; and how far from the middle that is hung up. `body`: what the trunk is made of; `soft`: over how many mm they join.
 */
const grown = ([station, over, under, beside, { keel = 0, ends }], { line, leg, rear, step, bones: [a, b, c, d], aside }, soft) => {
  const [at, o, u, w] = [station, over, under, beside].map(smooth), spine = through(line), thigh = through(leg), down = [0, a / 2, a, a + b / 2, a + b, a + b + c, a + b + c + d];
  const trail = Array.from({ length: 401 }, (_, n) => ({ s: (line.length - 1) * n / 400, ...spine((line.length - 1) * n / 400) }));
  /** How far out the trunk reaches there. */
  const flank = (x, y) => {
    let [least, most] = [0, 1];
    for (let n = 0; n < 24; n++) { const half = (least + most) / 2; if (at(half) < x) least = half; else most = half; }
    const close = round_(least, ...ends), far = min(3, y > 0 ? (y / (1e-3 + close * o(x))) ** (1 / 0.95) : (-y / (1e-3 + close * u(x))) ** (1 / 0.85));
    return far < 1 ? close * w(x) * sqrt(1 - far * far) * (y > 0 ? 1 : 1 - keel * far ** 1.5) : -200 * (far - 1);
  };
  return (x, y, out, edge) => {
    let k = 0;
    while (k < 5 && down[k + 1] < x) k++;
    const { at: [px, py], way: [gx, gy] } = thigh(k + (x - down[k]) / (down[k + 1] - down[k])), [qx, qy] = [px - y * gy, py + y * gx];
    const near = trail.reduce((best, one) => (hypot(one.at[0] - qx, one.at[1] - qy) < hypot(best.at[0] - qx, best.at[1] - qy) ? one : best));
    const wall = flank(rear + step * near.s, (qy - near.at[1]) * near.way[0] - (qx - near.at[0]) * near.way[1]), own = aside + out, off = Math.abs(own - wall);
    const near_ = max(own, wall) + (off < soft ? (soft - off) ** 2 / (4 * soft) : 0) - 0.3 * soft * ramp(0.3 * soft, 1.2 * soft, wall - own), joined = near_ + (own - near_) * ramp(soft, 1.8 * soft, wall - own); // (well inside it stays there)
    return joined + (max(wall - 0.12 * soft, aside - 0.25 * soft) - joined) * ramp(-0.8 * soft, -0.25 * soft, wall - own) * (1 - ramp(0, 0.9, edge)) - aside - 0.5 * soft * (1 - ramp(0, 0.55, edge) * ramp(0, 1, x / a / 0.35)) * ramp(-0.1 * soft, 0.3 * soft, wall - own); // and where it ends it goes in
  };
};

export const DOG_LEGS = { fore: [123, 175, 79, 52], hind: [168, 178, 112, 50] }; // mm, its bones

export const dog = [
  // (measured on border collies: 1.1 times as long as high, the chest down to the elbows, the neck no longer than the head)
  trunk([[0, -300], [0.12, -262], [0.3, -170], [0.5, -15], [0.66, 110], [0.8, 205], [0.92, 295], [1, 360]],
    [[-300, 16], [-270, 33], [-220, 45], [-150, 48], [-60, 45], [20, 46], [100, 53], [160, 58], [210, 57], [260, 52], [310, 48], [360, 43]],
    [[-300, 40], [-270, 72], [-220, 98], [-150, 102], [-70, 112], [0, 142], [90, 178], [150, 180], [200, 156], [250, 114], [300, 76], [360, 46]],
    [[-300, 32], [-270, 52], [-220, 68], [-150, 69], [-70, 68], [0, 80], [90, 91], [150, 87], [200, 71], [250, 57], [300, 49], [360, 43]],
    { keel: 0.22, ends: [0.1, 0.05], rounds: 6, n: 30, u: 34, v: 22, coat: 'body', faint: 0.04 }),
  drawn([[0, 0, 0], [300, 0, 0]], { up: [0, 0, 1], wide: blunt(course([[0, 17], [0.3, 16], [0.7, 12], [1, 6]]), 0.05, 0.05), thin: blunt(course([[0, 18], [0.3, 17], [0.7, 12], [1, 6]]), 0.05, 0.05), n: 14, u: 18, v: 8, coat: 'tail' }),
  ...limb('fore', 429, [[0, 44, 10], [50, 46, 20], [123, 33, 23], [165, 23, 17], [230, 17, 14.5], [298, 16, 15], [335, 13, 14], [372, 16, 19], [400, 15, 23], [429, 10, 21]]),
  ...limb('hind', 508, [[0, 56, 8], [40, 65, 20], [100, 62, 31], [168, 41, 25], [225, 27, 18], [298, 17, 13.5], [346, 17, 13], [401, 13, 13], [450, 15, 18], [480, 14, 22], [508, 9, 20]]),
  // the skull and the upper jaw, the lower jaw, ears, eyes, and the tongue
  trunk([[0, -30], [0.1, -18], [0.35, 42], [0.54, 86], [0.65, 106], [0.8, 140], [0.92, 176], [1, 188]],
    [[-30, 34], [-10, 46], [20, 56], [50, 58], [76, 52], [92, 40], [106, 30.5], [130, 25.5], [155, 23.5], [174, 23], [188, 15]],
    [[-30, 28], [-10, 39], [20, 47], [50, 48], [78, 43], [96, 35.5], [112, 28], [135, 22.5], [158, 19.5], [174, 15], [188, 6]],
    [[-30, 34], [-10, 46], [20, 57], [50, 60], [78, 54], [95, 44], [110, 35.5], [135, 30], [158, 27], [174, 23.5], [188, 15]],
    { ends: [0.1, 0.05], rounds: 6, n: 30, u: 30, v: 20, coat: 'head', faint: 0.03 }),
  drawn([[48, -30, 0], [94, -29, 0], [131, -26, 0], [164, -20.5, 0]], { up: [0, 0, 1], wide: blunt(course([[0, 35], [0.4, 27], [0.8, 20], [1, 14]]), 0.06, 0.08), thin: blunt(course([[0, 13], [0.5, 10], [1, 7]]), 0.06, 0.12), n: 14, u: 12, v: 10, coat: 'jaw' }),
  ...both((side) => { // a cup that opens ahead and outwards, its tip folded over
    const [px, py, pz] = [[[0, 6], [0.35, -2], [0.6, 0], [0.8, 20], [1, 40]], [[0, 32], [0.35, 66], [0.6, 87], [0.8, 95], [1, 80]], [[0, 38], [0.35, 51], [0.6, 59], [0.8, 67], [1, 75]]].map(smooth);
    const wide = blunt(course([[0, 29], [0.25, 34], [0.55, 29], [0.8, 18], [1, 5]]), 0.04, 0.06), thick = blunt(course([[0, 7], [0.3, 4], [1, 2.4]]), 0.04, 0.05), cup = course([[0, 17], [0.4, 15], [0.7, 7], [1, 2]]);
    return sheet((s, v) => {
      const across = wide(s) * sin(v), out = cup(s) * (sin(v) ** 2 - 0.4) + thick(s) * cos(v), [a, b] = [0.62, 0.78]; // the way it opens, and square to that
      return [px(s) + a * out - b * across, py(s), side * (pz(s) + b * out + a * across)];
    }, { rounds: 4, n: 16, u: 14, v: 12, coat: 'ear' });
  }),
  ...both((side) => sheet((s, v) => [86 + 11.5 * cos(PI * s), 25 + 11.5 * sin(PI * s) * cos(v), side * 33 + 11.5 * sin(PI * s) * sin(v)], { rounds: 2, n: 8, u: 8, v: 10, coat: 'eye' })),
  drawn([[84, -21, 0], [135, -20.5, 0], [163, -18, 0], [180, -25, 0], [187, -45, 0]], { up: [0, 0, 1], wide: blunt(course([[0, 14], [0.6, 14], [0.9, 13], [1, 8]]), 0.03, 0.1), thin: blunt(3, 0.05, 0.08), n: 16, u: 12, v: 6, coat: 'tongue' }),
];

// Roe deer and rabbits, drawn the same way: strides.js bends them, hides.js covers them.

/**
 * An ear, from its root at `base` on. It is a cup that opens [ahead, outwards]; `lean`: how far out it leans, `back`: how far back, radians;
 * how long it is, and at each s of that how wide, how thick, how deep.
 */
const ear = ({ base: [bx, by, bz], long, lean, back, opens: [a, b], wide, thick, deep, ...skin }) => both((side) => {
  const [w, t, d] = [blunt(course(wide), 0.05, 0.08), blunt(course(thick), 0.05, 0.06), course(deep)];
  return sheet((s, v) => {
    const across = w(s) * sin(v), out = d(s) * (sin(v) ** 2 - 0.4) + t(s) * cos(v), x = a * out - b * across, y = long * s, z = b * out + a * across;
    const [p, q] = [x * cos(back) - y * sin(back), x * sin(back) + y * cos(back)];
    return [bx + p, by + q * cos(lean) - z * sin(lean), side * (bz + q * sin(lean) + z * cos(lean))];
  }, { rounds: 4, n: 14, u: 12, v: 12, coat: 'ear', ...skin });
});
const eyes = (x, y, z, r) => both((side) => sheet((s, v) => [x + r * cos(PI * s), y + r * sin(PI * s) * cos(v), side * z + r * sin(PI * s) * sin(v)], { rounds: 2, n: 8, u: 8, v: 10, coat: 'eye' }));
/** One branch of an antler. */
const tine = (path, from, to) => both((side) => drawn(path.map(([x, y, z]) => [x, y, side * z]), { up: [0.3, 0, 1], wide: blunt((s) => from + (to - from) * s, 0.03, 0.12), n: 12, u: 9, v: 6, coat: 'horn', faint: 0.02 }));

// (a doe stands 67 cm high at the withers and a little higher behind; her legs are more than half of that)
const DEER_LEGS = { fore: [145, 195, 165, 75], hind: [180, 235, 200, 78] }, DEER_TRUNK = [[[0, -400], [0.1, -368], [0.24, -270], [0.4, -100], [0.55, 60], [0.68, 175], [0.8, 290], [0.9, 420], [1, 608]],
    [[-400, 20], [-376, 44], [-330, 62], [-270, 71], [-150, 69], [-22, 67], [104, 77], [180, 74], [240, 65], [300, 56], [400, 47], [500, 43], [608, 41]],
    [[-400, 42], [-376, 80], [-330, 128], [-270, 158], [-200, 152], [-135, 146], [-80, 164], [20, 192], [104, 203], [165, 192], [215, 158], [260, 116], [320, 82], [400, 61], [500, 50], [608, 44]],
    [[-400, 26], [-376, 50], [-330, 77], [-270, 91], [-180, 89], [-80, 95], [20, 97], [104, 88], [165, 77], [215, 61], [270, 50], [350, 42], [450, 37], [608, 35]],
  { keel: 0.16, ends: [0.09, 0.05], rounds: 6, n: 30, u: 34, v: 20, coat: 'body', faint: 0.04 }];
const DEER_RESTS = { rear: -400, step: 126, line: [[-399.7, 611.2], [-273.8, 606.1], [-147.9, 601.1], [-22, 596], [103.9, 590.9], [229.8, 585.8], [338.2, 650], [427.8, 738.6], [517.4, 827.2]] };
export const deer = [
  trunk(...DEER_TRUNK),
  ...limb('fore', 580, [[0, 66, 4], [60, 80, 17], [145, 47, 26, -2], [200, 29, 19], [270, 17.5, 14], [325, 15, 13], [345, 16.5, 14.5], [372, 13, 12], [430, 9.8, 9.2], [480, 10.2, 9.6], [505, 14, 12], [530, 11, 11], [552, 14, 13.5], [580, 11, 12]],
    grown(DEER_TRUNK, { ...DEER_RESTS, leg: [[138.7, 519.1], [103, 461], [67.2, 402.8], [70.4, 309.9], [73.6, 216.9], [78, 52], [131.3, -0.7]], bones: DEER_LEGS.fore, aside: 55 }, 44), { rounds: 8, n: 30, u: 30, v: 16 }),
  ...limb('hind', 693, [[0, 88, 5, 4], [60, 108, 19, 11], [120, 116, 29, 4], [180, 113, 33, -7], [240, 92, 29, -7], [300, 59, 22, -11], [350, 35, 17, -8], [390, 23, 13.5, -3], [415, 21, 14], [445, 16, 13], [485, 11.8, 10.6], [560, 10.2, 9.6], [607, 14, 12], [634, 11, 11], [660, 14, 13.5], [693, 11, 12]],
    grown(DEER_TRUNK, { ...DEER_RESTS, leg: [[-278, 551.1], [-251.9, 483.6], [-225.9, 416], [-279.8, 333.1], [-333.7, 250.2], [-307, 52], [-251.5, -2.9]], bones: DEER_LEGS.hind, aside: 56 }, 44), { rounds: 8, n: 30, u: 30, v: 16 }),
  trunk([[0, -40], [0.1, -28], [0.35, 26], [0.55, 66], [0.7, 98], [0.85, 136], [1, 166]],
    [[-40, 14], [-26, 34], [-6, 46], [20, 52], [42, 50], [66, 42], [90, 34], [115, 28], [138, 24.5], [154, 21], [166, 10]],
    [[-40, 14], [-26, 32], [-4, 45], [22, 48], [44, 46], [68, 40], [92, 32], [115, 26], [138, 22], [154, 18], [166, 8]],
    [[-40, 16], [-26, 29], [-4, 40], [22, 45], [42, 44], [64, 37], [88, 28], [112, 22], [136, 20.5], [154, 18.5], [166, 9]],
    { ends: [0.08, 0.06], rounds: 6, n: 28, u: 28, v: 18, coat: 'head', faint: 0.03 }),
  ...ear({ base: [-14, 34, 25], long: 136, lean: 0.72, back: 0.2, opens: [0.8, 0.6], wide: [[0, 16], [0.25, 27], [0.55, 31], [0.8, 22], [1, 4]], thick: [[0, 9], [0.3, 3.6], [1, 2]], deep: [[0, 17], [0.4, 17], [0.75, 8], [1, 1]] }),
  ...eyes(46, 15, 36.5, 12),
  // the antlers of a buck: a beam on either side, one tine ahead, and one behind where it forks
  ...tine([[14, 44, 17], [9, 84, 25], [2, 132, 33], [2, 178, 37], [14, 222, 35]], 9.5, 3.4),
  ...tine([[3, 138, 33], [22, 160, 37], [44, 196, 41]], 6.4, 2.6),
  ...tine([[2, 176, 37], [-16, 196, 41], [-38, 222, 46]], 6, 2.6),
];

const RABBIT_LEGS = { fore: [55, 60, 22, 20], hind: [78, 92, 50, 36] }, RABBIT_TRUNK = [[[0, -150], [0.1, -140], [0.28, -100], [0.48, -45], [0.66, 10], [0.82, 62], [1, 138]],
    [[-150, 12], [-140, 28], [-112, 45], [-74, 54], [-32, 54], [8, 48], [44, 41], [78, 36], [108, 31], [138, 27]],
    [[-150, 15], [-140, 33], [-112, 51], [-74, 60], [-32, 63], [8, 60], [44, 52], [74, 42], [104, 34], [138, 28]],
    [[-150, 14], [-140, 32], [-112, 52], [-74, 59], [-32, 58], [8, 52], [44, 44], [78, 37], [108, 32], [138, 27]],
  { ends: [0.1, 0.05], rounds: 5, n: 24, u: 26, v: 18, coat: 'body', faint: 0.03 }];
const RABBIT_RESTS = { rear: -150, step: 36, line: [[-144.5, 78.9], [-112.4, 95.2], [-77.7, 104.8], [-41.8, 107.3], [-6.1, 102.7], [27.9, 91], [59, 72.8], [90.3, 90.5], [116.6, 115.1]] };
export const rabbit = [
  trunk(...RABBIT_TRUNK),
  drawn([[0, 0, 0], [24, 4, 0], [52, 6, 0]], { up: [0, 0, 1], wide: blunt(course([[0, 14], [0.5, 18], [1, 13]]), 0.12, 0.3), thin: blunt(course([[0, 14], [0.5, 17], [1, 12]]), 0.12, 0.3), n: 10, u: 8, v: 8, coat: 'tail', faint: 0.03 }),
  ...limb('fore', 157, [[0, 24, 6], [24, 23, 12], [55, 14, 11], [82, 10.5, 9.5], [115, 8.8, 8.4], [137, 8.6, 9.2], [150, 7.8, 9.4], [157, 6, 8]],
    grown(RABBIT_TRUNK, { ...RABBIT_RESTS, leg: [[33, 66.6], [23.1, 51.9], [13.2, 37.2], [33.3, 35], [53.4, 32.8], [56, 11], [76, 11]], bones: RABBIT_LEGS.fore, aside: 22 }, 10)),
  ...limb('hind', 256, [[0, 40, 6], [30, 50, 17, 10], [60, 53, 23, 14], [85, 49, 24, 13], [110, 37, 19, 8], [135, 23, 14, 3], [155, 13, 10], [170, 10.5, 9], [198, 9, 9.6], [225, 9, 11], [244, 8.4, 11.4], [256, 6, 9]],
    grown(RABBIT_TRUNK, { ...RABBIT_RESTS, leg: [[-77.8, 86.7], [-71.5, 73], [-65.2, 59.3], [-74.8, 41.4], [-84.4, 23.5], [-36, 11], [0, 10.3]], bones: RABBIT_LEGS.hind, aside: 30 }, 12), { rounds: 7, v: 14 }),
  trunk([[0, -28], [0.12, -19], [0.4, 14], [0.65, 40], [0.85, 58], [1, 67]],
    [[-28, 12], [-18, 24], [-2, 32], [16, 34], [32, 30], [46, 24], [57, 17], [67, 6]],
    [[-28, 12], [-18, 22], [-2, 28], [16, 29], [32, 26], [46, 21], [57, 16], [67, 7]],
    [[-28, 13], [-18, 21], [-2, 26.5], [14, 27], [30, 23], [46, 17.5], [57, 13.5], [67, 6]],
    { ends: [0.09, 0.07], rounds: 5, n: 24, u: 22, v: 16, coat: 'head', faint: 0.03 }),
  ...ear({ base: [-13, 25, 8], long: 74, lean: 0.2, back: 0.16, opens: [0.6, 0.8], wide: [[0, 8], [0.25, 13], [0.6, 14], [0.85, 9], [1, 2]], thick: [[0, 5], [0.3, 2.4], [1, 1.5]], deep: [[0, 9], [0.4, 8], [0.75, 4], [1, 0.5]] }),
  ...eyes(17, 10, 21.5, 8.6),
];
