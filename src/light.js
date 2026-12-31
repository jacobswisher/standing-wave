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

/** A single line of the spectrum: how much light of one wavelength is near what a screen emits. */
export const emission = (nm, power = 1) => WAVELENGTHS.map((l) =>
  power * re(Math.exp(3 * (Math.cos(Math.min(Math.PI, Math.abs(nm - l) / 62)) - 1)), 0) ** 2);

export const LIGHTS = 3;               // lamps and fires that shine at night, at once

// The light they shed on a place facing n.
export const shedGLSL = /* glsl */ `
uniform vec4 uLight[${LIGHTS}];   // centre and radius
uniform vec3 uShine[${LIGHTS}];
uniform vec3 uAurora;             // northern lights
vec3 shed(vec3 p, vec3 n) {
  vec3 sum = uAurora * (.6 + .4 * n.y);
  for (int i = 0; i < ${LIGHTS}; i++) {
    vec3 way = uLight[i].xyz - p;
    float far = dot(way, way), size = uLight[i].w * uLight[i].w;
    sum += uShine[i] * size * max(0., .3 + .7 * dot(n, way) / sqrt(far)) / (far + size);
  }
  return sum;
}
`;

export const lightGLSL = /* glsl */ `
const vec3 WAVELENGTHS = vec3(${WAVELENGTHS.map((l) => l.toFixed(1)).join(', ')});

// |ψ₁ − ψ₂|² = |ψ₁|² + |ψ₂|² − 2 Re ψ₁*ψ₂, at all three wavelengths
vec3 film(float nm, float v) {
  return .25 * uPsi * uPsi * (1. + v * v - 2. * v * cos(TAU * nm / WAVELENGTHS));
}

// Reflected share of a wave crossing between media whose speeds differ by the ratio n.
float fresnel(float cosine, float n) {
  float c = abs(cosine);
  float g = sqrt(n * n - 1. + c * c);
  float s = (c - g) / (c + g);
  float p = (n * n * c - g) / (n * n * c + g);
  return .5 * (s * s + p * p);
}

// The lamp on the detector: a beam from a point. How much of it falls on what lies at p, facing n.
uniform vec4 uTorch;     // place, strength
uniform vec3 uTorchWay;
float torch(vec3 p, vec3 n) {
  vec3 way = uTorch.xyz - p;
  float far = dot(way, way);
  way /= sqrt(far);
  return uTorch.w * packet(9., -dot(way, uTorchWay)) * max(0., dot(n, way)) / (.35 + far);
}

// Light → eye → screen, and back (the reflection pass is stored encoded). Where it is dark, the
// eye sees brightness but hardly any colour. By day it tells light from shade more sharply: one
// whole wave between black and white takes from what is dark and gives to what is bright.
uniform float uPupil, uKeen;
uniform vec4 uRods;
vec3 encode(vec3 light) {
  light *= uPupil;
  float dim = dot(light, vec3(.12, .44, .44));
  float most = max(light.r, max(light.g, light.b));
  light = mix(light, dim * uRods.rgb, uRods.a / (1. + 5. * most * most));
  vec3 seen = pow(1. - exp(-light), vec3(1. / 2.2));
  return seen - uKeen * uPsi * sin(TAU * seen) / TAU;
}
vec3 decode(vec3 stored) { return -log(1. - pow(min(stored, .997), vec3(2.2))) / uPupil; }

// Sub-step noise so slow gradients do not band.
vec3 dither(vec2 pixel) {
  float n = fract(psi(43758.5453, dot(pixel, vec2(12.9898, 78.233))).y);
  return vec3((n - .5 * uPsi) / 255.);
}
`;
