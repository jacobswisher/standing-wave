import { TAU, re, im } from './psi.js';

// There are no pigments here. A colour is what is left when a beam of light meets a copy of
// itself that travelled `nm` nanometres further: |ψ₁ − ψ₂|², read at the three wavelengths a
// screen can emit. 270 → 650 nm runs white, straw, orange, crimson, violet, blue: a sunset.
// `v` is the strength of the second beam; the weaker it is, the paler the colour.

const WAVELENGTHS = [650, 532, 450];

export const film = (nm, v = 1) =>
  WAVELENGTHS.map((l) => (re(0.5, 0) - re(0.5 * v, TAU * nm / l)) ** 2 + im(0.5 * v, TAU * nm / l) ** 2);

export const css = (rgb, alpha = 1) =>
  `rgb(${rgb.map((c) => Math.round(255 * Math.min(1, c) ** (1 / 2.2))).join(' ')} / ${alpha})`;

export const lightGLSL = /* glsl */ `
const vec3 WAVELENGTHS = vec3(${WAVELENGTHS.map((l) => l.toFixed(1)).join(', ')});

vec3 film(float nm, float v) {
  vec3 c;
  for (int i = 0; i < 3; i++) {
    vec2 left = psi(.5, 0.) - psi(.5 * v, TAU * nm / WAVELENGTHS[i]);
    c[i] = dot(left, left);
  }
  return c;
}

// Reflected share of a wave crossing between media whose speeds differ by the ratio n.
float fresnel(float cosine, float n) {
  float c = abs(cosine);
  float g = sqrt(n * n - 1. + c * c);
  float s = (c - g) / (c + g);
  float p = (n * n * c - g) / (n * n * c + g);
  return .5 * (s * s + p * p);
}

// Light → screen and back (the reflection pass is stored encoded).
vec3 encode(vec3 light) { return pow(1. - exp(-light), vec3(1. / 2.2)); }
vec3 decode(vec3 stored) { return -log(1. - pow(min(stored, .997), vec3(2.2))); }

// Sub-step noise so slow gradients do not band.
vec3 dither(vec2 pixel) {
  float n = fract(psi(43758.5453, dot(pixel, vec2(12.9898, 78.233))).y);
  return vec3((n - .5 * uPsi) / 255.);
}
`;
