import { BufferAttribute, CustomBlending, DoubleSide, Group, InstancedBufferGeometry, Mesh, OneFactor, ShaderMaterial, SrcAlphaFactor } from 'three';
import { wakeGLSL } from './ground.js';
import { lightGLSL, shedGLSL } from './light.js';
import { atOnce, later } from './later.js';
import { psiGLSL, scatter, TAU } from './psi.js';
import { hazeGLSL } from './sky.js';
import { makeSlots, send } from './slots.js';
import { nets } from './water.js';
import { shared } from './world.js';

// How those who live in rock pools look (who lives where, and what they do there, is told in pools.js). They are tubes and skins,
// bent by waves. Every point of them has two places: one for when they are out, and one for when they have drawn themselves in.
// Whoever is under water is seen where the light comes from that the surface has bent. Of large ones there is a plainer form, too,
// for when they are farther away.

const { sin, cos, exp, hypot, max, min, abs, sign } = Math;
const packet = (kappa, cosine) => exp(kappa * (cosine - 1)); // see psi.js
const mix = (a, b, s) => a + (b - a) * s;
const soft = (s) => { const t = min(1, max(0, s)); return t * t * (3 - 2 * t); };
const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const long = hypot(...a) || 1; return a.map((v) => v / long); };
const still = () => [0, 0, 0, 0];
const DARK = -1000;                // in place of a colour: no body, but what little light there is under one
const MIRROR = -1, WARM = -0.25;    // in place of how clear it is: an eye that throws lamplight back; and what is not wet

/** Collects the points of a body, whose length is about 1: it looks along x, y is up, and z is to its right. */
function sculpt() {
  const lists = { position: [], shut: [], normal: [], coat: [], sway: [] }, index = [];
  const add = (...values) => Object.values(lists).forEach((list, n) => list.push(...values[n]));
  /** The triangles between `rows` rows of `sides` points, each of which is closed in itself. */
  const between = (first, rows, sides) => {
    for (let i = 0; i + 1 < rows; i++) for (let j = 0; j < sides; j++) {
      const a = first + i * sides + j, b = first + i * sides + (j + 1) % sides;
      index.push(a, a + sides, b, b, a + sides, b + sides);
    }
  };
  /** The axes of a tube at s: along it, and two across. */
  const frame = (line, s, up) => {
    const along = unit(minus(line(min(1, s + 0.02)), line(max(0, s - 0.02)))), over = abs(along[0] * up[0] + along[1] * up[1] + along[2] * up[2]) > 0.98 ? [up[1], up[2], up[0]] : up;
    const right = unit(cross(along, over));
    return [along, unit(cross(right, along)), right];
  };
  const body = {
    /**
     * A tube of so many rings. `line(s)`, s 0..1: [x, y, z, how thick, how flat]; `drawn(s)`: the same when it is drawn in; `coat(s, a)`: nm, strength,
     * brightness, how clear; `sways(s)`: how far it is moved, [x, y, z], and how late, in radians.
     */
    tube(rings, sides, { line, drawn = line, coat, sways = still, up = [0, 1, 0] }) {
      const first = lists.position.length / 3;
      for (let i = 0; i < rings; i++) {
        const s = i / (rings - 1), here = line(s), there = drawn(s), [along, over, right] = frame(line, s, up), [, over2, right2] = frame(drawn, s, up);
        const taper = (line(min(1, s + 0.02))[3] - line(max(0, s - 0.02))[3]) / (hypot(...minus(line(min(1, s + 0.02)), line(max(0, s - 0.02)))) || 1);
        const move = sways(s);
        for (let j = 0; j < sides; j++) {
          const a = TAU * j / sides, c = cos(a), d = sin(a), { 3: thick, 4: flat = 1 } = here, { 3: thick2, 4: flat2 = 1 } = there;
          add([0, 1, 2].map((k) => here[k] + thick * (c * flat * over[k] + d * right[k])), [0, 1, 2].map((k) => there[k] + thick2 * (c * flat2 * over2[k] + d * right2[k])),
            unit([0, 1, 2].map((k) => c * over[k] + d * flat * right[k] - taper * along[k])), coat(s, a), move);
        }
      }
      between(first, rings, sides);
      return body;
    },
    /** A skin of so many rows around a pole. `place(s, a)`: where a point of it is, s 0..1 from the pole; `drawn`, `coat` and `sways` as above. */
    skin(rows, sides, { place, drawn = place, coat, sways = still }) {
      const first = lists.position.length / 3;
      for (let i = 0; i < rows; i++) for (let j = 0; j < sides; j++) {
        const s = i / (rows - 1), a = TAU * j / sides, e = 0.02, t = max(0.01, s);
        const n = cross(minus(place(t, a + e), place(t, a - e)), minus(place(min(1, t + e), a), place(max(0, t - e), a)));
        add(place(s, a), drawn(s, a), unit(n), coat(s, a), sways(s, a));
      }
      between(first, rows, sides);
      return body;
    },
    /** Hardly any light gets under it: so wide along x and z. To be made before the body itself. */
    under(along, across, dark = 0.6, sides = 12) {
      const place = (s, a) => [along * s * cos(a), 0.01, across * s * sin(a)];
      return body.skin(4, sides, { place, coat: (s) => [DARK, 0, dark * (0.5 + 0.5 * cos(s * TAU / 2)), 0] });
    },
    build() {
      const geometry = new InstancedBufferGeometry();
      for (const [name, list] of Object.entries(lists)) geometry.setAttribute(name, new BufferAttribute(new Float32Array(list), list.length / (lists.position.length / 3)));
      return geometry.setIndex(index);
    },
  };
  return body;
}

/** An anemone: a column, its mouth, and rings of tentacles. Drawn in, all of it is one drop of jelly. */
function* anemone({ rings, long, thick, wavy, curl, column, arm, tip, beads }, fine) {
  const body = sculpt(), dome = (s, a) => { const e = 1.5 * min(1, s / 0.62), r = 0.55 * cos(e) * (s > 0.62 ? 0.8 : 1); return [r * cos(a), (0.6 - 0.12 * (s > 0.62)) * sin(e), r * sin(a)]; };
  body.under(0.95, 0.95, 0.62);
  // from the foot up to the collar, and over it to the mouth
  body.skin(fine ? 12 : 8, fine ? 22 : 11, {
    place: (s, a) => {
      const up = min(1, s / 0.62), in_ = max(0, (s - 0.62) / 0.38), r = in_ ? 0.5 * (1 - in_) + 0.02 : 0.5 + 0.13 * packet(6, cos(up * 3)) - 0.07 * sin(up * Math.PI);
      return [r * cos(a), in_ ? 0.6 - 0.07 * sin(in_ * 3) + 0.05 * packet(9, cos(3 * (1 - in_))) : 0.6 * up, r * sin(a)];
    },
    drawn: (s, a) => dome(s, a),
    coat: (s, a) => (s > 0.62 ? [arm[0] + 6 * cos(11 * a), arm[1], arm[2] * (1.1 - 0.35 * cos(11 * a) * (s < 0.95)), 0] : [column[0], column[1], column[2] * (0.86 + 0.14 * cos(9 * a) * sin(3 * s)), 0]),
  });
  yield;
  rings.forEach(([all, from, rise], ring) => {
    const many = fine ? all : Math.ceil(all * 0.6);
    for (let n = 0; n < many; n++) {
      const own = 17 * ring + n, a = TAU * (n + 0.5 * (ring % 2) + 0.25 * (scatter(own) - 0.5)) / many, c = cos(a), d = sin(a), reach = long * (0.82 + 0.36 * scatter(own + 0.3)), late = TAU * scatter(own + 0.7), wide = fine ? thick : 1.5 * thick;
      const line = (s) => {
        const e = rise - curl * s, out = from + reach * (sin(rise) - sin(e)) / curl, up = 0.6 + reach * (cos(e) - cos(rise)) / curl; // it bends evenly
        const w = wavy * s * sin(5.2 * s + late);
        return [out * c - w * d, up + 0.6 * wavy * s * cos(4.1 * s + 2 * late), out * d + w * c, wide * (1 - 0.62 * s) * (s > 0.99 ? 0.15 : 1)];
      };
      body.tube(fine ? 6 : 4, fine ? 4 : 3, {
        line, drawn: (s) => [0.2 * c * (1 - s), 0.32 + 0.1 * s, 0.2 * d * (1 - s), 0.02],
        coat: (s) => (s > 0.86 ? tip : [arm[0] + 14 * s, arm[1], arm[2] * (0.75 + 0.5 * s), 0.12 + 0.25 * s]),
        sways: (s) => [0.13 * long * s * s, 0.05 * long * s * s, 0.09 * long * s * s, late + 1.9 * s],
      });
    }
  });
  for (let n = 0; n < (beads && fine ? 16 : 0); n++) {
    const a = TAU * n / 16, at = [0.56 * cos(a), 0.55, 0.56 * sin(a)];
    body.skin(4, 5, {
      place: (s, b) => [at[0] + 0.045 * sin(3 * s) * cos(b), at[1] + 0.045 * cos(3 * s), at[2] + 0.045 * sin(3 * s) * sin(b)],
      drawn: () => [0.4 * cos(a), 0.3, 0.4 * sin(a)], coat: () => beads,
    });
  }
  return body.build();
}

/** A shell that winds itself about an axis, each turn larger than the one before by the same share. `spire`: how far up it climbs; `ends`: where its door is, radians. */
function winding(body, { turns, grows, spire, thick, coat, tilt = 0, ends = 0, from = [0, 0, 0], size = 1, sinks = 0 }) {
  const rings = Math.round(11 * turns) + 1, ct = cos(tilt), st = sin(tilt);
  const line = (down) => (s) => {
    const a = TAU * turns * (s - 1), r = size * exp(grows * a), x = r * cos(a + ends) * 0.42, z = r * sin(a + ends) * 0.42, y = size * spire * (1 - exp(grows * a));
    return [from[0] + x * ct - y * st, from[1] + x * st + y * ct - down, from[2] + z, r * thick * (s < 0.01 ? 0.1 : 1)];
  };
  body.tube(rings, 9, { line: line(0), drawn: line(sinks), coat, up: [-st, ct, 0] });
  return body;
}

const MADE = {
  /** Red jelly at low tide, and a flower under water. */
  beadlet: (fine) => anemone({
    rings: [[15, 0.4, 0.5], [21, 0.5, 0.95]], long: 0.86, thick: 0.068, wavy: 0.05, curl: 1.15,
    column: [484, 0.95, 0.3], arm: [482, 0.9, 0.4], tip: [496, 0.75, 0.56, 0.2], beads: [648, 0.95, 1.3, 0],
  }, fine),
  snakelocks: (fine) => anemone({
    rings: [[13, 0.3, 0.25], [19, 0.42, 0.7], [25, 0.5, 1.1]], long: 1.45, thick: 0.05, wavy: 0.26, curl: 0.9,
    column: [420, 0.4, 0.26], arm: [862, 0.5, 0.46], tip: [1066, 0.8, 0.8, 0.05],
  }, fine),
  /** A ball of spines, every one of which it can turn. */
  * urchin(fine) {
    const many = fine ? 130 : 64, body = sculpt().under(0.72, 0.72, 0.72), ball = (s, a) => [0.42 * sin(2.6 * s) * cos(a), 0.3 + 0.3 * cos(2.6 * s), 0.42 * sin(2.6 * s) * sin(a)];
    body.skin(fine ? 8 : 6, fine ? 16 : 10, { place: ball, coat: (s, a) => [1096, 0.72, 0.1 + 0.03 * cos(10 * a), 0] });
    for (let n = 0; n < many; n++) {
      const s = Math.acos(1 - 1.86 * (n + 0.5) / many) / 2.6, a = 2.39996 * n, e = 2.6 * s + 0.1 * (scatter(n) - 0.5), b = a + 0.2 * (scatter(n + 0.5) - 0.5), root = ball(s, a), way = [sin(e) * cos(b), cos(e), sin(e) * sin(b)], long = 0.4 * (0.75 + 0.4 * scatter(n + 0.2));
      const across = unit(cross(way, [0.3, 0.2, 1]));
      body.tube(3, 3, {
        line: (t) => [...root.map((v, k) => v + way[k] * long * t), (fine ? 0.023 : 0.034) * (1.02 - t)],
        coat: (t) => [mix(1092, 1150, t), 0.66, mix(0.13, 0.5, t * t), 0],
        sways: (t) => [...across.map((v) => 0.07 * t * v), TAU * scatter(n + 0.9)],
      });
      if (n % 40 === 39) yield;
    }
    return body.build();
  },
  /** Five arms, and it can turn any of them up. */
  * star() {
    const body = sculpt().under(0.36, 0.36, 0.4), arm = (a) => packet(3.4, cos(5 * a)), edge = (a) => 0.5 * (0.24 + 0.76 * arm(a) ** 0.7);
    const place = (s, a) => { const r = s * edge(a), over = exp(-7 * r * r); return [r * cos(a), 0.012 + (0.075 + 0.055 * over) * Math.sqrt(max(0, 1 - s ** 3)) * (0.55 + 0.45 * arm(a) + 0.5 * exp(-30 * r * r)), r * sin(a)]; };
    yield;
    return body.skin(10, 60, {
      place, drawn: (s, a) => { const [x, y, z] = place(s, a), r = hypot(x, z), up = 0.5 * max(0, r - 0.2) ** 1.4 * (1 + cos(2 * a + 1)), turn = 0.5 * r * cos(a * 2 + 0.5); return [x * cos(turn) - z * sin(turn), y + up, x * sin(turn) + z * cos(turn)]; },
      coat: (s, a) => { const r = s * edge(a), bumps = cos(74 * r) * cos(5 * TAU * r * sin(2.5 * a)); return [452 + 8 * bumps, 0.76, 0.56 + 0.17 * bumps - 0.1 * s, 0]; },
    }).build();
  },
  /** It clings to the rock, and where it sits it has ground the rock until it fits. */
  * limpet() {
    const ribs = (a) => 1 + 0.045 * cos(13 * a) + 0.03 * cos(19 * a + 1);
    return sculpt().under(0.66, 0.58, 0.5).skin(6, 26, {
      place: (s, a) => { const r = 0.5 * s * ribs(a); return [r * cos(a) + 0.09 * (1 - s), 0.4 * (1 - s ** 1.18), 0.86 * r * sin(a)]; },
      coat: (s, a) => [310 + 40 * cos(13 * a), 0.28, 0.42 + 0.2 * cos(13 * a) * s + 0.1 * cos(16 * s), 0],
    }).build();
  },
  /** Snails. */
  * winkle() {
    return winding(sculpt().under(0.62, 0.55, 0.6), { turns: 2.6, grows: 0.125, spire: 0.62, thick: 0.4, coat: (s, a) => [430, 0.45, 0.4 + 0.1 * cos(3 * a) + 0.05 * cos(90 * s), 0], from: [0.06, 0.26, 0], tilt: 0.35 }).build();
  },
  /** A crab that lives in the shell of a snail. Drawn in, a claw shuts the door. */
  * hermit() {
    const body = winding(sculpt().under(0.6, 0.48, 0.6), { turns: 3.1, grows: 0.105, spire: 0.95, thick: 0.4, coat: (s, a) => [350 + 40 * cos(2 * a + 14 * s), 0.4, 0.42 + 0.12 * cos(3 * a + 22 * s) + 0.06 * cos(120 * s), 0], from: [-0.02, 0.4, 0.02], tilt: 1.12, ends: 2.5, size: 0.86, sinks: 0.1 });
    const red = (bright) => (s) => [462, 0.82, bright * (1 - 0.3 * cos(9 * s)), 0], inside = (at) => () => [...at, 0.03];
    for (const side of [-1, 1]) {
      for (const [n, reach] of [0.5, 0.42].entries()) { // legs that carry it, and its house
        const knee = [0.3 + 0.12 * (1 - n), 0.34, side * (0.24 + 0.1 * n)], foot = [0.36 + reach - 0.32 * n, 0, side * (0.32 + 0.14 * n)], root = [0.17, 0.2, side * 0.08];
        body.tube(7, 5, {
          line: (s) => [...[0, 1, 2].map((k) => (1 - s) ** 2 * root[k] + 2 * s * (1 - s) * (knee[k] * 1.25) + s * s * foot[k]), 0.042 * (1 - 0.75 * s)],
          drawn: inside([0.12, 0.16, side * 0.05]), coat: red(0.75), sways: (s) => [0.13 * s * s, 0.05 * s, 0, side * 1.57 + n * 3.14],
        });
      }
      const big = side > 0 ? 1 : 0.7;             // claws, the right one larger
      body.tube(8, 7, {
        line: (s) => [0.2 + 0.4 * s * big, 0.2 - 0.06 * s + 0.09 * sin(3 * s), side * (0.11 + 0.14 * sin(2.6 * s)), (0.05 + 0.06 * big * packet(3, cos(3.4 * (s - 0.66)))) * (s > 0.99 ? 0.25 : 1), 0.7],
        drawn: (s) => [0.22 + 0.08 * s, side > 0 ? 0.2 - 0.05 * s : 0.12, side > 0 ? 0.05 - 0.1 * s : 0, side > 0 ? 0.1 : 0.03, 0.6],
        coat: (s) => [455, 0.8, 0.9 - 0.25 * cos(30 * s), 0], sways: (s) => [0.03 * s, 0.05 * s, 0.02 * s, 1.1 * side],
      });
      body.tube(4, 4, { line: (s) => [0.24 + 0.14 * s, 0.28 + 0.13 * s, side * (0.045 + 0.02 * s), s > 0.7 ? 0.032 : 0.013], drawn: inside([0.15, 0.2, 0]), coat: (s) => (s > 0.6 ? [300, 0.1, 0.03, 0] : [446, 0.6, 0.9, 0]) }); // eyes on stalks
      body.tube(6, 3, { line: (s) => [0.24 + 0.52 * s, 0.24 + 0.22 * sin(2 * s), side * (0.05 + 0.3 * s * s), 0.012 * (1.1 - s)], drawn: inside([0.15, 0.2, 0]), coat: () => [440, 0.7, 0.8, 0.2], sways: (s) => [0.05 * s, 0.12 * s * s, 0.08 * s * s, 2 * side + s] });
    }
    yield;
    return body.build();
  },
  /** Clear as glass, but for its stripes. Drawn in, it has beaten its tail under itself, and is gone. */
  * prawn() {
    const body = sculpt(), spine = (s) => [0.36 - 0.8 * s, 0.03 + 0.1 * sin(2.9 * s) - 0.12 * s * s, 0], beaten = (s) => { const e = 2.9 * soft((s - 0.35) / 0.65); return s < 0.35 ? spine(s) : [0.08 - 0.17 * sin(e), 0.02 - 0.17 * (1 - cos(e)), 0]; };
    const stripes = (s) => packet(7, cos(TAU * 5.4 * s + 0.6)), thick = (s) => 0.085 * (0.25 + 0.75 * sin(min(1, 0.12 + 1.5 * s) * 1.57)) * (1 - 0.62 * soft((s - 0.4) / 0.6));
    body.tube(17, 8, { line: (s) => [...spine(s), thick(s), 1.35], drawn: (s) => [...beaten(s), thick(s), 1.35], coat: (s) => [mix(330, 462, stripes(s)), 0.4, mix(0.75, 0.3, stripes(s)), mix(0.72, 0.2, stripes(s))], sways: (s) => [0, 0.012 * s, 0, 2 * s] });
    body.tube(6, 3, { line: (s) => [0.36 + 0.24 * s, 0.07 + 0.05 * s, 0, 0.02 * (1.05 - s), 1.6], coat: () => [420, 0.4, 0.6, 0.4] }); // its beak
    for (const side of [-1, 1]) {
      body.tube(3, 4, { line: (s) => [0.33 + 0.02 * s, 0.075 + 0.02 * s, side * (0.05 + 0.045 * s), s > 0.4 ? 0.03 : 0.012], coat: () => [300, 0.1, 0.04, MIRROR] }); // eyes
      for (const [n, long] of [1.1, 0.72, 0.4].entries()) { // feelers, longer than itself
        body.tube(9, 3, { line: (s) => [0.36 + long * s * cos(1.1 * s * (n + 1) * 0.55), 0.05 + 0.24 * s * sin(1.4 * s + 0.5 * n) - 0.03 * n, side * (0.03 + long * s * s * (0.45 - 0.12 * n)), 0.0065], coat: (s) => [470, 0.6, 0.75, 0.45 + 0.2 * s], sways: (s) => [0.02 * s, 0.09 * s * s, 0.06 * s * s, 1.3 * side + n + 1.4 * s] });
      }
      for (let n = 0; n < 5; n++) { // legs to walk on, banded blue and yellow, and to swim with
        const x = 0.2 - 0.085 * n, long = n < 2 ? 0.2 : 0.17;
        body.tube(5, 3, { line: (s) => [x + 0.1 * s * (1 - 0.35 * n), -0.03 - long * s, side * (0.03 + 0.11 * sin(2.3 * s)), 0.011 * (1.15 - 0.6 * s)], drawn: (s) => [x - 0.1 * s, -0.03 - 0.05 * s, side * 0.03, 0.008], coat: (s) => (cos(9 * s + n) > 0 ? [646, 0.8, 0.8, 0.15] : [900, 0.85, 1, 0.15]), sways: (s) => [0.05 * s, 0.02 * s, 0, 1.25 * n + 1.57 * side] });
        body.tube(3, 3, { line: (s) => [-0.12 - 0.075 * n - 0.03 * s, 0.03 - 0.02 * n - 0.09 * s, side * 0.035, 0.018 * (1.1 - s), 0.4], drawn: (s) => [...beaten(0.6 + 0.08 * n), 0.004], coat: () => [350, 0.3, 0.8, 0.5], sways: (s) => [0.05 * s, 0, 0, 0.9 * n] });
      }
      body.tube(4, 4, { line: (s) => { const [x, y] = spine(1); return [x + 0.02 - 0.15 * s, y - 0.01 * s, side * 0.075 * s, 0.012 + 0.045 * sin(2.6 * s), 0.25]; }, drawn: (s) => { const [x, y] = beaten(1); return [x + 0.12 * s, y - 0.02 * s, side * 0.07 * s, 0.012 + 0.04 * sin(2.6 * s), 0.25]; }, coat: (s) => [mix(400, 640, s), 0.6, 0.6, 0.35] }); // its fan
    }
    yield;
    return body.build();
  },
  /** A small fish that lies on the bottom, propped up on its fins. */
  * goby() {
    const body = sculpt().under(0.42, 0.13, 0.55), blotch = (s, a) => cos(21 * s + 1.5 * cos(3 * a)) * cos(2 * a + 5 * s);
    const sways = (s) => [0, 0, 0.11 * s * s, 5.4 * s];
    body.tube(15, 9, {
      line: (s) => [0.46 - 0.86 * s, 0.075 + 0.02 * sin(3 * s), 0, 0.093 * (0.22 + sin(min(1.57, 6 * s + 0.35))) * (1 - 0.86 * s) ** 0.8, 0.92 + 0.3 * s],
      coat: (s, a) => [360 + 30 * blotch(s, a), 0.42, cos(a) > -0.2 ? 0.34 + 0.2 * blotch(s, a) : 0.7, 0], sways,
    });
    for (const side of [-1, 1]) {
      body.tube(4, 6, { line: (s) => [0.36 + 0.015 * s, 0.135 + 0.022 * s, side * 0.045, 0.028 * (1.05 - 0.5 * s)], coat: (s) => (s > 0.5 ? [300, 0.1, 0.03, 0] : [900, 0.6, 0.9, 0]) });  // eyes
      body.tube(4, 5, { line: (s) => [0.24 - 0.14 * s, 0.06 - 0.03 * s, side * (0.07 + 0.13 * s), 0.02 + 0.05 * sin(2.4 * s), 0.16], coat: (s) => [350, 0.35, 0.6 + 0.2 * cos(24 * s), 0.35], sways: (s) => [0.01, 0.045 * s, 0, 2 * side], up: [0.4, 1, 0] });
    }
    body.tube(8, 4, { line: (s) => [0.2 - 0.5 * s, 0.14 + 0.055 * sin(3.1 * s) ** 0.6 * (0.8 + 0.2 * cos(19 * s)), 0, 0.012, 3.4], coat: (s) => [355, 0.4, 0.55 + 0.25 * cos(26 * s), 0.35], sways: (s) => sways(0.3 + 0.58 * s) }); // fins on its back
    body.tube(4, 4, { line: (s) => [-0.38 - 0.13 * s, 0.075, 0, 0.012, 1.4 + 5 * s], coat: (s) => [355, 0.4, 0.6 + 0.2 * cos(20 * s), 0.35], sways: () => sways(1) });
    yield;
    return body.build();
  },
  /** A shore crab. It walks sideways, along z. */
  * crab() {
    const body = sculpt().under(0.46, 0.6, 0.55), front = (a) => packet(4, cos(a));
    body.skin(9, 26, {
      place: (s, a) => { const e = 3 * s, r = sin(e) * (1 + 0.05 * front(a) * cos(16 * a)); return [0.31 * r * cos(a) * (1 - 0.18 * (cos(a) < 0) * cos(a) ** 2), 0.19 + 0.11 * cos(e) * (cos(e) > 0 ? 1 : 0.7), 0.42 * r * sin(a) * (1 - 0.16 * cos(a + 3.14))]; },
      coat: (s, a) => [862 + 30 * cos(3 * a) * sin(5 * s), 0.55, s > 0.62 ? 0.6 : 0.15 + 0.06 * cos(7 * s) * cos(4 * a), 0],
    });
    for (const side of [-1, 1]) {
      for (let n = 0; n < 4; n++) {
        const w = 0.5 - 0.62 * n, c = sin(w), d = cos(w) * side, root = [0.17 * c + 0.06 - 0.05 * n, 0.17, 0.3 * d];
        body.tube(8, 4, {
          line: (s) => { const out = 0.52 * s; return [root[0] + out * c * 1.1, 0.17 + 0.17 * sin(2.4 * s) - 0.26 * s ** 2.2 + 0.03, root[2] + out * d, 0.038 * (1 - 0.8 * s ** 1.5), 0.7]; },
          drawn: (s) => { const out = 0.26 * sin(2.2 * s); return [root[0] + out * c, 0.14 - 0.07 * s, root[2] + out * d, 0.034 * (1 - 0.7 * s), 0.7]; },
          coat: (s) => [874, 0.52, 0.19 + 0.07 * cos(17 * s), 0], sways: (s) => [0.015 * s, 0.045 * s * s, 0.085 * s * s, 1.57 * n + (side > 0 ? 0 : 3.14)],
        });
      }
      body.tube(9, 7, { // claws, folded before its mouth
        line: (s) => { const e = 2.5 * s; return [0.2 + 0.25 * sin(e * 0.9), 0.17 + 0.03 * sin(e), side * (0.27 + 0.14 * sin(1.7 * e) - 0.2 * s), 0.036 + 0.042 * packet(3.5, cos(3.2 * (s - 0.72))) * (s > 0.99 ? 0.1 : 1), 0.75]; },
        coat: (s) => [874, 0.52, s > 0.8 ? 0.1 : 0.24 + 0.07 * cos(12 * s), 0], sways: (s) => [0.012 * s, 0.03 * s, 0, 2 * side],
      });
      body.tube(3, 4, { line: (s) => [0.3 + 0.02 * s, 0.22 + 0.04 * s, side * 0.09, 0.022], coat: () => [300, 0.1, 0.03, 0] });
    }
    yield;
    return body.build();
  },
  /** Green ribbons. Out of the water they lie flat, all combed one way. */
  * ribbons() {
    const body = sculpt().under(0.4, 0.4, 0.4);
    for (let n = 0; n < 24; n++) {
      const a = TAU * scatter(n + 0.1), r = 0.2 * scatter(n + 0.6), long = 0.4 + 0.6 * scatter(n + 0.3), lean = 0.35 + 0.5 * scatter(n + 0.8), late = 2.4 * scatter(n + 0.45), wide = 0.014 + 0.03 * scatter(n + 0.55) ** 2, c = cos(a), d = sin(a), tone = scatter(n + 0.95);
      body.tube(7, 4, {
        line: (s) => [r * c + lean * s * s * c + 0.11 * s * sin(6 * s + late), long * s * (1 - 0.42 * s), r * d + lean * s * s * d + 0.1 * s * sin(5 * s + 2 * late), wide * (0.35 + 0.65 * sin(2.8 * s + 0.2)) * (s > 0.99 ? 0.4 : 1), 0.12],
        drawn: (s) => [r * c + long * s, 0.016 + 0.012 * scatter(n) + 0.012 * sin(7 * s + late), r * d + 0.24 * s * d, wide * (1.02 - s ** 3), 0.16],
        coat: (s) => [1350 + 14 * tone, 0.34, (0.1 + 0.2 * s) * (0.7 + 0.6 * tone), 0.35], sways: (s) => [0.16 * s * s, 0, 0.1 * s * s, late + 2.2 * s], up: [d, 0.2, -c],
      });
    }
    yield;
    return body.build();
  },
  /** Bladder wrack: straps that fork, with bubbles of air in them that carry them up when the tide comes. */
  * wrack(fine) {
    const body = sculpt().under(0.5, 0.5, 0.45), brown = (dark) => (s) => [446 - 6 * s, 0.62, dark * (0.7 + 0.6 * s * s), 0];
    for (let n = 0; n < 7; n++) {
      const a = TAU * (n + 0.6 * scatter(n + 0.2)) / 7, long = 0.5 + 0.35 * scatter(n + 0.4), late = 2 * scatter(n + 0.7), way = 0.7 * (scatter(n + 0.9) - 0.5);
      const at = (s, fork, flat) => { // up in the water, or down on the rock
        const e = a + fork * 0.42 * max(0, s - 0.4) + (flat ? way : 0), out = long * s * (flat ? 1 : 0.42), up = flat ? 0.02 + 0.02 * scatter(n) + 0.018 * sin(8 * s + late) : long * s * 1.05;
        return [out * cos(e), up, out * sin(e)];
      };
      for (const fork of [-1, 1]) {
        const strap = (flat) => (s) => { const t = fork < 0 ? s : 0.38 + 0.62 * s; return [...at(t, fork, flat), (0.032 + 0.02 * soft((t - 0.75) / 0.2)) * (s > 0.99 ? 0.3 : 1), 0.2]; };
        body.tube(fine ? 8 : 6, fine ? 4 : 3, { line: strap(false), drawn: strap(true), coat: brown(0.15), sways: (s) => { const t = fork < 0 ? s : 0.38 + 0.62 * s; return [0.13 * t * t, 0.02 * t, 0.09 * t * t, late + 1.7 * t]; }, up: [-sin(a), 0.3, cos(a)] });
        if (fine) for (const s of [0.58, 0.72]) for (const side of [-1, 1]) {
          const bubble = (flat) => (u, b) => { const [x, y, z] = at(s, fork, flat), r = 0.024; return [x + r * sin(3 * u) * cos(b) - side * 0.024 * sin(a), y + 0.75 * r * cos(3 * u), z + r * sin(3 * u) * sin(b) + side * 0.024 * cos(a)]; };
          body.skin(4, 5, { place: bubble(false), drawn: bubble(true), coat: () => [422, 0.55, 0.22, 0], sways: () => [0.13 * s * s, 0.02 * s, 0.09 * s * s, late + 1.7 * s] });
        }
      }
      if (n % 3 === 2) yield;
    }
    return body.build();
  },
  /**
   * Your right hand, in m, its index finger stretched out: the tip of that is where the hand is said to be. From there it goes up, and along x
   * to where your shoulder is. Your thumb is where z > 0.
   */
  * hand() {
    const body = sculpt(), skin = (bright = 1, red = 0) => [404 + 16 * red, 0.42 + 0.1 * red, 0.47 * bright, WARM], nail = [378, 0.3, 0.6, WARM];
    /** A line that sets out from a place and turns evenly from one angle to another, so many m long. */
    const bent = ([x, y, z], from, to, long) => (s) => { const e = to - from, a = from + e * s; return [x + long * (sin(a) - sin(from)) / e, y + long * (cos(from) - cos(a)) / e, z]; };
    /** A line from p to q that sets out towards u and comes in from v. */
    const drawn = (p, u, v, q) => (s) => [0, 1, 2].map((k) => (1 - s) ** 3 * p[k] + 3 * s * (1 - s) ** 2 * u[k] + 3 * s * s * (1 - s) * v[k] + s ** 3 * q[k]);
    const tapers = (s) => Math.sqrt(min(1, 0.03 + 8 * s)), fold = (s, at) => packet(26, cos(3 * (s - at)));
    const index = bent([0, 0, 0], 1.24, 0.6, 0.09), [kx, ky] = index(1);
    const farther = 1.3;           // it goes on into the hand
    body.tube(20, 12, {            // with a nail at its end, and folds over its joints
      line: (t) => { const s = farther * t, [x, y, z] = index(s), root = soft((s - 1) / 0.3); return [x, y - 0.011 * root, z - 0.006 * root, (0.0073 + 0.0021 * min(1, s) + 0.0008 * (fold(s, 0.3) + fold(s, 0.62))) * tapers(s) * (1 - 0.5 * root), 0.95]; },
      coat: (t, a) => { const s = farther * t; return cos(a) > 0.4 && s > 0.03 && s < 0.16 ? nail : skin(1 - 0.14 * (fold(s, 0.3) + fold(s, 0.62)) * max(0, cos(a)), 0.7 * (1 - min(1, s)) ** 2); },
    });
    const hand = bent([kx - 0.008, ky - 0.004, -0.029], 0.6, 0.5, 0.1), [wx, wy] = hand(1), arm = bent([wx, wy, -0.029], 0.5, 0.76, 0.5);
    body.skin(18, 18, {            // the back of the hand: a row of knuckles, narrower towards the wrist, and on it goes into the sleeve
      place: (t, a) => {
        const d = 0.19 * t ** 1.5, s = min(1, d / 0.1), [x, y, z] = d < 0.1 ? hand(s) : arm((d - 0.1) / 0.5), fore = soft((d - 0.09) / 0.1), side = sin(a), blunt = Math.sqrt(min(1, 0.16 + 5 * s));
        const wide = (mix(0.037, 0.0262, soft(s)) + 0.0045 * fore) * blunt, high = (mix(0.0125, 0.0185, soft(s)) + 0.0055 * fore) * blunt;
        const ridge = 0.0022 * (1 - soft(1.5 * s)) * cos(TAU * (z + wide * side) / 0.0195) * max(0, cos(a));
        return [x + 0.013 * (1 - s) ** 2 * max(0, -side) ** 1.5, y + (high + ridge) * cos(a) - 0.004 * (1 - s) * side * side, z + wide * side];
      },
      coat: (t, a) => { const s = min(1, 1.9 * t ** 1.5); return skin(0.98 - 0.07 * (1 - s) * cos(TAU * (0.037 * sin(a) + 0.029) / 0.0195) ** 2 * (cos(a) > 0), 0.3 * (1 - s)); },
    });
    for (let n = 0; n < 3; n++) {  // the other fingers, half curled
      const p = [kx + 0.001 + 0.0055 * n * n / 2, ky - 0.0035 - 0.0018 * n, -0.0185 * (n + 1) - 0.001], less = 1 - 0.07 * n - 0.1 * (n === 2);
      const curls = drawn(p, [p[0] - 0.052 * less, p[1] - 0.003, p[2]], [p[0] - 0.045 * less, p[1] - 0.06 * less, p[2] + 0.001], [p[0] + 0.012, p[1] - 0.042 * less, p[2] + 0.002]);
      body.tube(12, 10, { line: (s) => [...curls(s), (0.0096 - 0.0016 * s) * less * (s > 0.99 ? 0.4 : 1) * (1 + 0.07 * fold(s, 0.42))], coat: (s) => skin(0.97 - 0.3 * s, 0.5 * fold(s, 0.42)), up: [0, 0, 1] });
    }
    const thumb = drawn([kx - 0.017, ky - 0.026, 0.0145], [kx + 0.004, ky - 0.024, 0.021], [kx + 0.038, ky - 0.006, 0.02], [kx + 0.084, ky + 0.042, -0.032]);
    body.tube(17, 11, {            // its ball is part of the palm
      line: (s) => [...thumb(s), (0.0092 + 0.0098 * soft(1.35 * s) - 0.011 * soft((s - 0.72) / 0.28) + 0.0007 * fold(s, 0.36)) * tapers(s), 0.95],
      coat: (s, a) => (cos(a - 0.5) > 0.45 && s > 0.03 && s < 0.17 ? nail : skin(0.97 - 0.12 * fold(s, 0.36) * max(0, cos(a)), 0.5 * (1 - s) ** 2)),
    });
    yield;
    for (let n = 0; n < 16; n++) { // and a sailor's sleeve
      const from = 0.13 + 0.0545 * n;
      body.tube(3, 24, { line: (s) => { const t = from + 0.0545 * s; return [...arm(t), 0.0325 + 0.016 * t + 0.0011 * cos(37 * t), 0.92]; }, coat: () => (n % 2 ? [622, 0.8, 0.2, WARM] : [300, 0.4, 0.56, WARM]) });
    }
    return body.build();
  },
};

const material = () => new ShaderMaterial({
  side: DoubleSide, uniforms: shared, transparent: true,
  blending: CustomBlending, blendSrc: OneFactor, blendDst: SrcAlphaFactor, // it lets through a share of what is behind
  vertexShader: /* glsl */ `
    ${psiGLSL}${hazeGLSL}${wakeGLSL}
    uniform vec3 uEye, uLamp;
    uniform float uTime;
    attribute vec3 shut;      // where each point is when it is drawn in
    attribute vec4 coat;      // nm, strength, brightness, how clear it is
    attribute vec4 sway;      // how far it is moved, and how late
    attribute vec4 place;     // where it stands; its size
    attribute vec4 turn;      // which way it looks, and how the ground rises there
    attribute vec4 state;     // how far it is drawn in; where in its beat it is; how much of the lamp's light gets there; how high the water stands
    attribute vec4 own;       // another colour, nm; how much brighter; how strongly it moves; how much of it there is to see
    varying vec3 vAt, vNormal;
    varying vec4 vCoat, vHaze;
    varying vec4 vSeen;       // how much there is to see of it, how much of the beam gets there, through how much water you see it, and how deep it is
    void main() {
      vec3 up = normalize(vec3(-turn.z, 1., -turn.w)), fore = vec3(turn.x, 0., turn.y);
      fore = normalize(fore - up * dot(fore, up));
      mat3 basis = mat3(fore, up, cross(fore, up));
      vec3 p = mix(position, shut, state.x) + (1. - state.x) * own.z * sway.xyz * psi(1., state.y - sway.w).x;
      vec3 at = place.xyz + place.w * (basis * p), seen;
      if (coat.x < -500.) at.xz -= .16 * place.w * state.z * uLamp.xz / max(.45, uLamp.y); // it falls to the other side
      float deep = state.w - at.y;
      vAt = at;
      vNormal = basis * normal;
      vCoat = vec4(coat.x + own.x, coat.y, coat.z * own.y * (coat.x < -500. ? 1. : mix(.5, 1., smoothstep(0., .5, p.y))), coat.w); // darker near the ground
      vSeen = vec4(uPsi * own.w, state.z, 0., max(0., deep));
      if (deep > 0.) {        // where on the water you see it
        vec2 off = at.xz - uEye.xz;
        float far = length(off) + 1e-4, high = max(.05, uEye.y - state.w), x = far * high / (high + deep / 1.33);
        for (int i = 0; i < 4; i++) { float s = x / sqrt(x * x + high * high) / 1.33; x = far - deep * s / sqrt(1. - s * s); }
        vec3 skin = vec3(uEye.xz + off / far * x, state.w).xzy, v = normalize(skin - uEye);
        vSeen.z = length(at - skin);
        vSeen.x *= 1. - fresnel(v.y, 1.33);
        vec2 tilts = psi(.006, 41. * skin.x + 23. * skin.z + 3.1 * uTime).x * vec2(.87, .49) + psi(.006, -29. * skin.x + 47. * skin.z - 3.7 * uTime).x * vec2(-.52, .85);
        if (far < 3.) tilts += .7 * wake(skin.xz, .55, .6);          // rings go over it, and all below trembles: as in rock.js
        skin.xz -= .087 * deep * tilts;
        seen = skin + v * (.02 * vSeen.z - .012 - .03 * length(skin - uEye));   // before the water, whichever wave stands there
      } else seen = at + normalize(uEye - at) * .012;
      // your hand is before all that is under water, and its far side behind its near one, where only one of them is under water
      if (abs(coat.w - (${WARM})) < .1) seen += (dot(vNormal, at - uEye) > 0. ? .045 : deep > 0. ? 0. : -.03) * normalize(at - uEye);
      vHaze = haze(at - uEye, state.z);
      gl_Position = projectionMatrix * viewMatrix * vec4(seen, 1.);
    }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}${lightGLSL}
    uniform vec3 uEye, uLamp;
    uniform float uBeam, uFill, uTime;
    uniform vec2 uPlot;
    ${nets.glsl}${shedGLSL}
    varying vec3 vAt, vNormal;
    varying vec4 vCoat, vHaze;
    varying vec4 vSeen;
    void main() {
      if (vCoat.x < -500.) { gl_FragColor = vec4(0., 0., 0., 1. - vSeen.x * vCoat.z * (.55 + .45 * vSeen.y)); return; }
      vec3 v = normalize(vAt - uEye), n = normalize(vNormal);
      if (dot(n, v) > .1) n = -n;
      float facing = dot(n, uLamp), net = 1.;
      if (vSeen.w > .01) { vec2 slope, aside; net = mix(1., nets(vAt.xz + uPlot, .5 * vSeen.w + .03, length(fwidth(vAt.xz)), slope, aside), .6); }
      vec3 coat = film(vCoat.x, vCoat.y) * vCoat.z, p = vAt;
      vec3 light = coat * (uFill * (.34 + .42 * (.5 + .5 * n.y)) + uBeam * vSeen.y * net * (.26 * (.5 + .5 * facing) + .84 * max(0., facing)));
      float dusk = smoothstep(.75, .25, uFill);
      if (dusk > 0.) {
        light += coat * (8. * dusk * shed(p, n) + 2.2 * torch(p, n));
        if (vCoat.w < -.5) { vec3 way = normalize(uTorch.xyz - p); light += 5. * film(905., .9) * torch(p, way) * packet(5., -dot(v, way)); }
      }
      float dry = vCoat.w < -.1 && vCoat.w > -.5 ? 1. : 0.;                         // all but your hand are wet
      light += mix(.35 * packet(70., dot(n, normalize(uLamp - v))), .035 * packet(14., dot(n, normalize(uLamp - v))), dry) * uBeam * vSeen.y;
      light *= exp(-vSeen.z * vec3(1.15, .45, .38));
      float much = vSeen.x * (1. - max(0., vCoat.w) * smoothstep(.1, .9, abs(dot(n, v))));    // what is clear shows its rim
      gl_FragColor = vec4(encode(mix(vHaze.rgb, light, vHaze.a)) * much, 1. - much);
    }`,
});

/** `most`: how many of each kind there can be, { kind: number }, or [number, and so many more of its plainer form]. */
export function makeDwellers(most) {
  const look = material(), group = new Group(), kinds = {};
  for (const [name, all] of Object.entries(most)) [all].flat().forEach((many, plain) => {
    const come = name === 'limpet' ? (work) => atOnce(work()) : later; // one is there from the first, so that what draws them all can be made ready
    come(function* () {
      const geometry = yield* MADE[name](!plain), slots = makeSlots(geometry, many, { place: 4, turn: 4, state: 4, own: 4 }), mesh = new Mesh(geometry, look);
      mesh.frustumCulled = mesh.matrixAutoUpdate = mesh.visible = false;
      mesh.renderOrder = 1.4;      // over rock that is seen through the sea
      geometry.instanceCount = 0;
      group.add(mesh);
      kinds[plain ? `plain ${name}` : name] = { geometry, slots, mesh, count: 0, many };
    });
  });
  return {
    mesh: group, kinds,
    /** Whoever is put after this, shows. */
    clear() { for (const one of Object.values(kinds)) one.count = 0; },
    /**
     * One of a kind: { x, y, z, size, way, gx, gz, shut, beat, sun, level, hue, bright, lively, seen }, seen from you. `plain`: from afar.
     * Tells whether there was room for it.
     */
    put(name, { x, y, z, size, way = 0, gx = 0, gz = 0, shut = 0, beat = 0, sun = 1, level = -9, hue = 0, bright = 1, lively = 1, seen = 1 }, plain = false) {
      const kind = (plain && kinds[`plain ${name}`]) || kinds[name];
      if (!kind || kind.count === kind.many) return false;
      const n = kind.count++, { slots } = kind;
      slots.place.setXYZW(n, x, y, z, size);
      slots.turn.setXYZW(n, cos(way), sin(way), gx, gz);
      slots.state.setXYZW(n, shut, beat % TAU, sun, level);
      slots.own.setXYZW(n, hue, bright, lively, seen);
      return true;
    },
    send() {
      for (const { geometry, slots, mesh, count } of Object.values(kinds)) {
        geometry.instanceCount = count;
        mesh.visible = count > 0;
        if (count) send(slots, count);
      }
    },
  };
}

/** For whoever wants to look at one of them at once. */
export const made = (name, fine = true) => atOnce(MADE[name](fine));
export const KINDS = Object.keys(MADE);
