import { re } from './psi.js';
import { water } from './water.js';
import { land, landWaves } from './world.js';

const STROLL = 1.5, WALK = 3.0, RUN = 7.0; // m/s; you stroll with the detector out
export const EYE = 1.68;                   // m
const WADE = 0.95;                         // m; deeper than this you float
export const GAZE = -0.35;                 // radians: eyes on the sand a few steps ahead
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function makeWalker(start) {
  const you = {
    ...start, pitch: -0.02,
    vx: 0, vz: 0, pace: 0,       // velocity, speed
    stride: 0,                   // phase of the gait: a foot lands at every multiple of π
    depth: 0,                    // of water where you stand
    eye: null, bob: [0, 0],
    kneel: 0, lean: 0,           // m, how far down to the sand, and forward
  };
  const footfalls = [];          // [{ x, z, at, depth, force }], newest first

  /** Advances by dt, observing the land at the new place. Returns true when a foot lands. */
  function step(wish, dt, t, tide, trees) {
    you.yaw += wish.turn;
    you.pitch = Math.max(-1.45, Math.min(1.45, you.pitch + wish.tilt));

    // wish in the frame of the view → over the ground
    const s = Math.sin(you.yaw), c = Math.cos(you.yaw);
    let dx = wish.aside * c - wish.ahead * s, dz = -wish.aside * s - wish.ahead * c;
    const [height, gx, gz] = land.at(0, 0);
    const grade = gx * dx + gz * dz;
    const speed = (wish.run ? RUN : wish.stroll ? STROLL : WALK) / (1 + 1.4 * Math.max(0, grade)) * (1 - 0.45 * Math.min(1, you.depth));
    const ease = 1 - Math.exp(-9 * dt);
    you.vx += (dx * speed - you.vx) * ease;
    you.vz += (dz * speed - you.vz) * ease;
    dx = you.vx * dt;
    dz = you.vz * dt;

    // stems are solid
    for (const tree of trees) {
      const ox = dx - tree.dx, oz = dz - tree.dz, d = Math.hypot(ox, oz);
      if (d < 0.45 && d > 1e-6) { dx += ox / d * (0.45 - d); dz += oz / d * (0.45 - d); }
    }
    you.x += dx;
    you.z += dz;
    landWaves.observe(you.x, you.z, t);
    water.observe(you.x, you.z, t, tide);

    const ground = land.at(0, 0)[0], [level] = water.at(0, 0, ground);
    you.depth = Math.max(0, level - ground);
    const stand = Math.max(ground, level - WADE) + EYE;
    you.eye = you.eye === null ? stand : you.eye + (stand - you.eye) * (1 - Math.exp(-14 * dt));

    // Gait: the stride is a wave along your path, the head rides on it and its double.
    you.pace = Math.hypot(dx, dz) / dt;
    const before = Math.floor(you.stride / Math.PI);
    you.stride += Math.PI * you.pace * dt / (0.75 + 0.2 * you.pace);
    const lift = calm ? 0 : Math.min(1, you.pace / WALK);
    you.bob = [re(0.022 * lift, you.stride - Math.PI / 2), -re(0.034 * lift, 2 * you.stride)];

    const landed = Math.floor(you.stride / Math.PI) !== before;
    if (landed) {
      const side = before % 2 ? 0.12 : -0.12;
      footfalls.unshift({ x: you.x + side * c, z: you.z - side * s, at: t, depth: you.depth, force: 0.6 + 0.4 * you.pace / RUN });
      footfalls.length = Math.min(footfalls.length, 8);
    }
    return landed;
  }
  return { you, footfalls, step };
}
