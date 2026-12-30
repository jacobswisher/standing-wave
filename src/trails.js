import { DAY, hours } from './hours.js';
import { coastal } from './isle.js';
import { beside, placesNear } from './places.js';
import { scatter, TAU } from './psi.js';
import { GLYPHS } from './spectra.js';
import { weather } from './weather.js';
import { hasWays } from './ways.js';
import { land, wrack } from './world.js';

// Who walked here before you. Every day some people go from one place to another. They leave prints
// (drawn in traces.js) wherever the sea does not reach, and some leave more than that. By night the wind
// takes it all.

const SHUFFLE = 140;        // another number, other people
const WALKED = 0.36;        // chance of a way being walked today
const FAR = 400, ROOM = 100; // m: how far to look for places, and how far aside of the straight line people go
const GRID = 4;             // m
const APART = 0.25;         // m, between the points of a way
const TOIL = 2.1;           // times as long as a walk on the beach: farther nobody goes

// Kinds of prints, as traces.js draws them. The last is one short stroke of a stick or a finger.
export const SHOE = 1, BARE = 2, PAW = 3, HOOF = 4, STROKE = 5;

// A walker: the prints they leave, how large and deep (m), how far from one to the next and how far
// left and right are from the middle (m), how far the toes turn out; `strays`: how far aside of the way they
// get, on waves how long (m); `pair`: four feet leave them in twos, so far apart, along and across.
const WALKERS = {
  barefoot: { print: BARE, size: 1, deep: 0.03, step: 0.66, wide: 0.085, out: 0.13, strays: [[0.32, 19], [0.16, 7.3]] },
  shod: { print: SHOE, size: 1.04, deep: 0.034, step: 0.72, wide: 0.09, out: 0.17, strays: [[0.32, 23], [0.12, 9.1]] },
  child: { print: BARE, size: 0.62, deep: 0.02, step: 0.41, wide: 0.055, out: 0.08, strays: [[0.55, 13], [0.3, 4.9]] },
  dog: { print: PAW, size: 1, deep: 0.022, step: 0.5, wide: 0.05, out: 0, pair: [0.13, 0.03], strays: [[2.3, 31], [1.2, 13.7], [0.45, 6.1]] },
  horse: { print: HOOF, size: 1, deep: 0.05, step: 1.05, wide: 0.11, out: 0, pair: [0.23, 0.04], strays: [[0.6, 37], [0.3, 15]] },
};

// Who goes together, and how common that is; the second of them walks so many metres aside. `stops`: what they
// may have stopped for on their way, and how often.
const COMPANIES = [
  { common: 5, who: [['barefoot']], stops: { search: 0.36, hello: 0.05, 'marry me': 0.07, 'look up': 0.05 } },
  { common: 3, who: [['shod']], stops: { search: 0.4, anna: 0.05, 'dig here': 0.05 } },
  { common: 3, who: [['barefoot'], ['dog', 0]], stops: { dog: 0.55 } },
  { common: 2, who: [['shod'], ['dog', 0]], stops: { dog: 0.55 } },
  { common: 3, who: [['barefoot'], ['child', 0.62]], stops: { castle: 0.45, 'dig here': 0.2, 'wave back': 0.05 } },
  { common: 2, who: [['horse']], stops: { rider: 0.6 } },
];

/**
 * What there is to read in the sand where somebody stopped, `aside` of the way, m. `words`: what you are told
 * about it; `things`: what lies there, and how common each is, `near`: how far off at least and at most, m; `found`:
 * what is said when you have it. `says`: what is written there, and whether there is a heart to it.
 */
export const STORIES = {
  search: {
    words: 'somebody went round and round here    looking for something', found: 'so this is what they were looking for', near: [0.2, 1.3],
    things: { 'gold ring': 3, 'silver ring': 3, 'gold ring with a stone': 1.5, 'gold earring': 3, 'gold chain': 1.5, locket: 1.5, 'old key': 6, spectacles: 5, compass: 2, 'pocket watch': 1 },
  },
  dog: {
    words: 'a dog has been digging here', found: 'the dog was nearly there', aside: 1.1, near: [0, 0.12],
    things: { 'dog tag': 6, whistle: 3, 'nickel coin': 2, teaspoon: 1, 'brass button': 1 },
  },
  castle: {
    words: 'a castle    the sea has not found it yet', found: 'somebody small will miss this', aside: 1.7, near: [0.5, 0.95],
    things: { 'toy car': 6, coin: 2, 'small bell': 1.5, thimble: 1 },
  },
  rider: { words: 'somebody got off a horse here', found: 'one of four', near: [0.3, 1.1], things: { horseshoe: 1 } },
  'marry me': { says: ['marry me', true], found: 'oh no', near: [0.3, 1], things: { 'gold ring with a stone': 3, 'gold ring': 1 } },
  'dig here': { says: ['dig here'], found: 'well, it did say so', near: [0, 0.5], things: { coin: 3, 'nickel coin': 3, 'toy car': 2, 'crown cap': 3, 'small bell': 1 } },
  'look up': { says: ['look up'] },
  'wave back': { says: ['wave back'] },
  hello: { says: ['hello'] },
  anna: { says: ['anna', true] },
};

/** How many metres on the beach one metre is worth where the land is h high and rises so steeply. */
export const toil = (h, steep) => 1 + 12 * Math.max(0, 0.4 - h) + 0.45 * Math.max(0, h - 1) + 7 * steep * steep;

const STEPS = [];           // to the points of the grid around one
for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
  if (Math.max(Math.abs(i), Math.abs(j)) === 1 || Math.abs(i * j) === 2) STEPS.push([i, j, GRID * Math.hypot(i, j)]);
}

/**
 * The way that people take from one place to another, as points some metres apart; null if there is none. It
 * is the one light would take (Fermat): a wave sets out, runs slower where walking is harder, and the way
 * on which it arrives first is the quickest. Lets go every now and then, as it takes a moment.
 */
export function* quickest(from, to) {
  const x0 = Math.min(from.x, to.x) - ROOM, z0 = Math.min(from.z, to.z) - ROOM;
  const wide = Math.ceil((Math.abs(from.x - to.x) + 2 * ROOM) / GRID), long = Math.ceil((Math.abs(from.z - to.z) + 2 * ROOM) / GRID);
  const at = ({ x, z }) => Math.round((x - x0) / GRID) + wide * Math.round((z - z0) / GRID);
  const place = (n) => [x0 + GRID * (n % wide), z0 + GRID * Math.floor(n / wide)];
  const heights = new Float32Array(wide * long).fill(NaN), when = heights.slice().fill(Infinity), before = new Int32Array(wide * long).fill(-1);
  const height = (n) => (Number.isNaN(heights[n]) ? (heights[n] = land.survey(...place(n))[0]) : heights[n]);
  const end = at(to), latest = TOIL * Math.hypot(to.x - from.x, to.z - from.z), fronts = [[at(from)]]; // where the wave is after so many metres
  let count = 0;
  when[at(from)] = 0;
  for (let t = 0; t < fronts.length; t++) for (const n of fronts[t] ?? []) {
    if (t > latest) return null;
    if (Math.floor(when[n]) !== t) continue;          // it has been there before
    if (n === end) {
      const points = [];
      for (let k = end; k !== -1; k = before[k]) points.unshift(place(k));
      return points;
    }
    if (++count % 60 === 0) yield;
    const i = n % wide, j = Math.floor(n / wide), h = height(n);
    for (const [di, dj, far] of STEPS) {
      if (i + di < 0 || j + dj < 0 || i + di >= wide || j + dj >= long) continue;
      const next = n + di + wide * dj, rise = height(next) - h, then = when[n] + far * toil(h + rise / 2, rise / far);
      if (then >= when[next]) continue;
      when[next] = then;
      before[next] = n;
      (fronts[Math.floor(then)] ??= []).push(next);
    }
  }
  return null;
}

/** The same line as points `apart` metres apart. */
function even(points, apart) {
  const out = [points[0]];
  let left = apart;
  for (let n = 1; n < points.length; n++) {
    const [x, z] = points[n - 1], dx = points[n][0] - x, dz = points[n][1] - z, long = Math.hypot(dx, dz);
    for (; left <= long; left += apart) out.push([x + dx * left / long, z + dz * left / long]);
    left -= long;
  }
  return out;
}

/** Rounds its corners: every point moves to the middle of those within `reach` of it. */
function round(points, reach) {
  const last = points.length - 1;
  return points.map((_, i) => {
    const most = Math.min(reach, i, last - i);        // the ends stay where they are
    let x = 0, z = 0, all = 0;
    for (let k = -most; k <= most; k++) {
      const w = 0.5 + 0.5 * Math.cos(Math.PI * k / (most + 1));
      x += w * points[i + k][0];
      z += w * points[i + k][1];
      all += w;
    }
    return [x / all, z / all];
  });
}

const above = (x, z) => land.survey(x, z)[0] - wrack.survey(x, z)[0]; // the line where the highest waves end

/** The prints of one walker along a way, `aside` of it. `light`: how much is left of them. */
function* tread(way, name, aside, light, draw) {
  const { print, size, deep, step, wide, out, strays, pair: [back, off] = [0, 0] } = WALKERS[name], prints = [], last = way.length - 2;
  const at = (s) => {
    const n = Math.min(last, Math.floor(s / APART)), [x, z] = way[n], tx = (way[n + 1][0] - x) / APART, tz = (way[n + 1][1] - z) / APART;
    const off = strays.reduce((sum, [a, wave], k) => sum + a * Math.cos(TAU * s / wave + TAU * draw(k + 11)), aside), on = s - n * APART;
    return [x + tx * on - tz * off, z + tz * on + tx * off];
  };
  const own = 0.94 + 0.12 * draw(21);
  let side = 1, [x, z] = at(0), n = 0;
  for (let s = step; s < APART * last; s += 0.05) {
    const [px, pz] = at(s), dx = px - x, dz = pz - z, far = Math.hypot(dx, dz);
    if (far < step * own * (0.94 + 0.12 * scatter(n * 3.3 + 9 * draw(22)))) continue;
    if (++n % 40 === 0) yield;
    [x, z, side] = [px, pz, -side];
    const tx = dx / far, tz = dz / far, turn = out * side * (0.7 + 0.6 * scatter(n * 1.7)), c = Math.cos(turn), sin = Math.sin(turn);
    for (const hind of back ? [0, 1] : [0]) {
      const across = side * (wide - hind * off), qx = x - tz * across - tx * back * hind, qz = z + tx * across - tz * back * hind, over = above(qx, qz);
      if (over < 0.012 || hasWays(qx, qz)) continue; // nor on needles or grass
      const dry = Math.min(1, Math.max(0, (over - 0.25) / 0.5));
      prints.push({
        x: qx, z: qz, way: [tx * c - tz * sin, tz * c + tx * sin], side, size: size * own, kind: print === BARE && dry === 1 ? SHOE : print, // no toes in dry sand
        deep: deep * light * (1 + 0.15 * dry) * Math.min(1, (over - 0.012) / 0.03) * (0.8 + 0.4 * scatter(n * 2.9 + hind)),
      });
    }
  }
  return prints;
}

/**
 * Where on a way they stopped: where it is fairly flat, out of reach of the sea, and not near any place. Who writes
 * there does so beside the way, so it must go along the shore.
 */
function halt(way, draw, writes) {
  for (let k = 0; k < 12; k++) {
    const n = Math.floor((0.2 + 0.6 * draw(30 + k)) * way.length), [x, z] = way[n], [h, gx, gz] = land.survey(x, z), steep = Math.hypot(gx, gz);
    if (h < 0.5 || h > 2.2 || steep > 0.13 || coastal(x, z) < 0.5 || placesNear(x, z, 16).length) continue;
    const [px, pz] = way[n - 9], [qx, qz] = way[n + 9], down = ((qx - px) * gx + (qz - pz) * gz) / Math.hypot(qx - px, qz - pz) / steep;
    if (!writes || Math.abs(down) < 0.4) return n;
  }
  return -1;
}

/** The place some metres beside a way, on its upper side. */
function uphill([x, z], [nx, nz], aside) {
  const [, gx, gz] = land.survey(x, z), side = (x - nx) * gz + (nz - z) * gx > 0 ? 1 : -1, far = aside * side / Math.hypot(nx - x, nz - z);
  return { x: x + (nz - z) * far, z: z - (nx - x) * far };
}

// What they did there, about [0, 0]: `ring`: how one of them went round; `dug`: what they dug or heaped up, as
// [x, z, height, width], a hole's height being below 0.
const turned = (a) => ([x, z, ...rest]) => [x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a), ...rest];
/** The tip of three turning pointers, one on top of the other. It begins and ends as close to `from` as it gets. */
const loops = (draw, reaches, [x0, z0], turns = [2, -3, 7]) => {
  const ring = Array.from({ length: 140 }, (_, n) => reaches.reduce(([x, z], r, k) => {
    const a = turns[k] * TAU * n / 140 * (draw(60) < 0.5 ? -1 : 1) + TAU * draw(61 + k);
    return [x + r * Math.cos(a), z + r * Math.sin(a)];
  }, [0, 0])), away = ring.map(([x, z]) => Math.hypot(x - x0, z - z0)), first = away.indexOf(Math.min(...away));
  return [...ring.slice(first), ...ring.slice(0, first + 1)];
};
/** Lines drawn in the sand, as strokes so deep and so many times as large. */
const scratched = (lines, deep, size = 1) => lines.flatMap((line) => {
  const points = even(line, 0.034 * size);
  return points.slice(1).map(([x, z], n) => {
    const dx = x - points[n][0], dz = z - points[n][1], far = Math.hypot(dx, dz) || 1;
    return { x, z, way: [dx / far, dz / far], side: 1, size, kind: STROKE, deep: above(x, z) > 0.02 ? deep : 0 };
  });
});
const DEEDS = {
  search: (draw, from) => ({ ring: loops(draw, [1.05, 0.6, 0.35], from) }),
  rider: (draw, from) => ({ ring: loops(draw, [0.8, 0.5, 0.2], from) }),
  dog: (draw, from) => ({ ring: loops(draw, [0.5, 0.25, 0.1], from), dug: [[0, 0, -0.13, 0.17], [0.42, 0, 0.09, 0.2], [0.6, 0.12, 0.05, 0.17]].map(turned(TAU * draw(50))) }),
  castle: (draw, from, { x, z }, light) => ({ // (castle.js puts it there; its shadow never falls to the south)
    ring: loops(draw, [1.05, 0.18, 0.08], from),
    dug: [[-0.82, 0.5 * draw(50) - 0.25, -0.12, 0.17]],
    prints: scratched([Array.from({ length: 49 }, (_, n) => [x + 0.46 * Math.cos(TAU * n / 48), z + 0.46 * Math.sin(TAU * n / 48)])], 0.022 * light, 2.2),
  }),
};

const GAP = 0.42, BLANK = 0.75;  // between letters and words, in heights of an x
const box = (waves, s) => waves.reduce((sum, a, n) => sum + a * Math.cos(n * s), 0);
const HEART = (s) => [0.085 * 16 * Math.sin(s) ** 3, 0.085 * (13 * Math.cos(s) - 5 * Math.cos(2 * s) - 2 * Math.cos(3 * s) - Math.cos(4 * s))]; // the well-known sum

/**
 * Something written in the sand about (x, z), as the strokes of a stick: with its back to the sea, so that you
 * read it looking out there. The letters are those of hud.js.
 */
function written([text, heart], { x, z }, light) {
  const tall = 0.27, lines = [], [, gx, gz] = land.survey(x, z), steep = Math.hypot(gx, gz) || 1, [ux, uz] = [-gx / steep, -gz / steep];
  let wide = 0;
  for (const letter of text) {
    if (!GLYPHS[letter]) { wide += BLANK; continue; }
    const [advance, ...strokes] = GLYPHS[letter], from = wide;
    for (const [ax, ay] of strokes) lines.push(Array.from({ length: 41 }, (_, n) => [from + box(ax, Math.PI * n / 40), box(ay, Math.PI * n / 40)]));
    wide += advance + GAP;
  }
  if (heart) {
    lines.push(Array.from({ length: 61 }, (_, n) => HEART(TAU * n / 60)).map(([a, b]) => [wide + 1.9 + a, 0.6 + b]));
    wide += 3.3;
  }
  // on the sand between the way and the sea, if that does not reach there
  const down = above(x + 1.5 * ux, z + 1.5 * uz) > 0.07 ? 0.95 : -1.5;
  const place = ([a, b]) => { const p = tall * (a - wide / 2), q = down + tall * b; return [x - uz * p + ux * q, z + ux * p + uz * q]; };
  return {
    prints: scratched(lines.map((line) => line.map(place)), 0.013 * light),
    ring: [[0, -2.6], [wide, -2.6], [wide * 0.4, -2.8], [wide / 2, -3.4]].map(place).map(([a, b]) => [a - x, b - z]),
    smoothed({ x: px, z: pz }) { // the sand they write on
      const dx = px - x, dz = pz - z, b = (ux * dx + uz * dz - down) / tall;
      return Math.abs(ux * dz - uz * dx) < tall * (wide / 2 + 0.4) && b > -1.1 && b < 2.2;
    },
  };
}

/** What some people left today on the way from one place to another: { prints, spot, dug }. */
function* walk(a, b, key, today) {
  const [i, j] = key.split(',').map(Number), draw = (n) => scatter(i * 2.37 + j * 6.71 + n * 31.7 + today * 17.3 + SHUFFLE);
  const [first, last] = draw(1) < 0.5 ? [a, b] : [b, a], found = yield* quickest(first, last);
  if (!found) return { prints: [], dug: [] };
  let way = even(round(even(found, 1), 9), APART);
  yield;
  // they came out of one place, and not through it
  const inside = way.map(([x, z]) => [first, last].every((place) => Math.hypot(x - place.x, z - place.z) > place.room));
  way = way.slice(inside.indexOf(true), inside.lastIndexOf(true) + 1);

  let left = draw(2) * COMPANIES.reduce((sum, { common }) => sum + common, 0), often = draw(4);
  const { who, stops } = COMPANIES.find(({ common }) => (left -= common) < 0), light = 0.7 + 0.3 * draw(3);
  const kind = Object.keys(stops).find((one) => (often -= stops[one]) < 0), n = kind ? halt(way, draw, STORIES[kind].says) : -1;
  const spot = n < 0 ? null : { ...uphill(way[n], way[n + 1], STORIES[kind].aside ?? 0), kind, key };
  const there = ([x, z, ...rest]) => [x + spot.x, z + spot.z, ...rest], from = spot && [way[n][0] - spot.x, way[n][1] - spot.z];
  const { ring = [], dug = [], prints = [], smoothed } = !spot ? {} : STORIES[kind].says ? written(STORIES[kind].says, spot, light) : DEEDS[kind](draw, from, spot, light);
  // it is the last of a company who went round and round; a rider is another pair of feet
  for (const [k, [name, aside = 0]] of who.entries()) {
    const stays = spot && k === who.length - 1 && kind !== 'rider';
    const route = stays ? even([...way.slice(0, n), ...ring.map(there), ...way.slice(n)], APART) : way;
    for (const one of yield* tread(route, name, aside, light, (m) => draw(100 * (k + 1) + m))) if (!smoothed?.(one)) prints.push(one);
  }
  if (kind === 'rider' && spot) for (const one of yield* tread(even(ring.map(there), APART), 'shod', 0, light, (m) => draw(300 + m))) prints.push(one);
  return { prints, spot, dug: dug.map(there) };
}

const DUSK = [1420, 1560], DAWN = [40, 170]; // s since midnight: when the wind takes them, and when others have been there
const rise = (x, [from, to]) => Math.min(1, Math.max(0, (x - from) / (to - from)));

export const trails = {
  today: null,              // number of the day
  known: new Map(),         // [key of a way]: what was left there, once that is known
  near: [],                 // those of them that you may come across, nearest first
  /** How much wind and rain have left of it all, 0..1. */
  get left() {
    const since = hours.time % DAY;
    return rise(since, DAWN) * (1 - rise(since, DUSK)) * (1 - 0.6 * weather.soaked);
  },

  /** Finds out who has been near (x, z), little by little: in a tenth of the time that has passed. */
  step({ x, z }, dt) {
    const today = Math.floor(hours.time / DAY), until = performance.now() + 100 * dt;
    if (today !== trails.today) Object.assign(trails, { today, known: new Map(), looked: null });
    if (!trails.looked || Math.hypot(x - trails.looked.x, z - trails.looked.z) > 12) {
      trails.looked = { x, z };
      const near = [];
      for (const a of placesNear(x, z, FAR)) for (const b of beside(a)) {
        const di = b.i - a.i, dj = b.j - a.j, dx = b.x - a.x, dz = b.z - a.z;
        if (scatter(a.i * 9.1 + a.j * 3.7 + di * 5.3 + dj * 1.9 + today * 13.7 + SHUFFLE) > WALKED) continue;
        const s = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz))), away = Math.hypot(a.x + s * dx - x, a.z + s * dz - z);
        if (away > ROOM + 40) continue;
        const key = `${100 * a.i + 10 * di + dj + 0.5},${100 * a.j + today}`; // (no cell of buried.js has such a key)
        if (!trails.known.has(key)) trails.known.set(key, { prints: [], dug: [], news: walk(a, b, key, today) });
        near.push([away, trails.known.get(key)]);
      }
      trails.near = near.sort(([p], [q]) => p - q).map(([, one]) => one);
    }
    for (const one of trails.near) while (one.news) {
      const { done, value } = one.news.next();
      if (done) Object.assign(one, value, { news: null });
      if (performance.now() > until) return;
    }
  },

  /** What stands or gapes in the sand around you, as [x, z, height, width]. */
  dug({ x, z }) {
    const { left } = trails;
    return trails.near.flatMap(({ dug }) => dug.filter(([px, pz]) => Math.hypot(px - x, pz - z) < 24).map(([px, pz, high, width]) => [px, pz, high * left, width]));
  },

  /** Where somebody stopped, within `reach` metres of a place. */
  spots: ({ x, z }, reach) => trails.near.flatMap(({ spot }) => (spot && Math.hypot(spot.x - x, spot.z - z) < reach ? [spot] : [])),
};
