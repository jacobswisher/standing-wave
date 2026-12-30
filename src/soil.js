import { isHome, shareOf, sharesGLSL, whereabouts } from './isle.js';
import { floorGLSL } from './floor.js';
import { film } from './light.js';
import { Field, mode } from './psi.js';
import { water } from './water.js';
import { troddenGLSL, ways, waysGLSL } from './ways.js';
import { shared } from './world.js';

// What the ground is made of. Sand along the shore, black where it comes from a volcano, orange in the great dunes, nearly white
// where the sea ground it from shells; and a crust of salt. What is not sand has a colour of its own, whatever the light does to
// sand: peat, the litter of needles, mud, turf. Every land has two of these, and waves decide which of them lies where: the same
// waves that decide where something grows.

/** Above 0, something grows, and the more the higher. */
export const growth = new Field('growth', [
  mode(0.1, Infinity, 0), mode(0.6, 41, 0.9), mode(0.45, 23, 2.3, { phase: 1 }), mode(0.35, 11, 0.2, { phase: 2 }), mode(0.25, 6.3, 1.7, { phase: 4 }),
]);

Object.assign(shared, growth.uniforms, { uLands: { value: new Float32Array(15) }, uMoss: { value: 0 } }); // whereabouts() where you are: each, and how it changes along x and z; and how much of a wood it is

const NEAR = 60;                 // m; as far as this what you do can be told from there
export const soils = {
  /** Where you are, and at what time. */
  observe(x, z, t) {
    growth.observe(x, z, t);
    ways.observe(x, z, t);
    const { value } = shared.uLands;
    [shared.uBrim.value] = water.rests(x, z);
    shared.uMoss.value = shareOf('wood', x, z);
    if ([-NEAR, NEAR].every((by) => isHome(x + by, z + by))) { value[12] = 2; return; } // nothing but shore
    const here = whereabouts(x, z), east = whereabouts(x + 1, z), south = whereabouts(x, z + 1);
    here.forEach((one, n) => value.set([one, east[n] - one, south[n] - one], 3 * n));
  },
};

// Path difference in nm, strength of the second beam, and brightness: where nothing grows, and where something does.
const SAND = {                     // as compared with that of the shore
  black: [[610, 0.2, 0.62], [600, 0.12, 0.85]], shore: [[0, 0, 4], [0, 0, 4]], dunes: [[352, 0.42, 2.3], [345, 0.3, 2.65]],
  salt: [[617, 0.17, 9.6], [612, 0.14, 8.4]], shallows: [[610, 0.08, 5.5], [300, 0, 4.7]],
};
// What covers the rest: which channel of the picture in floor.js; and these three both where that is dark and where it is light.
const PEAT = ['y', [430, 0.35, 0.09], [425, 0.3, 0.42]], NEEDLES = ['y', [430, 0.35, 0.1], [372, 0.35, 0.95]], MOSS = ['x', [818, 0.6, 0.09], [826, 0.6, 0.5]];
const HEATHER = ['z', [840, 0.35, 0.09], [1040, 0.3, 1.05]], MUD = ['w', [350, 0.1, 0.26], [345, 0.1, 0.42]], CORD = ['x', [838, 0.45, 0.1], [856, 0.5, 0.95]];
const TURF = ['x', [822, 0.5, 0.06], [834, 0.5, 0.8]], HAY = ['x', [826, 0.45, 0.07], [848, 0.42, 0.95]];
const colour = ([nm, v, bright]) => `vec3(${film(nm, v).map((c) => (c * bright).toFixed(5)).join(', ')})`;
const mixed = ([bare, grown]) => `mix(${colour(bare)}, ${colour(grown)}, grown)`;
const covered = ([which, dark, light]) => `mix(${colour(dark)}, ${colour(light)}, on.${which})`;

/** What grows where, and how far the next path is. */
export const growthGLSL = `${growth.glsl}${waysGLSL}`;

export const soilGLSL = /* glsl */ `
${sharesGLSL}${troddenGLSL}${floorGLSL}
// Of the ground in question: the colour of its sand, as compared with that of the shore; that of what is no sand; how much of
// it is loose, so that the wind makes ripples in it, and how much is salt, mud, or anything else; and how much of it lies in the wood.
vec3 sandy = vec3(1.), earthy = vec3(0.);
vec4 kinds = vec4(1., 0., 0., 0.);
float wooded = 0.;
// 'lie', 'beach': as isle() leaves them; 'grown': 0..1, how much grows there; 'on': what covers it, as cover() tells; 'bare': 0..1, how trodden it is.
void soil(vec4 lie, float beach, float grown, vec4 on, float bare) {
  vec3 west, middle, east;
  shares(lie, beach, west, middle, east);
  sandy = west.x * ${mixed(SAND.black)} + west.y * ${mixed(SAND.shore)} + west.z * ${mixed(SAND.dunes)}
    + middle.z * ${mixed(SAND.salt)} + east.z * ${mixed(SAND.shallows)};
  earthy = middle.x * mix(${covered(PEAT)}, ${covered(HEATHER)}, grown) + middle.y * mix(${covered(NEEDLES)}, ${covered(MOSS)}, grown)
    + east.x * mix(${covered(MUD)}, ${covered(CORD)}, grown) + east.y * mix(${covered(TURF)}, ${covered(HAY)}, grown);
  bare *= .92 * (middle.x + middle.y + east.y);        // peat, or earth with a little of what lies beside the path
  earthy = mix(earthy, mix(${colour([405, 0.24, 0.3])}, ${colour([380, 0.2, 0.62])}, on.w), bare);
  earthy *= uPsi;
  kinds = vec4(west.x + west.y + west.z + east.z, middle.z, east.x, middle.x + middle.y + east.y);
  wooded = middle.y;
}
// What comes up where it is no sand, and has been dug: 'fresh', 0..1.
void dug(float fresh) { earthy = mix(earthy, (${colour([420, 0.3, 0.2])} * kinds.w + ${colour([350, 0.1, 0.13])} * kinds.z) * uPsi, .92 * fresh); }
// Whether there is anything but the shore.
bool abroad(vec4 lie, float beach) { return beach < .9999 || lie.y * lie.z < .9999; }
// How much grows where growth() is so high; slow: drift(p).
float grows(float much, float slow) { return smoothstep(-.35, .45, much + 5. * slow); }
`;

/** The same for what is near you: from the shares of the lands where you are, and how they change from there. */
export const nearGLSL = /* glsl */ `
${soilGLSL}${growthGLSL}
uniform vec3 uLands[5];
void soilNear(vec2 p, float slow) {
  if (uLands[4].x > 1.5) return;                       // only the shore is anywhere near
  vec3 by = vec3(1., p);
  float large;
  soil(vec4(dot(uLands[0], by), dot(uLands[1], by), dot(uLands[2], by), dot(uLands[3], by)), clamp(dot(uLands[4], by), 0., 1.), grows(growth(p, vec2(0.), vec2(0.)).x, slow), cover(p, large), trodden(offWay(p, vec2(0.), vec2(0.)), .01));
}
`;
