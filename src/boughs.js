import { DataTexture, FloatType, NearestFilter, RGBAFormat } from 'three';
import { scatter, TAU } from './psi.js';
import { lain, SORTS } from './trunks.js';

// How a tree is built. On the dunes stand pines that the wind has shaped; where the sea has come, bare wood is left of them.
// Trunk, boughs and twigs are lines whose bends are waves, and so is how thick they are; at their ends sit the shoots.
// All of it is worked out once for some of either kind, as shares of a tree's height, and handed to the graphics card in one
// texture. x runs the way the wind blows. How it is drawn is told in trees.js.

export const RINGS = { trunk: 25, bough: 13, twig: 7 };    // points on the line of each
export const BOUGHS = 16, TWIGS = 4, SHOOTS = 1000;         // to a tree, to a bough, to a tree
const LINES = RINGS.trunk + BOUGHS * RINGS.bough + BOUGHS * TWIGS * RINGS.twig;
export const AT = { trunk: 0, boughs: RINGS.trunk, twigs: RINGS.trunk + BOUGHS * RINGS.bough, crown: LINES, shoots: LINES + 2 }; // where in its numbers what is
export const WIDE = 1024;                                  // numbers to a row, by four
const FOOT = 0.045, UP = [0, 0.032, 0.046, 0.06, 0.084, 0.12]; // how deep it stands in the sand; where the points on a trunk are: close together at its foot,
while (UP.length < RINGS.trunk) UP.push(UP.at(-1) + (1 - UP.at(-1)) / (RINGS.trunk - UP.length)); // and evenly from there
const ROWS = Math.ceil((AT.shoots + 3 * SHOOTS) / WIDE);

// How they grow: how far the wind has bent them, how crooked they are, how far up the first bough is, how wide the crown is, how
// flat its top; how steep the boughs are, below and at the top; how thick the trunk is.
const PINES = [
  { lean: 0.07, crook: 0.022, bare: 0.4, spread: 0.3, flat: 0.35, steep: [0.1, 0.9], thick: 0.019 },
  { lean: 0.12, crook: 0.03, bare: 0.52, spread: 0.42, flat: 0.95, steep: [0.3, 0.62], thick: 0.023 },
  { lean: 0.3, crook: 0.045, bare: 0.36, spread: 0.37, flat: 0.75, steep: [0.12, 0.6], thick: 0.024 },
  { lean: 0.05, crook: 0.035, bare: 0.27, spread: 0.4, flat: 0.55, steep: [0, 0.85], thick: 0.027 },
  { lean: 0.09, crook: 0.016, bare: 0.1, spread: 0.31, flat: 0.1, steep: [0.22, 1.05], thick: 0.02 },
];
const BARE = [
  { lean: 0.05, crook: 0.02, bare: 0.3, spread: 0.23, flat: 0.3, steep: [-0.1, 0.8], thick: 0.022 },
  { lean: 0.16, crook: 0.045, bare: 0.24, spread: 0.33, flat: 0.6, steep: [0.15, 0.7], thick: 0.026 },
  { lean: -0.12, crook: 0.035, bare: 0.42, spread: 0.26, flat: 0.5, steep: [0, 0.6], thick: 0.024 },
];
/** Those with needles come first. */
export const ALIVE = PINES.length, KINDS = ALIVE + BARE.length;
const ALL = KINDS + SORTS.length;                         // and after them what lies (see trunks.js)

/** How near you can get to one of such a height, m: up to its trunk, unless its boughs begin so far down that they are in your way. */
export function room(kind, tall) {
  const { bare, spread, thick } = [...PINES, ...BARE][kind];
  return Math.max(0.24 + 1.3 * thick * tall, bare * tall < 1.6 ? 0.55 * spread * tall : 0);
}

const CELL = 0.07, SPAN = 28; // the boxes in which the shoots are counted: how large, and how many each way
const mix = (a, b, s) => a + (b - a) * s, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const { cos, sin, hypot, max, min, sqrt, exp, floor, PI } = Math;
const unit = (v) => { const long = hypot(...v) || 1; return v.map((c) => c / long); };

/** A line of so many points: from a place on, each piece as steep and in the direction that is told for it, s 0..1. */
function line(from, long, points, steep, way) {
  const out = [from];
  for (let k = 1; k < points; k++) {
    const s = (k - 0.5) / (points - 1), up = steep(s), to = way(s), [x, y, z] = out[k - 1], step = long / (points - 1);
    out.push([x + step * cos(up) * cos(to), y + step * sin(up), z + step * cos(up) * sin(to)]);
  }
  return out;
}
/** The point s of the way along such a line, and where it heads there. */
function along(points, s) {
  const at = clamp(s, 0, 0.9999) * (points.length - 1), k = floor(at), f = at - k, a = points[k], b = points[k + 1];
  return [a.map((v, n) => mix(v, b[n], f)), unit(b.map((v, n) => v - a[n]))];
}

/** A direction that leaves another by an angle, somewhere around it. */
function fork([x, y, z], angle, round) {
  const flat = hypot(x, z) || 1e-3, [c, s, u, v] = [cos(angle), sin(angle) / flat, cos(round), sin(round)];
  return [c * x - s * (u * z + v * x * y), c * y + s * v * flat * flat, c * z + s * (u * x - v * z * y)];
}

/** One of them. Returns the lines of all its limbs with how thick they are, and its shoots. */
function* grown(kind) {
  const alive = kind < ALIVE, { lean, crook, bare, spread, flat, steep, thick } = alive ? PINES[kind] : BARE[kind - ALIVE];
  let dice = 100 * kind + 7;
  const draw = () => scatter(1.37 * dice++), wave = (own, turns) => (s) => cos(TAU * turns * s + own);
  const limbs = [], shoots = [];

  // the trunk: it begins below the sand, where it is broadest
  const [a, b, c] = [0, 1, 2].map(() => TAU * draw()), top = alive ? 1 : 0.94;
  const trunk = Array.from({ length: RINGS.trunk }, (_, k) => {
    const s = UP[k], bend = (own, turns) => crook * (sin(TAU * turns * s + own) - sin(own)) * (0.35 + 0.65 * s);
    return [lean * s ** 1.7 + bend(a, 0.8) + 0.4 * bend(b, 2.1), -FOOT + (top + FOOT) * s, bend(c, 0.7) + 0.4 * bend(a + 2, 1.7)];
  });
  const stout = (s) => thick * (1 - (alive ? 0.86 : 0.74) * s ** 1.15) * (1 + 0.75 * exp(-24 * s));
  limbs.push({ points: trunk, way: 0, thick: trunk.map((_, k) => (k === RINGS.trunk - 1 ? 0.15 : 1) * stout(UP[k])) });
  /** Where on its line so much of it is below. */
  const upTo = (s) => { const k = max(1, UP.findIndex((v) => v >= s)); return (k - 1 + (s - UP[k - 1]) / (UP[k] - UP[k - 1])) / (RINGS.trunk - 1); };

  // the boughs, each a golden angle on from the one below; longer where they are in the lee
  for (let n = 0; n < BOUGHS; n++) {
    const u = (n + 0.5 * draw()) / BOUGHS, s = mix(bare, 0.985, u ** 0.85), [from] = along(trunk, upTo((s * top + FOOT) / (top + FOOT)));
    const way = 2.39996 * n + 0.7 * (draw() - 0.5) + kind, lee = cos(way);
    const dome = sqrt(max(0, 1 - ((u - 0.28) / 0.78) ** 2)), table = (0.5 + 0.75 * u - 0.5 * u ** 5), stub = !alive && draw() < 0.42 ? 0.3 + 0.35 * draw() : 1;
    const long = spread * mix(dome, table, flat) * (1 + 0.3 * lee) * (0.75 + 0.45 * draw()) * stub * (alive && n < 2 ? 0.55 : 1);
    const rise = mix(steep[0], steep[1], u ** 1.6) + 0.25 * (draw() - 0.5), [p, q, r] = [TAU * draw(), TAU * draw(), alive ? 1 : 1.7];
    const own = [wave(p, 0.8), wave(q, 1.9), wave(p + q, 1.1), wave(q - p, 2.3)];
    const bough = line(from, long, RINGS.bough,
      (t) => rise - (alive ? 0.35 : 0.2) * sin(PI * t) * (1 - u) + (alive ? 0.5 : 0.1) * t * t + r * (0.16 * own[0](t) + 0.13 * own[1](t)),
      (t) => way - 0.22 * t * sin(way) + r * (0.24 * own[2](t) + 0.16 * own[3](t)));
    const root = min(0.62 * stout(s), 0.0035 + 0.036 * long);
    limbs.push({ points: bough, way, thick: bough.map((_, k) => root * (1 - 0.8 * k / (RINGS.bough - 1)) * (k === RINGS.bough - 1 ? 0.4 : 1)) });
    limbs.at(-1).twigs = [0.28, 0.46, 0.64, 0.82].map((t, m) => {
      const [at, [dx, dy, dz]] = along(bough, t + 0.1 * (draw() - 0.5)), side = (m + n) % 2 ? 1 : -1, off = side * (0.7 + 0.5 * draw());
      const turned = Math.atan2(dz, dx) + off, reach = long * (0.62 - 0.36 * t) * (0.7 + 0.6 * draw()) * (stub < 1 ? 0.5 : 1), lift = 0.12 + 0.5 * Math.asin(dy) + 0.4 * (draw() - 0.4), curl = TAU * draw();
      const twig = line(at, reach, RINGS.twig, (v) => lift + (alive ? 0.45 : 0.1) * v + r * 0.2 * cos(5 * v + curl), (v) => turned - 0.3 * side * v + r * 0.25 * cos(6.5 * v + 2 * curl));
      return { points: twig, way: turned, thick: twig.map((_, k) => 0.5 * root * (1 - 0.6 * t) * (1 - 0.75 * k / (RINGS.twig - 1))) };
    });
  }
  yield;

  // the shoots: all along the outer parts, the more the longer these are, standing up and out from them. Of its twigs bare wood has lost
  // half, and one leaves it a golden angle on from the other
  const bearing = limbs.slice(1).flatMap(({ points, twigs }) => [{ points, from: alive ? 0.5 : 0.35 }, ...twigs.map((twig) => ({ points: twig.points, from: 0.15 }))])
    .map((one) => ({ ...one, long: (1 - one.from) * one.points.reduce((sum, p, k, all) => sum + (k ? hypot(...p.map((v, m) => v - all[k - 1][m])) : 0), 0) + 0.02 }));
  const total = bearing.reduce((sum, { long }) => sum + long, 0);
  for (let n = 0, k = 0, passed = 0; n < SHOOTS; n++) {
    const where = (n + 0.5) / SHOOTS * total;
    while (passed + bearing[k].long < where) passed += bearing[k++].long;
    const { points, from, long } = bearing[k], s = mix(from, 1, ((where - passed) / long) ** 0.8), [at, way] = along(points, s), round = TAU * draw(), out = sqrt(draw());
    const puff = alive ? [0.03 * out * cos(round), 0.024 * draw() - 0.004, 0.03 * out * sin(round)] : [0, 0, 0], off = [cos(round) * out, 0.75 * draw() + 0.1, sin(round) * out];
    shoots.push({
      at: at.map((v, m) => v + puff[m]), way: alive ? unit(way.map((v, m) => 0.75 * (v + off[m]))) : fork(way, 0.4 + 0.45 * draw(), 1.2 * n),
      long: (alive ? 0.056 : n % 2 ? 0 : 0.078 - 0.03 * s) * (0.72 + 0.56 * draw()), rank: (0.618034 * n + 0.5 * scatter(kind)) % 1, tone: draw(),
    });
  }

  // how much of the sky each of them sees: not much of it, deep in the crown and under others
  const middle = [0, 1, 2].map((m) => shoots.reduce((sum, { at }) => sum + at[m] / SHOOTS, 0));
  const wide = [0, 1, 2].map((m) => 1.95 * sqrt(shoots.reduce((sum, { at }) => sum + (at[m] - middle[m]) ** 2 / SHOOTS, 0)));
  yield;
  const crowd = new Float32Array(SPAN ** 3), cell = (v, m) => clamp((v - middle[m]) / CELL + SPAN / 2, 0, SPAN - 1.001); // how many there are about each place
  /** Shares something out among the eight cells about a place, or adds up what is in them. */
  const about = ([x, y, z], put) => {
    const [i, j, k] = [floor(x), floor(y), floor(z)], [u, v, w] = [x - i, y - j, z - k];
    let sum = 0;
    for (let n = 0; n < 8; n++) {
      const share = (n & 1 ? u : 1 - u) * (n & 2 ? v : 1 - v) * (n & 4 ? w : 1 - w), at = ((i + (n & 1)) * SPAN + j + (n >> 1 & 1)) * SPAN + k + (n >> 2);
      if (put) crowd[at] += share; else sum += share * crowd[at];
    }
    return sum;
  };
  for (const { at } of shoots) about(at.map(cell), true);
  yield;
  for (const one of shoots) {
    one.inside = one.at.map((v, m) => (v - middle[m]) / wide[m]);
    const out = unit([one.inside[0], one.inside[1] + 0.55, one.inside[2]]);
    let over = 0;
    for (const [far, share] of [[0.045, 0.5], [0.09, 1], [0.135, 0.6]]) over += share * about(one.at.map((v, m) => cell(v + far * out[m], m)));
    one.open = exp(-(alive ? 0.1 : 0.02) * over);
  }
  shoots.sort((one, other) => one.rank - other.rank);
  let reach = 0, high = 0;
  for (const { at, long } of shoots) { reach = max(reach, hypot(...at.map((v, m) => v - middle[m])) + long); high = max(high, at[1] + long); }
  return { limbs, shoots, middle, wide, reach, high, tip: trunk.at(-1) };
}

/** All of them, as { texture, forms }: of each, the middle of its crown, how wide that is each way, how far it reaches from there, how high it is, and where its trunk ends. */
export const timber = { texture: null, forms: [] };

/** One that lies. It has no crown, so that nothing of it is in the shade of its own. */
function fallen(kind) {
  const all = lain(SORTS[kind - KINDS], { rings: RINGS, boughs: BOUGHS, twigs: TWIGS });
  let reach = 0, high = 0;
  for (const { points } of all.limbs) for (const [x, y, z] of points) { reach = max(reach, hypot(x - 0.5, z)); high = max(high, y); }
  return { ...all, middle: [0, -100, 0], wide: [1, 1, 1], reach, high };
}

/** Works them out, bit by bit. */
export function* fell() {
  const data = new Float32Array(4 * WIDE * ROWS * ALL), forms = [];
  for (let kind = 0; kind < ALL; kind++) {
    const { limbs, shoots = [], ...form } = kind < KINDS ? yield* grown(kind) : fallen(kind), start = kind * ROWS * WIDE;
    /** The direction it sets out in, and how thick it is, go into one number. */
    const lay = (first, { points, thick, way }) => points.forEach((point, k) =>
      data.set([...point, floor(((way / TAU) % 1 + 1) % 1 * 255.99) + min(0.99, 4 * thick[k])], 4 * (start + first + k)));
    const [trunk, ...boughs] = limbs;
    lay(AT.trunk, trunk);
    boughs.forEach((bough, n) => {
      lay(AT.boughs + n * RINGS.bough, bough);
      bough.twigs.forEach((twig, m) => lay(AT.twigs + (n * TWIGS + m) * RINGS.twig, twig));
    });
    shoots.forEach(({ at, long, way, open, inside, tone }, n) =>
      data.set([...at, long, ...way, open, ...inside, tone], 4 * (start + AT.shoots + 3 * n)));
    data.set([...form.middle, form.reach, ...form.wide, 0], 4 * (start + AT.crown));
    forms.push(form);
    yield;
  }
  const texture = new DataTexture(data, WIDE, ROWS * ALL, RGBAFormat, FloatType);
  texture.magFilter = texture.minFilter = NearestFilter;
  texture.needsUpdate = true;
  Object.assign(timber, { texture, forms });
  return timber;
}

/** Fetches the number n, by four, of such a kind of tree. */
export const timberGLSL = /* glsl */ `
uniform highp sampler2D uTimber;
vec4 timber(float kind, float n) { int i = int(n); return texelFetch(uTimber, ivec2(i % ${WIDE}, i / ${WIDE} + ${ROWS} * int(kind)), 0); }
`;
