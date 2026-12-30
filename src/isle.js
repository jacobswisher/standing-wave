import { mode, TAU } from './psi.js';

// The island: which kind of land is where, and where the sea begins. All of it is one long standing wave, whose crest is the island,
// and two slow scales across it, bent by a few waves of their own: one counts the lands from south to north, the other from west to
// east. So there are nine of them, and no two borders are alike. Every land lies as high, and has as much of the long waves of
// world.js and of the short ones, as is told here. Where a visit begins, nothing of this is felt: that is the shore, and it is as it was.

/** Its lands, from south to north, and these rows from west to east. */
export const LANDS = ['black', 'shore', 'dunes', 'heath', 'wood', 'salt', 'marsh', 'meadow', 'shallows'];
// How high each of them lies, m, before the fold; its share of the long waves, and of the short ones; whether the shore runs all round it.
// Then how much of the swell comes in there; and how high water stands in its hollows if the tide does not reach them, m
const LIES = {
  black: [5, 1.05, 1, 0, 1], shore: [5.4, 1, 1, 0, 1], dunes: [13, 2, 0.4, 0, 1],
  heath: [11, 1, 0.4, 1, 0.1, 0.5], wood: [7.8, 0.75, 0.55, 1, 0.06, 0.34], salt: [0.35, 0, 0.09, 1, 0.03, 0.046],
  marsh: [1.1, 0.12, 0.35, 0, 0.12], meadow: [7, 0.45, 0.45, 1, 0.1, 0.46], shallows: [0.6, 0.42, 0.6, 0, 0.4],
};
const BRIM = 3;                                  // m that water would stand lower where a land has only begun: so its ponds are all well inside
const HOME = [-350, 180, 110, 810];              // m: between these x and these z all is shore, however long you look
const MIDDLE = [-85, 470], WIDE = [1100, 900];   // m: the middle of the shore; and one land, from south to north, and from west to east
const own = (a, wavelength, heading, phase) => mode(a, wavelength, heading, { phase });
const NORTH = [own(0.14, 2300, 1.398, 3.258), own(0.07, 1150, 0.5, 3.628), own(0.04, 560, 0.541, 2.861), own(0.022, 310, 4.195, 0.808)];
const EAST = [own(0.14, 2100, 5.821, 5.853), own(0.07, 1050, 2.982, 4.472), own(0.04, 520, 0.901, 1.09), own(0.022, 290, 4.832, 2.423)];
const COAST = [own(0.055, 820, 5.174, 5.933), own(0.045, 470, 1.32, 4.167), own(0.03, 290, 4.284, 5.192), own(0.02, 170, 0.698, 0.157)];
const BLEND = 0.17;                              // of a land's width: so far one goes over into the next
const CREST = [1.5, 1.44], ROOM = [Math.PI / 3.36, Math.PI / 3.4], TROUGH = 1.7; // the long wave: where its crest is, radians to a land, and no farther than so many from it
const RISES = [0.1, 0.27], BEACH = [0.27, 0.4];  // of the long wave: from where to where the land rises out of the sea; and how far the beach goes up
const OPEN = [0.25, 0.37];                       // of the long wave: how far in the great waves of the open sea get
const ROUND = { at: [-164, 1250], wide: [1596, 1400] }, FRONTS = 171, NEARS = 200; // the outline of the island, nearly, m: their fronts come in along that; radians from its middle to there; and within so many m from the first shore they forget it
const SEA = -9, CALM = 0.3;                      // m, the bed of the sea; and how much of all waves is left on it
const HILL = { high: 9, at: [0.42, 1.5], wide: [0.2, 0.24] }; // on the heath: m; where
// The creeks of the marsh: two sets of channels, wide ones, and those that feed them. How deep, m; how narrow; the wave whose crests they are, and those that make it wind, radians
const CREEKS = [
  { deep: 3.3, kappa: 26, main: own(1, 170, 1, 0), bends: [own(2.6, 330, 2.5, 1), own(1.5, 150, 0.2, 2), own(0.7, 64, 2, 0)] },
  { deep: 2, kappa: 16, main: own(1, 96, 2.45, 1), bends: [own(2.2, 240, 0.9, 0.5), own(1.4, 105, 1.7, 3), own(0.6, 41, 0.3, 1)] },
];
const SHORE = LANDS.indexOf('shore');

const table = LANDS.map((name) => LIES[name]), shore = LIES.shore;
/** Smoothly from 0 to 1, from a to b; and how fast. */
const ramp = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const slope = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return 6 * t * (1 - t) / (b - a); };

export const isHome = (x, z) => x > HOME[0] && x < HOME[1] && z > HOME[2] && z < HOME[3];

// Where a place is on the two scales, and on the long wave; each with its slope along x and along z
const north = [0, 0, 0], east = [0, 0, 0], crest = [0, 0, 0];
function sum(out, modes, x, z) {
  for (const { a, kx, kz, phase } of modes) {
    const theta = phase + kx * x + kz * z, s = a * Math.sin(theta);
    out[0] += a * Math.cos(theta);
    out[1] -= s * kx;
    out[2] -= s * kz;
  }
}
function find(x, z) {
  north[0] = 1.5 + (x - MIDDLE[0]) / WIDE[0]; north[1] = 1 / WIDE[0]; north[2] = 0;
  east[0] = 0.5 + (z - MIDDLE[1]) / WIDE[1]; east[1] = 0; east[2] = 1 / WIDE[1];
  sum(north, NORTH, x, z);
  sum(east, EAST, x, z);
  const p = (north[0] - CREST[0]) * ROOM[0], q = (east[0] - CREST[1]) * ROOM[1], pp = Math.min(TROUGH, Math.max(-TROUGH, p)), qq = Math.min(TROUGH, Math.max(-TROUGH, q));
  const dp = p === pp ? -Math.sin(pp) * Math.cos(qq) * ROOM[0] : 0, dq = q === qq ? -Math.cos(pp) * Math.sin(qq) * ROOM[1] : 0;
  crest[0] = Math.cos(pp) * Math.cos(qq);
  crest[1] = dp * north[1] + dq * east[1];
  crest[2] = dp * north[2] + dq * east[2];
  sum(crest, COAST, x, z);
}
const steps = (v) => { const a = ramp(1 - BLEND / 2, 1 + BLEND / 2, v), b = ramp(2 - BLEND / 2, 2 + BLEND / 2, v); return [1 - a, a - b, b]; };
const slopes = (v) => { const a = slope(1 - BLEND / 2, 1 + BLEND / 2, v), b = slope(2 - BLEND / 2, 2 + BLEND / 2, v); return [-a, a - b, b]; };

/** The shares of the lands from south to north, and of the rows from west to east, without the last; and how much of the shore runs round them. */
export function whereabouts(x, z) {
  if (isHome(x, z)) return [0, 1, 1, 0, 1];
  find(x, z);
  const c = steps(north[0]), r = steps(east[0]);
  return [c[0], c[1], r[0], r[1], 1 - ramp(...BEACH, crest[0])];
}
/** The share that each of the lands has in a place, in their order; what is left of the island under the sea counts, too. */
export function lands(x, z) {
  const shares = new Float64Array(9);
  if (isHome(x, z)) { shares[SHORE] = 1; return shares; }
  const [c0, c1, r0, r1, beach] = whereabouts(x, z), c = [c0, c1, 1 - c0 - c1], r = [r0, r1, 1 - r0 - r1];
  for (let n = 0; n < 9; n++) {
    const share = c[n % 3] * r[Math.floor(n / 3)], shores = beach * table[n][3];
    shares[n] += share * (1 - shores);
    shares[SHORE] += share * shores;
  }
  return shares;
}
/** How high water stands there if the tide does not, m, far below everything if none would; and how much of the swell comes in. */
export function rests(x, z) {
  if (isHome(x, z)) return [-9, 1];
  const shares = lands(x, z);
  let pond = -9, swell = 0;
  for (let n = 0; n < 9; n++) {
    swell += shares[n] * table[n][4];
    if (table[n].length > 5) pond = Math.max(pond, table[n][5] - BRIM * (1 - shares[n]));
  }
  return [pond, swell];
}
const NONE = [0, 0, 0, 0];
/** The waves of the open sea: what share of the great ones gets to a place, more in the west than in the east; how much later than elsewhere all of them come in, radians; and how that changes along x and along z. */
export function rolls(x, z) {
  if (isHome(x, z)) return NONE;
  find(x, z);
  const u = (x - ROUND.at[0]) / ROUND.wide[0], v = (z - ROUND.at[1]) / ROUND.wide[1], r = Math.max(0.01, (u ** 4 + v ** 4) ** 0.25);
  const k = FRONTS * ramp(0, NEARS, Math.max(HOME[0] - x, x - HOME[1], HOME[2] - z, z - HOME[3]));
  return [(1 - ramp(...OPEN, crest[0])) * (0.8 - 0.2 * v / r), k * (r - 1), k * (u / r) ** 3 / ROUND.wide[0], k * (v / r) ** 3 / ROUND.wide[1]];
}
/** How high the great waves are there, for the highest anywhere: 1 on the open coast in the west, 0 where the sea is calm. */
export const exposed = (x, z) => rests(x, z)[1] * rolls(x, z)[0];
/** Whether what belongs to the sea is there: 1 where its waves come in, 0 inland. */
export const coastal = (x, z) => ramp(0.15, 0.45, rests(x, z)[1]);
/** The share of one of them, by its name. */
export const shareOf = (name, x, z) => lands(x, z)[LANDS.indexOf(name)];
/** Which of them has the largest. */
export function landOf(x, z) { const shares = lands(x, z); return LANDS[shares.indexOf(Math.max(...shares))]; }
/** How far something is from the sea: 0 on its bed, 1 where the land has risen, more towards the middle of the island. */
export function inland(x, z) { find(x, z); return ramp(...RISES, crest[0]) + Math.max(0, crest[0] - RISES[1]); }

/** How deep a creek is there, m, and its slope. */
const creek = [0, 0, 0];
function dig(x, z) {
  creek.fill(0);
  for (const { deep, kappa, main, bends } of CREEKS) {
    let theta = main.phase + main.kx * x + main.kz * z, gx = main.kx, gz = main.kz;
    for (const { a, kx, kz, phase } of bends) {
      const at = phase + kx * x + kz * z, c = a * Math.cos(at);
      theta += a * Math.sin(at);
      gx += c * kx;
      gz += c * kz;
    }
    const here = deep * Math.exp(kappa * (Math.cos(theta) - 1)), steep = -here * kappa * Math.sin(theta);
    creek[0] += here;
    creek[1] += steep * gx;
    creek[2] += steep * gz;
  }
}

/** What a place makes of the waves of the land: how high they stand there, how much of the long ones there is, and of the short ones; each followed by its slopes. Good until the next is asked for. */
const lie = new Float64Array(9);
export function lay(x, z, creeks = true) {
  if (isHome(x, z)) { lie.fill(0); lie[0] = shore[0]; lie[3] = lie[6] = 1; return lie; }
  find(x, z);
  const [u, ux, uz] = north, [v, vx, vz] = east, [w, wx, wz] = crest;
  const up = ramp(...RISES, w), ups = slope(...RISES, w);
  if (up === 0) { lie.fill(0); lie[0] = SEA; lie[3] = lie[6] = CALM; return lie; }
  const c = steps(u), dc = slopes(u), r = steps(v), dr = slopes(v), beach = 1 - ramp(...BEACH, w), shrinks = -slope(...BEACH, w);
  const value = [0, 0, 0], du = [0, 0, 0], dv = [0, 0, 0], dw = [0, 0, 0];
  for (let n = 0; n < 9; n++) {
    const i = n % 3, j = Math.floor(n / 3), share = c[i] * r[j], along = dc[i] * r[j], across = c[i] * dr[j];
    if (!share && !along && !across) continue;
    const one = table[n];
    for (let k = 0; k < 3; k++) {
      const to = one[3] * (shore[k] - one[k]), here = one[k] + beach * to;
      value[k] += share * here;
      du[k] += along * here;
      dv[k] += across * here;
      dw[k] += share * to * shrinks;
    }
  }
  // the hill, and the creeks
  const a = (u - HILL.at[0]) / HILL.wide[0], b = (v - HILL.at[1]) / HILL.wide[1], hill = HILL.high * Math.exp(-a * a - b * b), marsh = c[0] * r[2];
  value[0] += hill;
  du[0] -= 2 * hill * a / HILL.wide[0];
  dv[0] -= 2 * hill * b / HILL.wide[1];
  let cx = 0, cz = 0;
  if (creeks && marsh > 0) {
    dig(x, z);
    value[0] -= marsh * creek[0];
    du[0] -= dc[0] * r[2] * creek[0];
    dv[0] -= c[0] * dr[2] * creek[0];
    cx = marsh * creek[1];
    cz = marsh * creek[2];
  }
  for (let k = 0; k < 3; k++) {
    const least = k ? CALM : SEA, more = value[k] - least;
    lie[3 * k] = least + more * up;
    lie[3 * k + 1] = up * (du[k] * ux + dv[k] * vx + dw[k] * wx - (k ? 0 : cx)) + more * ups * wx;
    lie[3 * k + 2] = up * (du[k] * uz + dv[k] * vz + dw[k] * wz - (k ? 0 : cz)) + more * ups * wz;
  }
  return lie;
}

const f = (v) => v.toFixed(7), phase = ({ kx, kz, phase: p }) => `dot(p, vec2(${f(kx)}, ${f(kz)})) + ${f(p % TAU)}`;
const summed = (modes) => modes.map((m) => `add(${f(m.a)}, ${phase(m)}, vec2(${f(m.kx)}, ${f(m.kz)}))`).join('\n    + ');
const matrix = (value) => `mat3(${[0, 1, 2].map((i) => [0, 1, 2].map((j) => value(table[3 * j + i]).toFixed(5)).join(', ')).join(',  ')})`; // its columns: from south to north
/** The same for shaders. `uPlace` is where you are, m; everything else is as far from there as it says. */
export const isleGLSL = /* glsl */ `
uniform vec2 uPlace;
vec3 add(float a, float theta, vec2 k) { return a * vec3(cos(theta), -sin(theta) * k); }
vec2 ramp(vec2 ends, float v) { float t = clamp((v - ends.x) / (ends.y - ends.x), 0., 1.); return vec2(t * t * (3. - 2. * t), 6. * t * (1. - t) / (ends.y - ends.x)); }
bool isHome(vec2 p) { return p.x > ${f(HOME[0])} && p.x < ${f(HOME[1])} && p.y > ${f(HOME[2])} && p.y < ${f(HOME[3])}; }
// Where a place in the world is on the two scales, and on the long wave; each with its slope.
void find(vec2 p, out vec3 north, out vec3 east, out vec3 crest) {
  north = vec3(1.5 + (p.x - ${f(MIDDLE[0])}) / ${f(WIDE[0])}, ${f(1 / WIDE[0])}, 0.)
    + ${summed(NORTH)};
  east = vec3(.5 + (p.y - ${f(MIDDLE[1])}) / ${f(WIDE[1])}, 0., ${f(1 / WIDE[1])})
    + ${summed(EAST)};
  vec2 at = (vec2(north.x, east.x) - vec2(${CREST.map(f).join(', ')})) * vec2(${ROOM.map(f).join(', ')}), on = clamp(at, -${f(TROUGH)}, ${f(TROUGH)}), c = cos(on), s = -sin(on) * c.yx * vec2(${ROOM.map(f).join(', ')}) * step(abs(at), vec2(${f(TROUGH)}));
  crest = vec3(c.x * c.y, s.x * north.yz + s.y * east.yz)
    + ${summed(COAST)};
}
// The share of each row or column, and how fast it changes.
vec3 steps(float v, out vec3 change) {
  vec2 a = ramp(vec2(${f(1 - BLEND / 2)}, ${f(1 + BLEND / 2)}), v), b = ramp(vec2(${f(2 - BLEND / 2)}, ${f(2 + BLEND / 2)}), v);
  change = vec3(-a.y, a.y - b.y, b.y);
  return vec3(1. - a.x, a.x - b.x, b.x);
}
// How deep a creek is there, m, and its slope. (From afar, where samples are 'gap' apart, only the wide ones are to be seen, and then none.)
vec3 creeks(vec2 p, float gap) {
  vec3 deep = vec3(0.);
${CREEKS.map(({ deep, kappa, main, bends }) => `  {
    vec3 way = vec3(${phase(main)}, ${f(main.kx)}, ${f(main.kz)})${bends.map((m) => `
      + add(${f(m.a)}, ${phase({ ...m, phase: m.phase - TAU / 4 })}, vec2(${f(m.kx)}, ${f(m.kz)}))`).join('')};
    float k = ${kappa.toFixed(1)}, here = ${f(deep)} * exp(k * (cos(way.x) - 1.) - .5 * max(0., k * gap * gap * dot(way.yz, way.yz) - .02));
    deep += here * vec3(1., -k * sin(way.x) * way.yz);
  }`).join('\n')}
  return deep;
}
// The shares of the lands where isle() was asked last: those of the columns, from south to north, and of the rows, from west to east,
// without the last of either; and how much of the shore runs round them.
vec4 lie = vec4(0., 1., 1., 0.);
float beached = 1.;
vec4 rolls = vec4(0.);  // the waves of the open sea: what share of the great ones gets there, how much later than elsewhere all of them come in, and how that changes
// How high the waves of the land stand at p, from where you are; how much of the long ones there is, and of the short ones; each with its slope.
void isle(vec2 p, float gap, bool cut, out vec3 high, out vec3 long_, out vec3 short_) {
  p += uPlace;
  high = vec3(${f(shore[0])}, 0., 0.); long_ = short_ = vec3(1., 0., 0.);
  lie = vec4(0., 1., 1., 0.); beached = 1.; rolls = vec4(0.);
  if (isHome(p)) return;
  vec3 north, east, crest, dc, dr;
  find(p, north, east, crest);
  vec2 up = ramp(vec2(${RISES.map(f).join(', ')}), crest.x), beach = vec2(1., 0.) - ramp(vec2(${BEACH.map(f).join(', ')}), crest.x);
  high = vec3(${f(SEA)}, 0., 0.); long_ = short_ = vec3(${f(CALM)}, 0., 0.);
  vec3 c = steps(north.x, dc), r = steps(east.x, dr);
  lie = vec4(c.xy, r.xy); beached = beach.x;
  vec2 wide = vec2(${ROUND.wide.map(f).join(', ')}), at = (p - vec2(${ROUND.at.map(f).join(', ')})) / wide, two = at * at;
  vec2 off = abs(p - vec2(${f((HOME[0] + HOME[1]) / 2)}, ${f((HOME[2] + HOME[3]) / 2)})) - vec2(${f((HOME[1] - HOME[0]) / 2)}, ${f((HOME[3] - HOME[2]) / 2)});
  float far = max(.01, sqrt(sqrt(dot(two, two))));
  at /= far;
  rolls = vec4((1. - ramp(vec2(${OPEN.map(f).join(', ')}), crest.x).x) * (.8 - .2 * at.y), ${f(FRONTS)} * ramp(vec2(0., ${f(NEARS)}), max(off.x, off.y)).x * vec3(far - 1., at * at * at / wide));
  if (up.x <= 0.) return;
${['high', 'long_', 'short_'].map((name, k) => `  {
    const mat3 own = ${matrix((one) => one[k])}, shore = ${matrix((one) => one[3] * (shore[k] - one[k]))};
    vec3 row = (own + beach.x * shore) * c;
    vec3 one = vec3(dot(row, r), dot((own + beach.x * shore) * dc, r) * north.yz + dot(row, dr) * east.yz + dot(shore * c, r) * beach.y * crest.yz);${k ? '' : `
    vec2 off = (vec2(north.x, east.x) - vec2(${HILL.at.map(f).join(', ')})) / vec2(${HILL.wide.map(f).join(', ')});
    float hill = ${f(HILL.high)} * exp(-dot(off, off));
    one += hill * vec3(1., -2. * off.x / ${f(HILL.wide[0])} * north.yz - 2. * off.y / ${f(HILL.wide[1])} * east.yz);
    if (cut && c.x * r.z > 0.) {
      vec3 deep = creeks(p, gap);
      one -= vec3(c.x * r.z * deep.x, c.x * r.z * deep.yz + deep.x * (dc.x * r.z * north.yz + c.x * dr.z * east.yz));
    }`}
    ${name} += vec3(up.x * (one.x - ${name}.x), up.x * one.yz + (one.x - ${name}.x) * up.y * crest.yz);
  }`).join('\n')}
}
`;

/** What can be told of a place by the shares of the lands there, as isle() leaves them. */
export const sharesGLSL = /* glsl */ `
// The share of each: black shore dunes, heath wood salt, marsh meadow shallows.
void shares(vec4 lie, float beach, out vec3 west, out vec3 middle, out vec3 east) {
  vec3 c = vec3(lie.xy, 1. - lie.x - lie.y);
  west = c * lie.z; middle = c * lie.w; east = c * (1. - lie.z - lie.w);
  west.y += beach * (middle.x + middle.y + middle.z + east.y);
  middle *= 1. - beach;
  east.y *= 1. - beach;
}
// How high water stands there if the tide does not, m; and how much of the swell comes in.
vec2 rests(vec4 lie, float beach) {
  vec3 west, middle, east;
  shares(lie, beach, west, middle, east);
  float pond = max(max(${f(LIES.heath[5])} - ${f(BRIM)} * (1. - middle.x), ${f(LIES.wood[5])} - ${f(BRIM)} * (1. - middle.y)), max(${f(LIES.salt[5])} - ${f(BRIM)} * (1. - middle.z), ${f(LIES.meadow[5])} - ${f(BRIM)} * (1. - east.y)));
  return vec2(pond, ${['west', 'middle', 'east'].map((name, j) => `dot(${name}, vec3(${[0, 1, 2].map((i) => f(table[3 * j + i][4])).join(', ')}))`).join(' + ')});
}
`;
