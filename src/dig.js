import { Vector3 } from 'three';
import { around, describe, keep, listen, pouch, take, TRASH } from './buried.js';
import { ENOUGH, makeCrust } from './crust.js';
import { cast } from './metal.js';
import { handSize, inHand, mix, over, tilting, turn } from './moves.js';
import { water } from './water.js';
import { shake } from './shake.js';
import { land } from './world.js';
import { makeTrowel } from './trowel.js';
import { calm, GAZE } from './walker.js';

// Digging: one press, one scoop. If the thing lies deeper, the hole stays and goes on singing.
// If not, it rises out of the sand while its waves fall into step, and you hold it up. Many a thing comes up in a crust,
// and until you have rubbed that off, or knocked it off with another press, nobody can say what it is.

const WIDE = 0.17;              // m, half-width of a hole
const EDGE = 0.13;              // m, as near as that you can dig beside rock
const REPOSE = 0.6;             // the slope at which sand comes to rest
const SCOOP = 0.12, DEEPEST = 0.4;
const KNEEL = 0.72;             // m, down to the sand
const MOST = 6;                 // holes that are remembered
const SINGS = 0.35;             // so loud must it be over a hole for you to go on there
const BROAD = 0.24;             // m, so far beside its middle a thing still comes out of it
const HAND = 0.18;              // m, thumb to little finger
const CRUSTED = 0.35;           // of the trash that can. All that is worth keeping does, unless it is of gold
const FEELS = [[30], [40, 5, 100], [55, 9, 120]]; // how your hand shakes when it is trash, something to keep, a treasure

const ordinal = (n) => n + ((n % 100 > 10 && n % 100 < 14 ? 0 : [0, 'st', 'nd', 'rd'][n % 10]) || 'th');
const MANY = ['', 'a hand', 'two hands', 'three hands', 'four hands', 'five hands'];

/** How wide the heap is that holds the sand of a hole so deep. Loose, it takes up a fifth more room. */
const wideOf = (deep) => Math.cbrt(1.2 * 3 / REPOSE * WIDE ** 2 * Math.sqrt(Math.PI) / 2 * deep);

export function makeDigging(camera, hud, sound) {
  const holes = [];             // newest first: { x, z, deep, heap: { x, z, holds }, filling }
  const trowel = makeTrowel(), crust = makeCrust(camera, hud), place = new Vector3();
  const from = new Vector3(), to = new Vector3(...inHand);
  let act = null, pressed = false, moving = false, down = false, patience = 0; // down: on your knees
  let site = null, facing = 0, since = 9; // the hole you are at, which way you look at it, and how long ago the last scoop was, s
  let will = null;              // what you want to do now
  const told = {}, still = (what, most) => (told[what] = (told[what] ?? 0) + 1) <= most; // whether you are to be told that again

  const surface = (you, { x, z }) => land.at(x - you.x, z - you.z)[0];
  const away = (you, hole) => Math.hypot(hole.x - you.x, hole.z - you.z);
  const eye = (you, hole) =>    // where it is from the hole: right, up, back
    [0, you.eye - you.kneel - surface(you, hole), away(you, hole) - you.lean];
  const slant = (you, hole) => { // the pitch at which you look at it
    const [, up, back] = eye(you, hole);
    return -Math.atan2(up, back);
  };

  /**
   * Where you mean to dig. After a scoop the coil takes a moment to come back from beside you: whoever does not wait
   * for it goes on where they look, if that is at the hole.
   */
  function meant(you, coil) {
    if (moving || since > 1.2 || site.filling || you.pitch > -0.1) return coil;
    const far = you.lean + eye(you, site)[1] / Math.tan(-you.pitch), x = you.x - far * Math.sin(you.yaw), z = you.z - far * Math.cos(you.yaw);
    return Math.hypot(x - site.x, z - site.z) < 0.5 ? { x, z } : coil;
  }

  /** Goes down some metres, leaning over the hole. */
  function kneel(you, hole, metres) {
    down = metres > 0;
    you.kneel = metres;
    you.lean = metres / KNEEL * Math.min(0.5, Math.max(0, away(you, hole) - 0.8));
  }

  function* scoop(you, spot) {
    let hole = holes.find((one) => !one.filling && Math.hypot(one.x - spot.x, one.z - spot.z) < 0.2);
    if (hole) {                 // another scoop from the same hole, a little further your way
      hole.x = mix(hole.x, spot.x, 0.5);
      hole.z = mix(hole.z, spot.z, 0.5);
    } else {
      const aside = { x: spot.x - 0.48 * Math.cos(you.yaw), z: spot.z + 0.48 * Math.sin(you.yaw) };
      holes.unshift(hole = { ...spot, deep: 0, heap: { ...aside, holds: 0 }, filling: false });
      holes.length = Math.min(holes.length, MOST);
    }

    const { deep, heap } = hole, { holds } = heap;
    const more = Math.min(DEEPEST - deep, SCOOP * (1 - deep / 0.7));
    const [thing] = around(hole, BROAD).filter((one) => one.deep < deep + more + 0.03).sort((a, b) => a.deep - b.deep);
    const mesh = thing && cast(thing.name, true); // now, as it takes a moment
    patience = thing ? 0 : 2.5; // if there is nothing, stay down a little: you may want to go on

    // down on your knees, eyes on it
    const flood = water.at(spot.x - you.x, spot.z - you.z)[0] - surface(you, spot), wet = flood > 0.02;
    const { kneel: high, pitch, yaw } = you, low = Math.max(0.1, KNEEL - Math.max(0, flood));
    const turn = Math.atan2(you.x - hole.x, you.z - hole.z) - yaw, ready = high < low ? 0.45 : 0.25;
    site = hole;
    facing = yaw + turn;
    const sin = Math.sin(facing), cos = Math.cos(facing), dx = heap.x - hole.x, dz = heap.z - hole.z;
    const above = [dx * cos - dz * sin, REPOSE * wideOf(holds) + 0.14, dx * sin + dz * cos]; // the heap: right, up, back
    trowel.go([[0.03, 0.14, 0.1], [0.12, 1, 0.5], 0], ready);
    yield* over(ready, (s) => {
      if (calm) return;
      kneel(you, hole, mix(high, low, s));
      you.pitch = mix(pitch, slant(you, hole), s);
      you.yaw = yaw + s * Math.atan2(Math.sin(turn), Math.cos(turn));
    });

    // a scoop comes out here and lands there
    sound()?.scoop(wet);
    shake(26, 3, 70);
    trowel.go([[0, -deep - more, -0.04], [0.08, 0.9, 0.7], 0], 0.24);
    yield* over(0.24, (s) => { hole.deep = deep + more * s / 2; });
    trowel.go([[-0.04, 0.16, -0.02], [0.15, 0.3, 1], 0], 0.22);
    yield* over(0.22, (s) => { hole.deep = deep + more * (1 + s) / 2; });
    trowel.go([above, [1, 0.4, 0.55], 2.2], 0.24);
    yield* over(0.24);
    sound()?.toss(wet);
    yield* over(0.3, (s) => { heap.holds = holds + more * s; });
    trowel.go(null, 0.4);
    if (thing) yield* behold(you, hole, thing, mesh);
    else astray(you, hole);
  }

  /** There was nothing in that hole, and will not be: but what sang lies beside it, and you are told where. */
  function astray(you, hole) {
    const heard = around(hole, 0.8).map((one) => ({ ...one, off: Math.hypot(one.x - hole.x, one.z - hole.z) })).sort((a, b) => a.off - b.off)[0];
    if (!heard || heard.off < BROAD || listen(heard, 0).level < listen(hole, 0).level + 0.1) return;
    const dx = heard.x - hole.x, dz = heard.z - hole.z, right = dx * Math.cos(you.yaw) - dz * Math.sin(you.yaw), ahead = -dx * Math.sin(you.yaw) - dz * Math.cos(you.yaw);
    const where = Math.abs(right) > Math.abs(ahead) ? `to the ${right > 0 ? 'right' : 'left'}` : ahead > 0 ? 'further on' : 'nearer to you';
    hud.say([{ text: `not here    it is louder ${MANY[Math.max(1, Math.round(heard.off / HAND))]} ${where}`, y: 0.7, size: 10 }], 5);
  }

  /** Now you know what it is, and it is yours. Returns what you are told. */
  function name(you, thing) {
    const { kind, notes, missed, found, out, key } = thing, again = take(thing), lost = key.split(',', 2).join();
    keep(you);
    const note = kind === TRASH ? notes[again - 1] ?? `your ${ordinal(again)}` : describe(thing, pouch.kept.slice(0, -1));
    const same = out && pouch.kept.slice(0, -1).some(([, other]) => other.split(',', 2).join() === lost) && out;
    const wanted = missed && pouch.missed.includes(key) && 'the very one that was lost here';
    return [{ text: thing.name, y: 0.76, size: kind === TRASH ? 17 : 24 }, { text: note, y: 0.84, size: 10 }, { text: found || same || wanted || '', y: 0.89, size: 10 }];
  }

  /** You rub it until it is bare, or knock it against your boot, or walk off. */
  function* rub(thing, show) {
    hud.say([{ text: thing.lump, y: 0.76, size: 17 }, { text: !still('rub', 3) ? '' : hud.touch ? 'rub it with a finger' : 'rub it with the mouse', y: 0.84, size: 10 }]);
    let on = 0, felt = 0;
    for (pressed = false; !pressed && !moving && crust.bare < ENOUGH;) {
      const dt = yield, rubs = crust.rub(will.nib, dt);
      on += (Number(rubs) - on) * (1 - Math.exp(-9 * dt));
      show(dt * (1 - on));       // it does not turn under your finger
      sound()?.rub(crust.speed, crust.side, crust.bare);
      if (rubs && (felt += crust.speed * dt) > 0.7) { shake(7, 1, 70); felt = 0; }
    }
    sound()?.rub(0, 0, 1);
    sound()?.bare(thing);
    shake(...FEELS[thing.kind]);
    crust.fall();
  }

  function* behold(you, hole, thing, mesh) {
    const caked = thing.lump && (thing.kind !== TRASH || thing.draw(14) < CRUSTED), size = handSize(mesh);
    let turned = 0;
    const show = (dt) => turn(mesh, turned += dt);
    if (caked) crust.cover(mesh);
    camera.add(digging.held = mesh);
    digging.tells = { name: caked ? thing.lump : thing.name, more: 'fresh out of the sand' };
    sound()?.find(thing, caked);
    shake(...FEELS[caked ? TRASH : thing.kind]);

    // up it comes, a tangle of waves that slowly agree on what they are
    const bottom = surface(you, hole) - hole.deep, lookUp = tilting(you, -0.16);
    mesh.fresh = true;
    yield* over(1.7, (s, dt) => {
      lookUp(s);
      camera.worldToLocal(from.set(hole.x - you.x, bottom, hole.z - you.z));
      const up = Math.min(1, 1.5 * s);
      mesh.focus(0.45 * (1 - s) ** 1.5);
      mesh.position.lerpVectors(from, to, up);
      mesh.scale.setScalar(size * mix(0.25, 1, up));
      show(dt);
    });
    mesh.fresh = false;
    if (caked) yield* rub(thing, show);
    const words = name(you, thing);
    hud.say(words);
    digging.tells = { name: thing.name, more: words[1].text };

    // look at it as long as you like
    yield* over(0.5, (s, dt) => show(dt));
    for (pressed = false; !pressed && !moving;) show(yield);

    // into the bag it goes, and you leave the beach as you found it, unless there is more
    const more = listen(hole, 0, { clear: digging.clear }).under > SINGS;
    if (pressed) hud.hush(); else hud.say(words, 3); // who walks on may still be reading
    digging.still = false;
    hole.filling = !more;
    sound()?.toss(false);
    const { kneel: low } = you, lookDown = tilting(you, more ? -Math.atan2(you.eye - surface(you, hole), away(you, hole)) : GAZE);
    yield* over(0.55, (s, dt) => {
      kneel(you, hole, mix(low, 0, s));
      lookDown(s);
      mesh.focus(0.12 * s);
      mesh.position.y = to.y - 0.5 * s * s;
      mesh.scale.setScalar(size * (1 - 0.9 * s));
      show(dt);
    });
    camera.remove(mesh);
    digging.held = digging.tells = null;
    mesh.traverse(({ geometry }) => geometry.dispose());
    const why = thing.id < 0 ? 'iron hides what lies beside it' : 'there is more';
    if (more && still(why, 2)) hud.say([{ text: `the hole still sings    ${why}`, y: 0.7, size: 10 }], 6);
  }

  const digging = {
    mesh: trowel.mesh,
    busy: false,                // the detector lies beside you
    still: false,               // and you cannot walk
    held: null,                 // what you hold up
    tells: null,                // what that is, as you know it by now: { name, more }
    /** The hole that you kneel at: { x, z, deep }. */
    get pit() { return act || down ? site : null; },
    /** Whether some hole has not given up its thing yet. */
    get open() { return holes.some((hole) => !hole.filling); },

    /** How deep the sand has been dug away at a place. */
    clear: (x, z) => holes.reduce((most, hole) => {
      const r = Math.hypot(x - hole.x, z - hole.z) / WIDE;
      return Math.max(most, hole.deep * Math.exp(-(r ** 4)));
    }, 0),

    /** The press that digs where the coil is, or that puts the find away. */
    press(you, coil) {
      pressed = true;
      if (act) return;
      const spot = meant(you, coil);
      if ([0, 1, 2, 3, 4].some((n) => land.rock(spot.x - you.x + Math.sign(n) * EDGE * Math.cos(n * Math.PI / 2), spot.z - you.z + Math.sign(n) * EDGE * Math.sin(n * Math.PI / 2)))) {
        hud.say([{ text: 'rock    dig where there is sand between', y: 0.7, size: 10 }], 4);
        sound()?.clink();
        shake(12, 1, 40);
        return;
      }
      hud.hush();
      act = scoop(you, spot);
      act.next();
      digging.busy = digging.still = true;
    },

    /** Moves everything on. Returns the holes and heaps, as [x, z, height, width]. */
    step(you, wish, dt) {
      moving = Boolean(wish.ahead || wish.aside);
      will = wish;
      crust.step(dt);
      if (act?.next(dt).done) {
        act = null;
        since = 0;
        digging.busy = digging.still = false;
      }
      since += dt;
      if (site) trowel.step(place.set(site.x - you.x, surface(you, site), site.z - you.z), eye(you, site), facing, dt);
      if (!act && down) {
        patience = moving ? 0 : patience - dt;
        if (patience <= 0) {    // up again, your eyes still on the same sand
          const before = slant(you, site);
          kneel(you, site, you.kneel < 0.002 ? 0 : you.kneel * Math.exp(-5 * dt));
          you.pitch += slant(you, site) - before;
        }
      }
      for (const hole of holes) {
        hole.filling ||= !act && away(you, hole) > 7;
        if (!hole.filling) continue;
        const gone = 1 - Math.exp(-1.6 * dt);
        hole.deep = mix(hole.deep, 0.006, gone);
        hole.heap.holds = mix(hole.heap.holds, 0, gone);
      }
      return holes.flatMap(({ x, z, deep, heap }) => {
        const wide = wideOf(heap.holds);
        return [[x, z, -deep, WIDE], [heap.x, heap.z, REPOSE * wide, wide + 0.01]];
      });
    },

    /** Fills in what is open about a place, and leaves your body to somebody else. */
    level(x, z, reach) {
      down = false;
      for (const hole of holes) hole.filling ||= Math.hypot(hole.x - x, hole.z - z) < reach;
    },
  };
  return digging;
}
