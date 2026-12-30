import { fall } from './birds.js';
import { hours } from './hours.js';
import { LANDS, lands, rests, shareOf } from './isle.js';
import { slide } from './places.js';
import { re, scatter, TAU } from './psi.js';
import { score } from './songs.js';
import { fold, makeStilts } from './stilts.js';
import { water } from './water.js';
import { weather } from './weather.js';
import { land, shared, sunlit, view, WIND } from './world.js';

// What the large birds do that stand on long legs (stilts.js draws them). Flamingos wade through the brine of the salt flats, a flock at a time, with their
// heads upside down in it, and now and then a dance goes through them like a wave. A heron stands alone at the edge of the water until a fish forgets that
// it is there. Storks walk through the meadows, or let the warm air carry them. Each lives in a place of its own. Come too near, and they look up, walk
// away from you, and in the end take off and come down somewhere else; whoever sits still gets to see them from much closer.
//
// A foot that stands on the ground stays where it is, whatever the bird does, until it is too far behind, and then goes ahead to where it will be needed.

// Of each: the lands it likes; one group lives in a square of so many metres, if any; how many there are together; how many groups there are about you at most, from how
// far off, m; how near you may come before they look up, walk away, and fly, m; how fast they walk, how fast they fly, m/s; how many times their wings beat in a
// second, and how far, radians; how high they fly, and how far it takes them to get there, m; how far off they come down again, m; how much of a step their heads
// wait for; how high they lift their feet, m; how far apart they stand; and from how far off you are told who that is, m, and what.
const HABITS = {
  flamingo: {
    lands: { salt: 1 }, cell: 290, often: 0.9, many: [14, 25], groups: 1, reach: 340, shy: [38, 23, 12.5], walks: 0.42, flies: 13, beats: 4.1, swing: 0.5, high: 16, climbs: 95, goes: [110, 260],
    bobs: 0.3, lifts: 0.17, gap: 1.25, known: 75, says: 'flamingos    they are as pink as what they eat',
  },
  heron: {
    lands: { marsh: 1, shallows: 0.7, meadow: 0.7, heath: 0.6, wood: 0.4, black: 0.3 }, cell: 135, often: 0.85, many: [1, 1], groups: 3, reach: 180, shy: [25, 0, 9.5], walks: 0.26, flies: 9, beats: 2.2, swing: 0.62,
    high: 10, climbs: 60, goes: [55, 150], bobs: 1, lifts: 0.12, gap: 3, known: 30, says: 'a heron    it has all the time in the world',
  },
  stork: {
    lands: { meadow: 1, marsh: 0.3 }, cell: 230, often: 0.8, many: [1, 3], groups: 2, reach: 260, shy: [22, 13, 8], walks: 0.62, flies: 10, beats: 2.5, swing: 0.48, high: 15, climbs: 75, goes: [60, 170],
    bobs: 0.75, lifts: 0.15, gap: 4, known: 42, says: 'a stork    it says everything with its bill',
  },
};
const kinds = Object.keys(HABITS);
export const TOLD = { ...Object.fromEntries(kinds.map((kind) => [kind, HABITS[kind].says])), soaring: 'storks, high above you    the warm air carries them' };
const MOST = { flamingo: 25, heron: 3, stork: 10 };
const KETTLE = { many: 4, round: 23, high: [32, 60], away: 58 }; // storks that let the warm air carry them: so many, in circles so wide, so high, that far from you, m
const DUTY = 0.66, SHUT = 2.2;      // share of the time that a foot stands on the ground; how fast wings are folded
const PATIENCE = 13;                // s, for which they walk away from somebody who comes after them, before they have enough of it
const G = 9.81;

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const mix = (a, b, s) => a + (b - a) * s;
const soft = (s) => { const c = clamp(s, 0, 1); return c * c * (3 - 2 * c); };
const around = (a) => ((a % TAU) + 1.5 * TAU) % TAU - TAU / 2;
const pulse = (kappa, theta) => Math.exp(kappa * (Math.cos(theta) - 1));

// How each holds itself: where its head is, from its hips, x ahead, y up, z to its right, m; how far up the bill points, how far aside; which way the neck comes to it, radians up; how
// far up its trunk points; if it `leaves` that another way than usual, how much farther up, and how far aside; how much of the neck its plumage `hides`; and how much lower than on straight legs its hips are, m. `t`: the time; `own`: its own phase; `since`: how long it has been at it, s.
const POSES = {
  flamingo: {
    stands: ({ t, own }) => ({ head: [0.23 + 0.04 * Math.sin(own), 0.74 + 0.05 * Math.cos(0.3 * t + own), 0], bill: -0.15, turn: 0.35 * Math.sin(0.23 * t + own), comes: 1.35, leaves: [0.25, 0], pitch: 0.05 }),
    looks: ({ t, own }) => ({ head: [0.2, 0.88, 0], bill: -0.1, turn: 0.5 * Math.sin(0.5 * t + own), comes: 1.57, leaves: [0.4, 0], pitch: 0.16 }),
    feeds: ({ t, own }) => ({ head: [0.3 + 0.05 * Math.sin(1.1 * t + own), null, 0.1 * Math.sin(0.7 * t + own)], bill: -2.62, turn: 0.35 * Math.sin(0.7 * t + own), comes: -1.72, pitch: -0.46 + 0.012 * Math.cos(9 * t + own), crouch: 0.05 }),
    rests: ({ side }) => ({ head: [-0.08, 0.23, 0.05 * side], bill: -0.1, turn: 3.3 * side, comes: -0.1, leaves: [-0.8, 0.3 * side], pitch: 0.1, tucks: 1 }),
    preens: ({ t, own, side }) => ({ head: [-0.05 + 0.05 * Math.sin(0.9 * t + own), 0.21 + 0.03 * Math.sin(1.7 * t), (0.13 + 0.015 * Math.sin(17 * t)) * side], bill: -0.7, turn: (3.2 + 0.2 * Math.sin(1.3 * t)) * side, comes: -0.5, leaves: [0, 0.2 * side], pitch: 0.05 }),
    flies: () => ({ head: [0.885, 0.13, 0], bill: -0.06, turn: 0, comes: -0.12, pitch: 0 }),
  },
  heron: {
    stands: ({ t, own }) => ({ head: [0.17, 0.33 + 0.015 * Math.cos(0.3 * t + own), 0], bill: -0.06 + 0.05 * Math.cos(0.21 * t), turn: 0.7 * Math.sin(0.17 * t + own) ** 3, comes: 1.3, leaves: [0.3, 0], pitch: 0.42, hides: 0.24 }),
    looks: ({ t, own }) => ({ head: [0.17, 0.6, 0], bill: 0.05, turn: 0.45 * Math.sin(0.4 * t + own), comes: 1.5, pitch: 0.62 }),
    feeds: ({ t, own }) => ({ head: [0.46, 0.29 + 0.02 * Math.sin(0.6 * t + own), 0], bill: -0.62, turn: 0.25 * Math.sin(0.31 * t + own), comes: 0.6, pitch: 0.16, crouch: 0.03, hides: 0.08 }),
    rests: ({ side }) => ({ head: [0.13, 0.25, 0], bill: -0.2, turn: 0.2 * side, comes: 1.2, leaves: [0.3, 0], pitch: 0.5, tucks: 1, hides: 0.44 }),
    preens: ({ t, own, side }) => ({ head: [0.0 + 0.05 * Math.sin(0.8 * t + own), 0.16 + 0.03 * Math.sin(1.5 * t), (0.11 + 0.015 * Math.sin(15 * t)) * side], bill: -0.75, turn: (3.2 + 0.2 * Math.sin(1.1 * t)) * side, comes: -0.4, leaves: [0, 0.2 * side], pitch: 0.3 }),
    flies: () => ({ head: [0.24, 0.17, 0], bill: -0.02, turn: 0, comes: 0.5, leaves: [-0.7, 0], pitch: 0, hides: 0.36 }),
    strikes: () => ({ head: [0.5, null, 0], low: 0.1, bill: -1.05, turn: 0, comes: -0.95, pitch: -0.42, crouch: 0.08 }),
    swallows: ({ since }) => ({ head: [0.24, 0.5, 0], bill: 0.75 + 0.2 * Math.sin(9 * since), turn: 0, comes: 1.5, pitch: 0.45 }),
  },
  stork: {
    stands: ({ t, own }) => ({ head: [0.27, 0.5 + 0.015 * Math.cos(0.4 * t + own), 0], bill: -0.42, turn: 0.4 * Math.sin(0.27 * t + own), comes: 1.35, pitch: 0.1 }),
    looks: ({ t, own }) => ({ head: [0.24, 0.6, 0], bill: -0.18, turn: 0.5 * Math.sin(0.45 * t + own), comes: 1.5, pitch: 0.2 }),
    feeds: ({ t, own }) => ({ head: [0.44, 0.38 + 0.03 * Math.sin(0.7 * t + own), 0], bill: -0.8, turn: 0.45 * Math.sin(0.5 * t + own), comes: 0.75, pitch: -0.02, hides: 0.04 }),
    rests: ({ side }) => ({ head: [0.2, 0.34, 0], bill: -0.8, turn: 0.1 * side, comes: 1.2, leaves: [0.2, 0], pitch: 0.16, tucks: 1, hides: 0.34 }),
    preens: ({ t, own, side }) => ({ head: [0.01 + 0.06 * Math.sin(0.8 * t + own), 0.26 + 0.03 * Math.sin(1.5 * t), (0.14 + 0.015 * Math.sin(15 * t)) * side], bill: -0.75, turn: (3.2 + 0.2 * Math.sin(1.1 * t)) * side, comes: -0.4, leaves: [0, 0.3 * side], pitch: 0.08 }),
    flies: () => ({ head: [0.59, 0.1, 0], bill: -0.05, turn: 0, comes: -0.05, leaves: [-0.4, 0], pitch: 0 }),
    strikes: () => ({ head: [0.42, null, 0], low: 0.2, bill: -1.15, turn: 0, comes: -1.1, pitch: -0.5, crouch: 0.03 }),
    swallows: ({ since }) => ({ head: [0.3, 0.55, 0], bill: 0.55 + 0.2 * Math.sin(9 * since), turn: 0, comes: 1.5, pitch: 0.15 }),
    // the head goes right back onto the back, and comes forward again, and all the while the bill claps
    clatters: ({ since }) => { const back = pulse(1.1, TAU * (since - 1.4) / 3); return { head: [mix(0.3, -0.06, back), mix(0.42, 0.42, back) + 0.1 * back * (1 - back), 0], bill: mix(-0.7, 2.3, back) + 0.035 * Math.sin(TAU * 11 * since), turn: 0, comes: mix(1.2, 2.5, back), pitch: 0.12 }; },
  },
};

/** Where one of a kind could stand, at (x, z) or not far from it: null if that is no place for it. */
function footing(kind, x, z) {
  const { lands: likes } = HABITS[kind], shares = lands(x, z), tide = shared.uTide.value;
  if (LANDS.reduce((sum, name, k) => sum + shares[k] * (likes[name] ?? 0), 0) < (kind === 'heron' ? 0.35 : 0.72)) return null;
  const level = Math.max(rests(x, z)[0], tide);
  if (kind === 'heron') {            // up to its shins, where the ground comes out of the water
    const spot = slide([x, z], level - 0.09, [0.012, 0.7], 34);
    return spot && Math.abs(Math.max(rests(spot.x, spot.z)[0], tide) - level) < 0.05 ? { x: spot.x, z: spot.z } : null;
  }
  const [h, gx, gz] = land.survey(x, z), deep = level - h;
  if (kind === 'flamingo') return deep > -0.012 && deep < 0.25 ? { x, z } : null; // in the brine, or on the crust at its edge
  return deep < -0.12 && Math.hypot(gx, gz) < 0.3 ? { x, z } : null;
}

/** Where a group of them lives in one of the squares, if any does. */
function settle(kind, i, j) {
  const { cell, often, many: [least, most] } = HABITS[kind], draw = (n) => scatter(i * 6.37 + j * 9.11 + n * 2.73 + 53 * kinds.indexOf(kind) + 17);
  if (draw(0) > often) return null;
  for (let n = 0; n < 8; n++) {
    const spot = footing(kind, cell * (i + draw(1 + 2 * n)), cell * (j + draw(2 + 2 * n)));
    if (spot) return { kind, ...spot, many: Math.round(mix(least, most, draw(30))), own: draw(31), until: 0 };
  }
  return null;
}

export function makeWaders() {
  const flocks = Object.fromEntries(kinds.map((kind) => [kind, makeStilts(kind, MOST[kind])])), homes = Object.fromEntries(kinds.map((kind) => [kind, new Map()]));
  let groups = [], you, now = 0, dice = 0, turn = 0, others = null, trees = [];
  const chance = () => scatter(dice++ * 1.618 + 11.7);

  /** What is under the feet of one, at a place in the world, and how deep that is under water. */
  const ground = (x, z) => { const h = land.at(x - you.x, z - you.z)[0]; return [h, water.at(x - you.x, z - you.z, h)[0] - h]; };
  const away = ({ x, y = you.eye, z }) => Math.hypot(x - you.x, y - you.eye, z - you.z);

  /** One of a group, as it stands there when you first see it. */
  function hatch(group, n) {
    const { kind, x, z, own } = group, { gap } = HABITS[kind], draw = (k) => scatter(n * 5.13 + own * 71 + k * 1.93), a = 2.4 * n + TAU * own, r = gap * Math.sqrt(n) * (0.85 + 0.3 * draw(1));
    const one = {
      kind, n, group, own: TAU * draw(2), size: 0.93 + 0.13 * draw(3), side: draw(4) < 0.5 ? -1 : 1, off: [r * Math.cos(a), r * Math.sin(a)], x: x + r * Math.cos(a), z: z + r * Math.sin(a), y: 0, way: TAU * draw(5),
      speed: 0, roll: 0, mode: 'stands', since: now, until: now + 12 * draw(6), goal: null, trip: null, feet: null, went: 0, neck: null, held: '', folds: [], bill: 0, turn: 0, comes: 1.4, leaves: [0, 0], hides: 0, pitch: 0, crouch: 0, tucks: 0, legs: 0,
      spread: 0, phase: TAU * draw(7), swing: 0, hold: 0.1, climbs: 0, sun: 1, seen: 0,
    };
    one.long = (flocks[kind].kind.legs[0] + flocks[kind].kind.legs[1]) * one.size;
    if (kind !== 'heron' && !footing(kind, one.x, one.z)) Object.assign(one, { x: x + 0.4 * one.off[0], z: z + 0.4 * one.off[1] });
    plant(one);
    begin(one, draw(8) < 0.6 ? 'feeds' : 'stands', 5 + 25 * draw(9));
    return one;
  }
  /** Puts both its feet down where they belong. */
  function plant(one) {
    const { apart } = shins(one);
    one.feet = [-1, 1].map((side) => { const x = one.x - Math.sin(one.way) * apart * side, z = one.z + Math.cos(one.way) * apart * side; return { side, x, z, y: ground(x, z)[0], s: 1, from: [x, z], up: 0, tuck: 0 }; });
    one.y = Math.min(...one.feet.map(({ y }) => y)) + 0.985 * one.long;
  }
  const shins = ({ kind, size }) => { const { legs: [above, below, apart] } = flocks[kind].kind; return { above: above * size, below: below * size, apart: apart * size }; };
  const begin = (one, mode, lasts) => Object.assign(one, { mode, since: now, until: now + lasts });

  /** Looks for the groups of a kind that are about you, and lets go of those that are too far off. */
  function look(kind) {
    const { cell, reach, groups: most } = HABITS[kind], known = homes[kind], here = groups.filter((group) => group.kind === kind);
    for (let i = Math.floor((you.x - reach) / cell); i <= (you.x + reach) / cell; i++) for (let j = Math.floor((you.z - reach) / cell); j <= (you.z + reach) / cell; j++) {
      const key = i * 1e4 + j;
      if (!known.has(key)) { known.set(key, settle(kind, i, j)); return; } // one square at a time is enough
    }
    for (const group of here) if (Math.hypot(group.x - you.x, group.z - you.z) > reach + 40 || group.left) { groups = groups.filter((other) => other !== group); group.home.until = group.left ? now + 100 : 0; }
    const near = [...known.values()].filter((home) => home && home.until <= now && Math.hypot(home.x - you.x, home.z - you.z) < reach).sort((a, b) => Math.hypot(a.x - you.x, a.z - you.z) - Math.hypot(b.x - you.x, b.z - you.z));
    for (const home of near.slice(0, most)) {
      if (here.length >= most || here.some((group) => group.home === home)) continue;
      if (Math.hypot(home.x - you.x, home.z - you.z) < 24) continue;  // not right before your eyes
      const spot = kind === 'heron' ? footing(kind, home.x, home.z) : home;                    // the tide may have moved the edge of the water
      if (!spot) continue;
      const group = { kind, home, x: spot.x, z: spot.z, own: home.own, mode: 'calm', drift: TAU * home.own, dance: null, next: now + 20 + 40 * home.own, birds: [] };
      group.birds = Array.from({ length: home.many }, (_, n) => hatch(group, n));
      groups.push(group);
      here.push(group);
    }
  }

  // On its feet.

  /** What it does next, if nobody disturbs it. */
  function choose(one) {
    const { kind, group } = one, dice = chance(), dark = hours.night > 0.5;
    if (kind === 'flamingo') return dice < (dark ? 0.35 : 0.62) ? begin(one, 'feeds', 20 + 45 * chance()) : dice < 0.86 ? begin(one, 'rests', 25 + 60 * chance()) : dice < 0.95 ? begin(one, 'preens', 6 + 9 * chance()) : begin(one, 'stands', 4 + 6 * chance());
    if (kind === 'heron') {
      if (ground(one.x, one.z)[1] > 0.3) { one.goal = step(one, 6); if (!one.goal && !one.trip) launch(group); return begin(one, 'feeds', 12); } // the tide comes in
      if (dice < 0.3) { one.goal = step(one, 1.5 + 5 * chance()); return begin(one, 'feeds', 9 + 16 * chance()); }
      return dice < 0.72 ? begin(one, 'feeds', 12 + 30 * chance()) : dice < 0.88 ? begin(one, 'stands', 8 + 20 * chance()) : dice < 0.95 ? begin(one, 'preens', 6 + 9 * chance()) : begin(one, 'rests', 25 + 40 * chance());
    }
    if (dark) return begin(one, 'rests', 40 + 40 * chance());
    if (dice < 0.62) { one.goal = step(one, 4 + 14 * chance()); return begin(one, 'feeds', 7 + 14 * chance()); }
    return dice < 0.74 ? begin(one, 'clatters', 3) : dice < 0.87 ? begin(one, 'preens', 6 + 9 * chance()) : dice < 0.94 ? begin(one, 'rests', 20 + 30 * chance()) : begin(one, 'stands', 4 + 6 * chance());
  }
  /** Somewhere it could walk to, so far off or less. */
  function step(one, far) {
    const { group, kind } = one;
    for (let k = 0; k < 5; k++) {
      const a = one.way + (k + 1) * 0.9 * (chance() - 0.5), spot = footing(kind, one.x + far * Math.cos(a), one.z + far * Math.sin(a));
      if (spot && Math.hypot(spot.x - group.x, spot.z - group.z) < 26 && Math.hypot(spot.x - one.x, spot.z - one.z) < 2 * far && Math.hypot(spot.x - you.x, spot.z - you.z) > 1.15 * HABITS[kind].shy[2] * ease() && clear(spot.x, spot.z)) return [spot.x, spot.z];
    }
    return null;
  }
  const clear = (x, z) => !trees.some((tree) => Math.hypot(tree.dx + you.x - x, tree.dz + you.z - z) < 1.2);
  /** How much of the distance they usually keep they keep from you now. */
  const ease = () => (1 - 0.64 * you.quiet) * (you.pace > 4.5 ? 1.35 : you.pace > 0.3 ? 1 : 0.82);

  /** Turns towards a place and walks there. Tells how far it still is. */
  function walk(one, [x, z], most, dt) {
    const dx = x - one.x, dz = z - one.z, left = Math.hypot(dx, dz), off = around(Math.atan2(dz, dx) - one.way), fast = most * Math.max(0, Math.cos(off)) * Math.min(1, 0.25 + left);
    one.way += clamp(2.2 * off, -1.5 - most, 1.5 + most) * dt * soft(left / 0.3);
    one.speed += (fast - one.speed) * Math.min(1, 3 * dt);
    return left;
  }

  /** How long its steps are, m. */
  const strides = ({ long, speed }) => Math.min(0.3 * long + 0.26 * speed, 1.05 * long);
  /** Moves its body on, and its feet after it. */
  function tread(one, dt) {
    const { long, feet, kind } = one, { apart } = shins(one), c = Math.cos(one.way), s = Math.sin(one.way), stride = strides(one), { lifts } = HABITS[kind];
    one.x += one.speed * c * dt;
    one.z += one.speed * s * dt;
    one.went += one.speed * dt / stride;
    const moves = one.speed > 0.04, ahead = moves ? Math.min(DUTY * stride, 0.6 * long) : 0, lasts = clamp(2 * (stride - ahead) / Math.max(0.05, one.speed), 0.06, moves ? 0.62 : 0.45);
    const home = (foot) => [one.x - s * apart * foot.side, one.z + c * apart * foot.side];
    // whichever is farther from where it belongs goes first
    const late = feet.map((foot) => { const [x, z] = home(foot), dx = foot.x - x, dz = foot.z - z; return moves ? Math.max(-(dx * c + dz * s) / ahead, Math.abs(dz * c - dx * s) / (0.4 * stride)) : Math.hypot(dx, dz) / (0.3 * stride); });
    for (const n of late[0] > late[1] ? [0, 1] : [1, 0]) {
      const foot = feet[n], other = feet[1 - n];
      if (foot.tuck > 0.9 && late[n] > 0.1) { const [x, z] = home(foot); Object.assign(foot, { x, z, y: ground(x, z)[0] }); } // it will come down where it belongs by then
      if (foot.s >= 1 && late[n] > 1 && foot.tuck < 0.02 && (other.s >= 1 || late[n] > 1.25 || (one.speed > 1.5 && other.s > 0.5))) Object.assign(foot, { s: 0, from: [foot.x, foot.z, foot.y] });
      if (foot.s >= 1) continue;
      foot.s = Math.min(1, foot.s + dt / lasts);
      const [hx, hz] = home(foot), on = ahead + one.speed * lasts * (1 - foot.s), x = hx + c * on, z = hz + s * on, e = soft(foot.s), [low, deep] = ground(x, z);
      foot.x = mix(foot.from[0], x, e);
      foot.z = mix(foot.from[1], z, e);
      foot.up = lifts * one.size * (1 - 0.5 * soft(one.speed / 3)) * Math.sin(Math.PI * foot.s);
      foot.y = mix(foot.from[2] ?? low, low, e) + foot.up;
      if (foot.s === 1) {
        foot.y = low;
        if (deep > 0.005 && away(one) < 18) waders.rings.push([foot.x, foot.z, 0.1 + 0.07 * Math.min(3, one.speed)]);
      }
    }
    // the hips are as high as the legs reach
    const reach = 0.993 * long, high = Math.min(...feet.map((foot) => { const [x, z] = home(foot); return foot.tuck > 0.02 ? Infinity : foot.y - foot.up + Math.sqrt(Math.max(0.2 * reach * reach, reach * reach - (foot.x - x) ** 2 - (foot.z - z) ** 2)); })) - one.crouch * one.size;
    one.y = high < one.y ? Math.max(high, one.y - 2.5 * dt) : Math.min(high, one.y + (high - one.y) * Math.min(1, 9 * dt));
  }

  /** Brings it nearer to how it wants to hold itself. */
  function hold(one, dt, rate = 3.2) {
    const { kind, size, long } = one, pose = (POSES[kind][one.mode] ?? POSES[kind].stands)({ t: now, own: one.own, since: now - one.since, side: one.side }), k = 1 - Math.exp(-rate * dt * (rate > 5 ? 1 : soft((now - one.since) / 0.7))); // (it begins gently, but for a strike)
    const low = (pose.low ?? 0.055) - long / size + (pose.crouch ?? 0) + (long - (one.y - Math.min(...one.feet.map(({ y, up }) => y - up)))) / size; // of the head, if it goes down to the ground
    let head = pose.head.map((v) => v ?? low);
    if (one.mode !== 'flies' && one.speed > 0.06 && one.mode !== 'feeds') head = [head[0] - HABITS[kind].bobs * strides(one) / TAU * Math.sin(TAU * one.went) / size * Math.min(1, one.speed / 0.2), head[1], head[2]]; // it waits, and the body comes after
    if (one.group.dance && one.dances) { head = [0.2, 0.89, 0]; Object.assign(pose, { bill: 0.1, turn: one.dances.turn, comes: 1.57, leaves: [0.45, 0], pitch: 0.2 }); }
    // its neck folds as that asks for, once for each way to hold itself; and from one to the next its waves go over evenly, so that it never whips round
    const way = one.group.dance && one.dances ? 'dances' : one.mode;
    if (one.held !== way) Object.assign(one, { held: way, folds: [] });
    fold(kind, { ...pose, head, pitch: pose.pitch + one.climbs }, one.folds);
    one.neck = one.neck ? one.neck.map((v, n) => v + (one.folds[n] - v) * k) : [...one.folds];
    one.leaves = one.leaves.map((v, n) => v + ((pose.leaves?.[n] ?? 0) - v) * k);
    for (const [name, value] of Object.entries({ bill: pose.bill, turn: pose.turn, comes: pose.comes, pitch: pose.pitch + one.climbs, crouch: pose.crouch ?? 0, hides: pose.hides ?? 0 })) one[name] += (value - one[name]) * k;
    const lame = one.feet[one.side < 0 ? 0 : 1];
    if (pose.tucks && one.speed < 0.03 && one.feet.every((foot) => foot.s >= 1)) lame.tuck = Math.min(1, lame.tuck + 0.7 * dt);
    else if (lame.tuck > 0) lame.tuck = Math.max(0, lame.tuck - 1.6 * dt);
  }

  /** What one does that stands or walks. */
  function stand(one, dt) {
    const { kind, group } = one, { walks, shy: [looks, goes], gap } = HABITS[kind], far = away(one), much = ease();
    one.climbs = 0;
    const wary = group.mode === 'calm' && far < looks * much * (0.82 + 0.3 * (one.own / TAU));
    if (wary && !['looks', 'strikes', 'swallows'].includes(one.mode)) begin(one, 'looks', 3 + 3 * chance());
    else if (one.mode === 'looks' && wary) one.until = Math.max(one.until, now + 1.5);
    let rate = 3.2, fast = walks * (0.8 + 0.4 * one.own / TAU), goal = one.goal;
    if (one.trip || one.feet.some(({ tuck }) => tuck > 0.02)) goal = null; // it is about to fly, or has to put its other foot down first
    else if (goes && far < goes * much && group.mode === 'calm') {  // it would rather be somewhere else
      const a = Math.atan2(one.z - you.z, one.x - you.x) + 0.5 * Math.sin(one.own), x = one.x + 3 * Math.cos(a), z = one.z + 3 * Math.sin(a);
      if (footing(kind, x, z)) { goal = [x, z]; fast = walks * 1.9; group.x += (Math.cos(a) * fast * dt) / group.birds.length; group.z += (Math.sin(a) * fast * dt) / group.birds.length; }
    } else if (kind === 'flamingo' && !one.goal && ['feeds', 'stands', 'looks'].includes(one.mode)) { // it keeps to the others
      const x = group.x + one.off[0], z = group.z + one.off[1], off = Math.hypot(x - one.x, z - one.z);
      if (off > (one.mode === 'feeds' ? 0.5 : 1.8)) { goal = [x, z]; if (off < 2.5) fast *= one.mode === 'feeds' ? 0.3 : 0.6; else if (one.mode === 'feeds' && off > 4) begin(one, 'stands', 6); }
    }
    if (['strikes', 'swallows', 'preens', 'rests', 'clatters'].includes(one.mode) || (kind === 'stork' && one.mode === 'feeds' && one.stops > now)) goal = null;
    if (goal && walk(one, goal, fast, dt) < 0.15) one.goal = null;
    if (!goal) {
      one.speed += (0 - one.speed) * Math.min(1, 5 * dt);
      if (one.mode === 'rests') one.way += clamp(around(WIND + TAU / 2 + 0.4 * Math.sin(one.own) - one.way), -0.3, 0.3) * dt * (one.feet.every(({ tuck }) => tuck < 0.02) ? 1 : 0);
    }
    // now and then a fish, or a frog
    if (one.mode === 'strikes') { rate = 26; if (now > one.since + 0.32) { const caught = chance() < 0.5; begin(one, caught ? 'swallows' : 'feeds', caught ? 1.6 : 6 + 9 * chance()); } }
    else if (one.mode === 'feeds' && kind !== 'flamingo' && now > one.since + 2.5 && chance() < dt / (kind === 'heron' ? 17 : 6) && hours.night < 0.7) {
      begin(one, 'strikes', 1);
      one.stops = now + 2;
      if (kind === 'heron') { const x = one.x + 0.66 * Math.cos(one.way), z = one.z + 0.66 * Math.sin(one.way); waders.rings.push([x, z, 0.7]); if (far < 30) waders.dips.push({ dx: x - you.x, dz: z - you.z, away: far }); }
    } else if (one.mode === 'swallows') rate = 7;
    else if (one.mode === 'clatters') { rate = 12; if (!one.claps) { one.claps = true; if (far < 160) sing(one, 'stork'); } }
    if (one.mode !== 'clatters') one.claps = false;
    if (now > one.until) { if (one.mode === 'swallows') begin(one, 'feeds', 8 + 14 * chance()); else choose(one); }
    tread(one, dt);
    hold(one, dt, rate);
    one.spread = Math.max(one.dances?.salutes ?? 0, one.spread - SHUT * dt);
    one.swing += (0 - one.swing) * Math.min(1, 6 * dt);
    one.hold += ((one.dances ? 0.35 : 0.15) - one.hold) * Math.min(1, 4 * dt);
    one.roll += (0 - one.roll) * Math.min(1, 6 * dt);
    one.legs = Math.max(0, one.legs - 3 * dt);
  }
  const sing = (one, kind) => waders.calls.push({ kind, x: one.x, z: one.z, y: one.y, away: away(one), song: score(kind, chance()) });

  // In the air.

  /** Where a group could come down again: far enough from you, but not out of sight. */
  function elsewhere(group) {
    const { kind } = group, { goes: [least, most], shy, reach } = HABITS[kind];
    let best = null;
    for (let k = 0; k < 26; k++) {
      const a = TAU * chance(), r = mix(least, most, chance()), spot = footing(kind, group.x + r * Math.cos(a), group.z + r * Math.sin(a));
      if (!spot) continue;
      const far = Math.hypot(spot.x - you.x, spot.z - you.z);
      if (far < 1.35 * shy[0] || far > 0.85 * reach || !clear(spot.x, spot.z) || Math.hypot(spot.x - group.x, spot.z - group.z) < 0.6 * least || groups.some((other) => other !== group && Math.hypot(other.x - spot.x, other.z - spot.z) < 40)) continue;
      const cost = Math.abs(far - 2.2 * shy[0]) + 20 * chance();
      if (!best || cost < best.cost) best = { ...spot, cost };
    }
    return best;
  }

  /** A way through the air from where it stands to another place: against the wind at first, and against it again in the end. */
  function plot(one, [x, z], delay, k) {
    const { flies, high, climbs } = HABITS[one.kind], dx = x - one.x, dz = z - one.z, far = Math.hypot(dx, dz), flee = Math.atan2(one.z - you.z, one.x - you.x);
    const sum = [Math.cos(flee) * 1.2 + dx / far * 0.5 - 0.5 * Math.cos(WIND), Math.sin(flee) * 1.2 + dz / far * 0.5 - 0.5 * Math.sin(WIND)], one_ = Math.hypot(...sum) || 1, last = [dx / far - 0.8 * Math.cos(WIND), dz / far - 0.8 * Math.sin(WIND)], two = Math.hypot(...last) || 1;
    const from = [one.x, one.z], b = [0, 1].map((n) => from[n] + sum[n] / one_ * Math.max(45, 0.5 * far)), c = [x - last[0] / two * Math.max(40, 0.42 * far), z - last[1] / two * Math.max(40, 0.42 * far)], points = [];
    let long = 0, top = high * (0.85 + 0.3 * one.own / TAU) * Math.min(1, far / 90);
    for (let n = 0; n <= 48; n++) {
      const s = n / 48, r = 1 - s, at = [0, 1].map((k) => r ** 3 * from[k] + 3 * r * r * s * b[k] + 3 * r * s * s * c[k] + s ** 3 * [x, z][k]);
      if (n) long += Math.hypot(at[0] - points[n - 1][0], at[1] - points[n - 1][1]);
      points.push([...at, long]);
    }
    points.forEach((point, n) => {  // and which way it goes there: that turns evenly, for those who fly beside the first
      const [a, b] = [points[Math.max(0, n - 1)], points[Math.min(48, n + 1)]], off = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      point.push((b[0] - a[0]) / off, (b[1] - a[1]) / off);
    });
    const start = one.y - one.long, end = Math.max(land.survey(x, z)[0], 0);
    for (let n = 6; n <= 42; n += 4) top = Math.max(top, land.survey(points[n][0], points[n][1])[0] - Math.min(start, end) + 6);
    return { points, long, top, climbs: Math.min(climbs, 0.45 * long), start, end, far: 0, begins: now + delay, slot: [(k % 2 ? 1 : -1) * Math.ceil(k / 2) * 1.15, -Math.ceil(k / 2)], goal: [x, z], fast: flies * (0.98 + 0.04 * one.own / TAU) };
  }

  /** All of them take off, those next to what scared them first. */
  function launch(group, scare = you) {
    if (group.mode === 'flies') return;
    const spot = elsewhere(group), { kind } = group, order = [...group.birds].sort((a, b) => Math.hypot(a.x - scare.x, a.z - scare.z) - Math.hypot(b.x - scare.x, b.z - scare.z));
    const a = Math.atan2(group.z - you.z, group.x - you.x), to = spot ?? { x: group.x + 420 * Math.cos(a), z: group.z + 420 * Math.sin(a) };
    Object.assign(group, { mode: 'flies', pressed: 0 });
    group.dance = null;
    group.leaves = !spot;
    order.forEach((one, k) => {
      let goal = [to.x + one.off[0], to.z + one.off[1]];
      if (spot && kind !== 'heron' && !footing(kind, ...goal)) goal = [to.x + 0.4 * one.off[0], to.z + 0.4 * one.off[1]];
      Object.assign(one, { trip: plot(one, goal, 0.09 * k + 0.35 * chance(), k), goal: null, dances: null });
      begin(one, 'looks', 9);
    });
    Object.assign(group, { x: to.x, z: to.z });
    if (away(order[0]) < 150) { sing(order[0], kind === 'stork' ? 'wings' : kind); if (order.length > 3) for (const k of [2, 4, 7]) if (order[k]) sing(order[k], kind); }
  }

  /** On its way through the air, from its first step to its last. */
  function fly(one, dt) {
    const { trip, kind, long, group } = one, { beats, swing } = HABITS[kind];
    if (now < trip.begins || (!trip.shift && one.feet.some(({ tuck }) => tuck > 0.02))) return stand(one, dt);
    trip.shift ??= [one.x - trip.points[0][0], one.z - trip.points[0][1]]; // it has not stood quite still until then
    const left = trip.long - trip.far, runs = kind === 'flamingo' ? 7 : 0.6, was = one.speed;
    one.speed = Math.min(one.speed + (kind === 'flamingo' ? 4 : 3.2) * dt, trip.fast, Math.sqrt(2 * 2.4 * Math.max(0, left - 0.6)) + 1.1);
    trip.far += one.speed * dt;
    let n = trip.n ?? 0;
    while (n < 47 && trip.points[n + 1][2] < trip.far) n++;
    trip.n = n;
    const [p, q] = [trip.points[n], trip.points[n + 1]], s = clamp((trip.far - p[2]) / (q[2] - p[2]), 0, 1), gone = trip.far / trip.long, inside = soft(trip.far / trip.climbs) * soft(left / trip.climbs), dir = [mix(p[3], q[3], s), mix(p[4], q[4], s)];
    const [aside, behind] = trip.slot, slips = 1 - soft(trip.far / 25), x = mix(p[0], q[0], s) - dir[1] * aside * inside + dir[0] * behind * inside + trip.shift[0] * slips, z = mix(p[1], q[1], s) + dir[0] * aside * inside + dir[1] * behind * inside + trip.shift[1] * slips;
    const rise = trip.top * soft((trip.far - runs) / trip.climbs) * soft((left - 1) / trip.climbs), base = mix(trip.start, trip.end, soft(gone)), y = Math.max(base, trip.far < runs || left < 1.5 ? -9 : land.at(x - you.x, z - you.z)[0]) + rise + long;
    const up = (y - one.y) / dt, want = Math.atan2(z - one.z, x - one.x), turns = around(want - one.way) * Math.min(1, 6 * dt), flying = trip.far > runs;
    // the wings: hard work to get up, long strokes on the way, and once more at the end, against the air
    const brakes = soft((26 - left) / 18), works = Math.max(1 - soft((trip.far - 30) / 60), brakes, 0.75);
    one.spread = Math.min(1, one.spread + 3.4 * dt);
    one.swing += (swing * (0.8 + 0.5 * Math.max(0, works - 0.75) * 4) * (kind === 'flamingo' ? 1 : left < 60 && left > 24 ? 0.15 : 1) - one.swing) * Math.min(1, 5 * dt);
    one.phase += TAU * beats * (0.92 + 0.35 * Math.max(0, works - 0.75) * 4) * dt;
    one.hold += ((left < 60 && left > 22 && kind !== 'flamingo' ? -0.05 : 0.1) - one.hold) * Math.min(1, 3 * dt);
    one.way += turns;
    one.roll += (clamp(Math.atan(turns / dt * one.speed / G), -0.9, 0.9) * inside - one.roll) * Math.min(1, 3 * dt);
    if (flying && !trip.up) { trip.up = true; one.mode = 'flies'; one.since = now; }
    one.climbs = flying ? clamp(0.6 * Math.atan2(up, Math.max(3, one.speed)), -0.25, 0.45) + 0.75 * soft((9 - left) / 8) : 0;
    if (!flying) {                   // it runs until it is fast enough
      [one.x, one.z] = [x - one.speed * Math.cos(one.way) * dt, z - one.speed * Math.sin(one.way) * dt];
      tread(one, dt);
    } else {
      Object.assign(one, { x, z, y: y - 0.045 * one.size * re(one.swing / 0.5, one.phase) });
      one.legs = Math.min(1, one.legs + (left < 20 ? -1.6 : 1.4) * dt);
      if (left < 20) one.legs = Math.max(0, one.legs);
      one.went += dt;
    }
    if (left < 9 && one.mode === 'flies') { one.mode = 'looks'; one.since = now; }
    hold(one, dt, 4);
    if (trip.far >= trip.long - 0.7) {
      Object.assign(one, { trip: null, legs: 0, went: 0, climbs: 0, x, z });
      one.speed = Math.min(1.1, one.speed);
      const c = Math.cos(one.way), s = Math.sin(one.way), { apart } = shins(one), hang = one.y - 0.93 * long;
      for (const foot of one.feet) { // both go down from where they hang
        const from = [x + 0.12 * long * c - apart * foot.side * s, z + 0.12 * long * s + apart * foot.side * c, hang];
        Object.assign(foot, { x: from[0], z: from[1], y: hang, s: 0.4, from, up: 0, tuck: 0 });
      }
      begin(one, 'looks', 2.5 + 3 * chance());
      if (ground(x, z)[1] > 0.005 && away(one) < 40) waders.rings.push([x, z, 0.6]);
      if (group.leaves) group.left = true;
    }
  }

  // The dance of the flamingos: they stretch, and turn their heads from side to side; and all that is a wave that runs through the flock.
  function dance(group, dt) {
    const { dance: on, birds } = group;
    if (!on) {
      if (group.kind !== 'flamingo' || group.mode !== 'calm' || now < group.next || hours.night > 0.4 || weather.rain > 0.3) return;
      const near = Math.min(...birds.map(away));
      group.next = now + 45 + 50 * chance();
      if (near < HABITS.flamingo.shy[0] * ease()) return;
      group.dance = { since: now, way: TAU * chance(), lasts: 15 };
      if (near < 160) for (const k of [0, 3, 6]) if (birds[k]) sing(birds[k], 'flamingo');
      return;
    }
    const s = now - on.since;
    for (const one of birds) {
      const along = (one.x - group.x) * Math.cos(on.way) + (one.z - group.z) * Math.sin(on.way), here = s - (along + 7) / 4.2; // it goes through them at 4.2 m/s
      if (here < 0 || here > on.lasts - 3.5) { one.dances = null; continue; }
      if (one.mode !== 'stands') begin(one, 'stands', 3);
      one.until = Math.max(one.until, now + 1);
      one.dances = { turn: re(0.95, TAU * 0.85 * here) * soft(here / 1.2), salutes: Math.max(0, ...[5, 8.5].map((at) => soft((here - at) / 0.35) * soft((at + 1.5 - here) / 0.4))) };
    }
    if (s > on.lasts + 4) { group.dance = null; for (const one of birds) one.dances = null; }
  }

  function live(group, dt) {
    const { kind, birds, home } = group, { shy: [, goes, flies] } = HABITS[kind], near = Math.min(...birds.map(away)), much = ease();
    dance(group, dt);
    if (group.mode === 'calm') {
      group.pressed = Math.max(0, (group.pressed ?? 0) + (near < goes * much && you.pace > 0.3 ? 1 : -0.5) * dt);
      const chased = others && birds.some((one) => Math.hypot(one.x - others.x, one.z - others.z) < 5 + 1.6 * others.speed);
      if (near < flies * much || group.pressed > PATIENCE || chased) launch(group, chased && near >= flies * much ? others : you);
      else if (kind === 'flamingo') { // they drift along while they eat
        group.drift += 0.05 * Math.sin(0.05 * now + TAU * group.own) * dt;
        const x = group.x + 9 * Math.cos(group.drift), z = group.z + 9 * Math.sin(group.drift);
        if (!(group.asks > now)) { group.asks = now + 1.5; group.goes = Boolean(footing(kind, x, z)); if (!group.goes) group.drift += 1.1; }
        if (group.goes && hours.night < 0.7) { group.x += 0.05 * Math.cos(group.drift) * dt; group.z += 0.05 * Math.sin(group.drift) * dt; }
        if (near < 130 && chance() < dt / 7) sing(birds[Math.floor(chance() * birds.length)], 'gaggle');
      }
    } else if (birds.every((one) => !one.trip)) Object.assign(group, { mode: 'calm', next: now + 30 + 50 * chance() });
    for (const one of birds) (one.trip ? fly : stand)(one, dt);
    Object.assign(home, { x: group.x, z: group.z });
    if (kind !== 'flamingo') return;
    for (let i = 0; i < birds.length; i++) for (let j = 0; j < i; j++) {           // nobody stands in another
      const a = birds[i], b = birds[j], dx = a.x - b.x, dz = a.z - b.z, off = Math.hypot(dx, dz);
      if (off > 0.62 || off < 1e-4 || a.trip || b.trip) continue;
      const by = 0.8 * (0.62 - off) * dt / off;
      a.x += dx * by; a.z += dz * by; b.x -= dx * by; b.z -= dz * by;
    }
  }

  // Where the sun warms the meadows, the air rises, and some of the storks with it: round and round, and hardly ever a beat of a wing.
  const kettle = { there: 0, x: 0, z: 0, looks: 0, to: null, birds: [] }, soaring = { ...POSES.stork.flies(), pitch: 0.03 }, neck = fold('stork', soaring);
  function soar(dt, seen) {
    if (now > kettle.looks) {
      kettle.looks = now + 2;
      const a = Math.atan2(kettle.z - you.z, kettle.x - you.x) + (chance() - 0.5), x = you.x + KETTLE.away * Math.cos(a), z = you.z + KETTLE.away * Math.sin(a);
      kettle.lasts = shared.uSun.value[1] > 0.4 && shared.uHour.value[3] > 0.5 && weather.rain < 0.1 && shareOf('meadow', you.x, you.z) > 0.6 && land.survey(x, z)[0] > 0.5;
      if (kettle.there === 0) Object.assign(kettle, { x, z });
      if (kettle.lasts) kettle.to = [x, z];
    }
    kettle.there = clamp(kettle.there + (kettle.lasts ? dt : -dt) / 24, 0, 1); // they come from so high up that you do not see them come
    kettle.birds = [];
    if (Math.hypot(kettle.x - you.x, kettle.z - you.z) > 190) kettle.there = 0; // left behind
    if (!kettle.there) return;
    const [x, z] = kettle.to ?? [kettle.x, kettle.z], far = Math.hypot(x - kettle.x, z - kettle.z), { round, many, high: [low, top] } = KETTLE, { flies } = HABITS.stork;
    if (far > 1) { kettle.x += (x - kettle.x) / far * Math.min(1.8, far) * dt; kettle.z += (z - kettle.z) / far * Math.min(1.8, far) * dt; }
    for (let n = 0; n < many; n++) {
      const own = 1.9 * n, r = round * (0.75 + 0.16 * n), a = flies / r * now + 2.4 * n, dx = kettle.x + r * Math.cos(a) - you.x, dz = kettle.z + r * Math.sin(a) - you.z;
      const y = mix(low, top, 0.5 + 0.5 * Math.cos(0.021 * now + own)) + 240 * (1 - soft(kettle.there)), beat = soft(3 * Math.cos(0.13 * now + 2 * own) - 2.2);
      kettle.birds.push({ kind: 'stork', dx, y, dz, away: Math.hypot(dx, y - you.eye, dz), mode: 'soars', dances: false });
      if (!seen(dx, dz, 3 + y)) continue;
      const long = flocks.stork.kind.legs[0] + flocks.stork.kind.legs[1], back = [-0.975 * long, -0.06, 0.03];
      flocks.stork.put({
        at: [dx, y, dz], way: a + TAU / 4, roll: Math.atan(flies * flies / G / r), ...soaring, neck, phase: TAU * 2.4 * now + own, swing: 0.03 + 0.4 * beat, hold: 0.07, spread: 1,
        left: [back[0], back[1], -back[2], 2.95], right: [...back, 2.95], size: 1, sun: 1, level: shared.uTide.value,
      });
    }
  }

  /** Hands one to what draws it. */
  function show(one, seen) {
    const { kind, size, feet, long } = one, { reach } = HABITS[kind], dx = one.x - you.x, dz = one.z - you.z, off = Math.hypot(dx, dz);
    if (off > reach + 30 || !seen(dx, dz, 3 + (one.trip ? one.y : 0))) return;
    const c = Math.cos(one.way), s = Math.sin(one.way), { apart } = shins(one);
    const [left, right] = feet.map((foot) => {
      const x = foot.x - one.x, z = foot.z - one.z, on = [x * c + z * s, foot.y - one.y, z * c - x * s], hang = clamp(3.2 * foot.up / one.size, 0, 0.9);
      const lame = [0.03 * size, -0.2 * long, 0.4 * apart * foot.side], back = [-0.975 * long, (-0.05 + 0.012 * Math.sin(one.phase + foot.side)) * size, 0.6 * apart * foot.side], t = soft(foot.tuck);
      const down = one.trip?.up ? [0.12 * long, -0.93 * long, apart * foot.side] : on, there = on.map((_, n) => mix(mix(down[n], lame[n], t), back[n], soft(one.legs)));
      if (one.legs > 0 && one.legs < 1) { const far = Math.hypot(...there), most = 0.985 * long; if (far > most) for (let n = 0; n < 3; n++) there[n] *= most / far; } // on a bow, not through itself
      return [...there.map((v) => v / size), mix(Math.max(hang, 1.1 * t), 2.95, soft(one.legs))];
    });
    // what is under it, and where its shadow falls, does not change from one frame to the next: that is found out a few times a second, or as it moves on
    if (!(one.seen > now) || Math.abs(one.x - one.where[0]) + Math.abs(one.z - one.where[1]) > (off < 50 ? 0.12 : 1.5)) {
      const here = land.at(dx, dz), [h] = here, [level] = water.at(dx, dz, h);
      one.sun = sunlit(dx, one.y, dz);
      const dark = off < (one.trip ? 90 : 50) && one.sun * shared.uBeam.value > 0.01, [high, gx, gz, gloom, rock] = dark ? fall(dx, one.y, dz, 0.2, here) : [0, 0, 0, 0];
      Object.assign(one, { level: level > h ? level : shared.uTide.value, fall: [high - gx * you.x - gz * you.z, gx, gz, gloom, rock], where: [one.x, one.z], seen: now + 0.25 + 0.2 * chance() });
    }
    const [high, gx, gz, gloom, rock] = one.fall;
    flocks[kind].put({
      at: [dx, one.y, dz], size: size * soft((reach + 25 - off) / 25), way: one.way, pitch: one.pitch, roll: one.roll, bill: one.bill, turn: one.turn, comes: one.comes, leaves: one.leaves, hides: one.hides, neck: one.neck,
      phase: one.phase, swing: one.swing, hold: one.hold, spread: soft(one.spread), left, right, sun: one.sun, fall: [high + gx * you.x + gz * you.z, gx, gz, gloom, rock], level: one.level,
    });
  }

  const waders = {
    meshes: kinds.map((kind) => flocks[kind].mesh), shadows: kinds.map((kind) => flocks[kind].darkness),
    calls: [], dips: [], rings: [],  // since the last frame: who calls (see `sing` in sound.js); where a bill went into the water; and where that was touched: [[x, z, how hard]]
    get groups() { return groups; },
    kettle,
    /** All of them that are about: [{ kind, dx, y, dz, away, mode, dances }]. */
    get about() { return groups.flatMap(({ birds }) => birds.map((one) => ({ kind: one.kind, dx: one.x - you.x, y: one.y, dz: one.z - you.z, away: away(one), mode: one.trip ? 'flies' : one.mode, dances: Boolean(one.dances) }))).concat(kettle.birds); },
    /** Who of them you have before your eyes, near enough to tell what it is, if that is none of those you `know`. */
    meets(know) {
      const strange = kinds.filter((kind) => !know(kind)), seen = view();
      return strange.find((kind) => groups.some((group) => group.kind === kind && group.birds.some((one) => away(one) < HABITS[kind].known && seen(one.x - you.x, one.z - you.z, -0.5))))
        ?? (!know('soaring') && kettle.there === 1 && kettle.birds.some((one) => one.away < 85) ? 'soaring' : undefined);
    },

    /** Something falls down there, or somebody runs by. */
    startle(x, z, reach = 1) { for (const group of groups) if (group.birds.some((one) => Math.hypot(one.x - x, one.z - z) < 12 * reach)) launch(group, { x, z }); },

    /** `growing`: the trees near you; `dog`: null, or where it is and how fast. */
    step(walker, growing, dog, t, dt) {
      [you, trees, others, now] = [walker, growing, dog, t];
      waders.calls = [];
      waders.dips = [];
      waders.rings = [];
      look(kinds[turn = (turn + 1) % kinds.length]);
      const seen = view();
      for (const kind of kinds) flocks[kind].clear();
      for (const group of groups) {
        live(group, dt);
        if (!(group.sorts > now)) { group.sorts = now + 0.5; group.order = [...group.birds].sort((a, b) => Math.hypot(a.x - you.x, a.z - you.z) - Math.hypot(b.x - you.x, b.z - you.z)); } // the nearest are drawn with all their feathers
        for (const one of group.order) show(one, seen);
      }
      soar(dt, seen);
      for (const kind of kinds) flocks[kind].done();
    },
  };
  return waders;
}
