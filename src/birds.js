import { Vector3 } from 'three';
import { makeFeathers } from './feathers.js';
import { hours } from './hours.js';
import { slide } from './places.js';
import { scatter, TAU } from './psi.js';
import { topOf } from './trees.js';
import { water } from './water.js';
import { weather } from './weather.js';
import { land, shared, sunlit, WIND } from './world.js';

// Birds. Gulls circle over the shore, and sit on whatever stands there until you come too close. A flock of
// sanderlings runs along the edge of the water, down after each wave and up again before the next. All of them get
// used to whoever sits still, and one of the gulls comes to see whether there is something to eat.

const GULLS = 6, FLOCK = 9;
const G = 9.81;

// Where gulls like to sit on what stands about, in its own frame (see STANDING in forms.js), m.
export const PERCHES = {
  wreck: [[-0.15, 6.24, 1.39], [7.1, 2.86, 0.4], [-5.21, 2.8, -1.37]], jetty: [[2.92, 0.78, -0.96], [12.52, 0.7, -0.94], [19.8, 0.78, 1], [24.53, 0.63, 0.96]],
  boat: [[2.32, 0.58, 0.16], [-2.06, 0.64, -0.36]], buoy: [[0, 2.72, 0]], lighthouse: [[0, 15.76, 0], [0, 12.41, 1.76]],
  organ: [[4.53, 2.93, -0.03], [0.14, 1.11, 0.01]], bones: [[0.1, 2.13, 0.74], [2.7, 0.37, 0]],
  stones: [[-7.388, 2.38, -1.29], [7.017, 2.08, -2.92], [0.862, 1.69, 7.752]], columns: [[-1.98, 3.32, 0.38], [-2.63, 3.08, 0], [0.66, 1.74, -0.38]],
  heaps: [[-3, 1.17, -0.12], [3.15, 1.09, -0.06]], den: [[0.4, 1.07, 0]], mill: [[0, 9.38, 0], [-0.6, 9.11, 0]], door: [[0.2, 2.2, 0], [-0.3, 2.2, 0]],
  refuge: [[-0.9, 5.78, 0], [-0.9, 5.31, 0.8], [-0.9, 5.31, -0.8]],
};

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const mix = (a, b, s) => a + (b - a) * s;
const soft = (s) => s * s * (3 - 2 * s);
/** The larger of the two, with a bend `w` wide where they cross instead of a corner. */
const above = (a, b, w) => (a + b + Math.hypot(a - b, w)) / 2;
const around = (a) => ((a % TAU) + 1.5 * TAU) % TAU - TAU / 2;

/**
 * The plane that the shadow of something falls on, which is over an offset from you, and how dark the
 * middle of it gets if the thing is `thick` metres across: the sun is a disc, not a point. And whether that plane is rock.
 * `here`: land.at() there.
 */
export function fall(x, y, z, thick, here = land.at(x, z)) {
  const [lx, ly, lz] = shared.uLamp.value, most = 114 * thick; // m along the light, after which nothing is left of it
  let [h, gx, gz] = here, qx = x, qz = z, far = 0;
  for (let n = 0; n < 6; n++) { // it goes on to where the light would meet the ground if that went on as it is here
    const next = Math.min(most, Math.max(0, y - h + gx * (qx - x) + gz * (qz - z)) / Math.max(0.05, ly - gx * lx - gz * lz));
    if (n && Math.abs(next - far) < 0.02 + 0.01 * far) break;
    far = next;
    qx = x - lx * far;
    qz = z - lz * far;
    [h, gx, gz] = land.at(qx, qz);
    if (far === most && y - ly * far > h) return [0, 0, 0, 0];
  }
  const met = Math.abs(y - ly * far - h) < 0.1 + 0.02 * far && h > water.at(qx, qz, h)[0] - 0.02;
  return [h - gx * qx - gz * qz, gx, gz, met ? soft(clamp(1.9 / (1 + (0.0093 * far / thick) ** 2) - 0.9, 0, 1)) : 0, Boolean(land.rock(qx, qz))];
}

/** Moves a flying bird to where it is next: it looks where it goes, and leans into its turns. */
function glide(bird, x, y, z, dt, brake = 0) {
  const vx = (x - bird.x) / dt, vy = (y - bird.y) / dt, vz = (z - bird.z) / dt, speed = Math.hypot(vx, vz), ease = 1 - Math.exp(-8 * dt);
  const turn = speed > 0.4 ? around(Math.atan2(vz, vx) - bird.way) * ease : 0;
  bird.way += turn;
  bird.roll += (clamp(1.1 * Math.atan(turn / dt * speed / G), -1.15, 1.15) - bird.roll) * ease;
  bird.pitch += (clamp(0.7 * Math.atan2(vy, Math.max(2, speed)) + brake, -0.5, 0.8) - bird.pitch) * ease;
  Object.assign(bird, { x, y, z, vx, vz, climb: vy });
}

const bird = (n) => ({
  n, own: TAU * scatter(n * 7.3 + 2), x: 0, y: 0, z: 0, way: 0, roll: 0, pitch: 0, climb: 0,
  vx: 0, vz: 0, phase: 0, swing: 0, sun: 1,
});

export function makeBirds() {
  const gulls = Array.from({ length: GULLS }, (_, n) => ({ ...bird(n), mode: 'air', until: 0, wet: 0, call: 4 + 5 * n, look: 0, drift: [0, 0], lift: 0, perch: null }));
  const flock = { mode: 'away', next: 0, fled: 0, birds: Array.from({ length: FLOCK }, (_, n) => ({ ...bird(n + 20), air: false, trip: null })) };
  const many = makeFeathers('gull', GULLS), small = makeFeathers('sanderling', FLOCK), at = new Vector3();
  let you, near, trees, washed = [], now = 0, dice = 0, begun = false, visits = 0;

  const chance = () => scatter(dice++ * 1.618 + 0.7);
  const call = (kind, { x, y, z }) => birds.calls.push({ kind, dx: x - you.x, dz: z - you.z, away: Math.hypot(x - you.x, y - you.eye, z - you.z) });
  const away = ({ x, z }) => Math.hypot(x - you.x, z - you.z);

  // Gulls. In the air a gull is the tip of three turning pointers, one on top of the other.
  const RINGS = [[26, 0.3], [9, -0.42], [4, 0.7]];
  const circling = ({ n, own, cx, cz }, t) => RINGS.reduce(([x, z], [r, w], k) => {
    const a = (n % 2 ? 1 : -1) * w * t + own * (1 + 1.7 * k);
    return [x + r * Math.cos(a), z + r * Math.sin(a)];
  }, [cx, cz]);

  /** The middle of a gull's circles comes along with you, but keeps to the shore. */
  function follow(gull, dt) {
    if (gull.mode === 'sat') gull.drift = [0, 0];
    if (gull.mode === 'air' && !(gull.look > now)) {
      gull.look = now + 3 + chance();
      let best = Infinity;
      for (let k = 0; k < 9; k++) {
        const a = gull.own + k * TAU / 9, r = 16 + 5 * (gull.n % 4), x = you.x + r * Math.cos(a), z = you.z + r * Math.sin(a);
        const cost = Math.abs(land.survey(x, z)[0] + 0.3) + 0.02 * Math.hypot(x - (gull.cx ?? x), z - (gull.cz ?? z));
        if (cost < best) { best = cost; gull.to = [x, z]; }
      }
      gull.cx ??= gull.to[0];
      gull.cz ??= gull.to[1];
    }
    const dx = gull.to[0] - gull.cx, dz = gull.to[1] - gull.cz, pull = Math.min(0.4, 4.5 / Math.max(1, Math.hypot(dx, dz))), ease = Math.min(1, 0.7 * dt);
    if (gull.mode === 'air') gull.drift = gull.drift.map((v, k) => v + ((k ? dz : dx) * pull - v) * ease); // on its way down or up it keeps its course
    gull.cx += gull.drift[0] * dt;
    gull.cz += gull.drift[1] * dt;
  }

  /** How high it must be to pass over what it is about to come to. */
  function clear(gull) {
    const [x, z] = circling(gull, now);
    let least = land.at(x - you.x, z - you.z)[0] + 8;
    for (let ahead = 0; ahead < 5; ahead += 0.5) {
      const [x, z] = circling(gull, now + ahead), dx = x - you.x, dz = z - you.z;
      for (const tree of trees) {
        if (tree.away > 75) break;
        if (Math.hypot(tree.dx - dx, tree.dz - dz) < tree.reach + 2.5) least = Math.max(least, tree.height + tree.rise + tree.reach + 1.5);
      }
      for (const place of near) if (place.kind === 'lighthouse' && Math.hypot(place.dx - dx, place.dz - dz) < 6) least = Math.max(least, place.height + 18);
    }
    return least;
  }

  /** How high it circles. It looks ahead a few times a second. */
  function height(gull) {
    if (!(gull.looked > now)) { gull.least = clear(gull); gull.looked = now + 0.2 + 0.1 * chance(); }
    return Math.max(gull.least, 15 + (gull.n % 3) + 2.4 * Math.cos(0.17 * now + gull.own) + 1.1 * Math.cos(0.43 * now + 2 * gull.own));
  }

  /** Where a gull is, or `later`, that has gone a share `s` of the way from its circles down to a place to sit. */
  function between({ s, lasts, high, drift, push, turned, ...gull }, spot, later = 0) {
    const [cx, cz] = circling(gull, now + later), low = soft(s), mid = 4 * s * (1 - s);
    const far = lasts * (1 - s) ** 2 / (1.04 - s) * s ** 3 * soft(Math.min(1, turned / 2));
    const at = [mix(cx + later * drift[0], spot[0], low), mix(high, spot[1], soft(Math.min(1, 1.12 * s))), mix(cz + later * drift[1], spot[2], low)]
      .map((v, k) => v + far * push[k]);
    at[1] = above(at[1], land.at(at[0] - you.x, at[2] - you.z)[0] + 0.7 * mid, 1.2 * mid);
    return at;
  }

  /** Takes a gull further down to its place, or up from there. */
  function onward(trip, dt) {
    trip.rate += ((trip.mode === 'down' ? 1 : -1) - trip.rate) * (1 - Math.exp(-2 * dt));
    trip.turned += dt;
    trip.s = clamp(trip.s + trip.rate * dt / trip.lasts, 0, 1);
  }

  /** How far it will keep from trees and towers on this trip, m. */
  function room(gull, spot) {
    const trip = { ...gull }, dt = 0.2, towers = near.filter(({ kind }) => kind === 'lighthouse');
    let least = 9;
    for (let later = dt; later < 2 * trip.lasts && trip.s !== (trip.mode === 'down' ? 1 : 0); later += dt) {
      onward(trip, dt);
      const [x, y, z] = between(trip, spot, later), dx = x - you.x, dz = z - you.z;
      for (const tree of trees) if (tree !== gull.perch.tree) least = Math.min(least, Math.hypot(tree.dx - dx, tree.height + tree.rise - y, tree.dz - dz) - tree.reach);
      for (const tower of towers) if (y < tower.height + 16 && Math.hypot(x - spot[0], z - spot[2]) > 1.6) least = Math.min(least, Math.hypot(tower.dx - dx, tower.dz - dz) - 1.5);
    }
    return least;
  }

  /** Sends it up and away, roughly in the direction `from`, whichever way there is room. Tells how much. */
  function rise(gull, from) {
    const { last } = gull.perch;
    let most = -Infinity, push;
    gull.mode = 'up';
    for (let n = 0; n < 16 && most < 0.7; n++) {
      const a = from + (0.4 + 0.2 * n) * (n % 2 ? 1 : -1) * chance();
      gull.push = [3.6 * Math.cos(a), 2.4 + 0.3 * n, 3.6 * Math.sin(a)];
      const free = room(gull, last);
      if (free > most) [most, push] = [free, gull.push];
    }
    gull.push = push;
    return most;
  }

  /** Where it sits, or would: in the world; null if that is not there any more. */
  function seat({ key, point, x, z, tree }) {
    if (tree) {
      const top = (trees.includes(tree) || washed.includes(tree)) && topOf(tree, now);
      return top && [top[0] + you.x, top[1], top[2] + you.z];
    }
    if (!key) return [x, land.at(x - you.x, z - you.z)[0], z];
    const place = near.find((one) => one.key === key);
    if (!place) return null;
    at.set(...point).applyMatrix4(place.mesh.matrixWorld);
    return [at.x + you.x, at.y, at.z + you.z];
  }

  /** A free place to sit that you are not too close to. */
  function choose(least) {
    const free = [];
    for (const { kind, key } of near) (PERCHES[kind] ?? []).forEach((point) => free.push({ key, point }));
    for (const tree of trees.concat(washed)) if (tree.away < 95 && topOf(tree, now)) free.push({ key: 'tree', tree });
    for (let k = 0; k < 5; k++) {      // or on the sand, just above the reach of the waves
      const a = TAU * chance(), r = least + 4 + 34 * chance();
      const spot = slide([you.x + r * Math.cos(a), you.z + r * Math.sin(a)], 0.36 + 0.3 * chance(), [0.01, 0.3], 14);
      if (spot) free.push(spot);
    }
    const good = free.map((perch) => ({ perch, spot: seat(perch) })).filter(({ spot }) => {
      const far = Math.hypot(spot[0] - you.x, spot[2] - you.z);
      return far > least && far < 95 && apart(spot);
    });
    const one = good[Math.floor(chance() * good.length)];
    return one && { ...one.perch, last: one.spot };
  }
  const apart = ([x, , z]) => gulls.every(({ perch }) => !perch || Math.hypot(perch.last[0] - x, perch.last[2] - z) > 1.2);

  /** Sends it down to sit there, if there is room on the way. Tells whether there is. */
  function descend(gull, perch) {
    const trip = { ...gull, mode: 'down', perch, s: 0, rate: 1, turned: 0, push: [0, 0, 0], lasts: 5.5 + Math.hypot(perch.last[0] - gull.x, perch.last[2] - gull.z) / 7.5 };
    const free = room(trip, perch.last) > 0.5;
    if (free) Object.assign(gull, trip);
    return free;
  }

  function settle(gull) {
    const perch = choose((hours.night > 0.5 ? 30 : 24) * (1 - 0.6 * you.quiet));
    gull.until = now + 4 + 8 * chance();
    if (perch) descend(gull, perch);
  }

  /** Whether one could stand there on the sand: dry, not too steep, with nothing about. */
  function stands(x, z) {
    const [h, gx, gz] = land.at(x - you.x, z - you.z);
    return h > shared.uTide.value + 0.22 && Math.hypot(gx, gz) < 0.35 && !near.some((place) => Math.hypot(place.dx + you.x - x, place.dz + you.z - z) < 5)
      && !trees.some((tree) => Math.hypot(tree.dx + you.x - x, tree.dz + you.z - z) < 1.5);
  }

  /** One of them comes down near whoever sits still, where they can see it. */
  function visit() {
    if (you.quiet < 0.55 || now < visits || hours.night > 0.5 || weather.rain > 0.3) return;
    visits = now + 5;
    if (gulls.some(({ mode, perch }) => mode !== 'air' && Math.hypot(perch.last[0] - you.x, perch.last[2] - you.z) < 12)) return;
    const [gull] = gulls.filter(({ mode }) => mode === 'air').sort((a, b) => away(a) - away(b));
    for (let k = 0; gull && k < 9; k++) {
      const a = you.yaw + 1.7 * (chance() - 0.5), r = 6 + 4 * chance(), x = you.x - r * Math.sin(a), z = you.z - r * Math.cos(a), last = [x, land.at(x - you.x, z - you.z)[0], z];
      if (stands(x, z) && apart(last) && descend(gull, { x, z, last })) return;
    }
  }

  /** On the sand it takes a few steps now and then: anywhere, or closer to somebody who sits still. */
  function stroll(gull, dt) {
    const { perch } = gull, far = away(gull), curious = you.quiet > 0.5 && far < 16;
    if (!(gull.next > now)) {
      gull.next = now + 2.5 + 6 * chance();
      const a = curious ? Math.atan2(you.z - perch.z, you.x - perch.x) + 1.5 * (chance() - 0.5) : TAU * chance();
      const r = curious ? Math.min(2, far - 2.7 - gull.own / 4) : 0.3 + chance(), x = perch.x + r * Math.cos(a), z = perch.z + r * Math.sin(a);
      gull.goes = Math.abs(r) > 0.2 && stands(x, z) ? [x, z] : null;
    }
    const [x, z] = gull.goes ?? [perch.x, perch.z], left = Math.hypot(x - perch.x, z - perch.z), aim = Math.atan2(z - perch.z, x - perch.x);
    if (left < 0.03) gull.goes = null;
    gull.speed = (gull.speed ?? 0) + ((gull.goes ? 0.36 * Math.max(0, Math.cos(aim - gull.way)) : 0) - (gull.speed ?? 0)) * Math.min(1, 6 * dt);
    perch.x += gull.speed * dt * Math.cos(gull.way);
    perch.z += gull.speed * dt * Math.sin(gull.way);
    gull.phase += TAU / 2 * gull.speed * dt / 0.15;
    gull.swing = 0.5 * Math.min(1, gull.speed / 0.25);
    // it looks at you with one eye, so it stands sideways
    return gull.goes ? aim : curious ? Math.atan2(you.z - perch.z, you.x - perch.x) + (gull.n % 2 ? 0.9 : -0.9) : null;
  }

  function leave(gull, startled) {
    Object.assign(gull, { s: 1, rate: -1, turned: 2, lasts: 6.5 + Math.hypot(gull.cx - gull.x, gull.cz - gull.z) / 12 });
    const free = rise(gull, startled ? Math.atan2(gull.z - you.z, gull.x - you.x) : gull.way);
    if (free < 0.5 && !startled) return Object.assign(gull, { mode: 'sat', until: now + 3 }); // it can wait
    gull.until = now + 25 + 50 * chance();
    if (away(gull) < 60) call('wings', gull);
    if (startled) { call('alarm', gull); gull.call = now + 6 + 8 * chance(); }
  }

  function sit(gull, dt) {
    gull.roll = gull.swing = 0;
    const goes = gull.perch.key ? null : stroll(gull, dt);
    const spot = seat(gull.perch), far = Math.hypot(gull.x - you.x, gull.y - you.eye, gull.z - you.z);
    if (spot) [gull.x, gull.y, gull.z] = gull.perch.last = spot;
    gull.pitch = 0.05 * Math.cos(0.8 * now + gull.own) - 0.03 - (goes === null ? 0 : 0.55 * Math.exp(9 * (Math.cos(0.9 * now + gull.own) - 1)));
    const want = goes ?? WIND + TAU / 2 + 0.7 * Math.cos(0.11 * now + 3 * gull.own) + 0.5 * Math.sin(5 * gull.own); // it faces the wind
    gull.way += around(want - gull.way) * Math.min(1, (goes === null ? 0.8 : 3.5) * dt);
    const startled = far < (gull.y - you.eye > 5 ? 8.5 : you.pace > 4.5 ? 19 : you.pace > 0.3 ? 11.5 : 8) * (1 - 0.76 * you.quiet);
    if (!spot || startled || far > 150 || (now > gull.until && hours.night < 0.5 && !weather.rain)) leave(gull, startled);
  }

  function sail(gull, dt) {
    if (gull.mode === 'air' && (now > gull.until || (weather.rain > 0.5 && now > gull.wet))) { settle(gull); gull.wet = now + 5; }
    gull.lift += (clamp(height(gull) - gull.high, gull.mode === 'air' ? -2.5 : 0, 4.5) - gull.lift) * Math.min(1, 2.5 * dt);
    gull.high += gull.lift * dt;
    let [x, z] = circling(gull, now), y = gull.high, brake = 0, work = 0;
    if (gull.mode !== 'air') {
      const down = gull.mode === 'down', spot = (down && seat(gull.perch)) || gull.perch.last;
      onward(gull, dt);
      gull.perch.last = spot;
      [x, y, z] = between(gull, spot);
      work = down ? soft(clamp((gull.s - 0.7) / 0.2, 0, 1)) : 0.3 + 0.7 * gull.s;
      brake = down ? 0.45 * work : 0;
      if (down && gull.s === 1) Object.assign(gull, { mode: 'sat', until: now + 35 + 80 * chance() });
      else if (!down && gull.s === 0) Object.assign(gull, { mode: 'air', perch: null });
      else if (down && Math.hypot(spot[0] - you.x, spot[2] - you.z) < 11 * (1 - 0.7 * you.quiet)) { gull.turned = 0; rise(gull, gull.way); } // you were there first
    }
    glide(gull, x, y, z, dt, brake);
    // it beats its wings now and then, or when it has to climb
    const want = clamp(Math.max(work, 1.6 * Math.cos(0.45 * now + 2 * gull.own) - 0.75, 0.55 * gull.climb), 0, 1);
    gull.swing += (0.58 * want - gull.swing) * Math.min(1, 3 * dt);
    gull.phase += TAU * (2.1 + 0.9 * want) * dt;
  }

  function stepGull(gull, dt) {
    follow(gull, dt);
    (gull.mode === 'sat' ? sit : sail)(gull, dt);
    if (now > gull.call && hours.night < 0.5 && weather.rain < 0.3) {
      gull.call = now + 6 + 22 * chance();
      if (away(gull) < 90) call(gull.mode === 'sat' ? 'long' : 'cry', gull);
    }
  }

  // Sanderlings.
  const shoreward = ({ x, z, slope: [gx, gz] }) => {
    const steep = Math.hypot(gx, gz) || 1;
    return { x, z, up: [gx / steep, gz / steep], along: [-gz / steep, gx / steep] };
  };

  /** Where along the water's edge they could go next; `from`: where they are, if they are there. */
  function edge(from) {
    const least = 19 * (1 - 0.7 * you.quiet);
    let best = null;
    for (let k = 0; k < 15; k++) {
      const a = (k % 2 ? 1 : -1) * 0.22 * k, r = least + 3 + 24 * chance(), yaw = you.yaw + a;
      const spot = slide([you.x - r * Math.sin(yaw), you.z - r * Math.cos(yaw)], shared.uTide.value + 0.08, [0.02, 0.2], 18);
      if (!spot || away(spot) < least || away(spot) > 65) continue;
      const [dx, dz] = [spot.x - you.x, spot.z - you.z];
      if (Math.hypot(dx - 4 * you.vx, dz - 4 * you.vz) < 15) continue; // you will be there by then
      if (trees.some((tree) => Math.hypot(tree.dx - dx, tree.dz - dz) < 2.5) || near.some((place) => Math.hypot(place.dx - dx, place.dz - dz) < 8)) continue;
      const cost = from ? Math.abs(Math.hypot(spot.x - from.x, spot.z - from.z) - 30) + Math.max(0, 30 - away(spot)) : Math.abs(away(spot) - 25) + 4 * Math.abs(a);
      if (!best || cost < best.cost) best = { ...spot, cost };
    }
    return best && shoreward(best);
  }

  const slot = ({ n }) => 0.62 * (n - 20 - (FLOCK - 1) / 2);

  /** They all take off, one after the other: to a spot at the water's edge, or away over the sea. */
  function launch(spot) {
    const old = flock.spot, sea = [0, 1].map((k) => -old.up[k] - (spot ?? old).up[k]), far = Math.hypot(...sea) || 1;
    const order = [...flock.birds].sort((a, b) => away(a) - away(b));
    order.forEach((one, k) => {
      const lane = slot(one) + 0.25 * Math.cos(5 * one.own), depth = 0.6 * Math.cos(3 * one.own);
      const [x, z] = spot ? [spot.x + spot.along[0] * lane + spot.up[0] * depth, spot.z + spot.along[1] * lane + spot.up[1] * depth]
        : [old.x - 90 * old.up[0] + 3 * lane, old.z - 90 * old.up[1] + 6 * depth];
      one.trip = { to: [x, spot ? land.survey(x, z)[0] : 7 + depth, z], since: now + 0.05 * k + 0.12 * chance(), sea: sea.map((c) => c / far) };
    });
    flock.mode = spot ? 'flying' : 'leaving';
    flock.since = now;
    flock.fled = 0;
    flock.spot = spot ?? old;
    if (away(order[0]) < 45) { call('twitter', order[0]); call('twitter', order[3]); }
  }

  function flit(one, dt) {
    const { trip } = one;
    if (!trip.from) {
      const { x, y, z, vx, climb, vz } = one;
      Object.assign(trip, { from: [x, y, z], speed: [vx, climb, vz], since: now - dt, lasts: 1.1 + Math.hypot(trip.to[0] - x, trip.to[2] - z) / 10 });
      one.air = true;
    }
    const s = Math.min(1, (now - trip.since) / trip.lasts), e = s - Math.sin(TAU * s) / TAU, arc = Math.sin(Math.PI * s), on = trip.lasts * s * (1 - s) ** 2;
    const { from: a, to: b, sea, speed } = trip, out = arc ** 2 * (Math.min(9, 0.25 * Math.hypot(b[0] - a[0], b[2] - a[2])) + 0.7 * Math.cos(6 * s + one.own));
    const x = mix(a[0], b[0], e) + sea[0] * out + speed[0] * on, z = mix(a[2], b[2], e) + sea[1] * out + speed[2] * on;
    const ground = land.at(x - you.x, z - you.z)[0], [level] = water.at(x - you.x, z - you.z, ground); // they come down on what is there
    const over = above(Math.max(ground, level - 0.03), shared.uTide.value, 0.5 * arc), lift = arc ** 1.5;
    const y = above(mix(a[1], b[1], soft(s)) + lift * (1.3 + 0.3 * Math.cos(one.own + 4 * s)) + speed[1] * on, over + 0.4 * lift, 0.8 * lift);
    glide(one, x, y, z, dt, 0.35 * soft(clamp((s - 0.85) / 0.1, 0, 1)));
    one.phase += TAU * 8.6 * dt;
    one.swing = 0.8;
    if (s === 1) Object.assign(one, { air: false, trip: null });
  }

  /** On its feet: up the sand before the wave, down after it, and a peck where the sand is still wet. */
  function run(one, dt, urge) {
    const { along, x, z } = flock.spot, dx = one.x - you.x, dz = one.z - you.z;
    const [h, gx, gz] = land.at(dx, dz), steep = Math.max(0.03, Math.hypot(gx, gz)), [level] = water.at(dx, dz, h);
    const climb = clamp(3 * (0.024 + 0.016 * Math.cos(0.9 * now + one.own) - (h - level)) / steep, -1.2, 2.2);
    const lane = slot(one) + 2.6 * Math.sin(0.09 * now) + 0.5 * Math.cos(0.31 * now + one.own), here = (one.x - x) * along[0] + (one.z - z) * along[1];
    const aside = clamp(1.4 * (lane - here), -0.5 - 1.9 * urge, 0.5 + 1.9 * urge), ease = 1 - Math.exp(-7 * dt);
    one.vx += (climb * gx / steep + aside * along[0] - one.vx) * ease;
    one.vz += (climb * gz / steep + aside * along[1] - one.vz) * ease;
    const speed = Math.hypot(one.vx, one.vz);
    one.x += one.vx * dt;
    one.z += one.vz * dt;
    one.y += (Math.max(h, level - 0.03) - one.y) * (1 - Math.exp(-30 * dt));
    const want = speed > 0.16 ? Math.atan2(one.vz, one.vx) : Math.atan2(-gz, -gx) + 0.8 * Math.cos(one.own);
    one.way += around(want - one.way) * (1 - Math.exp(-(speed > 0.16 ? 11 : 3) * dt));
    one.phase += TAU / 2 * speed * dt / (0.032 + 0.042 * speed);
    one.swing = Math.min(1, speed / 0.12) * Math.min(0.8, 0.22 + 0.45 * speed);
    const busy = Math.max(0, 1 - speed / 0.7) * (Math.cos(1.1 * now + 3 * one.own) > -0.35 ? 1 : 0);
    one.pitch += (-0.72 * busy * Math.exp(3 * (Math.cos(13 * now + 5 * one.own) - 1)) - 0.06 * Math.min(1, speed) - one.pitch) * Math.min(1, 25 * dt);
    one.roll = one.climb = 0;
  }

  function stepFlock(dt) {
    const { birds: all } = flock;
    if (flock.mode === 'away') {
      if (now < flock.next || hours.night > 0.4) return;
      flock.next = now + 2.5;
      const spot = flock.spot = edge(null) ?? flock.spot;
      if (!spot || away(spot) > 65) return;
      for (const one of all) { // they come in from the sea, unless they were there before you
        const [out, off] = begun ? [-50, 34] : [0, slot(one)], own = begun ? 3 : 0.3, fast = begun ? 9 : 0;
        Object.assign(one, { air: begun, trip: null, vx: fast * spot.up[0], vz: fast * spot.up[1], climb: 0 });
        one.x = spot.x + out * spot.up[0] + off * spot.along[0] + own * Math.cos(one.own);
        one.z = spot.z + out * spot.up[1] + off * spot.along[1] + own * Math.sin(one.own);
        one.y = begun ? 3.5 + Math.sin(3 * one.own) : land.survey(one.x, one.z)[0];
        one.way = Math.atan2(spot.up[1], spot.up[0]) + (begun ? 0 : TAU / 2);
      }
      if (begun) launch(spot);
      else flock.mode = 'feeding';
    }
    const { spot } = flock, shy = 1 - 0.7 * you.quiet, nearest = Math.min(...all.map(away)), urge = clamp((8.5 * shy - nearest) / (4 * shy), 0, 1);
    // at first they only run ahead of you, round the bends of the shore; and past somebody who sits still
    const drift = urge ? 2 * urge : you.quiet > 0.5 && flock.mode === 'feeding' && away(spot) < 50 ? -0.4 : 0;
    if (drift) {
      const off = (spot.x - you.x) * spot.along[0] + (spot.z - you.z) * spot.along[1], by = drift * dt * (drift > 0 ? Math.sign(off) || 1 : clamp(off, -1, 1));
      const here = slide([spot.x + by * spot.along[0], spot.z + by * spot.along[1]], shared.uTide.value + 0.08, [0, 1], 3);
      if (here) Object.assign(spot, shoreward(here));
    }
    flock.fled = urge ? flock.fled + urge * dt : Math.max(0, flock.fled - dt);
    for (const one of all) if (one.air || one.trip?.since < now) flit(one, dt); else run(one, dt, urge);
    if (flock.mode === 'leaving') {
      if (all.some(({ trip }) => !trip)) Object.assign(flock, { mode: 'away', next: now + 5 }); // out of sight
    } else if (flock.mode === 'flying') {
      if (all.every(({ trip }) => !trip)) Object.assign(flock, { mode: 'feeding', next: now + 3 });
      // you got there first, or came before the last of them was down
      else if (now > flock.since + 1.6 && (away(spot) < 9 * shy || all.some((one) => !one.trip && away(one) < 3.6 * shy))) launch(edge(spot));
    } else if (hours.night > 0.55 || nearest > 85) launch(null);
    else if (nearest < 3.6 * shy || flock.fled > 4 || (you.pace > 4.5 && nearest < 9.5)) launch(edge(spot));
    else if (now > flock.next && nearest < 30) {
      flock.next = now + 3 + 9 * chance();
      call('peep', all[Math.floor(chance() * FLOCK)]);
    }
  }

  /** Hands one to what draws it. */
  function show(flocks, one, rest, thick, hold) {
    const dx = one.x - you.x, dz = one.z - you.z;
    if (!(one.seen > now)) { one.sun = sunlit(dx, one.y + 0.1, dz); one.seen = now + 0.4 + 0.2 * chance(); }
    const here = land.at(dx, dz), [h] = here, [level] = water.at(dx, dz, h), low = one.y < Math.max(h, level) + 0.05;
    flocks.put({
      ...one, rest, at: [dx, one.y, dz], hold, size: 1 + 0.06 * Math.cos(9 * one.own),
      fall: one.sun * shared.uBeam.value > 0.01 ? fall(dx, one.y + (rest ? thick : 0), dz, thick, here) : [0, 0, 0, 0],
      level: low ? Math.max(h, level) : shared.uTide.value,
    });
  }

  const birds = {
    /** Something falls down at a place, or somebody else runs by there: whoever is close to that takes off, `reach` times as far as from a stone. */
    startle(x, z, reach = 1) {
      const close = (one, most) => Math.hypot(one.x - x, one.z - z) < most * reach;
      for (const gull of gulls) if (gull.mode === 'sat' && close(gull, 7)) leave(gull, true);
      if (flock.mode === 'feeding' && flock.birds.some((one) => close(one, 5))) launch(edge(flock.spot));
    },

    meshes: [many.mesh, small.mesh], shadows: [many.darkness, small.darkness],
    calls: [],               // since the last frame: [{ kind, dx, dz, away }]
    gulls, flock,

    /** `standing`, `growing`: the places and the trees near you, nearest first; `lying`: and what wood has fallen. */
    step(walker, standing, growing, t, dt, lying = []) {
      [you, near, trees, now] = [walker, standing, growing, t];
      washed = lying.filter(({ sort }) => sort === 'snag' || sort === 'giant');
      birds.calls = [];
      if (!begun) for (const gull of gulls) { // some of them sit there already when you come
        gull.until = t + 5 + 9 * gull.n;
        gull.call += t;
        follow(gull, dt);
        [gull.x, gull.z] = circling(gull, t);
        gull.y = gull.high = height(gull);
        const perch = gull.n % 2 ? choose(24) : null;
        if (perch) Object.assign(gull, { mode: 'sat', perch, until: t + 20 + 60 * chance() });
      }
      visit();
      for (const gull of gulls) stepGull(gull, dt);
      stepFlock(dt);
      begun = true;
      many.clear();
      small.clear();
      for (const gull of gulls) show(many, gull, gull.mode === 'sat', 0.1, 0.1 + 0.1 * Math.abs(gull.roll));
      if (flock.mode !== 'away') for (const one of flock.birds) show(small, one, !one.air, 0.05, 0.12);
      many.done();
      small.done();
    },
  };
  return birds;
}
