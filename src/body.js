import { BufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial } from 'three';
import { lightGLSL, shedGLSL } from './light.js';
import { psiGLSL, re, TAU } from './psi.js';
import { airGLSL, hazeGLSL } from './sky.js';
import { makeSlots, send } from './slots.js';
import { EYE } from './walker.js';
import { land, shared, sunlit } from './world.js';

// Your body. You only see it from a kite, but it always has a shadow. Its joints ride on the wave of your
// stride, the one that rocks your head and sets your feet down. Once a frame they are laid out as the lamp sees them, flat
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
  return smoothstep(-1., 1., least);
}
`;

const mix = (a, b, s) => a.map((v, i) => v + (b[i] - v) * s);

/** The joint in the middle of a limb from a to b, whose halves are `long`: it gives way to one side. */
function bend(a, b, long, way) {
  const half = Math.hypot(...a.map((v, i) => v - b[i])) / 2, out = Math.sqrt(Math.max(0, long ** 2 - half ** 2));
  return mix(a, b, 0.5).map((v, i) => v + out * way[i]);
}

// What you wear: path difference and strength of its colour (see light.js), how bright it is, and what is on it: stripes, 1
// along a limb or 2 along your back, or 3, a band.
const SLEEVE = [300, 0.4, 0.8, 1], SHIRT = [300, 0.4, 0.8, 2], TROUSERS = [614, 0.62, 0.26, 0], SHOES = [402, 0.5, 0.2, 0], SKIN = [402, 0.46, 0.4, 0], HAIR = [402, 0.5, 0.09, 0], STRAW = [366, 0.46, 0.8, 0], CROWN = [366, 0.46, 0.8, 3];
const PARTS = 24, ROUND = 16, OVER = 7; // of it, each drawn as a line with two round ends; around that, and over one end
const NIGH = 0.75;                // m from your eyes, there you do not see it

function parts() {
  const grid = [], index = [];
  for (let i = 0; i < 2 * OVER; i++) for (let j = 0; j <= ROUND; j++) {
    grid.push(i < OVER ? 0 : 1, (i % OVER) / (OVER - 1), j / ROUND);
    if (i < 2 * OVER - 1 && j < ROUND) {
      const a = i * (ROUND + 1) + j, b = a + ROUND + 1;
      index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(grid), 3));
  geometry.setIndex(index);
  return geometry;
}

/** `past`: the GLSL that tells what keeps the sun from a place. */
const figure = (past, own) => new ShaderMaterial({
  uniforms: { ...shared, ...own },
  vertexShader: /* glsl */ `
    ${psiGLSL}${hazeGLSL}
    attribute vec4 from, to, coat;   // both ends, and how thick it is there
    attribute float flat_;           // how much shorter it is along the line than it is wide
    uniform vec3 uEye;
    varying vec3 vPos, vNormal, vCoat;
    varying vec3 vOn;                // m along it, what is on it, and how far up its last end
    varying vec4 vHaze;
    void main() {
      vec3 along = to.xyz - from.xyz;
      float size = length(along), lean = asin(clamp((from.w - to.w) / size, -1., 1.));
      along /= size;
      vec3 e1 = normalize(cross(along, abs(along.y) < .9 ? vec3(0., 1., 0.) : vec3(1., 0., 0.))), e2 = cross(along, e1);
      bool last = position.x > .5;   // of two spheres, and what lies between them
      float a = last ? mix(lean, .25 * TAU, position.y) : mix(-.25 * TAU, lean, position.y), thick = last ? to.w : from.w;
      vec2 s = psi(1., a), c = psi(1., TAU * position.z);
      vec3 round_ = c.x * e1 + c.y * e2;
      vPos = (last ? to.xyz : from.xyz) + thick * (flat_ * s.y * along + s.x * round_);
      vNormal = s.y / flat_ * along + s.x * round_;
      vCoat = coat.xyz; vOn = vec3(dot(vPos - from.xyz, along), coat.w, last ? s.y : -1.);
      vHaze = haze(vPos - uEye, 1.);
      gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.);
    }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}${lightGLSL}${airGLSL}${shedGLSL}
    uniform vec3 uEye, uLamp;
    uniform float uBeam, uLit;
    uniform vec4 uBack;              // which way your back goes, and how far up it 0 is, m
    ${past}
    varying vec3 vPos, vNormal, vCoat, vOn;
    varying vec4 vHaze;
    void main() {
      vec3 n = normalize(vNormal), coat = film(vCoat.x, vCoat.y) * vCoat.z;
      if (vOn.y > 2.5) coat = vOn.x < 0. ? film(${HAIR[0]}., ${HAIR[1]}) * ${HAIR[2]} : mix(coat, film(470., .85) * .5, step(vOn.z, .55)); // under its brim is your hair
      else if (vOn.y > .5) {               // a sailor's shirt, plain about the shoulders
        float up = vOn.y > 1.5 ? dot(vPos, uBack.xyz) - uBack.w : .43 - vOn.x, at = TAU * up / .052, wide = fwidth(at);
        coat = mix(coat, film(622., .8) * .3, step(up, .403) * mix(smoothstep(.5 - .5 * wide, .5 + .5 * wide, psi(1., at).x), .32, smoothstep(1.5, 4., wide)));
      }
      float facing = dot(n, uLamp), open = uLit, under = .5 - .5 * n.y;
      if (open * uBeam > .0005 && facing > 0.) open *= past(vPos + .02 * n);
      vec3 light = coat * (uFill * (.66 - .3 * under) + uBeam * (.95 * open * max(0., facing) + .16 * uLit * under * max(0., uLamp.y)));
      float dusk = smoothstep(.75, .25, uFill);
      if (dusk > 0.) light += coat * (8. * dusk * shed(vPos, n) + 1.6 * torch(vPos, n));
      gl_FragColor = vec4(encode(mix(vHaze.rgb, light, vHaze.a)) + dither(gl_FragCoord.xy), 1.);
    }`,
});

/** `past`: see above. */
export function makeBody(past) {
  const uLit = { value: 1 }, uBack = { value: [0, 1, 0, 0] }, mesh = new Mesh(parts(), figure(past, { uLit, uBack }));
  const slots = makeSlots(mesh.geometry, PARTS, { from: 4, to: 4, coat: 4, flat_: 1 }), { from, to, coat, flat_ } = slots;
  mesh.frustumCulled = false;
  const holds = [-1, 1].map(() => ({ held: 0, grip: null, rests: 0, elbow: null })); // whether each of your hands holds something, 0..1, and where; and your elbow
  let knee = [0, 0, 0], arms = 0, lap = 0, whole = 0; // how many parts are arms; with your legs; and in all

  /** Moves you on. `hands`: where your left and your right one are, as offsets in the world, if they hold something. */
  function step(you, hands, dt) {
    const sin = Math.sin(you.yaw), cos = Math.cos(you.yaw), ease = 1 - Math.exp(-7 * dt);
    const from = ({ x, y, z }) => [x * cos - z * sin, y, -x * sin - z * cos];
    holds.forEach((one, n) => {
      const hand = hands[n];
      one.held += (Number(Boolean(hand)) - one.held) * ease;
      one.rests += (Number(Boolean(hand?.elbow)) - one.rests) * ease;
      if (hand) one.grip = from(hand);
      if (hand?.elbow) one.elbow = from(hand.elbow);
    });
    pose(you);
  }

  /** Puts every joint where it is now. All of them are [right, up, ahead] of you. `holding`: as `holds`. `armless`: nobody is to see your arms. */
  function pose(you, holding = holds, armless = false) {
    const sin = Math.sin(you.yaw), cos = Math.cos(you.yaw), brisk = Math.min(1, you.pace / 1.2);
    const { sat } = you, ground = you.eye - EYE, down = Math.min(1, you.kneel / KNEELING) * (1 - sat), [sway, bob] = you.bob;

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
      const [right, up, ahead] = spine(0.7), shoulder = [right + 0.17 * side, up, ahead], { held, grip, rests, elbow } = holding[+(side > 0)];
      let end = [shoulder[0] + 0.05 * side, up - 0.52, ahead + 0.06 - re(0.24 * brisk, you.stride) * side];
      end = mix(end, [0.1 * side, ground + 0.12, you.lean + 0.42], down);
      end = mix(end, [0.05 * side, ground + 0.27, you.lean + 0.26], sat); // about your knees
      end = mix(end, grip ?? end, held);
      let joint = bend(shoulder, end, ARM, [0.35 * side, -0.4, -0.85]);
      if (elbow) joint = mix(joint, elbow, held * rests);
      return [[...end, 0.036], [...joint, 0.042], [...shoulder, 0.062]];
    };
    const joints = [
      ...leg(-1), ...leg(1).reverse(), ...arm(-1), ...arm(1).reverse(),
      ...[[0, 0.14], [0.56, 0.165], [0.8, 0.055], [0.9, 0.08], [1.06, 0.1]].map(([s, thick]) => [...spine(s), thick]),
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

    // and the same as something to look at
    let n = 0;
    const part = (a, b, thick, thin, wears, flat = 1) => {
      for (const [to_, [right, up, ahead], wide] of [[from, a, thick], [to, b, thin]]) to_.setXYZW(n, right * cos - ahead * sin, up, -right * sin - ahead * cos, wide);
      coat.setXYZW(n, ...wears);
      flat_.setX(n++, flat);
    };
    const [footL, kneeL, hipL, hipR, kneeR, footR, handL, elbowL, shoulderL, shoulderR, elbowR, handR] = joints, [a, b, c] = kneeL;
    knee = [a * cos - c * sin, b + 0.066, -a * sin - c * cos];
    if (!armless) for (const [hand, elbow, shoulder] of [[handR, elbowR, shoulderR], [handL, elbowL, shoulderL]]) {
      const wrist = mix(elbow, hand, 0.8);
      part(shoulder, elbow, 0.064, 0.05, SLEEVE);
      part(elbow, wrist, 0.05, 0.04, SLEEVE);
      part(wrist, hand, 0.033, 0.041, SKIN);
    }
    arms = n;
    for (const [side, foot, knee, hip] of [[-1, footL, kneeL, hipL], [1, footR, kneeR, hipR]]) {
      part(knee, foot, 0.06, 0.046, TROUSERS);
      part(hip, knee, 0.09, 0.062, TROUSERS);
      const [x, y, z] = foot;
      part([x, y - 0.015, z - 0.05], [x + 0.03 * side, y - 0.02, z + 0.15], 0.043, 0.04, SHOES);
    }
    part(hipL, hipR, 0.094, 0.094, TROUSERS);
    lap = n;
    const waist = spine(0.08), breast = spine(0.56);
    for (const side of [-1, 1]) part([waist[0] + 0.05 * side, waist[1], waist[2]], [breast[0] + 0.085 * side, breast[1], breast[2]], 0.105, 0.108, SHIRT);
    part(shoulderL, shoulderR, 0.07, 0.07, SHIRT);
    part(spine(0.56), spine(0.74), 0.13, 0.07, SHIRT);
    part(spine(0.76), spine(0.9), 0.056, 0.056, SKIN);
    const near = (s, ahead) => { const [x, y, z] = spine(s); return [x, y, z + ahead]; };
    part(near(0.915, 0.03), spine(1.03), 0.06, 0.1, SKIN);           // chin and skull
    part(near(0.995, 0.094), near(0.945, 0.112), 0.01, 0.015, SKIN); // your nose
    part(near(1.03, -0.02), near(0.93, -0.032), 0.1, 0.066, HAIR);
    const [right, up, ahead] = mix(hips, head, 1).map((v, i) => (v - hips[i]) / (EYE - HIP));
    uBack.value = [right * cos - ahead * sin, up, -right * sin - ahead * cos, right * hips[0] + up * hips[1] + ahead * hips[2]];
    part(spine(1.085), spine(1.095), BRIM, BRIM, STRAW, 0.07);
    part(spine(1.08), spine(1.17), 0.115, 0.1, CROWN, 0.55);
    whole = n;
    send(slots, n);
    uLit.value = sunlit(0, ground + 1, 0);
  }

  return {
    mesh, step, pose,
    /** The top of your left knee, as an offset from you. */
    get knee() { return knee; },
    /** As you stand when you take a picture, with whatever hands are free to hold a camera. So does your shadow in it. */
    aim(you, free) {
      const up = (side) => ({ held: 1, grip: [0.09 * side, you.eye - you.kneel - 0.03, you.lean + 0.05] });
      pose(you, holds.map((one, n) => (free[n] ? up(2 * n - 1) : one)), true);
    },
    /** Shows what is seen of it from there: all, or, from inside your head, your arms while they hold your detector, and your legs while you sit. */
    show(you, [x, y, z], holding) {
      const outside = Math.hypot(x + you.lean * Math.sin(you.yaw), y - you.eye + you.kneel, z + you.lean * Math.cos(you.yaw)) > NIGH;
      const many = outside ? whole : you.sat > 0.5 ? lap : holding ? arms : 0;
      mesh.visible = many > 0;
      mesh.geometry.instanceCount = many;
    },
  };
}
