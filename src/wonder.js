import { Vector3 } from 'three';
import { pouch } from './buried.js';
import { hours } from './hours.js';
import { MARKS, within } from './marks.js';
import { follow, ringAt } from './maze.js';
import { TAU } from './psi.js';
import { shake } from './shake.js';
import { weather } from './weather.js';

// What you make of the marks under the beach (see marks.js). Once you have seen one from high up you know of it, and when you
// come to it you are told what it was. A labyrinth you can walk: each of its rings has a note, and whoever comes to the middle by
// the way, and not over the stones, gets what fishermen walked it for.

const HIGH = 6.5;                // m that your eyes must be over one
const WIDE = 0.13, STEEP = 0.15; // so wide must it be, and so high your eyes, as a share of how far off it is
const LOOK = 0.8;                // s, for so long
const MIDST = 8;                 // the middle, as one of the rings
const NAILS = 3;                 // so many of them, and you begin to wonder
const BLOWS = [10, 80, 160];     // s: a good wind is up, it begins to fade, it is gone

/** From 0 to 1 as x goes from a to b, like a swell. */
const swell = (x, a, b) => Math.sin(TAU / 4 * Math.min(1, Math.max(0, (x - a) / (b - a)))) ** 2;

export function makeWonder(camera, hud, sound, stains) {
  const spot = new Vector3(), wondered = new Set();
  let looked = 0, news = null, taught = pouch.marks.size > 1, walk = null, blown = Infinity;

  /** Whether you see from where your eyes are now that there is something. */
  function shows({ dx, dz, ground, up, kind }) {
    if (up < HIGH || hours.mist > 0.4) return false;
    const far = spot.set(dx, ground, dz).distanceTo(camera.position), { x, y, z } = spot.project(camera);
    return MARKS[kind].size[0] > WIDE * far && up > STEEP * far && z < 1 && Math.abs(x) < 0.85 && Math.abs(y) < 0.85;
  }
  /** Whether you stand in it. */
  function inside(mark, you) {
    const [a, b] = within(mark, [you.x, you.z]), [long, wide] = MARKS[mark.kind].size;
    return Math.abs(a) < long && Math.abs(b) < wide;
  }

  /** The way through a labyrinth, as far as you have come. */
  function tread(you) {
    const maze = stains.near.find(({ kind, away, reach }) => kind === 'labyrinth' && away < reach + 3);
    if (maze?.key !== walk?.key) walk = maze ? { key: maze.key, at: 0, ring: 0, done: false } : null;
    if (!walk) return;
    const [ahead, aside] = within(maze, [you.x, you.z]);
    walk.at = follow(walk.at, aside, ahead);
    if (!walk.at) walk.done = false; // from the beginning
    const ring = ringAt(walk.at);
    if (ring === walk.ring) return;
    walk.ring = ring;
    if (!ring) return;
    const home = ring === MIDST && !walk.done;
    sound()?.tread(ring, home);
    shake(...(home ? [42, 4, 110] : [14]));
    if (!home) return;
    walk.done = true;
    blown = 0;
    news = { text: 'you walked all of it    here comes a good wind', seconds: 7 };
  }

  const wonder = {
    get walk() { return walk; }, // the labyrinth you are in, how far along its way, and in which of its rings

    /** Once you stand where you stand now, and the camera sees what it sees. `quiet`: you can be told something. */
    step(you, quiet, dt) {
      const { near } = stains, known = pouch.marks;
      const strange = near.find((mark) => !known.has(mark.key) && shows(mark));
      looked = strange ? looked + dt : 0;
      if (strange && looked > LOOK) {
        known.add(strange.key);
        looked = 0;
        news = { above: strange.key, text: taught ? 'there, too, something lies under the sand' : 'something lies under the sand there    only from up high do you see it', seconds: 7 };
      }
      tread(you);
      weather.fair = swell(blown += dt, 0, BLOWS[0]) * (1 - swell(blown, BLOWS[1], BLOWS[2]));

      if (news?.above && !near.some(({ key, up }) => key === news.above && up > HIGH / 2)) news = null; // you are down again
      if (!quiet) return;
      if (news) {
        if (news.above) taught = true;
        hud.say([{ text: news.text, y: 0.7, size: 10 }], news.seconds);
        news = null;
        return;
      }
      const here = near.find((mark) => inside(mark, you));
      if (!here) return;
      if (!known.has(here.key)) {
        if (here.kind !== 'ship' || wondered.has(here.key) || !(pouch.found['clench nail'] >= NAILS)) return;
        wondered.add(here.key);
        hud.say([{ text: 'so many nails    from up high you would see why', y: 0.7, size: 10 }], 7);
      } else if (!pouch.places.some(([key]) => key === here.key)) {
        pouch.places.push([here.key, here.kind, Math.round(here.x), Math.round(here.z)]);
        const [name, more] = MARKS[here.kind].words;
        hud.say([{ text: name, y: 0.76, size: 20 }, { text: more, y: 0.84, size: 10 }], 8);
        sound()?.arrive();
      }
    },
  };
  return wonder;
}
