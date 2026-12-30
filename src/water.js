import { rests, rolls } from './isle.js';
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
// On the open coast there are great waves among them, with more room from one to the next. The less water there is under one, the more
// overtones it has, each of them so many times as strong as the one before: its front gets steep, and its back long. Once it is too
// high for the depth it falls over, and from then on it is as high as the depth allows
const GREAT = { crowd: 4, late: 0.6, more: 0.2, tall: 1.15, sinks: 5, falls: 0.7, tones: [0.25, 0.53, 3], front: 0.56 };
const TURN = TAU / 6;                             // radians by which the fastest part of the front is ahead of the crest

let swells = [0, 0];
const mix = (a, b, s) => a + (b - a) * s;

/** How high the highest of them is over so much water, m; and how much it falls over, 0..1. */
function tall(d, open) {
  const free = open * GREAT.tall / (1 + (d / GREAT.sinks) ** 2), most = GREAT.falls * d + 1e-4, both = Math.hypot(free, most);
  return [free * most / both, free / both];
}

/**
 * The swell over `still` metres of water (below 0: sand above the still level), where waves come
 * in `lag` radians late, and `swell` is the share of it that comes in. A wave slows as it gets shallower, so crests crowd together, turn along
 * the shore, lean forward, break, and run up the sand. `open`, `behind`: how much of the open sea's waves get there, and how late (see isle.js).
 * Returns how high it stands there, how much it is breaking, 0..1, and how much of that is a great wave.
 */
function surf(still, lag, swell, open, behind) {
  const d = Math.max(0, still), own = mix(CROWD, GREAT.crowd, open) * (Math.sqrt(d + ROOT) - Math.sqrt(ROOT)) + mix(1, GREAT.late, open) * lag + behind;
  const theta = own + swells[0], set = 0.7 + 0.3 * Math.cos(SETS * own + swells[1]), high = swell * RUN * set / (1 + 2 * d);
  const bent = theta + PEAK * Math.sin(theta) + LEAN * (Math.cos(theta) - 1);
  // over sand the front is the water's edge, and gets there as long before the crest as it stays after
  const near = 1 - Math.min(1, d / 0.06) ** 2 * (3 - 2 * Math.min(1, d / 0.06));
  const front = still < 0 ? Math.acos(Math.min(1, 2 * -still / high - 1)) : LEAD + (TAU / 2 - LEAD) * near;
  const since = (((bent + front) % TAU) + TAU) % TAU;
  const breaking = Math.min(1, Math.max(0, (high / (d + 0.03) - 0.2) / 0.6));
  let level = re(0.5 * high, 0) + re(0.5 * high, bent), roars = 0;
  if (open > 0 && d > 0) {
    const [great, falls] = tall(d, open * set), s = overtones(d), x = Math.cos(theta), y = Math.sin(theta), off = 1 + s * s - 2 * s * x;
    const crest = 0.5 + 0.5 * (((1 + s * s) * x - 2 * s) * Math.cos(TURN) + (1 - s * s) * y * Math.sin(TURN)) / off, broken = smooth(0.55, 0.85, falls);
    level += re(great, 0) * (crest * crest - average(s));
    roars = Math.min(1, 2.5 * broken) * smooth(0, 0.3, d) * Math.exp(-0.4 * ((((theta + GREAT.front * broken) % TAU) + TAU) % TAU));
  }
  return [level, Math.max(roars, still > -high ? breaking * Math.exp(-0.75 * since) : 0), roars];
}
/** Over so much water, how many times as strong is each overtone as the one before; and with overtones like that, how high do they stand on average, for their height? */
const overtones = (d) => GREAT.tones[0] + GREAT.tones[1] / (1 + (d / GREAT.tones[2]) ** 2);
const average = (s) => 0.375 - 0.5 * s * Math.cos(TURN) + 0.125 * s * s * Math.cos(2 * TURN);
const smooth = (a, b, v) => { const s = Math.min(1, Math.max(0, (v - a) / (b - a))); return s * s * (3 - 2 * s); };

export const water = {
  /** Still water at a place in the world: its level, the tide's or that of a pond; how much of the swell comes in; and how much of the open sea's waves, and how late. */
  rests(x, z) {
    const [pond, swell] = rests(x, z), [free, behind] = rolls(x, z), open = swell * free; // see exposed()
    return [Math.max(shared.uTide.value, pond), swell * (1 + GREAT.more * open), open, behind];
  },

  /** How much higher than still water the highest waves stand at an offset from the observer, where there is so much of it, m: next to nothing, but on the open coast. */
  crest(x, z, still) {
    if (still <= 0) return 0;
    const [here, there] = shared.uPlace.value, [, , open] = water.rests(here + x, there + z);
    return open ? tall(still, open)[0] * (1 - average(overtones(still))) : 0;
  },

  /** The surface at an offset from the observer: [height, how much is breaking there, how much of that is a great wave]. */
  at(x, z, ground) {
    const rock = land.rock(x, z), [here, there] = shared.uPlace.value, [rest, swell, open, behind] = water.rests(here + x, there + z);
    let level = rest, breaking = 0, roars = 0;
    const still = level - (rock || ground === undefined ? land.sand(x, z)[0] : ground); // (rock does not hold it up)
    if (still > -2 * RUN) {                             // farther up no wave gets
      const [high, breaks, roar] = surf(still, late.at(x, z)[0], swell, open, behind);
      level += high + (still > 0 ? swell * (1 + open) * sea.at(x, z)[0] * still / (still + STILL) : 0);
      breaking = breaks;
      roars = roar;
    }
    if (!rock) return [level, breaking, roars];
    return rock.level > level ? [rock.level, 0, 0] : level > rock.high ? [level, breaking, roars] : [level, 0, 0];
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
float swell = 1.;          // how much of it comes in there: to be told before surf() and settled() are asked. So is
vec4 offing = vec4(0.);    // the open sea: how much of its great waves, how late all are, and how that changes along x and z (see isle.js)
float apart = 0.;          // and how far apart samples are, m
vec2 rolling = vec2(0.);   // a slope that surf() leaves here: what comes of that change
float thin = 0.;           // and how much light comes through the crest of a great wave
// All that surf() has to know, where isle() has just been.
#define SEAWARD(rest, from) offing = vec4(rest.y * from.x, from.yzw); swell = rest.y * (1. + ${GREAT.more} * offing.x);
// Share of the open sea's waves that is left over so much still water.
float settled(float still) { return swell * (1. + offing.x) * max(still, 0.) / (max(still, 0.) + ${STILL}); }

// The same surf() again. 'gap' is how much 'still' differs between neighbouring samples, 'steep' the slope of the
// land. x: height, y: its change with 'still', z: foam, w: the film of water left on the sand.
vec4 surf(float still, float lag, float gap, float steep) {
  float d = max(still, 0.), root = sqrt(d + ${ROOT}), open = offing.x, crowds = mix(${CROWD}., ${GREAT.crowd}., open);
  float own = crowds * (root - ${Math.sqrt(ROOT).toFixed(6)}) + mix(1., ${GREAT.late}, open) * lag + offing.y, crowd = .5 * crowds / root * step(0., still);
  float theta = own + uSwell.x, set = .7 + .3 * cos(${SETS} * own + uSwell.y), high = swell * RUN * set / (1. + 2. * d);
  float gaps = gap * gap * crowd * crowd + apart * apart * dot(offing.zw, offing.zw), seen = exp(-.25 * gaps); // of the phase
  float bent = theta + ${PEAK} * sin(theta) + ${LEAN} * (cos(theta) - 1.);
  vec2 z = psi(.5 * high, bent) * seen;
  float level = psi(.5 * high, 0.).x + z.x;
  float turns = -z.y * (1. + ${PEAK} * cos(theta) - ${LEAN} * sin(theta));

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

  // The great waves. w = -s + (1 - s²) Σ sⁿ⁻¹ zⁿ: a wave, and all its overtones
  if (open > 0. && still > 0.) {
    float free = open * set * ${GREAT.tall} / (1. + d * d / ${(GREAT.sinks ** 2).toFixed(1)}), most = ${GREAT.falls} * d + 1e-4, both = length(vec2(free, most)), great = psi(free * most / both, 0.).x;
    float s = ${GREAT.tones[0]} + ${GREAT.tones[1]} / (1. + d * d / ${(GREAT.tones[2] ** 2).toFixed(1)}), slows = min(1., (1. - s) / (1. + s) + .5 * sqrt(gaps));
    s = (1. - slows) / (1. + slows); // no front is steeper than the samples can show
    z = psi(seen, theta);
    float a = 1. - s * z.x, b = s * z.y, off = a * a + b * b;
    vec2 w = mat2(${[Math.cos(TURN), -Math.sin(TURN), Math.sin(TURN), Math.cos(TURN)].map((v) => v.toFixed(6)).join(', ')}) * vec2((z.x - s) * a - b * z.y, z.y * (1. - s * s)) / off;
    float crest = .5 + .5 * w.x, broken = smoothstep(.55, .85, free / both);
    level += great * (crest * crest - ${average(0).toFixed(3)} + s * ${(0.5 * Math.cos(TURN)).toFixed(6)} - s * s * ${(0.125 * Math.cos(2 * TURN)).toFixed(6)});
    turns -= great * crest * w.y * (1. - s * s) / off;
    since = mod(theta + ${GREAT.front} * broken, TAU); // it falls over from the crest down
    foam = max(foam, min(1., 2.5 * broken) * smoothstep(0., .3, still) * mix(.3, exp(-.4 * since) * smoothstep(0., .08, since), seen));
    thin = seen * great / (great + .3) * packet(2., .8 * w.x - .6 * w.y);
  }
  rolling = turns * offing.zw;
  return vec4(level, turns * crowd, foam, film);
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
// What a great wave leaves behind is torn: holes open in it, and grow until there is nothing left.
const tears = new Field('tears', [...comb(5.3, 1, 0.5, 0), ...comb(1.35, 0.8, 1.3, 2)]);
export const torn = {
  glsl: /* glsl */ `
uniform float tearsPhase[${tears.modes.length}];
vec2 lumps = vec2(0.); // how it slopes, which torn() leaves here
// How much of the water at p is foam, where on average it is 'much'. 'lag' is how late waves come in there: that bends the holes. Samples are 'gap' apart.
float torn(vec2 p, float much, float lag, float gap) {
  float whole = 0., bend = 2. * lag, fine = .8 * exp(-3. * gap * gap);
  vec2 w;
${tears.modes.map((m, i) => `${i === 3 ? '  bend += whole;\n' : ''}  w = psi(${i < 3 ? '1.' : 'fine'}, dot(p, ${way(m)}) + tearsPhase[${i}] + bend); whole += w.x; lumps -= w.y * ${way(m)};`).join('\n')}
  lumps *= .05 * much;
  float soft = .3 + .4 * gap;
  return much * mix(.2, 1. + .3 * (1. - much), smoothstep(-soft, soft, whole / ${Math.sqrt(1.5 * (1 + 0.8 ** 2)).toFixed(3)} - 1.9 + 4. * much));
}`,
};

export const foam = {
  observe(x, z, t) { for (const field of [lace, raft, tears]) field.observe(x, z, t); },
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

Object.assign(shared, { uSwell: { value: swells }, uPlot: { value: [0, 0] }, ...sea.uniforms, ...late.uniforms, ...lace.uniforms, ...raft.uniforms, ...tears.uniforms });
