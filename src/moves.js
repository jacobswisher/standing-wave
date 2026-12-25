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
/** Coins and the like face you and rock, the rest turns slowly. */
export function turn(mesh, seconds) {
  if (mesh.flat) mesh.rotation.set(-0.2, 0.6 * Math.sin(0.8 * seconds) - Math.PI / 2, 0);
  else mesh.rotation.set(-0.2, 0.55 * seconds + 0.5, 0.35);
}
