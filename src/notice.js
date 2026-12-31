import { keep, pouch } from './buried.js';
import { DRAWN } from './drawn.js';
import { glance, heavens } from './glance.js';
import { DAY, hours } from './hours.js';
import { landOf } from './isle.js';
import { NOTES } from './notes.js';
import { when } from './sights.js';
import { WHOLE } from './sketch.js';
import { SONGS } from './songs.js';
import { squall } from './squall.js';
import { land, shared } from './world.js';

// What you see and hear, you draw in your notebook, one thing at a time and without a word. How well you know somebody is told by
// how many waves you have of them: s of all there is to know, 0..1, is WHOLE ** s of them. For more you have to come closer, or take your
// glass, and look for a while. Nothing is noticed that is not large enough in the picture, or has a dune before it.

const LOOKS = 10;                  // a second, all of them at the sky, where some things are quickly gone, and every other one at what you are drawing
const LONG = 10;                   // s, for all there is to know of somebody
const FULL = 0.08;                 // of the height of the picture: as large as that you see everything of it
const LEAST = 0.2;                 // so much there must be to see of somebody you have never met
const MET = 0.15;                  // and so much you have to know until they are in your book
const MORE = 0.03;                 // for less than that you do not take out your pencil again
const LURE = 1.8;                  // so many times as much there must be to learn from somebody else, for you to turn away before you are done
const STAYS = new Set(['daisy', 'buttercup', 'cornflower', 'poppy', 'knapweed', 'heather', 'burrow', 'wrack', 'ribbons', 'limpet', 'winkle']); // they can wait until everybody else has gone
const SONG = 0.34;                 // of all there is to know of a song, each time that you hear it from nearby

const FLOWERS = [null, 'daisy', 'buttercup', 'cornflower', 'poppy', 'knapweed']; // see `sweet` in plants.js
const clear01 = (v) => Math.min(1, Math.max(0, v));

/** Whoever could be there, some of them at a time (fish only from nearby: farther off the water shows you nothing but the sky): [who, where, how large, m; and how large it has to be in the picture, if not FULL; and how high it stands]. */
const GROUPS = [
  ({ gulls }) => gulls.map(({ x, y, z }) => ['gull', x, y, z, 0.45]),
  ({ flock }) => flock.map(({ x, y, z }) => ['sanderling', x, y, z, 0.2]),
  ({ crabs }) => (crabs ? [['ghost crab', crabs.dx, land.at(crabs.dx, crabs.dz)[0] + 0.04, crabs.dz, 0.14, 0.05]] : []),
  ({ seals }) => seals.map(({ x, y, z, size }) => ['seal', x, y, z, 1.4 * size]),
  ({ fish }) => (fish && Math.hypot(fish.dx, fish.dz) < 5 ? [['fish', fish.dx, fish.y, fish.dz, 0.5]] : []),
  ({ dog }) => (dog ? [['dog', dog.x, dog.y, dog.z, 0.7, 0.12]] : []),
  ({ pools }) => pools.folk.map(({ kind, dx, y, dz, size }) => [kind, dx, y, dz, size, 0.025]),
  ({ waders }) => waders.map(({ kind, dx, y, dz }) => [kind, dx, y + 0.25, dz, 1, FULL, 1]),
  ({ grazers }) => grazers.map(({ kind, dx, y, dz, size, horns, spots }) => (kind === 'rabbit' ? [kind, dx, y, dz, 0.28 * size, 0.05] : [spots ? 'fawn' : horns ? 'roebuck' : 'deer', dx, y, dz, 1.05 * size, FULL, 1.05 * size])),
  ({ insects }) => insects.map(({ name, dx, y, dz }) => [name.replace(/^an? /, ''), dx, y, dz, 0.13, 0.05]),
  ({ blooms, you }) => blooms.map(({ kind, x, z, h, has }) => [kind === 'heather' ? kind : FLOWERS[Math.min(5, Math.floor(6 * has))], x - you.x, h + 0.35, z - you.z, 0.3]).filter(([who]) => who),
  ({ doors }) => doors.map(({ dx, y, dz }) => ['burrow', dx, y, dz, 0.4, 0.06, 0.3]),
];

export function makeNotice(camera) {
  const known = (who) => pouch.notes[who]?.[0] ?? half[who] ?? 0, half = {}; // of those that you have only just begun with
  // Who could be drawn, by the group they are in: [who, how much of them could be known from here, how far away they are, m, and how long it takes to see all of that, s]
  const offers = Array.from({ length: GROUPS.length + 2 }, () => []), GLOWS = GROUPS.length, SKY = GLOWS + 1;
  let looked = 0, turn = 0, next = 0, now = null, sung = null, flashed = null, news = false, kept = 0;

  /** How much there is to learn. */
  const gain = ([who, most]) => (known(who) || most > LEAST ? Math.max(0, most - known(who)) : 0);
  /** And how much that draws you to it: what is over in a moment does so more than what stays. */
  const hurry = ([who, , , long]) => (long < LONG ? 9 : STAYS.has(who) ? 0.1 : 1), pull = (one) => gain(one) * hurry(one);

  function look(n, what) {
    const { large, clear, shows } = glance(camera), dark = 1 - 0.75 * hours.night, all = {};
    if (n === GLOWS) { // you count some of them
      const { glows } = what, some = Math.ceil(glows.length / 24), lit = some * glows.filter(({ dx, y, dz }, k) => k % some === 0 && shows(dx, y, dz, 0.16) > 0).length;
      offers[n] = lit ? [['fireflies', clear01(lit / 14), 0, LONG]] : [];
      return;
    }
    for (const [who, dx, y, dz, size, full = FULL, tall = 0] of GROUPS[n](what)) {
      const share = NOTES[who] ? large(dx, y, dz, size) : 0, far = Math.hypot(dx, y - camera.position.y, dz);
      if (share) (all[who] ??= []).push([who, clear01(share / full) ** 0.8 * (far < 6 ? 1 : dark), far, LONG, () => clear(dx, y, dz, tall)]);
    }
    offers[n] = Object.values(all).flatMap((some) => { // the best of a kind that nothing hides
      for (const [who, most, far, long, part] of some.sort((one, other) => other[1] - one[1]).slice(0, 3)) { const much = part(); if (much > 0.3) return [[who, most * Math.sqrt(much), far, long]]; }
      return [];
    });
  }

  /** What is in the sky; and in the sea by night, if you wade through it: see water.js. */
  function above(what) {
    const view = glance(camera), power = shared.uPower.value, all = [], { you } = what;
    for (const [who, share] of Object.entries(heavens(view, you, what.lights))) {
      if (who === 'moon') all.push([who, clear01(share / 0.16) ** 0.8, 0, LONG]);
      else if (who === 'milky way') all.push([who, power > 2 ? 1 : 0.62, 0, LONG]);
      else if (who === 'green flash') { if (share > 0.5) all.push([who, 1, 0, 1.6]); }
      else if (who === 'lightning') { if (share > 0.1) all.push([who, 1, 0, 0]); }
      else if (who === 'venus' || who === 'jupiter' || who === 'saturn') { if (share > 0.08) all.push([who, clear01(power / 7) ** 0.8, 0, LONG]); }
      else all.push([who, clear01(share / 0.16), 0, LONG]);
    }
    if (hours.night > 0.6 && you.awash > 0.06 && you.pace > 0.3 && you.pitch < -0.1) all.push(['sparkle', 1, 0, LONG]);
    return all.filter(([, most]) => most > 0);
  }

  /** You know somebody better, by so much. */
  function learn(who, by, far, you) {
    if (!(by > 0)) return;
    const much = known(who) + by, note = pouch.notes[who];
    news = true;
    if (note) { note[0] = Math.round(1e4 * much) / 1e4; if (far) note[4] = Math.min(note[4] || Infinity, far < 10 ? Math.round(10 * far) / 10 : Math.round(far)); }
    else if (much < MET) half[who] = much;
    else {
      pouch.notes[who] = [much, 1 + Math.floor(hours.time / DAY), when(), landOf(you.x, you.z), far && Math.round(far)];
      delete half[who];
      notice.last = who;
    }
  }

  const notice = {
    /** What you are drawing: { who, waves: how many of them you have, fresh: whether you have never drawn it before }, or null. */
    get now() { return now && { ...now, waves: WHOLE ** known(now.who) }; },
    /** What you have begun with last. */
    last: null,

    /** `what` there could be to see: see `motifs` in main.js; `calls`: who has begun to sing since the last frame. `may`: whether you have eyes and ears for it. */
    step(you, what, calls, may, t, dt) {
      if (!may) { now = sung = null; for (const some of offers) some.length = 0; return; }
      if (t > looked + 1 / LOOKS) {
        looked = t;
        const mine = now && !now.song ? offers.findIndex((some) => some.some(([who]) => who === now.who)) : -1;
        offers[SKY] = above(what);
        look(mine >= 0 && mine < SKY && turn++ % 2 ? mine : next++ % SKY, what);
      }
      for (const { kind, away, song } of calls) {
        if (!NOTES[kind] || DRAWN[kind]) continue; // whoever can be drawn as they look you have to see for that
        const near = 1 / (1 + (away / SONGS[kind].carries) ** 1.6), most = clear01(1.3 * near);
        if (gain([kind, most]) > MORE && !(sung && sung.until > t && sung.most > most)) sung = { who: kind, most, far: away, from: t + away / 340, until: t + away / 340 + song.lasts, long: song.lasts };
      }

      // the best there is to see, or what you hear, unless somebody stands there who could be gone after that
      const all = offers.flat(), mine = now && !now.song && all.find(([who]) => who === now.who), best = all.reduce((one, other) => (pull(other) > pull(one) ? other : one), ['', 0]);
      const seen = mine && gain(mine) > 0 && (mine === best || pull(best) < LURE * hurry(mine) * mine[1]) ? mine : gain(best) > MORE ? best : null;
      const begin = (who, song) => { if (now?.who !== who) now = { who, song, fresh: !pouch.notes[who] }; };
      if (seen && !(hurry(seen) < 1 && sung?.until > t && sung.from <= t)) {
        const [who, , far, long] = seen;
        begin(who, false);
        if (who === 'lightning') { if (squall.flash !== flashed) { flashed = squall.flash; learn(who, Math.min(gain(seen), 0.34), 0, you); } } // each of them is over at once
        else learn(who, Math.min(gain(seen), dt / long), far, you);
      } else if (sung && t < sung.until) {
        if (t < sung.from) return;
        begin(sung.who, true);
        learn(sung.who, Math.min(gain([sung.who, sung.most]), dt / sung.long * Math.max(SONG * sung.most, MET)), sung.far, you);
      } else now = sung = null;
      if (news && !now && t > kept + 40) { keep(you); [news, kept] = [false, t]; } // (whoever leaves takes all of it along: see main.js)
    },
  };
  return notice;
}
