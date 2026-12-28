import { calm } from './walker.js';

// Things your body does over some seconds, written as generators: each frame sends in its dt.

export const mix = (a, b, s) => a + (b - a) * s;

/** Goes on for some seconds; `each` gets the share done, 0..1, and dt. */
export function* over(seconds, each = () => {}) {
  for (let passed = 0; passed < seconds;) {
    const dt = yield;
    passed += dt;
    const s = Math.min(1, passed / seconds);
    each(s * s * (3 - 2 * s), dt);
  }
}

/** An angle, the short way round. */
export const around = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

/**
 * Walks to a `thing` { x, z, h }, eyes on it, until it is `near` metres away. `will()`: what you want to do in this frame, which
 * that changes; `stop()`: whether you would rather do something else. Tells whether you have arrived.
 */
export function* approach(you, thing, near, will, stop) {
  const away = () => Math.hypot(thing.x - you.x, thing.z - you.z);
  for (let left = 2 + away(), dt = 0; away() > near; left -= dt) {
    if (left < 0 || stop()) return false;
    if (calm) return true;       // it comes to you
    const wish = will(), ease = 1 - Math.exp(-6 * dt);
    wish.turn += ease * around(Math.atan2(you.x - thing.x, you.z - thing.z) - you.yaw);
    wish.tilt += 0.7 * ease * (-Math.atan2(you.eye - thing.h, away()) - you.pitch);
    wish.ahead = Math.min(1, 0.2 + 1.2 * (away() - near));
    dt = yield;
  }
  return true;
}

/** Tilts your head to an angle, leaving room for you to look about meanwhile. */
export function tilting(you, angle) {
  const by = calm ? 0 : angle - you.pitch;
  let done = 0;
  return (s) => { you.pitch += by * (s - done); done = s; };
}

const HELD = 0.45; // m, from your eye to what you hold up

/** Where a thing held up is, seen from your eye. */
export const inHand = [0, 0.012, -HELD];
/** How much a thing must grow to be seen well there: small ones more. */
export const handSize = (mesh) => 0.27 * HELD / mesh.reach * (mesh.reach / 0.025) ** 0.25;
/**
 * Coins and the like face you and rock, a compass lies on your palm, what lay about on the sand shows you its upper side, and
 * the rest nods and turns, slowest when you see its side.
 */
export function turn(mesh, seconds) {
  const angle = 0.55 * (seconds - 2.3);
  if (mesh.front !== undefined) {
    const flat = mesh.span.y < 0.55 * Math.max(mesh.span.x, mesh.span.z);
    mesh.rotation.set(flat ? 1.15 + 0.3 * Math.cos(0.8 * seconds) : 0.42, 0.45 * seconds + mesh.front, 0);
    return;
  }
  if (mesh.children.length) mesh.rotation.set(0.08 * Math.sin(0.9 * seconds) - 0.95, 0.16 * Math.sin(0.6 * seconds) - Math.PI / 2, 0);
  else if (mesh.flat) mesh.rotation.set(-0.2, 0.6 * Math.sin(0.8 * seconds) - Math.PI / 2, 0);
  else mesh.rotation.set(0.16 - 0.4 * Math.cos(0.42 * seconds), angle - 0.36 * Math.sin(2 * angle), 0.35);
}
