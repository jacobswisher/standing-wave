import { TAU } from './psi.js';

// Closed lines. A point that goes round and comes back to where it was, z(t) = x + iy, is a sum of turning circles, z(t) = Σ cₖ e^{ikt}.

export const UNIT = 4000;          // what the numbers cₖ of a drawing are written in: so many are as much as it is high

/** Letters → whole numbers, as `pack` in tools/trace.mjs has written them down. */
export function unpack(text) {
  const code = (n) => { const at = text.charCodeAt(n); return at - 40 - (at > 92) - (at > 96); }, out = [];
  for (let n = 0; n < text.length; n++) {
    const first = code(n);
    if (first < 81) out.push(first - 40);
    else if (first < 84) { const more = (first - 81) * 85 + code(++n); out.push((more % 2 ? -1 : 1) * (41 + (more >> 1))); }
    else { out.push(code(n + 1) * 85 + code(n + 2) - 3612); n += 2; }
  }
  return out;
}

/** The waves of a closed line, given by points that are equally far from each other: cₖ for k = −most … most, a real and an imaginary part each. */
export function wavesOf(points, most) {
  const many = points.length, waves = [];
  for (let k = -most; k <= most; k++) {
    let a = 0, b = 0;
    for (let i = 0; i < many; i++) { const t = -TAU * ((k * i) % many) / many, c = Math.cos(t), s = Math.sin(t), [x, y] = points[i]; a += x * c - y * s; b += x * s + y * c; }
    waves.push(a / many, b / many);
  }
  return waves;
}
/** And back: `many` points of the line that the first `upTo` of them make: [x, y, x, y, …]. */
export function pointsOf(waves, many, upTo = Infinity) {
  const most = (waves.length / 2 - 1) / 2, last = Math.min(most, upTo), out = new Float32Array(2 * many);
  for (let i = 0; i < many; i++) {
    const c = Math.cos(TAU * i / many), s = Math.sin(TAU * i / many);
    let x = waves[2 * most], y = waves[2 * most + 1], u = 1, v = 0;
    for (let k = 1; k <= last; k++) { // the circles that turn to the left, and those that turn to the right
      [u, v] = [u * c - v * s, u * s + v * c];
      const n = 2 * (most + k), m = 2 * (most - k), [a, b, p, q] = [waves[n], waves[n + 1], waves[m], waves[m + 1]];
      x += a * u - b * v + p * u + q * v;
      y += a * v + b * u + q * u - p * v;
    }
    out[2 * i] = x;
    out[2 * i + 1] = y;
  }
  return out;
}
/** How long it is, if its points are joined. */
export const lengthOf = (points) => { let sum = 0; for (let n = 0, m = points.length - 2; n < points.length; m = n, n += 2) sum += Math.hypot(points[n] - points[m], points[n + 1] - points[m + 1]); return sum; };
