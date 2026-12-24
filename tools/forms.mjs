// Writes src/forms.js: every solid thing in the app, as wave amplitudes.
//
// A thing is a few skins. A skin is a sheet bent into shape by standing waves,
//
//     S(u, v) = Σ A · cos(n u) · cos(m v)       (sin m v as well; and sin n u where u is a loop)
//
// with one such sum each for x, y and z. The outlines below stay here: the app gets amplitudes.
// Run `npm run spectra` after a change. Lengths are millimetres.
import { writeFileSync } from 'node:fs';
import { LETTERS } from './letters.mjs';
import { arc, box, even, ring, SAMPLES } from './series.mjs';

const { PI, cos, sin, min, max, abs, sqrt, hypot } = Math;
const S = Array.from({ length: SAMPLES }, (_, i) => (i + 0.5) / SAMPLES);
/** Repeatable scatter in 0..1, as in src/psi.js. */
const scatter = (n) => { const s = sin(n * 12.9898 + 4.1414) * 43758.5453; return s - Math.floor(s); };
const sample = (f) => (typeof f === 'function' ? S.map(f) : S.map(() => f));
const ramp = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

class Skin {
  /** n waves along u; a mesh of u × v; what it is made of and covered with. */
  constructor({ loop = false, n = 24, u = 48, v = 16, metal = 'brass', coat = 'bare' }) {
    Object.assign(this, { loop, n, u, v, metal, coat, modes: new Map() });
  }

  /** Adds f(u) · cos(m v), or f(u) · sin(|m| v) for negative m, to one coordinate. */
  add(axis, m, f, scale = 1) {
    if (!this.modes.has(m)) this.modes.set(m, [0, 1, 2].map(() => new Array(this.n).fill(0)));
    const into = this.modes.get(m)[axis];
    const waves = (this.loop ? ring : box)(f, this.n).map((a, i) => {
      const n = this.loop ? (i + 1) >> 1 : i, x = PI * n / (this.loop ? this.n / 2 + 1 : this.n + 1);
      return n ? a * sin(x) / x : a; // tapered, or sharp edges would ring
    });
    if (!this.loop) { // hold both ends where they belong, or poles would gape; felt only there
      const at = (sign) => waves.reduce((sum, a, n) => sum + a * sign ** n, 0);
      const narrow = waves.map((_, n) => (n ? 1 : 0.5) * (1 - n / this.n)), whole = narrow.reduce((a, b) => a + b);
      const d0 = f[0] - at(1), d1 = f.at(-1) - at(-1);
      narrow.forEach((w, n) => { waves[n] += w / whole * (d0 + d1 * (-1) ** n); });
    }
    waves.forEach((a, i) => { into[i] += scale * a; });
    return this;
  }

  /** Swells by f(u) · cos(q v + phase), away from the x axis. */
  swell(q, f, phase = 0) {
    const c = cos(phase) / 2, s = sin(phase) / 2, g = sample(f);
    this.add(1, q + 1, g, c).add(1, -(q + 1), g, -s).add(2, -(q + 1), g, c).add(2, q + 1, g, s);
    if (q === 1) return this.add(1, 0, g, c).add(2, 0, g, -s);
    return this.add(1, q - 1, g, c).add(1, -(q - 1), g, -s).add(2, -(q - 1), g, -c).add(2, q - 1, g, -s);
  }

  /** Shifts one coordinate by f(u) · cos(q v + phase). */
  shift(axis, q, f, phase = 0) {
    const g = sample(f);
    this.add(axis, q, g, cos(phase));
    return q ? this.add(axis, -q, g, -sin(phase)) : this;
  }

  /** Dents: a few long waves in each direction with scattered amplitudes. */
  crumple(axis, depth, { waves = 5, rounds = 4, seed = 1, only = () => 1 } = {}) {
    for (let q = 0; q <= rounds; q++) for (let n = 1; n <= waves; n++) {
      const a = depth * (scatter(seed + 7.7 * q + 3.1 * n) - 0.5) * 2 / sqrt(1 + 0.25 * (n * n + q * q));
      const f = (s) => a * only(s) * cos(n * PI * s), phase = 6.28 * scatter(seed + q * 1.3 + n * 9.1);
      if (axis === 'out') { if (q) this.swell(q, f, phase); } else this.shift(axis, q, f, axis === 2 && !q ? 0 : phase);
    }
    return this;
  }

  /** Turned about an axis (0 x, 1 y, 2 z) by some degrees, then moved. */
  placed(axis, degrees, by = [0, 0, 0]) {
    const c = cos(degrees * PI / 180), s = sin(degrees * PI / 180), [p, q] = [(axis + 1) % 3, (axis + 2) % 3];
    for (const rows of this.modes.values()) for (let i = 0; i < this.n; i++) {
      const [a, b] = [rows[p][i], rows[q][i]];
      rows[p][i] = a * c - b * s;
      rows[q][i] = a * s + b * c;
    }
    if (!this.modes.has(0)) this.modes.set(0, [0, 1, 2].map(() => new Array(this.n).fill(0)));
    by.forEach((d, i) => { this.modes.get(0)[i][0] += d; });
    return this;
  }

  toJSON() {
    const waves = [];
    for (const [m, rows] of this.modes) rows.forEach((a, axis) => {
      const kept = a.map((v) => +(abs(v) < 0.004 ? 0 : v.toPrecision(3)));
      while (kept.length && !kept.at(-1)) kept.pop();
      if (kept.length) waves.push([axis, m, ...kept]);
    });
    return [+this.loop, this.u, this.v, this.metal, this.coat, waves];
  }
}

/** A round thing: the profile [x, radius]… spun about the x axis. */
function turned(profile, skin = {}) {
  const made = new Skin({ v: 32, ...skin }), at = even(profile);
  made.profile = at;
  const r = at.map((p) => p[1]);
  return made.add(0, 0, at.map((p) => p[0])).add(1, 1, r).add(2, -1, r);
}

/** Something drawn out along a path: `wide` across it towards `up`, `thin` the other way. */
function drawn(path, { up = [0, 0, 1], wide, thin = wide, corner = 0, ...skin }) {
  const made = new Skin(skin), P = even(path.map(([x, y, z = 0]) => [x, y, z]), SAMPLES, made.loop);
  const frame = P.map((_, i) => {
    const wrap = (j) => P[made.loop ? (j + SAMPLES) % SAMPLES : min(SAMPLES - 1, max(0, j))];
    const unit = (a) => { const l = hypot(...a); return a.map((v) => v / l); };
    const T = unit(wrap(i + 2).map((v, c) => v - wrap(i - 2)[c]));
    const along = up.reduce((sum, v, c) => sum + v * T[c], 0);
    const B = unit(up.map((v, c) => v - along * T[c]));
    return [B[1] * T[2] - B[2] * T[1], B[2] * T[0] - B[0] * T[2], B[0] * T[1] - B[1] * T[0], ...B];
  });
  const a = sample(thin), b = sample(wide), fit = 1 / (1 + corner);
  for (const c of [0, 1, 2]) {
    const across = frame.map((f, i) => f[c] * a[i]), upward = frame.map((f, i) => f[c + 3] * b[i]);
    made.add(c, 0, P.map((p) => p[c])).add(c, 1, across, fit).add(c, -1, upward, fit);
    if (corner) made.add(c, 3, across, corner * fit).add(c, -3, upward, -corner * fit);
  }
  return made;
}

/** Half-thickness r that rounds off to nothing over the first and last share e of the length. */
const blunt = (r, e = 0.03, f = e) => (s) => {
  const end = min(1, s / e, (1 - s) / f);
  return (typeof r === 'function' ? r(s) : r) * sqrt(max(0, 1 - (1 - end) ** 2));
};
const circle = (r, x = 0, y = 0, ry = r) => arc(x, y, r, ry, 0, 360, 96);
const line = (...points) => points;

/** Raises the front of a turned disc by height(right, up), in mm. */
function emboss(skin, height, rounds = 16) {
  const M = 128, angles = Array.from({ length: M }, (_, j) => 2 * PI * j / M);
  const rows = skin.profile.map(([x, r], i) =>
    angles.map((v) => (i < SAMPLES * 0.46 && x > 0 ? height(-r * sin(v), r * cos(v)) : 0)));
  for (let q = 0; q <= rounds; q++) for (const m of q ? [q, -q] : [0]) {
    const wave = angles.map((v) => (m < 0 ? sin(q * v) : cos(q * v)));
    skin.add(0, m, rows.map((row) => row.reduce((sum, h, j) => sum + h * wave[j], 0) * (q ? 2 : 1) / M));
  }
  return skin;
}
/** Height map of a drawing in strokes [[x, y]…], `w` mm wide. */
const strokes = (lines, w, h) => {
  const segments = lines.flatMap((points) => points.slice(1).map((p, i) => [points[i], p]));
  return (x, y) => {
    let d = Infinity;
    for (const [[ax, ay], [bx, by]] of segments) {
      const t = min(1, max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)));
      d = min(d, hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)));
    }
    return h * (1 - ramp(w * 0.35, w * 0.75, d));
  };
};
/** A coin blank: faces a little lower than the rim. */
const disc = (R, t, skin, rim = 1.1, low = 0.25) => turned([
  [t / 2 - low, 0], [t / 2 - low, R - rim - 0.3], [t / 2, R - rim], [t / 2, R - 0.25], [t / 2 - 0.25, R],
  [-t / 2 + 0.25, R], [-t / 2, R - 0.25], [-t / 2, R - rim], [low - t / 2, R - rim - 0.3], [low - t / 2, 0],
], { n: 40, u: 80, v: 96, ...skin });

const things = {
  // ---------------------------------------------------------------- what the beach is full of
  'ring pull': [
    drawn(circle(10.5, -11, 0, 9.4), { loop: true, wide: 0.5, thin: 2.2, metal: 'aluminium', coat: 'dull' }),
    drawn(line([-2, 0, 0], [6, 0, 0.3], [13, 0, 1.6], [19, 0, 5.4], [21.5, 0, 11], [19, 0, 16.5], [13.5, 0, 18.5], [8.5, 0, 16.5]),
      { up: [0, 1, 0], wide: blunt((s) => 3.4 + 4.6 * ramp(0.1, 0.4, s), 0.02, 0.22), thin: blunt(0.4, 0.02), metal: 'aluminium', coat: 'dull', u: 40 }),
  ],
  'can tab': [
    drawn([...arc(-5, 0, 7.4, 7, 90, 270, 24), ...arc(5.4, 0, 7, 7, -90, 90, 24), [-5, 7]], { loop: true, n: 33, wide: 0.9, thin: 1.6, metal: 'aluminium', coat: 'dull', u: 64 }),
    drawn(line([-12, 0], [0.4, 0]), { wide: blunt(0.4, 0.06), thin: blunt(6.6, 0.45, 0.08), metal: 'aluminium', coat: 'dull', v: 32 }),
    drawn(circle(2.3, -5.4), { loop: true, wide: 0.6, thin: 0.7, metal: 'aluminium', coat: 'dull', u: 24, v: 8 }).placed(0, 0, [0, 0, 0.6]),
  ],
  'crown cap': [
    turned([[0, 0], [-0.2, 8], [-0.4, 11.6], [0, 12.9], [1.2, 13.7], [6.2, 15.9], [6.5, 15.6], [1.7, 13], [0.7, 12], [0.5, 0]],
      { n: 32, u: 56, v: 168, metal: 'iron', coat: 'rusty' }).swell(21, (s) => {
      const x = s < 0.5 ? ramp(0.36, 0.53, s) : ramp(0.7, 0.54, s);
      return 0.8 * x;
    }).crumple(0, 1, { waves: 2, rounds: 2, seed: 14 }),
  ],
  'scrap of foil': [
    drawn(line([-21, 0], [22, 0]), { wide: 0.12, thin: blunt((s) => 15 + 3 * sin(9 * s) + 2 * sin(23 * s), 0.05), corner: 0.12, u: 64, v: 56, metal: 'aluminium', coat: 'bare' })
      .crumple(2, 3.4, { waves: 11, rounds: 9, seed: 17 }).crumple(0, 2.4, { waves: 6, rounds: 6, seed: 8 }).crumple(1, 2, { waves: 6, rounds: 6, seed: 29 }),
  ],
  'nail': [
    drawn([[-33, 0.6], [-20, 0.2], [-5, 0], [8, 0.8], [18, 3], [27, 7]], {
      wide: (s) => 2 * min(1, 0.12 + s / 0.12) + 0.25 * sin(31 * s) + 0.2 * sin(57 * s), n: 32, u: 72, v: 14, metal: 'iron', coat: 'rust' }),
    turned([[1, 0], [0.9, 3.4], [0.2, 4.6], [-0.7, 4.3], [-1, 0]], { u: 20, v: 24, metal: 'iron', coat: 'rust' })
      .crumple('out', 0.6, { waves: 2, rounds: 3, seed: 4 }).placed(2, 24, [27, 7, 0]),
  ],
  'crushed can': [
    turned([[33, 0], [33, 25], [36, 26], [37, 27.5], [36, 28.5], [30, 33], [17, 33], [9, 27], [3, 21], [-4, 23], [-11, 29], [-18, 33], [-30, 33], [-35, 29], [-36, 26], [-32, 23], [-30, 0]],
      { n: 48, u: 100, v: 72, metal: 'aluminium', coat: 'faded red' })
      .swell(3, (s) => 6 * ramp(0.38, 0.5, s) * ramp(0.62, 0.52, s), 1).swell(5, (s) => 5 * ramp(0.36, 0.46, s) * ramp(0.64, 0.54, s) * cos(20 * s)).swell(1, (s) => 7 * ramp(0.4, 0.52, s))
      .crumple('out', 3, { waves: 9, rounds: 6, seed: 12, only: (s) => ramp(0.3, 0.42, s) * ramp(0.68, 0.58, s) }),
    drawn(circle(8.4, 0, 0, 5.4), { loop: true, wide: 0.7, thin: 1.7, metal: 'aluminium', coat: 'dull', u: 32, v: 8 }).placed(1, 90, [33.8, 4, 4]),
  ],
  'hairgrip': [
    drawn([[-27, 3.4], [-24, 1.7], [-15, 1.3], [24, 1.2], ...arc(24.5, -0.2, 1.7, 1.4, 90, -90, 12),
      ...Array.from({ length: 40 }, (_, i) => [22 - i * 1.05, -1.5 - 1.1 * (1 - cos(i * 2 * PI / 13))]), [-21, -1.6], [-26, -3]],
    { wide: blunt(0.95, 0.012), thin: blunt(0.42, 0.012), n: 64, u: 120, v: 10, metal: 'iron', coat: 'rusty' }),
  ],
  'twist of wire': [
    drawn(Array.from({ length: 90 }, (_, i) => {
      const t = i / 89;
      return [36 * t - 18 + 5 * sin(17 * t), 9 * sin(11 * t + 1) + 3 * sin(23 * t), 8 * cos(9 * t) - 4 * sin(19 * t)];
    }), { wide: blunt(0.95, 0.01), n: 40, u: 120, v: 10, metal: 'copper', coat: 'verdigris' }),
  ],
  'tent peg': [
    drawn([[-88, 0], [66, 0], [72, 1.5], ...arc(73, 11, 9.5, 9.5, -90, 110, 20)],
      { wide: blunt((s) => 2.7 * min(1, 0.25 + s * 14), 0.01), n: 32, u: 80, v: 12, metal: 'iron', coat: 'rusty' }),
  ],
  'old battery': [
    turned([[23.6, 0], [23.6, 5.6], [22.6, 7.1], [21, 7.3], [-21, 7.3], [-22.6, 7.1], [-23.6, 5.6], [-23.6, 0]],
      { n: 40, u: 48, metal: 'iron', coat: 'label' }).crumple('out', 0.5, { waves: 4, rounds: 3, seed: 4 }),
    turned([[25.2, 0], [25.2, 2.3], [24.7, 2.7], [23.2, 2.8], [23.2, 0]], { u: 12, v: 20, metal: 'iron', coat: 'rusty' }),
  ],
  'fishing weight': [
    turned([[15, 0], [14, 1.7], [9, 2.8], [2, 5.6], [-6, 8], [-11, 7.8], [-14.5, 5], [-15.5, 0]], { metal: 'lead', coat: 'chalky' })
      .crumple('out', 0.5, { waves: 4, rounds: 3, seed: 2 }),
    drawn(circle(2.5, 16.5), { loop: true, wide: 0.6, metal: 'iron', coat: 'rusty', u: 24, v: 8 }),
  ],
  'fish hook': [
    drawn([...arc(-21.5, 0, 2.2, 2.2, 10, 350, 24), [-14, 0], [10, 0], ...arc(10, -8, 8, 8, 88, -88, 24), [2, -16.6], [-3, -17.4]],
      { wide: blunt((s) => 0.95 * (1 - 0.75 * ramp(0.86, 1, s)), 0.01), n: 48, u: 100, v: 10, metal: 'iron', coat: 'rust' }),
    drawn(line([-2.4, -17.2], [2.6, -13.6]), { wide: blunt((s) => 0.75 * (1 - 0.8 * s), 0.1), u: 10, v: 8, metal: 'iron', coat: 'rust' }),
  ],
  'screw cap': [
    turned([[9, 0], [9, 12.4], [8, 13.7], [-6, 14.1], [-6.6, 14.6], [-9, 14.6], [-9, 13.8], [7, 13.1], [8.2, 11.8], [8.2, 0]],
      { n: 32, u: 60, v: 160, metal: 'aluminium', coat: 'faded gold' })
      .swell(36, (s) => 0.42 * ramp(0.24, 0.28, s) * ramp(0.42, 0.38, s)).crumple('out', 0.5, { waves: 2, rounds: 2, seed: 9 }),
  ],

  // ---------------------------------------------------------------- what you would pocket
  'coin': [
    emboss(disc(11.8, 1.9, { metal: 'copper', coat: 'brown' }), ((five) => (x, y) => five(x, y)
      + 0.32 * ramp(8.6, 9, hypot(x, y)) * ramp(10, 9.6, hypot(x, y)) * (0.5 + 0.5 * cos(16 * Math.atan2(y, x))))(
      strokes(LETTERS[5].slice(1).map((s) => s.map(([x, y]) => [(x - 0.42) * 7.2, (y - 0.7) * 7.2])), 1.9, 0.75))),
  ],
  'nickel coin': [
    emboss(disc(12.4, 1.9, { metal: 'nickel', coat: 'worn' }), (x, y) => {
      const r = hypot(x, y) / 9.4, a = Math.atan2(y, x); // a drumhead's standing wave for an emblem
      return r < 1 ? 0.7 * abs(sin(3 * PI * r) * (r < 0.36 ? 1 : cos(3 * a))) : 0;
    }),
  ],
  'old key': [
    drawn(circle(9, -25, 0, 11), { loop: true, wide: 1.7, thin: 2.1, metal: 'brass', coat: 'grimy' }),
    turned([[-15, 0], [-15, 2.2], [-13.5, 3.6], [-12, 2.4], [-10.6, 3.4], [-9, 2.3], [27, 2.2], [28, 1.4], [28, 0]], { n: 48, u: 64, metal: 'brass', coat: 'grimy' }),
    ...[[16, 27, -4.6, 3.6], [16.6, 19.6, -9, 3.4], [23.2, 26.4, -9, 3.4]].map(([a, b, y, h]) =>
      drawn(line([a, y], [b, y]), { wide: blunt(1, 0.08), thin: blunt(h, 0.05), corner: 0.13, u: 16, v: 20, metal: 'brass', coat: 'grimy' })),
  ],
  'toy car': [
    drawn(line([-33, 0, 1], [33, 0, 1]), { up: [0, 1, 0], wide: blunt(12.8, 0.07), thin: blunt((s) => 5.2 + 0.9 * ramp(0.75, 0.5, s) * ramp(0.05, 0.2, s), 0.06), corner: 0.13, n: 28, u: 48, v: 32, metal: 'iron', coat: 'chipped red' }),
    drawn(line([-20, 0, 9], [13, 0, 9]), { up: [0, 1, 0], wide: blunt((s) => 11.2 - 1.5 * s, 0.1), thin: blunt((s) => 6 - 1.2 * ramp(0.6, 1, s), 0.22, 0.4), corner: 0.12, u: 32, v: 32, metal: 'iron', coat: 'chipped red' }),
    drawn(line([-22, 0, 9.6], [17, 0, 8.6]), { up: [0, 1, 0], wide: blunt(9.6, 0.1), thin: blunt(4.2, 0.2, 0.45), corner: 0.12, u: 32, v: 32, metal: 'glass', coat: 'bare' }),
    ...[[-19.5, 11.6], [-19.5, -11.6], [19.5, 11.6], [19.5, -11.6]].map(([x, y]) =>
      turned([[1.8, 0], [1.9, 3], [2.4, 3.6], [2.4, 5.6], [1.6, 6.2], [-1.6, 6.2], [-2.4, 5.6], [-2.4, 0]], { n: 32, u: 32, v: 28, metal: 'iron', coat: 'black' })
        .placed(2, y > 0 ? 90 : -90, [x, y, -4.4])),
  ],
  'brass button': [
    emboss(turned([[4.2, 0], [3.4, 6], [2, 9.4], [1.8, 10.6], [0.6, 10.9], [0.2, 10.3], [0, 0]], { n: 52, u: 84, v: 112, metal: 'brass', coat: 'grimy' }),
      strokes([[[0, 4.4], [0, -5.4]], [[-2.8, 2.6], [2.8, 2.6]], arc(0, 5.7, 1.3, 1.3, 0, 360, 16), arc(0, 0.2, 5.6, 5.6, 205, 335, 20)], 1.5, 1), 24),
    drawn(circle(2.6, -2.2), { loop: true, wide: 0.6, metal: 'brass', coat: 'grimy', u: 24, v: 8 }),
  ],
  'thimble': [
    turned([[-9.6, 7.9], [-9.3, 8.4], [-8.6, 8.4], [-8.2, 7.9], [3, 6.9], [6.6, 5.6], [8.8, 3.2], [9.5, 0], [8.8, 0], [8.1, 3], [6, 5.1], [2.6, 6.3], [-9.6, 7.4]],
      { n: 48, u: 110, v: 120, metal: 'silver', coat: 'tarnish' })
      .swell(20, (s) => 0.24 * cos(62 * s) * ramp(0.16, 0.22, s) * ramp(0.5, 0.44, s)),
  ],
  'teaspoon': [
    drawn([[-66, 0, 3.5], [-50, 0, 1.4], [-20, 0, 0.4], [8, 0, 3.4], [22, 0, 5], [32, 0, 1.8], [45, 0, 0], [58, 0, 1.6], [66, 0, 4.6]], {
      up: [0, 0, 1], n: 36, u: 90, v: 28, metal: 'silver', coat: 'tarnish',
      wide: blunt((s) => 0.9 + 0.5 * ramp(0.45, 0.6, s) * ramp(0.72, 0.62, s), 0.02),
      thin: blunt((s) => 5.6 - 3 * ramp(0.02, 0.4, s) + 11.2 * ramp(0.62, 0.8, s), 0.05, 0.2) })
      .shift(2, 2, (s) => 2.9 * ramp(0.66, 0.8, s) * ramp(1, 0.86, s)),
  ],
  'small bell': [
    turned([[15, 0], [14.6, 3.4], [12, 6], [7, 7.6], [-2, 8.8], [-9, 11.6], [-13.2, 15.6], [-14.6, 16], [-14.6, 14.6], [-8.6, 10.4], [-1.6, 7.6], [7, 6.4], [11.6, 4.6], [13.2, 0]],
      { n: 40, u: 80, v: 48, metal: 'brass', coat: 'grimy' }).swell(48, (s) => 0.12 * ramp(0.3, 0.33, s) * ramp(0.38, 0.35, s)),
    drawn(circle(4.2, 18.4, 0, 3.8), { loop: true, wide: 1.1, metal: 'brass', coat: 'grimy', u: 32, v: 10 }),
    turned([[-9.5, 0], [-10.4, 2.6], [-12.7, 3.6], [-15, 2.6], [-16, 0]], { u: 14, v: 16, metal: 'iron', coat: 'rust' }),
  ],
  'lead ball': [
    turned([[8.2, 0], [7.4, 3.6], [5.4, 6.2], [2.2, 8], [0, 8.4], [-3, 7.8], [-5.8, 6], [-6.8, 4], [-6.9, 0]], { v: 40, metal: 'lead', coat: 'chalky' })
      .crumple('out', 0.35, { waves: 5, rounds: 4, seed: 6 }),
  ],
  'shoe buckle': [
    drawn(Array.from({ length: 97 }, (_, i) => {
      const a = 2 * PI * i / 96, p = (v) => Math.sign(v) * abs(v) ** 0.55;
      return [25 * p(cos(a)), 19 * p(sin(a)), -3.4 * p(cos(a)) ** 2];
    }), { loop: true, n: 65, u: 160, v: 14, thin: (s) => 3.1 + 0.75 * cos(2 * PI * 28 * s), wide: (s) => 1.3 + 0.35 * cos(2 * PI * 28 * s), metal: 'brass', coat: 'verdigris' }),
    drawn(line([0, -18, 0], [0, 18, 0]), { wide: 1, u: 20, v: 8, metal: 'iron', coat: 'rust' }),
    ...[-4, 4].map((y) => drawn(line([-2, y, 0], [8, y * 1.2, 1.4], [20, y * 1.3, 0.2]), { wide: blunt((s) => 1.5 - 0.9 * s, 0.05), u: 20, v: 8, metal: 'iron', coat: 'rust' })),
  ],

  // ---------------------------------------------------------------- what you will tell people about
  'silver ring': [
    drawn(circle(9.6), { loop: true, n: 25, u: 160, v: 20, thin: 1, wide: 2.7, corner: 0.06, metal: 'silver', coat: 'tarnish' })
      .shift(2, 0, (s) => 0.85 * cos(2 * PI * 9 * s)),
  ],
  'gold ring': [
    drawn(circle(9.8), { loop: true, u: 96, v: 20, thin: 0.95, wide: 2.1, metal: 'gold', coat: 'bare' }),
  ],
  'gold ring with a stone': [
    drawn(circle(9.2), { loop: true, u: 96, v: 16, thin: (s) => 0.8 + 0.5 * Math.exp(-(((s - 0.25) / 0.06) ** 2)), wide: (s) => 1 + 1 * Math.exp(-(((s - 0.25) / 0.05) ** 2)), metal: 'gold', coat: 'bare' }),
    turned([[1.9, 0], [1.9, 2], [0.6, 3.7], [0, 3.7], [-3, 0]], { n: 32, u: 28, v: 48, metal: 'gem', coat: 'sapphire' }).swell(8, (s) => 0.2 * ramp(0.1, 0.4, s)).placed(2, 90, [0, 13, 0]),
    drawn(circle(3.4), { loop: true, u: 80, v: 10, wide: (s) => 0.9 + 0.55 * cos(2 * PI * 6 * s), thin: 0.5, metal: 'gold', coat: 'bare' }).placed(0, 90, [0, 12.1, 0]),
  ],
  'gold earring': [
    drawn(arc(0, 0, 8.6, 9, 80, 415, 80), { u: 90, v: 14, wide: blunt((s) => 1.25 - 0.65 * abs(2 * s - 1), 0.02), n: 32, metal: 'gold', coat: 'bare' }),
  ],
  'silver penny': [
    emboss(turned([[0.42, 0], [0.42, 8.6], [0.2, 9.1], [-0.2, 9.1], [-0.42, 8.6], [-0.42, 0]], { n: 48, u: 90, v: 120, metal: 'silver', coat: 'tarnish' })
      .swell(2, (s) => 0.22 * ramp(0.2, 0.45, s) * ramp(0.8, 0.55, s), 1).swell(5, (s) => 0.16 * ramp(0.3, 0.46, s) * ramp(0.7, 0.54, s), 2).swell(3, (s) => 0.2 * ramp(0.3, 0.46, s) * ramp(0.7, 0.54, s)),
    (x, y) => { // a long cross with three pellets in each quarter, inside a beaded ring
      const r = hypot(x, y), a = Math.atan2(y, x), arm = min(abs(x), abs(y));
      let h = r < 8.4 ? 1 - ramp(0.35, 0.8, arm) : 0;
      for (let k = 0; k < 4; k++) for (const [d, t] of [[2.6, 0], [4.1, 0.27], [4.1, -0.27]]) {
        const b = PI / 4 + k * PI / 2 + t;
        h = max(h, 1 - ramp(0.4, 0.95, hypot(x - d * cos(b), y - d * sin(b))));
      }
      return 0.42 * max(h, (1 - ramp(0.2, 0.6, abs(r - 5.9))) * (0.55 + 0.45 * cos(20 * a)));
    }, 24),
  ],
  'gold coin': [
    emboss(disc(12.6, 1.6, { v: 128, metal: 'gold', coat: 'bare' }), (x, y) => {
      const r = hypot(x, y), a = Math.atan2(y, x);
      const face = 0.6 * sqrt(max(0, 1 - (r / 4.1) ** 2)), rays = ramp(4.4, 5, r) * ramp(9.8, 7, r) * max(0, cos(12 * a)) * 0.5;
      const beads = ramp(10, 10.3, r) * ramp(11.2, 10.9, r) * (0.5 + 0.5 * cos(24 * a)) * 0.4;
      return face + rays + beads;
    }, 24),
  ],
  'locket': [
    turned([[3.4, 0], [3, 5], [1.8, 8.6], [0.5, 10.2], [0, 10.6], [-0.5, 10.2], [-1.8, 8.6], [-3, 5], [-3.4, 0]], { n: 32, u: 56, v: 64, metal: 'silver', coat: 'tarnish' })
      .swell(2, (s) => 1.5 * sin(PI * s)).shift(0, 6, (s) => 0.5 * max(0, sin(4 * PI * s)) * (s < 0.5 ? 1 : 0)),
    drawn(circle(2.2, 0, 14.2), { loop: true, wide: 0.5, metal: 'silver', coat: 'tarnish', u: 24, v: 8 }).placed(1, 90),
    drawn(Array.from({ length: 80 }, (_, i) => {
      const t = i / 79, a = 5.4 * t;
      return [6 * sin(9 * t), 16 + 15 * t + 4 * sin(a * 2.3), 15 * sin(a) * (0.35 + 0.65 * t)];
    }), { wide: (s) => 0.62 + 0.42 * cos(120 * s), n: 128, u: 420, v: 6, metal: 'silver', coat: 'tarnish' }),
  ],
  'pocket watch': [
    turned([[5.2, 0], [5.2, 19], [6, 20.4], [5, 22.6], [0, 23.4], [-4, 22], [-6.4, 14], [-7, 0]], { n: 32, u: 48, v: 64, metal: 'silver', coat: 'tarnish' }),
    turned([[5.6, 0], [5.6, 18.6], [5.1, 18.9], [5.1, 0]], { n: 32, u: 24, v: 48, metal: 'glass', coat: 'enamel' }),
    drawn(circle(15.4), { loop: true, n: 49, u: 144, v: 8, wide: 0.4, thin: (s) => 0.12 + 1.15 * Math.exp(7 * (cos(2 * PI * 12 * s) - 1)), metal: 'iron', coat: 'black' }).placed(1, 90, [5.7, 0, 0]),
    ...[[9.4, 126], [13.2, 72]].map(([length, degrees]) => // twelve past four
      drawn(line([-2.4, 0], [length, 0]), { wide: blunt(0.3, 0.1), thin: blunt((s) => 1 - 0.6 * s, 0.05), u: 12, v: 8, metal: 'iron', coat: 'black' })
        .placed(1, 90).placed(0, 90 - degrees + 0, [6.3, 0, 0])),
    turned([[23, 0], [23, 2], [25, 2.4], [25.4, 3.6], [29, 3.6], [29.4, 2.6], [29.6, 0]], { n: 32, u: 32, v: 60, metal: 'silver', coat: 'tarnish' }).swell(18, (s) => 0.22 * ramp(0.4, 0.45, s) * ramp(0.75, 0.7, s)).placed(2, 90),
    drawn(circle(5.6, 0, 31.4, 6.4), { loop: true, wide: 0.85, metal: 'silver', coat: 'tarnish', u: 48, v: 10 }).placed(1, 90),
  ],
  'iron meteorite': [
    turned([[24, 0], [22, 9], [15, 16], [4, 19.5], [-8, 18], [-18, 12.5], [-23, 5], [-24, 0]], { n: 32, u: 80, v: 80, metal: 'iron', coat: 'crust' })
      .crumple('out', 4.2, { waves: 9, rounds: 6, seed: 21, only: (s) => sin(PI * s) ** 0.6 }).crumple(0, 2.4, { waves: 5, rounds: 3, seed: 33 }),
  ],

  // ---------------------------------------------------------------- the tools
  'trowel': [ // its tip at 0, x runs up the handle, y is the hollow side
    drawn(line([0, 0], [165, 0]), { wide: blunt((s) => 54 - 8 * s, 0.55, 0.12), thin: blunt(1.8, 0.04), n: 32, u: 44, v: 40, metal: 'aluminium', coat: 'bare' })
      .shift(1, 2, (s) => -14 * sin(PI * min(0.5, s))),
    drawn([[140, -8], [172, -4], [196, 16], [222, 24]], { wide: blunt(4.6, 0.03), u: 28, v: 10, metal: 'aluminium', coat: 'bare' }),
    drawn([[212, 24], [270, 25], [330, 24]], { wide: blunt((s) => 13.5 + 1.8 * cos(9 * s), 0.07), u: 40, v: 18, metal: 'plastic', coat: 'faded red' }),
  ],
  'coil': [ // seen from above: x right, z back, y up; two windings that overlap in the middle
    drawn(circle(138).map(([x, z]) => [x, 0, z]), { loop: true, up: [0, 1, 0], wide: 9, thin: 8, u: 96, v: 12, metal: 'plastic', coat: 'black' }),
    ...[-1, 1].map((side) => drawn(arc(0, 0, 1, 1, 0, 360, 96).map(([c, s]) =>
      [side * (52 + (c > 0 ? 76 * c : 74 * Math.sign(c) * abs(c) ** 0.45)), 0, 126 * sqrt(1 - ((52 + 76 * c) / 150) ** 2) * s]),
    { loop: true, up: [0, 1, 0], wide: 6, thin: 5, u: 96, v: 10, metal: 'copper', coat: 'black' })),
    drawn(line([0, 6, -46], [0, 6, 52]), { up: [0, 1, 0], wide: blunt(6, 0.08), thin: blunt((s) => 24 - 9 * s, 0.1), corner: 0.12, u: 24, v: 24, metal: 'plastic', coat: 'black' }),
    ...[-1, 1].map((side) => drawn(line([side * 13, 4, -10], [side * 12, 40, -6]), { up: [0, 0, 1], wide: blunt((s) => 18 - 7 * s, 0.02, 0.3), thin: blunt(2.6, 0.05), corner: 0.1, u: 16, v: 16, metal: 'plastic', coat: 'black' })),
  ],
  'rod': [ // along x, from the coil to the hand, to be stretched to length
    drawn(line([0, 0], [1000, 0]), { wide: blunt((s) => 9 + 2.5 * ramp(0.52, 0.525, s), 0.004), n: 40, u: 40, v: 14, metal: 'plastic', coat: 'carbon' }),
    drawn(Array.from({ length: 400 }, (_, i) => {
      const t = i / 399, r = 13 + 2.5 * ramp(0.52, 0.525, t), a = 2 * PI * 11 * t;
      return [20 + 950 * t, r * cos(a), r * sin(a)];
    }), { up: [1, 0, 0], wide: 2.2, n: 72, u: 260, v: 6, metal: 'plastic', coat: 'black' }),
  ],
  'grip': [ // x runs back along the rod from its upper end, y up
    drawn([[0, 0], [60, 0], [110, 18], [160, 62], [220, 78], [330, 78], [420, 70]], { wide: blunt(11.5, 0.01), n: 24, u: 56, v: 16, metal: 'plastic', coat: 'carbon' }),
    drawn([[62, 2], [84, 40], [96, 84], [101, 112]], { wide: blunt((s) => 16.5 + 1.2 * cos(40 * s), 0.07), n: 32, u: 48, v: 20, metal: 'plastic', coat: 'black' }),
    drawn(line([300, 100], [400, 92]), { wide: blunt(46, 0.1), thin: blunt(3, 0.1), u: 24, v: 40, metal: 'plastic', coat: 'black' }).shift(1, 2, (s) => 26 * sin(PI * s) ** 0.3),
  ],
  'pod': [ // the control box: its screen looks along +z
    drawn(line([-54, 0, 0], [54, 0, 0]), { up: [0, 0, 1], wide: blunt(13, 0.05), thin: blunt(39, 0.09), corner: 0.14, n: 40, u: 80, v: 64, metal: 'plastic', coat: 'black' }),
    drawn(line([-47, 0, 12.6], [47, 0, 12.6]), { up: [0, 0, 1], wide: blunt(1.2, 0.02), thin: blunt(32, 0.05), corner: 0.17, n: 40, u: 64, v: 64, metal: 'glass', coat: 'screen' }),
    drawn(line([0, -34, -4], [0, -70, -26]), { wide: blunt(11, 0.03), u: 12, v: 14, metal: 'plastic', coat: 'black' }),
  ],
};

writeFileSync(new URL('../src/forms.js', import.meta.url), `// Generated by tools/forms.mjs.

// thing: [skin…], skin: [is u a loop?, mesh along u, mesh along v, metal, coat, waves],
// wave: [coordinate, m, amplitudes over n…]. A negative m stands for sin |m|v. Millimetres.
export const FORMS = {
${Object.entries(things).map(([name, skins]) => `  ${JSON.stringify(name)}: [\n${skins.map((s) => `    ${JSON.stringify(s)},`).join('\n')}\n  ],`).join('\n')}
};
`);
