import { Vector3 } from 'three';
import { keep } from './buried.js';
import { over, tilting } from './moves.js';
import { TAU } from './psi.js';
import { shake } from './shake.js';
import { lift } from './strewn.js';
import { FURROW, makeNib } from './strokes.js';
import { STROKE } from './trails.js';
import { calm, GAZE } from './walker.js';
import { water } from './water.js';
import { land, shared } from './world.js';

// A long stick in your hand. As you walk, its tip trails through the sand. Where you press you stand still, look down and
// write: with a finger, the mouse, or a gamepad's stick. Two fingers or the other button smooth the sand again. What becomes of
// it is up to wind and water: see traces.js.

// Ways to hold it: where your hand is, m to the right, below your eye and ahead; and the tip, m to the right, ahead and over
// the sand.
const TRAILING = { hand: [0.3, 0.84, 0.6], tip: [0.36, 1.95, 0] }, RAISED = { hand: [0.32, 0.72, 0.42], tip: [0.45, 1.75, 0.4] };
const WRITING = { hand: [0.42, 0.62, 0.16] };
const END = 0.1;                 // m, how much of it is behind your hand
const DOWN = 0.28, LEAN = 0.16;  // m, how far you bend down to write, and forward
const LOOK = -0.95, SEEN = -0.55; // radians: and look at the sand before your feet, and at what you wrote when you are done
const PALM = 0.13;               // m: so far about it a hand smooths the sand
const PAUSE = 0.7;               // s: who stops for so long near the edge of what they see takes a step aside
const FARTHEST = 3.4;            // m, from you to where you can write
const HASTE = 4;                 // m/s: who goes faster than that lifts it
const MARGIN = 1;                // m: and so does who comes that near to what they wrote
const LINE = 0.272;              // m: where the highest waves end

/** Goes on with something that has begun. */
function* on(act) { while (!act.next(yield).done); }

export function makePen(camera, hud, sound, strewn, traces) {
  const spot = new Vector3(), hand = new Vector3(), tip = new Vector3(), along = new Vector3(), up = new Vector3(0, 1, 0);
  const at = { x: 0, z: 0, high: 0 };                     // the tip, in the world, and how high it is over the sand
  const words = makeNib(STROKE, 0.03, 0.0125), line = makeNib(FURROW, 0.08, 0.009);
  const lies = { tip: new Vector3(), hand: new Vector3() }; // both ends, where it lay in the world, or comes to lie
  let mesh = null, long = 1, size = 1, taken = 0;           // taken: how far you have picked it up, 0..1
  let hold = [...RAISED.hand], back = false, near = false, frames = 0, speed = 0, told = false, times = 0;

  /** Where on the sand a place on the screen is, in the world. */
  function under({ x, y }, you) {
    spot.set(x, y, 0.5).unproject(camera).sub(camera.position);
    const flat = Math.hypot(spot.x, spot.z) || 1e-6, { x: cx, y: cy, z: cz } = camera.position;
    let ground = land.at(0, 0)[0], far = 0;
    for (let n = 0; n < 5; n++) {
      far = spot.y < 0 ? Math.min(FARTHEST, (cy - ground) * flat / -spot.y) : FARTHEST;
      ground = land.at(cx + far * spot.x / flat, cz + far * spot.z / flat)[0];
    }
    return { x: you.x + cx + far * spot.x / flat, z: you.z + cz + far * spot.z / flat };
  }

  /** And where on the screen the tip is. */
  function seen(you) {
    const dx = at.x - you.x, dz = at.z - you.z;
    spot.set(dx, land.at(dx, dz)[0], dz).project(camera);
    return { x: spot.x, y: spot.y };
  }

  /** Puts strokes into the sand, wherever it is not under water. Tells how many. */
  function lay(strokes, you, trailing = false) {
    const dry = strokes.filter((one) => {
      const dx = one.x - you.x, dz = one.z - you.z;
      one.ground = land.at(dx, dz)[0];
      return water.at(dx, dz, one.ground)[0] < one.ground + 0.002 && !land.rock(dx, dz);
    });
    if (dry.length) traces.scratch(dry, trailing);
    return dry.length;
  }

  /** You write, until you walk on. `will()`: what you want to do in this frame. Tells whether you would rather lay it down. */
  function* write(you, there, will, asked) {
    const { yaw } = you, look = tilting(you, LOOK), turning = calm ? 0 : -Math.atan(there.x * Math.tan(camera.fov * TAU / 720) * camera.aspect);
    let rested = false, down = false, since = 0, count = 0, lowest = Infinity, off = false, free = false, hovers = false, wipes = false, drowned = false;
    const room = [0, 0], was = { x: you.x, z: you.z }; // how far you are about to step aside and ahead, m
    back = false;
    pen.writes = hud.writes = true;
    Object.assign(at, under(there, you));
    const say = (...lines) => hud.say(lines.map((text, n) => ({ text, y: 0.1 + 0.06 * n, size: 10 })), 7);
    if (++times === 1) say(hud.touch ? 'write with a finger' : 'hold the button down to write', hud.touch ? 'tap the stick up there to walk on' : 'walk on when you are done');
    else if (times === 2) say(hud.touch ? 'two fingers smooth the sand' : 'the other button smooths the sand');
    else hud.hush();
    yield* over(0.5, (s) => {
      will().ahead = will().aside = 0;
      look(s);
      if (calm) return;
      you.yaw = yaw + s * turning;
      you.kneel = DOWN * s;
      you.lean = LEAN * s;
    });

    for (;;) {
      const dt = yield, wish = will(), walks = Boolean(wish.ahead || wish.aside), from = { ...at };
      rested ||= !walks;           // who is on the way when they press need not stop for it
      off = asked() === null;
      if (off || back || (walks && rested)) break;
      wish.ahead = wish.aside = 0;

      let drew = false;
      for (const one of wish.nib ?? []) {
        if (one.x !== undefined) { Object.assign(at, under(one, you)); free = false; hovers = !one.down && !one.wipes; }
        else if (one.dx !== undefined) {
          const { x, y } = seen(you);
          Object.assign(at, under({ x: Math.min(0.95, Math.max(-0.95, x + 2 * one.dx / innerWidth)), y: Math.min(0.85, Math.max(-0.92, y - 2 * one.dy / innerHeight)) }, you));
          free = true;
        }
        if (one.down && !down && !free) you.vx = you.vz = room[0] = room[1] = 0; // or the sand would move under your finger
        if (one.wipes) traces.smooth(at.x, at.z, PALM);
        const strokes = one.down ? words.to(at.x, at.z, 1 - 0.3 * Math.min(1, speed / 2.5)) : down ? words.up() : [];
        if (strokes.length) {
          const all = lay(strokes, you);
          count += all;
          drowned ||= !all;
          for (const { ground } of strokes) lowest = Math.min(lowest, ground);
          shake(6, 1, 70);
        }
        drew ||= one.down || one.wipes;
        ({ down, wipes = false } = one);
      }
      const far = Math.hypot(at.x - from.x, at.z - from.z);
      speed += ((drew ? far / dt : 0) - speed) * (1 - Math.exp(-18 * dt));
      sound()?.scratch(speed, seen(you).x);
      at.high = down ? -0.006 : 0.035;
      since = down || wipes ? 0 : since + dt;            // that you have lifted it

      // Whoever comes to the edge of what they see takes a step, but not under a finger that is about to go on
      const { x, y } = seen(you), past = (v, [low, high]) => Math.min(0, v - low) + Math.max(0, v - high);
      if (free) {
        room[0] = 1.6 * past(x, [-0.7, 0.7]);
        room[1] = 1.6 * past(y, [-0.75, 0.7]);
      } else if (since > PAUSE && since - dt <= PAUSE && count) {
        const goal = { x: x > 0.45 ? -0.25 : x < -0.88 ? 0 : x, y: y < -0.72 ? -0.1 : y }, to = under(goal, you), dx = at.x - to.x, dz = at.z - to.z;
        room[0] = dx * Math.cos(you.yaw) - dz * Math.sin(you.yaw);
        room[1] = -dx * Math.sin(you.yaw) - dz * Math.cos(you.yaw);
      }
      if (!free) {
        const dx = you.x - was.x, dz = you.z - was.z;
        room[0] -= dx * Math.cos(you.yaw) - dz * Math.sin(you.yaw);
        room[1] -= -dx * Math.sin(you.yaw) - dz * Math.cos(you.yaw);
        if (since > PAUSE + 1.6) room[0] = room[1] = 0;  // something is in the way
      }
      Object.assign(was, { x: you.x, z: you.z });
      if (!calm) [wish.aside, wish.ahead] = room.map((v) => (Math.abs(v) < 0.03 ? 0 : Math.min(0.45, Math.max(-0.45, 2.5 * v))));
      if (!free && !hovers && since > PAUSE) Object.assign(at, under({ x: 0.85, y: -0.55 }, you)); // out of the way of what you read
      if (((traces.washed && count) || drowned) && !told) { hud.say([{ text: 'writ in water', y: 0.79, size: 10 }], 5); told = true; }
    }

    lay(words.up(), you);
    sound()?.scratch(speed = 0, 0);
    pen.writes = hud.writes = false;
    if (count) keep(you);
    if (count > 12 && !told) {
      told = true;
      hud.say([{ text: lowest < LINE ? 'the sea will come up here to read it' : 'there it stays    until rain or wind take it', y: 0.79, size: 10 }], 5);
    } else hud.hush();
    const lookUp = tilting(you, count ? SEEN : GAZE), { kneel, lean } = you;
    const rise = over(0.5, (s) => { lookUp(s); you.kneel = kneel * (1 - s); you.lean = lean * (1 - s); });
    rise.next();
    back = false;
    if (off) yield* on(rise); else pen.rises = rise;
    return off;
  }

  const pen = {
    holds: false,                // your hands are full of it
    writes: false,               // and you write: then it goes where `wish.nib` takes it
    rises: null,                 // how you straighten up again
    hand: null,                  // where the hand is that holds it, from where you stand
    lamp: null,                  // where you put your lamp down to write by it, and what it shines at

    /** Whether you go about with it, and can be told something. */
    get idle() { return pen.holds && !pen.writes && taken === 1; },

    /** Where on the screen its tip is, −1..1 each way. */
    tipOn: (you) => seen(you),

    /** You do not want to write any more, or else, not to carry it. */
    back() { back = true; },

    /** You take it out of the sand and along, until you lay it down. For the last two see skim.js. */
    *bear(you, thing, will, asked) {
      const [c, s] = thing.pose;
      ({ size } = thing);
      mesh = lift(thing);
      long = mesh.span.x * size;
      for (const [end, sign] of [[lies.tip, 1], [lies.hand, -1]]) end.set(thing.x + sign * long / 2 * c, thing.h + 0.015, thing.z - sign * long / 2 * s);
      Object.assign(at, { x: lies.tip.x, z: lies.tip.z, high: 0 });
      camera.parent.add(mesh);
      thing.gone = true;
      pen.holds = hud.holds = true;
      back = false;
      for (let away = false; !away;) {
        const dt = yield, there = asked();
        taken = Math.min(1, taken + dt / 0.55);
        if (pen.rises?.next(dt).done) pen.rises = null;
        if (there === null || back) break;
        if (!there || taken < 1) continue;
        if (you.aloft || you.depth > 0.3) hud.say([{ text: you.aloft ? 'not here    there is no sand' : 'not here    the water forgets at once', y: 0.7, size: 10 }], 4);
        else away = yield* write(you, there, will, asked);
      }
      // it comes to lie where its tip is
      if (pen.rises) yield* on(pen.rises);
      pen.rises = null;
      const { x, z } = at, dx = x - you.x - hand.x, dz = z - you.z - hand.z, far = Math.hypot(dx, dz) || 1, way = [dx / far, dz / far];
      const [ox, oz] = [x - long * way[0], z - long * way[1]];
      lies.tip.set(x, land.survey(x, z)[0] + 0.015, z);
      lies.hand.set(ox, land.survey(ox, oz)[0] + 0.015, oz);
      sound()?.toss(false);
      while (taken > 0) taken = Math.max(0, taken - (yield) / 0.4);
      strewn.put({ ...thing, pose: [way[0], -way[1], 0, 0] }, (x + ox) / 2, (z + oz) / 2);
      pen.holds = hud.holds = false;
      pen.hand = null;
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh = null;
    },

    /** Holds it, and lets it trail. After the detector's step: its shadow falls instead of the detector's. */
    step(you, dt) {
      if (!mesh) return;
      if (frames++ % 6 === 0) near = traces.writtenNear(at.x, at.z, near ? 1.15 * MARGIN : MARGIN);
      const goal = pen.writes ? WRITING : you.aloft || you.pace > HASTE || you.depth > 0.05 || near ? RAISED : TRAILING;
      const ease = 1 - Math.exp(-8 * dt), sin = Math.sin(you.yaw), cos = Math.cos(you.yaw), brisk = Math.min(1, you.pace / 1.2);
      hold = hold.map((v, i) => v + (goal.hand[i] - v) * ease);
      const [right, below, ahead] = hold;
      hand.set(right * cos - ahead * sin, you.eye - you.kneel - below + 0.012 * brisk * Math.cos(you.stride), -right * sin - ahead * cos);
      if (!pen.writes) {
        const quick = 1 - Math.exp(-22 * dt), out = goal.tip[1], wide = goal.tip[0] + 0.035 * brisk * Math.sin(you.stride);
        at.x += (you.x + wide * cos - out * sin - at.x) * quick;
        at.z += (you.z - wide * sin - out * cos - at.z) * quick;
        at.high += (goal.tip[2] - at.high) * ease;
        const trails = goal === TRAILING && taken === 1 && at.high < 0.03 && you.pace > 0.25;
        lay(trails ? line.to(at.x, at.z) : line.up(), you, true);
        sound()?.scratch(trails ? 0.13 * you.pace * (1 + 0.3 * Math.cos(you.stride)) : 0, 0.25); // you hardly press it down
      }

      tip.set(at.x - you.x, 0, at.z - you.z);
      tip.y = land.at(tip.x, tip.z)[0] + at.high;
      const e = taken * taken * (3 - 2 * taken);
      for (const [end, lay] of [[tip, lies.tip], [hand, lies.hand]]) if (e < 1) end.set(...['x', 'y', 'z'].map((k) => (1 - e) * (lay[k] - (k === 'y' ? 0 : you[k])) + e * end[k]));
      along.subVectors(tip, hand);
      const far = along.length() + END * e; // stretched to fit
      mesh.face(along.normalize(), up);
      mesh.position.copy(tip).addScaledVector(along, -far / 2);
      mesh.scale.set(far / mesh.span.x, size, size);
      shared.uRod.value.set([...tip, ...hand]);
      shared.uCoil.value = [...tip, 0];
      pen.hand = hand;
      pen.lamp = null;
      if (pen.writes) {
        const place = (right, ahead, high) => { const x = right * cos - ahead * sin, z = -right * sin - ahead * cos; return [x, land.at(x, z)[0] + high, z]; };
        pen.lamp = { from: place(-1.1, 1.15, 0.5), onto: place(0.1, 1.35, 0) };
      }
    },
  };
  return pen;
}
