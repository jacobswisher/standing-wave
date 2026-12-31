import { Vector3 } from 'three';
import { pouch } from './buried.js';
import { hours } from './hours.js';
import { MARKS, within } from './marks.js';
import { follow, ringAt } from './maze.js';
import { TAU } from './psi.js';
import { shake } from './shake.js';
import { weather } from './weather.js';

// What you make of the marks under the beach (see marks.js). Once you have seen one from high up it is on your map, and when you
// come to it you know the place. A labyrinth you can walk: each of its rings has a note, and whoever comes to the middle by the way,
// and not over the stones, gets what fishermen walked it for: a good wind.

const HIGH = 6.5;                // m that your eyes must be over one
const WIDE = 0.13, STEEP = 0.15; // so wide must it be, and so high your eyes, as a share of how far off it is
const LOOK = 0.8;                // s, for so long
const MIDST = 8;                 // the middle, as one of the rings
const BLOWS = [10, 80, 160];     // s: a good wind is up, it begins to fade, it is gone

/** From 0 to 1 as x goes from a to b, like a swell. */
const swell = (x, a, b) => Math.sin(TAU / 4 * Math.min(1, Math.max(0, (x - a) / (b - a)))) ** 2;

export function makeWonder(camera, sound, stains) {
  const spot = new Vector3();
  let looked = 0, walk = null, blown = Infinity;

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
  }

  const wonder = {
    get walk() { return walk; }, // the labyrinth you are in, how far along its way, and in which of its rings

    /** Once you stand where you stand now, and the camera sees what it sees. */
    step(you, dt) {
      const { near } = stains, known = pouch.marks;
      const strange = near.find((mark) => !known.has(mark.key) && shows(mark));
      looked = strange ? looked + dt : 0;
      if (looked > LOOK) { known.add(strange.key); looked = 0; }
      tread(you);
      weather.fair = swell(blown += dt, 0, BLOWS[0]) * (1 - swell(blown, BLOWS[1], BLOWS[2]));

      const here = near.find((mark) => known.has(mark.key) && inside(mark, you));
      if (!here || pouch.places.some(([key]) => key === here.key)) return;
      pouch.places.push([here.key, here.kind, Math.round(here.x), Math.round(here.z)]);
      sound()?.arrive();
    },
  };
  return wonder;
}
