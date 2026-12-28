import { re } from './psi.js';
import { STROKE } from './trails.js';

// The way of a stick through the sand, as strokes: a wave packet of depth every few centimetres (drawn in traces.js).

export const FURROW = 10, POKE = 11; // kinds of prints, a long stroke and a dot; for the others see trails.js and traces.js

/**
 * What the tip of a stick leaves behind: strokes of a `kind`, so far `apart`, and each so `deep`, m. They overlap, so that
 * the line is almost twice as deep; a slow wave runs along it, for no hand is quite steady.
 */
export function makeNib(kind, apart, deep) {
  let from = null;           // where the last stroke ends
  let corner, half;          // where the tip was last, and the middle of the way to there: a curve leads from there past that corner
  let long = 0, count = 0;   // strokes in this line, and in all of them
  const stroke = ([x, z], way, share, one = kind) => ({ x, z, way, side: 1, size: 1, kind: one, deep: deep * share * (1 + re(0.1, 0.45 * ++count)) });
  const between = (a, b, s) => a.map((v, i) => v + (b[i] - v) * s);

  /** Fills the straight way to a place with strokes, as far as they fit. */
  function fill(to, share, into) {
    for (;;) {
      const [dx, dz] = to.map((v, i) => v - from[i]), away = Math.hypot(dx, dz);
      if (away < apart) return;
      const end = between(from, to, apart / away);
      into.push(stroke(between(from, end, 0.5), [dx / away, dz / away], share));
      from = end;
      long++;
    }
  }

  return {
    /** Takes the tip on to a place in the world, pressed in so much, 0..1. Gives the strokes that this adds. */
    to(x, z, share = 1) {
      const place = [x, z], strokes = [];
      if (!from) { from = corner = half = place; return strokes; }
      const next = between(corner, place, 0.5), steps = Math.max(1, Math.ceil(Math.hypot(next[0] - half[0], next[1] - half[1]) / (0.4 * apart)));
      for (let n = 1; n <= steps; n++) fill(between(between(half, corner, n / steps), between(corner, next, n / steps), n / steps), share, strokes);
      corner = place;
      half = next;
      return strokes;
    },

    /** Lifts it. Gives what was still to be drawn: the rest of a line, or a dot. */
    up() {
      if (!from) return [];
      const strokes = [];
      fill(corner, 1, strokes);
      const [dx, dz] = corner.map((v, i) => v - from[i]), away = Math.hypot(dx, dz), middle = between(from, corner, 0.5);
      if (away > 0.35 * apart) strokes.push(stroke(middle, [dx / away, dz / away], long ? away / apart : 1));
      else if (!long && kind === STROKE) strokes.push(stroke(middle, [1, 0], 2, POKE));
      from = null;
      long = 0;
      return strokes;
    },
  };
}

// To be kept, a stroke is five whole numbers: where it is, in steps of 2 mm, which way it goes, in hundredths of a radian,
// how deep it is, in tenths of a millimetre, and its kind.
export const pack = (strokes) => strokes.flatMap(({ x, z, way: [dx, dz], deep, kind }) => [500 * x, 500 * z, 100 * Math.atan2(dz, dx), 1e4 * deep, kind].map(Math.round));
export const unpack = (numbers) => Array.from({ length: Math.floor(numbers.length / 5) }, (_, n) => {
  const [x, z, angle, deep, kind] = numbers.slice(5 * n, 5 * n + 5);
  return { x: x / 500, z: z / 500, way: [Math.cos(angle / 100), Math.sin(angle / 100)], side: 1, size: 1, kind, deep: deep / 1e4 };
});
