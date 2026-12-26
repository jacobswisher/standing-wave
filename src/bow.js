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

// Drops of mist are fifty times as small, only some waves wide, and so their bow is broad, and white. But some of the
// light that grazes a drop runs round it, and leaves it the way it came. Those waves come from all round the rim, and
// where they meet again, about the shadow of your head, there are rings of colour, a glory: J₀(u)² + 2¼·J₂(u)², where
//
//     Jₙ(u) = 1/2π ∮ cos(nφ − u·sin φ) dφ.

const MIST = 5.6e-6;                               // m, the radius of most
const ROUND = 128;                                 // waves from so many places on the rim

/** Jₙ(u), as a sum of waves. */
export function bessel(n, u) {
  let sum = 0;
  for (let i = 0; i < ROUND; i++) sum += Math.cos(n * TAU * i / ROUND - u * Math.sin(TAU * i / ROUND));
  return sum / ROUND;
}

export const WIDEST = 62 * TAU / 360, SAMPLES = 1024;

// All that follows takes a moment, so it goes step by step: see later.js.

/** Makes a table of what `wave` is from `from` to `to`, and returns what reads it. */
function* table(wave, from, to) {
  const values = new Float32Array((to - from) / STEP + 2);
  for (let i = 0; i < values.length; i++) {
    values[i] = wave(from + i * STEP);
    if (i % 64 === 0) yield;
  }
  return (x) => {
    const at = (Math.min(to, Math.max(from, x)) - from) / STEP, i = Math.floor(at);
    return values[i] + (values[i + 1] - values[i]) * (at - i);
  };
}

/** The colours at SAMPLES angles from 0 to WIDEST, three numbers each: all drops, the whole spectrum. */
function* colours(size, spread, send) {
  const sharp = new Float32Array(3 * SAMPLES);
  for (let nm = 400; nm <= 700; nm += 10) {
    const hue = emission(nm);
    for (const [off, often] of [[-1.5, 0.12], [-1, 0.25], [-0.5, 0.38], [0, 0.43], [0.5, 0.38], [1, 0.25], [1.5, 0.12]]) {
      const sent = send(nm, size * Math.exp(off * spread));
      for (let i = 0; i < SAMPLES; i++) {
        const much = often * sent(i * WIDEST / (SAMPLES - 1));
        for (let c = 0; c < 3; c++) sharp[3 * i + c] += much * hue[c];
      }
    }
    yield;
  }
  // the sun is a disc, half a degree across, not a point
  const disc = Math.round(SUN / WIDEST * SAMPLES), light = sharp.map((_, i) => {
    let sum = 0;
    for (let n = -disc; n <= disc; n++) sum += (sharp[3 * Math.abs(Math.floor(i / 3) + n) + i % 3] ?? 0) * Math.sqrt(1 - (n / (disc + 1)) ** 2);
    return sum;
  });
  const most = light.reduce((a, b) => Math.max(a, b), 0);
  return light.map((v) => v / most);
}

const airys = () => table((z) => airy(z) ** 2, -FAR, NEAR);
/** One bow: how much light there is at some angle. `share`: reads that table. */
function bow(share, nm, bounces, drop) {
  const { angle, wide } = edge(nm, bounces, drop), way = bounces === 1 ? 1 : -1;
  return (from) => { const z = way * (from - angle) / wide; return z > NEAR ? 0 : share(z); };
}

/** What rain sends back: both bows. */
export function* rainbow() {
  const share = yield* airys();
  return yield* colours(DROP, 0.1, (nm, drop) => {
    const first = bow(share, nm, 1, drop), second = bow(share, nm, 2, drop);
    return (from) => first(from) + 0.42 * second(from);
  });
}

/** What mist sends back: the glory, and the white bow. */
export function* mistbow() {
  const share = yield* airys(), glory = yield* table((u) => bessel(0, u) ** 2 + 2.25 * bessel(2, u) ** 2, 0, 110);
  return yield* colours(MIST, 0.16, (nm, drop) => {
    const white = bow(share, nm, 1, drop), k = TAU * drop / (nm * 1e-9);
    return (from) => glory(k * from) + 0.9 * white(from) * Math.min(1, (from / 0.5) ** 3);
  });
}
