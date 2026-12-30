import { fall } from './birds.js';
import { makeBurrows } from './burrows.js';
import { makeHides } from './hides.js';
import { hours } from './hours.js';
import { LANDS, lands, rests } from './isle.js';
import { re, scatter, TAU } from './psi.js';
import { score } from './songs.js';
import { beat, makeStride } from './strides.js';
import { weather } from './weather.js';
import { SLOT, TOES } from './traces.js';
import { soft as yields } from './ways.js';
import { land, shared, sunlit, view } from './world.js';

// What roe deer and rabbits are up to (strides.js moves them, hides.js draws them). Both live from grass and from being gone in time. Deer graze in the meadows and
// between the pines, a doe with her fawns, or a buck; they lie down when the sun is high. They look up when you come, stand like that for a while, and then leap away with
// their white rumps showing, stop where they feel safe, and look back. Rabbits stay near their burrows on the heath and in the dunes. One of them thumps with its hind feet,
// and all are gone; but they come out again, one after the other, if you sit still, and then you may see them from much closer.

// Of each: the lands they like; one group lives in a square of so many metres, if any; from how far off they are there, m; how near you may come before they look up, and
// before they run, m; how fast they walk and run, m/s; how far off they stop, m; from how close you are told who that is, and what.
const HABITS = {
  deer: {
    lands: { meadow: 1, wood: 0.9, heath: 0.55 }, cell: 240, often: 0.9, reach: 215, shy: [42, 19], walks: 0.62, runs: 9.2, goes: [65, 150], known: 46, says: 'roe deer    they knew that you were coming',
  },
  rabbit: {
    lands: { heath: 1, dunes: 1, meadow: 0.35 }, cell: 130, often: 0.9, reach: 95, shy: [19, 10.5], walks: 0.8, runs: 6.4, goes: [0, 0], known: 21, says: 'rabbits    sit still, and they come out again',
  },
};
const kinds = Object.keys(HABITS);
export const TOLD = Object.fromEntries(kinds.map((kind) => [kind, HABITS[kind].says]));
// Who goes together: how large each is, whether it has antlers, whether it has spots; and how often such a group is met with
const FAMILIES = [
  [0.4, [{ size: 1 }, { size: 0.64, spots: 1 }, { size: 0.61, spots: 1 }]],
  [0.62, [{ size: 1.05, horns: 1 }, { size: 0.98 }]],
  [0.8, [{ size: 1 }, { size: 0.65, spots: 1 }, { size: 0.9 }]],
  [1, [{ size: 1.06, horns: 1 }]],
];
const MOUTHS = 4, WARREN = [5, 8], MOST = { deer: 4, rabbit: WARREN[1] }; // of a warren; how many rabbits live in one; and how many of each there are to draw
const HOP = [0.4, 0.3];             // s that a hop takes, and m that it goes
const ROOM = { deer: 0.95, rabbit: 0.3 }; // m, so much of it each likes to have to itself

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const mix = (a, b, s) => a + (b - a) * s;
const soft = (s) => { const c = clamp(s, 0, 1); return c * c * (3 - 2 * c); };
const around = (a) => ((a % TAU) + 1.5 * TAU) % TAU - TAU / 2;

/** Whether one of a kind could stand there: on dry land that it likes, and that is not too steep. */
function footing(kind, x, z, least = 0.6) {
  const { lands: likes } = HABITS[kind], shares = lands(x, z);
  if (LANDS.reduce((sum, name, k) => sum + shares[k] * (likes[name] ?? 0), 0) < least) return false;
  const [h, gx, gz] = land.survey(x, z);
  return Math.max(rests(x, z)[0], 0.3) - h < -0.12 && Math.hypot(gx, gz) < 0.42;
}

/** Where a group of them lives in one of the squares, if any does. */
function settle(kind, i, j) {
  const { cell, often } = HABITS[kind], draw = (n) => scatter(i * 7.31 + j * 5.77 + n * 3.19 + 61 * kinds.indexOf(kind) + 29);
  if (draw(0) > often) return null;
  for (let n = 0; n < 9; n++) {
    const x = cell * (i + draw(1 + 2 * n)), z = cell * (j + draw(2 + 2 * n));
    if (footing(kind, x, z, 0.75)) return { kind, x, z, own: draw(40), until: 0 };
  }
  return null;
}

export function makeGrazers() {
  const skins = Object.fromEntries(kinds.map((kind) => [kind, makeHides(kind, MOST[kind])])), burrows = makeBurrows(MOUTHS), homes = Object.fromEntries(kinds.map((kind) => [kind, new Map()]));
  let groups = [], you, now = 0, dice = 0, turn = 0, others = null, trees = [], tracks = [], paths = [];
  const chance = () => scatter(dice++ * 1.618 + 23.9), away = ({ x, z }) => Math.hypot(x - you.x, z - you.z);
  const begin = (one, mode, lasts = 5) => Object.assign(one, { mode, since: now, until: now + lasts });
  const clear = (x, z, room = 0.8) => !trees.some((tree) => Math.hypot(tree.dx + you.x - x, tree.dz + you.z - z) < room);
  const sing = (one, kind) => grazers.calls.push({ kind, x: one.x, z: one.z, y: 0.5, away: Math.max(1, away(one)), song: score(kind, chance()) });

  /** One of a group, as it stands there when you first see it. */
  function hatch(group, { size, horns = 0, spots = 0 }, n) {
    const { kind, own } = group, draw = (k) => scatter(n * 5.13 + own * 71 + k * 1.93), a = TAU * draw(1), r = !n ? 0 : kind === 'deer' ? 1.8 + 3 * draw(2) : 1.6 + 5.5 * draw(2);
    const one = {
      kind, n, group, size: size * (0.96 + 0.08 * draw(3)), horns, spots, own: draw(4), off: [r * Math.cos(a), r * Math.sin(a)], x: group.x + r * Math.cos(a), z: group.z + r * Math.sin(a), way: TAU * draw(5), speed: 0, turn: 0, phase: 0, hop: 0, rests: 0,
      pose: 'stands', rate: 4, head: spots ? 1.16 : 1, goal: null, mouth: null, yaw: 0, nods: 0, tips: 0, reaches: false, leap: 1, ears: [0, 0, 0, 0], flare: 0, tail: 0, used: Infinity, stride: makeStride(kind), shown: false, sun: 1, seen: 0, fall: [0, 0, 0, 0], floor: [0, 0, 0], where: [0, 0],
    };
    one.yaw = one.way;
    if (!footing(kind, one.x, one.z) || !clear(one.x, one.z)) Object.assign(one, { x: group.x + 0.4 * one.off[0], z: group.z + 0.4 * one.off[1] });
    if (kind === 'rabbit' && draw(7) < 0.3) return Object.assign(begin(one, 'inside', 8 + 40 * draw(8)), { mouth: group.mouths[n % MOUTHS] });
    return begin(one, kind === 'deer' && idle() && !n ? 'lies' : 'grazes', 4 + 20 * draw(9));
  }
  /** Whether it is an hour for lying about. */
  const idle = () => shared.uSun.value[1] > 0.72 || hours.night > 0.85;

  /** Where rabbits have dug: around the middle of their warren, into the slope if there is one. */
  function dig({ x, z, own }) {
    const mouths = [];
    for (let n = 0; n < 24 && mouths.length < MOUTHS; n++) {
      const a = TAU * scatter(own * 57 + 2.7 * n), r = 1.2 + 4.8 * scatter(own * 31 + 4.1 * n), at = [x + r * Math.cos(a), z + r * Math.sin(a)];
      if (!footing('rabbit', ...at) || mouths.some((other) => Math.hypot(other.x - at[0], other.z - at[1]) < 2.2)) continue;
      const [h, gx, gz] = land.survey(...at), way = Math.hypot(gx, gz) > 0.06 ? Math.atan2(gz, gx) + 0.5 * (scatter(own * 17 + n) - 0.5) : a + TAU / 2 * (scatter(own * 13 + n) - 0.5);
      mouths.push({ x: at[0], z: at[1], h, gx, gz, way, own: scatter(own * 91 + n) });
    }
    return mouths;
  }

  /** They have been going in and out all night: tracks lead away from a hole. */
  function trail(mouth, n) {
    const draw = (k) => scatter(mouth.own * 83 + n * 7.7 + k * 1.37), size = draw(1) < 0.3 ? 0.72 : 1;
    let way = mouth.way + TAU / 2 + 1.7 * (draw(2) - 0.5), x = mouth.x - 0.5 * Math.cos(mouth.way), z = mouth.z - 0.5 * Math.sin(mouth.way);
    for (let hops = 7 + 8 * draw(3), k = 0; k < hops; k++) {
      const c = Math.cos(way), s = Math.sin(way), deep = 0.005 + 0.003 * draw(4 + n);
      if (land.survey(x, z)[0] < 0.5) return;
      for (const [ahead, right, hind] of [[-0.06, 0.012, 0], [0, -0.012, 0], [0.105, 0.036, 1], [0.1, -0.036, 1]]) tracks.push(print(x + size * (ahead * c - right * s), z + size * (ahead * s + right * c), [c, s], hind, Math.sign(right), size, 'rabbit', deep));
      const long = size * (0.3 + 0.16 * draw(20 + k));
      way += 0.55 * (draw(50 + k) - 0.5);
      x += long * Math.cos(way);
      z += long * Math.sin(way);
    }
  }
  const print = (x, z, way, hind, side, size, kind, deep) => ({ x, z, way, side, size: size * (kind !== 'rabbit' ? 1 : hind ? 1.25 : 0.8), kind: kind === 'rabbit' ? TOES : SLOT, deep: deep * yields(x, z) });

  /** Looks for the groups of a kind that are about you, and lets go of those that are too far off. */
  function look(kind) {
    const { cell, reach } = HABITS[kind], known = homes[kind], here = groups.find((group) => group.kind === kind);
    for (let i = Math.floor((you.x - reach) / cell); i <= (you.x + reach) / cell; i++) for (let j = Math.floor((you.z - reach) / cell); j <= (you.z + reach) / cell; j++) {
      const key = i * 1e4 + j;
      if (!known.has(key)) { known.set(key, settle(kind, i, j)); return; } // one square at a time is enough
    }
    if (here && (away(here) > reach + 30 || here.left)) { groups = groups.filter((group) => group !== here); here.home.until = here.left ? now + 90 : 0; return; }
    if (here) return;
    const [home] = [...known.values()].filter((one) => one && one.until <= now && away(one) < reach && away(one) > (kind === 'deer' ? 34 : 24)).sort((a, b) => away(a) - away(b));
    if (!home || (kind === 'deer' && !clear(home.x, home.z))) return;
    const { x, z, own } = home, group = { kind, home, x, z, own, mode: 'calm', until: 0, goal: null, mouths: kind === 'rabbit' ? dig(home) : [], beasts: [] };
    if (kind === 'rabbit' && !group.mouths.length) { known.set(Math.floor(x / cell) * 1e4 + Math.floor(z / cell), null); return; }
    const some = kind === 'deer' ? FAMILIES.find(([share]) => own <= share)[1] : Array.from({ length: Math.round(mix(...WARREN, own)) }, (_, n) => ({ size: n % 3 === 2 ? 0.72 : 1 }));
    group.beasts = some.map((one, n) => hatch(group, one, n));
    if (kind === 'rabbit' && !(home.trodden > now)) { home.trodden = now + 1300; paths = group.mouths.flatMap((mouth) => [[mouth, 0], [mouth, 1]]); }
    groups.push(group);
  }

  /** How much of the distance they usually keep they keep from you now. */
  const ease = () => (1 - 0.66 * you.quiet) * (you.pace > 4.5 ? 1.35 : you.pace > 0.3 ? 1 : 0.82);
  /** Turns towards a place, and goes there. Tells how far it still is. */
  function walk(one, [x, z], most, dt, agile = 1.6) {
    const dx = x - one.x, dz = z - one.z, left = Math.hypot(dx, dz), off = around(Math.atan2(dz, dx) - one.way), fast = most * Math.max(0.05, Math.cos(off)) * Math.min(1, 0.3 + left);
    one.turn = clamp(2.4 * off, -agile, agile) * soft(left / 0.25) * (agile > 2 ? 0.35 + 0.65 * soft(one.speed / 1.6) : 1); // (nobody spins on the spot)
    one.speed += (fast - one.speed) * Math.min(1, 2.5 * dt);
    return left;
  }
  function moveOn(one, dt) {
    one.way += one.turn * dt;
    one.x += one.speed * Math.cos(one.way) * dt;
    one.z += one.speed * Math.sin(one.way) * dt;
  }
  /** Nobody stands in another: who is too close to one that is about gives way a little. */
  function apart(one, dt) {
    for (const other of one.group.beasts) {
      if (other === one || other.mode === 'inside') continue;
      const dx = one.x - other.x, dz = one.z - other.z, gap = Math.max(0.02, Math.hypot(dx, dz)), least = ROOM[one.kind] * (one.size + other.size) / 2;
      if (gap > least) continue;
      const push = Math.min(1.6 * (least - gap), 0.35) * dt / gap;
      one.x += push * (dx || 0.01 * (one.n - other.n));
      one.z += push * dz;
    }
  }
  /** Whether it is nobody else's place. */
  const free = (one, x, z) => !one.group.beasts.some((other) => other !== one && other.mode !== 'inside' && [other, other.goal && { x: other.goal[0], z: other.goal[1] }].some((at) => at && Math.hypot(at.x - x, at.z - z) < 1.3 * ROOM[one.kind]));
  /** Somewhere it could go, so far off or less. */
  function step(one, far, within) {
    const { group, kind } = one;
    for (let k = 0; k < 6; k++) {
      const a = one.way + (k + 1) * 0.8 * (chance() - 0.5), r = far * (0.4 + 0.6 * chance()), x = one.x + r * Math.cos(a), z = one.z + r * Math.sin(a);
      if (Math.hypot(x - group.x, z - group.z) < within && Math.hypot(x - you.x, z - you.z) > 1.15 * HABITS[kind].shy[1] * ease() && clear(x, z) && free(one, x, z) && footing(kind, x, z) && !group.mouths.some((mouth) => Math.hypot(mouth.x - x, mouth.z - z) < 0.7)) return [x, z];
    }
    return null;
  }
  const facing = ({ x, z }) => Math.atan2(you.z - z, you.x - x);

  /** Whether it minds you now. It gets used to somebody who does not move, but not to one who comes closer. */
  function minds(one, far, much) {
    if (you.pace > 0.6) one.used = Infinity;
    return far < HABITS[one.kind].shy[0] * much * (0.8 + 0.35 * one.own) && far < one.used - 2.5;
  }

  // Deer.

  /** What it does next, if nobody disturbs it. */
  function choose(one) {
    const luck = chance(), { group } = one;
    if (one.mode === 'plays') return begin(one, 'stands', 2 + 3 * chance()); // out of breath
    if (one.mode === 'lies' && luck < (idle() ? 0.7 : 0.2)) return begin(one, 'lies', 15 + 25 * chance());
    if (idle() && luck > 0.72 && one.mode !== 'lies' && free(one, one.x, one.z)) return begin(one, 'lies', 40 + 50 * chance());
    if (one.spots && luck > 0.86 && one.mode !== 'lies') { const doe = group.beasts[0], a = Math.atan2(one.z - doe.z, one.x - doe.x); one.round = { a, way: chance() < 0.5 ? -1 : 1 }; return begin(one, 'plays', 4 + 4 * chance()); }
    if (luck < 0.55) { if (chance() < 0.75) one.goal = one.n && chance() < 0.6 ? null : step(one, 7, 22); return begin(one, 'grazes', 8 + 16 * chance()); }
    if (luck < 0.7) { one.goal = step(one, 12, 26); return begin(one, 'stands', 4 + 6 * chance()); }
    return begin(one, 'stands', 3 + 5 * chance());
  }
  function deer(one, dt) {
    const { group } = one, { shy: [, runs], walks } = HABITS.deer, far = away(one), much = ease();
    if (one.mode === 'runs') return flee(one, dt);
    const minded = minds(one, far, much);
    if (minded && one.mode !== 'looks') { begin(one, 'looks', 5 + 6 * chance()); one.goal = null; }
    if (one.mode === 'looks') {
      if (minded && you.pace > 0.3) one.until = Math.max(one.until, now + 2 + 2 * one.own);
      if (now > one.until) { one.used = you.pace < 0.6 ? far : Infinity; choose(one); }
      else if (far < 1.45 * runs * much && you.pace > 0.3 && !(group.barks > now)) { group.barks = now + 14; one.jolts = now; sing(one, 'roe'); }
    } else if (now > one.until) choose(one);

    let goal = one.goal;
    const [first] = group.beasts;
    if (one.mode === 'plays') {    // once around her mother, or twice
      const { round } = one, r = 4.2;
      round.a += round.way * 4.2 / r * dt;
      goal = [first.x + r * Math.cos(round.a), first.z + r * Math.sin(round.a)];
      if (!footing('deer', ...goal, 0.4) || !clear(...goal)) begin(one, 'stands', 3);
      walk(one, goal, 4.6, dt, 3.4);
    } else if (['looks', 'lies'].includes(one.mode)) goal = null;
    else if (one.n && !goal && Math.hypot(first.x - one.x, first.z - one.z) > (one.spots ? 5 : 8)) goal = one.goal = [first.x + 0.6 * one.off[0], first.z + 0.6 * one.off[1]];
    if (one.mode !== 'plays') {
      if (goal) { if (walk(one, goal, (one.mode === 'grazes' ? 0.3 : walks) * (one.spots ? 1.15 : 1), dt, 1.1) < 0.4) one.goal = null; }
      else { one.speed += (0 - one.speed) * Math.min(1, 3 * dt); one.turn *= 1 - Math.min(1, 5 * dt); }
      const look = around(facing(one) - one.way);
      if (one.mode === 'looks' && Math.abs(look) > 1.9) one.turn = 0.7 * Math.sign(look); // it cannot look straight behind itself
    }
    if (one.mode !== 'lies') apart(one, dt);
    moveOn(one, dt);
    const grazing = one.mode === 'grazes' && one.speed < 0.8, wave = re(1, 0.31 * now + 9 * one.own);
    Object.assign(one, {
      pose: one.mode === 'plays' ? 'runs' : one.mode === 'grazes' && !grazing ? 'stands' : one.mode, rate: one.mode === 'looks' ? 5 : one.mode === 'lies' ? 1.7 : 2.6, reaches: grazing,
      yaw: one.mode === 'looks' ? facing(one) : one.way + (grazing ? 0.4 : 0.55) * wave * (one.speed < 0.2 ? 1 : 0.3), nods: one.jolts > now - 0.25 ? 0.16 : grazing ? 0.05 * re(1, 5 * now) : 0,
    });
  }

  /** A place to run to: away from what scared them, and among trees if there are any. */
  function refuge(group, { x: fx, z: fz }) {
    const { goes: [least, most] } = HABITS.deer, flee_ = Math.atan2(group.z - fz, group.x - fx);
    let best = null;
    for (let k = 0; k < 22; k++) {
      const a = flee_ + 2.1 * (chance() - 0.5), r = mix(least, most, chance()), x = group.x + r * Math.cos(a), z = group.z + r * Math.sin(a);
      if (!footing('deer', x, z) || !footing('deer', (x + group.x) / 2, (z + group.z) / 2, 0.2)) continue;
      const far = Math.hypot(x - you.x, z - you.z), cost = Math.abs(far - 95) / 40 - 0.7 * lands(x, z)[LANDS.indexOf('wood')] + 0.5 * chance();
      if (far > 45 && (!best || cost < best.cost)) best = { x, z, cost };
    }
    return best;
  }
  function flush(group, scare = you) {
    if (group.mode === 'runs') return;
    const spot = refuge(group, scare), a = Math.atan2(group.z - scare.z, group.x - scare.x), to = spot ?? { x: group.x + 260 * Math.cos(a), z: group.z + 260 * Math.sin(a) };
    Object.assign(group, { mode: 'runs', leaves: !spot, x: to.x, z: to.z });
    group.beasts.forEach((one, k) => { begin(one, 'runs', 60); Object.assign(one, { goal: [to.x + one.off[0], to.z + one.off[1]], begins: now + 0.12 * k + 0.25 * chance(), used: Infinity, steers: 0 }); });
    if (away(group.beasts[0]) < 120) { sing(group.beasts[0], 'hooves'); if (group.beasts[0].spots || chance() < 0.6) sing(group.beasts[0], 'roe'); }
  }
  /** Which way to go on, around whatever stands in its way. */
  function steer(one, want) {
    let best = want, least = Infinity;
    for (const off of [0, 0.25, -0.25, 0.5, -0.5, 0.85, -0.85, 1.3, -1.3]) {
      const a = want + off, c = Math.cos(a), s = Math.sin(a);
      let cost = Math.abs(off) + 0.3 * Math.abs(around(a - one.way));
      for (const tree of trees) {
        const x = tree.dx + you.x - one.x, z = tree.dz + you.z - one.z, ahead = x * c + z * s;
        if (ahead > 0 && ahead < 11 && Math.abs(z * c - x * s) < 0.75) cost += 3 * (1 - ahead / 13);
      }
      if (cost > least) continue;
      if (!footing('deer', one.x + 6 * c, one.z + 6 * s, 0)) cost += 2;
      if (cost < least) [best, least] = [a, cost];
    }
    return best;
  }
  function flee(one, dt) {
    const { runs } = HABITS.deer, { group } = one;
    if (now < one.begins) { Object.assign(one, { pose: 'looks', yaw: facing(one), rate: 9 }); return moveOn(one, dt); }
    const [x, z] = one.goal, dx = x - one.x, dz = z - one.z, left = Math.hypot(dx, dz);
    if (!(one.steers > now)) { one.steers = now + 0.14; one.heads = steer(one, Math.atan2(dz, dx)); }
    const off = around(one.heads - one.way), fast = Math.min(runs * (0.94 + 0.12 * one.own), 1.2 + 0.8 * left) * (0.45 + 0.55 * Math.max(0, Math.cos(off)));
    one.turn = clamp(4 * off, -2.8, 2.8) * (0.45 + 0.55 * soft(one.speed / 3));
    one.speed += clamp(fast - one.speed, -7 * dt, 9 * dt);
    apart(one, dt);
    moveOn(one, dt);
    Object.assign(one, { pose: 'runs', rate: 7, reaches: false, yaw: one.way + 0.3 * off, nods: 0, leap: 1 + re(0.55, TAU * one.phase / 3) });
    one.flare = Math.min(1, one.flare + 4 * dt);
    if (left < 1.6 || now > one.since + 34) { one.goal = null; begin(one, 'looks', 8 + 6 * chance()); if (group.leaves) group.left = true; }
  }

  // Rabbits.

  /** One hop towards a place, or a part of one. It is over when all its feet are on the ground again. */
  function hop(one, goal, dt, haste = 1) {
    const [lasts, long] = HOP;
    if (!one.hop && (!goal || one.rests > now)) { one.speed = 0; one.turn *= 1 - Math.min(1, 9 * dt); return; }
    if (!one.hop) { const off = around(Math.atan2(goal[1] - one.z, goal[0] - one.x) - one.way); one.hop = 1e-4; one.turns = clamp(off, -1.1, 1.1) / lasts; one.far = Math.min(long * one.size * (0.75 + 0.5 * chance()) * haste, 0.05 + Math.hypot(goal[0] - one.x, goal[1] - one.z)) * Math.max(0.25, Math.cos(off)); }
    one.hop = Math.min(1, one.hop + dt / lasts);
    one.phase = Math.floor(one.phase) + one.hop;
    one.speed = one.far / lasts * (1 - Math.cos(TAU * clamp((one.hop - 0.06) / 0.9, 0, 1))) * 1.06;
    one.turn = one.turns * (1 - Math.cos(TAU * one.hop));
    if (one.hop === 1) Object.assign(one, { hop: 0, phase: Math.round(one.phase), rests: now + (one.mode === 'grazes' ? 0.25 + 1.4 * chance() : 0.05 + 0.3 * chance()) });
  }
  function pick(one) {
    const luck = chance();
    if (luck < 0.5) { one.goal = chance() < 0.7 ? step(one, 2.2, 9) : null; return begin(one, 'grazes', 6 + 12 * chance()); }
    if (luck < 0.62) return begin(one, 'washes', 3.5 + 3 * chance());
    if (luck < 0.72) return begin(one, 'rears', 2 + 2.5 * chance());
    if (luck < 0.84 && free(one, one.x, one.z)) return begin(one, 'lies', 10 + 16 * chance());
    if (luck < 0.92) { one.goal = step(one, 5, 9); return begin(one, 'hops', 6); }
    return begin(one, 'stands', 4 + 8 * chance());
  }
  const threshold = (mouth, far) => [mouth.x + far * Math.cos(mouth.way), mouth.z + far * Math.sin(mouth.way)]; // so far into it
  function rabbit(one, dt) {
    const { group, mouth } = one, { runs } = HABITS.rabbit, far = away(one), much = ease();
    if (one.mode === 'inside') {   // they take their time, and one after the other
      if (now > one.until) {
        const wet = weather.rain > 0.35, near = Math.hypot(mouth.x - you.x, mouth.z - you.z);
        if (wet || near < 0.62 * HABITS.rabbit.shy[0] * much || group.beasts.some((other) => other.mode !== 'inside' && Math.hypot(other.x - mouth.x, other.z - mouth.z) < 0.7) || group.next > now) one.until = now + 1.5 + 4 * chance();
        else { [one.x, one.z] = threshold(mouth, 0.1); Object.assign(one, { way: mouth.way + TAU / 2, speed: 0, turn: 0, hop: 0, goal: null, used: Infinity }); one.stride.place(); begin(one, 'peeks', 2.5 + 5 * chance()); group.next = now + 1.2 + 3 * chance(); }
      }
      return;
    }
    if (one.mode === 'runs') {
      if (now < one.begins) { Object.assign(one, { pose: 'looks', rate: 14, speed: 0, turn: 0 }); return; }
      const door = threshold(mouth, -0.5), near = Math.hypot(door[0] - one.x, door[1] - one.z);
      if (near < 0.3) one.enters = true;
      const [x, z] = one.enters ? threshold(mouth, 0.75) : door, left = Math.hypot(x - one.x, z - one.z), off = around(Math.atan2(z - one.z, x - one.x) + re(0.55, TAU * 1.05 * now + 7 * one.own) * soft((left - 2) / 2.5) - one.way);
      one.turn = clamp(9 * off, -9, 9);
      one.speed += clamp((one.enters ? 2.2 : Math.min(runs, 1.6 + 2.6 * near)) * (0.35 + 0.65 * Math.max(0, Math.cos(off))) - one.speed, -26 * dt, 22 * dt);
      moveOn(one, dt);
      Object.assign(one, { pose: 'runs', rate: 14, reaches: false, yaw: one.way, tail: 1 });
      if ((one.enters && left < 0.35) || now > one.since + 9) { Object.assign(one, { enters: false, speed: 0, flare: 0 }); begin(one, 'inside', 16 + 26 * chance()); }
      return;
    }
    const minded = minds(one, far, much);
    if (one.mode === 'peeks') {
      Object.assign(one, { pose: 'stands', rate: 5, yaw: one.way + 0.5 * re(1, 0.9 * now + 9 * one.own), reaches: false, speed: 0, turn: 0 });
      if (minded && you.pace > 0.3) { begin(one, 'inside', 8 + 10 * chance()); return; }
      if (now > one.until) { one.goal = threshold(mouth, -1.1 - 2.4 * chance()); begin(one, 'hops', 5); }
      return;
    }
    if (minded && !['looks', 'rears'].includes(one.mode)) { begin(one, chance() < 0.4 ? 'rears' : 'looks', 4 + 4 * chance()); one.goal = null; }
    if (now > one.until && !one.hop) { if (minded) { one.used = you.pace < 0.6 ? far : Infinity; } pick(one); }
    hop(one, ['grazes', 'hops', 'stands'].includes(one.mode) ? one.goal : null, dt, one.mode === 'hops' ? 1.35 : 0.8);
    if (one.goal && Math.hypot(one.goal[0] - one.x, one.goal[1] - one.z) < 0.25) one.goal = null;
    if (one.mode === 'hops' && !one.goal && !one.hop) begin(one, chance() < 0.5 ? 'looks' : 'grazes', 3 + 6 * chance());
    if (one.mode !== 'lies') apart(one, dt);
    moveOn(one, dt);
    const grazing = one.mode === 'grazes' && !one.hop;
    Object.assign(one, {
      pose: one.hop || one.mode === 'hops' ? 'stands' : one.mode, rate: one.mode === 'looks' || one.mode === 'rears' ? 7 : 4.5, reaches: grazing, tail: 0,
      yaw: one.mode === 'looks' || one.mode === 'rears' ? one.way + clamp(around(facing(one) - one.way), -1.2, 1.2) : one.way + 0.3 * re(1, 0.4 * now + 9 * one.own), nods: grazing ? re(0.05, 11 * now) : one.mode === 'washes' ? re(0.12, TAU * 1.3 * now) : 0,
    });
  }
  /** All of them run for the nearest hole; the first one tells the others. */
  function thump(group, scare = you) {
    const out = group.beasts.filter(({ mode }) => mode !== 'inside' && mode !== 'runs').sort((a, b) => Math.hypot(a.x - scare.x, a.z - scare.z) - Math.hypot(b.x - scare.x, b.z - scare.z));
    if (!out.length) return;
    if (away(out[0]) < 45) sing(out[0], 'thump');
    out.forEach((one, k) => {
      const [mouth] = [...group.mouths].sort((a, b) => cost(a) - cost(b));
      function cost({ x, z }) { return Math.hypot(x - one.x, z - one.z) + 6 / (1 + Math.hypot(x - scare.x, z - scare.z)); }
      begin(one, 'runs', 9);
      Object.assign(one, { mouth, goal: null, hop: 0, phase: Math.round(one.phase), enters: false, begins: now + 0.16 + 0.07 * k + 0.15 * chance() });
    });
    group.next = now + 12;
  }

  function live(group, dt) {
    const { kind, beasts } = group, { shy: [, runs] } = HABITS[kind], out = beasts.filter(({ mode }) => mode !== 'inside'), near = Math.min(...out.map(away)), much = ease();
    const chased = others && out.some((one) => Math.hypot(one.x - others.x, one.z - others.z) < (kind === 'deer' ? 11 : 6) + 2 * others.speed), close = near < runs * much;
    if (close || chased || (kind === 'rabbit' && weather.rain > 0.5)) (kind === 'deer' ? flush : thump)(group, chased && !close ? others : you);
    for (const one of beasts) (kind === 'deer' ? deer : rabbit)(one, dt);
    if (group.mode === 'runs' && beasts.every(({ mode }) => mode !== 'runs')) group.mode = 'calm';
    if (kind === 'deer') Object.assign(group.home, { x: group.x, z: group.z });
  }

  /** How it holds its ears: [how far back, how far aside] of the right one, and of the left one. */
  function listen(one, dt) {
    const { kind, mode, own } = one, calm = (n) => 0.5 + 0.5 * Math.tanh(4 * Math.sin((0.37 + 0.11 * n) * now + 9 * own + 2.3 * n)); // each turns by itself, now and then
    const want = kind === 'deer'
      ? mode === 'runs' ? [0.75, 1.1, 0.75, 1.1] : mode === 'looks' ? [0, 0, 0, 0] : [0.2, 0.25 + 1.5 * calm(0), 0.2, 0.25 + 1.5 * calm(1)]
      : mode === 'runs' ? [1.65, 0.25, 1.65, 0.25] : mode === 'looks' || mode === 'rears' || mode === 'peeks' ? [0.05, 0.1, 0.05, 0.1] : mode === 'lies' ? [1.4, 0.5, 1.4, 0.5] : [0.55 + 0.35 * calm(0), 0.4, 0.55 + 0.35 * calm(1), 0.4];
    one.ears = one.ears.map((v, n) => v + (want[n] - v) * (1 - Math.exp(-9 * dt)));
  }

  /** Hands one to what draws it. */
  function show(one, seen, t, dt) {
    const { kind, stride } = one, { reach } = HABITS[kind], dx = one.x - you.x, dz = one.z - you.z, off = Math.hypot(dx, dz), there = one.mode !== 'inside' && off < reach + 25 && seen(dx, dz, 1.6);
    if (one.mode !== 'runs' && !one.hop && kind === 'rabbit') one.phase = Math.round(one.phase);
    else if (!one.hop) one.phase += beat(kind, one.speed) * dt * soft(one.speed / 0.1);
    one.flare = Math.max(0, one.flare - 0.12 * dt);
    listen(one, dt);
    if (!there) { one.shown = false; return; }
    if (!one.shown) { one.shown = true; stride.place(); }
    stride.step(one, you, dt, t);
    if (off < 26) for (const { x, z, way, side, hind } of stride.landed) tracks.push(print(x, z, way, hind, side, one.size, kind, kind === 'deer' ? 0.011 + 0.0016 * one.speed : 0.006 + 0.0008 * one.speed));
    if (!(one.seen > now) || Math.abs(one.x - one.where[0]) + Math.abs(one.z - one.where[1]) > (off < 40 ? 0.15 : 1)) { // that does not change from one frame to the next
      const here = land.at(dx, dz), up = kind === 'deer' ? 0.6 : 0.12, dim = one.mouth && ['runs', 'peeks'].includes(one.mode) && Math.hypot(one.mouth.x - one.x, one.mouth.z - one.z) < 0.4 ? 0.2 : 1;
      one.sun = sunlit(dx, here[0] + up, dz) * dim;
      const dark = off < 60 && one.sun * shared.uBeam.value > 0.01, [high, gx, gz, gloom, rock] = dark ? fall(dx, here[0] + up, dz, 0.2, here) : [here[0], here[1], here[2], 0];
      Object.assign(one, { fall: [high - gx * you.x - gz * you.z, gx, gz, gloom, rock], floor: [here[0] - here[1] * one.x - here[2] * one.z, here[1], here[2]], where: [one.x, one.z], seen: now + 0.25 + 0.2 * chance() });
    }
    const [high, gx, gz, gloom, rock] = one.fall, [low, lx, lz] = one.floor, tail = kind === 'rabbit' ? (one.tail ? 1.25 : -0.35) : 0;
    skins[kind].put(stride.row, {
      away: off, sun: one.sun, horns: one.horns, spots: one.spots, flare: soft(one.flare), ears: one.ears, roll: clamp(-0.035 * one.turn * one.speed, -0.3, 0.3), breath: 0.02 * re(1, TAU * (kind === 'deer' ? 0.4 : 1.6) * t + 9 * one.own), tail, lies: stride.now.lies,
      fall: [high + gx * you.x + gz * you.z, gx, gz, gloom, rock], floor: [low + lx * you.x + lz * you.z, lx, lz],
    });
  }

  const grazers = {
    meshes: [...kinds.flatMap((kind) => skins[kind].meshes), burrows.mesh], casts: burrows.casts,
    get shaded() { return burrows.shaded; }, // the holes, for makeShade
    calls: [], prints: [],           // since the last frame: who calls (see `sing` in sound.js), and where a foot came down (see traces.js)
    get groups() { return groups; },
    /** All of them that are about: [{ kind, dx, y, dz, away, mode, size, horns, spots }]. */
    get about() { return groups.flatMap(({ beasts }) => beasts.filter(({ mode }) => mode !== 'inside').map((one) => ({ kind: one.kind, dx: one.x - you.x, y: land.at(one.x - you.x, one.z - you.z)[0] + (one.kind === 'deer' ? 0.5 : 0.1), dz: one.z - you.z, away: away(one), mode: one.mode, size: one.size, horns: one.horns, spots: one.spots }))); },
    /** Where the holes of rabbits are: [{ dx, y, dz }]. */
    get doors() { return groups.flatMap(({ mouths }) => mouths.map(({ x, z, h }) => ({ dx: x - you.x, y: h + 0.15, dz: z - you.z }))); },
    /** Who of them you have before your eyes, near enough to tell what it is, if that is none of those you `know`. */
    meets(know) {
      const seen = view();
      return kinds.find((kind) => !know(kind) && groups.some((group) => group.kind === kind && group.beasts.some((one) => one.mode !== 'inside' && away(one) < HABITS[kind].known && seen(one.x - you.x, one.z - you.z, -0.4))));
    },
    /** Something falls down there, or somebody runs by. */
    startle(x, z, reach = 1) { for (const group of groups) if (group.beasts.some((one) => one.mode !== 'inside' && Math.hypot(one.x - x, one.z - z) < 13 * reach)) (group.kind === 'deer' ? flush : thump)(group, { x, z }); },

    /** `growing`: the trees near you; `dog`: null, or where it is and how fast. */
    step(walker, growing, dog, t, dt) {
      [you, trees, others, now] = [walker, growing, dog, t];
      grazers.calls = [];
      tracks = [];
      look(kinds[turn = (turn + 1) % kinds.length]);
      if (paths.length) trail(...paths.pop()); // one at a time
      const seen = view();
      for (const kind of kinds) skins[kind].clear();
      for (const group of groups) {
        live(group, dt);
        for (const one of group.beasts) show(one, seen, t, dt);
      }
      burrows.step(groups.find(({ kind }) => kind === 'rabbit')?.mouths ?? [], you, t);
      for (const kind of kinds) skins[kind].done();
      grazers.prints = tracks;
    },
  };
  return grazers;
}
