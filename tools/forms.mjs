// Writes src/forms.js: every solid thing in the app, as wave amplitudes. A thing is a few skins, sheets
// bent into shape by standing waves (see skins.mjs). The outlines below stay here: the app gets
// amplitudes. Run `npm run spectra` after a change. Lengths are millimetres.
import { writeFileSync } from 'node:fs';
import { MOUTH, PIPES } from '../src/organ.js';
import { LETTERS } from './letters.mjs';
import { birds, deer, dog, rabbit, seal, strewn, valve } from './life.mjs';
import { arc, even } from './series.mjs';
import { BEAM, blunt, BOARD, circle, disc, drawn, emboss, line, ramp, S, scatter, sheet, Skin, strokes, turned } from './skins.mjs';

const { PI, cos, sin, min, max, abs, sqrt, hypot } = Math;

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
  'tealight cup': [
    turned([[0, 0], [0, 17.6], [0.7, 18.7], [15.2, 19.2], [15.8, 20.2], [16.3, 19.9], [15.7, 18.8], [1.5, 18.3], [0.8, 17.4], [0.8, 0]],
      { n: 44, u: 72, v: 56, metal: 'aluminium', coat: 'dull' }).swell(28, (s) => 0.16 * ramp(0.26, 0.3, s) * ramp(0.74, 0.7, s)).crumple('out', 2.2, { waves: 2, rounds: 3, seed: 12 }),
    turned([[0.6, 0], [0.7, 5.2], [1.3, 5.2], [1.7, 1.4], [3, 1.1], [3, 0]], { u: 16, v: 20, metal: 'iron', coat: 'rusty' }),
    drawn(line([1.5, 0, 0], [5, 0.3, 0.2], [7.6, 1.6, 0.6]), { wide: blunt(0.7, 0.08), u: 12, v: 8, metal: 'wood', coat: 'black' }),
  ],
  'rusty bolt': [
    turned([[0, 0], [0, 8], [0.6, 9.2], [1.2, 9.8], [6.4, 9.8], [7.2, 9], [7.2, 0]], { n: 32, u: 36, v: 48, metal: 'iron', coat: 'rusty' })
      .swell(6, (s) => 0.62 * ramp(0.16, 0.4, s) * ramp(0.86, 0.62, s)).swell(12, (s) => 0.17 * ramp(0.16, 0.4, s) * ramp(0.86, 0.62, s)).placed(0, 0, [-27, 0, 0]),
    drawn(line([-21, 0], [24, 0]), { wide: blunt((s) => 4.7 + 0.42 * ramp(0.36, 0.4, s) * cos(2 * PI * 26 * s), 0.03), n: 72, u: 130, v: 14, metal: 'iron', coat: 'rust' })
      .crumple('out', 0.35, { waves: 7, rounds: 3, seed: 5 }),
  ],
  'spring': [
    drawn(Array.from({ length: 420 }, (_, i) => {
      const t = i / 419, a = 2 * PI * 9 * t, x = 44 * t - 22 + 0.4 * sin(5 * t);
      return [x, 7 * cos(a) + 5 * t * t, 7 * sin(a)];
    }), { up: [1, 0, 0], wide: blunt(1.15, 0.004), n: 56, u: 260, v: 8, metal: 'iron', coat: 'rusty' }),
  ],
  'scrap of can': [0.16, -0.16].map((z, side) =>
    drawn(line([-23, 0, z], [22, 0, z]), { wide: 0.12, thin: blunt((s) => 12.5 + 4 * sin(5 * s + 1) + 2.2 * sin(17 * s) + 1.2 * sin(41 * s), 0.05), corner: 0.11, n: 40, u: 64, v: 48,
      metal: 'aluminium', coat: side ? 'bare' : 'faded red' }).crumple(2, 6, { waves: 5, rounds: 3, seed: 23 }).crumple(1, 3, { waves: 5, rounds: 1, seed: 6 })),
  'lighter': [
    drawn(line([0, -40, 0], [0, 16, 0]), { up: [0, 0, 1], wide: blunt(6.2, 0.04), thin: blunt(12.4, 0.03), corner: 0.05, n: 32, u: 40, v: 40, metal: 'plastic', coat: 'orange plastic' }),
    drawn(line([0, 14, 0], [0, 27, 0]), { up: [0, 0, 1], wide: blunt(6.5, 0.03), thin: blunt((s) => 12.7 - 1.4 * s, 0.03), corner: 0.05, u: 24, v: 40, metal: 'iron', coat: 'rusty' }),
    turned([[-3, 0], [-3, 4.6], [-2.5, 5.2], [2.5, 5.2], [3, 4.6], [3, 0]], { n: 24, u: 24, v: 72, metal: 'iron', coat: 'dull' }).swell(24, (s) => 0.35 * ramp(0.3, 0.4, s) * ramp(0.7, 0.6, s)).placed(1, 90, [4, 28, 0]),
    drawn(line([-3, 26, 0], [-9, 29.5, 0], [-13.6, 29.8, 0]), { up: [0, 0, 1], wide: blunt(4.8, 0.05), thin: blunt(1.6, 0.05), corner: 0.08, u: 16, v: 16, metal: 'plastic', coat: 'black' }),
  ],
  'safety pin': [
    drawn([[22, 4.2, 0], [6, 4, 0], [-14, 3.6, 0], ...arc(-18, 0.6, 3, 3, 88, 352, 24).map(([x, y], i) => [x, y, 0.06 * i]), [-6, -2.6, 1.2], [6, -6, 0.9], [23, -10.6, 0.4]],
      { wide: blunt((s) => 0.72 * (1 - 0.7 * ramp(0.94, 1, s)), 0.008), n: 64, u: 130, v: 8, metal: 'brass', coat: 'grimy' }),
    drawn(line([17.6, 3.4, 0], [28.6, 2.6, 0]), { wide: blunt(1.2, 0.08), thin: blunt((s) => 3.4 - 1.2 * s, 0.16), u: 20, v: 16, metal: 'brass', coat: 'grimy' }),
  ],
  'sardine lid': [
    drawn(Array.from({ length: 160 }, (_, i) => {
      const t = i / 159, a = 2 * PI * 2.4 * min(1, t / 0.76), r = 10.5 - 5.4 * min(1, t / 0.76);
      const out = 0.24 - t; // the last of it is still flat
      return out > 0 ? [10.5 - 34 * out / 0.24, 0, 0] : [10.5 * 1 + r * sin(2 * PI * 2.4 * (t - 0.24) / 0.76) * 1, 0, 10.5 - r * cos(2 * PI * 2.4 * (t - 0.24) / 0.76) * 1 + 0 * a];
    }), { up: [0, 1, 0], wide: blunt(29, 0.012), thin: 0.3, corner: 0.11, n: 48, u: 160, v: 24, metal: 'iron', coat: 'faded gold' }),
    drawn(line([10.5, -48, 10.5], [10.5, 31, 10.5]), { up: [1, 0, 0], wide: blunt(1.5, 0.02), u: 20, v: 10, metal: 'iron', coat: 'dull' }),
    drawn(circle(8, 0, -56, 9), { loop: true, wide: 1.5, u: 40, v: 10, metal: 'iron', coat: 'dull' }).placed(0, 0, [10.5, 0, 10.5]),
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
  'whistle': [
    turned([[-8.6, 0], [-8.6, 8.4], [-8.1, 10.4], [-7.4, 11], [7.4, 11], [8.1, 10.4], [8.6, 8.4], [8.6, 0]], { n: 32, u: 44, v: 48, metal: 'nickel', coat: 'worn' }).placed(1, 90),
    drawn(line([-1, 7, 0], [31, 7.4, 0]), { up: [0, 0, 1], wide: blunt((s) => 8.6 - 0.8 * s, 0.02), thin: blunt((s) => 4 - 1.2 * s, 0.02), corner: 0.1, n: 28, u: 36, v: 32, metal: 'nickel', coat: 'worn' }),
    drawn(line([29.6, 7.4, 0], [31.4, 7.4, 0]), { up: [0, 0, 1], wide: 6.4, thin: 1.5, corner: 0.1, u: 6, v: 24, metal: 'plastic', coat: 'black' }),
    drawn(line([8.4, 10.9, 0], [14.4, 10.6, 0]), { up: [0, 0, 1], wide: blunt(7.2, 0.05), thin: blunt(0.55, 0.05), corner: 0.1, u: 12, v: 24, metal: 'plastic', coat: 'black' }),
    drawn(circle(2.6, -12.4), { loop: true, wide: 0.9, u: 24, v: 8, metal: 'nickel', coat: 'worn' }),
    drawn(circle(7.4, -20.4, -1.5), { loop: true, wide: 0.8, u: 48, v: 8, metal: 'nickel', coat: 'worn' }).placed(0, 62, [0, 0, 0]),
  ],
  'padlock': [
    drawn(line([0, -20, 0], [0, 15, 0]), { up: [0, 0, 1], wide: blunt(7.6, 0.08), thin: blunt((s) => 20.5 - 2.5 * (1 - s) ** 2, 0.08), corner: 0.1, n: 36, u: 52, v: 48, metal: 'brass', coat: 'verdigris' }),
    drawn([[-12.5, 12], [-12.5, 24], ...arc(0, 25, 12.5, 13.5, 180, 0, 32), [12.5, 24], [12.5, 12]], { wide: 3.3, n: 32, u: 72, v: 16, metal: 'iron', coat: 'rusty' }),
    turned([[7.2, 0], [7.2, 6.8], [8.2, 6.6], [8.4, 5.6], [8.2, 0]], { u: 20, v: 32, metal: 'brass', coat: 'grimy' }).placed(1, -90, [0, -4, 0]),
    turned([[8, 0], [8, 2.3], [8.6, 2.1], [8.6, 0]], { u: 10, v: 20, metal: 'plastic', coat: 'black' }).placed(1, -90, [0, -2.6, 0]),
    drawn(line([0, -3, 8.3], [0, -8.2, 8.3]), { up: [0, 0, 1], wide: blunt(0.4, 0.1), thin: blunt(1.1, 0.1), u: 10, v: 12, metal: 'plastic', coat: 'black' }),
    ...[[-14.5, 9.5], [14.5, 9.5], [-13, -14], [13, -14]].map(([x, y]) => turned([[7, 0], [7, 2.3], [8, 1.7], [8.5, 0]], { u: 10, v: 16, metal: 'brass', coat: 'grimy' }).placed(1, -90, [x, y, 0])),
  ],
  'dog tag': [ // with a paw on it
    emboss(disc(14.2, 1.7, { v: 112, metal: 'brass', coat: 'grimy' }), (x, y) => {
      const pad = (cx, cy, rx, ry) => ramp(1.2, 0.8, hypot((x - cx) / rx, (y - cy) / ry));
      return max(pad(0, -4.4, 4.3, 3.4), pad(-6.3, 0.6, 1.8, 2.4), pad(-2.4, 3.8, 1.9, 2.7), pad(2.4, 3.8, 1.9, 2.7), pad(6.3, 0.6, 1.8, 2.4));
    }, 24),
    drawn(circle(5.4, 0, 18.2), { loop: true, wide: 0.75, u: 32, v: 8, metal: 'iron', coat: 'rusty' }).placed(1, 24),
  ],
  'horseshoe': [
    drawn([[-33, -52], [-41, -36], [-47, -14], [-47, 8], [-40, 32], [-24, 49], [0, 56], [24, 49], [40, 32], [47, 8], [47, -14], [41, -36], [33, -52]],
      { beam: BEAM, wide: blunt(4.6, 0.006), thin: blunt((s) => 8.5 + 4 * sin(PI * s), 0.006), corner: 0.1, n: 36, u: 72, v: 24, metal: 'iron', coat: 'rust' })
      .crumple('out', 1.4, { waves: 9, rounds: 4, seed: 31 }),
    ...[[-46.6, -8], [-45, 14], [-34, 36], [46.6, -8], [45, 14], [34, 36]].map(([x, y], n) =>
      turned([[-4.9, 0], [-4.9, 2.5], [4.9, 2.5], [4.9, 0]], { n: 12, u: 14, v: 14, metal: 'iron', coat: 'black' }).placed(1, 90, [x, y, 0.2 * (n % 2)])),
  ],
  "ship's nail": [
    drawn(line([-56, 0], [-20, -0.8], [18, 0.6], [44, 4.6], [58, 9.6]), { wide: blunt((s) => 6 - 4.3 * s ** 1.4, 0.01), corner: 0.11, n: 28, u: 64, v: 24, metal: 'copper', coat: 'verdigris' })
      .crumple('out', 0.6, { waves: 6, rounds: 3, seed: 8 }),
    turned([[-62, 0], [-59.4, 6.4], [-56.8, 11.4], [-55.2, 12], [-53.6, 9.6], [-53.6, 0]], { u: 28, v: 40, metal: 'copper', coat: 'verdigris' })
      .swell(4, (s) => 1.3 * sin(PI * s)).crumple('out', 0.8, { waves: 2, rounds: 3, seed: 3 }),
  ],
  'mouth organ': [
    drawn(line([-50, 0], [50, 0]), { wide: blunt(3.4, 0.01), thin: blunt(13.4, 0.012), corner: 0.1, n: 28, u: 40, v: 32, metal: 'wood', coat: 'brown' }),
    ...[-4.1, 4.1].map((z) => drawn(line([-50.4, 0, z], [50.4, 0, z]), { wide: blunt(0.8, 0.006), thin: blunt(13.8, 0.012), corner: 0.1, n: 28, u: 40, v: 32, metal: 'brass', coat: 'worn' })),
    ...[-1, 1].map((side) => drawn(line([-45, -1.6, 4.6 * side], [45, -1.6, 4.6 * side]), { up: [0, 0, side], wide: blunt((s) => 6 + 0.5 * cos(2 * PI * s), 0.05), thin: blunt(11.4, 0.03), corner: 0.04, n: 32, u: 48, v: 40,
      metal: 'nickel', coat: 'worn' })),
    ...Array.from({ length: 10 }, (_, k) => drawn(line([-40.5 + 9 * k - 2.6, 13.2, 0], [-40.5 + 9 * k + 2.6, 13.2, 0]), { wide: blunt(2.5, 0.08), thin: blunt(0.5, 0.08), corner: 0.1, n: 14, u: 10, v: 16, metal: 'plastic', coat: 'black' })),
  ],
  'compass': [ // its needle is a thing of its own, further down
    turned([[5.4, 0], [5.4, 18.6], [6.6, 19.8], [6.6, 21.4], [5.4, 22.6], [-3.4, 22.8], [-5.6, 21.4], [-6.2, 18], [-6.2, 0]], { n: 40, u: 64, v: 72, metal: 'brass', coat: 'grimy' }),
    turned([[5.7, 0], [5.7, 18.3], [5.2, 18.6], [5.2, 0]], { n: 32, u: 24, v: 48, metal: 'glass', coat: 'enamel' }),
    drawn(circle(15.6), { loop: true, n: 73, u: 216, v: 8, wide: 0.4, thin: (s) => 0.1 + 1.5 * Math.exp(16 * (cos(2 * PI * 16 * s) - 1)) + 1.3 * Math.exp(40 * (cos(2 * PI * 4 * s) - 1)), metal: 'iron', coat: 'black' }).placed(1, 90, [5.8, 0, 0]),
    turned([[5.6, 0], [5.6, 1.7], [7.4, 1.4], [7.7, 0]], { u: 12, v: 20, metal: 'brass', coat: 'worn' }),
    turned([[22, 0], [22, 2.4], [25.6, 2.6], [26, 0]], { n: 24, u: 16, v: 24, metal: 'brass', coat: 'grimy' }).placed(2, 90),
    drawn(circle(5.2, 0, 30, 5.6), { loop: true, wide: 0.9, metal: 'brass', coat: 'grimy', u: 48, v: 10 }).placed(1, 90),
  ],
  'spectacles': [
    ...[-1, 1].map((side) => drawn(circle(19, 0, 0, 18.4), { loop: true, wide: 0.95, thin: 0.8, u: 96, v: 8, metal: 'brass', coat: 'grimy' }).placed(1, 7 * side, [24 * side, 0, 0])),
    drawn(arc(0, 0, 5.6, 6, 172, 8, 24).map(([x, y]) => [x, y + 2, 0.8]), { wide: 0.9, u: 28, v: 8, metal: 'brass', coat: 'grimy' }),
    drawn([[42.5, 3, 2], [44.6, 4, -4], [44, 4, -30], [40, 3, -62], [36, -3, -84], [35, -13, -92]], { up: [0, 1, 0], wide: blunt(0.8, 0.01), n: 32, u: 72, v: 8, metal: 'brass', coat: 'grimy' }),
    drawn([[-42.5, 3, 2], [-44, 4, -3], [-30, 5, -12], [-2, 4, -17], [24, 2, -20], [38, -4, -24], [42, -13, -26]], { up: [0, 1, 0], wide: blunt(0.8, 0.01), n: 32, u: 72, v: 8, metal: 'brass', coat: 'grimy' }),
    turned([[-0.6, 0], [-0.7, 17.4], [0, 18.4], [0.7, 17.4], [1.6, 0]], { u: 28, v: 48, metal: 'glass', coat: 'bare' }).placed(1, 97, [24, 0, 0]),
  ],

  // ---------------------------------------------------------------- what you will tell people about
  'silver ring': [
    drawn(circle(9.6), { loop: true, n: 25, u: 160, v: 20, thin: 1, wide: 2.7, corner: 0.06, metal: 'silver', coat: 'tarnish' })
      .shift(2, 0, (s) => 0.85 * cos(2 * PI * 9 * s)),
  ],
  'gold ring': [
    drawn(circle(9.8), { loop: true, u: 96, v: 20, thin: 0.95, wide: 2.1, metal: 'gold', coat: 'fine gold' }),
  ],
  'gold ring with a stone': [
    drawn(circle(9.2), { loop: true, u: 96, v: 16, thin: (s) => 0.8 + 0.5 * Math.exp(-(((s - 0.25) / 0.06) ** 2)), wide: (s) => 1 + 1 * Math.exp(-(((s - 0.25) / 0.05) ** 2)), metal: 'gold', coat: 'fine gold' }),
    turned([[1.9, 0], [1.9, 2], [0.6, 3.7], [0, 3.7], [-3, 0]], { n: 32, u: 28, v: 48, metal: 'gem', coat: 'sapphire' }).swell(8, (s) => 0.2 * ramp(0.1, 0.4, s)).placed(2, 90, [0, 13, 0]),
    drawn(circle(3.4), { loop: true, u: 80, v: 10, wide: (s) => 0.9 + 0.55 * cos(2 * PI * 6 * s), thin: 0.5, metal: 'gold', coat: 'fine gold' }).placed(0, 90, [0, 12.1, 0]),
  ],
  'gold earring': [
    drawn(arc(0, 0, 8.6, 9, 80, 415, 80), { u: 90, v: 14, wide: blunt((s) => 1.25 - 0.65 * abs(2 * s - 1), 0.02), n: 32, metal: 'gold', coat: 'fine gold' }),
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
    emboss(disc(12.6, 1.6, { v: 128, metal: 'gold', coat: 'fine gold' }), (x, y) => {
      const r = hypot(x, y), a = Math.atan2(y, x);
      const face = 0.6 * sqrt(max(0, 1 - (r / 4.1) ** 2)), rays = ramp(4.4, 5, r) * ramp(9.8, 7, r) * max(0, cos(12 * a)) * 0.5;
      const beads = ramp(10, 10.3, r) * ramp(11.2, 10.9, r) * (0.5 + 0.5 * cos(24 * a)) * 0.4;
      return face + rays + beads;
    }, 24),
  ],
  'piece of eight': [ // cut from a bar with a chisel, so that no two are alike: two pillars, and the sea between them
    emboss(turned([[1.3, 0], [1.3, 15.4], [1, 17.2], [0.4, 18], [-0.4, 18], [-1, 17.2], [-1.3, 15.4], [-1.3, 0]], { n: 48, u: 90, v: 120, metal: 'silver', coat: 'tarnish' })
      .swell(2, (s) => 1.5 * ramp(0.24, 0.46, s) * ramp(0.76, 0.54, s), 0.7).swell(3, (s) => 1.1 * ramp(0.24, 0.46, s) * ramp(0.76, 0.54, s), 2).swell(5, (s) => 0.7 * ramp(0.3, 0.46, s) * ramp(0.7, 0.54, s), 1)
      .shift(0, 2, (s) => 0.35 * ramp(0.1, 0.4, s) * ramp(0.9, 0.6, s), 1),
    ((pillars, waves, eight) => (x, y) => max(pillars(x, y), waves(x, y), eight(x, y)) * ramp(15.4, 13.6, hypot(x, y)))(
      strokes([-1, 1].flatMap((side) => [[[7 * side, -4.4], [7 * side, 8.6]], [[7 * side - 2.2, -4.6], [7 * side + 2.2, -4.6]], [[7 * side - 2.4, 8.8], [7 * side + 2.4, 8.8]]]), 2, 0.75),
      strokes([-7.9, -11.6].map((level, n) => Array.from({ length: 41 }, (_, i) => [0.75 * i - 15, level + 1.15 * sin(0.6 * i + 2.6 * n)])), 1.5, 0.75),
      strokes(LETTERS[8].slice(1).map((s) => s.map(([x, y]) => [(x - LETTERS[8][0] / 2) * 6.4, (y - 0.7) * 6.4 + 2.6])), 1.4, 0.75)), 32),
  ],
  'gold nugget': [
    turned([[8, 0], [7, 3.1], [3.8, 5], [-0.4, 4.3], [-3.6, 5.2], [-7, 3.7], [-8.6, 0]], { n: 32, u: 80, v: 72, metal: 'gold', coat: 'old gold' })
      .swell(2, (s) => 0.9 * sin(PI * s)).crumple('out', 1.5, { waves: 5, rounds: 4, seed: 31, only: (s) => sin(PI * s) ** 0.6 }).crumple(0, 0.6, { waves: 3, rounds: 2, seed: 14 }),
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
  'music box': [
    drawn(line([-31, 0, -8], [31, 0, -8]), { wide: blunt(1.6, 0.02), thin: blunt(20, 0.03), corner: 0.1, n: 28, u: 36, v: 40, metal: 'brass', coat: 'grimy' }),
    turned([[-17.4, 0], [-17.4, 6.6], [-16.8, 7.4], [16.8, 7.4], [17.4, 6.6], [17.4, 0]], { n: 72, u: 130, v: 64, metal: 'brass', coat: 'worn' }) // the pins, each a note
      .swell(5, (s) => 0.5 * cos(2 * PI * 12 * s) * ramp(0.2, 0.26, s) * ramp(0.8, 0.74, s)).swell(8, (s) => 0.42 * cos(2 * PI * 17 * s) * ramp(0.2, 0.26, s) * ramp(0.8, 0.74, s), 1).placed(0, 0, [4, 5, 1.4]),
    ...Array.from({ length: 12 }, (_, k) => // the comb
      drawn(line([-10.6 + 2.65 * k, -15 + 0.45 * k, 3], [-10.6 + 2.65 * k, -3.4, 2.6]), { wide: blunt(0.5, 0.04), thin: blunt(1, 0.05), corner: 0.1, n: 14, u: 12, v: 8, metal: 'iron', coat: 'dull' })),
    drawn(line([-13.4, -15.6, 1.4], [21.6, -15.6, 1.4]), { wide: blunt(2.4, 0.03), thin: blunt(3.6, 0.03), corner: 0.1, u: 24, v: 24, metal: 'iron', coat: 'dull' }),
    ...[-6, 14].map((x) => turned([[3.4, 0], [3.4, 2.1], [4.4, 1.7], [4.9, 0]], { u: 12, v: 20, metal: 'brass', coat: 'grimy' }).placed(1, -90, [x, -15.6, 0])),
    turned([[-5, 0], [-5, 7.6], [-4.2, 8.6], [4.2, 8.6], [5, 7.6], [5, 0]], { n: 28, u: 32, v: 48, metal: 'brass', coat: 'worn' }).placed(0, 0, [-23.4, 5, 1.8]),
    drawn(line([-31, 5, 1.8], [-44, 5, 1.8]), { wide: blunt(1.3, 0.03), u: 14, v: 10, metal: 'iron', coat: 'dull' }),
    ...[-1, 1].map((side) => drawn(circle(4.2, 0, 0, 3.4), { loop: true, wide: 1, u: 32, v: 8, metal: 'iron', coat: 'dull' }).placed(0, 0, [-47, 5 + 3.9 * side, 1.8])),
  ],
  'harpoon head': [ // it goes in like a knife, then turns across, so that it holds
    drawn(line([-96, -9], [-70, -4], [-30, 0], [14, 0]), { wide: blunt((s) => 6.4 - 1.6 * s, 0.01), n: 24, u: 48, v: 20, metal: 'iron', coat: 'rust' }).crumple('out', 0.9, { waves: 8, rounds: 4, seed: 41 }),
    turned([[-112, 0], [-112, 8.6], [-104, 9.4], [-94, 7.6], [-88, 5.8], [-88, 0]], { n: 18, u: 26, v: 24, metal: 'iron', coat: 'rust' }).crumple('out', 0.8, { waves: 3, rounds: 3, seed: 12 }).placed(2, 11, [1, 11, 0]),
    drawn(line([-42, 14], [-20, 7], [6, 1.5], [40, -0.5], [86, 0]), { up: [0, 0, 1], wide: blunt((s) => 4.6 - 2.4 * s, 0.02), thin: blunt((s) => 4 + 15 * ramp(0, 0.62, s) * ramp(1.02, 0.6, s) + 5 * ramp(0.3, 0, s), 0.02), n: 32, u: 64, v: 24, metal: 'iron', coat: 'rusty' })
      .crumple('out', 1, { waves: 7, rounds: 4, seed: 23 }),
    turned([[-7.4, 0], [-7.4, 4.4], [7.4, 4.4], [7.4, 0]], { n: 12, u: 14, v: 16, metal: 'iron', coat: 'rust' }).placed(1, 90, [6, 1, 0]),
  ],
  'clench nail': [ // driven through two planks, and hammered flat over a square plate
    turned([[-25, 0], [-25, 3.4], [-22, 4.1], [18, 3.9], [25.5, 3.6], [25.5, 0]], { n: 18, u: 30, v: 20, metal: 'iron', coat: 'rust' })
      .shift(1, 0, (s) => 1.4 * sin(PI * s)).crumple('out', 0.8, { waves: 7, rounds: 4, seed: 17 }),
    turned([[-29.4, 0], [-28.6, 5.6], [-26, 10], [-23.4, 11.4], [-21.6, 9.4], [-21.6, 0]], { u: 28, v: 32, metal: 'iron', coat: 'rust' }).crumple('out', 1, { waves: 3, rounds: 4, seed: 5 }),
    drawn(line([16.8, 0, 0], [21.2, 0.5, 0]), { up: [0, 0, 1], wide: 10.6, thin: 10.2, corner: 0.1, beam: BOARD, n: 8, u: 4, v: 40, metal: 'iron', coat: 'rusty' })
      .shift(0, 2, 0.7, 1).shift(0, 3, 0.4, 4).crumple('out', 0.8, { waves: 1, rounds: 5, seed: 29 }),
  ],
  'gold buckle': (() => { // five strands, each a wave, go over and under each other all the way along its plate
    const wide = (s) => 18 - 8.5 * s, from = 14, long = 74, gold = { metal: 'gold', coat: 'old gold' }, many = 5;
    const bosses = [[7, 16], [7, -16], [-62, 0]];
    return [
      drawn(line([from, 0, 0], [from - long, 0, 0]), { up: [0, 1, 0], wide: blunt((s) => wide(s) + 3.2, 0.05, 0.12), thin: blunt(1.8, 0.02), corner: 0.05, n: 24, u: 56, v: 32, ...gold }),
      ...Array.from({ length: many }, (_, j) => drawn(Array.from({ length: 220 }, (_, i) => {
        const s = i / 219, a = 2 * PI * (1.5 * s + j / many), x = from - 4 - (long - 11) * s;
        return [x, (wide(s) - 1.8) * cos(a), 2.3 + 1.1 * sin((many - 1) * a)];
      }), { up: [0, 0, 1], wide: blunt(1.1, 0.01), thin: blunt((s) => 2.3 - 0.8 * s, 0.01), n: 32, u: 110, v: 10, ...gold })),
      drawn(Array.from({ length: 121 }, (_, i) => { const a = 2 * PI * i / 120; return [28 + 12 * cos(a), 24 * sin(a), 0.6]; }),
        { loop: true, up: [0, 0, 1], wide: (s) => 3 + 0.4 * cos(2 * PI * 24 * s), thin: 3.6, n: 57, u: 144, v: 14, ...gold }),
      drawn([[10, 0, 3], [22, 0, 5.4], [34, 0, 5], [43.5, 0, 3]], { up: [0, 0, 1], wide: blunt((s) => 2.4 - 0.9 * s, 0.05), thin: blunt((s) => 4.4 - 2 * s, 0.05), n: 20, u: 32, v: 16, ...gold }),
      ...bosses.map(([x, y]) => turned([[-1, 0], [-1, 4.8], [1.6, 4.6], [4, 3], [4.8, 0]], { n: 16, u: 18, v: 24, ...gold }).placed(1, -90, [x, y, 1])),
      turned([[-1, 0], [-1, 8.4], [2, 8.2], [4.6, 5.4], [5.6, 0]], { n: 16, u: 20, v: 32, ...gold }).swell(8, (s) => 0.5 * ramp(0.2, 0.5, s) * ramp(1, 0.7, s)).placed(1, -90, [11, 0, 1.4]),
    ];
  })(),
  'spindle whorl': [ // a thick ring, flat below, with a wave of ridges on it
    drawn(circle(8.9), { loop: true, up: [0, 0, 1], n: 41, u: 144, v: 24, wide: 4.6, thin: 4.5, corner: 0.1, metal: 'lead', coat: 'chalky' })
      .shift(2, 0, (s) => 0.42 * cos(2 * PI * 12 * s)).shift(2, 1, (s) => 0.42 * cos(2 * PI * 12 * s), -PI / 2).crumple(2, 0.5, { waves: 0, rounds: 3, seed: 3 }),
  ],
  'pilgrim badge': [ // a scallop, and an eye on each side of it to sew it on by
    valve({ long: 34, wide: 32, high: 5.6, round: 0.45, ribs: 9, deep: 1.7, u: 90, v: 16, metal: 'lead', coat: 'dull' }).placed(0, 90).placed(1, 90),
    drawn(line([1.4, 15.4, -9.5], [1.4, 15.4, 9.5]), { up: [0, 1, 0], wide: blunt((s) => 2.4 + 1.6 * cos(2 * PI * s) ** 2, 0.04), thin: blunt(1, 0.04), n: 16, u: 28, v: 14, metal: 'lead', coat: 'dull' }),
    ...[-1, 1].map((side) => drawn(circle(2.2), { loop: true, wide: 0.8, n: 9, u: 24, v: 8, metal: 'lead', coat: 'dull' }).placed(1, 90, [1.2, 15.2, 11.4 * side])),
  ],
  'seal tag': (() => { // a strap bent double, with a point through its other end, and a number
    const face = (x) => 2.5 + 0.018 * (x + 15), digits = [...'2718'], gap = 0.36, scale = 3.8;
    let at = -(digits.reduce((sum, d) => sum + LETTERS[d][0], 0) + 3 * gap) / 2;
    const number = digits.flatMap((d) => {
      const [advance, ...drawing] = LETTERS[d], from = at;
      at += advance + gap;
      return drawing.map((stroke) => stroke.map(([x, y]) => [scale * (from + x), scale * (y - 0.7), 0]));
    });
    return [
      drawn([[-16, 0, face(-16)], [9, 0, face(9)], ...arc(9, 0, 2.9, 2.93, 90, -90, 20).map(([x, z]) => [x, 0, z]), [-13, 0, -2.4], [-17, 0, -1.6]],
        { up: [0, 1, 0], wide: blunt(4.7, 0.016), thin: blunt(0.45, 0.016), corner: 0.1, n: 48, u: 96, v: 24, metal: 'nickel', coat: 'worn' }).crumple(2, 0.35, { waves: 5, rounds: 1, seed: 9 }),
      turned([[1.6, 0], [1.5, 1.1], [0.3, 1.9], [-3.8, 1.5], [-3.8, 0]], { n: 14, u: 16, v: 14, metal: 'nickel', coat: 'worn' }).placed(1, -90, [-13, 0, face(-13)]),
      ...number.map((stroke) => drawn(stroke.map(([x, y]) => [x + 1.6, y, face(x) + 0.5]), { wide: blunt(0.22, 0.05), thin: blunt(0.42, 0.05), n: 20, u: 30, v: 8, metal: 'nickel', coat: 'black' })),
    ];
  })(),
  'tuning fork': [
    drawn([[70, 8.4], [0, 8.2], ...arc(-3, 0, 8.2, 8.2, 90, 270, 20), [0, -8.2], [70, -8.4]], { wide: blunt(3.4, 0.006), thin: blunt((s) => 2.5 + 0.9 * Math.exp(-(((s - 0.5) / 0.07) ** 2)), 0.006), corner: 0.1, n: 44, u: 96, v: 16, metal: 'nickel', coat: 'worn' }),
    drawn(line([-9, 0], [-20, 0], [-52, 0]), { wide: blunt((s) => 4.2 - 1.1 * ramp(0, 0.3, s), 0.01), n: 16, u: 24, v: 18, metal: 'nickel', coat: 'worn' }),
    turned([[-60, 0], [-59.3, 2.6], [-56, 4.9], [-52, 3.4], [-50.5, 0]], { n: 14, u: 18, v: 20, metal: 'nickel', coat: 'worn' }),
  ],
  'bronze axe': [
    drawn(line([-66, 0], [58, 0]), { beam: 0.8, wide: blunt((s) => 8.6 * (1 - ramp(0.45, 1, s) * 0.86) * (0.7 + 0.3 * ramp(0, 0.3, s)), 0.012), corner: 0.06, n: 36, u: 72, v: 56, metal: 'copper', coat: 'verdigris',
      thin: blunt((s) => 14 + 2.5 * s + 24 * ramp(0.6, 1.04, s) ** 1.5, 0.006) })
      .shift(2, 3, (s) => 2.6 * ramp(0.02, 0.12, s) * ramp(0.66, 0.5, s), -PI / 2) // the edges stand up, to hold the haft
      .shift(0, 2, (s) => -7 * ramp(0.7, 1, s)).shift(0, 0, (s) => 6 * ramp(0.7, 1, s))
      .crumple('out', 0.7, { waves: 6, rounds: 5, seed: 13 }),
    drawn([[2, -13.6, 0], [3.4, -6, 5.6], [4, 0, 6], [3.4, 6, 5.6], [2, 13.6, 0]], { up: [1, 0, 0], wide: blunt(1.7, 0.06), thin: blunt(1.6, 0.06), u: 28, v: 12, metal: 'copper', coat: 'verdigris' }),
  ],
  'roman brooch': [
    drawn([[-23, 2, 0], [-22, 9, 0], [-15, 16, 0], [-4, 18, 0], [8, 13, 0], [19, 5, 0], [28, 1.6, 0]], { up: [0, 0, 1], n: 32, u: 72, v: 24, metal: 'copper', coat: 'verdigris',
      wide: blunt((s) => 6.4 - 4.2 * s + 0.5 * cos(2 * PI * 7 * s) * ramp(0.1, 0.2, s) * ramp(0.75, 0.6, s), 0.03), thin: blunt((s) => 2.7 - 1.3 * s, 0.03) }),
    drawn(Array.from({ length: 240 }, (_, i) => { const t = i / 239, a = 2 * PI * 7 * t; return [-23 + 3.4 * cos(a), 3.4 * sin(a), 22 * t - 11]; }), { up: [0, 0, 1], wide: blunt(1.05, 0.006), n: 44, u: 180, v: 8, metal: 'copper', coat: 'verdigris' }),
    drawn([[-22, -3.4, 0], [-8, -4, 0.4], [10, -3, 0.5], [27, 0.4, 0]], { wide: blunt((s) => 1.1 - 0.6 * s, 0.015), n: 28, u: 48, v: 8, metal: 'copper', coat: 'verdigris' }),
    drawn(line([15, 1.6, 0], [29, 0.8, 0]), { up: [0, 0, 1], wide: blunt(0.8, 0.05), thin: blunt((s) => 4.6 - 1.8 * s, 0.1), corner: 0.08, u: 20, v: 20, metal: 'copper', coat: 'verdigris' }),
    turned([[-2.6, 0], [-1.6, 2.4], [0, 2.8], [1.6, 2.4], [2.6, 0]], { u: 14, v: 20, metal: 'copper', coat: 'verdigris' }).placed(0, 0, [30, 1.6, 0]),
  ],
  // ---------------------------------------------------------------- what lies only in the other lands
  'arrowhead': [ // a leaf of bronze with a rib down its middle, two barbs and a tang
    drawn(line([-25, 0], [27, 0]), { beam: 0.8, wide: blunt((s) => 1.9 - 0.5 * s, 0.03), n: 44, u: 64, v: 28, metal: 'copper', coat: 'verdigris',
      thin: blunt((s) => 2.4 + 8.2 * ramp(0.27, 0.35, s) * (1 - ramp(0.35, 1.02, s)) ** 0.9, 0.02) })
      .shift(0, 2, (s) => -4.6 * ramp(0.24, 0.36, s) * ramp(0.75, 0.4, s)).crumple('out', 0.35, { waves: 7, rounds: 4, seed: 5 }),
    drawn(line([-24, 0], [22, 0]), { wide: blunt((s) => 2.7 - 1.4 * s, 0.03), thin: blunt((s) => 1.7 - 0.9 * s, 0.03), n: 16, u: 32, v: 14, metal: 'copper', coat: 'verdigris' }),
  ],
  'axe head': [ // its eye is clogged with what is left of the haft
    drawn(line([-62, 0], [70, 0]), { beam: 0.7, up: [0, 0, 1], wide: blunt((s) => 17 * (1 - ramp(0.28, 1, s) * 0.92) * (1 - 0.1 * ramp(0.2, 0, s)), 0.02), corner: 0.09, n: 44, u: 72, v: 48, metal: 'iron', coat: 'rust',
      thin: blunt((s) => 23 - 5 * Math.exp(-(((s - 0.36) / 0.16) ** 2)) + 26 * ramp(0.42, 1.05, s) ** 1.4, 0.008) })
      .shift(0, 2, (s) => -8 * ramp(0.7, 1, s)).shift(1, 0, (s) => -11 * ramp(0.45, 1, s)).crumple('out', 1.3, { waves: 8, rounds: 6, seed: 23 }),
    drawn(line([-30, -20.5], [-30, 21.5]), { up: [0, 0, 1], wide: 9, thin: 15, n: 12, u: 8, v: 28, metal: 'wood', coat: 'charred' }),
  ],
  'cow bell': [ // of sheet iron, bent and riveted, with a strap at its top
    drawn(line([0, -46, 0], [0, 40, 0]), { up: [0, 0, 1], beam: 0.6, wide: blunt((s) => 21 - 5 * s, 0.001, 0.09), thin: blunt((s) => 36 - 11 * s, 0.001, 0.09), corner: 0.06, n: 40, u: 56, v: 64, metal: 'iron', coat: 'rusty' })
      .crumple('out', 1.2, { waves: 5, rounds: 5, seed: 12 }),
    drawn(line([0, -46.4, 0], [0, -45, 0]), { up: [0, 0, 1], wide: 18, thin: 32.5, corner: 0.06, n: 8, u: 6, v: 48, metal: 'plastic', coat: 'black' }),
    drawn([[-17, 38, 0], [-16, 51, 0], [-9, 57, 0], [9, 57, 0], [16, 51, 0], [17, 38, 0]], { up: [0, 0, 1], wide: blunt(5.4, 0.02), thin: blunt(1.7, 0.02), corner: 0.1, n: 28, u: 48, v: 16, metal: 'iron', coat: 'rusty' }),
    turned([[-40, 0], [-42, 3.6], [-47, 6.4], [-53, 6], [-56, 0]], { u: 18, v: 20, metal: 'iron', coat: 'rust' }).placed(2, 90, [0, 0, 0]),
    ...[-1, 1].flatMap((side) => [-24, 0, 24].map((y) => turned([[-1, 0], [-0.6, 3], [1.2, 2.2], [1.8, 0]], { n: 12, u: 12, v: 16, metal: 'copper', coat: 'verdigris' }).placed(1, -90 * side, [0.42 * y - 2, y, side * (18.6 - 0.056 * y)]))),
  ],
  'ice skate': [ // a blade that curls up at its toe, with the two prongs that went into a wooden sole
    drawn([[-98, 0], [-60, -2.5], [0, -3], [62, -1], [92, 7], [108, 24], [104, 41], [90, 45], [82, 36], [87, 29]], { beam: 0.5, wide: blunt(1.7, 0.01), thin: blunt((s) => 9.5 - 5.8 * ramp(0.5, 1, s), 0.012), corner: 0.1, n: 48, u: 110, v: 20, metal: 'iron', coat: 'rust' })
      .crumple('out', 0.7, { waves: 9, rounds: 4, seed: 7 }),
    ...[-72, 34].map((x) => drawn([[x, 4, 0], [x, 21, 0], [x + 1, 32, 0]], { up: [1, 0, 0], wide: blunt((s) => 7 - 4.4 * s, 0.05), thin: blunt(2, 0.05), corner: 0.1, n: 18, u: 22, v: 16, metal: 'iron', coat: 'rust' })),
    drawn([[-97, 3, 0], [-101, 14, 0], [-101, 24, 0]], { up: [0, 0, 1], wide: blunt(8, 0.08), thin: blunt(1.8, 0.08), corner: 0.1, n: 18, u: 20, v: 16, metal: 'iron', coat: 'rust' }),
  ],
  'lead seal': [ // it closed a sack: a crown over three waves
    emboss(disc(12.6, 4.4, { v: 112, metal: 'lead', coat: 'chalky' }, 1.5, 0.35), strokes([
      [[-6, 1.4], [-7, 6.4], [-3.4, 4], [0, 8.2], [3.4, 4], [7, 6.4], [6, 1.4], [-6, 1.4]],
      ...[-1.6, -4.4, -7.2].map((y, n) => Array.from({ length: 13 }, (_, i) => [(-7 + 1.17 * i) * (1 - 0.16 * n), y + 0.8 * sin(1.57 * i)])),
    ], 1.5, 0.55), 22).crumple('out', 0.5, { waves: 3, rounds: 4, seed: 9 }),
    ...[-1, 1].map((side) => drawn([[0, 11 * side, 2], [2, 17 * side, 4], [-1, 23 * side, 1 + side]], { wide: blunt(0.8, 0.03), u: 24, v: 8, metal: 'copper', coat: 'verdigris' })),
  ],
  'pigeon ring': [ // that somebody waited for on a roof
    turned([[-4.4, 4.6], [-4.4, 5.3], [-3.6, 5.5], [3.6, 5.5], [4.4, 5.3], [4.4, 4.6], [-4.4, 4.6]], { open: true, n: 32, u: 40, v: 48, metal: 'aluminium', coat: 'worn' }).swell(2, 0.16, 1),
    ...[...'41'].map((d, k) => LETTERS[d].slice(1).map((stroke) => drawn(stroke.map(([x, y]) => { const a = 0.52 * (x + 1.05 * k - 0.9); return [2.6 * (y - 0.7), 5.62 * sin(a), 5.62 * cos(a)]; }), { wide: blunt(0.16, 0.06), n: 16, u: 24, v: 8, metal: 'plastic', coat: 'black' }))).flat(),
  ],
  'gold chain': [
    drawn(Array.from({ length: 200 }, (_, i) => {
      const a = 2 * PI * i / 200, r = 21 + 5 * sin(3 * a + 1) + 3 * cos(5 * a) + 1.6 * sin(8 * a + 2);
      return [1.25 * r * cos(a), 0.86 * r * sin(a), 2 * sin(4 * a)];
    }), { loop: true, up: [0, 0, 1], wide: (s) => 0.7 + 0.42 * cos(2 * PI * 80 * s), thin: (s) => 0.7 - 0.42 * cos(2 * PI * 80 * s), n: 165, u: 480, v: 6, metal: 'gold', coat: 'fine gold' }),
    turned([[-3.2, 0], [-2.6, 1.6], [2.6, 1.6], [3.2, 0]], { u: 16, v: 14, metal: 'gold', coat: 'fine gold' }).placed(2, 78, [27.4, 0.4, 0]),
    drawn(circle(2.2, 27.8, -5), { loop: true, wide: 0.5, u: 24, v: 8, metal: 'gold', coat: 'fine gold' }),
  ],
  'bottle with a letter': [
    turned([[-70, 0], [-72, 14], [-79, 27], [-80, 31], [-76, 34.5], [-68, 35.5], [12, 35.5], [28, 33], [42, 24], [52, 15.6], [64, 13], [82, 12.4], [83, 14.6], [91, 14.6], [92, 12.6], [92, 9], [88, 8.4], [88, 0]],
      { n: 44, u: 96, v: 56, metal: 'glass', coat: 'bottle green' }).crumple('out', 0.4, { waves: 5, rounds: 3, seed: 7 }),
    ...[1, -1].map((side) => sheet((s, v) => { // the letter, rolled up inside, as the glass shows it
      const wide = blunt((r) => 0.56 + 0.05 * sin(9 * r), 0.03)(s), a = side * (PI / 2 + 0.14) + wide * cos(v) + 0.1 * (s - 0.5), r = 35.75 + 0.35 * sin(v);
      return [-56 + 74 * s, r * cos(a), r * sin(a)];
    }, { rounds: 3, n: 24, u: 32, v: 24, metal: 'glass', coat: 'letter in green glass' })),
    turned([[84, 0], [84, 8.8], [98, 9.8], [104, 10], [106, 9.2], [106, 0]], { u: 24, v: 28, metal: 'wood', coat: 'cork' }).crumple('out', 0.4, { waves: 4, rounds: 4, seed: 2 }),
    ...[80.6, 78.4].map((x, n) => drawn(circle(13.6), { loop: true, wide: 0.9, u: 40, v: 8, metal: 'copper', coat: 'verdigris' }).placed(1, 90, [x, 0, 0.3 * n])),
    ...[0, 90].map((a) => drawn([[80, -14.4], [92, -15.4], [103, -11], [107.4, 0], [103, 11], [92, 15.4], [80, 14.4]], { wide: blunt(0.85, 0.01), n: 28, u: 48, v: 8, metal: 'copper', coat: 'verdigris' }).placed(0, a)),
  ],

  // ---------------------------------------------------------------- the tools
  'needle': [ // the compass's, turning about x; red points north
    ...[1, -1].map((way) => drawn(line([6.9, -1 * way, 0], [6.9, 14.6 * way, 0]), { up: [1, 0, 0], wide: blunt(0.4, 0.03), thin: blunt((s) => 2.5 * (1 - 0.94 * s), 0.03), u: 20, v: 12,
      metal: way > 0 ? 'iron' : 'nickel', coat: way > 0 ? 'chipped red' : 'worn' })),
  ],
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
  'peg': [ // that a kite is tied to: its point at 0, x runs up it; and the string that is wound about it
    drawn(line([0, 0], [420, 0]), { wide: blunt((s) => 3 + 13 * ramp(0, 0.3, s) - 3 * ramp(0.84, 0.88, s) * ramp(0.95, 0.91, s), 0.02, 0.2), n: 40, u: 56, v: 18, metal: 'wood', coat: 'driftwood' }),
    turned([[232, 0], [232, 15], [240, 22], [262, 27.5], [290, 29], [318, 27.5], [340, 22], [348, 15], [348, 0]], { n: 32, u: 60, v: 28, metal: 'stone', coat: 'faded red' })
      .swell(1, (s) => 0.9 * sin(46 * s)),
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
    const x = -5.5 + 0.63 * k, chance = scatter(k * 3.3 + side), carries = side < 0 && k < 6 && k % 2 === 0; // (the topmost board)
    const whole = carries ? 0.985 : 0.98 - (side > 0 ? 0.36 : 0.14) * scatter(k * 1.7 + 5 * side);
    if (chance < 0.14) continue;
    parts.push(beam(span(0.1, whole, 14, (a) => hull(x + 0.05 * (chance - 0.5) * a, a, side)),
      { up: [1, 0, 0], wide: (s) => 0.085 - 0.02 * s, thin: (s) => 0.1 - 0.04 * s }));
  }
  const strake = (a, from, to, side, seed) => {
    const [, y0, z0] = hull(0, a - 0.03, side), [, y1, z1] = hull(0, a + 0.03, side);
    return beam(span(from, to, 14, (x) => hull(x, a + 0.004 * sin(1.3 * x + seed), side, 0.13)), { up: [0, y1 - y0, z1 - z0], wide: 0.125, thin: 0.022, end: 0.004, n: 28, u: 22 });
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
  const edge = (side) => span(-0.008, 0.985, 24, (s) => [at(s) / 1000, rim(s) + 0.012, side * (wide(s) / 1000 + 0.008)]);
  const seat = (s, z = 0.05) => beam([[at(s) / 1000, rim(s) - 0.12, -wide(s) / 1000 + z], [at(s) / 1000, rim(s) - 0.12, wide(s) / 1000 - z]], { wide: 0.016, thin: 0.12, coat: 'driftwood' });
  // one oar, the other is lost: its shaft lies on the middle seat and over the rail
  const [seated, railed] = [rim(0.47) - 0.082, rim(0.78) + 0.064];
  const oar = (x) => [x, seated + (railed - seated) * (x + 0.079) / 1.333, 0.1 - 0.3008 * (x + 1.08)];
  return [
    shell, transom, ...[-1, 1].map((side) => pole(edge(side), 0.03, { n: 16, u: 24, v: 8, end: 0.006 })),
    pole([[-2.1, rim(0) + 0.012, -0.535], [-2.1, rim(0) + 0.012, 0.535]], 0.028, { v: 8 }), pole([[2.05, -0.02, 0], [2.24, 0.35, 0], [2.3, 0.78, 0]], 0.036, { v: 8 }),
    seat(0.2), seat(0.47), seat(0.76, 0.07),
    pole([oar(-0.6), oar(1.66)], (s) => 0.021 + 0.004 * s - 0.006 * ramp(0.93, 0.95, s), { v: 8, coat: 'driftwood', end: 0.004 }),
    beam([oar(-1.08), oar(-0.42)], { wide: (s) => 0.009 + 0.012 * s, thin: (s) => 0.078 - 0.056 * ramp(0.55, 1, s), end: 0.03, u: 24, v: 12, coat: 'driftwood' }),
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
  // a round arch of stone about dark panes, with a sill; so far out, so far up and so far to the side of its middle
  const window = (y, a) => {
    const at = (out, up, side) => { const R = r(y + up) + out; return [R * cos(a) - side * sin(a), y + up, R * sin(a) + side * cos(a)]; }, up = [cos(a), 0, sin(a)];
    const bar = (path, wide, thin, skin) => beam(path, { up, wide, thin, u: 8, metal: 'stone', coat: 'whitewash', ...skin });
    return [
      bar([at(-0.02, 0, 0), at(-0.02, 0.98, 0)], 0.045, (s) => 0.24 * sqrt(1 - max(0, (s - 0.75) / 0.25) ** 2.2), { u: 24, v: 12, metal: 'glass', coat: 'screen', end: 0.004 }),
      drawn(metres([[-0.27, 0], [-0.27, 0.36], [-0.27, 0.72], ...arc(0, 0.74, 0.27, 0.27, 180, 0, 12).map(([z, up]) => [z, up]), [0.27, 0.72], [0.27, 0.36], [0.27, 0]].map(([z, up]) => at(0.01, up, z))),
        { beam: BEAM, up, wide: 55, thin: 45, corner: 0.08, n: 20, u: 40, v: 8, metal: 'stone', coat: 'stone', faint: 1.5 }),
      bar([at(0.03, -0.04, -0.37), at(0.03, -0.04, 0.37)], 0.09, 0.045, { coat: 'stone' }),
      bar([at(0.022, 0, 0), at(0.022, 0.96, 0)], 0.012, 0.014), bar([at(0.022, 0.5, -0.24), at(0.022, 0.5, 0.24)], 0.012, 0.014),
    ];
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
    ...[[4.6, 0], [8.2, 0], [5.9, 2.1], [9.4, 2.1], [2.9, 4.2], [8.2, 4.2]].flatMap(([y, a]) => window(y, a)),
  ];
};

/** Copies as large as one of many: `at(one)` is where it stands, m; `wide` and `tall` how much larger it is there. */
const sized = (skin, all, at, wide = () => 1, tall = wide) =>
  skin.again(all.map((one, n) => [...at(one, n).map((v) => Math.round(1000 * v)), 0, +wide(one).toFixed(3), +tall(one).toFixed(3)]));

/** A row of pipes that goes out into the sea (see src/organ.js), each held by a curved rail. */
const organ = () => {
  const most = PIPES.at(-1), r = most.wide, thick = ({ wide }) => wide / r, high = ({ long }) => MOUTH + 0.6 * long;
  const at = (y) => (one) => [one.x, typeof y === 'function' ? y(one) : y, 0], copper = { metal: 'copper', coat: 'weathered' }, dark = { metal: 'iron', coat: 'black' };
  const patch = (reach, from, to, out, skin) => sheet((s, v) => { // on the front of a pipe: `reach`, how far round it at a height, radians
    const a = PI / 2 + reach(s) * cos(v), R = 1000 * r * (out + 0.02 * sin(v));
    return [R * cos(a), 1000 * (from + (to - from) * s), R * sin(a)];
  }, { rounds: 5, n: 14, u: 9, v: 12, faint: 1, ...skin });
  const ends = [{ ...PIPES[0], x: PIPES[0].x - 0.34 }, ...PIPES, { ...most, x: most.x + 0.42, long: most.long * 1.13 }];
  const rail = (side, y, out, skin) => beam(ends.map((one) => [one.x, typeof y === 'function' ? y(one) : y, side * (one[out] + 0.03)]), { wide: 0.045, thin: 0.026, end: 0.006, n: 20, u: 24, ...skin });
  return [
    sized(upright([[0, r], [most.long, r]], { ...copper, open: true, n: 6, u: 6, v: 28 }), PIPES, at(MOUTH), thick, ({ long }) => long / most.long),
    sized(hoop(r + 0.004, 0, 0.012, { ...copper, u: 28, v: 6 }), PIPES, at(({ long }) => MOUTH + long), thick),
    sized(upright([[-0.006, 0], [-0.006, r], [0.006, r], [0.006, 0]], { ...dark, n: 10, u: 6, v: 20 }), PIPES, at(({ long, wide }) => MOUTH + long - 1.3 * wide), ({ wide }) => 0.985 * wide / r),
    // the mouth: a slit, the lip below it, and above it one that comes to a point
    sized(patch(() => 0.86, 0, 0.11, 1.005, dark), PIPES, at(MOUTH + 0.015), thick),
    sized(patch((s) => 0.95 * sqrt(max(0, 1 - s ** 2)), 0.1, 0.52, 1.02, copper), PIPES, at(MOUTH + 0.015), thick),
    sized(patch(() => 0.98, -0.09, 0.02, 1.03, copper), PIPES, at(MOUTH + 0.015), thick),
    sized(upright([[0.47, 1.08 * r], [0.52, 0.94 * r], [0.68, 0.5 * r], [MOUTH - 0.05, 0.62 * r], [MOUTH, r], [MOUTH + 0.02, r]], { ...copper, open: true, n: 16, u: 12, v: 28 }), PIPES, at(0), thick, () => 1),
    ...[[{ u: 2 }, [-1.4, 1], [0.45, 1]], [{ u: 6 }, [0.45, 1], [0.49, 0.97], [0.5, 0.88], [0.5, 0.4]]].map(([skin, ...profile]) =>
      sized(upright(profile.map(([y, r]) => [y, r * most.round]), { metal: 'iron', coat: 'crust', open: true, n: 12, v: 24, ...skin }), PIPES, at(0), ({ round }) => round / most.round, () => 1)),
    sized(hoop(r + 0.012, 0, 0.014, { metal: 'iron', coat: 'rusty', u: 24, v: 6 }), PIPES, at(high), thick),
    ...[-1, 1].flatMap((side) => [rail(side, high, 'wide'), rail(side, 0.4, 'round')]),
    pole([[ends[0].x, -2.4, 0], [ends[0].x - 0.02, high(ends[0]) + 0.13, 0.01]], 0.062, { coat: 'oak' }),
    pole([[ends.at(-1).x, -3, 0], [ends.at(-1).x + 0.05, high(ends.at(-1)) + 0.75, -0.03]], (s) => 0.1 - 0.025 * s, { coat: 'oak', v: 14 }),
  ];
};

/** What is left of a whale that lies on its back: x runs towards its nose. */
const bones = () => {
  const bone = { metal: 'stone', coat: 'bone' }, spine = (x) => 0.16 * sin(0.55 * x + 0.4) + 0.012 * max(0, -2 - x) ** 2;
  const rib = (k, side, whole = 1) => { // k: 0 at its throat, 1 at the last
    const long = 0.72 + 0.33 * sin(PI * min(1, 0.16 + 0.78 * k)), x = 2.05 - 3.7 * k, back = 0.3 + 0.35 * k, a = scatter(17 * k + side) - 0.5;
    const path = [[0, 0.02, 0.15], [0.04, 0.16, 0.5], [0.12, 0.55, 0.92], [0.3, 1.05, 1.07], [0.55, 1.52, 0.98], [0.82, 1.88, 0.72], [1, 2.05, 0.5]].map(([back1, y, z]) =>
      [x - back * back1 + 0.07 * a, y * long, spine(x) + side * z * (0.55 + 0.45 * long) + 0.12 * a * y]);
    const most = even(path, 60).slice(0, Math.ceil(60 * whole)), taper = (s) => 1 - 0.42 * s * whole;
    return beam(most, { up: [1, 0, 0], wide: (s) => 0.052 * taper(s), thin: (s) => 0.026 * taper(s), corner: 0, end: 0.02, n: 12, u: 18, v: 8, ...bone });
  };
  const parts = [];
  for (let k = 0; k < 13; k++) for (const side of [-1, 1]) {
    const gone = { '4-1': 0, '91': 0, '71': 0.42, '10-1': 0.55, '21': 0.7, '12-1': 0 }[`${k}${side}`] ?? 1;
    if (gone) parts.push(rib(k / 12, side, gone));
  }
  // its back: drums that get larger, then ever smaller, each with a wing on either side
  const drums = [];
  for (let x = 2.1, n = 0; x > -7.6; n++) {
    const size = x > -3 ? 0.78 + 0.22 * ramp(2, -2, x) : 0.24 + 0.76 * ramp(-7.8, -3, x), off = n > 25 ? 0.16 * (scatter(n * 5.3) - 0.5) : 0.03 * (scatter(n) - 0.5);
    drums.push({ x, size, z: spine(x) + off, turn: 0.12 * (scatter(n * 3.1) - 0.5) * (n > 25 ? 6 : 1), y: 0.12 * size - 0.03 });
    x -= 0.33 * size + 0.02;
  }
  const row = (skin, all, wide = 1) => skin.again(all.map(({ x, y, z, turn, size }) => [...[x, y, z].map((v) => Math.round(1000 * v)), +turn.toFixed(2), +(size * wide).toFixed(2), +size.toFixed(2)]));
  parts.push(
    row(turned(metres([[-0.145, 0], [-0.145, 0.15], [-0.12, 0.172], [0, 0.146], [0.12, 0.172], [0.145, 0.15], [0.145, 0]]), { n: 14, u: 12, v: 18, faint: 1, ...bone }), drums),
    row(beam([[0, 0, -0.62], [0.02, 0.05, -0.35], [0, 0.03, 0], [0.02, 0.05, 0.35], [0, 0, 0.62]], { up: [0, 1, 0], wide: 0.02, thin: (s) => 0.075 + 0.035 * cos(4 * PI * s), corner: 0, end: 0.05, n: 14, u: 14, ...bone }), drums.filter(({ x }) => x < 0.3 && x > -5.6)),
    // the skull, upside down and half sunk: wings behind the eyes, a long narrow snout with a keel, and its ear bones
    sheet((s, v) => {
      const wide = 0.1 + 0.52 * (1 - s) ** 1.15 + 0.52 * ramp(0.23, 0.15, s) * ramp(-0.01, 0.06, s) - 0.12 * Math.exp(-(((s - 0.235) / 0.03) ** 2));
      const end = sqrt(max(0, 1 - max(0, abs(2 * s - 1) - 0.94) ** 2 / 0.0036)), tall = 0.1 + 0.24 * ramp(0.42, 0.05, s), across = cos(v), top = sin(v) > 0 ? 1 : 0;
      const keel = 0.1 * ramp(0.12, 0.3, s) * Math.exp(-((across / 0.16) ** 2)), groove = 0.07 * ramp(0.2, 0.35, s) * Math.exp(-(((abs(across) - 0.45) / 0.2) ** 2));
      return [1000 * (2.4 + 3.7 * s - 0.35 * across ** 2 * ramp(0.2, 0.05, s)), 1000 * (0.03 + 0.1 * s + end * (sin(v) * tall + top * (keel - groove))), 1000 * (0.1 * s + end * across * wide)];
    }, { rounds: 10, n: 26, u: 40, v: 36, faint: 1.5, ...bone }),
    ...[-1, 1].map((side) => boulder([2.85, 0.33, 0.36 * side], [0.15, 0.1, 0.09], 11 + side, bone)),
    // and its jaws, each as long as three people
    beam([[2.5, 0.12, -1.02], [2.9, 0.22, -1.24], [3.9, 0.3, -1.46], [5, 0.26, -1.22], [5.9, 0.14, -0.66], [6.5, 0.02, -0.12]], { up: [0, 1, 0], wide: (s) => 0.15 - 0.075 * ramp(0, 0.3, s) + 0.02 * s, thin: (s) => 0.075 - 0.02 * s, corner: 0, end: 0.03, n: 16, u: 26, v: 12, ...bone }),
    beam([[2.7, 0.06, 1.3], [3.1, 0.12, 1.55], [4.1, 0.16, 1.98], [5.2, 0.14, 1.95], [6.2, 0.05, 1.5], [6.8, -0.06, 1.02]], { up: [0, 1, 0.5], wide: (s) => 0.15 - 0.075 * ramp(0, 0.3, s) + 0.02 * s, thin: (s) => 0.075 - 0.02 * s, corner: 0, end: 0.03, n: 16, u: 26, v: 12, ...bone }),
    // a shoulder blade, and ribs that have fallen
    sheet((s, v) => {
      const a = 1.25 * (s - 0.5), R = 0.26 + 0.5 * (0.5 + 0.5 * cos(v)) * (1 - 0.18 * (2 * s - 1) ** 2), end = sqrt(max(0, 1 - max(0, abs(2 * s - 1) - 0.9) ** 2 / 0.01));
      return [1000 * (1.35 + R * sin(a)), 1000 * (0.05 + 0.022 * sin(v) * end + 0.05 * cos(v)), 1000 * (1.45 + R * cos(a))];
    }, { rounds: 4, n: 12, u: 14, v: 14, faint: 1, ...bone }),
    beam([[-1.1, 0.03, -1.95], [-0.5, 0.07, -1.72], [0.3, 0.07, -1.75], [1, 0.02, -2.1]], { up: [0, 1, 0], wide: (s) => 0.026 - 0.008 * s, thin: (s) => 0.05 - 0.02 * s, corner: 0, end: 0.02, n: 12, u: 16, ...bone }),
    beam([[-2.9, 0.02, 1.0], [-2.2, 0.06, 1.35], [-1.4, 0.05, 1.42], [-0.7, 0, 1.2]], { up: [0, 1, 0], wide: (s) => 0.026 - 0.008 * s, thin: (s) => 0.05 - 0.02 * s, corner: 0, end: 0.02, n: 12, u: 16, ...bone }),
  );
  return parts;
};

/** Made of sand, with a bucket. The crown of each tower is five waves round. */
const castle = () => {
  const tower = (y, r, high) => {
    const crown = (s) => 1000 * 0.35 * r * Math.exp(-(((s - 0.785) / 0.045) ** 2));
    return upright([[y - 0.05, 0], [y - 0.05, 1.5 * r], [y, 1.38 * r], [y + 0.02, 1.2 * r], [y + high, r], [y + high, 0.7 * r], [y + high - 0.35 * r, 0.6 * r], [y + high - 0.35 * r, 0]],
      { metal: 'stone', coat: 'sand', n: 30, u: 30, v: 30, faint: 0.3 }).shift(1, 5, crown);
  };
  const wall = beam([[-0.21, 0.02, 0], [0.21, 0.02, 0]], { wide: (s) => 0.062 + 0.006 * cos(6 * PI * s), thin: 0.026, metal: 'stone', coat: 'sand', u: 12, v: 16, faint: 0.3 });
  return [
    tower(0, 0.062, 0.125).again([[-210, 0, -210, 0.3], [210, 0, -210, 1], [210, 0, 210, 2], [-210, 0, 210, 0]]),
    wall.again([[0, 0, -210, 0], [0, 0, 210, 0], [-210, 0, 0, PI / 2], [210, 0, 0, PI / 2]]),
    tower(0, 0.105, 0.19), tower(0.155, 0.055, 0.13),
    pole([[0, 0.24, 0], [0.006, 0.46, 0.003]], 0.0035, { coat: 'driftwood', n: 8, u: 6, v: 6, faint: 0.1 }),
    beam([[0.008, 0.425, 0.002], [0.05, 0.43, 0.012], [0.12, 0.418, 0]], { wide: 0.03, thin: 0.0012, end: 0.01, coat: 'faded red', n: 12, u: 10, v: 8, faint: 0.05 }),
  ];
};

// ---------------------------------------------------------------- and what stands in the other lands

const SUNSET = [0.197, -0.98];   // which way the sun goes down: a little north of west
/** A ring of standing stones, and two that carry a third, where the sun goes down. */
const stones = () => {
  // one as it was broken out of the hill: a metre high, `wide` along x and `thin` along z
  const stone = (seed, wide, thin, skin = {}) => {
    const made = upright([[-0.5, 0], [-0.5, 0.5], [0, 0.5], [0.55, 0.47], [0.86, 0.4], [0.97, 0.24], [1, 0]], { n: 22, u: 22, v: 24, metal: 'stone', coat: 'lichen', faint: 2, ...skin });
    for (const rows of made.modes.values()) [0, 2].forEach((axis) => { rows[axis] = rows[axis].map((v) => v * [2 * wide, 0, 2 * thin][axis]); });
    return made.crumple(0, 150 * wide, { waves: 9, rounds: 7, seed, only: (s) => sin(PI * s) ** 0.5 }).crumple(2, 190 * thin, { waves: 9, rounds: 7, seed: seed + 5, only: (s) => sin(PI * s) ** 0.5 })
      .crumple(1, 60, { waves: 5, rounds: 4, seed: seed + 9, only: (s) => sin(PI * s) });
  };
  const at = (a, r, turn, wide, tall) => [Math.round(1000 * r * cos(a)), 0, Math.round(1000 * r * sin(a)), +(-a + PI / 2 + turn).toFixed(2), wide, tall];
  const west = Math.atan2(SUNSET[1], SUNSET[0]), ring = [1, 2, 3, 4, 5, 6, 7, 8].map((k) => west + 0.36 + k * (2 * PI - 0.72) / 9), R = 7.6;
  return [
    stone(3, 0.95, 0.42).again([at(ring[0], R, 0.1, 1, 2.1), at(ring[3], R + 0.2, -0.2, 0.86, 1.7), at(ring[6], R - 0.1, 0.15, 1.05, 2.4)]),
    stone(8, 0.8, 0.46).again([at(ring[1], R, -0.12, 1.1, 1.6), at(ring[4], R + 0.1, 0.2, 1, 2.3)]),
    stone(14, 1.1, 0.38).again([at(ring[2], R - 0.2, 0.06, 0.8, 2.6), at(ring[7], R + 0.1, -0.1, 0.95, 1.9)]),
    // the two, and what they carry
    ...[-1, 1].map((side) => stone(20 + side, 0.82, 0.62).again([[R * SUNSET[0] - side * 1.12 * SUNSET[1], 0, R * SUNSET[1] + side * 1.12 * SUNSET[0]].map((v) => Math.round(1000 * v)).concat([+(-west + PI / 2).toFixed(2), 1, 3.05])])),
    beam([-1, 1].map((side) => [R * SUNSET[0] - side * 1.72 * SUNSET[1], 3.2, R * SUNSET[1] + side * 1.72 * SUNSET[0]]), { wide: 0.27, thin: 0.36, metal: 'stone', coat: 'lichen', n: 16, u: 14, v: 16, end: 0.02 })
      .crumple(1, 90, { waves: 4, rounds: 3, seed: 6 }).crumple(0, 60, { waves: 4, rounds: 3, seed: 16 }),
    // one has fallen, and a low flat one lies in the middle
    boulder([R * cos(ring[5]) * 1.04, 0.13, R * sin(ring[5]) * 1.04], [1.25, 0.5, 0.33], 31, { coat: 'lichen', u: 16, v: 20 }),
    boulder([0, -0.02, 0], [0.85, 0.62, 0.3], 44, { coat: 'lichen', u: 16, v: 20 }),
  ];
};

/** The outline of a six-sided column as waves round it: how much cos 6v, cos 12v and cos 18v there is of its radius, corner to corner 2. */
const SIX = [0, 6, 12, 18].map((q) => {
  const N = 3600, r = (v) => cos(PI / 6) / cos((((v + PI / 6) % (PI / 3)) + PI / 3) % (PI / 3) - PI / 6 || 0);
  let sum = 0;
  for (let n = 0; n < N; n++) { const v = 2 * PI * (n + 0.5) / N; sum += r(v) * cos(q * v); }
  return sum * (q ? 2 : 1) / N;
});
export const COLUMNS = (() => {  // [x, z, how high], m
  const apart = 0.76, all = [];
  for (let i = -10; i <= 10; i++) for (let j = -12; j <= 12; j++) {
    // a stair that climbs one way, and breaks off the other; and a few steps beside it
    const x = apart * cos(PI / 6) * i, z = apart * (j + 0.5 * i), chance = scatter(i * 3.7 + j * 9.1 + 5), bent = z + 0.09 * x * x;
    const stair = 3.1 * Math.exp(-(((x + 2.4) / (x < -2.4 ? 1.1 : 4.6)) ** 2) - ((bent - 0.8) / (bent > 0.8 ? 1.3 : 2.4)) ** 2), steps = 0.95 * Math.exp(-(((x - 3.2) / 1.6) ** 2) - ((z + 1.7) / 1.5) ** 2);
    const high = Math.max(stair, steps) * (0.94 + 0.12 * scatter(i * 1.3 + j * 5.3)) + 0.16 * chance;
    if (high > 0.24 && hypot(x / 5.6, z / 4.4) < 1.05) all.push([+x.toFixed(3), +z.toFixed(3), +high.toFixed(2)]);
  }
  return all;
})();
/** Basalt: it cracked as it cooled, along three waves, and each of its columns has six sides. */
const columns = () => {
  const r = 0.425, side = 7 / 3 * r * SIX[0], one = upright([[1 - side, r * SIX[0]], [1, r * SIX[0]], [1, 0]], { n: 44, u: 10, v: 24, metal: 'stone', coat: 'basalt', faint: 0.6 });
  // `upright` has turned it: round it runs in x and z, so its corners are added as waves there
  for (const [n, q] of [6, 12, 18].entries()) for (const [axis, sign] of [[0, 1], [2, -1]]) {
    const f = S.map((s) => 1000 * r * SIX[n + 1] * (s < 0.7 ? 1 : max(0, (1 - s) / 0.3)) / 2);
    if (axis === 0) one.add(0, q + 1, f).add(0, q - 1, f); else one.add(2, -(q + 1), f, sign).add(2, -(q - 1), f, -sign);
  }
  return [one.again(COLUMNS.map(([x, z, high], n) => [Math.round(1000 * x), -900, Math.round(1000 * z), 0, +(0.98 + 0.03 * scatter(n)).toFixed(3), +(high + 0.9).toFixed(2)]))];
};

/** Heaps of salt in a row, and the rake they were made with. */
const heaps = () => {
  const cone = upright([[-0.1, 1.3], [0, 1.24], [0.12, 1.12], [0.5, 0.72], [0.86, 0.3], [0.98, 0.12], [1.02, 0]], { n: 16, u: 16, v: 28, metal: 'stone', coat: 'salt', faint: 1.5 })
    .crumple('out', 70, { waves: 4, rounds: 5, seed: 3, only: (s) => sin(PI * s) });
  const lean = 0.42;
  return [
    cone.again([[-6100, -10, 150, 0.4, 0.95, 0.9], [-3000, 0, -120, 2.1, 1.1, 1.16], [100, 0, 90, 4, 1, 1], [3150, 0, -60, 1.2, 1.06, 1.08], [6000, 0, 130, 5.3, 0.72, 0.52]]),
    pole([[1.5, 0.05, 1.35], [1.32, 1.72, 1.35 - lean * 1.7]], 0.019, { coat: 'driftwood', v: 8, u: 14 }),
    beam([[1.06, 0.07, 1.36], [1.95, 0.05, 1.36]], { wide: 0.028, thin: 0.036, coat: 'driftwood', u: 8 }),
    beam([[0, 0, 0], [0, -0.11, 0]], { up: [1, 0, 0], wide: 0.011, thin: 0.011, coat: 'driftwood', u: 5, v: 6, n: 10 }).again([0, 1, 2, 3, 4, 5, 6].map((k) => [1100 + 134 * k, 66 - 2 * k, 1360, 0])),
    beam([[-1.45, 0.03, 0.9], [-1.62, 0.05, 3.5]], { wide: 0.022, thin: 0.14, coat: 'driftwood' }),
  ];
};

/** What children build in a wood: sticks that lean on a branch from both sides. */
const den = () => {
  const ridge = (x) => 0.32 + 0.31 * (x + 1.55), stick = (seed, wide) => pole(span(0, 1, 6, (s) => [0.035 * sin(4 * s + seed), -0.05 + 1.14 * s, 0.86 - 0.9 * s + 0.03 * sin(5 * s + 2 * seed)]),
    (s) => wide * (1 - 0.45 * s + 0.08 * sin(17 * s + seed)), { coat: 'bark', u: 12, v: 8, n: 16 });
  const row = (skin, from, step, many, seed) => skin.again([0, 1].flatMap((side) => Array.from({ length: many }, (_, k) => {
    const x = from + step * k + 0.08 * (scatter(seed + 3.1 * k + side) - 0.5), high = ridge(x) * (0.98 + 0.12 * scatter(seed * 2 + k + 7 * side));
    return [Math.round(1000 * x), 0, 0, +(PI * side + 0.3 * (scatter(seed + 5.7 * k + 3 * side) - 0.5)).toFixed(2), +(0.72 + 0.42 * high).toFixed(2), +high.toFixed(2)];
  })));
  return [
    pole([[-1.75, 0.1, 0.05], [-0.4, 0.66, -0.02], [0.9, 1.1, 0.03], [1.85, 1.36, -0.05]], (s) => 0.058 - 0.022 * s, { coat: 'bark', u: 24, v: 10 }),
    ...[-1, 1].map((side) => pole([[1.42, -0.1, 0.62 * side], [1.4, 0.7, 0.26 * side], [1.38, 1.42, -0.1 * side]], (s) => 0.046 - 0.012 * s, { coat: 'bark', u: 16, v: 10 })),
    row(stick(1, 0.03), -1.35, 0.3, 9, 11), row(stick(4, 0.022), -1.2, 0.3, 9, 5), row(stick(8, 0.027), -1.28, 0.62, 4, 23),
    // what they sat on, and a ring of cones that was a fire
    pole([[0.2, 0.08, 0.05], [0.95, 0.09, -0.3]], 0.1, { coat: 'bark', n: 14, u: 12, v: 12, end: 0.02 }),
    boulder([0, 0.02, 0], [0.1, 0.09, 0.07], 5, { u: 8, v: 10 }).again([0, 1, 2, 3, 4, 5, 6].map((k) => [Math.round(2650 + 330 * cos(0.9 * k)), 0, Math.round(420 + 330 * sin(0.9 * k)), k, 1, 1])),
  ];
};

/** A mill: its tower and cap. What turns is told below. */
const mill = () => {
  const plaster = { metal: 'stone', n: 20, u: 16, v: 40 }, r = (y) => 2.35 - 0.095 * y;
  const pane = (y, a) => {
    const at = (out, up, side) => { const R = r(y + up) + out; return [R * cos(a) - side * sin(a), y + up, R * sin(a) + side * cos(a)]; }, up = [cos(a), 0, sin(a)];
    const bar = (path, wide, thin, skin) => beam(path, { up, wide, thin, u: 8, metal: 'stone', coat: 'whitewash', ...skin });
    return [
      bar([at(0, 0, 0), at(0, 0.7, 0)], 0.04, 0.26, { metal: 'glass', coat: 'screen', end: 0.004 }), bar([at(0.022, 0, 0), at(0.022, 0.7, 0)], 0.014, 0.016), bar([at(0.022, 0.35, -0.26), at(0.022, 0.35, 0.26)], 0.014, 0.016),
      ...[-0.03, 0.74].map((h) => bar([at(0.03, h, -0.36), at(0.03, h, 0.36)], 0.06, 0.045, { metal: 'wood', coat: 'oak' })), ...[-0.31, 0.31].map((side) => bar([at(0.02, 0, side), at(0.02, 0.72, side)], 0.045, 0.045, { metal: 'wood', coat: 'oak' })),
    ];
  };
  const back = PI;                                        // the door, and the pole that turned the cap into the wind
  return [
    upright([[-1.2, 0], [-1.2, 2.55], [0.5, 2.5], [0.62, 2.42], [0.66, 0]], { ...plaster, coat: 'stone' }),
    upright([[0.4, 0], [0.4, r(0.4)], [7.1, r(7.1)], [7.1, 0]], { ...plaster, n: 36, u: 30, coat: 'whitewash' }),
    upright([[7, 0], [7, 1.78], [7.12, 1.86], [7.3, 1.84], [7.36, 1.72], [8.2, 1.5], [8.9, 1.05], [9.3, 0.5], [9.42, 0]], { metal: 'wood', coat: 'thatch', n: 28, u: 30, v: 40 }).shift(0, 0, (s) => 160 * ramp(0.3, 0.9, s)),
    pole([[0.4, 7.86, 0], [2.32, 8.06, 0]], 0.17, { coat: 'oak', v: 14 }),                    // the shaft
    upright([[-0.12, 0], [-0.12, 0.26], [0.12, 0.26], [0.12, 0]], { metal: 'iron', coat: 'rusty', u: 10, v: 16 }).placed(2, -84, [2290, 8055, 0]),
    ...[-1, 1].map((side) => pole([[-1.5, 7.5, 0.5 * side], [-2.9, 4.2, 0.24 * side], [-4.55, 0.25, 0]], 0.055, { coat: 'driftwood' })),
    pole([[-4.6, -0.5, 0], [-4.55, 0.95, 0]], 0.09, { coat: 'driftwood' }),
    beam([[-r(1.6) - 0.03, 0.55, 0], [-r(1.6) + 0.02, 2.42, 0]], { up: [1, 0, 0], wide: 0.08, thin: 0.46, coat: 'red paint', end: 0.01, v: 20 }),
    ...[-1, 1].map((side) => beam([[-r(1.6) - 0.05, 0.5, 0.52 * side], [-r(1.6) + 0.01, 2.5, 0.52 * side]], { up: [1, 0, 0], wide: 0.1, thin: 0.07, coat: 'oak' })),
    beam([[-r(1.6), 2.54, -0.66], [-r(1.6), 2.54, 0.66]], { up: [1, 0, 0], wide: 0.11, thin: 0.09, coat: 'oak' }),
    ...[[0.2, 2.75], [0.42, 3.15]].map(([y, x]) => beam([[-x + (y > 0.3 ? 0.3 : 0), y > 0.3 ? 0.24 : 0.06, -0.7], [-x + (y > 0.3 ? 0.3 : 0), y > 0.3 ? 0.24 : 0.06, 0.7]], { wide: 0.14, thin: 0.3, metal: 'stone', coat: 'stone' })),
    ...[[4.4, back + 0.05], [2.6, 0.75], [2.6, -0.8], [5.2, 1.7], [5.2, -1.65]].flatMap(([y, a]) => pane(y, a)),
    // a millstone leans at its foot
    upright([[-0.09, 0.16], [-0.09, 0.6], [0.09, 0.6], [0.09, 0.16], [-0.09, 0.16]], { metal: 'stone', coat: 'stone', open: true, n: 24, u: 16, v: 30 }).placed(0, 74, [-1500, 560, 2360]),
  ];
};
/** Its four sails, flat on the ground: they turn about y. */
const sails = () => {
  const arms = (all) => [0, 1, 2, 3].flatMap((k) => all.map(([x, y, z]) => [Math.round(x * cos(k * PI / 2) + z * sin(k * PI / 2)), y, Math.round(z * cos(k * PI / 2) - x * sin(k * PI / 2)), +(k * PI / 2).toFixed(4)]));
  const from = 1.25, to = 5.55, broad = 1.12;
  return [
    beam([[0.05, 0, 0], [5.7, 0.02, 0]], { wide: (s) => 0.085 - 0.045 * s, thin: (s) => 0.095 - 0.05 * s, coat: 'oak', u: 14 }).again(arms([[0, 0, 0]])),
    beam([[from, 0.09, 0], [to, 0.09, 0]], { wide: 0.016, thin: 0.022, coat: 'oak', u: 5, n: 14 }).again(arms([[0, 30, 1000 * broad], [0, 10, 540], [0, -40, -260]])),
    beam([[0, 0.05, -0.28], [0, 0.12, broad + 0.02]], { wide: 0.014, thin: 0.018, coat: 'oak', u: 5, v: 6, n: 12 }).again(arms(Array.from({ length: 12 }, (_, k) => [1000 * (from + (to - from) * k / 11), 0, 0]))),
    // cloth, let out half the way
    sheet((s, v) => {
      const x = from + 0.03 + (to - from - 0.1) * s, z = 0.03 + (broad - 0.06) * (0.5 + 0.5 * cos(v)) * (0.56 + 0.44 * ramp(0.7, 0.1, s) + 0.03 * sin(9 * s)), thick = 0.006 * sin(v);
      return [1000 * x, 1000 * (0.155 + 0.07 * sin(PI * min(1, z / broad)) + thick), 1000 * z];
    }, { rounds: 5, n: 18, u: 20, v: 14, metal: 'plastic', coat: 'canvas', faint: 0.8 }).again(arms([[0, 0, 0]])),
  ];
};

/** A frame with nothing about it. The door that hangs in it is told below. */
const door = () => [
  ...[-1, 1].map((side) => beam([[0.5 * side, -0.6, 0], [0.5 * side, 2.08, 0]], { up: [1, 0, 0], wide: 0.055, thin: 0.075, coat: 'faded green', u: 20 })),
  beam([[-0.62, 2.12, 0], [0.62, 2.12, 0]], { wide: 0.055, thin: 0.085, coat: 'faded green' }),
  beam([[-0.68, 2.19, 0.012], [0.68, 2.19, 0.012]], { wide: 0.022, thin: 0.12, coat: 'faded green' }),
  beam([[-0.6, 0.02, 0], [0.6, 0.02, 0]], { wide: 0.04, thin: 0.16, metal: 'stone', coat: 'stone' }),
  beam([[-0.42, 0.012, 0.62], [0.42, 0.008, 0.6]], { wide: 0.02, thin: 0.26, metal: 'plastic', coat: 'crust', u: 14 }), // a mat
];
/** x runs from its hinges to its handle. */
const leaf = () => [
  beam([[0.43, 0.05, 0], [0.43, 2.06, 0]], { up: [0, 0, 1], wide: 0.02, thin: 0.43, coat: 'faded green', end: 0.001, n: 60, u: 18, v: 16 }),
  ...[[0.45, 0.62], [1.12, 0.36], [1.66, 0.26]].flatMap(([y, high]) => [0.235, 0.615].map((x) => beam([[x, y - high / 2 + 0.02, 0], [x, y + high / 2 - 0.02, 0]], { up: [0, 0, 1], wide: 0.029, thin: 0.135, coat: 'faded green', end: 0.03, u: 10, v: 16 }))),
  ...[-1, 1].flatMap((side) => [
    beam([[0.775, 0.93, 0.022 * side], [0.775, 1.12, 0.022 * side]], { up: [0, 0, 1], wide: 0.005, thin: 0.026, metal: 'brass', coat: 'tarnish', u: 8, n: 12, faint: 0.2 }),
    upright([[0, 0], [0, 0.013], [0.03, 0.011], [0.042, 0.026], [0.062, 0.031], [0.08, 0.02], [0.084, 0]], { metal: 'brass', coat: 'worn', n: 18, u: 18, v: 18, faint: 0.15 }).placed(0, 90 * side, [775, 1075, 20 * side]),
    beam([[0.775, 0.955, 0.0275 * side], [0.775, 0.99, 0.0275 * side]], { up: [0, 0, 1], wide: 0.002, thin: 0.006, metal: 'plastic', coat: 'black', u: 6, v: 8, n: 10, faint: 0.1 }),
  ]),
  ...[0.3, 1.8].map((y) => pole([[0, y - 0.06, 0.016], [0, y + 0.06, 0.016]], 0.011, { metal: 'iron', coat: 'rusty', u: 5, v: 8, n: 10, faint: 0.2 })),
];

export const HIGH = 3;           // m, the floor of the refuge over the sand
/** A hut on stilts, for whoever the tide catches out there. Its stair comes down along x. */
const refuge = () => {
  const wood = { coat: 'driftwood' }, parts = [], w = 1.75;
  for (const x of [-w, w]) for (const z of [-w, w]) parts.push(pole([[1.12 * x, -2.2, 1.12 * z], [x, HIGH + (x > 0 ? 1.02 : 0), z]], (s) => 0.15 - 0.03 * s, { ...wood, v: 14, u: 18 }));
  for (const side of [-1, 1]) {
    parts.push(beam([[-1.09 * w, 0.5, side * 1.09 * w], [w, HIGH - 0.35, side * w]], { wide: 0.05, thin: 0.035, ...wood }), beam([[1.09 * w, 0.5, side * 1.12 * w], [-w, HIGH - 0.35, side * 1.03 * w]], { wide: 0.05, thin: 0.035, ...wood }));
    parts.push(beam([[-w - 0.2, HIGH - 0.17, side * w], [w + 0.2, HIGH - 0.17, side * w]], { wide: 0.09, thin: 0.07, ...wood }));
  }
  parts.push(beam([[-1.09 * w, 0.6, -1.09 * w], [-w, HIGH - 0.4, w]], { up: [1, 0, 0], wide: 0.035, thin: 0.05, ...wood }), beam([[-1.09 * w, 0.6, 1.09 * w], [-w, HIGH - 0.4, -w]], { up: [1, 0, 0], wide: 0.035, thin: 0.05, ...wood }));
  // its floor, board by board
  const board = drawn([[0, 1000 * HIGH - 20, -1920], [0, 1000 * HIGH - 20, 1920]], { beam: BOARD, up: [0, 1, 0], wide: 19, thin: 98, corner: 0.11, n: 48, u: 4, v: 8, metal: 'wood', coat: 'driftwood', faint: 1 });
  parts.push(board.again(Array.from({ length: 19 }, (_, k) => [Math.round(-1890 + 210 * k), Math.round(5 * (scatter(k) - 0.5)), Math.round(50 * (scatter(k + 40) - 0.5)), 0])));
  // the hut: posts, boards all round it, a door, two windows and a roof
  const [x0, x1, z0] = [-1.8, 0.35, 1.55], high = 1.95, wall = { wide: 0.012, thin: 0.075, coat: 'tarred', u: 5, n: 14 };
  const long = beam([[x0, 0, 0], [x1, 0, 0]], { up: [0, 0, 1], ...wall }), broad = beam([[0, 0, -z0], [0, 0, z0]], { up: [1, 0, 0], ...wall });
  const rows = Array.from({ length: 14 }, (_, k) => Math.round(1000 * (HIGH + 0.075 + 0.142 * k)));
  parts.push(long.again(rows.flatMap((y) => [[0, y, -1000 * z0, 0], [0, y, 1000 * z0, 0]])), broad.again(rows.flatMap((y) => [[1000 * x0, y, 0, 0], [1000 * x1, y, 0, 0]])));
  for (const x of [x0, x1]) for (const z of [-z0, z0]) parts.push(beam([[x, HIGH, z], [x, HIGH + high + 0.03, z]], { up: [1, 0, 0], wide: 0.05, thin: 0.05, coat: 'whitewash' }));
  const gable = (x) => sheet((s, v) => [1000 * x + 12 * sin(v), 1000 * (HIGH + high - 0.02 + 0.78 * s), 1000 * (z0 + 0.02) * (1 - s) * cos(v)], { rounds: 3, n: 14, u: 8, v: 16, metal: 'wood', coat: 'tarred', faint: 1 });
  parts.push(gable(x0), gable(x1));
  for (const side of [-1, 1]) parts.push(beam([[x0 - 0.2, HIGH + high + 0.33, side * 0.84], [x1 + 0.25, HIGH + high + 0.33, side * 0.84]], { up: [0, 0.905, side * 0.425], wide: 0.022, thin: 1.02, coat: 'red paint', u: 8, v: 16 }));
  parts.push(pole([[x0 - 0.21, HIGH + high + 0.8, 0], [x1 + 0.26, HIGH + high + 0.8, 0]], 0.045, { coat: 'red paint' }),
    beam([[x1 + 0.02, HIGH + 0.03, 0.55], [x1 + 0.02, HIGH + 1.82, 0.55]], { up: [1, 0, 0], wide: 0.02, thin: 0.37, coat: 'whitewash', v: 16 }),
    pole([[x1 + 0.05, HIGH + 0.95, 0.27], [x1 + 0.05, HIGH + 1.09, 0.27]], 0.012, { metal: 'iron', coat: 'black', u: 6, n: 10 }));
  for (const [x, z, along] of [[x1 + 0.018, -0.75, 0], [(x0 + x1) / 2, z0 + 0.018, 1], [(x0 + x1) / 2, -z0 - 0.018, 1]]) {
    const at = (a, y) => (along ? [x + a, HIGH + y, z] : [x, HIGH + y, z + a]), up = along ? [0, 0, 1] : [1, 0, 0];
    parts.push(beam([at(0, 0.98), at(0, 1.5)], { up, wide: 0.012, thin: 0.27, metal: 'glass', coat: 'screen', u: 6, v: 12, end: 0.004 }), ...[0.96, 1.52].map((y) => beam([at(-0.33, y), at(0.33, y)], { up, wide: 0.024, thin: 0.03, coat: 'whitewash', u: 6 })),
      ...[-0.3, 0, 0.3].map((a) => beam([at(a, 0.96), at(a, 1.52)], { up, wide: a ? 0.024 : 0.016, thin: a ? 0.03 : 0.012, coat: 'whitewash', u: 6 })));
  }
  // a bench by the door, the railing, and the stair
  parts.push(beam([[0.62, HIGH + 0.43, -1.45], [0.62, HIGH + 0.43, -0.2]], { wide: 0.02, thin: 0.15, ...wood }), ...[-1.3, -0.35].map((z) => beam([[0.62, HIGH, z], [0.62, HIGH + 0.42, z]], { up: [0, 0, 1], wide: 0.02, thin: 0.13, ...wood, u: 6 })));
  const rail = (path) => pole(path, 0.032, { ...wood, u: 10 }), foot = [w + 0.2 + 3.9, 0];
  for (const y of [0.52, 0.98]) {
    parts.push(...[-1, 1].map((side) => rail([[x1, HIGH + y, side * 1.8], [w, HIGH + y, side * 1.8]])));
    for (const [a, b] of [[-1.8, -0.62], [0.62, 1.8]]) parts.push(rail([[w + 0.02, HIGH + y, a], [w + 0.02, HIGH + y, b]]));
    parts.push(...[-1, 1].map((side) => rail([[w, HIGH + y, 0.62 * side], [foot[0] - 0.25, y + 0.1, 0.62 * side]])));
  }
  for (const side of [-1, 1]) {
    parts.push(pole([[w, HIGH - 0.3, 0.62 * side], [w, HIGH + 1.02, 0.62 * side]], 0.045, { ...wood }), pole([[foot[0] - 0.3, -1, 0.62 * side], [foot[0] - 0.3, 1.14, 0.62 * side]], 0.05, { ...wood }));
    parts.push(beam([[w, HIGH - 0.12, 0.56 * side], [foot[0], -0.14, 0.56 * side]], { up: [0, 1, 0], wide: 0.09, thin: 0.028, ...wood }));
  }
  const treads = 15;
  parts.push(beam([[0, 0, -0.56], [0, 0, 0.56]], { up: [0, 1, 0], wide: 0.018, thin: 0.13, ...wood, u: 5, n: 14 }).again(Array.from({ length: treads }, (_, k) => {
    const s = (k + 0.5) / treads;
    return [Math.round(1000 * (w + 0.14 + 3.86 * s)), Math.round(1000 * (HIGH * (1 - s) - 0.02)), 0, +(0.03 * (scatter(k) - 0.5)).toFixed(3)];
  })));
  return parts;
};

const standing = { wreck: wreck(), jetty: jetty(), boat: boat(), fire: fire(), buoy: buoy(), lighthouse: lighthouse(), organ: organ(), bones: bones(), castle: castle(),
  stones: stones(), columns: columns(), heaps: heaps(), den: den(), mill: mill(), sails: sails(), door: door(), leaf: leaf(), refuge: refuge() };

const print = (all) => `{
${Object.entries(all).map(([name, skins]) => `  ${JSON.stringify(name)}: [\n${skins.map((s) => `    ${JSON.stringify(s)},`).join('\n')}\n  ],`).join('\n')}
}`;
writeFileSync(new URL('../src/forms.js', import.meta.url), `// Generated by tools/forms.mjs.

// thing: [skin…], skin: [is u a loop? (2: no, and it is open at both ends), mesh along u, mesh along v, metal, coat, waves, copies…],
// wave: [coordinate, m, amplitudes over n…]. A negative m stands for sin |m|v. Millimetres.
// copy: [x, y, z, turned about y, times as wide, times as tall], for a skin that is there more than once.
export const FORMS = ${print(things)};

// What stands about on the shore (see landmarks.js).
export const STANDING = ${print(standing)};

// What lies on the sand (see strewn.js).
export const STREWN = ${print(strewn)};

// Birds, in the air and on their feet (see birds.js); what covers a skin is the part it is.
export const BIRDS = ${print(birds)};

// A seal, stretched out straight (see fur.js): its body, fore and hind flippers and eyes, on its right and on its left.
export const SEAL = [
${seal.map((skin) => `  ${JSON.stringify(skin)},`).join('\n')}
];

// A dog, each part of it stretched out straight (see pelt.js).
export const DOG = [
${dog.map((skin) => `  ${JSON.stringify(skin)},`).join('\n')}
];

// Roe deer and rabbits (see hides.js).
export const DEER = [
${deer.map((skin) => `  ${JSON.stringify(skin)},`).join('\n')}
];
export const RABBIT = [
${rabbit.map((skin) => `  ${JSON.stringify(skin)},`).join('\n')}
];
`);
