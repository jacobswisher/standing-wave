// From drawn curves to waves: what spectra.mjs and forms.mjs share.

export const SAMPLES = 512;

export const arc = (cx, cy, rx, ry, from, to, steps = 48) =>
  Array.from({ length: steps + 1 }, (_, i) => {
    const a = (from + (to - from) * i / steps) * Math.PI / 180;
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
  });

/** Points evenly spaced along a polyline, in any number of dimensions. */
export function even(points, samples = SAMPLES, loop = false) {
  const at = [0];
  for (let i = 1; i < points.length; i++) {
    at.push(at[i - 1] + Math.hypot(...points[i].map((v, c) => v - points[i - 1][c])));
  }
  let i = 1;
  return Array.from({ length: samples }, (_, n) => {
    const d = at.at(-1) * (loop ? n : n + 0.5) / samples;
    while (at[i] < d) i++;
    const f = (d - at[i - 1]) / (at[i] - at[i - 1] || 1);
    return points[i].map((v, c) => points[i - 1][c] + f * (v - points[i - 1][c]));
  });
}

/** f = Σ aₙ cos(ns) on 0..π: the standing waves of a box. */
export const box = (f, count) => Array.from({ length: count }, (_, n) =>
  f.reduce((sum, v, i) => sum + v * Math.cos(n * Math.PI * (i + 0.5) / f.length), 0) * (n ? 2 : 1) / f.length);

/** The same for a closed loop: amplitudes of 1, cos u, sin u, cos 2u, sin 2u, … */
export const ring = (f, count) => Array.from({ length: count }, (_, i) => {
  const n = (i + 1) >> 1, wave = i % 2 || !i ? Math.cos : Math.sin;
  return f.reduce((sum, v, j) => sum + v * wave(n * 2 * Math.PI * j / f.length), 0) * (n ? 2 : 1) / f.length;
});
