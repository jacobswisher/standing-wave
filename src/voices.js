import { DAY, hours } from './hours.js';
import { LANDS, lands, rests } from './isle.js';
import { scatter, TAU } from './psi.js';
import { score, SONGS } from './songs.js';
import { weather } from './weather.js';
import { land, shared } from './world.js';

// Who sings where, and at what hour. Every singer has a place of its own, the same one whenever you come back, and sings there for
// a while, and then listens for a while. It falls silent when you come near, and takes heart again if you keep still.

const MOST = 9, ALIKE = 4;         // songs at a time, and of one kind
const FAR = 3;                     // times as far as a voice carries, it is lost in the wind

/** From 0 to 1 as x goes from a to b, like a swell. */
const swell = (x, a, b) => Math.sin(TAU / 4 * Math.min(1, Math.max(0, (x - a) / (b - a)))) ** 2;

// Of each: in which lands it is at home, and how much so; one lives in a square of so many metres, if at all; where it sits, and if in the
// air, how high, m; when it likes to sing (`late` and `early`: about sunset and sunrise); how long it rests between two songs, s; for how long
// it is about it, and what share of that time it sings; how near you may come, m; and what you are told when you hear it for the first time.
const CAST = {
  chaffinch: { lands: { wood: 1 }, cell: 52, often: 0.75, sits: 'tree', likes: ({ day, early }) => Math.max(day, early), rests: [5, 11], turn: [110, 0.6], shy: 9, says: 'a chaffinch    it always stumbles at the end' },
  blackbird: { lands: { wood: 1, meadow: 0.4 }, cell: 95, often: 0.8, sits: 'tree', likes: ({ day, early, late, fresh }) => Math.max(early, late, fresh, 0.35 * day), rests: [2.5, 6], turn: [150, 0.5], shy: 10, says: 'a blackbird    it never sings the same song twice' },
  'coal tit': { lands: { wood: 1 }, cell: 70, often: 0.7, sits: 'tree', likes: ({ day, early }) => Math.max(early, 0.7 * day), rests: [4, 12], turn: [90, 0.4], shy: 7, says: 'a coal tit    like a pump that wants oil' },
  cuckoo: { lands: { wood: 1, meadow: 0.3, heath: 0.2 }, cell: 330, often: 0.9, sits: 'tree', likes: ({ day, early }) => Math.max(early, 0.7 * day), rests: [6, 25], turn: [170, 0.35], shy: 45, says: 'a cuckoo    it is always farther off than you think' },
  woodpecker: { lands: { wood: 1 }, cell: 170, often: 0.8, sits: 'tree', likes: ({ day, early }) => Math.max(early, 0.7 * day), rests: [7, 20], turn: [140, 0.35], shy: 14, says: 'a woodpecker    it drums because this wood is taken' },
  skylark: { lands: { meadow: 1, heath: 0.4, dunes: 0.5 }, cell: 170, often: 0.85, sits: 45, likes: ({ day, early }) => Math.max(early, day), rests: [0.1, 0.9], turn: [160, 0.5], shy: 0, says: 'a skylark    somewhere up there' },
  curlew: { lands: { marsh: 1, heath: 0.4, salt: 0.35 }, cell: 210, often: 0.9, sits: 12, likes: ({ day, early, late, night }) => Math.max(early, late, 0.55 * day, 0.35 * night), rests: [9, 30], turn: [140, 0.6], shy: 25, says: 'a curlew    who hears it knows that this is marsh' },
  oystercatcher: { lands: { black: 1, shore: 0.4, marsh: 0.3, shallows: 0.4 }, cell: 190, often: 0.8, sits: 3, likes: ({ day, early, late, night }) => Math.max(early, late, day, 0.3 * night), rests: [10, 40], turn: [120, 0.5], shy: 22, says: 'an oystercatcher    louder than the surf' },
  owl: { lands: { wood: 1 }, cell: 210, often: 0.95, sits: 'tree', likes: ({ night }) => night, rests: [9, 28], turn: [200, 0.65], shy: 13, says: 'an owl    it asks, and answers itself' },
  nightjar: { lands: { heath: 1, dunes: 0.6 }, cell: 190, often: 0.9, sits: 1, likes: ({ late, night }) => Math.max(night, 0.8 * late), rests: [0.4, 5], turn: [130, 0.55], shy: 11, says: 'a nightjar    it sings all night without taking breath' },
  bittern: { lands: { marsh: 1 }, cell: 330, often: 0.95, sits: 1, likes: ({ early, late, night }) => Math.max(early, late, 0.8 * night), rests: [14, 40], turn: [150, 0.6], shy: 40, says: 'a bittern    it blows over the neck of its bottle' },
  frog: { lands: { marsh: 0.55, meadow: 1, wood: 1, heath: 1 }, cell: 11, often: 0.75, sits: 'water', likes: ({ late, night, rain }) => Math.max(night, 0.7 * late, 0.8 * rain), rests: [0.4, 3.4], turn: [21, 0.55], among: 40, shy: 8, says: 'frogs    they fall silent when you come near' },
  toad: { lands: { marsh: 1, meadow: 1, dunes: 1 }, cell: 26, often: 0.5, sits: 'water', likes: ({ late, night }) => Math.max(0.9 * night, 0.6 * late), rests: [2, 7], turn: [33, 0.5], among: 70, shy: 7, says: 'a toad    it purrs like a cat' },
  grasshopper: { lands: { meadow: 1, heath: 0.6, dunes: 0.25 }, cell: 7, often: 0.55, sits: 'grass', likes: ({ sun }) => sun, rests: [1.6, 7], turn: [40, 0.5], shy: 1.6, says: 'grasshoppers    they fiddle for as long as the sun is on them' },
};
const kinds = Object.keys(CAST);
export const SAYS = Object.fromEntries(kinds.map((kind) => [kind, CAST[kind].says]));

/** What hour it is for somebody who sings, all from 0 to 1. */
export function hour() {
  const high = shared.uSun.value[1], dim = swell(high, -0.13, -0.03) * (1 - swell(high, 0.1, 0.34)), after = hours.time % DAY > DAY / 2, { rain, soaked } = weather;
  return { day: swell(high, 0.06, 0.3) * (1 - rain), early: after ? 0 : dim * (1 - rain), late: after ? dim * (1 - rain) : 0, night: hours.night * (1 - rain), sun: shared.uHour.value[3] * swell(high, 0.14, 0.4) * (1 - rain), rain, fresh: soaked * (1 - rain) * swell(high, 0, 0.1) };
}

/** Who lives in one of the squares, if anybody does. */
function settle(kind, i, j) {
  const { lands: likes, cell, often, sits } = CAST[kind], draw = (n) => scatter(i * 7.13 + j * 3.77 + n * 2.39 + 31.7 * kinds.indexOf(kind));
  if (draw(0) > often) return null;
  for (let n = 0; n < (sits === 'water' ? 7 : 1); n++) {
    const x = cell * (i + 0.05 + 0.9 * draw(1 + 2 * n)), z = cell * (j + 0.05 + 0.9 * draw(2 + 2 * n)), shares = lands(x, z);
    if (LANDS.reduce((sum, name, k) => sum + shares[k] * (likes[name] ?? 0), 0) < 0.15 + 0.5 * draw(20)) continue;
    const ground = land.survey(x, z)[0], pond = Math.max(rests(x, z)[0], shares[LANDS.indexOf('marsh')] > 0.6 ? 0 : -9), under = pond - ground;
    if (sits === 'water' ? under < -0.05 || under > 0.3 : typeof sits !== 'number' && under > -0.05) continue; // at the edge of a pond, or not in it
    return { kind, x, z, y: Math.max(ground, pond) + (typeof sits === 'number' ? sits * (0.8 + 0.5 * draw(21)) : 0.1), own: draw(22), next: 0, many: 0 };
  }
  return null;
}

export function makeVoices() {
  const known = Object.fromEntries(kinds.map((kind) => [kind, new Map()])), about = Object.fromEntries(kinds.map((kind) => [kind, []]));
  let turn = 0, dice = 0, sung = []; // until when each of the songs lasts that are being sung, and whose it is
  const chance = () => scatter(dice++ * 1.618 + 8.3);

  /** Looks for those of one kind whom you may hear from where you are. */
  function look(kind, { x, z }) {
    const { cell } = CAST[kind], reach = FAR * SONGS[kind].carries, all = known[kind];
    about[kind] = [];
    for (let i = Math.floor((x - reach) / cell); i <= (x + reach) / cell; i++) for (let j = Math.floor((z - reach) / cell); j <= (z + reach) / cell; j++) {
      const key = i * 1e5 + j;
      if (!all.has(key)) all.set(key, settle(kind, i, j));
      const one = all.get(key);
      if (one && Math.hypot(one.x - x, one.z - z) < reach) about[kind].push(one);
    }
    if (all.size > 6000) all.clear();
  }

  /** Lets one sing, if it is in the mood. */
  function act(one, you, trees, is, t) {
    const { kind, own } = one, { likes, rests: [least, most], turn: [period, share], among, shy, sits } = CAST[kind];
    let dx = one.x - you.x, dz = one.z - you.z, y = one.y;
    one.next = t + 1 + 2 * chance();
    // each has its own turn, but for those by the water: there it goes around like a wave
    const theta = TAU * (t / period + (among ? (0.8 * one.x + 0.6 * one.z) / among : own));
    if (Math.cos(theta) < Math.cos(TAU / 2 * share) || likes(is) < 0.25 + 0.5 * own) return null;
    if (sits === 'tree') {
      const tree = trees.find((tree) => tree.alive && Math.hypot(tree.dx - dx, tree.dz - dz) < 15);
      if (!tree && Math.hypot(dx, dz) < 60) return null;
      if (tree) [dx, dz, y] = [tree.dx, tree.dz, tree.height + 0.75 * tree.tall];
    }
    const away = Math.hypot(dx, dz, y - you.eye);
    if (Math.hypot(dx, dz) < shy * (1 - 0.8 * you.quiet) * (1 + 0.12 * you.pace)) { one.next = t + 4 + 6 * chance(); return null; }
    const song = score(kind, chance());
    one.next = t + song.lasts + least + (most - least) * chance();
    return { kind, x: you.x + dx, z: you.z + dz, y, away, song };
  }

  const voices = {
    calls: [],                     // who has begun to sing since the last frame: see `sing` in sound.js
    /** Who is about, for whoever wants to know. */
    get about() { return Object.values(about).flat(); },

    step(you, trees, t) {
      voices.calls = [];
      look(kinds[turn = (turn + 1) % kinds.length], you);
      if (hours.rate > 3) return;    // nobody sings while the days fly by
      const is = hour();
      sung = sung.filter(([until]) => until > t);
      for (const kind of kinds) for (const one of about[kind]) {
        if (t < one.next || sung.length >= MOST || sung.filter(([, who]) => who === kind).length >= ALIKE) continue;
        if (!one.many++) { one.next = t + 5 * chance(); continue; } // they do not all begin when you come
        const call = act(one, you, trees, is, t);
        if (!call) continue;
        sung.push([t + call.song.lasts, kind]);
        voices.calls.push(call);
      }
    },
  };
  return voices;
}
