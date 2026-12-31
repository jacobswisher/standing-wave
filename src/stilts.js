import { BufferAttribute, DoubleSide, Group, InstancedBufferGeometry, Mesh, ShaderMaterial } from 'three';
import { shadedGLSL } from './ground.js';
import { film, lightGLSL, shedGLSL } from './light.js';
import { psiGLSL, TAU } from './psi.js';
import { airGLSL, hazeGLSL } from './sky.js';
import { makeSlots, send } from './slots.js';
import { pastGLSL } from './trees.js';
import { land, lens, shared } from './world.js';

// How large birds look that stand on long legs: herons, storks and flamingos. What they do is told in waders.js.
//
// A body swells and thins along itself as half a wave does. A neck is a line of a certain length that is held at two ends, and between them it
// meanders as a river does: which way it goes is a wave along it (see `bend`). A wing is three bones and some forty feathers: shut, they lie about the body like shingles,
// spread they are a fan, and when it beats, a wave runs out along it.

/** The colour of a path difference (see light.js), made so bright. */
const tint = (nm, v, bright) => {
  const colour = film(nm, v), most = Math.max(...colour);
  return colour.map((c) => bright * c / most);
};
const ramp = (a, b, x) => { const s = Math.min(1, Math.max(0, (x - a) / (b - a))); return s * s * (3 - 2 * s); };
const mix = (a, b, s) => a.map((v, i) => v + (b[i] - v) * s);
const half = (s, sharp = 1) => Math.sin(TAU / 2 * Math.min(1, Math.max(0, s))) ** sharp;
const fades = (s, wide) => Math.exp(-((s / wide) ** 1.5));

const PINK = tint(476, 0.22, 0.82), CORAL = tint(484, 0.74, 0.74), ROSE = tint(972, 0.44, 0.76), SHINS = tint(978, 0.7, 0.62), BILL = tint(964, 0.32, 0.8);
const BLACK = tint(560, 0.2, 0.03), WHITE = tint(316, 0.06, 0.82), GREY = tint(644, 0.12, 0.33), SLATE = tint(624, 0.16, 0.075), PALE = tint(630, 0.05, 0.6);
const YELLOW = tint(924, 0.64, 0.66), DUN = tint(352, 0.46, 0.2), RED = tint(482, 0.98, 0.5);

// Of each kind, in m, seen from between its hips, x ahead and y up. `trunk`: from where to where it goes, how high and how wide it is at most, both
// halved, how high its middle lies and how much that slopes. `nape`: where the neck begins, and which way it leaves, radians up. `neck`: how long it
// is, and how thick at each s of its way. `skull`: the head and the bill, as [x, y, half as high, half as wide]. `legs`: how long above the joint and
// below it, how far apart, how thick. `toes`: how long, how broad, whether there is a web between them, and how long the one behind is. `wing`: where
// the shoulder is, how far out, the bones, how long the feathers of the hand are, and those of the arm, and how broad. `gaze`: the eye.
export const KINDS = {
  flamingo: {
    trunk: [-0.27, 0.2, 0.112, 0.094, 0.088, 0.24], nape: [0.13, 0.15, 0.7], neck: [0.78, (s) => 0.0165 + 0.041 * fades(s, 0.075) + 0.003 * ramp(0.86, 1, s)],
    skull: [[-0.036, -0.001, 0.001, 0.001], [-0.028, 0.001, 0.015, 0.012], [-0.012, 0.004, 0.024, 0.0185], [0.008, 0.004, 0.0255, 0.019], [0.026, 0, 0.022, 0.0155], [0.041, -0.004, 0.0185, 0.0125], [0.058, -0.007, 0.0185, 0.012], [0.074, -0.012, 0.0195, 0.0125], [0.088, -0.024, 0.0185, 0.012], [0.097, -0.04, 0.0145, 0.0105], [0.102, -0.057, 0.009, 0.0075], [0.103, -0.071, 0.0035, 0.003], [0.103, -0.076, 0.0008, 0.0008]],
    legs: [0.36, 0.345, 0.042, (s) => 0.0062 + 0.02 * (1 - ramp(0, 0.3, s)) + 0.0052 * Math.exp(-(((s - 1) / 0.055) ** 2)) + 0.002 * ramp(1.9, 2, s)], toes: [0.078, 0.0085, true, 0],
    wing: { at: [0.115, 0.142], out: 0.07, bones: [0.17, 0.2, 0.15], hand: [0.21, 0.3], arm: [0.17, 0.2], half: 0.021, cape: [9, 0.2, 0.8] },
    gaze: [0.012, 0.009, 0.012, 0.0062], iris: tint(372, 0.6, 0.62), tail: [0.09, 0.016, 5],
    coats: {
      body: ({ x, up }) => mix(PINK, WHITE, 0.35 + 0.25 * ramp(0.1, -0.2, x) * ramp(-0.4, 0.6, up)), neck: (s) => mix(mix(PINK, WHITE, 0.3), ROSE, 0.35 * ramp(0.4, 0.95, s)),
      head: ({ x, y }) => (x > 0.083 || y < -0.034 ? BLACK : x > 0.033 ? BILL : mix(PINK, ROSE, 0.3)), leg: (s) => (s < 0.24 ? PINK : mix(SHINS, CORAL, 0.5 * Math.exp(-(((s - 1) / 0.12) ** 2)))), toes: SHINS,
      primaries: () => BLACK, secondaries: (j) => (j > 0.8 ? PINK : BLACK), greater: () => mix(CORAL, PINK, 0.35), lesser: (q, n) => (n === 4 ? mix(PINK, CORAL, 0.3) : CORAL), cape: (s) => mix(PINK, WHITE, 0.4 - 0.3 * s), tail: () => PINK, lining: mix(CORAL, PINK, 0.4),
    },
  },
  heron: {
    trunk: [-0.21, 0.17, 0.086, 0.072, 0.056, 0.16], nape: [0.108, 0.088, 0.6], neck: [0.52, (s) => 0.0135 + 0.04 * fades(s, 0.16) + 0.003 * half((s - 0.4) / 0.3) + 0.002 * ramp(0.85, 1, s)],
    skull: [[-0.042, 0, 0.001, 0.001], [-0.034, 0.001, 0.0125, 0.0095], [-0.016, 0.003, 0.0195, 0.0145], [0.004, 0.003, 0.0195, 0.0145], [0.022, 0.001, 0.016, 0.0115], [0.036, -0.001, 0.0125, 0.0092], [0.06, -0.002, 0.0112, 0.0078], [0.095, -0.003, 0.0088, 0.006], [0.13, -0.004, 0.0056, 0.0042], [0.156, -0.005, 0.0026, 0.0022], [0.166, -0.0055, 0.0006, 0.0006]],
    legs: [0.23, 0.24, 0.036, (s) => 0.0056 + 0.026 * (1 - ramp(0, 0.55, s)) + 0.004 * Math.exp(-(((s - 1) / 0.07) ** 2)) + 0.0018 * ramp(1.9, 2, s)], toes: [0.088, 0.0055, false, 0.06],
    wing: { at: [0.1, 0.104], out: 0.052, bones: [0.21, 0.25, 0.16], hand: [0.29, 0.36], arm: [0.25, 0.28], half: 0.029, cape: [7, 0.2, 0.55] },
    gaze: [0.015, 0.004, 0.009, 0.0052], iris: tint(890, 0.95, 0.8), tail: [0.15, 0.021, 5], crest: 0.13,
    coats: {
      body: ({ up, z, x }) => (up < -0.1 ? (Math.abs(z) > 0.035 ? BLACK : WHITE) : mix(GREY, PALE, 0.45 * ramp(0.12, 0.17, x))), neck: (s, up) => mix(mix(WHITE, PALE, 0.4), GREY, 0.45 * ramp(0.1, 1, up) * ramp(0.6, 0.1, s)),
      head: ({ x, y }) => (x > 0.03 ? mix(YELLOW, DUN, 0.5 * ramp(-0.002, 0.008, y)) : y > 0.0085 && x < 0.02 ? BLACK : WHITE), leg: (s) => (s < 0.5 ? PALE : DUN), toes: DUN,
      primaries: () => SLATE, secondaries: (j) => (j > 0.8 ? GREY : SLATE), greater: () => GREY, lesser: (q, n) => (q > 1.85 && n === 3 ? WHITE : GREY), cape: () => mix(GREY, PALE, 0.5), tail: () => GREY, lining: GREY,
    },
  },
  stork: {
    trunk: [-0.25, 0.2, 0.114, 0.097, 0.074, 0.12], nape: [0.128, 0.122, 0.7], neck: [0.48, (s) => 0.019 + 0.047 * fades(s, 0.2) + 0.004 * ramp(0.8, 1, s)],
    skull: [[-0.044, 0, 0.001, 0.001], [-0.035, 0.001, 0.0175, 0.014], [-0.016, 0.004, 0.027, 0.021], [0.006, 0.004, 0.027, 0.0205], [0.026, 0.001, 0.0215, 0.016], [0.04, -0.001, 0.0165, 0.0122], [0.07, -0.002, 0.0148, 0.0105], [0.115, -0.003, 0.0112, 0.0078], [0.165, -0.004, 0.0066, 0.005], [0.2, -0.005, 0.0028, 0.0024], [0.212, -0.0055, 0.0006, 0.0006]],
    legs: [0.31, 0.29, 0.045, (s) => 0.0072 + 0.028 * (1 - ramp(0, 0.4, s)) + 0.0045 * Math.exp(-(((s - 1) / 0.06) ** 2)) + 0.002 * ramp(1.9, 2, s)], toes: [0.07, 0.0085, false, 0.03],
    wing: { at: [0.12, 0.14], out: 0.07, bones: [0.23, 0.27, 0.17], hand: [0.34, 0.42], arm: [0.27, 0.3], half: 0.031, cape: [7, 0.15, 0.6] },
    gaze: [0.014, 0.006, 0.012, 0.0058], iris: BLACK, tail: [0.13, 0.024, 5],
    coats: {
      body: () => WHITE, neck: () => WHITE, head: ({ x, y }) => (x > 0.032 ? RED : Math.hypot((x - 0.017) / 1.5, y - 0.004) < 0.0085 ? BLACK : WHITE), leg: (s) => (s < 0.36 ? WHITE : RED), toes: RED,
      primaries: () => BLACK, secondaries: () => BLACK, greater: (q) => (q > 1.6 ? BLACK : WHITE), lesser: () => WHITE, cape: () => WHITE, tail: () => WHITE, lining: WHITE,
    },
  },
};

const NEAR = 24, NEARS = 7;       // m: closer than that every feather is there; of so many at most
const KAPPA = [1.25, 0.62];        // where along itself a trunk is thickest, and how blunt it ends
const girth = (t) => half(Math.min(1, Math.max(0, t)) ** KAPPA[0], KAPPA[1]);
const PARTS = { trunk: 0, neck: 1, head: 2, leg: 3, toes: 5, wing: 7 }; // (of legs and wings the left one, and then the right)
const STEPS = 16;                  // a neck is added up from so many pieces

/** All its points: where on which part, see `move`. `far`: with fewer of them, for one that is some way off. */
function shape({ trunk: [from, to, high, wide, lies, slopes], neck: [, thick], skull, legs: [, , , shin], toes: [toe, broad, web, hind], wing, tail: [tailed, fan, feathers], crest, coats }, far = false) {
  const grid = [], normal = [], quill = [], shut = [], coat = [], index = [];
  const point = (at, part, n, colour, { look = 0, grows = [0, 0, 0, 0], folds = [0, 0, 0] } = {}) => { grid.push(...at, part); normal.push(...n); coat.push(...colour, look); quill.push(...grows); shut.push(...folds); };
  /** Joins rows of points that follow each other. */
  const net = (rows, make) => {
    const start = grid.length / 4, many = rows[0].length;
    rows.forEach((row, i) => row.forEach((one, j) => {
      make(one);
      if (i < rows.length - 1 && j < many - 1) { const a = start + i * many + j, b = a + many; index.push(a, b, a + 1, a + 1, b, b + 1); }
    }));
  };
  const round = (n) => Array.from({ length: n + 1 }, (_, j) => [Math.cos(TAU * j / n), Math.sin(TAU * j / n)]);

  // the trunk, and its tail
  const long = to - from, middle = (x) => lies + slopes * x, N = far ? 9 : 15;
  net(Array.from({ length: N }, (_, i) => { const t = 0.5 - 0.5 * Math.cos(Math.PI * i / (N - 1)), g = girth(t), steep = (girth(t + 0.004) - girth(t - 0.004)) / (0.008 * long); return round(far ? 8 : 14).map(([c, s]) => [from + long * t, g, steep, c, s]); }),
    ([x, g, steep, c, s]) => point([x, middle(x) + high * g * c, wide * g * s], PARTS.trunk, [-steep - slopes * c / high, c / high, s / wide], coats.body({ x, up: c, z: wide * g * s })));
  for (let k = 0; k < feathers; k += far ? 2 : 1) {
    const aside = (k / (feathers - 1) - 0.5) * 0.5, c = Math.cos(aside), s = Math.sin(aside), x0 = from + 0.05, y0 = middle(from) + 0.018 - 0.004 * Math.abs(k - (feathers - 1) / 2);
    net([[0, 0.7], [0.5, 1], [0.85, 0.9], [1, 0.4]].map(([l, w]) => [-1, 1].map((e) => [l * tailed, w * e * fan])), ([l, w]) => point([x0 - l * c - w * s, y0 - 0.3 * l, l * s - w * c], PARTS.trunk, [0.2, 1, 0], coats.tail(), { look: 1, grows: [l / tailed, Math.sign(w), 0, 0] }));
  }

  // its neck, its head, and what hangs from that
  net(Array.from({ length: far ? 9 : 17 }, (_, i) => round(far ? 4 : 8).map(([c, s]) => [i / (far ? 8 : 16), c, s])), ([s, c, z]) => point([s, thick(s) * c, thick(s) * z], PARTS.neck, [0, c, z], coats.neck(s, c), { look: 3, grows: [s, c, z, 0] }));
  net(skull.map(([x, y, tall, broad_], i) => {
    const [a, b] = [skull[Math.max(0, i - 1)], skull[Math.min(skull.length - 1, i + 1)]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], steep = (b[2] - a[2]) / l;
    return round(far ? 5 : 10).map(([c, s]) => [x - t[1] * tall * c, y + t[0] * tall * c, broad_ * s, -t[1] * c / tall - t[0] * steep / tall, t[0] * c / tall - t[1] * steep / tall, s / broad_]);
  }), ([x, y, z, ...n]) => point([x, y, z], PARTS.head, n, coats.head({ x, y }), { look: 2 }));
  if (crest) for (const side of [-1, 1]) net([[0, 1], [0.4, 0.9], [0.8, 0.6], [1, 0.1]].map(([l, w]) => [-1, 1].map((e) => [l, w * e * 0.0035])), ([l, w]) => point([-0.022 - crest * l, 0.013 - 0.035 * l * l + w, side * (0.004 + 0.008 * l)], PARTS.head, [0, 0.4, side], BLACK));

  // two legs, and toes on them
  for (const side of [0, 1]) {
    net((far ? [0, 0.3, 0.7, 1, 1.0001, 1.3, 2] : [0, 0.2, 0.42, 0.7, 0.93, 1, 1.0001, 1.07, 1.3, 1.65, 1.92, 2]).map((s) => round(far ? 3 : 6).map(([c, z]) => [s, c, z])), ([s, c, z]) => point([s, shin(s) * c, shin(s) * z], PARTS.leg + side, [0, c, z], coats.leg(s)));
    const ways = [-0.55, 0, 0.55], tip = (a, l) => [l * Math.cos(a), 0, l * Math.sin(a)];
    for (const [a, l] of [...ways.map((a) => [a, toe]), ...(hind ? [[TAU / 2, hind]] : [])]) {
      net((far ? [0, 1] : [0, 0.5, 1]).map((s) => (far ? [-1, 1] : [-1, 0, 1]).map((e) => [s, e])), ([s, e]) => { const [x, , z] = tip(a, l * s), w = broad * (1 - 0.7 * s) * e; point([x - Math.sin(a) * w, (e ? -0.004 : 0.007 * (1 - s)), z + Math.cos(a) * w], PARTS.toes + side, [-Math.sin(a) * e, 1, Math.cos(a) * e], coats.toes); });
    }
    if (web && !far) for (const n of [0, 1]) net([[0, 0], [0.4, 0.4], [0.86, 0.86]].map((l) => [ways[n], ways[n + 1]].map((a, k) => tip(a, l[k] * toe))), (at) => point([at[0], -0.003, at[2]], PARTS.toes + side, [0, 1, 0], coats.toes));
  }

  // Two wings. `grows`: on which bone and how far out on it, which way it points when they are spread (radians from straight out, ahead), how long it is, how broad;
  // `folds`: where it begins when they are shut, ahead of the shoulder and down from the ridge, and by how much it points down. Those of a higher layer cover the others.
  const { hand, arm, half: broad_, cape: [plumes_, trails, down] } = wing, quarter = TAU / 4 * (high + wide) / 2;
  const edge = (o, back) => long * (0.1 - 0.17 * ((o - 0.6) / 0.6) ** 2 - back); // the front of a shut wing is round, and every row of feathers begins behind the one before it
  const fewer = far ? 2 : 1, feather = (side, layer, grows, long_, w, folds, colour) => net((far ? [[0, 1.4], [0.75, 1.9], [1, 0.9]] : [[0, 0.6], [0.4, 1], [0.8, 0.86], [1, 0.3]]).map(([s, k]) => [-1, 1].map((e) => [s, e, k * w])), ([s, e, thin]) => point([s, e, layer], PARTS.wing + side, [0.4 * e, 1, 0], colour, { look: 1, grows: [...grows, long_, thin], folds }));
  for (const side of [0, 1]) {
    for (let k = 0; k < 10; k += fewer) { const s = k / (11 - 2 * fewer); feather(side, 0, [2 + 0.12 + 0.88 * s, -1.42 + 1.3 * s ** 1.35], hand[0] + (hand[1] - hand[0]) * half(0.12 + 0.6 * s), broad_ * (1 - 0.25 * s), [long * (-0.34 - 0.09 * s), quarter * (1.12 - 0.12 * s), -0.2], coats.primaries(s)); }
    for (let k = 0; k < 13; k += fewer) { const s = k / 12; feather(side, 1, [2.05 - 1.75 * s, -1.5 - 0.1 * s], arm[1] + (arm[0] - arm[1]) * half(0.5 + 0.5 * s), broad_ * 1.12, [edge(1.14 - 0.86 * s, 0.24), quarter * (1.14 - 0.86 * s), -0.14 + 0.08 * s], coats.secondaries(s)); }
    for (let k = 0; k < 15; k += fewer) { const s = k / 14, q = 2.95 - 2.75 * s; feather(side, 2, [q, -1.46 + 0.7 * Math.max(0, q - 2)], 0.5 * arm[1], broad_ * 1.1, [edge(1.18 - 0.98 * s, 0.13), quarter * (1.18 - 0.98 * s), -0.12 + 0.08 * s], coats.greater(q)); }
    for (let k = 0; k < 13; k += fewer) { const s = k / 12, q = 2.7 - 2.6 * s; feather(side, 3, [q, -1.4 + 0.6 * Math.max(0, q - 2)], 0.3 * arm[1], broad_ * 1.2, [edge(1.12 - 0.94 * s, 0.055), quarter * (1.12 - 0.94 * s), -0.08 + 0.06 * s], coats.lesser(q, 3)); }
    if (!far) for (let k = 0; k < 9; k++) { const s = k / 8, q = 2.1 - 2 * s; feather(side, 4, [q, -1.2], 0.2 * arm[1], broad_ * 1.4, [edge(1.05 - 0.87 * s, 0), quarter * (1.05 - 0.87 * s), -0.05], coats.lesser(q, 4)); }
    for (let k = 0; k < plumes_; k += fewer) { const s = k / (plumes_ - 1); feather(side, 5, [0.05 + 0.4 * s, -1.62], trails, broad_ * 1.2, [long * (-0.02 - 0.09 * s), quarter * (0.02 + (down - 0.02) * s), -0.02], coats.cape(s)); }
  }

  const geometry = new InstancedBufferGeometry();
  for (const [name, list, size] of [['grid', grid, 4], ['normal', normal, 3], ['quill', quill, 4], ['shut', shut, 3], ['coat', coat, 4]]) geometry.setAttribute(name, new BufferAttribute(new Float32Array(list), size));
  geometry.setIndex(index);
  return geometry;
}

const moveGLSL = /* glsl */ `
attribute vec4 grid;     // which part of it, last. Of what is stiff: where on that, m; of a neck or a leg: how far along, and off its middle; of a feather: how far along, how far across, which layer
attribute vec4 quill;    // of a feather: on which bone, which way it points, how long it is, how broad
attribute vec3 shut;     // and where it lies on a wing that is shut
attribute vec4 place;    // where its hips are, and how large it is
attribute vec4 pose;     // which way it looks (cosine, sine), how far up its trunk points, how far it leans over
attribute vec4 bends;    // of its neck: how much the way it goes swings, over half a wave and over a whole one, up, and aside (see bend, below)
attribute vec4 look;     // how far up its bill points, and how far aside; how much sun it gets; which way its neck comes to its head
attribute vec4 beat;     // of its wings: phase, how far, how high it holds them, how far they are spread
attribute vec4 left;     // where its feet are, and how far its toes hang down
attribute vec4 right;
attribute vec4 fall;     // the plane its shadow falls on, y = x + y·X + z·Z, and how dark that is
attribute vec4 leaves;   // how much farther up its neck leaves its trunk than usual, and how far aside; how long it is; and the level of the water that mirrors it
uniform vec4 uTrunk, uSpine, uWingBones, uNape; // see KINDS
uniform vec3 uShins;
uniform float uPixel;
vec2 turned(vec2 p, float a) { vec2 z = psi(1., a); return vec2(z.x * p.x - z.y * p.y, z.y * p.x + z.x * p.y); }
/** Which way its neck goes, s of its length along: up and aside, both as cosine and sine. */
vec4 goes(float s) {
  vec2 h = psi(1., .5 * TAU * s), a = mix(vec2(uNape.z + pose.z + leaves.x, leaves.y), look.wy, s) + bends.xz * h.y + bends.yw * 2. * h.x * h.y;
  return vec4(psi(1., a.x), psi(1., a.y));
}
/** Where a point of it is now, which way it faces there, and how much of a pixel it covers. */
vec3 move(float away, out vec3 n, out float thin) {
  int part = int(grid.w + .5);
  float side = mod(grid.w, 2.) > .5 ? -1. : 1.;
  vec3 p = grid.xyz;
  bool stiff = true;                        // whether it turns with the trunk
  n = normal; thin = 1.;
  if (part == 1 || part == 3 || part == 4) { // never drawn thinner than a pixel, but paler
    float r = length(p.yz) + 1e-5, least = .55 * uPixel * away / place.w;
    thin = min(1., r / least); p.yz /= thin;
  }
  if (part == 1 || part == 2) {
    // step by step along it, to where this point is, or to the head
    float s = part == 1 ? p.x : 1.;
    vec3 at = vec3(turned(uNape.xy, pose.z), 0.);
    for (float k = .5; k < ${STEPS}.; k++) { if (k > s * ${STEPS}.) break; vec4 w = goes(k / ${STEPS}.); at += leaves.z / ${STEPS}. * vec3(w.x * w.z, w.y, w.x * w.w); }
    vec4 w = goes(s);
    if (part == 2) w.xy = psi(1., look.x);  // (its bill goes another way)
    vec3 f = vec3(w.x * w.z, w.y, w.x * w.w), z = vec3(-w.w, 0., w.z), up = cross(z, f);
    p = at + (part == 2 ? f * p.x : vec3(0.)) + up * p.y + z * p.z; n = (part == 2 ? f * n.x : vec3(0.)) + up * n.y + z * n.z;
    stiff = false;
  } else if (part > 2 && part < 7) {       // a leg gives way to behind
    vec4 foot = side < 0. ? left : right;
    vec3 h = vec3(0., 0., side * uShins.z), way = foot.xyz - h;
    float far = min(length(way), .9995 * (uShins.x + uShins.y)); way = normalize(way);
    float on = (uShins.x * uShins.x - uShins.y * uShins.y + far * far) / (2. * far), off = sqrt(max(0., uShins.x * uShins.x - on * on));
    vec3 e = h + far * way, j = h + on * way + off * normalize(vec3(way.y, -way.x, 0.));
    if (part < 5) {
      bool low = p.x > 1.;
      vec3 a = low ? j : h, b = low ? e : j, t = normalize(b - a), u = normalize(cross(vec3(0., 0., 1.), t)), z = cross(t, u);
      p = mix(a, b, low ? p.x - 1. : p.x) + u * p.y + z * p.z; n = u * n.y + z * n.z;
    } else {
      p = e + vec3(turned(p.xy, -foot.w), p.z); n = vec3(turned(n.xy, -foot.w), n.z);
    }
    stiff = false;
  } else if (part > 6) {                    // a wing: spread and shut, or on its way from one to the other
    float s = p.x, gives = max(0., -psi(1., beat.x).y) * smoothstep(.1, .5, beat.y);
    vec3 bones = vec3(-.42, .34, -.2) + gives * vec3(-.22, .3, -.42); // on its way up it folds a little
    vec2 root = min(quill.x, 1.) * uWingBones.x * psi(1., bones.x) + clamp(quill.x - 1., 0., 1.) * uWingBones.y * psi(1., bones.y) + clamp(quill.x - 2., 0., 1.) * uWingBones.z * psi(1., bones.z);
    vec2 dir = psi(1., quill.y + step(2., quill.x) * (bones.z + .2)), perp = vec2(-dir.y, dir.x), q = root + quill.z * s * dir + quill.w * p.y * perp;
    float r = max(0., q.x), turn = beat.z + psi(beat.y, beat.x - 1.1 * r / (uWingBones.x + uWingBones.y + 2.5 * uWingBones.z)).x, push = psi(beat.y, beat.x - .8).y * s * s * quill.z; // the air bends each feather
    vec2 w = psi(1., turn);
    vec3 open = vec3(uSpine.z + q.y, uSpine.w + w.y * r + .003 * p.z + .22 * push + .12 * q.y * beat.y, side * (uWingBones.w + w.x * r));
    vec3 faces = vec3(0., w.x, -side * w.y) + n.x * vec3(perp.y, w.y * perp.x, side * w.x * perp.x);
    float x = uSpine.z + shut.x - quill.z * s * psi(1., shut.z).x, o = (shut.y + quill.z * s * psi(1., shut.z).y + quill.w * p.y) / (.5 * (uTrunk.z + uTrunk.w)); // (each lies flat where it begins, under the one in front)
    float t = clamp((x - uTrunk.x) / (uTrunk.y - uTrunk.x), 0., 1.), g = max(.17, pow(max(1e-4, psi(1., .5 * TAU * pow(t, ${KAPPA[0].toFixed(3)})).y), ${KAPPA[1].toFixed(3)})), lift = (.004 + .0026 * p.z) * smoothstep(-.2, .4, s);
    vec2 a = psi(1., o);
    vec3 closed = vec3(x, uSpine.x + uSpine.y * x + (uTrunk.z * g + lift) * a.x, side * (uTrunk.w * g + lift) * a.y);
    p = mix(closed, open, beat.w);
    n = mix(vec3(.25 * s - .1, a.x - .5 * n.x * a.y, side * (a.y + .5 * n.x * a.x)), faces, beat.w);
  }
  if (stiff) { p.xy = turned(p.xy, pose.z); n.xy = turned(n.xy, pose.z); }
  p.yz = turned(p.yz, pose.w); n.yz = turned(n.yz, pose.w);
  p.xz = p.xz * pose.x + vec2(-p.z, p.x) * pose.y;
  n.xz = n.xz * pose.x + vec2(-n.z, n.x) * pose.y;
  return place.xyz + p * place.w * uPsi;
}
// for its shadow: where it stands, the plane that falls on, and how much sun it gets
vec3 stands() { return place.xyz; }
vec4 falls() { return fall; }
float suns() { return look.z; }
`;

const measures = ({ trunk: [from, to, high, wide, lies, slopes], nape, legs: [above, below, apart], wing: { at, out, bones } }) => ({
  uTrunk: { value: [from, to, high, wide] }, uSpine: { value: [lies, slopes, ...at] }, uWingBones: { value: [...bones, out] }, uNape: { value: [...nape, 0] }, uShins: { value: [above, below, apart] },
});

const plumes = (kind) => new ShaderMaterial({
  uniforms: { ...shared, ...measures(kind), uGaze: { value: kind.gaze }, uIris: { value: kind.iris }, uLining: { value: kind.coats.lining }, uStreaks: { value: kind.crest ? 1 : 0 } },
  side: DoubleSide, alphaToCoverage: true,
  vertexShader: /* glsl */ `
    ${psiGLSL}${hazeGLSL}${moveGLSL}
    uniform vec3 uEye;
    attribute vec4 coat;     // its colour, and what is on it: 1 a feather, 2 an eye, 3 a neck
    uniform float uMirror;
    varying vec3 vPos, vNormal, vAt;
    varying vec4 vCoat, vHaze;
    varying vec3 vSpot;      // how much sun it gets, how much light gets through it, how much of a pixel it covers
    void main() {
      float thin;
      vPos = move(length(place.xyz - uEye), vNormal, thin); vCoat = coat;
      vAt = coat.w < 1.5 ? (grid.w > 6.5 ? grid.xyz : vec3(quill.xy, 9.)) : coat.w < 2.5 ? grid.xyz : quill.xyz;
      vSpot = vec3(look.z, grid.w > 6.5 ? beat.w : 0., thin); vHaze = haze(vPos - uEye, 1.);
      vec3 at = vPos;
      if (uMirror < 0.) at.y = 2. * leaves.w - at.y;
      gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
    }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}${lightGLSL}${airGLSL}
    uniform vec3 uLamp, uEye, uIris, uLining;
    uniform vec4 uGaze;
    uniform float uBeam, uMirror, uStreaks;
    ${shedGLSL}${pastGLSL}
    varying vec3 vPos, vNormal, vAt, vSpot;
    varying vec4 vCoat, vHaze;
    void main() {
      vec3 n = normalize(vNormal), v = normalize(vPos - uEye), coat = vCoat.rgb;
      if (vCoat.w > .5 && vCoat.w < 1.5) {   // of a feather you see one side or the other, and from below the short ones that line the wing
        if (dot(n, v) > 0.) { n = -n; coat = mix(coat, uLining * uPsi, vSpot.y * step(vAt.z, 6.) * max(step(1.5, vAt.z), smoothstep(.62, .5, vAt.x))); }
      }
      float facing = dot(n, uLamp), direct = max(0., facing) * vSpot.x, under = .5 - .5 * n.y;
      if (direct * uBeam > .0005) direct *= past(vPos);
      if (vCoat.w > 2.5) {        // rows of streaks down the front of a neck
        float gap = fwidth(vAt.x) * 22., front = smoothstep(-.55, -.8, vAt.y) * smoothstep(.16, .34, abs(vAt.z)) * uStreaks;
        coat *= 1. - .85 * front * smoothstep(-.1, .5, cos(TAU * (22. * vAt.x + .25 * sign(vAt.z)))) * smoothstep(.6, .2, gap) - .3 * front * smoothstep(.2, .6, gap);
      } else if (vCoat.w > 1.5) { // an eye
        float eye = distance(vAt.xy, uGaze.xy), gap = fwidth(eye) + 1e-5, there = step(uGaze.z, abs(vAt.z));
        coat = mix(coat, uIris * uPsi, smoothstep(uGaze.w + gap, uGaze.w - gap, eye) * there);
        coat *= 1. - .96 * smoothstep(.52 * uGaze.w + gap, .52 * uGaze.w - gap, eye) * there;
      } else if (vCoat.w > .5) {  // a feather: its shaft, its barbs, and the shade of the one that covers its edge
        float across = abs(vAt.y), gap = fwidth(vAt.y), fine = smoothstep(.5, .12, gap), barbs = 34. * vAt.x + 9. * across;
        coat *= 1. + fine * (.1 * smoothstep(.12, .0, across) - .24 * smoothstep(.55, 1., across) + .05 * cos(TAU * barbs) * smoothstep(.5, .15, fwidth(barbs)));
      }
      vec3 light = coat * (uFill * (.64 - .3 * under) + uBeam * (.95 * direct + vSpot.x * (.18 * under * max(0., uLamp.y) + .4 * vSpot.y * max(0., -facing))));
      float dusk = smoothstep(.75, .25, uFill);
      if (dusk > 0.) light += coat * (8. * dusk * shed(vPos, n) + 1.6 * torch(vPos, n));
      gl_FragColor = vec4(encode(mix(vHaze.rgb, light, vHaze.a)) + dither(gl_FragCoord.xy), uMirror < 0. ? 1. : vSpot.z);
    }`,
});

/**
 * The shadow of an animal is the animal, moved along the beam until it meets the plane, and then on to where the land really is. `move`: what
 * moves its points, and tells where it stands, on which plane its shadow falls, and how much sun it gets.
 */
export const fallen = (move, uniforms) => new ShaderMaterial({
  uniforms,
  side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8,
  vertexShader: /* glsl */ `
    ${psiGLSL}${hazeGLSL}${land.glsl}
    uniform vec3 uEye, uLamp;
    ${move}
    varying vec3 vPos;
    varying vec2 vSlope, vDark;
    varying vec4 vHaze;
    void main() {
      float thin;
      vec4 fall_ = falls();
      vec3 n, p = move(length(stands() - uEye), n, thin), ground = fall_.xyz;   // how high it is under you, and its slope
      vec2 q = p.xz, was;
      float s = max(0., p.y - ground.x - dot(ground.yz, q)) / max(.03, uLamp.y - dot(ground.yz, uLamp.xz));
      q -= s * uLamp.xz;
      if (fall_.w > .01 && dot(q, q) < 900.) for (int i = 0; i < 2; i++) {
        ground = land(q, vec2(0.), vec2(0.)).xyz; was = q;
        s = max(0., s + (p.y - s * uLamp.y - ground.x) / max(.03, uLamp.y - dot(ground.yz, uLamp.xz)));
        q = p.xz - s * uLamp.xz; ground.x -= dot(ground.yz, was);
      }
      vPos = vec3(q.x, ground.x + dot(ground.yz, q) + .003, q.y);
      vSlope = ground.yz;
      vDark = vec2(.82 * abs(fall_.w) * thin, suns()); vHaze = haze(vPos - uEye, 1.);
      gl_Position = abs(fall_.w) > .01 ? projectionMatrix * viewMatrix * vec4(vPos, 1.) : vec4(0., 0., -9., 1.);
    }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}${lightGLSL}${airGLSL}
    uniform vec3 uEye, uLamp;
    uniform float uBeam, uTide;
    ${shadedGLSL}
    varying vec3 vPos;
    varying vec2 vSlope, vDark;
    varying vec4 vHaze;
    void main() {
      vec3 v = normalize(vPos - uEye);
      float wet;
      vec3 light = shaded(vPos, vSlope, (1. - vDark.x) * vDark.y, wet);
      light = mix(light, air(normalize(vec3(v.x, abs(v.y), v.z))), .5 * wet * fresnel(v.y, 1.33));  // wet ground shines
      gl_FragColor = vec4(encode(mix(vHaze.rgb, light, vHaze.a)) + dither(gl_FragCoord.xy), 1.);
    }`,
});

// A neck meanders as a river does: which way it goes swings like a wave along its length. From how it leaves the trunk to how it comes to the head
// that way turns evenly, and to this come half a wave and a whole one, up as well as aside. How strong these four are, and by how much the neck
// gives in length, comes out of two wishes: it has to end where the head is, and it bends as little as it can.
const WEIGHS = [1, 4, 1, 4, 300]; // what each of the five costs
const HALF = Array.from({ length: STEPS }, (_, n) => { const s = (n + 0.5) / STEPS; return [s, Math.sin(TAU / 2 * s), Math.sin(TAU * s)]; });
/**
 * A few steps nearer to that, from the `waves` it has (they change in place): [half and whole, up; half and whole, aside; how much longer, ln]. `way`: from where to
 * where it goes, in lengths of it; `up`, `aside`: which way it goes at either end. Tells how far from the head it still ends, in lengths.
 */
export function bend(waves, [dx, dy, dz], up, aside, steps = 2) {
  const [p, q, r] = [new Float64Array(5), new Float64Array(5), new Float64Array(5)];
  let off = 0;
  for (let k = 0; k <= steps; k++) {
    const piece = Math.exp(waves[4]) / STEPS;
    let x = 0, y = 0, z = 0;
    p.fill(0); q.fill(0); r.fill(0);    // by how much its end moves with each of them: ahead, up and aside
    for (const [s, half_, whole] of HALF) {
      const a = up[0] + (up[1] - up[0]) * s + waves[0] * half_ + waves[1] * whole, b = aside[0] + (aside[1] - aside[0]) * s + waves[2] * half_ + waves[3] * whole;
      const ca = piece * Math.cos(a), sa = piece * Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
      x += ca * cb; y += sa; z += ca * sb;
      p[0] -= half_ * sa * cb; p[1] -= whole * sa * cb; q[0] += half_ * ca; q[1] += whole * ca; r[0] -= half_ * sa * sb; r[1] -= whole * sa * sb;
      p[2] -= half_ * ca * sb; p[3] -= whole * ca * sb; r[2] += half_ * ca * cb; r[3] += whole * ca * cb;
    }
    p[4] = x; q[4] = y; r[4] = z;
    off = Math.hypot(x - dx, y - dy, z - dz);
    if (k === steps) break;
    // the least of them that would end there if all went on evenly, and how to get there from where it is: something between the two
    const dot = (u, v) => { let sum = 0; for (let n = 0; n < 5; n++) sum += u[n] * v[n] / WEIGHS[n]; return sum; }, times = (u) => { let sum = 0; for (let n = 0; n < 5; n++) sum += u[n] * waves[n]; return sum; };
    const a = dot(p, p) + 1e-6, b = dot(p, q), c = dot(p, r), d = dot(q, q) + 1e-6, e = dot(q, r), f = dot(r, r) + 1e-6, A = d * f - e * e, B = c * e - b * f, C = b * e - c * d, whole = a * A + b * B + c * C;
    const l = dx - x + 0.6 * times(p), m = dy - y + 0.6 * times(q), n = dz - z + 0.6 * times(r);
    const u = (A * l + B * m + C * n) / whole, v = (B * l + (a * f - c * c) * m + (b * c - a * e) * n) / whole, w = (C * l + (b * c - a * e) * m + (a * d - b * b) * n) / whole;
    let most = 0;
    const steps_ = WEIGHS.map((weighs, i) => { const by = (p[i] * u + q[i] * v + r[i] * w) / weighs - 0.6 * waves[i]; most = Math.max(most, Math.abs(by)); return by; });
    for (let i = 0; i < 5; i++) waves[i] += steps_[i] * Math.min(1, 0.5 / most);
  }
  return off;
}
/** The waves of the neck of one that holds itself like this (see `put`), solved anew, or nearer to it from those it has: they change in place. */
export function fold(name, { head, pitch = 0, comes = 1.4, turn = 0, leaves = [0, 0], hides = 0 }, waves = []) {
  const { nape: [x, y, away], neck: [long] } = KINDS[name], c = Math.cos(pitch), s = Math.sin(pitch), fresh = !waves.length;
  const way = [head[0] - x * c + y * s, head[1] - x * s - y * c, head[2]], shows = long * (1 - hides), reach = Math.min(1, 0.985 * shows / Math.hypot(...way)) / shows;
  if (fresh) waves.push(0, -0.6, 0.5 * turn, 0, 0); // most leave the trunk ahead, and turn back up
  bend(waves, way.map((v) => v * reach), [away + pitch + leaves[0], comes], [leaves[1], turn], fresh ? 40 : 2);
  return waves;
}

/** Up to `most` birds of a kind. put() adds one to what is drawn next: with all its feathers if it is near you, and there are not too many of those. */
export function makeStilts(name, most) {
  const kind = KINDS[name], { neck: [long] } = kind, mesh = new Group();
  const [near, far, dark] = [[false, Math.min(most, NEARS), plumes(kind)], [true, most, null], [true, most, fallen(moveGLSL, { ...shared, ...measures(kind) })]].map(([few, room, material], n, all) => {
    const geometry = shape(kind, few), slots = makeSlots(geometry, room, { place: 4, pose: 4, bends: 4, look: 4, beat: 4, left: 4, right: 4, fall: 4, leaves: 4 }), one = new Mesh(geometry, material ?? all[0][2]);
    one.frustumCulled = one.matrixAutoUpdate = false;
    if (n < 2) mesh.add(one);
    return { mesh: one, geometry, slots, room, count: 0 };
  });
  mesh.matrixAutoUpdate = false;
  return {
    mesh, darkness: dark.mesh, kind,
    clear() { near.count = far.count = dark.count = 0; },
    /**
     * `at`: its hips. `way`, `pitch`, `roll`: how it lies. `head`: where that is, from the hips; `bill`: how far up it points; `turn`: how far aside; `comes`: which way
     * the neck comes to it, radians up; `leaves`: how much farther up than usual, and how far aside, it leaves the trunk; `hides`: how much of it its plumage hides; or
     * `neck`: the waves of that, if they are known (see `fold`). `phase`, `swing`, `hold`, `spread`: its wings. `left`, `right`: its feet, from the hips, and how far the toes hang.
     */
    put({ at, size = 1, way, pitch = 0, roll = 0, head, bill = 0, turn = 0, comes = 1.4, leaves = [0, 0], hides = 0, neck = fold(name, { head, pitch, comes, turn, leaves, hides }), phase = 0, swing = 0, hold = 0, spread = 0, left, right, sun = 1, fall = [0, 0, 0, 0], level = 0 }) {
      const eye = shared.uEye.value, off = Math.hypot(at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]), [high, gx, gz, gloom, rock] = fall;
      for (const flock of [off / lens.power < NEAR && near.count < near.room ? near : far, gloom > 0.01 ? dark : null]) {
        if (!flock || flock.count >= flock.room) continue;
        const n = flock.count++, { slots } = flock;
        slots.place.setXYZW(n, ...at, size);
        slots.pose.setXYZW(n, Math.cos(way), Math.sin(way), pitch, roll);
        slots.bends.setXYZW(n, neck[0], neck[1], neck[2], neck[3]);
        slots.look.setXYZW(n, bill, turn, sun, comes);
        slots.beat.setXYZW(n, phase % TAU, swing, hold, spread);
        slots.left.setXYZW(n, ...left);
        slots.right.setXYZW(n, ...right);
        slots.fall.setXYZW(n, high, gx, gz, rock ? -gloom : gloom);
        slots.leaves.setXYZW(n, ...leaves, long * (1 - hides) * Math.exp(neck[4]), level);
      }
    },
    done() {
      for (const { mesh: one, geometry, slots, count } of [near, far, dark]) {
        geometry.instanceCount = count;
        one.visible = count > 0;
        if (count) send(slots, count);
      }
    },
  };
}
