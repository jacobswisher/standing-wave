import { Field, mode, TAU } from './psi.js';
import { shared, WIND } from './world.js';

// Mist: some mornings it is there before the sun (see hours.js), and it goes as that climbs. A bank lies on
// the water and in the hollows, thinner haze reaches higher; and with hardly any wind the bank drifts by in waves.
export const banks = new Field('banks', [[0.6, 120, 0.7], [0.5, 62, -0.5], [0.42, 31, 0.2], [0.3, 15, -0.9]].map(([a, wavelength, aside], n) =>
  mode(a, wavelength, WIND + aside, { phase: 1.7 * n * n + 2, omega: TAU * 0.7 / wavelength, skew: 0.4 })));
Object.assign(shared, banks.uniforms);

/** Needs airGLSL. */
export const mistGLSL = /* glsl */ `
uniform vec3 uMist;                       // how dense it is; your eyes, m above the sea; 1 while the mirrored world is drawn
const vec2 THINS = vec2(1.6, 30.);        // m of height over which the bank, and the haze, thin out
const vec2 DENSE = vec2(.1, .0032);       // the share of a wave that a metre of them takes, at the level of the sea

// The light that drops send you from direction d: some of the sky's, and of the sun's, if that reaches them. They
// throw most of it onwards, so it is brightest towards the sun.
vec3 mistlight(vec3 d, float lit) {
  float on = dot(d, uSun), glow = packet(2., on), core = packet(28., on);
  return .5 * air(normalize(vec3(d.x, .1, d.z))) + uFill * 1.05 * film(590., .22)
       + lit * uHour.w * (.3 + .75 * glow + core) * film(mix(480., 330., glow), .45);
}
`;
