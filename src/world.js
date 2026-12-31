import { isleGLSL, lay } from './isle.js';
import { LIGHTS } from './light.js';
import { Field, mode, re, TAU, vacuum } from './psi.js';

// One chord, used twice: these ratios set the wavelengths of the land, and the pitches you
// hear while crossing it (see sound.js).
export const CHORD = [
  3 / 4, 1, 9 / 8, 5 / 4, 3 / 2, 15 / 8, 2, 9 / 4, 5 / 2, 3, 15 / 4, 9 / 2, 5, 6, 15 / 2, 9, 10, 12,
];
const LONGEST = 200; // metres, for ratio 1

/** How much of them there is in a place, and how high they stand there, is told in isle.js. */
export const landWaves = new Field('landWaves', [
  mode(5.4, Infinity, 0), // a wave without crests: how high they stand along the shore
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

// The plates that a crust of salt grows in: three waves that cross stand like the cells of a honeycomb.
const [oneWay, another] = [mode(0.5, 1.95, 0.4), mode(0.5, 1.7, 2.42, { phase: 1.3 })], sums = (key) => -oneWay[key] - another[key];
export const plates = new Field('plates', [oneWay, another, { ...oneWay, kx: sums('kx'), kz: sums('kz'), phase: sums('phase') }]); // (none of them ever gets ahead of the others)
const ways = plates.modes.map(({ kx, kz }) => `vec2(${kx.toFixed(6)}, ${kz.toFixed(6)})`);
/** Where they meet: in the valleys of that sum. */
export const seamGLSL = /* glsl */ `
uniform float platesPhase[3];
// The way across the seam next to p, and how far it is there, m; more than 9 where there is none.
vec3 seam(vec2 p) {
  const vec2 a = ${ways[0]}, b = ${ways[1]}, c = ${ways[2]};
  vec3 at = vec3(dot(p, a), dot(p, b), dot(p, c)) + vec3(platesPhase[0], platesPhase[1], platesPhase[2]), high = .5 * cos(at), steep = -.5 * sin(at);
  vec3 bent = -(high.x * vec3(a.x * a.x, a.x * a.y, a.y * a.y) + high.y * vec3(b.x * b.x, b.x * b.y, b.y * b.y) + high.z * vec3(c.x * c.x, c.x * c.y, c.y * c.y));
  float turn = .5 * atan(2. * bent.y, bent.x - bent.z + 1e-6), most = .5 * (bent.x + bent.z) + length(vec2(.5 * (bent.x - bent.z), bent.y));
  vec2 across = vec2(cos(turn), sin(turn));       // the way it is bent most
  return vec3(across, high.x + high.y + high.z < -.2 ? dot(across, steep.x * a + steep.y * b + steep.z * c) / most : 9.9);
}
`;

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

// The long waves come first: all of more than 50 m
const ALL = landWaves.modes.length, SHORT = landWaves.modes.findIndex(({ kx, kz }) => Math.hypot(kx, kz) > TAU / 50);
const LONG = landWaves.modes.map((m, i) => ({ m, i })).slice(1, SHORT);

const here = [0, 0]; // where the observer is
landWaves.observe = (x, z, t) => {
  Field.prototype.observe.call(landWaves, x, z, t);
  here[0] = x;
  here[1] = z;
};
/** What the island makes of the waves [value, slopes], the long and the short, at a place in the world. */
function shaped(x, z, a, [l, lx, lz], [s, sx, sz]) {
  const lie = lay(x, z), much = lie[3], little = lie[6];
  return folded([a * lie[0] + much * l + little * s, a * lie[1] + much * lx + lie[4] * l + little * sx + lie[7] * s, a * lie[2] + much * lz + lie[5] * l + little * sz + lie[8] * s]);
}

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
  sand: (x, z) => shaped(here[0] + x, here[1] + z, vacuum.amplitude, landWaves.at(x, z, 1, SHORT), landWaves.at(x, z, SHORT)),
  /** The same at a place in the world, whoever observes it. */
  survey: (x, z) => shaped(x, z, 1, landWaves.survey(x, z, 1, SHORT), landWaves.survey(x, z, SHORT)),
  glsl: /* glsl */ `
uniform float landWavesPhase[${ALL}];
${landWaves.part('longWaves', 1, SHORT)}
${landWaves.part('shortWaves', SHORT)}
${isleGLSL}
const float FOLD = ${(Math.PI / FOLD.height).toFixed(7)};
float fold(float h) { return h - ${FOLD.depth} * sin(h * FOLD) / FOLD; }
vec4 land(vec2 p, vec2 dx, vec2 dy) {
  vec3 high, much, little;
  isle(p, max(length(dx), length(dy)), true, high, much, little);
  vec4 l = longWaves(p, dx, dy), s = shortWaves(p, dx, dy);
  vec4 h = vec4(uPsi * high + much.x * l.xyz + little.x * s.xyz + vec3(0., much.yz * l.x + little.yz * s.x), much.x * much.x * l.w + little.x * little.x * s.w);
  float steep = 1. - ${FOLD.depth} * cos(h.x * FOLD);
  return vec4(fold(h.x), h.yz * steep, h.w * steep * steep);
}
// The waves longer than 50 m alone.
float farWaves(vec2 p) {
  float h = 0., theta;
${LONG.map(({ m, i }) =>
    `  theta = dot(p, vec2(${m.kx.toFixed(7)}, ${m.kz.toFixed(7)})) + landWavesPhase[${i}];
  h += psi(${m.a.toFixed(7)}, theta + ${m.skew.toFixed(3)} * sin(theta)).x;`).join('\n')}
  return h;
}`,
};

export const TOP = 27; // m, above every hill

const LOOKS = 170; // m, how far you look for what could stand in the light
/** Is a dune between the lamp and a point at an offset from the observer? 1: no, 0: yes. As the shader below. */
export function sunlit(x, y, z) {
  const [lx, ly, lz] = shared.uLamp.value, low = Math.hypot(lx, lz), rise = ly / low, wx = lx / low, wz = lz / low;
  if (y + (rise - 0.05) * 5 >= TOP) return 1;
  // what the island makes of the waves changes so slowly that it is enough to know it here and there, and how it changes in either place
  const ends = [0, LOOKS].map((d) => { const lie = lay(here[0] + x + wx * d, here[1] + z + wz * d, false); return [0, 3].map((k) => [lie[k], LOOKS * (lie[k + 1] * wx + lie[k + 2] * wz)]); });
  const between = (k, s) => { const [a, da] = ends[0][k], [b, db] = ends[1][k], r = 1 - s; return r * r * ((1 + 2 * s) * a + s * da) + s * s * ((3 - 2 * s) * b - r * db); };
  let cover = -1;
  for (let d = 5; d < 175 && y + (rise - 0.05) * d < TOP; d *= 1.8) {
    const px = x + wx * d, pz = z + wz * d;
    let h = 0;
    for (const { m, i } of LONG) {
      const theta = m.kx * px + m.kz * pz + landWaves.phases.value[i];
      h += re(m.a, theta + m.skew * Math.sin(theta));
    }
    cover = Math.max(cover, (folded([vacuum.amplitude * between(0, d / LOOKS) + between(1, d / LOOKS) * h, 0, 0])[0] - y - rise * d) / (0.05 * d + 0.15));
  }
  return 0.5 - 0.5 * Math.sin(Math.min(1.57, Math.max(-1.57, 1.57 * cover)));
}

// Looks towards the lamp in lengthening steps. Needs uLamp.
export const sunlitGLSL = /* glsl */ `
float sunlit(vec3 p) {
  float cover = -1., low = length(uLamp.xz), rise = uLamp.y / low;
  if (p.y + (rise - .05) * 5. >= ${TOP.toFixed(2)}) return 1.;
  vec2 way = uLamp.xz / low, a = vec2(${lay(0, 400)[0].toFixed(5)}, 1.), b = a, da = vec2(0.), db = vec2(0.);
  if (!isHome(p.xz + uPlace) || !isHome(p.xz + ${LOOKS.toFixed(1)} * way + uPlace)) {
    vec3 high, much, little;
    isle(p.xz, 0., false, high, much, little);
    a = vec2(high.x, much.x); da = ${LOOKS.toFixed(1)} * vec2(dot(high.yz, way), dot(much.yz, way));
    isle(p.xz + ${LOOKS.toFixed(1)} * way, 0., false, high, much, little);
    b = vec2(high.x, much.x); db = ${LOOKS.toFixed(1)} * vec2(dot(high.yz, way), dot(much.yz, way));
  }
  for (float d = 5.; d < 175. && p.y + (rise - .05) * d < ${TOP.toFixed(2)}; d *= 1.8) {
    float s = d / ${LOOKS.toFixed(1)}, r = 1. - s;
    vec2 lies = r * r * ((1. + 2. * s) * a + s * da) + s * s * ((3. - 2. * s) * b - r * db);
    cover = max(cover, (fold(uPsi * lies.x + lies.y * farWaves(p.xz + way * d)) - p.y - rise * d) / (.05 * d + .15));
  }
  return .5 - .5 * sin(clamp(1.57 * cover, -1.57, 1.57));
}
`;

// Still water shows the world upside down about its own level, and nothing of what is under it.
export const mirrorGLSL = /* glsl */ `
uniform float uMirror, uBrim;
float mirrored(float y) { return uMirror > 0. ? y : 2. * uBrim - max(y, uBrim); }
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

/** How many times closer everything looks: 1, unless you look through your spyglass. */
export const lens = { power: 1 };

// Uniforms every shader shares.
export const shared = {
  uPsi: { value: 1 },
  uTime: { value: 0 },
  uEye: { value: [0, 1.7, 0] },   // relative to the observer's feet, y absolute
  uFan: { value: [0, TAU, 1, 0] }, // heading and spread of what you see of the ground, its mesh's spokes, how far behind you it begins
  uSun: { value: [0, 0.1, -1] },  // unit vector towards the sun
  uMoon: { value: [0, -0.1, 1] },
  uWander: { value: [0, -1, 0, 0, -1, 0, 0, -1, 0] }, // the same towards three planets
  uMoons: { value: [0, 0, 0, 0] }, // see wanderers.js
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
  uKeen: { value: 0 },            // how sharply they tell light from shade by day
  uMirror: { value: 1 },          // −1 while drawing the world's reflection
  uTide: { value: 0 },            // level of the still sea
  uBrim: { value: 0 },            // that of the water about you, which is where the mirror lies
  uPixel: { value: 0.002 },       // radians one pixel covers
  uPower: { value: 1 },           // see lens
  uPlace: { value: here },        // where you are in the world, m
  ...landWaves.uniforms, ...ripples.uniforms, ...drift.uniforms, ...wrack.uniforms, ...crumbs.uniforms, ...gusts.uniforms,
  ...clods.uniforms, ...jag.uniforms, ...plates.uniforms,
};
