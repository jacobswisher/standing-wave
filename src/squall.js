import { re, scatter, TAU } from './psi.js';
import { front } from './weather.js';
import { WIND } from './world.js';

// Thunderstorms. Now and then the waves of the weather all crest at once (see weather.js), and the shower they bring is a
// storm. It comes up with the wind and passes some kilometres to one side of you, never over you.
//
// A lightning is a way through the air: a sum of waves, the shorter the fainter, as whatever finds its way by chance. You
// see all of it at once. But you hear it piece by piece, the nearest first, at 340 m a second: that is thunder.

const LEAST = 0.78, MOST = 0.97;     // how high the front crests for it to be a storm at all, and one of the wildest
const SPEED = 52, NEAR = [2700, 3900], CLOSEST = 2300; // m/s; m from you as it passes; and no lightning strikes nearer
const BEFORE = 100, AFTER = 105;     // s before and after that between which it flashes
const BASE = 1300;                   // m, how high its cloud hangs
const REST = 4.5;                    // s, at least, from one flash to the next, however fast the hours go by
const SOUND = 340;                   // m/s
const SHUFFLE = 157;                 // another number, other storms

const mix = (a, b, s) => a + (b - a) * s;
/** From 0 to 1 as x goes from a to b, like a swell. */
const swell = (x, a, b) => Math.sin(TAU / 4 * Math.min(1, Math.max(0, (x - a) / (b - a)))) ** 2;

const STEP = 10;                     // s, close enough to find every crest
const known = new Map();             // [its number]: a storm, or null
/** The storm that passes about n steps after the first midnight, if any. */
function passing(n) {
  if (known.has(n)) return known.get(n);
  if (known.size > 4000) known.clear();
  const [before, now, after] = [n - 1, n, n + 1].map((k) => front(k * STEP));
  let storm = null;
  if (now >= before && now > after && now > LEAST - 0.02) {
    const time = STEP * (n + 0.5 * (before - after) / (before - 2 * now + after)), draw = (k) => scatter(n * 1.37 + k * 9.1 + SHUFFLE);
    if (front(time) > LEAST) storm = { n, time, wild: 0.25 + 0.75 * swell(front(time), LEAST, MOST), side: draw(1) < 0.5 ? -1 : 1, near: mix(...NEAR, draw(2)), draw };
  }
  known.set(n, storm);
  return storm;
}

/** All storms that pass between two times, the first one first. */
export function squalls(from, to) {
  const all = [];
  for (let n = Math.floor(from / STEP); n <= Math.ceil(to / STEP); n++) if (passing(n)?.time >= from && passing(n).time <= to) all.push(passing(n));
  return all;
}

/** The lightnings of a storm: when each of them is, s; where, m to the north and to the east of you; whether it strikes the ground. */
export function lightnings(storm) {
  return storm.flashes ??= Array.from({ length: Math.round(5 + 8 * storm.wild) }, (_, k, many = Math.round(5 + 8 * storm.wild)) => {
    const draw = (m) => scatter(storm.n * 0.73 + k * 13.7 + m * 3.9 + SHUFFLE);
    const time = storm.time - BEFORE + (BEFORE + AFTER) * (k + 0.5 + 0.7 * (draw(1) - 0.5)) / many;
    // with the wind, and square to it
    const along = SPEED * (time - storm.time) + 2200 * (draw(2) - 0.5), aside = storm.side * (storm.near + 1000 * (draw(3) - 0.5));
    let x = along * Math.cos(WIND) - aside * Math.sin(WIND), z = along * Math.sin(WIND) + aside * Math.cos(WIND);
    const off = Math.max(1, CLOSEST / Math.hypot(x, z));
    return { time, x: x * off, z: z * off, strikes: draw(4) < 0.68, again: draw(5) < 0.7 ? 0.24 + 0.2 * draw(6) : 0, draw };
  });
}

/** A way from a to b in so many pieces. It strays from the straight one, m, over its whole length the most, and less and less over shorter ones. */
function wander(a, b, many, strays, draw, seed) {
  const waves = Array.from({ length: 9 }, (_, n) => 0.72 * 1.71 ** n).filter((k) => k < many / 3).flatMap((k, n) => [0, 1, 2].map((axis) =>
    ({ axis, k: TAU * k, a: strays * k ** -0.95 * (axis === 1 ? 0.5 : 1), own: TAU * draw(seed + 3 * n + axis) })));
  return Array.from({ length: many + 1 }, (_, n) => {
    const s = n / many, p = a.map((v, axis) => mix(v, b[axis], s));
    for (const { axis, k, a: most, own } of waves) p[axis] += re(most, k * s + own) - mix(re(most, own), re(most, k + own), s); // it does get there
    return p;
  });
}

/**
 * What there is to see and to hear of a lightning. `ways`: its channel and the branches of it, each as { points, bright, first },
 * points in m from you; what is `first` glows only once. `lit`: where in the cloud it is bright, as [x, z, how bright, how far, m].
 * `pieces`: what you hear, as [s after the first of it, how loud, Hz, phase]. `far`: how far away the nearest of it is, m.
 */
export function trace({ x, z, strikes, draw }) {
  const ways = [], heard = [], away = Math.hypot(x, z), out = [x / away, z / away], aside = [-out[1], out[0]];
  const from = (ahead, right, y) => [x + ahead * out[0] + right * aside[0], y, z + ahead * out[1] + right * aside[1]];
  /** Its branches: each leaves it somewhere, on its way down but well aside, and has some of its own. */
  function branch(points, many, long, bright, seed, depth) {
    for (let n = 0; n < many; n++) {
      const chance = (k) => draw(seed + 41 * n + k), at = Math.floor(points.length * mix(0.1, 0.8, (n + chance(1)) / many));
      const [a, b] = [points[at], points[Math.min(points.length - 1, at + 8)]], goes = b.map((v, i) => v - a[i]), size = Math.hypot(...goes) || 1;
      const side = chance(2) < 0.5 ? -1 : 1, reach = long * (0.45 + 0.9 * chance(3)), turned = 0.6 + 0.6 * chance(4);
      const end = a.map((v, i) => v + reach * (Math.cos(turned) * goes[i] / size + side * Math.sin(turned) * (i === 1 ? 0 : aside[i >> 1])));
      end[1] = Math.max(60, end[1]);
      const way = wander(a, end, Math.max(8, Math.round(reach / 11)), 0.055 * reach, draw, seed + 41 * n + 9);
      ways.push({ points: way, bright: bright * (0.5 + 0.5 * chance(5)), first: true });
      heard.push([way, 0.3 * bright]);
      if (depth && chance(6) < 0.7) branch(way, 1 + Math.floor(2 * chance(7)), 0.42 * reach, 0.6 * bright, seed + 41 * n + 200, depth - 1);
    }
  }

  const top = from(0, 0, BASE + 160);
  if (strikes) {
    const points = wander(top, from(500 * (draw(11) - 0.5), 900 * (draw(12) - 0.5), -40), 130, 72, draw, 20);
    ways.push({ points, bright: 1, first: false });
    heard.push([points, 1]);
    branch(points, 3 + Math.floor(4 * draw(13)), 520, 0.5, 60, 1);
  } else {                        // it crawls along under the cloud, and in and out of it
    for (let n = 0; n < 3; n++) {
      const right = (n - 1) * 700 + 500 * (draw(14 + n) - 0.5), points = wander(from(300 * (draw(17) - 0.5), -0.3 * right, BASE - 60), from(900 * (draw(18 + n) - 0.7), 2.3 * right + 700 * (draw(23 + n) - 0.5), BASE - 60), 90, 105, draw, 30 + 30 * n);
      ways.push({ points, bright: 0.62, first: n > 0 });
      heard.push([points, 0.6]);
      branch(points, 2, 420, 0.3, 130 + 150 * n, 0);
    }
  }
  // the rest of it runs on through the cloud, for kilometres, where you do not see it, and not towards you
  const heading = Math.atan2(z, x) + 1.7 * (2 * draw(27) - 1), long = 2600 + 2600 * draw(28), hidden = wander(top, [top[0] + long * Math.cos(heading), 3000 + 1800 * draw(29), top[2] + long * Math.sin(heading)], 200, 260, draw, 90);
  heard.push([hidden, 0.55]);
  const lit = [0, 0.16, 0.42].map((s, n) => { const [px, , pz] = hidden[Math.floor(200 * s)]; return [px, pz, [1, 0.7, 0.45][n], [900, 1300, 1700][n] * (strikes ? 1 : 1.25)]; });

  // a piece that lies square to where you are is heard at once, and loudest; one that points at you is drawn out
  const pieces = [];
  let count = 0;
  for (const [points, loud] of heard) for (let n = 1; n < points.length; n++) {
    const a = points[n - 1], b = points[n], far = Math.hypot(...b), piece = b.map((v, i) => v - a[i]), size = Math.hypot(...piece);
    const square = Math.sqrt(Math.max(0, 1 - (piece.reduce((sum, v, i) => sum + v * b[i], 0) / size / far) ** 2)), own = (k) => scatter(count * 1.93 + k * 7.7 + SHUFFLE);
    const level = loud * size * (0.25 + 0.75 * square) / far, after = far / SOUND, late = after * (1 + 0.026 * (own(8) + own(9) - 1)); // no two go the same way through the wind
    count++;
    pieces.push([late, level, 44 * 2 ** (2 * own(1)), TAU * own(2)]);
    pieces.push([late, 5 * level * Math.exp(-far / 6000), 200 * 2 ** (1.8 * own(3)), TAU * own(4)]);     // the air swallows what is higher, the more of it the farther it comes
    if (count % 2) pieces.push([after + 0.35 + 2.6 * own(5) ** 1.5, 0.36 * level, 40 * 2 ** (1.5 * own(6)), TAU * own(7)]); // and some comes back from clouds and dunes
  }
  const first = Math.min(...pieces.map(([after]) => after));
  return { ways, lit, pieces: pieces.map(([after, ...rest]) => [after - first, ...rest]), far: first * SOUND, toward: Math.atan2(z, x), strikes };
}

export const squall = {
  storm: null,                       // the one that passes just now
  flash: null,                       // the lightning there was last (see trace), and `since`: how long ago it began, s
  begins: false,                     // whether it did so just now
  thunder: null,                     // the one you hear, if it thunders: where from (`toward`), and from how far (`far`)
  last: null, rests: REST, coming: [],

  /** `time`: of the clock in hours.js, which may be hurried on; `dt`: s that go by for you. */
  step(time, dt) {
    const was = squall.last ?? time;
    squall.last = time;
    squall.begins = false;
    squall.rests += dt;
    if (squall.flash) squall.flash.since += dt;
    if (squall.coming.length) {
      for (const one of squall.coming) { one.from -= dt; one.to -= dt; }
      squall.coming = squall.coming.filter(({ to }) => to > 0);
      squall.thunder = squall.coming.find(({ from }) => from <= 0) ?? null;
    }
    [squall.storm = null] = squalls(time - AFTER - 15, time + BEFORE + 15);
    if (!squall.storm || squall.rests < REST || time < was) return;
    const next = lightnings(squall.storm).find((one) => one.time > was && one.time <= time);
    if (!next) return;
    const { far, toward, pieces } = squall.flash = { ...trace(next), again: next.again, since: 0 };
    squall.coming.push({ far, toward, from: far / SOUND, to: far / SOUND + 0.8 * Math.max(...pieces.map(([after]) => after)) }); // (its end you hardly hear)
    squall.begins = true;
    squall.rests = 0;
  },
};
