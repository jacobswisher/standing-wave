import { re, TAU } from './psi.js';
import { water } from './water.js';
import { land, landWaves, shared } from './world.js';

const STROLL = 1.5, WALK = 3.0, RUN = 7.0; // m/s; you stroll with the detector out
export const EYE = 1.68;                   // m
export const DEEP = 1.35;                  // m; water up to your armpits: into any deeper you do not get, be it because of the highest waves
const HEAVY = 0.45;                        // m, over so much depth it stops you
export const WADES = 0.85;                 // m; so deep you can still search and dig
const STEP = 0.45;                         // m, up
const HEAD = 1.9;                          // m: under what is as high as that you pass
export const GAZE = -0.35;                 // radians: eyes on the sand a few steps ahead
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A way turned by some angle, and as much shorter as that leaves of it. */
const along = (x, z, turn) => { const c = Math.cos(turn), s = Math.sin(turn); return [c * (x * c - z * s), c * (x * s + z * c)]; };

export function makeWalker(start) {
  const you = {
    ...start, pitch: -0.02,
    vx: 0, vz: 0, pace: 0,       // velocity, speed
    stride: 0,                   // phase of the gait: a foot lands at every multiple of π
    depth: 0, awash: 0,          // m of water where you stand; and how deep it gets there with the highest waves
    aloft: false, stone: false,  // on boards, over sand or sea, or on rock
    eye: null, bob: [0, 0],
    kneel: 0, lean: 0,           // m, how far down to the sand, and forward
    sat: 0, quiet: 0,            // how far you have sat down, and how used to you all that lives here is, 0..1
    held: 0,                     // for how long you have been trying to go where it is too deep, s
    stood: null,                 // where you last stood on the ground, and not in deep water
  };
  const footfalls = [];          // [{ x, z, at, depth, force }], newest first
  /** How deep still water is over the ground at an offset, which is so high; and how deep it gets with the highest waves. */
  const under = (height) => shared.uTide.value - height, most = (x, z, height) => under(height) + water.crest(x, z, under(height));

  /**
   * What becomes of a way (dx, dz) through deep water: the nearer it reaches to your shoulders, the less of what leads deeper
   * into it remains, while along its edge and back you may go. And it lifts you, and carries you back, if it rises around you.
   */
  function waded(dx, dz, height, gx, gz, floor, dt) {
    const was = most(0, 0, height), far = Math.hypot(dx, dz);
    let held = false;
    if (you.aloft) {                      // from a jetty you do not step into it either, but along its edge
      const dry = (x, z) => floor(x, z) > -Infinity || most(x, z, land.at(x, z)[0]) < DEEP;
      if (far < 1e-6 || dry(dx, dz)) return [dx, dz, held];
      for (const turn of [0.3, -0.3, 0.7, -0.7, 1.2, -1.2]) {
        const [x, z] = along(dx, dz, turn);
        if (dry(x, z)) return [x, z, Math.abs(turn) > 1];
      }
      return [0, 0, true];
    }
    if (was > DEEP) {
      const steep = Math.hypot(gx, gz) || 1, back = 0.5 * Math.min(1, (was - DEEP) / 0.08) * dt / steep;
      dx += gx * back;
      dz += gz * back;
    }
    const [to, ...slope] = land.at(dx, dz), deep = most(dx, dz, to);
    if (deep > DEEP - HEAVY && deep > was) {
      const steep = Math.hypot(...slope) || 1, [nx, nz] = slope.map((g) => -g / steep), into = Math.max(0, dx * nx + dz * nz);
      const s = Math.min(1, (deep - DEEP + HEAVY) / HEAVY), stops = s * s * (3 - 2 * s) * into;
      held = s > 0.7 && into > 0.5 * far;
      dx -= stops * nx;
      dz -= stops * nz;
      if (s === 1 && most(dx, dz, land.at(dx, dz)[0]) > Math.max(DEEP + 0.01, was)) dx = dz = 0;
    }
    return [dx, dz, held];
  }

  /**
   * Advances by dt, observing the land at the new place. `solid` is what stands in the way,
   * boards(x, z) tells how high they lie over an offset. Returns true when a foot lands.
   */
  function step(wish, dt, t, tide, solid, boards) {
    const feet = you.eye === null ? Infinity : you.eye - EYE;
    const floor = (x, z) => { const high = boards(x, z); return high > feet + HEAD ? -Infinity : high; };
    you.yaw += wish.turn;
    you.pitch = Math.max(-1.45, Math.min(1.45, you.pitch + wish.tilt));

    // wish in the frame of the view → over the ground
    const s = Math.sin(you.yaw), c = Math.cos(you.yaw);
    let dx = wish.aside * c - wish.ahead * s, dz = -wish.aside * s - wish.ahead * c;
    const [height, gx, gz] = land.at(0, 0);
    const grade = gx * dx + gz * dz;
    const wet = Math.min(1, you.depth / 0.7), run = RUN + (WALK - RUN) * wet * wet * (3 - 2 * wet); // nobody runs through deep water
    const speed = (wish.run ? run : wish.stroll ? STROLL : WALK) / (1 + 1.4 * Math.max(0, grade)) / (1 + 1.6 * Math.min(DEEP, you.depth) ** 2);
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
    const high = (x, z) => floor(x, z) > feet + STEP;
    if (high(dx, dz) && (you.aloft || floor(0, 0) === -Infinity)) { // too high to step up to: along its edge, then
      const turn = [0.5, -0.5, 1, -1, 1.4, -1.4].find((a) => !high(...along(dx, dz, a)));
      if (turn) [dx, dz] = along(dx, dz, turn);
      else dx = dz = you.vx = you.vz = 0;
    }
    let held;
    [dx, dz, held] = waded(dx, dz, height, gx, gz, floor, dt);
    you.held = held && (wish.ahead || wish.aside) ? you.held + dt : 0;
    const board = floor(dx, dz), on = board > feet + STEP ? -Infinity : board;
    you.x += dx;
    you.z += dz;
    landWaves.observe(you.x, you.z, t);
    water.observe(you.x, you.z, t, tide);

    const [ground] = land.at(0, 0), [level] = water.at(0, 0, ground), rock = land.rock(0, 0);
    const stand = Math.max(rock?.tread ?? ground, level - DEEP, on) + EYE;
    you.aloft = on > ground;
    you.stone = Boolean(rock?.stone) && !you.aloft;
    you.depth = you.aloft ? 0 : Math.max(0, level - ground);
    const rest = water.rests(you.x, you.z)[0] - ground;
    you.awash = you.aloft ? 0 : Math.max(0, rest + water.crest(0, 0, rest));
    if (!you.aloft && you.depth < 1) you.stood = { x: you.x, z: you.z };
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

const MIDDLE = [0, 1250];         // m, of the island
/** Where you begin: there, or, if the sea has it by now, on the nearest sand; and if there is none (once this shore went on forever), on that of the island. */
export function ashore(at) {
  const high = ({ x, z }) => land.survey(x, z)[0];
  if (high(at) > 0.3 - DEEP) return at;
  for (let r = 2; r < 160; r += 2) for (let n = 0; n < 24; n++) {
    const there = { ...at, x: at.x + r * Math.cos(TAU * n / 24), z: at.z + r * Math.sin(TAU * n / 24) };
    if (high(there) > -0.1) return there;
  }
  for (let s = 0; s < 1; s += 0.002) {
    const there = { ...at, x: at.x + (MIDDLE[0] - at.x) * s, z: at.z + (MIDDLE[1] - at.z) * s };
    if (high(there) > 0.3) return there;
  }
  return at;
}
