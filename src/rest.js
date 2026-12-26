import { mix, over, tilting } from './moves.js';
import { re, TAU } from './psi.js';
import { calm } from './walker.js';

// Sitting in the sand for a while. All that lives here gets used to whoever keeps still, and comes closer.

const DOWN = 0.86, BACK = 0.24;  // m, how far that brings your eyes down, and back
const SEAT = 0.5;                // m, how far behind your feet you sit
const TAMING = 22, SCARE = 1.2;  // s, how long it takes until they trust you, and until they no longer do
const STANDING = 0.3;            // how far they do if you only stand still

export function makeRest(hud, sound, traces) {
  let act = null, up = false;

  function* sit(you) {
    const { kneel, lean, pitch } = you, level = tilting(you, -0.03), bow = calm ? 0 : 0.16;
    yield* over(1.2, (s) => {
      you.sat = s;
      you.kneel = mix(kneel, DOWN, s);
      you.lean = mix(lean, -BACK, s) + bow * Math.sin(TAU / 2 * s);
      if (pitch < -0.1) level(s);    // from the sand to the horizon
    });
    sound()?.settle();
    while (!up) yield;
    rest.still = false;
    sound()?.settle();
    let mark = !you.aloft;           // what you leave behind in the sand
    yield* over(0.8, (s) => {
      if (mark && s > 0.3) { traces.seat(you, SEAT); mark = false; }
      you.sat = 1 - s;
      you.kneel = mix(DOWN, 0, s);
      you.lean = mix(-BACK, 0, s) + bow * Math.sin(TAU / 2 * s);
    });
  }

  const rest = {
    busy: false,                 // on your way down, down there, or on your way up
    still: false,                // and you cannot walk

    /** Sits down where you stand, or gets up again. */
    toggle(you, digging) {
      if (act) { up = true; return; }
      if (you.depth > 0.03) {
        hud.say([{ text: 'not here    you would get wet', y: 0.7, size: 10 }], 4);
        return;
      }
      digging.level(you.x, you.z, 0);
      up = false;
      act = sit(you);
      act.next();
      rest.busy = rest.still = true;
    },

    rise() { up = true; },

    /** Moves it on. Whoever wants to walk gets up, and so does whoever is found by a wave. */
    step(you, wish, busy, dt, t) {
      if (act) {
        if (wish.ahead || wish.aside) up = true;
        if (!up && you.depth > 0.05) {
          up = true;
          sound()?.step({ depth: 0.2, force: 1 });
          hud.say([{ text: 'the sea has found you', y: 0.7, size: 10 }], 4);
        }
        if (act.next(dt).done) { act = null; rest.busy = false; }
        if (!calm) you.bob = [you.bob[0], you.bob[1] + re(0.0035 * you.sat, TAU * t / 4.4)]; // your breath
      }
      const goal = rest.still && you.sat === 1 ? 1 : you.pace < 0.2 && !act && !busy ? STANDING : 0;
      you.quiet += (goal - you.quiet) * (1 - Math.exp(-dt / (goal > you.quiet ? TAMING : SCARE)));
    },
  };
  return rest;
}
