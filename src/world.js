import { LIGHTS } from './light.js';
import { TAU, Field, mode } from './psi.js';

// One chord, used twice: these ratios set the wavelengths of the land, and the pitches you
// hear while crossing it (see sound.js).
export const CHORD = [
  3 / 4, 1, 9 / 8, 5 / 4, 3 / 2, 15 / 8, 2, 9 / 4, 5 / 2, 3, 15 / 4, 9 / 2, 5, 6, 15 / 2, 9, 10, 12,
];
const LONGEST = 200; // metres, for ratio 1

export const landWaves = new Field('landWaves', [
  mode(5.4, Infinity, 0), // a wave without crests: the mean height
  ...CHORD.map((ratio, n) => mode(
    1.9 * Math.min(1, ratio ** -1.12),
    LONGEST / ratio,
    1.2 + 1.35 * (2 * ((n * 0.618 + 0.3) % 1) - 1), // spread about the wind that shaped them
    { phase: n * n * 2.9 + 0.5, skew: 0.7 },
  )),
]);

// Wind ripples in the sand, and the slower undulation that pushes their phase about so that
// crests wander, split and rejoin.
export const ripples = new Field('ripples', [
  mode(0.0042, 0.170, 1.25, { skew: 0.8 }),
  mode(0.0024, 0.142, 1.41, { phase: 1.3, skew: 0.8 }),
  mode(0.0011, 0.215, 0.98, { phase: 3.1, skew: 0.8 }),
]);
export const drift = new Field('drift', [
  mode(0.0100, 1.70, 0.65, { phase: 4.0, skew: 0.4 }),
  mode(0.0180, 2.90, 1.90, { phase: 2.2, skew: 0.4 }),
  mode(0.0300, 6.10, 1.15, { phase: 0.4, skew: 0.4 }),
  mode(0.0450, 11.0, 2.60, { phase: 5.0, skew: 0.4 }),
]);

// The land folds its own height through one more sine, which flattens it around sea level:
// wide beaches between steep dunes.
const FOLD = { depth: 0.86, height: 8.5 };
const folded = ([h, gx, gz]) => {
  const q = Math.PI / FOLD.height, steep = 1 - FOLD.depth * Math.cos(h * q);
  return [h - FOLD.depth * Math.sin(h * q) / q, gx * steep, gz * steep];
};

export const land = {
  /** [height, ∂/∂x, ∂/∂z] at an offset from the observer. */
  at: (x, z) => folded(landWaves.at(x, z)),
  /** The same at a place in the world, whoever observes it. */
  survey: (x, z) => folded(landWaves.survey(x, z)),
  glsl: /* glsl */ `
${landWaves.glsl}
const float FOLD = ${(Math.PI / FOLD.height).toFixed(7)};
float fold(float h) { return h - ${FOLD.depth} * sin(h * FOLD) / FOLD; }
vec4 land(vec2 p, vec2 dx, vec2 dy) {
  vec4 h = landWaves(p, dx, dy);
  float steep = 1. - ${FOLD.depth} * cos(h.x * FOLD);
  return vec4(fold(h.x), h.yz * steep, h.w * steep * steep);
}
// Height alone, from the waves longer than 50 m.
float landFar(vec2 p) {
  float h = 0., theta;
${landWaves.modes.map((m, i) => ({ m, i })).filter(({ m }) => Math.hypot(m.kx, m.kz) < TAU / 50).map(({ m, i }) =>
    `  theta = dot(p, vec2(${m.kx.toFixed(7)}, ${m.kz.toFixed(7)})) + landWavesPhase[${i}];
  h += psi(${m.a.toFixed(7)}, theta + ${m.skew.toFixed(3)} * sin(theta)).x;`).join('\n')}
  return fold(h);
}`,
};

// Is a dune between p and the lamp? Looks towards it in lengthening steps. 1: no, 0: yes. Needs uLamp.
export const sunlitGLSL = /* glsl */ `
float sunlit(vec3 p) {
  float cover = -1., low = length(uLamp.xz), rise = uLamp.y / low;
  for (float d = 5.; d < 175.; d *= 1.8) {
    cover = max(cover, (landFar(p.xz + uLamp.xz / low * d) - p.y - rise * d) / (.05 * d + .15));
  }
  return .5 - .5 * sin(clamp(1.57 * cover, -1.57, 1.57));
}
`;

// Still water shows the world upside down about its own level.
export const mirrorGLSL = /* glsl */ `
uniform float uMirror, uTide;
float mirrored(float y) { return uTide + uMirror * (y - uTide); }
`;

// Uniforms every shader shares.
export const shared = {
  uPsi: { value: 1 },
  uTime: { value: 0 },
  uEye: { value: [0, 1.7, 0] },   // relative to the observer's feet, y absolute
  uSun: { value: [0, 0.1, -1] },  // unit vector towards the sun
  uMoon: { value: [0, -0.1, 1] },
  uLamp: { value: [0, 0.1, -1] }, // towards the one of them that casts the shadows
  uBeam: { value: 1 },            // how bright it is; 1 is the low sun
  uFill: { value: 1 },            // how bright the light from everywhere else is
  uHour: { value: [0, 0, 0, 1] }, // day, depth of the sun below the horizon, moonlight, sunlight
  uStars: { value: [1, 0, 0, 0, 1, 0, 0, 0, 1] }, // turns directions into the frame of the stars
  uTorch: { value: [0, 2, 0, 0] }, // the lamp on the detector: place, strength
  uTorchWay: { value: [0, -1, 0] },
  uCrown: { value: new Float32Array(LIGHTS * 4) }, // what shines at night: centre and radius
  uShine: { value: new Float32Array(LIGHTS * 3) }, // and the light it gives off
  uRay: { value: [0, 0, 0, 0] },   // the lamp of a lighthouse: place, strength
  uRayWay: { value: [1, 0, 0] },   // where it points; it shines backwards too
  uSparkle: { value: [0, 0, 0] },  // the light of small things in the sea
  uPupil: { value: 1 },           // how wide your eyes are open
  uRods: { value: [0, 0, 0, 0] }, // the one colour they see in the dark, and how much they do
  uMirror: { value: 1 },          // −1 while drawing the world's reflection
  uTide: { value: 0 },            // level of the still water
  uPixel: { value: 0.002 },       // radians one pixel covers
  ...landWaves.uniforms, ...ripples.uniforms, ...drift.uniforms,
};
