import { water } from './water.js';
import { land } from './world.js';

// A sea organ: pipes that stand in the shallows and are open below. A wave that rises in one pushes the air
// out through the slit at its mouth, and that makes the pipe above it speak. Nobody else plays it.

const SOUND = 343, A = 55;         // m/s; Hz, the pitch of ratio 1 (see sound.js)
export const MOUTH = 0.78;         // m over the sand where the row begins: how high their mouths are

/**
 * From the shore outwards. `long`: half as long as the wave of its note, for that is what a pipe open at both ends
 * holds. `wide`: its radius, `round`: that of the chamber the water rises in, `x`: how far out it stands, m.
 */
export const PIPES = [];
for (const ratio of [9, 15 / 2, 6, 5, 9 / 2, 15 / 4, 3, 5 / 2, 2, 3 / 2]) {
  const long = SOUND / (2 * A * ratio), wide = 0.12 * (long / 1.56) ** 0.7, round = 0.03 + 1.1 * wide, before = PIPES.at(-1);
  PIPES.push({ ratio, long, wide, round, x: before ? before.x + before.round + round + 0.16 : 0.5 });
}

// Only a small hole lets the water in below, so it rises more slowly inside, and what the sea stands higher outside
// presses on the air. Organ builders measure their wind like that, in water: 60 mm of it are plenty.
const SLOW = 0.8;                  // s, how late the water inside is
const LEAST = 0.004, MOST = 0.055; // m: with less a pipe is silent, with more it is as loud as it gets

/**
 * Lets the water rise and fall in the pipes of an organ that lies at an offset from you, `dt` s after the last time.
 * Returns them, each with its `breath`, 0..1. `pipes`: what it returned then.
 */
export function breathe(pipes, { dx, dz, c, s }, dt) {
  return PIPES.map(({ ratio, x }, n) => {
    const at = { dx: dx + x * c, dz: dz + x * s }, ground = land.at(at.dx, at.dz)[0], [level] = water.at(at.dx, at.dz, ground), before = pipes?.[n].inside ?? level;
    const inside = before + (level - before) * (1 - Math.exp(-dt / SLOW)), wind = level - ground < 0.02 ? 0 : level - inside;
    return { ...at, ratio, inside, breath: Math.min(1, Math.max(0, (wind - LEAST) / (MOST - LEAST))) };
  });
}
