// What the sea leaves on the sand, and the birds that come for it: drawn here, turned into waves by
// forms.mjs. Everything lies with its upper side towards +y. Lengths are millimetres.
import { blunt, drawn, ramp, sheet } from './skins.mjs';

const { PI, abs, cos, sin, min, max, hypot, sqrt } = Math;

/**
 * Half of a bivalve: a fan spread from its beak, which points to −z. `round`: 1 makes it a circle, less
 * a fan. Its ribs are a single wave across it. v runs down its outside and back up its inside.
 */
const valve = ({ long, wide, high, round = 1, ribs = 0, deep = 0, lean = 0, ...skin }) => sheet((s, v) => {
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

export const strewn = {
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
    drawn([[122, 302, 0], [98, 308, 0], [84, 280, 0], [70, 232, 0], [18, 186, 0], [-70, 178, 0], [-150, 184, 0], [-212, 190, 0]],
      { up: [0, 1, 0], wide: blunt(course([[0, 20], [0.07, 29], [0.17, 25], [0.36, 46], [0.55, 55], [0.75, 36], [0.9, 13], [1, 6]]), 0.03, 0.03),
        thin: blunt(course([[0, 18], [0.07, 26], [0.17, 25], [0.36, 45], [0.55, 52], [0.75, 38], [0.9, 24], [1, 22]]), 0.03, 0.03), n: 30, u: 28, v: 12, coat: 'body' }),
    drawn([[116, 302, 0], [142, 299, 0], [168, 289, 0]], { up: [0, 1, 0], wide: blunt((s) => 9 - 5 * s, 0.1), thin: blunt((s) => 6.5 - 4 * s, 0.1), n: 12, u: 6, v: 6, coat: 'beak' }),
    ...both((side) => drawn([[70, 226, 34 * side], [20, 206, 50 * side], [-60, 196, 49 * side], [-150, 192, 28 * side], [-225, 192, 9 * side], [-262, 190, 4 * side]],
      { up: [0, 1, -0.45 * side], wide: blunt(course([[0, 18], [0.25, 36], [0.55, 32], [0.8, 14], [1, 5]]), 0.04), thin: blunt(course([[0, 9], [0.4, 10], [1, 4]]), 0.04), n: 20, u: 14, v: 8, coat: 'folded' })),
    ...legs(140, 19, 4.2),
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
