import { scatter, TAU } from './psi.js';
import { water } from './water.js';
import { land, shared } from './world.js';

// A stone thrown low over the water. Where it touches, the water pushes back, the harder the faster it comes. A flat
// one that spins is lifted by that as by a ski, again and again, and loses a little speed each time; a round one only
// bounces if it comes in very low. Once it is too slow the water no longer carries it.

const G = 9.81, TICK = 0.004;    // m/s²; s
const DRAG = 0.0045;             // of the air, 1/m
const LOW = [0.17, 0.56];        // radians, how steeply it may come down and still bounce: a ball, and a flat stone
const SLOWEST = 2.5;             // m/s
const SHOAL = 0.012;             // m, less water than that is only wet sand

/** How flat a stone is whose shape is so many times as thick as it was drawn, 0..1. */
export const flatness = (thick) => Math.min(1, Math.max(0, (1.4 - thick) / 0.9));

/** How far it is to water that carries a stone, m, if you go that way (a yaw). */
export function shore(way) {
  const ux = -Math.sin(way), uz = -Math.cos(way), wet = (r) => shared.uTide.value - land.at(r * ux, r * uz)[0] > 0.05;
  for (let r = 2.5; r < 34; r += 0.5) if (wet(r) && wet(r + 1.5)) return r;
  return Infinity;
}

/** How far up to throw it, radians, and from what height, so that it comes down on water that way, as flat as it can. */
export function loft(way, speed, high) {
  const near = shore(way), level = shared.uTide.value;
  if (near === Infinity) return 0.2;
  const fall = G * near ** 2 / (2 * speed ** 2), root = near ** 2 + 4 * fall * (high - level - fall);
  return Math.min(0.5, Math.max(-0.02, Math.atan((near - Math.sqrt(Math.max(0, root))) / (2 * fall)) + 0.03));
}

/** One on its way, from a place in the world, going `way` (a yaw) and `up` (radians) so fast. */
export function fling({ x, y, z, way, up, speed, flat, seed = 0 }) {
  let vy = speed * Math.sin(up), v = speed * Math.cos(up), dice = seed;
  const chance = () => scatter(dice++ * 1.618 + 0.3);
  let spin = 1 - 0.5 * chance();   // no two throws are the same

  const stone = {
    x, y, z,
    touches: 0,                  // how often the water has thrown it back
    over: false,                 // it has sunk, or lies on the sand
    lies: false,                 // the latter
    why: '',                     // why it sank: 'slow', or 'wobbly', or came down too 'steep'ly, or on a 'wave', or is too 'round'
    /** Moves it on. `solid`: what stands in the way, as offsets from you. Returns what happened: [{ kind, x, z, force }]. */
    step(dt, you, solid = []) {
      const events = [];
      const tell = (kind, force) => events.push({ kind, x: stone.x, z: stone.z, force });
      const surface = (dx, dz) => { const ground = land.at(dx, dz)[0], [level] = water.at(dx, dz, ground); return [Math.max(ground, level), level - ground]; };
      for (let left = dt; left > 1e-6 && !stone.over; left -= TICK) {
        const tick = Math.min(TICK, left);
        vy -= G * tick;
        v -= DRAG * v * v * tick;
        stone.x -= v * Math.sin(way) * tick;
        stone.z -= v * Math.cos(way) * tick;
        stone.y += vy * tick;
        const dx = stone.x - you.x, dz = stone.z - you.z;
        for (const { dx: sx, dz: sz, girth = 0.45 } of solid) {
          const ox = sx - dx, oz = sz - dz;
          if (stone.y > you.eye + 1 || Math.hypot(ox, oz) > 0.5 * girth || ox * Math.sin(way) + oz * Math.cos(way) > 0) continue;
          way = 2 * Math.atan2(ox, oz) - way + TAU / 2;   // as from a mirror
          v *= 0.3;
          spin = 0;
          tell('knock', 1);
        }
        const [level, depth] = surface(dx, dz);
        if (stone.y > level || vy > 0) continue;

        // it touches: how fast along the surface, and into it, which may slope
        const ux = -Math.sin(way), uz = -Math.cos(way), slope = (surface(dx + 0.12 * ux, dz + 0.12 * uz)[0] - surface(dx - 0.12 * ux, dz - 0.12 * uz)[0]) / 0.24;
        const c = 1 / Math.hypot(1, slope), into = (v * slope - vy) * c, along = (v + vy * slope) * c, angle = Math.atan2(into, along);
        let out, on;
        stone.y = level;
        if (depth > SHOAL) {
          const most = (spin) => LOW[0] + (LOW[1] - LOW[0]) * flat * spin;
          if (along < SLOWEST || angle > most(spin)) {
            stone.over = true;
            stone.why = along < SLOWEST ? 'slow' : slope > 0.09 ? 'wave' : angle < most(1) ? 'wobbly' : flat > 0.5 ? 'steep' : 'round';
            tell('sink', Math.min(1.5, 0.35 + 0.1 * into));
            break;
          }
          on = along * (0.64 + 0.34 * spin - 0.13 * (1 - flat) - 0.06 * chance() - 0.3 * angle * angle) - 0.08;
          out = Math.min(0.24 * along, (0.44 + 0.16 * chance()) * into + 0.055 * flat * along);
          spin *= 0.985 - 0.12 * angle;
          way += 0.09 / along + 0.02 * (chance() - 0.5);  // it spins, and so it bears to the left, the more the slower it is
          stone.touches++;
          tell('touch', Math.min(1, 0.25 + 0.09 * into + 0.02 * along));
        } else {
          on = along * (depth > -0.12 ? 0.62 : 0.45);     // wet sand is hard and smooth
          out = 0.3 * into;
          tell('thud', Math.min(1, 0.1 * into + 0.03 * along));
          if (on < 1.1) { stone.over = stone.lies = true; break; }
        }
        v = (on - out * slope) * c;
        vy = (out + on * slope) * c;
        stone.y += 1e-4;
      }
      return events;
    },
  };
  return stone;
}
