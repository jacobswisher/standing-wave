import { emission } from './light.js';
import { TAU } from './psi.js';

// The rainbow. Light that has been bounced once inside a drop turns back by 138° at least, and near there
// its waves crowd together and interfere. Airy added them up in 1838, to tell why there are faint bows
// within the bow: the light at an angle z from the edge is Ai(z)², where
//
//     Ai(z) = 1/π ∫ cos(t³/3 + z·t) dt.

const FAR = 24, NEAR = 5, STEP = 1 / 16;          // how far inside and outside of the edge, in units of z

/** Ai(z), as a sum of waves, which fade out where they would cancel. */
export function airy(z) {
  const dt = 0.03, last = Math.sqrt(Math.max(0, -z)) + 3;
  let sum = 0;
  for (let t = dt / 2; t < last + 2; t += dt) sum += Math.cos(t * t * t / 3 + z * t) * (t < last - 2 ? 1 : 1 / (1 + Math.exp(5 * (t - last))));
  return 2 * dt * sum / TAU;
}

const DROP = 0.27e-3;                              // m, the radius of most
const SUN = 0.0046;                                // radians, half its width
const water = (nm) => 1.3247 + 3046 / nm ** 2;    // how much slower light is in it

/** Where the edge is after `bounces`, in radians from the point opposite the sun, and how wide a unit of z is. */
export function edge(nm, bounces, drop = DROP) {
  const n = water(nm), p = bounces + 1, c = Math.sqrt((n * n - 1) / (p * p - 1)), s = Math.sqrt(1 - c * c);
  const turned = 2 * p * Math.asin(s / n) - 2 * Math.acos(c), angle = bounces === 1 ? turned : TAU / 2 - turned;
  const h = ((p * p - 1) ** 2 / (p * p)) * Math.sqrt((p * p - n * n) / (n * n - 1) ** 3);
  return { angle, wide: Math.cbrt(h) * (TAU * drop / (nm * 1e-9)) ** (-2 / 3) };
}

export const WIDEST = 62 * TAU / 360, SAMPLES = 1024;

/** The colour of the bow at SAMPLES angles from 0 to WIDEST, three numbers each: both bows, all drops, the whole spectrum. */
export function rainbow() {
  const waves = Float32Array.from({ length: (FAR + NEAR) / STEP + 2 }, (_, i) => airy(i * STEP - FAR) ** 2);
  const share = (z) => {
    if (z > NEAR) return 0;
    const at = (Math.max(z, -FAR) + FAR) / STEP, i = Math.floor(at);
    return waves[i] + (waves[i + 1] - waves[i]) * (at - i);
  };
  const sharp = new Float32Array(3 * SAMPLES);
  for (let nm = 400; nm <= 700; nm += 10) {
    const hue = emission(nm);
    for (const [drop, often] of [[0.9, 0.3], [1, 0.4], [1.1, 0.3]]) for (const [bounces, power] of [[1, 1], [2, 0.42]]) {
      const { angle, wide } = edge(nm, bounces, drop * DROP), way = bounces === 1 ? 1 : -1;
      for (let i = 0; i < SAMPLES; i++) {
        const much = often * power * share(way * (i * WIDEST / (SAMPLES - 1) - angle) / wide);
        for (let c = 0; c < 3; c++) sharp[3 * i + c] += much * hue[c];
      }
    }
  }
  // the sun is a disc, half a degree across, not a point
  const disc = Math.round(SUN / WIDEST * SAMPLES), light = sharp.map((_, i) => {
    let sum = 0;
    for (let n = -disc; n <= disc; n++) sum += (sharp[i + 3 * n] ?? 0) * Math.sqrt(1 - (n / (disc + 1)) ** 2);
    return sum;
  });
  const most = light.reduce((a, b) => Math.max(a, b), 0);
  return light.map((v) => v / most);
}
