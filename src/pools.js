import { Vector3 } from 'three';
import { keep, pouch } from './buried.js';
import { makeDwellers } from './dwellers.js';
import { later } from './later.js';
import { GRAIN, HALF, MANY, NONE } from './ledges.js';
import { approach, around, mix, over } from './moves.js';
import { scatter, TAU, vacuum } from './psi.js';
import { shake } from './shake.js';
import { calm, GAZE } from './walker.js';
import { water } from './water.js';
import { shared, sunlit, view } from './world.js';

// Who lives in the pools that stay on the rocks at low tide, what they do there, and what you do. (Where these are is told in
// ledges.js, and how all of it looks in rock.js and dwellers.js.) You kneel down and keep still, until they have forgotten you.
// Then you can dip in a finger: some shut, some run, and some are curious.

const NEAR = 17;                   // m, from the middle of a ledge, from where on somebody is there
const SMALL = 6.5, FINE = 2;       // m, from there you see those that are small, and each arm of the large ones
const LEAST = [0.35, 0.07], MOST = 10; // m² and m: in smaller pools nobody lives for long; and so many pools of a ledge
const REACH = calm ? 1.4 : 3, ARM = 1.05; // m, from where you go to a pool, and how far your hand gets
const OVER = 0.45, BEFORE = 0.26;   // m, where your eyes are: over the water, and before what you look at
const DRY = 0.1, INTO = 1.05;      // m, how far from the water your knees are, and how far out you look from there
const LEAN = 0.92;                 // m, no farther
const TIP = 0.034;                 // m, how deep your finger goes
const DIPS = 0.34;                 // s, until your finger is where it wants to go
const FLOOD = [0.05, 0.17];        // m of sea over a pool: then it is one no more, and then you had better get up
const EBBS = 0.011;                // m/s, how fast a wave is forgotten: later than the next one comes
const INCH = 26;                   // px, how far beside something you may press

/**
 * All of them. How many there are to a square metre of pool, and `about` the pools on all of a ledge; how large they are, m; in how
 * much water, m; how high they sit on the rock where there is no pool, m above the still sea; how much room each wants, in its own
 * sizes; on what it sits. How far they can be seen, m. Their name, what there is to know about them, what you feel, and what to say of
 * them on a postcard, and how much that is worth. How `shy` they are: in how many times the distance of others they flee.
 */
export const LIVES = {
  wrack: { per: 0.5, about: 22, size: [0.18, 0.32], deep: [0.05, 1], high: [-0.34, 0.03], room: 0.55, on: 'rock', far: 14,
    words: ['bladder wrack', 'bubbles of air carry it up to the light'], feels: 'smooth and cool as wet leather', card: ['bubbles of air carry it up to the light', 4] },
  ribbons: { per: 1.5, about: 16, size: [0.08, 0.16], deep: [0.03, 1], high: [-0.2, 0.14], room: 0.6, on: 'rock', far: 10,
    words: ['gutweed', 'it blows itself up with the oxygen it makes'], feels: 'soft as wet hair', card: ['soft as wet hair', 4] },
  urchin: { per: 1.1, about: 0, size: [0.055, 0.078], deep: [0.1, 1], room: 0.95, on: 'rock', far: SMALL,
    words: ['a sea urchin', 'over the years it has ground its own hollow into the rock'], feels: 'its spines lean towards your finger', card: ['its spines lean towards my finger', 9] },
  snakelocks: { per: 1.2, about: 0, size: [0.034, 0.05], deep: [0.09, 1], room: 1.8, on: 'rock', far: SMALL,
    words: ['a snakelocks anemone', 'the green in its arms are algae    they feed it with sunlight'], feels: 'it holds on to you    with harpoons too small to hurt', card: ['an animal, a flower, and a garden', 8] },
  beadlet: { per: 2.8, about: 22, size: [0.024, 0.038], deep: [0.04, 1], high: [-0.25, 0.16], room: 1.4, on: 'rock', far: SMALL,
    words: ['a beadlet anemone', 'red jelly while the tide is out, a flower when the water is back'], feels: 'it holds on to you for a moment    then it shuts', card: ['a flower, until something touches it', 7] },
  star: { per: 0.45, about: 0, size: [0.09, 0.16], deep: [0.05, 1], room: 0.6, on: 'rock', far: SMALL,
    words: ['a starfish', 'it has an eye at the end of every arm'], feels: "rough as a cat's tongue", card: ['it has an eye at the end of every arm', 10] },
  limpet: { per: 3.5, about: 74, size: [0.026, 0.05], deep: [0.02, 0.4], high: [-0.2, 0.42], room: 0.55, on: 'rock', far: SMALL,
    words: ['a limpet', 'at high tide it goes grazing, and then home to the very same spot'], feels: "it does not give way by a hair's breadth", card: ['it always comes home to the very same spot', 5] },
  winkle: { per: 3, about: 46, size: [0.017, 0.028], deep: [0.01, 0.4], high: [-0.1, 0.46], room: 0.6, on: 'rock', far: 0.8 * SMALL,
    words: ['a periwinkle', 'it shuts its door and waits for the sea, for weeks if it must'], feels: 'it has shut its door', card: ['it waits for the sea, for weeks if it must', 4] },
  hermit: { per: 0.9, about: 0, size: [0.04, 0.066], deep: [0.04, 1], far: SMALL, shy: 0.9,
    words: ['a hermit crab', 'whenever it has grown it must find itself a larger house'], feels: 'nobody home', card: ['it lives in a house that somebody else built', 10] },
  goby: { per: 0.55, about: 0, size: [0.07, 0.11], deep: [0.06, 1], far: SMALL, shy: 1.7,
    words: ['a frillfin goby', 'at high tide it learns the rocks by heart, to leap home from pool to pool'], feels: 'too quick for you', card: ['it knows every pool here by heart', 9] },
  crab: { per: 0.3, about: 0, size: [0.055, 0.085], deep: [0.06, 1], far: SMALL, shy: 1.9,
    words: ['a shore crab', 'the empty crabs on the beach are only the clothes it grew out of'], feels: 'it would rather not', card: ['it did not want its picture taken', 10] },
  prawn: { per: 1.9, about: 0, size: [0.045, 0.062], deep: [0.07, 1], far: 0.7 * SMALL, shy: 1.1,
    words: ['a prawn', 'clear as glass    hold a finger still in the water, and it comes'], feels: 'too quick for you    keep your finger still', card: ['clear as glass, and very curious', 9] },
};
const ALL = Object.keys(LIVES);
/** How many of each can be drawn at once, near you and farther away. */
const ROOM = { wrack: [9, 34], ribbons: 64, urchin: [9, 24], snakelocks: [12, 26], beadlet: [24, 70], star: 14, limpet: 130, winkle: 100, hermit: 20, goby: 14, crab: 10, prawn: 34, hand: 1 };

const { sin, cos, hypot, atan2, max, min, floor, PI } = Math;
const within = (v, least, most) => min(most, max(least, v));
const ease = (now, to, rate, dt) => now + (to - now) * (1 - Math.exp(-rate * dt));
const far = (a, b) => hypot(a.x - b.x, a.z - b.z);

/** The bed at a place on a ledge, m from its middle: how high it is, how it rises both ways, and whether sand lies there. */
function bed({ rock, sand }, a, b) {
  const [na, nb] = MANY, u = within((a + HALF[0]) / GRAIN, 0, na - 1.001), v = within((b + HALF[1]) / GRAIN, 0, nb - 1.001), i = floor(u), j = floor(v), n = j * na + i, p = u - i, q = v - j;
  const top = (k) => max(rock[k], sand[k]), one = top(n), two = top(n + 1), three = top(n + na), four = top(n + na + 1);
  const west = one + q * (three - one), east = two + q * (four - two);
  return [west + p * (east - west), (east - west) / GRAIN, ((1 - p) * (three - one) + p * (four - two)) / GRAIN, sand[n] > rock[n]];
}
/** The grain at a place on a ledge, or −1. */
function grain(a, b) {
  const [na, nb] = MANY, i = Math.round((a + HALF[0]) / GRAIN), j = Math.round((b + HALF[1]) / GRAIN);
  return i < 0 || j < 0 || i >= na || j >= nb ? -1 : j * na + i;
}
const inWorld = ({ ledge, c, s }, a, b) => [ledge.x + a * c - b * s, ledge.z + a * s + b * c];
const onLedge = ({ ledge, c, s }, x, z) => { const dx = x - ledge.x, dz = z - ledge.z; return [dx * c + dz * s, dz * c - dx * s]; };

/** Decides who lives where on a ledge, always in the same way. */
export function* settle(site) {
  const { ledge, pools, rock, sand, level } = site, [na, nb] = MANY, lives = [];
  let dice = 0;
  const chance = () => scatter(ledge.own * 57.3 + dice++ * 1.317 + 11);
  site.c = cos(ledge.way);
  site.s = sin(ledge.way);
  site.homes = pools.filter(({ area, deep }) => area > LEAST[0] && deep > LEAST[1]).slice(0, MOST);

  /** One of a kind moves in at a grain, if it likes it there. */
  function move(kind, n, pool) {
    const { size: [least, most], deep, high, room = 0, on } = LIVES[kind], i = n % na, a = (i + chance() - 0.5) * GRAIN - HALF[0], b = ((n - i) / na + chance() - 0.5) * GRAIN - HALF[1];
    const [y, ga, gb, sandy] = bed(site, a, b), size = least + (most - least) * chance(), steep = hypot(ga, gb), r = room * size;
    if ((on === 'rock' && sandy) || steep > 1.6) return false;
    if (pool ? pool.level - y < deep[0] || pool.level - y > deep[1] : y < high[0] || y > high[1]) return false;
    if (r && lives.some((one) => one.r && hypot(one.a - a, one.b - b) < one.r + r)) return false;
    const own = chance();
    lives.push({
      kind, a, b, y, ga, gb, size, r, own, pool, home: [a, b], way: on === 'rock' && !pool ? atan2(-gb, -ga) + 1.2 * (own - 0.5) : TAU * own,
      hue: 26 * (chance() - 0.5), bright: 0.82 + 0.36 * chance(), shut: pool ? 0 : 1, beat: TAU * own, speed: 0, sun: 1, lit: 0, shown: 1, level: NONE, stir: 0, mode: 'rest', until: 3 * own, shies: 0, touched: -99,
    });
    return true;
  }
  for (const pool of site.homes) {
    pool.now = pool.high = pool.level;
    for (const kind of ALL) for (let left = floor(min(5, pool.area) * LIVES[kind].per + 0.35 + 0.65 * chance()); left > 0; left--) {
      for (let k = 0; k < 14 && !move(kind, pool.cells[floor(chance() * pool.cells.length)], pool); k++);
    }
    yield;
  }
  for (const kind of ALL) for (let left = LIVES[kind].about; left > 0; left--) {
    for (let k = 0; k < 12; k++) {
      const n = floor(chance() * na * nb);
      if (rock[n] > sand[n] + 0.02 && level[n] === NONE && move(kind, n, null)) break;
    }
  }
  site.lives = lives;
}

/** `rock`: see rock.js. */
export function makePools(camera, hud, sound, rock) {
  const folk = makeDwellers(ROOM), spot = new Vector3();
  let site = null, you = null, now = 0, dice = 0, turn = 0;       // the ledge you are at; and whose turn it is to be looked at
  let act = null, goal = null, will = null, then = null, up = false, down = false, moving = false, rested = false;
  let finger = null, arm = null, gazed = null, since = 0, asked = false, knelt = pouch.met.length > 0, trodden = 0, crackles = 0;
  const told = { still: knelt, finger: knelt, sea: false }, felt = new Set();
  const chance = () => scatter(dice++ * 1.618 + 3.3);
  const say = (text, seconds = 6) => hud.say([{ text, y: 0.7, size: 10 }], seconds);

  // ——— what they do ———

  /** Whether one can get from where it is to a place in its pool without leaving the water. */
  function passes(one, a, b) {
    const steps = Math.ceil(hypot(a - one.a, b - one.b) / 0.04), { pool } = one, [least] = LIVES[one.kind].deep;
    for (let k = 1; k <= steps; k++) {
      const x = mix(one.a, a, k / steps), z = mix(one.b, b, k / steps), n = grain(x, z);
      if (n < 0 || site.level[n] !== pool.level || pool.level - max(site.rock[n], site.sand[n]) < 0.8 * least) return false;
    }
    return true;
  }
  /** Somewhere it could go, `least` to `most` metres off, and away `from` a place if there is one. */
  function wander(one, least, most, from) {
    for (let k = 0; k < 12; k++) {
      const e = TAU * chance(), r = least + (most - least) * chance() * (1 - k / 16), a = one.a + r * cos(e), b = one.b + r * sin(e);
      if (from && hypot(a - from[0], b - from[1]) < hypot(one.a - from[0], one.b - from[1]) + 0.35 * r) continue;
      if (passes(one, a, b)) return [a, b];
    }
    return null;
  }
  const becomes = (one, mode, seconds) => { one.mode = mode; one.until = now + seconds; };
  /** It stands on the bed, wherever that is. */
  function lies(one, dt, high = 0) {
    const [y, ga, gb] = bed(site, one.a, one.b);
    one.y = high ? ease(one.y, y + high, 9, dt) : y;
    one.ga = ease(one.ga, within(ga, -1, 1), 9, dt);
    one.gb = ease(one.gb, within(gb, -1, 1), 9, dt);
  }
  /** Walks to a place on the bed, at most so fast. `aside`: as crabs do. Tells whether it is there. */
  function walks(one, [a, b], most, dt, aside = false) {
    const da = a - one.a, db = b - one.b, left = hypot(da, db), course = atan2(db, da);
    const turns = aside ? [around(course - PI / 2 - one.way), around(course + PI / 2 - one.way)].sort((p, q) => Math.abs(p) - Math.abs(q))[0] : around(course - one.way);
    one.way += turns * (1 - Math.exp(-(aside ? 10 : 3.6) * dt));
    one.speed = ease(one.speed, min(most, 5 * left) * max(0, cos(turns)), 9, dt);
    const step = min(left, one.speed * dt);
    if (left > 1e-4) { one.a += step * da / left; one.b += step * db / left; }
    one.beat += TAU * step / (0.6 * one.size);
    return left - step < 0.006;
  }
  /** How deep it is under water, m. */
  const under = (one) => (one.pool ? one.pool.now : one.level) - one.y;

  const sways = (one, dt) => {     // weed: up in the water as far as that goes
    const goal = 1 - within(under(one) / (0.95 * one.size), 0, 1);
    one.shut = ease(one.shut, goal, 1.8, dt);
    one.beat += (0.8 + 0.9 * one.stir) * dt;
  };
  const blooms = (one, dt) => {    // anemones: open under water, and one of them cannot shut
    const wants = under(one) < 0.6 * one.size || one.until > now ? (one.kind === 'snakelocks' ? 0.5 : 1) : 0;
    one.shut = ease(one.shut, wants, wants > one.shut ? 2.6 : 0.3, dt);
    one.beat += (0.75 + 1.2 * one.stir) * dt;
  };
  const bristles = (one, dt) => { one.beat += (0.35 + 2.4 * one.stir) * dt; };
  const creeps = (reach, slow) => (one, dt) => { // so slowly that you only see it if you look away
    const e = now / slow + TAU * one.own, [a, b] = one.home, da = -reach * sin(e), db = reach * 0.6 * cos(2 * e);
    if (one.away > FINE || one.touched > now - 20) return;
    const [x, z] = [a + reach * cos(e), b + reach * 0.3 * sin(2 * e)], n = grain(x, z);
    if (n < 0 || site.sand[n] > site.rock[n]) return;
    one.a = ease(one.a, x, 0.5, dt);
    one.b = ease(one.b, z, 0.5, dt);
    if (one.kind === 'star') one.shut = 0.5 + 0.5 * sin(0.11 * now + 9 * one.own);
    else one.way += around(atan2(db, da) - one.way) * (1 - Math.exp(-0.6 * dt));
    lies(one, dt);
  };
  const carries = (one, dt) => {   // a house on its back
    if (one.mode === 'in') { if (now > one.until) becomes(one, 'rest', 1 + 3 * chance()); } else if (one.mode === 'rest') {
      one.speed = 0;
      if (now > one.until) { one.to = wander(one, 0.06, 0.4); becomes(one, one.to ? 'walk' : 'rest', one.to ? 15 : 3); }
    } else if (walks(one, one.to, 0.022 + 0.016 * one.own, dt) || now > one.until) becomes(one, 'rest', 1.5 + 7 * chance());
    one.shut = ease(one.shut, Number(one.mode === 'in'), one.mode === 'in' ? 18 : 1.2, dt);
    lies(one, dt);
  };
  const lurks = (one, dt) => {     // on the bottom, and then somewhere else
    if (one.mode === 'dart') {
      const [a, b] = one.to, left = hypot(a - one.a, b - one.b);
      one.way += around(atan2(b - one.b, a - one.a) - one.way) * (1 - Math.exp(-22 * dt)) * Number(left > 0.02);
      one.a = ease(one.a, a, 7, dt);
      one.b = ease(one.b, b, 7, dt);
      one.beat += 44 * dt;
      one.stir = 1;
      lies(one, dt, 0.03);
      if (left < 0.01) becomes(one, 'rest', one.shies ? 6 + 8 * chance() : 4 + 16 * chance());
    } else {
      one.beat += 1.7 * dt;
      lies(one, dt, 0.002);
      if (now > one.until) { one.to = wander(one, 0.05, 0.22); one.shies = false; becomes(one, one.to ? 'dart' : 'rest', 3); }
    }
  };
  const prowls = (one, dt) => {    // sideways, from under one stone to under the next
    if (one.mode === 'run') { if (walks(one, one.to, 0.5, dt, true) || now > one.until) becomes(one, 'hide', 5 + 9 * chance()); } else if (one.mode === 'walk') {
      if (walks(one, one.to, 0.07 + 0.05 * one.own, dt, true) || now > one.until) becomes(one, 'rest', 1 + 5 * chance());
    } else {
      one.speed = 0;
      one.beat += one.mode === 'rest' ? 1.3 * dt : 0;
      if (now > one.until) { one.to = wander(one, 0.1, 0.5); becomes(one, one.to ? 'walk' : 'rest', one.to ? 12 : 3); }
    }
    one.shut = ease(one.shut, one.mode === 'hide' ? 0.8 : 0, one.mode === 'hide' ? 7 : 1.5, dt);
    lies(one, dt);
  };
  /** Each has its own place about your fingertip. */
  const calls = (one) => finger?.in && !finger.on && finger.pool === one.pool && now - finger.at > 1.4 + 3.4 * one.own && now > one.shies && hypot(finger.a - one.a, finger.b - one.b) < 1.3;
  const hovers = (one, dt) => {    // on tiptoe over the bottom, or through the water
    one.picks = false;
    if (one.mode === 'flee') {     // with a beat of its tail, backwards
      const [a, b] = one.to, left = one.until - now;
      one.a = ease(one.a, a, 8, dt);
      one.b = ease(one.b, b, 8, dt);
      one.shut = ease(one.shut, Number(left > 0.45), left > 0.45 ? 30 : 6, dt);
      one.y = ease(one.y, bed(site, one.a, one.b)[0] + 0.25 * one.size, 3, dt);
      if (left < 0) becomes(one, 'rest', 1 + 3 * chance());
      return;
    }
    one.shut = ease(one.shut, 0, 6, dt);
    if (calls(one)) {
      const e = one.own * 47, out = 0.01 + 0.4 * one.size, a = finger.a + out * cos(e), b = finger.b + out * sin(e), y = finger.y - 0.012 * one.own - 0.004, left = hypot(a - one.a, b - one.b, y - one.y);
      const step = min(left, min(0.12, 2.4 * left + 0.004) * dt), nigh = left < 0.012;
      if (left > 1e-4) { one.a += step * (a - one.a) / left; one.b += step * (b - one.b) / left; one.y += step * (y - one.y) / left; }
      one.way += around((left > 0.06 ? atan2(b - one.b, a - one.a) : e + PI) - one.way) * (1 - Math.exp(-5 * dt));
      one.y = max(one.y, bed(site, one.a, one.b)[0] + 0.12 * one.size);
      one.beat += (nigh ? 7 : 15) * dt;
      one.ga = ease(one.ga, 0, 4, dt);
      one.gb = ease(one.gb, 0, 4, dt);
      one.picks = nigh;
      becomes(one, 'rest', 0.4);
      return;
    }
    if (one.mode === 'walk') {
      if (walks(one, one.to, 0.045, dt) || now > one.until) becomes(one, 'rest', 1 + 6 * chance());
      one.beat += 2 * dt;
    } else {
      one.beat += 1.6 * dt;
      if (now > one.until) { one.to = wander(one, 0.05, 0.35); becomes(one, one.to ? 'walk' : 'rest', one.to ? 9 : 3); }
    }
    lies(one, dt, 0.2 * one.size);
  };
  const DOES = {
    wrack: sways, ribbons: sways, snakelocks: blooms, beadlet: blooms, urchin: bristles, star: creeps(0.05, 90), limpet: () => {}, winkle: creeps(0.035, 34), hermit: carries, goby: lurks, crab: prowls, prawn: hovers,
  };

  /** Something frightens whoever is so near to (a, b), m. */
  function frighten(a, b, reach) {
    for (const one of site.lives) {
      const { shy } = LIVES[one.kind];
      if (!shy || one.away > SMALL || hypot(one.a - a, one.b - b) > reach * shy) continue;
      flees(one, [a, b]);
    }
  }
  function flees(one, from) {
    if (one.kind === 'hermit') { becomes(one, 'in', 3 + 6 * one.own + chance()); return; }
    if (one.mode === 'flee' || one.mode === 'dart' || one.mode === 'run') return;
    const [least, most, seconds, mode] = { prawn: [0.16, 0.5, 0.8, 'flee'], goby: [0.3, 0.9, 2, 'dart'], crab: [0.25, 0.8, 4, 'run'] }[one.kind];
    one.to = wander(one, least, most, from) ?? wander(one, 0.04, 0.2);
    one.shies = one.kind === 'prawn' ? now + 2.2 + 3 * one.own : true;
    if (one.to) becomes(one, mode, seconds);
    const [da, db] = [from[0] - one.a, from[1] - one.b];
    if (one.to && one.kind === 'prawn' && hypot(da, db) > 0.01) one.way = atan2(db, da); // whatever it flees from, it keeps its eyes on it
  }

  // ——— what you see ———

  /** Where the light leaves the water that comes to you from something under it, as an offset from you. */
  function lifted(dx, y, dz, level) {
    const { x: ex, y: ey, z: ez } = camera.position, deep = level - y;
    if (deep <= 0) return [dx, y, dz];
    const ox = dx - ex, oz = dz - ez, off = hypot(ox, oz) + 1e-4, high = max(0.05, ey - level);
    let x = off * high / (high + deep / 1.33);
    for (let n = 0; n < 4; n++) { const s = x / hypot(x, high) / 1.33; x = off - deep * s / Math.sqrt(1 - s * s); }
    return [ex + ox / off * x, level, ez + oz / off * x];
  }
  /** Whether the rim of its pool hides one: between it and the water its light has to pass over the rock. */
  function hidden(one, dx, dz, level) {
    const top = one.y + 0.4 * one.size, deep = level - top;
    if (deep < 0.01) return false;
    const [x, , z] = lifted(dx, top, dz, level), a = (x - dx) * site.c + (z - dz) * site.s, b = (z - dz) * site.c - (x - dx) * site.s;
    return [0.3, 0.55, 0.8, 1].some((s) => bed(site, one.a + s * a, one.b + s * b)[0] > top + s * deep + 0.008);
  }
  /** How much of the lamp's light gets to a place past the rocks. */
  function open(a, b, y) {
    const [lx, ly, lz] = shared.uLamp.value, low = hypot(lx, lz);
    if (low < 1e-3) return 1;
    const la = (lx * site.c + lz * site.s) / low, lb = (lz * site.c - lx * site.s) / low, rise = ly / low;
    let most = -1;
    for (let d = 0.05; d < 1.8; d *= 1.5) most = max(most, (bed(site, a + la * d, b + lb * d)[0] - y - 0.015 - rise * d) / (0.012 + 0.05 * d));
    return 0.5 - 0.5 * sin(within(most, -1, 1) * PI / 2);
  }
  /** Where one is on the screen, −1..1 each way, and how far from your eyes. */
  function look(one) {
    const [x, z] = inWorld(site, one.a, one.b);
    spot.set(...lifted(x - you.x, one.y + 0.25 * one.size, z - you.z, one.pool ? one.pool.now : one.level));
    const away = spot.distanceTo(camera.position);
    spot.project(camera);
    return Math.abs(spot.z) > 1 ? null : { x: spot.x, y: spot.y, away };
  }
  /** What of a pool's water is at a place on the screen: { pool, x, z, h, a, b, away }, if there is any. */
  function waterAt(at) {
    if (!site?.lives) return null;
    const { x: ex, y: ey, z: ez } = camera.position, way = spot.set(at.x, at.y, 0.5).unproject(camera).sub(camera.position).normalize();
    let best = null;
    if (way.y < -0.05) for (const pool of site.homes) {
      const along = (pool.now - ey) / way.y, x = you.x + ex + along * way.x, z = you.z + ez + along * way.z, [a, b] = onLedge(site, x, z), n = grain(a, b);
      if (n < 0 || along > 7 || site.level[n] !== pool.level || pool.high > pool.level + FLOOD[0] || along > (best?.along ?? 9)) continue;
      best = { pool, x, z, h: pool.now, a, b, along };
    }
    if (!best) return null;
    for (let s = 0.4; s < 0.97; s += 0.08) { // no rock may stand before it
      const along = s * best.along, [a, b] = onLedge(site, you.x + ex + along * way.x, you.z + ez + along * way.z);
      if (grain(a, b) >= 0 && bed(site, a, b)[0] > ey + along * way.y) return null;
    }
    best.away = far(best, you);
    return best;
  }

  /** The first time you meet one of a kind: its name, and what there is to know about it, or what you `feel`. */
  function meet(kind, feels) {
    const { words: [name, more] } = LIVES[kind], first = !pouch.met.includes(kind);
    if (first) {
      pouch.met.push(kind);
      sound()?.meet();
      keep(you);
    }
    hud.say([{ text: name, y: 0.76, size: 17 }, { text: feels ?? more, y: 0.84, size: 10 },
      ...(first && pouch.met.length === ALL.length ? [{ text: 'now you know them all', y: 0.9, size: 10 }] : [])], 7);
  }
  /** Whoever you have not met, and look at for a while. */
  function gaze(dt) {
    let best = null, least = 0.4;
    for (const one of site.lives) {
      if (one.away > 1.6 || one.shown < 0.7 || pouch.met.includes(one.kind) || one.mode === 'in' || one.mode === 'hide') continue;
      const at = look(one), off = at ? hypot(at.x * min(1, camera.aspect), at.y) : 9;
      if (off < least) { least = off; best = one.kind; }
    }
    since = best === gazed ? since + dt : 0;
    gazed = best;
    if (best && since > 1.1 && hud.quiet) meet(best);
  }

  // ——— what you do ———

  /** How far along the way to a place on its water a pool begins, m. */
  function shore({ x, z, pool }, away) {
    for (let d = 0; d < away; d += 0.03) {
      const [a, b] = onLedge(site, mix(you.x, x, d / away), mix(you.z, z, d / away)), n = grain(a, b);
      if (n >= 0 && site.level[n] === pool.level && pool.level > bed(site, a, b)[0] + 0.01) return d;
    }
    return away;
  }
  /** How you look at a place on the water from your knees. */
  function bent({ x, z, h }) {
    const away = hypot(x - you.x, z - you.z), lean = within(away - BEFORE, -0.12, LEAN), s = lean / max(0.01, away), at = [mix(you.x, x, s), mix(you.z, z, s)];
    let high = h + OVER;
    for (let k = 0; k < 7; k++) high = max(high, bed(site, ...onLedge(site, at[0] + (k && 0.22 * cos(k * TAU / 6)), at[1] + (k && 0.22 * sin(k * TAU / 6))))[0] + 0.28); // no nearer to any rock
    return { lean, kneel: max(0, you.eye - high), pitch: -atan2(high - h, max(0.06, away - lean)) };
  }

  function* kneels(there) {
    const away = far(you, there), edge = max(0, shore(there, away) - DRY), out = min(away, edge + INTO), s = out / max(0.01, away);
    const place = { ...there, x: mix(you.x, there.x, s), z: mix(you.z, there.z, s) };
    pools.leads = !calm && out - edge < out - 0.05 && edge > 0.05;
    const arrived = yield* approach(you, place, max(0.12, out - edge), () => will, () => moving);
    pools.leads = false;
    if (!arrived) return;

    pools.busy = pools.still = true;
    const { yaw, pitch } = you, turning = around(atan2(you.x - place.x, you.z - place.z) - yaw), [a, b] = onLedge(site, place.x, place.z), to = bent(place);
    frighten(a, b, 0.8);
    sound()?.kneel(you.stone);
    yield* over(calm ? 0.01 : 1.15, (part) => {
      you.kneel = part * to.kneel;
      you.lean = part * to.lean;
      you.yaw = yaw + part * turning;
      you.pitch = mix(pitch, to.pitch, part);
    });
    frighten(a, b, 0.55);
    knelt = down = true;
    for (let passed = 0; !up;) {
      const dt = yield, { pool } = place;
      passed += dt;
      gaze(dt);
      if (pool.now > pool.level + FLOOD[0] && !told.sea) { told.sea = true; say('the sea is coming back for its pool'); }
      if (pool.now > pool.level + FLOOD[1]) up = true;
      if (!hud.quiet) continue;
      if (!told.still && passed > 2) { told.still = true; say('keep still    they will forget that you are here'); } else if (!told.finger && passed > 9 && !finger) {
        told.finger = true;
        say(`${hud.touch ? 'tap' : 'click on'} the water to dip in a finger`);
      }
    }
    down = pools.still = false;
    finger = null;
    const from = { kneel: you.kneel, lean: you.lean, pitch: you.pitch };
    sound()?.kneel(you.stone);
    let done = 0;
    yield* over(calm ? 0.01 : 0.8, (part) => {
      you.kneel = mix(from.kneel, 0, part);
      you.lean = mix(from.lean, 0, part);
      you.pitch += (part - done) * min(0, from.pitch - GAZE) * -1;
      done = part;
    });
  }

  /** Dips your finger in at a place on the screen, or puts it on whoever is there. */
  function touch(at) {
    const px = innerHeight / 2 / Math.tan(camera.fov * TAU / 720), hand = [camera.position.x + you.x, camera.position.z + you.z];
    let best = null, least = 1;
    for (const one of site.lives) {
      if (one.away > 1.7 || one.shown < 0.5) continue;
      const seen = look(one);
      if (!seen) continue;
      const share = hypot((seen.x - at.x) * innerWidth, (seen.y - at.y) * innerHeight) / 2 / (0.55 * one.size * px / seen.away + INCH * (hud.touch ? 1 : 0.5) * (one.r ? 0.6 : 1));
      if (share < least) { least = share; best = one; }
    }
    const surface = waterAt(at), [x, z] = best ? inWorld(site, best.a, best.b) : surface ? [surface.x, surface.z] : [Infinity, 0];
    if (hypot(x - hand[0], z - hand[1]) > ARM || (!best && !surface)) { // another pool, or another side of this one
      if (surface && surface.away < REACH + 0.8) { then = surface; up = true; }
      finger = null;               // or nothing at all: then you have your hand back
      return;
    }
    const pool = best ? best.pool : surface.pool, [a, b] = onLedge(site, x, z);
    finger = { x, z, a, b, pool, at: now + DIPS, y: best ? best.y + 0.5 * best.size * (best.shut < 0.5 || !best.r ? 0.8 : 0.5) : max(pool.now - TIP, bed(site, a, b)[0] + 0.01), on: best, in: false, rings: now + 1 };
    told.finger = true;
  }
  /** And there it is. */
  function dips() {
    const { x, z, a, b, pool, on } = finger;
    finger.in = true;
    if (pool) {
      ripple(0.34);
      sound()?.plip();
      for (const one of site.lives) if (one.pool === pool && hypot(one.a - a, one.b - b) < 0.3) one.stir = 1;
      frighten(a, b, 0.2);
    }
    if (!on) return;
    shake(14);
    const { kind } = on;
    on.touched = now;
    on.stir = 1;
    if (kind === 'beadlet' || kind === 'snakelocks') on.until = now + 8 + 7 * on.own;
    else if (LIVES[kind].shy) { flees(on, [a, b]); finger.on = null; }
    if (!felt.has(kind)) { felt.add(kind); meet(kind, LIVES[kind].feels); }
  }
  /** Your finger moves the water. */
  function ripple(force) {
    pools.touches.unshift({ x: finger.x, z: finger.z, at: now, force });
    pools.touches.length = min(pools.touches.length, 4);
  }
  /** Your hand is on its way to where it wants to go, or back to you. */
  function reaches(dt) {
    const { x: ex, y: ey, z: ez } = camera.position, right = [cos(you.yaw), -sin(you.yaw)], back = [sin(you.yaw), cos(you.yaw)];
    const from = [0, 1].map((k) => [ex, ez][k] + 0.34 * right[k] + 0.2 * back[k]), rests = [from[0], ey - 0.12, from[1]];
    if (!finger && !arm) return;
    arm ??= { at: rests, out: 0 };
    const goal = finger ? [finger.x - you.x, finger.y, finger.z - you.z] : rests, ease_ = 1 - Math.exp(-(finger ? 13 : 7) * dt);
    arm.at = arm.at.map((v, k) => v + (goal[k] - v) * ease_);
    if (!finger && hypot(...arm.at.map((v, k) => v - rests[k])) < 0.06) { arm = null; return; }
    const [x, y, z] = arm.at, shoulder = [ex + 0.2 * right[0] + 0.12 * back[0], ez + 0.2 * right[1] + 0.12 * back[1]], calmly = 0.0011;
    folk.put('hand', {
      x: x + calmly * sin(2.3 * now), y: y + calmly * sin(3.1 * now + 1), z: z + calmly * sin(1.9 * now + 2), size: 1, way: atan2(shoulder[1] - z, shoulder[0] - x),
      sun: sunlit(x, y + 0.05, z), level: finger?.pool ? finger.pool.now : NONE, lively: 0,
    });
  }

  function begin(there) {
    hud.hush();
    rested = moving = up = false;
    goal = there;
    act = kneels(there);
    act.next();
  }
  function leave() {
    act = goal = finger = arm = null;
    pools.busy = pools.still = pools.leads = down = false;
  }

  const pools = {
    mesh: folk.mesh, folk,
    busy: false,                   // on your way down, on your knees, or on your way up
    still: false,                  // and you cannot walk
    leads: false,                  // your feet know where to
    touches: [],                   // where your finger has touched the water, newest first: { x, z, at, force }
    ticks: [],                     // what can be heard of them in this frame: { dx, dz, away }
    lamp: null,                    // by night: where you put your lamp, and what it shines at
    hands: null,                   // where your hands are, as offsets from you: { x, y, z } each

    /** A press at a place on the screen. Tells whether it was for a pool. `singing`: you may well want to dig. */
    press(one, at, singing = false) {
      you = one;
      if (pools.busy) { if (down) touch(at); return true; }
      const going = Boolean(act), there = singing || you.aloft ? null : waterAt(at);
      if (going) leave();
      if (!there || there.away > REACH) return going;
      begin(there);
      return true;
    },
    /** Whether a press at a place on the screen would be for a pool, and that place. */
    aim(one, at, singing) {
      you = one;
      const there = singing || you.aloft || !site ? null : waterAt(at);
      return there && there.away < REACH ? at : null;
    },
    rise() { up = true; },
    /** Where your finger is, if it is in the water or on somebody. */
    get finger() { return finger; },

    /** What you do. `otherwise`: you have begun something else. */
    step(one, wish, otherwise, dt, t) {
      you = one;
      now = t;
      will = wish;
      pools.lamp = pools.hands = null;
      if (otherwise && pools.leads) leave();
      const walks_ = Boolean(wish.ahead || wish.aside);
      rested ||= !walks_;          // who is on the way when they see a pool need not stop for it
      moving = walks_ && rested;
      if (down && moving) up = true;
      if (!act) return;
      if (!site) { you.kneel = you.lean = 0; leave(); return; }
      if (act.next(dt).done) {
        leave();
        if (then) begin(then);
        then = null;
      }
      if (pools.busy && goal) {
        const away = max(0.3, hypot(goal.x - you.x, goal.z - you.z)), [ux, uz] = [(goal.x - you.x) / away, (goal.z - you.z) / away];
        const at = [goal.x - you.x, goal.h, goal.z - you.z];
        const sin_ = sin(you.yaw), cos_ = cos(you.yaw), prop = (side) => { // on the rock beside your knees, and one reaches out
          const ahead = 0.3 * you.lean + 0.1, x = 0.33 * side * cos_ - ahead * sin_, z = -0.33 * side * sin_ - ahead * cos_;
          return { x, y: bed(site, ...onLedge(site, you.x + x, you.z + z))[0] + 0.04, z };
        };
        pools.hands = [prop(-1), finger ? { x: finger.x - you.x, y: finger.y + 0.05, z: finger.z - you.z } : prop(1)];
        pools.lamp = { from: [at[0] - 0.5 * ux + 0.42 * uz, goal.h + 0.62, at[2] - 0.5 * uz - 0.42 * ux], onto: at };
      }
    },

    /** Everybody goes on with what they do, and is put where they are. */
    gather(one, t, dt) {
      you = one;
      now = t;
      pools.ticks = [];
      folk.clear();
      const [nearest] = rock.near;
      site = nearest && nearest.away < NEAR ? nearest : null;
      if (site && !site.lives) {
        if (!site.settling) { site.settling = true; later(() => settle(site), true); }
        site = null;
      }
      if (!site) { folk.send(); return; }
      const { lives, homes, ledge: { way } } = site, [ex, ey, ez] = shared.uEye.value, seen = view(), { amplitude } = vacuum;

      for (const pool of homes) {
        const [x, z] = inWorld(site, pool.a, pool.b), was = pool.now;
        pool.now = max(pool.level, water.at(x - you.x, z - you.z, pool.level - pool.deep)[0]);
        pool.high = max(pool.now, (pool.high ?? pool.now) - EBBS * dt); // up to where the last waves came
        pool.stir = max((pool.stir ?? 0) * (1 - 0.7 * dt), min(1, Math.abs(pool.now - was) / max(dt, 1e-3) / 0.15));
      }
      if (you.pace > 0.5 && now > trodden) { // whoever sees you coming
        trodden = now + 0.35;
        frighten(...onLedge(site, you.x, you.z), 0.45 + 0.17 * you.pace);
      }
      if (finger && !finger.in && now > finger.at) dips();
      if (finger?.in && finger.pool) {
        if (now > finger.rings) {  // nobody's finger is quite still
          finger.rings = now + 0.9 + 0.7 * chance();
          ripple(0.07);
        }
        if (finger.pool.now > finger.pool.level + FLOOD[0]) finger = null;
      }

      let picking = 0;
      turn = (turn + 1) % 5;
      lives.forEach((life, n) => {
        const { kind, size, pool } = life, [x, z] = inWorld(site, life.a, life.b), dx = x - you.x, dz = z - you.z, reach = LIVES[kind].far;
        const away = life.away = hypot(dx - ex, life.y - ey, dz - ez);
        if (away > reach) return;
        if (!pool && n % 5 === turn) {
          const high = water.at(dx, dz, life.y)[0];
          life.level = high > life.y ? high : NONE;
        }
        life.stir = max(life.stir * (1 - 0.8 * dt), pool?.stir ?? 0);
        DOES[kind](life, dt);
        if (life.picks) picking++;
        if (!seen(dx, dz, size + 0.05, life.y, size)) return;
        if (now > life.lit) {
          life.lit = now + 0.7 + 0.5 * chance();
          life.sun = open(life.a, life.b, life.y + 0.4 * size) * sunlit(dx, life.y + 0.05, dz);
        }
        const level = pool ? pool.now : life.level;
        if (n % 5 === turn) life.hides = hidden(life, dx, dz, level);
        life.shown = ease(life.shown, life.hides ? 0 : 1, 9, dt);
        if (life.shown < 0.02) return;
        const grown = sin(PI / 2 * min(1, (reach - away) / (0.22 * reach))) ** 2, ga = life.ga, gb = life.gb;
        const lively = kind === 'goby' ? 0.12 + 1.3 * Number(life.mode === 'dart') : LIVES[kind].shy ? 0.35 + 0.65 * Number(life.speed > 0.004 || kind === 'prawn') : 0.75 + 1.3 * life.stir;
        folk.put(kind, {
          x: dx, y: amplitude * life.y, z: dz, size: size * grown, way: life.way + way, gx: ga * site.c - gb * site.s, gz: ga * site.s + gb * site.c,
          shut: life.shut, beat: life.beat, sun: life.sun, level: level > NONE / 2 ? amplitude * level : NONE, hue: life.hue, bright: life.bright, lively, seen: life.shown,
        }, away > FINE);
      });
      reaches(dt);
      folk.send();

      if (picking) {
        if (!felt.has('tickle')) {
          felt.add('tickle');
          felt.add('prawn');
          meet('prawn', 'it cleans your finger    it tickles');
        }
        shake(7, 3, 130);
      }
      // where the tide has gone the rock is never quite silent: barnacles shut, water trickles
      if (now > crackles && site.away < 12) {
        crackles = now + 0.12 + 1.1 * chance() ** 2;
        const bare = lives[floor(chance() * lives.length)], [x, z] = inWorld(site, bare.a, bare.b), dx = x - you.x, dz = z - you.z, away = hypot(dx, dz);
        if (away < 5 && (bare.pool || bare.level === NONE)) pools.ticks.push({ dx, dz, away, wet: Boolean(bare.pool) && chance() < 0.3 });
      }
    },

    /** What of it could be in a picture: the pools, and whoever is close enough. See sights.js. */
    get seen() {
      const at = ({ a, b }) => { const [x, z] = inWorld(site, a, b); return { dx: x - you.x, dz: z - you.z }; };
      return {
        homes: (pools.still ? [] : site?.homes ?? []).filter((pool) => pool.high < pool.level + 0.02).map((pool) => ({ ...at(pool), y: pool.now, size: 2 * Math.sqrt(pool.area / PI) })),
        folk: (site?.lives ?? []).filter(({ away, shown, mode }) => away < 2.4 && shown > 0.7 && mode !== 'in' && mode !== 'hide').map((one) => {
          const { words: [name], card: [more, worth] } = LIVES[one.kind];
          return { ...at(one), y: one.y + 0.3 * one.size, size: one.size, name, more: one.picks ? 'it cleans my finger. it tickles' : more, worth };
        }),
      };
    },

    /** Tells you what this is, the first time, and what one does there. Only while you can be told something. */
    tell(one) {
      if (!site) return;
      const { ledge: { key }, homes } = site, open_ = homes.filter(({ high, level }) => high < level + 0.02);
      const nearest = min(...open_.map(({ a, b, area }) => { const [x, z] = inWorld(site, a, b); return hypot(x - one.x, z - one.z) - Math.sqrt(area / PI); }));
      if (nearest < 5 && !pouch.places.some(([name]) => name === key)) {
        pouch.places.push([key, 'pools', ...inWorld(site, 0, 0).map(Math.round)]);
        hud.say([{ text: 'rock pools', y: 0.76, size: 20 }, { text: 'each keeps a piece of the sea until it comes back', y: 0.84, size: 10 }], 7);
        sound()?.arrive();
      } else if (!knelt && !asked && nearest < 1.6 && one.pace < 1) {
        asked = true;
        say(`somebody lives in there    ${hud.touch ? 'tap' : 'look at it and click on'} the water to kneel down`, 7);
      }
    },
  };
  return pools;
}
