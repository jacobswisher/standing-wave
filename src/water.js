import { rests } from './isle.js';
import { TAU, Field, im, mode, re } from './psi.js';
import { land, shared } from './world.js';

// The water: a tide, open sea, and what becomes of the swell where it meets the land.

// Long swell down to capillary shimmer. Deep-water dispersion: ω² = gk.
const sea = new Field('sea', [
  [0.050, 19.0, 0.3], [0.035, 11.0, 1.1], [0.014, 5.20, -0.4], [0.0080, 2.90, 0.7],
  [0.0042, 1.60, 1.6], [0.0023, 0.93, -0.1], [0.0013, 0.55, 0.9], [0.0007, 0.31, 0.2],
].map(([a, wavelength, heading], n) =>
  mode(a, wavelength, heading, { phase: n * 2.1, omega: Math.sqrt(9.81 * TAU / wavelength), skew: 0.3 })));

// How early or late, in radians, a wave comes in along the shore. It drifts, so that no wave
// draws the line of the one before.
export const late = new Field('late', [
  mode(1.5, 74.0, 0.8, { omega: 0.021 }), mode(1.1, 37.0, 2.2, { omega: 0.037, phase: 1.7 }),
  mode(0.7, 21.0, 0.1, { omega: 0.061, phase: 3.9 }), mode(0.42, 12.0, 1.5, { omega: 0.083, phase: 0.6 }),
  mode(0.25, 6.70, 2.8, { omega: 0.114, phase: 5.1 }),
]);

const TIDE = { height: 0.13, period: 640 };       // m, s
/** The level of still water at a time on the clock of the tides, for planning. */
export const tideAt = (tide) => -TIDE.height * Math.sin(TAU * tide / TIDE.period);
const SWELL = TAU / 8.6;                          // rad/s
export const RUN = 0.115;                         // m, how high the largest waves run up the sand
const CROWD = 21, ROOT = 0.02;                    // the phase over a depth d is CROWD √(d + ROOT)
const LEAN = 0.55, PEAK = 0.5;                    // how far crests lean forward, how sharp they are
const SETS = 0.382;                               // waves come in sets: none is as high as the last
const STILL = 0.22;                               // m, the depth where the open sea has half died down
const LEAD = 0.7;                                 // radians by which the foaming front leads the crest

let swells = [0, 0];

/**
 * The swell over `still` metres of water (below 0: sand above the still level), where waves come
 * in `lag` radians late, and `swell` is the share of it that comes in. A wave slows as it gets shallower, so crests crowd together, turn along
 * the shore, lean forward, break, and run up the sand. Returns how high it stands there, and how
 * much it is breaking, 0..1.
 */
function surf(still, lag, swell) {
  const d = Math.max(0, still), own = CROWD * (Math.sqrt(d + ROOT) - Math.sqrt(ROOT)) + lag;
  const theta = own + swells[0], high = swell * RUN * (0.7 + 0.3 * Math.cos(SETS * own + swells[1])) / (1 + 2 * d);
  const bent = theta + PEAK * Math.sin(theta) + LEAN * (Math.cos(theta) - 1);
  // over sand the front is the water's edge, and gets there as long before the crest as it stays after
  const near = 1 - Math.min(1, d / 0.06) ** 2 * (3 - 2 * Math.min(1, d / 0.06));
  const front = still < 0 ? Math.acos(Math.min(1, 2 * -still / high - 1)) : LEAD + (TAU / 2 - LEAD) * near;
  const since = (((bent + front) % TAU) + TAU) % TAU;
  const breaking = Math.min(1, Math.max(0, (high / (d + 0.03) - 0.2) / 0.6));
  return [re(0.5 * high, 0) + re(0.5 * high, bent), still > -high ? breaking * Math.exp(-0.75 * since) : 0];
}

export const water = {
  /** Still water at a place in the world: its level, the tide's or that of a pond, and how much of the swell comes in. */
  rests(x, z) {
    const [pond, swell] = rests(x, z);
    return [Math.max(shared.uTide.value, pond), swell];
  },

  /** The surface at an offset from the observer: [height, how much is breaking there]. */
  at(x, z, ground) {
    const rock = land.rock(x, z), [here, there] = shared.uPlace.value, [rest, swell] = water.rests(here + x, there + z);
    let level = rest, breaking = 0;
    const still = level - (rock || ground === undefined ? land.sand(x, z)[0] : ground); // (rock does not hold it up)
    if (still > -2 * RUN) {                             // farther up no wave gets
      const [high, breaks] = surf(still, late.at(x, z)[0], swell);
      level += high + (still > 0 ? swell * sea.at(x, z)[0] * still / (still + STILL) : 0);
      breaking = breaks;
    }
    if (!rock) return [level, breaking];
    return rock.level > level ? [rock.level, 0] : [level, level > rock.high ? breaking : 0];
  },

  /** `tide` is the clock of the tides, in seconds. */
  observe(x, z, t, tide = t) {
    sea.observe(x, z, t);
    late.observe(x, z, t);
    swells = [SWELL * t % TAU, SETS * SWELL * t % TAU];
    shared.uSwell.value = swells;
    shared.uTide.value = -im(TIDE.height, TAU * tide / TIDE.period);
  },

  glsl: /* glsl */ `
${sea.glsl}
uniform vec2 uSwell;
const float RUN = ${RUN};
float swell = 1.; // how much of it comes in there: to be told before surf() and settled() are asked
// Share of the open sea's waves that is left over so much still water.
float settled(float still) { return swell * max(still, 0.) / (max(still, 0.) + ${STILL}); }

// The same surf() again. 'gap' is how much 'still' differs between neighbouring samples, 'steep' the slope of the
// land. x: height, y: its change with 'still', z: foam, w: the film of water left on the sand.
vec4 surf(float still, float lag, float gap, float steep) {
  float d = max(still, 0.), root = sqrt(d + ${ROOT});
  float own = ${CROWD}. * (root - ${Math.sqrt(ROOT).toFixed(6)}) + lag, crowd = ${CROWD / 2} / root * step(0., still);
  float theta = own + uSwell.x, high = swell * RUN * (.7 + .3 * cos(${SETS} * own + uSwell.y)) / (1. + 2. * d);
  float seen = exp(-.25 * gap * gap * crowd * crowd);
  float bent = theta + ${PEAK} * sin(theta) + ${LEAN} * (cos(theta) - 1.);
  vec2 z = psi(.5 * high, bent) * seen;
  float level = psi(.5 * high, 0.).x + z.x;
  float tilt = -z.y * (1. + ${PEAK} * cos(theta) - ${LEAN} * sin(theta)) * crowd;

  // how long before the crest the water gets to a place above the still level, and after it leaves again
  float top = max(uPsi * high, 1e-5), dry = acos(clamp(2. * max(0., -still) / top - 1., -1., 1.));

  // the front throws up foam, which thins out until the next wave. Over sand it is the water's edge
  float since = mod(bent + (still < 0. ? dry : mix(${(TAU / 2).toFixed(5)}, ${LEAD}, smoothstep(0., .06, still))), TAU);
  float breaking = clamp((high / (d + .03) - .2) / .6, 0., 1.);
  float foam = breaking * mix(.2, exp(-.75 * since) * smoothstep(0., .12, since), seen);
  // over flat sand it runs faster, but throws up no wider an edge, and leaves but lace behind
  foam *= mix(.4, 1., exp(-1.6 * since * max(0., 1. / (.3 + 30. * steep) - 1.)));

  // the shine it leaves on the sand, which drains the slower the closer that is to the still level
  float film = exp(-min(.4, 14. * max(0., -still)) * max(0., mod(bent, TAU) - dry)) * smoothstep(-top, -.9 * top, still);
  foam *= smoothstep(-top, -.96 * top, still);
  return vec4(level, tilt, foam, film);
}
vec4 surf(float still, float lag, float gap) { return surf(still, lag, gap, 1.); }`,
};

// Where drops of rain fall: in every cell of a lattice now one, now another. On water they send out rings,
// on dry sand they leave spots.
const LATTICE = [0.5, 0.32], SPOTS = [0.064, 0.04, 0.025], WRAP = 64;   // m; all go into WRAP a whole number of times
export const drops = {
  observe(x, z) { shared.uPlot.value = [x % WRAP, z % WRAP]; },
  glsl: /* glsl */ `
uniform vec2 uPlot;
// For whole q. Whole turns are left out of these numbers: far along a wave, phones lose count.
float chance(vec2 q, float n) { return fract(psi(43758.5453, dot(q, vec2(.42343, 2.83478)) + 4.1414 * n).y / max(uPsi, 1e-4)); }
// Their slope at p, at the time t, where so much of the rain falls.
vec2 drops(vec2 p, float t, float rain) {
  vec2 slope = vec2(0.);
${LATTICE.map((size, n) => `  {
    vec2 q = (p + uPlot) / ${size.toFixed(3)}, cell = floor(q), own = mod(cell, ${(WRAP / size).toFixed(1)});
    float clock = ${(1.5 + 0.4 * n).toFixed(1)} * t + 7. * chance(own, ${n + 1}.), age = fract(clock), turn = mod(floor(clock), 97.);
    if (chance(own + turn, ${n + 3}.) < rain) {
      vec2 away = (q - cell - .5 - .4 * (vec2(chance(own + turn, 5.), chance(own - turn, 6.)) - .5)) * ${size.toFixed(3)};
      float r = length(away) + 1e-4, front = (r - ${(0.42 * size).toFixed(3)} * age) / ${(0.05 * size).toFixed(4)};
      slope += away / r * psi(.34 * (1. - age) * (1. - age) * exp(-front * front), 2.2 * front).y;
    }
  }`).join('\n')}
  return slope;
}
// How dark their spots make the sand at p, where so much of it has been hit.
float spots(vec2 p, float much) {
  float dry = 1.;
${SPOTS.map((size, n) => `  {
    vec2 q = (p + uPlot) / ${size.toFixed(3)}, cell = floor(q), own = mod(cell, ${(WRAP / size).toFixed(1)});
    float late = chance(own, ${n + 7}.), r = length(q - cell - .5 - .4 * (vec2(chance(own, ${n + 10}.), chance(own, ${n + 13}.)) - .5));
    dry *= 1. - step(late, 1.4 * much) * smoothstep(.24 + .1 * late, .14 + .06 * late, r);
  }`).join('\n')}
  return 1. - dry * smoothstep(1., .45, much);
}`,
};

// Ripples are lenses: their crests gather sunlight, their troughs spread it, and on the bed of the shallows it
// draws moving nets. How much light falls where, their curvature tells, and that is Re ψ times k². They fit
// into WRAP a whole number of times, like the lattices above, so uPlot places them. Two long waves bend them.
const whole = (wavelength, turn, omega = 1) => {
  const [x, z] = [Math.sin(turn), Math.cos(turn)].map((v) => TAU * Math.round(WRAP * v / wavelength) / WRAP), k = Math.hypot(x, z);
  return { x, z, k, omega: omega * Math.sqrt(9.81 * k) };
};
const LENSES = [0.2, 0.24, 0.3, 0.38, 0.5, 0.68].map((wavelength, n) => ({ ...whole(wavelength, 2.4 * n), steep: 0.13 - 0.006 * n, phase: 2.1 * n }));
const BENDS = [{ ...whole(0.9, 2.4, 0.6), a: 1, phase: 0 }, { ...whole(2.1, 0.6, 0.6), a: 1.9, phase: 1.3 }];
const TURNS = 0.25;               // how much of a ripple's slope the light turns by, going from air into water
const at = ({ x, z }) => `dot(q, vec2(${x.toFixed(6)}, ${z.toFixed(6)}))`;
export const nets = {
  glsl: /* glsl */ `
// At a place q (with uPlot) on the bed under 'depth' m of water. Samples are 'gap' apart.
// How much of the sunlight above gets there. 'slope' is that of the ripples, 'aside' how far from there it came in.
float nets(vec2 q, float depth, float gap, out vec2 slope, out vec2 aside) {
  float far = ${TURNS} * (depth + .25 * min(1., 7. * depth)), blur = gap * gap; // to where they focus: nearer than they would, near the shore
  vec2 way = ${BENDS.map(({ a, omega, phase, ...k }) => `psi(${a.toFixed(1)}, ${at(k)} - ${omega.toFixed(4)} * uTime + ${phase.toFixed(1)})`).join(' + ')};
  slope = vec2(0.);
  vec3 curve = vec3(0.);
${LENSES.map(({ k, steep, omega, phase, ...way }, n) => `  float t${n} = ${phase.toFixed(2)} - ${omega.toFixed(4)} * uTime + way.${n % 2 ? 'y' : 'x'}, w${n} = far * ${(steep * k / 0.55).toFixed(3)};
  w${n} = ${(steep / k).toFixed(6)} / (1. + w${n} * w${n} + ${(0.3 * k * k).toFixed(2)} * blur); // behind their focus they only blur
  slope -= psi(w${n}, ${at(way)} + t${n}).y * vec2(${way.x.toFixed(4)}, ${way.z.toFixed(4)});`).join('\n')}
  aside = -far * slope;
  q += aside;
${LENSES.map(({ x, z }, n) => `  curve -= psi(w${n}, ${at({ x, z })} + t${n}).x * vec3(${(x * x).toFixed(3)}, ${(z * z).toFixed(3)}, ${(x * z).toFixed(3)});`).join('\n')}
  curve *= far;
  float wide = (1. + curve.x) * (1. + curve.y) - curve.z * curve.z; // what becomes of the width of a beam
  return 1.06 * inversesqrt(wide * wide + .12);
}`,
};

// Foam gathers along the lines where Re ψ or Im ψ is zero. Those lines close into cells of every
// size, which is lace. The waves of ψ cross at 120°, three sets of them, bent by longer ones. Close up
// it is bubbles: three more waves that cross like that make |ψ|² a raft of round crests, and three of
// a few bubbles' length bend those, so that no two are the same size.
const comb = (wavelength, a, turn, phase) => [0, 1, 2].map((n) =>
  mode(a, wavelength, turn + n * TAU / 3, { phase: phase + 2.3 * n }));
const lace = new Field('lace', [
  ...comb(0.71, 1, 0.3, 0), ...comb(0.3, 0.7, 1.1, 1), ...comb(0.125, 0.4, 0.5, 3), ...comb(3.7, 1.5, 0.7, 2),
]);
const SPREAD = Math.sqrt(1.5 * (1 + 0.7 ** 2 + 0.4 ** 2)); // of Re ψ and of Im ψ, about 0
const raft = new Field('raft', [...comb(0.0092, 1 / 3, 0.9, 0), mode(1.7, 0.041, 0.2), mode(1.5, 0.033, 2.5, { phase: 2 }), mode(1.7, 0.037, 4.4, { phase: 4 })]);
const way = ({ kx, kz }) => `vec2(${kx.toFixed(5)}, ${kz.toFixed(5)})`;

export const foam = {
  observe(x, z, t) { lace.observe(x, z, t); raft.observe(x, z, t); },
  glsl: /* glsl */ `
uniform float lacePhase[${lace.modes.length}];
uniform float raftPhase[${raft.modes.length}];
// How white it is where a share 'much' of the water is foam, and how its surface slopes; samples are
// 'gap' apart.
vec3 foam(vec2 p, float much, float gap) {
  float bend = 0.;
  vec2 z = vec2(0.);
${lace.modes.map((m, i) => ({ m, i })).reverse().map(({ m, i }) => {
    const k = `dot(p, ${way(m)}) + lacePhase[${i}]`;
    return i < 9 ? `  z += psi(${m.a.toFixed(3)}, ${k} + bend);` : `  bend += psi(${m.a.toFixed(3)}, ${k}).x;`;
  }).join('\n')}
  float size = length(z), off = abs(z.x * z.y) / (size + 1e-4); // from the nearest such line
  float q = 1. - sqrt(1. - .98 * much), edge = ${(1.25 * SPREAD).toFixed(3)} * q / sqrt(1.03 - q * q);
  float knot = smoothstep(${(1.9 * SPREAD).toFixed(3)}, ${(0.4 * SPREAD).toFixed(3)}, size); // they are thickest where they meet
  edge *= mix(.6 + .85 * knot, 1., much * much);
  float wide = edge + 4. * gap;                          // no thinner than a pixel, but paler
  float near = smoothstep(.0055, .0025, gap), dome = 0.;
  vec2 slope = vec2(0.);
  if (near > 0.) {
    vec2 b = vec2(0.);
${raft.modes.slice(0, 3).map((m, i) => `    vec2 b${i} = psi(${m.a.toFixed(5)}, dot(p, ${way(m)}) + raftPhase[${i}]
      + psi(${raft.modes[i + 3].a}, dot(p, ${way(raft.modes[i + 3])}) + raftPhase[${i + 3}] + ${i % 2 ? 'z.y' : 'z.x'}).x);
    b += b${i};`).join('\n')}
    dome = dot(b, b);
    slope = near * (${raft.modes.slice(0, 3).map((m, i) => `(b.y * b${i}.x - b.x * b${i}.y) * ${way(m)}`).join(' + ')});
    off += near * .35 * (1. - .6 * much) * (.38 - dome);
  }
  float line = smoothstep(1.35 * wide + .05, .55 * wide, off) * edge / wide;
  line *= 1. - near * ((.45 - .2 * much) * smoothstep(.3, .05, dome) + .5 * smoothstep(.45, .95, dome)); // thin in the middle
  return vec3(mix(line * mix(.3 + .6 * knot, 1., much), much, smoothstep(.05, .25, gap)), slope);
}`,
};

Object.assign(shared, { uSwell: { value: swells }, uPlot: { value: [0, 0] }, ...sea.uniforms, ...late.uniforms, ...lace.uniforms, ...raft.uniforms });
