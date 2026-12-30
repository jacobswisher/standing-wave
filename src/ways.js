import { lands, LANDS } from './isle.js';
import { Field, mode } from './psi.js';
import { shared } from './world.js';

// Ways across the island: trodden paths over the heath, through the wood and the meadows. They run where a slow wave passes through
// zero, so they wind, and branch off nowhere, and all of them come back to where they began, or reach the shore. And the glades of
// the wood, where the sun gets to the ground.

export const ways = new Field('ways', [
  mode(1, 760, 0.35, { phase: 1.9 }), mode(0.75, 470, 1.75, { phase: 4.4 }), mode(0.4, 230, 2.85, { phase: 0.7 }), mode(0.12, 96, 0.9, { phase: 2.6 }), mode(0.035, 38, 2.2, { phase: 5 }),
]);
export const glades = new Field('glades', [mode(0.6, 143, 0.7, { phase: 2 }), mode(0.5, 97, 2.1, { phase: 0.4 }), mode(0.35, 61, 3.3, { phase: 4 }), mode(0.2, 33, 1.4, { phase: 1 })]);
Object.assign(shared, ways.uniforms);

const BROAD = 0.85;              // m, to either side of its middle
const FIRM = ['heath', 'wood', 'meadow'].map((name) => LANDS.indexOf(name));

/** How far a place is from the next path, m. */
export function offWay(x, z) {
  const [v, gx, gz] = ways.survey(x, z);
  return Math.abs(v) / (Math.hypot(gx, gz) + 1e-4);
}
/** Whether there can be one at all. */
export const hasWays = (x, z) => { const shares = lands(x, z); return FIRM.reduce((sum, n) => sum + shares[n], 0) > 0.5; };

const SALT = LANDS.indexOf('salt');
/** How deep a foot goes in there, of how deep it does in sand: grass, needles and crust give way less. */
export function soft(x, z) {
  const shares = lands(x, z);
  return 1 - 0.8 * FIRM.reduce((sum, n) => sum + shares[n], 0) - 0.5 * shares[SALT];
}

export const waysGLSL = /* glsl */ `
${ways.glsl}
// How far p is from the middle of the next path, m; less than 0 on one side of it.
float offWay(vec2 p, vec2 dx, vec2 dy) { vec3 s = ways(p, dx, dy).xyz; return s.x / (length(s.yz) + 1e-4); }
`;
export const troddenGLSL = /* glsl */ `
// How trodden the ground is so far from it, 0..1, where one pixel covers 'gap' metres.
float trodden(float off, float gap) {
  return uPsi * smoothstep(${BROAD.toFixed(2)} + .5 * gap, ${(0.45 * BROAD).toFixed(3)} - .5 * min(gap, .7), abs(off)) * ${BROAD.toFixed(2)} / (${BROAD.toFixed(2)} + .25 * gap);
}
`;
