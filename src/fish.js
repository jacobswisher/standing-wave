import {
  BufferAttribute, CustomBlending, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry,
  Mesh, OneFactor, ShaderMaterial, SrcAlphaFactor,
} from 'three';
import { lightGLSL } from './light.js';
import { slide } from './places.js';
import { psiGLSL, re, scatter, TAU } from './psi.js';
import { water } from './water.js';
import { land, shared } from './world.js';

// Little fish in the shallows. A fish swims by a wave that runs down its body, towards the tail and faster
// than the fish gets on. The school drifts along the shore. It comes close to whoever stands still, and
// darts away from whoever does not.

const MANY = 26, LONG = 0.13;     // fish; m, from nose to tail
const LIKES = 0.36;               // m of water
const PIECES = 12;                // of a body

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const around = (a) => ((a % TAU) + 1.5 * TAU) % TAU - TAU / 2;

function shape() {
  const geometry = new InstancedBufferGeometry(), corners = [], index = [];
  for (const shadow of [1, 0]) for (let n = 0; n <= PIECES; n++) {
    const at = corners.length / 3;
    corners.push(n / PIECES, -1, shadow, n / PIECES, 1, shadow);
    if (n < PIECES) index.push(at, at + 1, at + 2, at + 1, at + 3, at + 2);
  }
  geometry.setAttribute('corner', new BufferAttribute(new Float32Array(corners), 3));
  geometry.setIndex(index);
  return geometry;
}

const material = () => new ShaderMaterial({
  side: DoubleSide, uniforms: shared, transparent: true, depthWrite: false,
  blending: CustomBlending, blendSrc: OneFactor, blendDst: SrcAlphaFactor, // it adds light, and lets through a share of what is behind
  vertexShader: /* glsl */ `
    ${psiGLSL}${lightGLSL}
    uniform vec3 uEye, uLamp, uSparkle;
    uniform vec4 uHour;
    uniform float uPixel, uBeam, uFill;
    attribute vec3 corner;    // from the nose to the tail 0..1, side -1..1, 1: its shadow
    attribute vec4 place;     // on the water right over it; its length
    attribute vec4 pose;      // which way it swims, where in its wave it is, how strongly it beats
    attribute vec4 state;     // how deep it swims, how deep the bed is, how much there is to see of it, a flash
    varying vec2 vAcross;     // side, and how much of the light behind it takes
    varying vec3 vShine;
    void main() {
      float s = corner.x, deep = mix(state.x, state.y, corner.z);
      float wide = WIDTH;
      float sway = pose.w * psi(.02 - .06 * s + .15 * s * s, 6.4 * s - pose.z).x;
      vec2 along = pose.xy, side = vec2(-along.y, along.x), at = place.xz + place.w * (along * (.45 - s) + side * sway);
      // its shadow lies on the bed, away from the sun, which stands steeper seen from in there
      vec2 down = uLamp.xz / 1.33;
      at -= corner.z * (state.y - state.x) * down / sqrt(1. - dot(down, down));
      // the water shows it nearer than it is
      float high = max(.3, uEye.y - place.y), far = length(vec3(at - uEye.xz, high));
      float thick = max(.55 * uPixel * far, place.w * wide + corner.z * .02 * (state.y - state.x)); // no thinner than a pixel, but paler
      at = uEye.xz + (at + side * corner.y * thick - uEye.xz) / (1. + .7 * deep / high);
      vec3 p = vec3(at.x, place.y + .01, at.y), v = normalize(p - uEye);
      float seen = state.z * uPsi * (1. - fresnel(v.y, 1.33)) * exp(-.6 * deep / max(.12, -v.y)) * place.w * wide / thick;
      float sun = uBeam * uLamp.y / (uBeam * uLamp.y + .6 * uFill + .001);
      vAcross = vec2(corner.y, seen * mix(.5, .5 * sun, corner.z));
      // now and then a flank mirrors the sun, and by night water that is stirred lights up
      vShine = (1. - corner.z) * seen * (state.w * 1.6 * uBeam * uHour.w * film(300., .3) + 2.5 * smoothstep(.6, 1., pose.w) * smoothstep(.75, .25, uFill) * uSparkle);
      // over the water, whichever wave stands there just now
      vec4 near = projectionMatrix * viewMatrix * vec4(mix(p, uEye, .05), 1.);
      gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      gl_Position.z = near.z / near.w * gl_Position.w;
    }`.replace('WIDTH', [0.0362, 0.0181, -0.0163, -0.0071, -0.005, -0.0034].map((a, n) => `psi(${a.toFixed(4)}, ${(n * Math.PI).toFixed(4)} * s).x`).join(' + ')),
  fragmentShader: /* glsl */ `
    ${psiGLSL}${lightGLSL}
    varying vec2 vAcross;
    varying vec3 vShine;
    void main() {
      float body = smoothstep(1., .35, abs(vAcross.x));
      gl_FragColor = vec4(encode(vShine * body), 1. - vAcross.y * body);
    }`,
});

export function makeFish() {
  const geometry = shape(), slots = Object.fromEntries(['place', 'pose', 'state'].map((key) => {
    const slot = new InstancedBufferAttribute(new Float32Array(4 * MANY), 4).setUsage(DynamicDrawUsage);
    geometry.setAttribute(key, slot);
    return [key, slot];
  }));
  const mesh = new Mesh(geometry, material());
  mesh.frustumCulled = false;
  mesh.renderOrder = 1.5;          // on the ground, under everything else that lets light through
  geometry.instanceCount = 0;

  const all = Array.from({ length: MANY }, (_, n) => {
    const r = Math.sqrt(scatter(n * 3.3 + 1)), a = TAU * scatter(n * 7.7 + 2);
    return { own: TAU * scatter(n * 5.1 + 3), rank: [1.0 * r * Math.cos(a), 0.55 * r * Math.sin(a)], size: LONG * (0.75 + 0.5 * scatter(n * 2.9 + 4)), x: 0, z: 0, vx: 0, vz: 0, way: 0, phase: 0, swing: 0, deep: 0 };
  });
  let dice = 0;
  const chance = () => scatter(dice++ * 1.618 + 5.3);

  /** A place near you with as much water as they like, and nothing standing there. */
  function find(you, near) {
    for (let k = 0; k < 8; k++) {
      const a = TAU * chance(), r = 5 + 10 * chance();
      const spot = slide([you.x + r * Math.cos(a), you.z + r * Math.sin(a)], shared.uTide.value - LIKES, [0.01, 0.4], 9);
      if (!spot) continue;
      const dx = spot.x - you.x, dz = spot.z - you.z, away = Math.hypot(dx, dz);
      if (away > 5 && away < 18 && near.every((place) => Math.hypot(place.dx - dx, place.dz - dz) > 8)) return spot;
    }
    return null;
  }

  let splash = null;               // where something has just fallen into the water
  const school = {
    mesh, all,
    there: false, x: 0, z: 0, vx: 0, vz: 0,
    way: 0, side: 1, turned: 1,    // which way along the shore they go
    fright: 0, dash: [0, 0],
    shown: 0, look: 0,

    /** `near`: the places around you. */
    /** Something falls into the water at a place. */
    startle(x, z) { if (school.there && Math.hypot(school.x - x, school.z - z) < 4) splash = { x, z }; },

    step(you, near, t, dt) {
      let dx = school.x - you.x, dz = school.z - you.z, away = Math.hypot(dx, dz);
      if ((!school.there || away > 26) && t > school.look) {
        school.look = t + 1.3;
        const spot = find(you, near);
        school.there = Boolean(spot) || (school.there && away < 60);
        if (spot) {
          Object.assign(school, { x: spot.x, z: spot.z, vx: 0, vz: 0, shown: 0, fright: 0, dash: [0, 0], way: TAU * chance() });
          for (const one of all) Object.assign(one, { x: spot.x + one.rank[0], z: spot.z + one.rank[1], vx: 0, vz: 0, way: school.way });
          dx = school.x - you.x; dz = school.z - you.z; away = Math.hypot(dx, dz);
        }
      }
      geometry.instanceCount = school.there ? MANY : 0;
      if (!school.there) return;
      school.shown += (1 - school.shown) * (1 - Math.exp(-0.7 * dt));

      // Whoever wades up to them, scatters them: along the shore, or out, but never onto the sand.
      const dread = you.aloft ? 0 : you.pace > 0.25 ? 1.5 + 0.5 * you.pace : 0.7;
      const [h, gx, gz] = land.at(dx, dz), steep = Math.max(0.02, Math.hypot(gx, gz)), up = [gx / steep, gz / steep], along = [-up[1], up[0]];
      const nearest = Math.min(...all.map((one) => Math.hypot(one.x - you.x, one.z - you.z))), cause = nearest < dread ? you : splash;
      splash = null;
      if (cause && school.fright < 0.4) {
        const ox = school.x - cause.x, oz = school.z - cause.z, r = Math.hypot(ox, oz) + 0.01;
        const off = [ox / r, oz / r], shoreward = Math.max(-0.2, off[0] * up[0] + off[1] * up[1]) + 0.2;
        const flee = off.map((v, k) => v - 1.2 * shoreward * up[k] + 0.3 * (chance() - 0.5)), far = Math.hypot(...flee) || 1;
        school.fright = 1;
        school.dash = flee.map((v) => 2.6 * v / far);
        school.side = Math.sign(flee[0] * along[0] + flee[1] * along[1]) || 1;
      }
      const calmer = Math.exp(-0.75 * dt);
      school.fright *= calmer;
      school.dash = school.dash.map((v) => v * calmer);

      // Otherwise they follow the shore, and turn back before they lose you.
      const toward = -(dx * along[0] + dz * along[1]);
      if (school.fright < 0.1 && Math.abs(toward) > (school.side * toward > 0 ? 99 : 6)) school.side = Math.sign(toward);
      school.turned += (school.side - school.turned) * (1 - Math.exp(-0.6 * dt));
      const pace = 0.16 + 0.08 * Math.cos(0.23 * t + 1), climb = clamp(0.5 * (shared.uTide.value - h - LIKES - 0.3 * school.fright) / steep, -0.35, 0.35);
      [school.vx, school.vz] = [0, 1].map((k) => along[k] * school.turned * pace + up[k] * climb + school.dash[k]);
      school.x += school.vx * dt;
      school.z += school.vz * dt;
      school.way += around(Math.atan2(school.vz, school.vx) - school.way) * (1 - Math.exp(-(0.9 + 4 * school.fright) * dt));

      const cos = Math.cos(school.way), sin = Math.sin(school.way), loose = 1 + 1.3 * school.fright;
      all.forEach((one, n) => {
        // each has its place among the others, and never quite keeps it
        const a = loose * (one.rank[0] + 0.16 * Math.cos(0.31 * t + one.own)), b = loose * (one.rank[1] + 0.12 * Math.cos(0.43 * t + 2 * one.own));
        let vx = school.vx + 1.2 * (school.x + cos * a - sin * b - one.x), vz = school.vz + 1.2 * (school.z + sin * a + cos * b - one.z);
        const ox = one.x - you.x, oz = one.z - you.z, off = Math.hypot(ox, oz) + 0.01, scare = Math.max(0, 1 - off / (dread + 0.7));
        vx += 3 * scare * ox / off;
        vz += 3 * scare * oz / off;
        const [bed, bx, bz] = land.at(ox, oz), [level, breaking] = water.at(ox, oz, bed), depth = level - bed, grade = Math.hypot(bx, bz) + 0.01;
        const strand = 8 * Math.max(0, 0.12 - depth);
        vx -= strand * bx / grade;
        vz -= strand * bz / grade;
        const most = 0.45 + 2.6 * Math.max(school.fright, scare), fast = Math.hypot(vx, vz), slow = Math.min(1, most / (fast + 0.001)), ease = 1 - Math.exp(-(3 + 9 * school.fright) * dt);
        one.vx += (vx * slow - one.vx) * ease;
        one.vz += (vz * slow - one.vz) * ease;
        one.x += one.vx * dt;
        one.z += one.vz * dt;
        const speed = Math.hypot(one.vx, one.vz), turn = speed > 0.02 ? around(Math.atan2(one.vz, one.vx) - one.way) * (1 - Math.exp(-(3 + 12 * school.fright) * dt)) : 0;
        one.way += turn;
        one.phase = (one.phase + TAU * Math.min(11, 1.2 + speed / (0.65 * one.size)) * dt) % TAU;
        one.swing += (Math.min(1, 0.35 + 1.2 * speed) - one.swing) * (1 - Math.exp(-5 * dt));
        one.deep = depth;
        const flash = Math.exp(90 * (Math.cos(0.37 * t + one.own) - 1)) + Math.min(1, speed) * Math.exp(12 * (Math.cos(9 * t + 7 * one.own) - 1));
        slots.place.setXYZW(n, one.x - you.x, level, one.z - you.z, one.size);
        slots.pose.setXYZW(n, Math.cos(one.way), Math.sin(one.way), one.phase, one.swing);
        slots.state.setXYZW(n, Math.max(0.02, depth * (0.5 + 0.2 * Math.cos(3 * one.own))), Math.max(0.02, depth), re(school.shown * (1 - breaking) * clamp((depth - 0.03) / 0.05, 0, 1), 0), flash);
      });
      for (const slot of Object.values(slots)) slot.needsUpdate = true;
    },
  };
  return school;
}
