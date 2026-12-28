import { re } from './psi.js';
import { EYE } from './walker.js';
import { land, shared } from './world.js';

// Your body. You never see it, but it has a shadow. Its joints ride on the wave of your stride, the one
// that rocks your head and sets your feet down. Once a frame they are laid out as the lamp sees them, flat
// on a plane square to its beam; there a shadow is no more than the distance to a few lines.

const HIP = 0.93, SEATED = 0.12;  // m, over the ground, on your feet and in the sand
const LEG = 0.445, ARM = 0.29;    // m, half of one
const BRIM = 0.2;                 // m, half the width of your hat
const KNEELING = 0.7;             // m, how far that brings your eyes down
const LIMBS = [6, 6, 5, 2];       // joints of the legs, from foot to foot; of the arms; from hips to head; the hat
const JOINTS = LIMBS.reduce((a, b) => a + b), LAST = LIMBS.map((_, n) => LIMBS.slice(0, n + 1).reduce((a, b) => a + b) - 1);

Object.assign(shared, { uBody: { value: new Float32Array(4 * (JOINTS + 1)) }, uBones: { value: JOINTS - 1 } });

/** Needs uLamp and uAcross. */
export const bodyGLSL = /* glsl */ `
uniform vec4 uBody[${JOINTS + 1}];  // seen from the lamp: to the right, up, behind, and how thick; below 0 where a limb ends. Then all of you
uniform int uBones;                 // always the same, but if the compiler knew it would unroll the loop
// Share of the lamp's light that gets past you to p.
float pastYou(vec3 p) {
  vec3 at = vec3(dot(p.xz, uAcross), dot(p, cross(uLamp, vec3(uAcross, 0.).xzy)), -dot(p, uLamp));
  vec4 all = uBody[${JOINTS}];
  vec2 off = at.xy - all.xy;
  if (dot(off, off) > all.w || at.z < all.z) return 1.;
  float least = 1.;                 // how far outside of you the beam passes, in half widths of its blurred edge
  for (int i = 0; i < uBones; i++) {
    vec4 a = uBody[i], b = uBody[i + 1];
    if (a.w < 0.) continue;
    vec2 d = at.xy - a.xy, limb = b.xy - a.xy;
    float s = clamp(dot(d, limb) / (dot(limb, limb) + 1e-6), 0., 1.), behind = at.z - mix(a.z, b.z, s);
    if (behind > 0.) least = min(least, (length(d - s * limb) - mix(a.w, abs(b.w), s)) / (.006 + .0055 * behind));
  }
  return 1. - .8 * smoothstep(1., -1., least);
}
`;

const mix = (a, b, s) => a.map((v, i) => v + (b[i] - v) * s);

/** The joint in the middle of a limb from a to b, whose halves are `long`: it gives way to one side. */
function bend(a, b, long, way) {
  const half = Math.hypot(...a.map((v, i) => v - b[i])) / 2, out = Math.sqrt(Math.max(0, long ** 2 - half ** 2));
  return mix(a, b, 0.5).map((v, i) => v + out * way[i]);
}

export function makeBody() {
  const holds = [-1, 1].map(() => ({ held: 0, grip: null })); // whether each of your hands holds something, 0..1, and where

  /** Puts every joint where it is now. All of them are [right, up, ahead] of you; `hands`, left and right, are offsets in the world. */
  return function step(you, hands, dt) {
    const sin = Math.sin(you.yaw), cos = Math.cos(you.yaw), brisk = Math.min(1, you.pace / 1.2);
    const { sat } = you, ground = you.eye - EYE, down = Math.min(1, you.kneel / KNEELING) * (1 - sat), [sway, bob] = you.bob;
    holds.forEach((one, n) => {
      const hand = hands[n];
      one.held += (Number(Boolean(hand)) - one.held) * (1 - Math.exp(-7 * dt));
      if (hand) one.grip = [hand.x * cos - hand.z * sin, hand.y, -hand.x * sin - hand.z * cos];
    });

    // the back keeps its length, so whoever kneels leans
    const head = [sway, you.eye + bob - you.kneel, you.lean], low = ground + HIP + bob - 0.47 * down - (HIP - SEATED) * sat;
    const back = Math.sqrt(Math.max(0, (EYE - HIP) ** 2 - (head[1] - low) ** 2));
    const hips = [0.5 * sway, low, you.lean - back], spine = (s) => mix(hips, head, s);

    const leg = (side) => {
      const ahead = re(0.4 * brisk, you.stride) * side + 0.1 * sat, lift = Math.max(0, re(0.13 * brisk, you.stride + side * Math.PI / 2));
      const right = 0.1 * side, under = land.at(right * cos - ahead * sin, -right * sin - ahead * cos)[0];
      const foot = [right, (you.aloft ? ground : Math.max(ground - 0.4, under)) + 0.05 + lift, ahead];
      const hip = [hips[0] + 0.09 * side, hips[1], hips[2]];
      return [[...foot, 0.05], [...bend(hip, foot, LEG, [0, 0.25 + 0.75 * sat, 0.97 * (1 - sat)]), 0.058], [...hip, 0.088]];
    };
    const arm = (side) => {
      const [right, up, ahead] = spine(0.7), shoulder = [right + 0.17 * side, up, ahead], { held, grip } = holds[+(side > 0)];
      let end = [shoulder[0] + 0.05 * side, up - 0.52, ahead + 0.06 - re(0.24 * brisk, you.stride) * side];
      end = mix(end, [0.1 * side, ground + 0.12, you.lean + 0.42], down);
      end = mix(end, [0.05 * side, ground + 0.27, you.lean + 0.26], sat); // about your knees
      end = mix(end, grip ?? end, held);
      return [[...end, 0.036], [...bend(shoulder, end, ARM, [0.35 * side, -0.4, -0.85]), 0.042], [...shoulder, 0.062]];
    };
    const joints = [
      ...leg(-1), ...leg(1).reverse(), ...arm(-1), ...arm(1).reverse(),
      ...[[0, 0.14], [0.5, 0.15], [0.8, 0.055], [0.9, 0.08], [1.06, 0.1]].map(([s, thick]) => [...spine(s), thick]),
    ];

    const [lx, ly, lz] = shared.uLamp.value, [ax, az] = shared.uAcross.value, flat = Math.hypot(lx, lz), body = shared.uBody.value;
    const seen = ([right, up, ahead]) => {
      const x = right * cos - ahead * sin, z = -right * sin - ahead * cos, along = x * lx + z * lz;
      return [x * ax + z * az, flat * up - ly * along / flat, -along - ly * up];
    };
    // a brim is a disc: the higher the lamp, the rounder
    const [x, y, z] = seen(spine(1.09)), round = 0.012 + (BRIM - 0.012) * ly;
    const all = [...joints.map((joint) => [...seen(joint), joint[3]]), [x - BRIM + round, y, z, round], [x + BRIM - round, y, z, round]];
    all.forEach(([a, b, c, thick], n) => body.set([a, b, c, shared.uPsi.value * thick * (LAST.includes(n) ? -1 : 1)], 4 * n));
    body.set([...seen([0, ground + 0.95 - 0.5 * you.kneel, 0.5 * you.lean]).map((v, n) => v - (n === 2)), 1.2 ** 2], 4 * JOINTS);
  };
}
