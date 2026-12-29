import { LIGHTS } from './light.js';
import { Field, mode, re, TAU } from './psi.js';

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
// crests wander, split and rejoin. Its own waves do the same to each other, the longer to the shorter:
// or else they would all stand in rank and file, and from the air the beach would look like wickerwork.
export const ripples = new Field('ripples', [
  mode(0.0042, 0.170, 1.25, { skew: 0.8 }),
  mode(0.0024, 0.142, 1.41, { phase: 1.3, skew: 0.8 }),
  mode(0.0011, 0.215, 0.98, { phase: 3.1, skew: 0.8 }),
]);
const BENDS = [0, 30, 24, 40], PATCHES = [0, 0, 8, 8]; // rad to a metre that the longer ones are high there; and how much more there is of it
const undulation = new Field('drift', [
  mode(0.0450, 11.0, 2.60, { phase: 5.0, skew: 0.4 }),
  mode(0.0300, 6.10, 1.15, { phase: 0.4, skew: 0.4 }),
  mode(0.0180, 2.90, 1.90, { phase: 2.2, skew: 0.4 }),
  mode(0.0100, 1.70, 0.65, { phase: 4.0, skew: 0.4 }),
]);
/** For shaders only: only they have to know it. */
export const drift = {
  observe: (x, z, t) => undulation.observe(x, z, t),
  uniforms: undulation.uniforms,
  glsl: /* glsl */ `
uniform float driftPhase[${BENDS.length}];
vec4 drift(vec2 p, vec2 dx, vec2 dy) {
  vec4 s = vec4(0.), w;
  vec2 bent;
  float more;
${undulation.modes.map(({ a, kx, kz, skew }, n) => `
  bent = ${BENDS[n].toFixed(1)} * s.yz;
  more = 1. + ${PATCHES[n].toFixed(1)} * s.x;
  w = wave(p, dx, dy, vec2(${kx.toFixed(7)}, ${kz.toFixed(7)}) + bent, ${a.toFixed(4)}, driftPhase[${n}] + ${BENDS[n].toFixed(1)} * s.x - dot(bent, p), ${skew.toFixed(2)});
  s += vec4(w.x * more, w.yz * more + ${PATCHES[n].toFixed(1)} * w.x * s.yz, w.w);`).join('')}
  return s;
}`,
};

// The line where the highest waves end and leave what they carry: how high it runs, m above the still
// sea, in scallops along the shore. And the crumbs of weed and shell in it.
export const LINE = 0.272;
export const wrack = new Field('wrack', [
  mode(LINE, Infinity, 0), mode(0.020, 9.7, 0.5), mode(0.014, 5.3, 2.0), mode(0.008, 2.9, 1.2),
]);
export const crumbs = new Field('crumbs', [0.071, 0.059, 0.05, 0.043, 0.037, 0.082].map((wavelength, n) =>
  mode(1 / 6, wavelength, 2.4 * n + 0.3, { phase: 1.9 * n * n, skew: 0.3 })));

// Sand that somebody has dug: damp, it falls into clods. And what bends the rim of a hole.
export const clods = new Field('clods', [0.105, 0.081, 0.062, 0.048, 0.037, 0.028, 0.021, 0.016].map((wavelength, n) =>
  mode(0.036 * wavelength, wavelength, 2.4 * n + 1, { phase: 1.7 * n * n })));
export const jag = new Field('jag', [mode(0.017, 0.36, 0.5), mode(0.011, 0.22, 2.7, { phase: 2 }), mode(0.007, 0.13, 4.6, { phase: 4 })]);

// Gusts: waves in the wind, which run over the land with it, about as fast as you do. The grass
// bends under them, and you hear them go by. The wind blows whither the dunes and ripples lean.
export const WIND = 1.2; // radians, its heading
export const gusts = new Field('gusts', [[0.34, 43, 0, 6.5], [0.26, 23, 0.24, 5.6], [0.2, 13.5, -0.2, 5.1], [0.13, 7.9, 0.38, 4.4], [0.07, 4.3, -0.33, 3.7]]
  .map(([a, wavelength, aside, speed], n) => mode(a, wavelength, WIND + aside, { phase: 2.1 * n, omega: TAU * speed / wavelength, skew: 0.35 })));

// The land folds its own height through one more sine, which flattens it around sea level:
// wide beaches between steep dunes.
const FOLD = { depth: 0.86, height: 8.5 };
const folded = ([h, gx, gz]) => {
  const q = Math.PI / FOLD.height, steep = 1 - FOLD.depth * Math.cos(h * q);
  return [h - FOLD.depth * Math.sin(h * q) / q, gx * steep, gz * steep];
};

const LONG = landWaves.modes.map((m, i) => ({ m, i })).filter(({ m }) => Math.hypot(m.kx, m.kz) < TAU / 50); // m

export const land = {
  /**
   * What rock.js knows of an offset from the observer, once there is any rock: null where there is only sand, or `high` with `gx` and `gz`,
   * how high the rock stands there, or what lies on it, and how it rises about there; `tread`, how high your foot comes to stand;
   * `stone`, whether it is bare; and `level`, how high the water of a pool stands over it, if there is one.
   */
  rock: () => null,
  /** [height, ∂/∂x, ∂/∂z] at an offset from the observer. */
  at(x, z) {
    const rock = land.rock(x, z);
    return rock ? [rock.high, rock.gx, rock.gz] : land.sand(x, z);
  },
  /** The same of the sand alone, even where it is under rock. */
  sand: (x, z) => folded(landWaves.at(x, z)),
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
${LONG.map(({ m, i }) =>
    `  theta = dot(p, vec2(${m.kx.toFixed(7)}, ${m.kz.toFixed(7)})) + landWavesPhase[${i}];
  h += psi(${m.a.toFixed(7)}, theta + ${m.skew.toFixed(3)} * sin(theta)).x;`).join('\n')}
  return fold(h);
}`,
};

export const TOP = 17.15; // m, above every dune

/** Is a dune between the lamp and a point at an offset from the observer? 1: no, 0: yes. As the shader below. */
export function sunlit(x, y, z) {
  const [lx, ly, lz] = shared.uLamp.value, low = Math.hypot(lx, lz), rise = ly / low;
  let cover = -1;
  for (let d = 5; d < 175 && y + (rise - 0.05) * d < TOP; d *= 1.8) {
    let h = 0;
    for (const { m, i } of LONG) {
      const theta = m.kx * (x + lx / low * d) + m.kz * (z + lz / low * d) + landWaves.phases.value[i];
      h += re(m.a, theta + m.skew * Math.sin(theta));
    }
    cover = Math.max(cover, (folded([h, 0, 0])[0] - y - rise * d) / (0.05 * d + 0.15));
  }
  return 0.5 - 0.5 * Math.sin(Math.min(1.57, Math.max(-1.57, 1.57 * cover)));
}

// Looks towards the lamp in lengthening steps. Needs uLamp.
export const sunlitGLSL = /* glsl */ `
float sunlit(vec3 p) {
  float cover = -1., low = length(uLamp.xz), rise = uLamp.y / low;
  for (float d = 5.; d < 175. && p.y + (rise - .05) * d < ${TOP}; d *= 1.8) {
    cover = max(cover, (landFar(p.xz + uLamp.xz / low * d) - p.y - rise * d) / (.05 * d + .15));
  }
  return .5 - .5 * sin(clamp(1.57 * cover, -1.57, 1.57));
}
`;

// Still water shows the world upside down about its own level, and nothing of what is under it.
export const mirrorGLSL = /* glsl */ `
uniform float uMirror, uTide;
float mirrored(float y) { return uMirror > 0. ? y : 2. * uTide - max(y, uTide); }
`;

let sides = null; // four planes about what the camera sees, as [a, b, c, d]: a x + b y + c z + d > 0 inside
/** For whoever looks down, and has the full circle about their feet before them: the sides of what they see of it. */
export const frame = (planes) => { sides = planes; };

/**
 * Tells whether something is in view that lies at an offset from you, give or take `margin` metres; seen from above also give or
 * take `tall` about the height `y`.
 */
export function view() {
  const [heading, spread, , back = 0] = shared.uFan.value;
  if (spread > 3) return (dx, dz, margin, y = 0.7, tall = 1) => !sides || sides.every(([a, b, c, d]) => a * dx + b * y + c * dz + d + Math.abs(b) * tall > -margin);
  const fx = Math.sin(heading), fz = -Math.cos(heading), wide = Math.tan(spread / 2);
  return (dx, dz, margin) => Math.abs(dx * fz - dz * fx) < (dx * fx + dz * fz + back + margin) * wide + margin;
}

/** How far up, as a slope, you look to the highest there is of the land in a direction [dx, dz], from a height above (x, z). */
export function skyline(x, z, eye, [dx, dz]) {
  let most = -Infinity;
  for (let far = 20; far < 1100; far *= 1.04) most = Math.max(most, (Math.max(0, land.survey(x + far * dx, z + far * dz)[0]) - eye) / far);
  return most;
}

// Uniforms every shader shares.
export const shared = {
  uPsi: { value: 1 },
  uTime: { value: 0 },
  uEye: { value: [0, 1.7, 0] },   // relative to the observer's feet, y absolute
  uFan: { value: [0, TAU, 1, 0] }, // heading and spread of what you see of the ground, its mesh's spokes, how far behind you it begins
  uSun: { value: [0, 0.1, -1] },  // unit vector towards the sun
  uMoon: { value: [0, -0.1, 1] },
  uLamp: { value: [0, 0.1, -1] }, // towards the one of them that casts the shadows
  uAcross: { value: [-1, 0] },    // level, and square to the way there: how far something is beside the beam
  uBeam: { value: 1 },            // how bright it is; 1 is the low sun
  uFill: { value: 1 },            // how bright the light from everywhere else is
  uHour: { value: [0, 0, 0, 1] }, // day, depth of the sun below the horizon, moonlight, sunlight
  uEmber: { value: [0, 26, 300, 0] }, // how red the sky about the low sun is; the sun: how bright, path difference; its last, green light
  uWeather: { value: [0, 0, 0, 0] }, // heavy cloud: overhead, opposite the sun; rain; how wet it left the sand
  uMist: { value: [0, 2, 0] },    // see mist.js
  uStars: { value: [1, 0, 0, 0, 1, 0, 0, 0, 1] }, // turns directions into the frame of the stars
  uTorch: { value: [0, 2, 0, 0] }, // the lamp on the detector: place, strength
  uTorchWay: { value: [0, -1, 0] },
  uStorm: { value: [0, 0] },      // northern lights: how much there is of them, and how wild they are
  uAurora: { value: [0, 0, 0] },  // the light they shed
  uLight: { value: new Float32Array(LIGHTS * 4) }, // what shines at night: centre and radius
  uShine: { value: new Float32Array(LIGHTS * 3) }, // and the light it gives off
  uRay: { value: [0, 0, 0, 0] },   // the lamp of a lighthouse: place, strength
  uRayWay: { value: [1, 0, 0] },   // where it points; it shines backwards too
  uSparkle: { value: [0, 0, 0] },  // the light of small things in the sea
  uPupil: { value: 1 },           // how wide your eyes are open
  uRods: { value: [0, 0, 0, 0] }, // the one colour they see in the dark, and how much they do
  uMirror: { value: 1 },          // −1 while drawing the world's reflection
  uTide: { value: 0 },            // level of the still water
  uPixel: { value: 0.002 },       // radians one pixel covers
  ...landWaves.uniforms, ...ripples.uniforms, ...drift.uniforms, ...wrack.uniforms, ...crumbs.uniforms, ...gusts.uniforms,
  ...clods.uniforms, ...jag.uniforms,
};
