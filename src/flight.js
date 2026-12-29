import { re, scatter, TAU } from './psi.js';
import { TOP, WIND } from './world.js';

// How a kite flies: wind pushes it and lifts it the way its nose points, its weight pulls it down, and a string only ever
// pulls. Out of these three it finds its place in the sky by itself, climbs in a gust and sinks in a lull. Led by hand it
// goes where you want it, as far as the wind can carry it there.

export const LINE = 30;          // m of string
export const KNOTS = 24;         // along its tail
const TAIL = 7.2;                // m
const LIFT = 1.32, DRAG = 0.68;  // of each kilogram of it, times the square of the wind: m/s² for 1 m/s
const G = 9.81, STEP = 1 / 120;  // m/s²; s
export const REST = 0.12;        // m, how high its middle is when it lies in the sand
export const BREEZE = 6.3;       // m/s, a good wind
const FOOT = 1.44;               // m, from its middle to where the tail hangs

const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
const around = (a) => ((a % TAU) + 1.5 * TAU) % TAU - TAU / 2;

/** The wind, `high` metres over the ground, as [speed, heading]. `gust`: −1..1, `mist`, `gloom` and `fair`: 0..1. */
export const windAt = (high, gust, { mist = 0, gloom = 0, fair = 0 } = {}) =>
  [BREEZE * (0.58 + 0.42 * Math.min(1, high / 11)) * (1 + 0.24 * gust) * (1 - 0.86 * mist) * (1 + 0.2 * gloom) * (1 + 0.32 * fair), WIND + 0.16 * gust];

/** A kite in the air at the end of its string, which is held at `hand`, with the ground `ground(x, z)` below it. */
export function launch(hand, own = 0) {
  const c = Math.cos(WIND), s = Math.sin(WIND), low = Math.cos(0.95), high = Math.sin(0.95);
  const x = hand.x + LINE * low * c, y = hand.y + LINE * high, z = hand.z + LINE * low * s;
  const kite = {
    x, y, z, vx: 0, vy: 0, vz: 0,
    own, lean: 0,                // the angle of its nose from straight up, to the right as you see it from below
    pull: 0,                     // on the string, as a multiple of its weight
    tight: 1,                    // how much of the string there is between you and it
    lies: 0,                     // in the sand, 0..1
    way: [c * low, high, s * low], nose: [-high * c, low, -high * s], // both 1 long: along the string, and which way it flies
    tail: Array.from({ length: KNOTS }, (_, n) => [x + n * TAIL / KNOTS * c, y - FOOT - n * TAIL / KNOTS, z + n * TAIL / KNOTS * s]),
  };
  return kite;
}

/**
 * Moves it on. `wind(high)` tells how it blows there, `ground(x, z)` how high the land or the sea is, and `goal`, if you lead
 * it, to which place in the sky.
 */
export function fly(kite, hand, before, wind, ground, goal, dt, t) {
  const many = Math.max(1, Math.ceil(dt / STEP)), h = dt / many, floor = ground(kite.x, kite.z) + REST;
  const [speed, heading] = wind(kite.y - floor), wx = speed * Math.cos(heading), wz = speed * Math.sin(heading);
  // left alone it sways: two waves in how it leans
  const idle = re(0.24, TAU * t / 7.3 + kite.own) + re(0.13, TAU * t / 3.7 + 2.3 * kite.own);
  const ux = (hand.x - before.x) / dt, uy = (hand.y - before.y) / dt, uz = (hand.z - before.z) / dt;
  let pull = 0;
  for (let n = 1; n <= many; n++) {
    const hx = before.x + (hand.x - before.x) * n / many, hy = before.y + (hand.y - before.y) * n / many, hz = before.z + (hand.z - before.z) * n / many;
    let rx = kite.x - hx, ry = kite.y - hy, rz = kite.z - hz;
    const far = Math.hypot(rx, ry, rz) || 1;
    rx /= far; ry /= far; rz /= far;

    // what "up" is on the sphere that the string lets it fly on, and what is to the right of that
    let ex = -ry * rx, ey = 1 - ry * ry, ez = -ry * rz, e = Math.hypot(ex, ey, ez);
    if (e < 0.02) { ex = -Math.cos(WIND); ey = 0; ez = -Math.sin(WIND); e = 1; }
    ex /= e; ey /= e; ez /= e;
    const sx = ry * ez - rz * ey, sy = rz * ex - rx * ez, sz = rx * ey - ry * ex;

    // the wind it feels
    const ax = wx - kite.vx, ay = -kite.vy, az = wz - kite.vz, a = Math.hypot(ax, ay, az) || 1e-6;
    let want = idle, power = 1;
    if (goal) {
      const near = 11, slow = 5.5;
      const fx = near * (goal.x - kite.x) - slow * kite.vx - DRAG * a * ax, fy = near * (goal.y - kite.y) - slow * kite.vy - DRAG * a * ay + G;
      const fz = near * (goal.z - kite.z) - slow * kite.vz - DRAG * a * az;
      const up = fx * ex + fy * ey + fz * ez, right = fx * sx + fy * sy + fz * sz;
      want = Math.atan2(right, up);
      power = clamp(Math.hypot(up, right) / (LIFT * a * a), 0.12, 1.25);
    }
    kite.lean = around(kite.lean + clamp(9 * around(want - kite.lean), -7.5, 7.5) * h);
    const c = Math.cos(kite.lean), s = Math.sin(kite.lean);
    const nx = c * ex + s * sx, ny = c * ey + s * sy, nz = c * ez + s * sz;
    kite.way = [rx, ry, rz];
    kite.nose = [nx, ny, nz];

    // lift is square to that wind
    const along = (nx * ax + ny * ay + nz * az) / a;
    let lx = nx - along * ax / a, ly = ny - along * ay / a, lz = nz - along * az / a;
    const l = Math.hypot(lx, ly, lz) || 1, lift = LIFT * power * a * a / l, drag = DRAG * a;
    kite.vx += h * (lift * lx + drag * ax);
    kite.vy += h * (lift * ly + drag * ay - G);
    kite.vz += h * (lift * lz + drag * az);
    kite.x += h * kite.vx;
    kite.y += h * kite.vy;
    kite.z += h * kite.vz;

    rx = kite.x - hx; ry = kite.y - hy; rz = kite.z - hz;
    const now = Math.hypot(rx, ry, rz);
    if (now > LINE) {
      const back = LINE / now, out = ((kite.vx - ux) * rx + (kite.vy - uy) * ry + (kite.vz - uz) * rz) / now;
      kite.x = hx + rx * back; kite.y = hy + ry * back; kite.z = hz + rz * back;
      if (out > 0) {
        kite.vx -= out * rx / now; kite.vy -= out * ry / now; kite.vz -= out * rz / now;
        pull += out / h / G / many;
      }
    }
    if (kite.y < floor) {
      kite.y = floor;
      const slow = Math.exp(-3.5 * h);
      kite.vx *= slow; kite.vz *= slow; kite.vy = Math.max(0, kite.vy);
    }
  }
  kite.pull += (pull - kite.pull) * (1 - Math.exp(-6 * dt));
  kite.tight = Math.min(1, Math.hypot(kite.x - hand.x, kite.y - hand.y, kite.z - hand.z) / LINE);
  kite.lies += (Number(kite.y < floor + 0.3 && speed < 3.2) - kite.lies) * (1 - Math.exp(-3 * dt));
  trail(kite, [wx, wz], ground, dt);
}

/** Its tail goes where the kite has been, while wind and weight pull at it. */
function trail({ x, y, z, nose, tail, lies }, [wx, wz], ground, dt) {
  const apart = TAIL / KNOTS, flat = FOOT * (1 - lies);
  tail[0] = [x - flat * nose[0], y - flat * nose[1], z - flat * nose[2]];
  for (let n = 1; n < KNOTS; n++) {
    const one = tail[n], [px, py, pz] = tail[n - 1];
    let dx = one[0] + 0.5 * wx * dt - px, dy = one[1] - 2.6 * dt - py, dz = one[2] + 0.5 * wz * dt - pz;
    const far = Math.hypot(dx, dy, dz) || 1;
    one[0] = px + dx * apart / far;
    one[1] = py + dy * apart / far;
    one[2] = pz + dz * apart / far;
    if (one[1] > TOP && one[1] > y - 40) continue;
    const low = ground(one[0], one[2]) + 0.02;
    if (one[1] < y - 40 || one[1] < low) one[1] = low;
  }
}

/** A number of its own for whatever has a key like "3,-2". */
export const ownOf = (key) => key.split(',').reduce((sum, part, n) => sum + scatter(Number(part) * (3.7 + n) + 5 * n), 0) % 1;
