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
  constructor({ loop = false, n = 24, u = 48, v = 16, metal = 'brass', coat = 'bare', faint = 0.004 }) {
    Object.assign(this, { loop, n, u, v, metal, coat, faint, modes: new Map(), copies: [] });
  }

  /** Lays it down again and again, each time moved by x, y, z in mm and turned about y, in radians. */
  again(copies) {
    this.copies = copies;
    return this;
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
      if (a.some(Number.isNaN)) throw new Error('not a number, so not a wave');
      const kept = a.map((v) => +(abs(v) < this.faint ? 0 : v.toPrecision(3)));
      while (kept.length && !kept.at(-1)) kept.pop();
      if (kept.length) waves.push([axis, m, ...kept]);
    });
    return [+this.loop, this.u, this.v, this.metal, this.coat, waves, ...(this.copies.length ? [this.copies] : [])];
  }
}

/** A round thing: the profile [x, radius]… spun about the x axis. */
function turned(profile, skin = {}) {
  const made = new Skin({ v: 32, ...skin }), at = even(profile);
  made.profile = at;
  const r = at.map((p) => p[1]);
  return made.add(0, 0, at.map((p) => p[0])).add(1, 1, r).add(2, -1, r);
}

/**
 * Something drawn out along a path: `wide` across it towards `up`, `thin` the other way. `corner`, up
 * to 1/9, squares it off, best if v is a multiple of 8. If it is a `beam`, the sheet's points crowd at
 * its ends, as those of a wave do, and few waves make them blunt; a BOARD is straight, and has no more
 * than its middle and its ends.
 */
const BEAM = 1, BOARD = 1.204; // for the latter u is 4
function drawn(path, { up = [0, 0, 1], wide, thin = wide, corner = 0, beam = 0, ...skin }) {
  const made = new Skin(skin), steady = even(path.map(([x, y, z = 0]) => [x, y, z]), SAMPLES, made.loop);
  const along = beam ? S.map((s) => (1 - beam * cos(PI * s) - (1 - beam) * cos(3 * PI * s)) / 2) : S;
  const P = beam ? along.map((s) => {
    const at = s * SAMPLES - 0.5, i = min(SAMPLES - 2, max(0, Math.floor(at)));
    return steady[i].map((v, c) => v + (at - i) * (steady[i + 1][c] - v));
  }) : steady;
  const frame = P.map((_, i) => {
    const wrap = (j) => P[made.loop ? (j + SAMPLES) % SAMPLES : min(SAMPLES - 1, max(0, j))];
    const unit = (a) => { const l = hypot(...a); return a.map((v) => v / l); };
    const T = unit(wrap(i + 2).map((v, c) => v - wrap(i - 2)[c]));
    const along = up.reduce((sum, v, c) => sum + v * T[c], 0);
    const B = unit(up.map((v, c) => v - along * T[c]));
    return [B[1] * T[2] - B[2] * T[1], B[2] * T[0] - B[0] * T[2], B[0] * T[1] - B[1] * T[0], ...B];
  });
  const [a, b] = [thin, wide].map((r) => along.map((s) => (typeof r === 'function' ? r(s) : r))), fit = 1 / (1 - corner);
  for (const c of [0, 1, 2]) {
    const across = frame.map((f, i) => f[c] * a[i]), upward = frame.map((f, i) => f[c + 3] * b[i]);
    made.add(c, 0, P.map((p) => p[c])).add(c, 1, across, fit).add(c, -1, upward, fit);
    if (corner) made.add(c, 3, across, -corner * fit).add(c, -3, upward, corner * fit);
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
    drawn(line([-21, 0], [22, 0]), { wide: 0.12, thin: blunt((s) => 15 + 3 * sin(9 * s) + 2 * sin(23 * s), 0.05), corner: 0.11, u: 64, v: 56, metal: 'aluminium', coat: 'bare' })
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
      drawn(line([a, y], [b, y]), { wide: blunt(1, 0.08), thin: blunt(h, 0.05), corner: 0.11, u: 16, v: 20, metal: 'brass', coat: 'grimy' })),
  ],
  'toy car': [
    drawn(line([-33, 0, 1], [33, 0, 1]), { up: [0, 1, 0], wide: blunt(12.8, 0.07), thin: blunt((s) => 5.2 + 0.9 * ramp(0.75, 0.5, s) * ramp(0.05, 0.2, s), 0.06), corner: 0.11, n: 28, u: 48, v: 32, metal: 'iron', coat: 'chipped red' }),
    drawn(line([-20, 0, 9], [13, 0, 9]), { up: [0, 1, 0], wide: blunt((s) => 11.2 - 1.5 * s, 0.1), thin: blunt((s) => 6 - 1.2 * ramp(0.6, 1, s), 0.22, 0.4), corner: 0.11, u: 32, v: 32, metal: 'iron', coat: 'chipped red' }),
    drawn(line([-22, 0, 9.6], [17, 0, 8.6]), { up: [0, 1, 0], wide: blunt(9.6, 0.1), thin: blunt(4.2, 0.2, 0.45), corner: 0.11, u: 32, v: 32, metal: 'glass', coat: 'bare' }),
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
    drawn(line([0, 6, -46], [0, 6, 52]), { up: [0, 1, 0], wide: blunt(6, 0.08), thin: blunt((s) => 24 - 9 * s, 0.1), corner: 0.11, u: 24, v: 24, metal: 'plastic', coat: 'black' }),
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
    drawn(line([-54, 0, 0], [54, 0, 0]), { up: [0, 0, 1], wide: blunt(13, 0.05), thin: blunt(39, 0.09), corner: 0.11, n: 40, u: 80, v: 64, metal: 'plastic', coat: 'black' }),
    drawn(line([-47, 0, 12.6], [47, 0, 12.6]), { up: [0, 0, 1], wide: blunt(1.2, 0.02), thin: blunt(32, 0.05), corner: 0.11, n: 40, u: 64, v: 64, metal: 'glass', coat: 'screen' }),
    drawn(line([0, -34, -4], [0, -70, -26]), { wide: blunt(11, 0.03), u: 12, v: 14, metal: 'plastic', coat: 'black' }),
  ],
};

// ---------------------------------------------------------------- what stands about on the shore
// In metres here. x runs along each of them, y is up, 0 the sand (for the buoy: the sea).
const metres = (path) => path.map((at) => at.map((v) => v * 1000));
/** A timber or a pole. */
const beam = (path, { wide, thin = wide, end = 0.012, up, ...skin }) => {
  const [from, to] = [path[0], path.at(-1)];
  up ??= abs(to[1] - from[1]) > 0.8 * hypot(...to.map((v, c) => v - from[c])) ? [1, 0, 0] : [0, 1, 0]; // across it
  const size = (r) => blunt(typeof r === 'function' ? (s) => 1000 * r(s) : 1000 * r, end);
  return drawn(metres(path), { beam: BEAM, up, wide: size(wide), thin: size(thin), corner: 0.11, n: 24, u: 16, v: 8, metal: 'wood', coat: 'oak', faint: 1.5, ...skin });
};
const pole = (path, r, skin = {}) => beam(path, { wide: r, corner: 0, v: 10, ...skin });
const hoop = (R, y, r, skin = {}) => drawn(metres(circle(R).map(([a, b]) => [a, y, b])),
  { loop: true, up: [0, 1, 0], wide: 1000 * r, n: 9, u: 32, v: 8, metal: 'iron', coat: 'rusty', faint: 1, ...skin });
/** A round thing that stands upright: its profile is [height, radius]… */
const upright = (profile, skin = {}, at = [0, 0, 0]) =>
  turned(metres(profile), { n: 28, u: 28, v: 32, faint: 1, ...skin }).placed(2, 90, at.map((v) => v * 1000));
const boulder = ([x, y, z], [a, b, c], seed, skin = {}) => {
  const made = turned([[1, 0], [0.93, 0.45], [0.6, 0.86], [0, 1], [-0.6, 0.86], [-0.93, 0.45], [-1, 0]].map(([h, r]) => [1000 * c * h, 1000 * r]),
    { n: 14, u: 14, v: 16, metal: 'stone', coat: 'stone', faint: 1, ...skin })
    .crumple('out', 150, { waves: 4, rounds: 3, seed, only: (s) => sin(PI * s) }).crumple(0, 420 * c, { waves: 3, rounds: 3, seed: seed + 3, only: (s) => sin(PI * s) });
  for (const rows of made.modes.values()) [1, 2].forEach((axis) => { rows[axis] = rows[axis].map((v) => v * [0, a, b][axis]); });
  return made.placed(2, 90, [1000 * x, 1000 * y, 1000 * z]);
};

/** The wreck's hull at x: `a` runs from the keel, 0, to the rail, 1. `out` moves off its surface. */
const hull = (x, a, side, out = 0) => {
  const wide = 2.45 * max(0, 1 - abs((x + 0.5) / 6.9) ** 2.4) ** 0.8, deep = 2.5 + 0.022 * x * x, f = 1.72 * a;
  const [ny, nz] = [-cos(f) * wide, sin(f) * deep], n = hypot(ny, nz) || 1;
  return [x, deep * (1 - cos(f)) - 0.85 + out * ny / n, side * (wide * sin(f) + out * nz / n)];
};
const span = (from, to, steps, f) => Array.from({ length: steps + 1 }, (_, i) => f(from + (to - from) * i / steps));

const wreck = () => {
  const parts = [];
  for (let k = 0; k < 18; k++) for (const side of [-1, 1]) {
    const x = -5.5 + 0.63 * k, chance = scatter(k * 3.3 + side), whole = 0.98 - (side > 0 ? 0.36 : 0.14) * scatter(k * 1.7 + 5 * side);
    if (chance < 0.14) continue;
    parts.push(beam(span(0.1, whole, 14, (a) => hull(x + 0.05 * (chance - 0.5) * a, a, side)),
      { up: [1, 0, 0], wide: (s) => 0.085 - 0.02 * s, thin: (s) => 0.1 - 0.04 * s }));
  }
  const strake = (a, from, to, side, seed) => {
    const [, y0, z0] = hull(0, a - 0.03, side), [, y1, z1] = hull(0, a + 0.03, side);
    return beam(span(from, to, 14, (x) => hull(x, a + 0.01 * sin(3 * x + seed), side, 0.13)), { up: [0, y1 - y0, z1 - z0], wide: 0.125, thin: 0.022, end: 0.004, n: 28, u: 22 });
  };
  parts.push(
    strake(0.5, -5.4, 4.6, -1, 1), strake(0.605, -5.3, 3.2, -1, 2), strake(0.71, -4.9, 0.8, -1, 3), strake(0.71, 2.4, 5.2, -1, 7), strake(0.815, -5.2, -1.6, -1, 4), strake(0.95, -5.3, -2.2, -1, 9),
    strake(0.5, -3.8, 4.9, 1, 5), strake(0.605, 0.4, 4.7, 1, 6),
    beam([[-5.8, -0.02, 0], [5.4, -0.08, 0]], { wide: 0.16, thin: 0.13, end: 0.004 }),                    // keelson
    beam([[5.2, -0.9, 0], [6, -0.45, 0], [6.6, 0.4, 0], [6.95, 1.5, 0], [7.1, 2.9, 0]], { up: [0, 0, 1], wide: 0.12, thin: 0.17 }),
    beam([[-5.9, -0.9, 0], [-6.5, 2.35, 0]], { up: [0, 0, 1], wide: 0.11, thin: 0.15 }),
    beam([[-6.45, -0.8, 0], [-6.95, 1.45, 0]], { up: [0, 0, 1], wide: 0.045, thin: (s) => 0.38 - 0.12 * s }), // rudder
    pole([[0.9, -0.9, 0], [0.35, 3, 0.2], [-0.15, 6.4, 0.5]], (s) => 0.15 - 0.055 * s, { u: 18, v: 14, coat: 'driftwood' }), // mast
    pole([[4.6, 0.1, 3.2], [0.8, 0.14, 3.75], [-3.1, 0.02, 4.6]], (s) => 0.075 - 0.02 * s, { coat: 'driftwood' }),
    beam([[2.05, 1.42, -2.2], [2.05, 1.44, 2.25]], { wide: 0.075, thin: 0.09 }),                           // deck beams
    beam([[-2.7, 1.5, -2.25], [-2.3, 0.03, 1.5]], { wide: 0.075, thin: 0.09 }),
    beam([[-1.7, 0.03, 3.1], [0.7, 0.06, 2.7]], { up: [0, 1, 0.2], wide: 0.02, thin: 0.12, coat: 'driftwood' }),
    beam([[5.9, 0.02, -2.6], [8.3, 0.08, -1.9]], { up: [0.1, 1, 0], wide: 0.02, thin: 0.12, coat: 'driftwood' }),
  );
  return parts.map((skin) => skin.placed(0, 8, [0, 0, 0]));
};

const DECK = 0.16; // m, the jetty's, over the sand where it begins
const jetty = () => {
  const parts = [];
  for (let k = 0; k < 11; k++) for (const side of [-1, 1]) {
    const x = 0.5 + 2.4 * k, lean = k < 7 ? 0.03 : 0.11, a = scatter(k * 2.1 + side) - 0.5, b = scatter(k * 4.7 + side * 3) - 0.5;
    const top = k > 7 && scatter(k + 9 * side) < 0.45 ? DECK - 0.3 - 0.5 * scatter(k * 3) : DECK + 0.42 + 0.5 * a;
    parts.push(pole([[x - 3 * lean * a, -3.4, 0.95 * side - 3 * lean * b], [x + lean * a, top, 0.95 * side + lean * b]], (s) => 0.12 - 0.012 * s, { coat: 'driftwood', end: 0.006, v: 14 }));
  }
  for (let k = 0; k < 10; k++) if (k !== 8) {
    const x = 0.5 + 2.4 * k, sag = k > 7 ? 0.5 : 0;
    parts.push(beam([[x, DECK - 0.15, -1.2], [x, DECK - 0.15 - sag, 1.2]], { wide: 0.08, thin: 0.07 }));
  }
  for (const z of [-0.6, 0.6]) {
    parts.push(beam([[0.1, DECK - 0.09, z], [8.6, DECK - 0.09, z]], { wide: 0.055, thin: 0.05, end: 0.003 }));
    parts.push(beam([[8.6, DECK - 0.09, z], [z < 0 ? 17.6 : 19.8, DECK - (z < 0 ? 0.09 : 0.14), z]], { wide: 0.055, thin: 0.05, end: 0.003 }));
  }
  // the boards: five kinds, none quite where it was nailed down, a few gone
  const boards = [0, 1, 2, 3, 4].map((kind) => ({ at: [], wide: 86 + 9 * scatter(kind * 2.3), long: 1010 + 60 * scatter(kind * 5.1) }));
  for (let k = 0; k < 82; k++) {
    const draw = (n) => scatter(k * 3.7 + n * 19.1) - 0.5;
    if (k > 20 && draw(1) > 0.44) continue;
    boards[Math.floor((draw(2) + 0.5) * 5)].at.push([110 + 205 * k + 6 * draw(3), 5 * draw(4), 60 * draw(5), 0.024 * draw(6)].map((v) => +v.toPrecision(3)));
  }
  for (const { at, wide, long } of boards) {
    parts.push(drawn([[0, 1000 * DECK - 17, -long], [0, 1000 * DECK - 17, long]],
      { beam: BOARD, up: [0, 1, 0], wide: 17, thin: wide, corner: 0.11, n: 48, u: 4, v: 8, metal: 'wood', coat: 'driftwood', faint: 1 }).again(at));
  }
  parts.push(beam([[17.5, DECK - 0.03, -0.95], [17.3, DECK - 0.02, 1.02]], { wide: 0.02, thin: 0.09, coat: 'driftwood' }),
    beam([[18.2, DECK - 0.05, -0.2], [18, DECK - 0.03, 1.1]], { wide: 0.02, thin: 0.09, coat: 'driftwood' }));
  return parts;
};

const boat = () => {
  // from the transom, s = 0, to the bow
  const wide = (s) => 1000 * (s < 0.42 ? 0.78 - 0.27 * ((0.42 - s) / 0.42) ** 2 : 0.78 * max(0, 1 - ((s - 0.42) / 0.58) ** 2.5) ** 0.75);
  const rail = (s) => 1000 * (0.42 + 0.09 * (2 * s - 1) ** 2 + 0.16 * s ** 3), deep = (s) => 1000 * (0.52 + 0.1 * s), at = (s) => 1000 * (-2.1 + 4.3 * s);
  const full = Array.from({ length: 512 }, (_, i) => abs(sin(PI * (i + 0.5) / 512)) ** 0.8); // a section is this deep
  const waves = [0, 2, 4, 6, 8, 10, 12].map((q) => [q, full.reduce((sum, h, i) => sum + h * cos(q * PI * (i + 0.5) / 512), 0) * (q ? 2 : 1) / 512]);
  const shell = new Skin({ n: 20, u: 40, v: 56, metal: 'wood', coat: 'faded blue', faint: 0.5 });
  shell.add(0, 0, S.map(at)).add(2, 1, S.map(wide)).add(1, 0, S.map(rail)).add(1, -1, S.map(() => -16));
  for (const [q, a] of waves) shell.add(1, q, S.map((s) => -a * deep(s)));
  shell.add(2, 13, S.map((s) => 7 * min(1, wide(s) / 300))).add(2, 11, S.map((s) => 7 * min(1, wide(s) / 300))); // planks that overlap
  const transom = new Skin({ n: 6, u: 8, v: 32, metal: 'wood', coat: 'faded blue', faint: 0.5 });
  transom.add(0, 0, S.map(() => at(0) + 12)).add(0, -1, S.map((r) => 22 * sin(PI * r))).add(2, 1, S.map((r) => r * wide(0) * 0.98)).add(1, 0, S.map(() => rail(0)));
  for (const [q, a] of waves) transom.add(1, q, S.map((r) => -r * a * deep(0) * 0.98));
  const rim = (s) => (rail(s) - deep(s) * waves.reduce((sum, [, a]) => sum + a, 0)) / 1000; // where those few waves end
  const edge = (side) => span(0, 0.985, 24, (s) => [at(s) / 1000, rim(s) + 0.012, side * (wide(s) / 1000 + 0.008)]);
  const seat = (s, z = 0.05) => beam([[at(s) / 1000, rim(s) - 0.12, -wide(s) / 1000 + z], [at(s) / 1000, rim(s) - 0.12, wide(s) / 1000 - z]], { wide: 0.016, thin: 0.12, coat: 'driftwood' });
  return [
    shell, transom, ...[-1, 1].map((side) => pole(edge(side), 0.03, { n: 16, u: 24, v: 8, end: 0.006 })),
    pole([[-2.1, rim(0) + 0.012, -0.5], [-2.1, rim(0) + 0.012, 0.5]], 0.028, { v: 8 }), pole([[2.05, -0.02, 0], [2.24, 0.35, 0], [2.3, 0.78, 0]], 0.036, { v: 8 }),
    seat(0.2), seat(0.47), seat(0.76, 0.07),
    pole([[-1.5, 0.4, 0.42], [1.15, 0.52, -0.02], [2.55, 0.6, -0.95]], (s) => 0.022 + 0.004 * s, { v: 8, coat: 'driftwood', end: 0.004 }),
    beam([[-2.1, 0.375, 0.5], [-1.35, 0.4, 0.4]], { wide: 0.012, thin: (s) => 0.075 - 0.02 * s, end: 0.05, coat: 'driftwood' }),
  ].map((skin) => skin.placed(0, 13, [0, 0, 0]).placed(2, -3, [0, -60, 0]));
};

const fire = () => [
  ...Array.from({ length: 11 }, (_, k) => {
    const a = 2 * PI * (k + 0.3 * scatter(k)) / 11, big = 0.8 + 0.5 * scatter(k * 5.1);
    return boulder([0.66 * cos(a), 0.05, 0.66 * sin(a)], [0.17 * big, 0.14 * big, 0.13 * big], k * 7);
  }),
  boulder([0, 0.005, 0], [0.46, 0.46, 0.05], 91, { metal: 'stone', coat: 'embers', u: 18, v: 28 }),
  ...[[-0.42, 0.05, 0.12, 0.3, 0.2, -0.1], [0.36, 0.06, 0.28, -0.18, 0.21, -0.22], [0.1, 0.05, -0.46, -0.02, 0.26, 0.24], [-0.3, 0.07, -0.3, 0.2, 0.17, 0.12]].map(([a, b, c, d, e, f], k) =>
    pole([[a, b, c], [d, e, f]], (s) => 0.052 - 0.012 * s + 0.004 * sin(19 * s + k), { coat: 'charred', u: 16 })),
  ...[[[-1.25, 0.17, -1.5], [0.2, 0.2, -1.75], [1.2, 0.17, -1.5], 0.19], [[1.75, 0.13, 0.1], [1.7, 0.15, 0.7], [1.35, 0.12, 1.4], 0.15]].map(([a, b, c, r], k) =>
    pole([a, b, c], (s) => r * (1 - 0.12 * s + 0.05 * sin(11 * s + 2 * k)), { coat: 'driftwood', n: 16, u: 20, v: 18, end: 0.02 }).crumple('out', 14, { waves: 6, rounds: 4, seed: 5 + k })),
];

const buoy = () => [
  upright([[-0.9, 0], [-0.88, 0.5], [-0.4, 1], [0.18, 1.06], [0.3, 1], [0.36, 0.86], [0.37, 0]], { metal: 'iron', coat: 'buoy red', v: 40 }),
  hoop(1.07, 0.02, 0.045), hoop(0.52, 1.35, 0.028), hoop(0.36, 2.3, 0.03),
  ...[0, 1, 2, 3].flatMap((k) => {
    const c = cos(PI * (k + 0.5) / 2), s = sin(PI * (k + 0.5) / 2);
    return [pole([[0.78 * c, 0.33, 0.78 * s], [0.34 * c, 2.32, 0.34 * s]], 0.034, { metal: 'iron', coat: 'buoy red', v: 8 }),
      pole([[1.0 * c, 0.33, 1.0 * s], [0.97 * c, 0.52, 0.97 * s]], 0.03, { metal: 'iron', coat: 'rusty', v: 8 })];
  }),
  upright([[2.28, 0], [2.28, 0.37], [2.33, 0.37], [2.35, 0]], { metal: 'iron', coat: 'buoy red', n: 16, u: 16, v: 24 }),
  upright([[2.02, 0], [2.02, 0.07], [1.95, 0.13], [1.75, 0.18], [1.56, 0.235], [1.48, 0.29], [1.44, 0.3], [1.44, 0.26], [1.6, 0.2], [1.85, 0.12], [1.9, 0]], { metal: 'brass', coat: 'verdigris', n: 32, u: 40 }),
  pole([[0, 2.3, 0], [0, 2.0, 0]], 0.02, { metal: 'iron', coat: 'rusty', v: 8 }),
  ...[0, PI / 2, PI, 1.5 * PI].map((a) => pole([[0.36 * cos(a), 1.72, 0.36 * sin(a)], [0.42 * cos(a), 1.5, 0.42 * sin(a)]], 0.035, { metal: 'iron', coat: 'rusty', v: 8 })), // clappers
  upright([[2.34, 0], [2.34, 0.12], [2.37, 0.13], [2.37, 0]], { metal: 'iron', coat: 'black', n: 16, u: 12, v: 20 }),
  upright([[2.36, 0], [2.36, 0.1], [2.58, 0.1], [2.58, 0]], { metal: 'glass', coat: 'lamp', n: 16, u: 14, v: 20 }),
  upright([[2.57, 0], [2.57, 0.125], [2.6, 0.12], [2.66, 0.05], [2.72, 0.015], [2.74, 0]], { metal: 'iron', coat: 'black', n: 20, u: 16, v: 20 }),
];

const lighthouse = () => {
  const plaster = { metal: 'stone', n: 16, u: 10, v: 48 }, r = (y) => 2.3 - 0.083 * y;
  const tower = (from, to, coat) => upright([[from, 0], [from, r(from)], [to, r(to)], [to, 0]], { ...plaster, coat, n: 40, u: 40 });
  const window = (y, a) => {
    const c = cos(a), s = sin(a), R = r(y);
    return beam([[(R + 0.02) * c, y, (R + 0.02) * s], [(R - 0.04) * c, y + 0.85, (R - 0.04) * s]], { up: [c, 0, s], wide: 0.06, thin: 0.24, metal: 'glass', coat: 'screen', end: 0.03, v: 16 });
  };
  return [
    upright([[-2, 0], [-2, 2.75], [0.45, 2.7], [0.55, 2.6], [0.6, 2.2], [0.6, 0]], { ...plaster, coat: 'stone', n: 32, u: 30 }),
    tower(0.5, 4.2, 'whitewash'), tower(4.2, 7.6, 'red paint'), tower(7.6, 11.1, 'whitewash'),
    upright([[10.9, 0], [10.9, 1.4], [11.35, 1.95], [11.5, 1.98], [11.55, 1.9], [11.55, 0]], { ...plaster, coat: 'dark paint', n: 32, u: 30 }),
    ...[11.98, 12.4].map((y) => hoop(1.86, y, 0.022, { coat: 'dark paint', u: 48 })),
    ...Array.from({ length: 14 }, (_, k) => pole([[1.86 * cos(2 * PI * k / 14), 11.5, 1.86 * sin(2 * PI * k / 14)], [1.86 * cos(2 * PI * k / 14), 12.42, 1.86 * sin(2 * PI * k / 14)]], 0.018, { metal: 'iron', coat: 'dark paint', v: 6, u: 6, n: 8 })),
    upright([[11.5, 0], [11.5, 1.12], [12.1, 1.12], [12.14, 1.18], [12.18, 0]], { ...plaster, coat: 'whitewash', n: 24, u: 20 }),
    upright([[12.1, 0], [12.1, 1.03], [13.5, 1.03], [13.5, 0]], { metal: 'glass', coat: 'lamp', n: 24, u: 20, v: 40 }),
    ...Array.from({ length: 8 }, (_, k) => pole([[1.05 * cos(PI * k / 4), 12.1, 1.05 * sin(PI * k / 4)], [1.05 * cos(PI * k / 4), 13.5, 1.05 * sin(PI * k / 4)]], 0.028, { metal: 'iron', coat: 'dark paint', v: 6, u: 6, n: 8 })),
    hoop(1.05, 12.8, 0.022, { coat: 'dark paint', u: 40 }),
    upright([[13.45, 0], [13.45, 1.3], [13.55, 1.32], [13.8, 1.1], [14.2, 0.6], [14.45, 0.2], [14.55, 0.12], [14.6, 0.16], [14.72, 0.2], [14.86, 0.15], [14.92, 0]], { metal: 'iron', coat: 'red paint', n: 40, u: 40, v: 40 }),
    pole([[0, 14.85, 0], [0, 15.8, 0]], 0.016, { metal: 'iron', coat: 'dark paint', v: 6 }),
    beam([[r(1.7) + 0.02, 0.62, 0], [r(1.7) - 0.06, 2.72, 0]], { up: [1, 0, 0], wide: 0.09, thin: 0.52, coat: 'red paint', end: 0.02, v: 20 }),
    beam([[r(1.7) + 0.03, 0.62, -0.62], [r(1.7) - 0.03, 2.8, -0.62]], { up: [1, 0, 0], wide: 0.13, thin: 0.1, metal: 'stone', coat: 'stone' }),
    beam([[r(1.7) + 0.03, 0.62, 0.62], [r(1.7) - 0.03, 2.8, 0.62]], { up: [1, 0, 0], wide: 0.13, thin: 0.1, metal: 'stone', coat: 'stone' }),
    beam([[r(1.7) - 0.02, 2.86, -0.78], [r(1.7) - 0.02, 2.86, 0.78]], { up: [1, 0, 0], wide: 0.14, thin: 0.12, metal: 'stone', coat: 'stone' }),
    beam([[3.0, 0.3, -0.85], [3.0, 0.3, 0.85]], { wide: 0.16, thin: 0.42, metal: 'stone', coat: 'stone' }),
    beam([[3.55, 0.1, -0.95], [3.55, 0.1, 0.95]], { wide: 0.16, thin: 0.42, metal: 'stone', coat: 'stone' }),
    window(4.4, 0), window(7.9, 0), window(6.1, 2.1), window(9.2, 2.1), window(3.6, 4.2), window(8.4, 4.2),
  ];
};
const standing = { wreck: wreck(), jetty: jetty(), boat: boat(), fire: fire(), buoy: buoy(), lighthouse: lighthouse() };

const print = (all) => `{
${Object.entries(all).map(([name, skins]) => `  ${JSON.stringify(name)}: [\n${skins.map((s) => `    ${JSON.stringify(s)},`).join('\n')}\n  ],`).join('\n')}
}`;
writeFileSync(new URL('../src/forms.js', import.meta.url), `// Generated by tools/forms.mjs.

// thing: [skin…], skin: [is u a loop?, mesh along u, mesh along v, metal, coat, waves, copies…],
// wave: [coordinate, m, amplitudes over n…]. A negative m stands for sin |m|v. Millimetres.
// copy: [x, y, z, turned about y], for a skin that is there more than once.
export const FORMS = ${print(things)};

// What stands about on the shore (see landmarks.js).
export const STANDING = ${print(standing)};
`);
