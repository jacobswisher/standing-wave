import { re } from './psi.js';
import { water } from './water.js';
import { land, landWaves } from './world.js';

const STROLL = 1.5, WALK = 3.0, RUN = 7.0; // m/s; you stroll with the detector out
export const EYE = 1.68;                   // m
const WADE = 0.95;                         // m; deeper than this you float
const STEP = 0.45;                         // m, up
export const GAZE = -0.35;                 // radians: eyes on the sand a few steps ahead
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function makeWalker(start) {
  const you = {
    ...start, pitch: -0.02,
    vx: 0, vz: 0, pace: 0,       // velocity, speed
    stride: 0,                   // phase of the gait: a foot lands at every multiple of π
    depth: 0,                    // of water where you stand
    aloft: false, stone: false,  // on boards, over sand or sea, or on rock
    eye: null, bob: [0, 0],
    kneel: 0, lean: 0,           // m, how far down to the sand, and forward
    sat: 0, quiet: 0,            // how far you have sat down, and how used to you all that lives here is, 0..1
  };
  const footfalls = [];          // [{ x, z, at, depth, force }], newest first

  /**
   * Advances by dt, observing the land at the new place. `solid` is what stands in the way,
   * floor(x, z) tells how high boards lie over an offset. Returns true when a foot lands.
   */
  function step(wish, dt, t, tide, solid, floor) {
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

    for (let round = 0, inside = true; inside && round < 12; round++) { // a corner takes a few
      inside = false;
      for (const { dx: sx, dz: sz, girth = 0.45 } of solid) {
        const ox = dx - sx, oz = dz - sz, d = Math.hypot(ox, oz);
        if (d > girth - 1e-3 || d < 1e-6) continue;
        dx += ox / d * (girth - d);
        dz += oz / d * (girth - d);
        inside = true;
      }
    }
    let boards = floor(dx, dz);
    if (boards > you.eye - EYE + STEP) { // too high to step up to
      if (floor(0, 0) === -Infinity) dx = dz = you.vx = you.vz = 0;
      boards = -Infinity;
    }
    you.x += dx;
    you.z += dz;
    landWaves.observe(you.x, you.z, t);
    water.observe(you.x, you.z, t, tide);

    const [ground] = land.at(0, 0), [level] = water.at(0, 0, ground), rock = land.rock(0, 0);
    const stand = Math.max(rock?.tread ?? ground, level - WADE, boards) + EYE;
    you.aloft = boards > ground;
    you.stone = Boolean(rock?.stone) && !you.aloft;
    you.depth = you.aloft ? 0 : Math.max(0, level - ground);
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
      footfalls.unshift({ x: you.x + side * c, z: you.z - side * s, at: t, depth: you.depth, aloft: you.aloft, stone: you.stone, force: 0.6 + 0.4 * you.pace / RUN });
      footfalls.length = Math.min(footfalls.length, 8);
    }
    return landed;
  }
  return { you, footfalls, step };
}
