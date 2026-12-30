import { BufferAttribute, InstancedBufferGeometry } from 'three';
import { AT, BOUGHS, KINDS, RINGS, SHOOTS, timberGLSL, TWIGS } from './boughs.js';
import { TAU } from './psi.js';
import { ACROSS, BACK } from './shoots.js';
import { LAIN, SORTS } from './trunks.js';
import { WIND } from './world.js';

// What the graphics card makes of the lines that boughs.js has worked out: it bends them in the wind, puts bark around them, and
// at their ends the pictures of shoots, each turned to whoever looks. trees.js draws trees with it, and afar.js pictures of them.

export const MIRRORED = 0.45;    // the share of the shoots that is left in the water, which is never still

/** Which way the wind blows, as [x, z]. */
export const BLOWS = [Math.cos(WIND), Math.sin(WIND)];

/** `lies`: whether what is drawn lies, or is a stump; if it is always the same, a program needs only one half of all this. */
export const treesGLSL = (lies) => /* glsl */ `
${timberGLSL}
attribute vec4 root;       // its foot, from where you stand, and how tall it is
attribute vec4 own;        // which kind it is; how it is turned, as cosine and sine; its own phase
attribute vec4 state;      // how the wind is there; how much sun its foot gets, and its top; how much of its shadow is on the map: below 0, left and right are swapped
                           // (of what lies: below 0, how much moss is on it; how much sun it gets; how much it rises on 1 m)
uniform float uTime, uPixel;
uniform vec3 uEye, uLamp;

bool lies() { return ${lies}; }
vec3 turned(vec3 d) { d.z *= sign(state.w); return vec3(d.x * own.y - d.z * own.z, d.y, d.x * own.z + d.z * own.y); }
/** Where a point of a tree is, from where you stand. All of it leans as one wave, and every bough has its own. */
vec3 stands(vec3 p) {
  if (lies()) return root.xyz + turned(vec3(p.x, p.y + p.x * state.z, p.z)) * root.w * uPsi;
  float up = max(0., p.y), off = length(p.xz), much = state.x * up * up;
  vec2 lean = vec2(.014 * much + psi(.009 * much, 1.7 * uTime + own.w).x, psi(.006 * much, 2.3 * uTime + 1.7 * own.w).x);
  vec2 bough = psi(.03 * state.x * off, 3.1 * uTime + 9. * p.x + 14. * p.z + own.w);
  const vec2 blows = vec2(${BLOWS.map((v) => v.toFixed(5)).join(', ')});
  vec2 aside = (lean.x + .6 * bough.y) * blows + lean.y * vec2(-blows.y, blows.x);
  return root.xyz + (turned(p) + vec3(aside.x, bough.x, aside.y)) * root.w * uPsi;
}
/** The share of the lamp's light that gets through the crown to a point of it: exact where its shadow is worked out, about right elsewhere. */
float through(vec3 p, vec3 inside, vec3 wide) {
  vec3 beam = vec3(dot(uLamp.xz, own.yz), uLamp.y, sign(state.w) * dot(uLamp.xz, vec2(-own.z, own.y))) / wide;
  float a = dot(beam, beam), b = dot(inside, beam), c = min(0., dot(inside, inside) - 1.);
  return exp(-5.5 * max(0., (sqrt(b * b - a * c) - b) / a));
}
`;
export const treeGLSL = treesGLSL(`own.x > ${(KINDS - 0.5).toFixed(1)}`);

export const limbGLSL = /* glsl */ `
attribute vec4 grid;       // on the line of a limb: a point, the one before and the one after; and how far around it
// Of each sort that lies: how splintered its ends are, how much of a pine's height it was, and whether it holds a plate of earth.
const vec4 LAIN[${SORTS.length}] = vec4[${SORTS.length}](${SORTS.map((sort) => `vec4(${[...LAIN[sort].ends, LAIN[sort].old ?? 1, LAIN[sort].plate ? 1 : 0].map((v) => v.toFixed(2)).join(', ')})`).join(', ')});
vec4 laid() { return LAIN[int(own.x) - ${KINDS}]; }
/** Where a point of the bark is, in the tree, which way it faces; and how thick the limb is there, how far up. */
vec3 bark(float least, out vec3 facing, out float thick) {
  vec4 here = timber(own.x, grid.x), before = timber(own.x, grid.y), after = timber(own.x, grid.z);
  float way = TAU * floor(here.w) / 256., a = TAU * grid.w;
  thick = .25 * fract(here.w);
  vec3 ahead = normalize(after.xyz - before.xyz), across = vec3(-sin(way), 0., cos(way));
  across = normalize(across - ahead * dot(across, ahead));
  vec3 out_ = cos(a) * across + sin(a) * cross(ahead, across);
  facing = out_;
  // at the foot it spreads into roots
  float foot = grid.x < ${(RINGS.trunk - 0.5).toFixed(1)} ? packet(3., 1.) * exp(-36. * max(0., here.y + .012)) * (.52 + .3 * cos(3. * a + own.w) + .2 * cos(5. * a + 2. * own.w)) : 0.;
  facing = normalize(out_ + 36. * foot * thick * ahead);
  if (lies()) {                    // of that both ends are in sight
    foot = 0.;
    facing = normalize(out_ - ahead * clamp(.25 * (fract(after.w) - fract(before.w)) / max(1e-5, distance(after.xyz, before.xyz)), -9., 9.));
    if (grid.x < ${(RINGS.trunk - 0.5).toFixed(1)}) {
      vec4 torn = laid();
      if (torn.w > .5 && grid.x < 4.5) { // earth breaks off as it likes
        thick *= 1. + .12 * cos(2. * a + own.w) + .1 * cos(3. * a + 2.3 * own.w) + .12 * cos(5. * a + 1.7 * own.w + 2. * grid.x);
        here.xyz += ahead * .0045 * (cos(2. * a + 3. * own.w) + cos(4. * a + .7 * own.w) + .7 * cos(5. * a)) * step(.5, grid.x);
      }
      float end = grid.x < ${(RINGS.trunk / 2).toFixed(1)} ? -torn.x * smoothstep(5., 1., grid.x) : torn.y * smoothstep(${(RINGS.trunk - 6).toFixed(1)}, ${(RINGS.trunk - 2).toFixed(1)}, grid.x);
      here.xyz += ahead * end * thick * (1.3 * cos(3. * a + own.w) + 1.1 * cos(5. * a + 2. * own.w) + .8 * cos(8. * a));
    }
  }
  return here.xyz + max(thick, least) * (1. + foot) * out_;
}
`;

export const shootGLSL = /* glsl */ `
attribute vec3 grid;       // which shoot; how far along it, and to which side of it
// 'keep': the share of all shoots that are drawn; those with the highest ranks go first.
const float REST = ${(1 / SHOOTS).toFixed(7)};
/** A corner of a shoot, which turns its flat side to the eye, or to a beam, if there is one. Returns what is known of it, too, and the place it sits at. */
vec3 shoot(float keep, vec3 eye, vec3 beam, out vec4 at, out vec4 way, out vec4 inside, out vec3 middle) {
  float first = ${AT.shoots.toFixed(1)} + 3. * grid.x, rank = (grid.x + .5) * REST;
  at = timber(own.x, first); way = timber(own.x, first + 1.); inside = timber(own.x, first + 2.);
  middle = stands(at.xyz);
  vec3 ray = beam == vec3(0.) ? normalize(middle - eye) : beam, ahead = turned(way.xyz);
  float loose = psi(.09 * state.x, 6.3 * uTime + 40. * inside.w + own.w).x;
  ahead = normalize(ahead + loose * vec3(.6, 1., -.4));
  vec3 flat_ = ahead - ray * dot(ahead, ray), across = cross(ahead, ray);
  float aslant = max(1e-3, length(flat_));
  // seen from its end it is as long as it is wide
  ahead += flat_ / aslant * max(0., .6 - aslant);
  float big = at.w * root.w * uPsi * smoothstep(keep, .84 * keep, rank) / sqrt(keep);
  return middle + big * (ahead * (grid.y - ${BACK}) + across / aslant * grid.z * ${ACROSS});
}
`;

export const dressGLSL = /* glsl */ `
/** What a shoot of such a tone wears, or a bare twig: its wood; and its needles, some of which have another colour. Needs lightGLSL. */
void dress(float tone, float bare, out vec3 wood, out vec3 needle, out vec3 other) {
  wood = mix(film(414., .26) * .4, film(380., .12) * .8, bare);
  needle = tone > .965 ? film(420., .4) * .4 : film(822. + 26. * tone, .72 - .1 * tone) * mix(.15, .24, tone);
  other = tone > .965 ? film(432., .5) * .35 : film(840. + 26. * tone, .7 - .1 * tone) * mix(.16, .25, tone);
}
`;

/** The same for others, whose places are their own. */
export function same({ index, attributes: { grid }, userData }) {
  const geometry = new InstancedBufferGeometry().setAttribute('grid', grid).setIndex(index);
  Object.assign(geometry.userData, userData);
  return geometry;
}

/** The bark of all limbs of a tree. Of each sort of them: how many sides, and every how many points of its line. */
export function skins({ trunk, boughs, twigs }) {
  const grid = [], index = [];
  const wrap = (first, rings, [sides, every]) => {
    const at = first === AT.trunk && every > 3 ? [0, 3] : [0]; // at the foot it is never without a shape
    for (let k = every; k < rings - 1; k += every) at.push(k);
    at.push(rings - 1);
    at.forEach((k, n) => {
      for (let a = 0; a <= sides; a++) {
        const here = grid.length / 4;
        grid.push(first + k, first + at[Math.max(0, n - 1)], first + at[Math.min(at.length - 1, n + 1)], a / sides);
        if (n && a) index.push(here, here - 1, here - sides - 1, here - 1, here - sides - 2, here - sides - 1);
      }
    });
  };
  wrap(AT.trunk, RINGS.trunk, trunk);
  for (let n = 0; n < BOUGHS; n++) wrap(AT.boughs + n * RINGS.bough, RINGS.bough, boughs);
  const geometry = new InstancedBufferGeometry();
  geometry.userData.mirrored = index.length; // without the twigs
  if (twigs) for (let n = 0; n < BOUGHS * TWIGS; n++) wrap(AT.twigs + n * RINGS.twig, RINGS.twig, twigs);
  geometry.setAttribute('grid', new BufferAttribute(new Float32Array(grid), 4));
  geometry.setIndex(index);
  return geometry;
}

/** A square for each of so many shoots. */
export function squares(many) {
  const grid = new Float32Array(12 * many), index = [];
  for (let n = 0; n < many; n++) {
    grid.set([n, 0, -1, n, 0, 1, n, 1, -1, n, 1, 1], 12 * n);
    index.push(4 * n, 4 * n + 1, 4 * n + 2, 4 * n + 1, 4 * n + 3, 4 * n + 2);
  }
  const geometry = new InstancedBufferGeometry();
  geometry.userData.mirrored = 6 * Math.ceil(many * MIRRORED);
  geometry.setAttribute('grid', new BufferAttribute(grid, 3));
  geometry.setIndex(index);
  return geometry;
}
