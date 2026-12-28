// Sheets bent into shape by standing waves: what forms.mjs and life.mjs draw with. A skin is
//
//     S(u, v) = Σ A · cos(n u) · cos(m v)       (sin m v as well; and sin n u where u is a loop)
//
// with one such sum each for x, y and z. Lengths are millimetres.
import { arc, box, even, ring, SAMPLES } from './series.mjs';

const { PI, cos, sin, min, max, abs, sqrt, hypot } = Math;
export const S = Array.from({ length: SAMPLES }, (_, i) => (i + 0.5) / SAMPLES);
/** Repeatable scatter in 0..1, as in src/psi.js. */
export const scatter = (n) => { const s = sin(n * 12.9898 + 4.1414) * 43758.5453; return s - Math.floor(s); };
const sample = (f) => (typeof f === 'function' ? S.map(f) : S.map(() => f));
export const ramp = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Skin {
  /**
   * n waves along u; a mesh of u × v; what it is made of and covered with. If u is no loop, the sheet
   * closes at both its ends, unless it is `open`. Its waves are tapered unless it is `pure`: smooth all over.
   */
  constructor({ loop = false, open = false, pure = false, n = 24, u = 48, v = 16, metal = 'brass', coat = 'bare', faint = 0.004 }) {
    Object.assign(this, { loop, open, pure, n, u, v, metal, coat, faint, modes: new Map(), copies: [] });
  }

  /** Lays it down again and again, each time moved by x, y, z in mm, turned about y, in radians, and so many times as wide and as tall. */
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
      return n && !this.pure ? a * sin(x) / x : a; // tapered, or sharp edges would ring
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
    return [this.open ? 2 : +this.loop, this.u, this.v, this.metal, this.coat, waves, ...(this.copies.length ? [this.copies] : [])];
  }
}

/** A round thing: the profile [x, radius]… spun about the x axis. */
export function turned(profile, skin = {}) {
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
export const BEAM = 1, BOARD = 1.204; // for the latter u is 4
export function drawn(path, { up = [0, 0, 1], wide, thin = wide, corner = 0, beam = 0, ...skin }) {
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
export const blunt = (r, e = 0.03, f = e) => (s) => {
  const end = min(1, s / e, (1 - s) / f);
  return (typeof r === 'function' ? r(s) : r) * sqrt(max(0, 1 - (1 - end) ** 2));
};
export const circle = (r, x = 0, y = 0, ry = r) => arc(x, y, r, ry, 0, 360, 96);
export const line = (...points) => points;

/** Raises the front of a turned disc by height(right, up), in mm. */
export function emboss(skin, height, rounds = 16) {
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
export const strokes = (lines, w, h) => {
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
export const disc = (R, t, skin, rim = 1.1, low = 0.25) => turned([
  [t / 2 - low, 0], [t / 2 - low, R - rim - 0.3], [t / 2, R - rim], [t / 2, R - 0.25], [t / 2 - 0.25, R],
  [-t / 2 + 0.25, R], [-t / 2, R - 0.25], [-t / 2, R - rim], [low - t / 2, R - rim - 0.3], [low - t / 2, 0],
], { n: 40, u: 80, v: 96, ...skin });

/** Any sheet at all: f(s, v) → [x, y, z], where s runs 0..1 along it and v once round it, 0..2π. */
export function sheet(f, { rounds = 8, ...skin }) {
  const made = new Skin(skin), M = 144, angles = Array.from({ length: M }, (_, j) => 2 * PI * j / M);
  const rows = S.map((s) => angles.map((v) => f(s, v)));
  for (let q = 0; q <= rounds; q++) for (const m of q ? [q, -q] : [0]) {
    const wave = angles.map((v) => (m < 0 ? sin(q * v) : cos(q * v)) * (q ? 2 : 1) / M);
    for (const axis of [0, 1, 2]) made.add(axis, m, rows.map((row) => row.reduce((sum, p, j) => sum + p[axis] * wave[j], 0)));
  }
  return made;
}
