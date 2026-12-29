import { Quaternion, Vector3 } from 'three';
import { describe, KEEPER, keep, pouch, take, TREASURE, TRASH } from './buried.js';
import { approach, around, handSize, inHand, mix, over, tilting, turn } from './moves.js';
import { TAU } from './psi.js';
import { shake } from './shake.js';
import { isFlat, KINDS, lift } from './strewn.js';
import { calm, GAZE } from './walker.js';
import { water } from './water.js';
import { land } from './world.js';

// Beachcombing. You see something, go there and pick it up. What the sea gives (see gifts.js) is yours. Everything else
// goes back to where it lay, only a starfish goes back into the sea. A snail's shell you can hold to your ear, stones and
// sticks you can throw: see skim.js, and with a long stick you can write: see pen.js.

const SEEN = calm ? 3.4 : 12;    // m, from where you go for a gift
const REACH = 2.4, FAR = 5;      // and for anything else, or a long stick
const ARM = 0.95;                // m, how near your feet must be, or you walk there first
const DOWN = 0.72;               // m, how far you bend
const FINGER = [26, 8];          // px, how far off a press may be, for a gift, and for anything else
const EAR = [0.3, -0.02, 0.03];  // where that is, seen from your eye

export function makeCombing(camera, hud, sound, strewn, rings, skim, pen) {
  const spot = new Vector3(), from = new Vector3(), hand = new Vector3(...inHand), ear = new Vector3(...EAR);
  const turned = new Quaternion(), shown = new Quaternion(), UP = new Vector3(0, 1, 0), ACROSS = new Vector3(1, 0, 0);
  let act = null, goal = null, then = null; // what you do, what for, and what you want after that
  let pressed = false, moving = false, rested = false, will = null, now = 0, aimed; // where you pressed last

  const away = (you, { x, z }) => Math.hypot(x - you.x, z - you.z);
  /** All there is to be picked up so near you: what lies there, and a stick that floats. */
  const about = (you, reach) => { const one = skim?.toy?.adrift, near = strewn.about(you, reach); return one && away(you, one) < reach ? [...near, one] : near; };
  const ask = () => { const at = aimed; aimed = undefined; return at; }; // where you have pressed, since you were asked last
  /** Where a thing lies on the screen, in pixels from a place there (−1..1 each way), and how near, m. */
  function look(you, { x, z, h }, at) {
    spot.set(x - you.x, h + 0.01, z - you.z);
    const far = spot.distanceTo(camera.position);
    spot.project(camera);
    return Math.abs(spot.z) > 1 ? null : { off: Math.hypot((spot.x - at.x) * innerWidth, (spot.y - at.y) * innerHeight) / 2, far, x: spot.x, y: spot.y };
  }
  /** The same for the nearest part of a long one. */
  function lookAlong(you, thing, at) {
    const { x, z, size, shape, pose: [c, s] } = thing, half = size * (KINDS[shape]?.long ?? 0);
    return (half ? [0, -1, -0.67, -0.33, 0.33, 0.67, 1] : [0]).map((k) => look(you, { ...thing, x: x + k * half * c, z: z - k * half * s }, at))
      .reduce((a, b) => (b && b.off < (a?.off ?? Infinity) ? b : a), null);
  }

  /** What a press at a place on the screen means, if it means something that lies there. `singing`: you may well want to dig. */
  function under(you, at, singing, wanted = () => true) {
    const px = innerHeight / 2 / Math.tan(camera.fov * TAU / 720); // that a metre has, one metre from your eye
    let best = null, least = 1;
    if (!you.aloft) for (const thing of about(you, SEEN)) {
      const { says, writes } = KINDS[thing.shape] ?? {};
      if (!wanted(thing) || (!thing.gift && (singing || !says || away(you, thing) > (writes ? FAR : REACH)))) continue;
      const seen = lookAlong(you, thing, at);
      if (!seen) continue;
      const share = seen.off / (0.022 * thing.size * px / seen.far + FINGER[thing.gift ? 0 : 1] * (hud.touch ? 1.3 : 1));
      if (share < least) { least = share; best = thing; }
    }
    return best;
  }

  /** Bends down to something, so much of the way, or up again. */
  function bend(you, thing, share) {
    const distance = away(you, thing);
    you.kneel = share * Math.min(DOWN, Math.max(0.15, you.eye - thing.h - 0.75)); // what floats is higher up
    you.lean = share * Math.min(0.75, Math.max(0, distance - 0.5));
    return -Math.atan2(you.eye - you.kneel - thing.h, distance - you.lean); // how you look at it
  }

  function* pick(you, thing) {
    combing.leads = !calm && away(you, thing) > ARM;
    const there = yield* approach(you, thing, ARM, () => will, () => moving);
    combing.leads = false;
    if (!there) return;

    combing.busy = combing.still = true;
    const mesh = lift(thing), size = handSize(mesh), mine = thing.gift;
    const { yaw, pitch } = you, turning = around(Math.atan2(you.x - thing.x, you.z - thing.z) - yaw);
    yield* over(0.42, (s) => {
      if (calm) return;
      const eyes = bend(you, thing, s);
      you.yaw = yaw + s * turning;
      you.pitch = mix(pitch, eyes, s);
    });

    if (KINDS[thing.shape]?.writes) { // that you take along
      sound()?.pick(thing, TRASH);
      hud.say([{ text: thing.name, y: 0.76, size: 17 }, { text: KINDS[thing.shape].says[0], y: 0.84, size: 10 },
        { text: hud.touch ? 'tap the sand to write    tap the stick up there to lay it down' : 'click to write    q to lay it down', y: 0.9, size: 10 }], 7);
      const lookUp = tilting(you, GAZE);
      pen.rises = over(0.6, (s) => { if (!calm) bend(you, thing, 1 - s); lookUp(s); });
      pen.rises.next();
      combing.still = false;
      yield* pen.bear(you, thing, () => will, ask);
      return;
    }

    // out of the sand, before your eyes
    let passed = 0;
    const lay = Math.atan2(thing.pose[1], thing.pose[0]);
    /** So much of the way from where it lay to where you look at it. */
    const carry = (s, dt) => {
      turn(mesh, passed += dt);
      if (s === 1) { mesh.position.copy(hand); mesh.scale.setScalar(size); return; }
      camera.worldToLocal(from.set(thing.x - you.x, thing.h + 0.4 * mesh.span.y * thing.size, thing.z - you.z));
      mesh.position.lerpVectors(from, hand, s);
      mesh.scale.setScalar(mix(thing.size, size, s * s));
      turned.setFromAxisAngle(UP, lay);
      if (thing.back) turned.multiply(shown.setFromAxisAngle(ACROSS, Math.PI));
      turned.premultiply(camera.getWorldQuaternion(shown).invert());
      mesh.quaternion.slerpQuaternions(turned, shown.copy(mesh.quaternion), s);
    };
    thing.gone = true;
    camera.add(mesh);
    if (KINDS[thing.shape]?.tosses) { // that goes straight into your hand
      sound()?.pick(thing, TRASH);
      const lookUp = tilting(you, thing.tossed ? -0.16 : GAZE), { says } = KINDS[thing.shape], words = says[Math.floor(thing.own * 9.99) % says.length], how = skim.hint(you, thing);
      if (!thing.tossed || how) hud.say([{ text: thing.name, y: 0.76, size: 17 }, { text: words, y: 0.84, size: 10 }, { text: how, y: 0.9, size: 10 }], 6);
      carry(0, 0);
      const rises = over(0.5, (s) => { if (!calm) bend(you, thing, 1 - s); lookUp(s); }), holds = skim.bear(you, mesh, thing, ask);
      combing.still = false;
      aimed = undefined;
      rises.next();
      for (let up = false, held = holds.next(); !held.done || !up;) {
        const dt = yield;
        up ||= rises.next(dt).done;
        if (!held.done) held = holds.next(dt);
      }
      return;
    }
    let kind = TRASH, words;
    if (mine) {
      const first = !pouch.found[thing.name];
      take({ ...thing, kind: thing.great ? TREASURE : KEEPER });
      kind = thing.great ? TREASURE : first ? KEEPER : TRASH;
      words = describe(thing, pouch.kept.slice(0, -1));
      keep(you);
      shake(...[[18], [40, 5, 100], [55, 9, 120]][kind]);
    } else {
      const { says, flies } = KINDS[thing.shape], some = isFlat(thing) ? flies.slice(1) : says;
      words = some[Math.floor(thing.own * 9.99) % some.length];
    }
    sound()?.pick(thing, kind);
    const lookUp = tilting(you, -0.16);
    yield* over(0.85, (s, dt) => {
      if (!calm) bend(you, thing, 1 - s);
      lookUp(s);
      carry(s, dt);
    });
    const { shape } = thing, { hums, flies } = KINDS[shape] ?? {};
    hud.say([{ text: thing.name, y: 0.76, size: mine ? 24 : 17 }, { text: words, y: 0.84, size: 10 }, { text: flies ? skim.hint(you, thing) : '', y: 0.9, size: 10 }]);
    const holding = function* () { for (pressed = false; !pressed && !moving;) carry(1, yield); };
    yield* holding();

    if (hums && !moving) yield* listen(mesh);
    hud.hush();
    if (flies) {                 // that you may keep in your hand
      combing.still = false;
      if (!pressed || !skim.faced(you)) aimed = undefined;
      yield* skim.bear(you, mesh, thing, ask);
      return;
    }
    if (mine) yield* stow(you, mesh, size);
    else if (!(shape === 'starfish' && (yield* back(you, mesh)))) {
      const lookDown = tilting(you, GAZE);
      yield* over(0.5, (s, dt) => { // where it was
        if (!calm) bend(you, thing, 0.6 * Math.sin(s * Math.PI));
        lookDown(s);
        carry(1 - s, dt);
      });
      if (!calm) bend(you, thing, 0);
      sound()?.toss(false);
      thing.gone = false;
    }
    mesh.removeFromParent();
    mesh.geometry.dispose();
  }

  /** Into the pouch. */
  function* stow(you, mesh, size) {
    const lookDown = tilting(you, GAZE);
    combing.still = false;
    yield* over(0.5, (s, dt) => {
      lookDown(s);
      mesh.focus(0.12 * s);
      mesh.position.y = hand.y - 0.5 * s * s;
      mesh.scale.setScalar(size * (1 - 0.9 * s));
    });
  }

  /** At your ear, the hollow of a shell picks its own notes out of all that sounds around you. */
  function* listen(mesh) {
    const small = 0.5 * mesh.scale.x, large = mesh.scale.x;
    hud.say([{ text: 'you hear the sea', y: 0.76, size: 17 }, { text: 'or everything there is to hear, in the shape of a shell', y: 0.84, size: 10 }]);
    yield* over(0.6, (s) => {
      sound()?.hark(s);
      mesh.position.lerpVectors(hand, ear, s);
      mesh.scale.setScalar(mix(large, small, s));
    });
    for (pressed = false; !pressed && !moving;) yield;
    yield* over(0.4, (s) => {
      sound()?.hark(1 - s);
      mesh.position.lerpVectors(ear, hand, s);
      mesh.scale.setScalar(mix(small, large, s));
    });
  }

  /** The nearest water deep enough for a starfish, as an offset from you. */
  function deep(you) {
    for (let r = 2; r < 40; r += 1.5) for (let k = 0; k < 24; k++) {
      const a = you.yaw + TAU * (k % 2 ? k + 1 : -k) / 48, x = -r * Math.sin(a), z = -r * Math.cos(a), ground = land.at(x, z)[0];
      if (water.at(x, z, ground)[0] - ground > 0.3) return { x: 1.12 * x, z: 1.12 * z, r: 1.12 * r, a };
    }
    return null;
  }

  /** In a high arc back into the sea. Tells whether there is any. */
  function* back(you, mesh) {
    const there = deep(you);
    if (!there) return false;
    const { yaw } = you, turning = around(there.a - yaw), lookOut = tilting(you, -0.08);
    yield* over(0.5, (s) => {
      if (!calm) you.yaw = yaw + s * turning;
      lookOut(s);
      mesh.position.y = hand.y - 0.09 * Math.sin(Math.PI * s);
    });
    camera.parent.attach(mesh);
    from.copy(mesh.position);
    const seconds = 0.55 + there.r / 13, high = 0.8 + 0.09 * there.r, large = mesh.scale.x;
    sound()?.whoosh();
    for (let gone = 0; gone < seconds;) {
      const dt = yield, s = Math.min(1, (gone += dt) / seconds), level = water.at(there.x, there.z, land.at(there.x, there.z)[0])[0];
      mesh.position.set(mix(from.x, there.x, s), mix(from.y, level, s) + 4 * high * s * (1 - s), mix(from.z, there.z, s));
      mesh.scale.setScalar(mix(large, 1.3, Math.min(1, 3 * s)));
      mesh.rotateX(7 * dt);
      mesh.rotateY(4 * dt);
    }
    mesh.visible = false;
    rings.touch(you.x + there.x, you.z + there.z, now, 1.4);
    sound()?.plop({ dx: there.x, dz: there.z, away: there.r }, you);
    hud.say([{ text: 'back in the sea    it made a difference to this one', y: 0.79, size: 10 }], 5);
    return true;
  }

  function begin(you, thing) {
    hud.hush();
    rested = moving = false;
    goal = thing;
    act = pick(you, thing);
    act.next();
  }

  function leave() {
    act = goal = null;
    combing.busy = combing.still = combing.leads = false;
  }

  /** `otherwise`: you have begun something else. */
  const step = (you, wish, otherwise, dt, t) => {
    if (otherwise && combing.leads) leave();
    will = wish;
    now = t;
    const walks = Boolean(wish.ahead || wish.aside);
    rested ||= !walks;           // who is on the way when they see something need not stop for it
    moving = walks && rested;
    if (!act?.next(dt).done) return;
    leave();
    if (then) begin(you, then);
    then = null;
  };

  const combing = {
    busy: false,                 // your hands are full
    still: false,                // and you cannot walk
    leads: false,                // your feet know where to
    step,

    /** A press at a place on the screen, or none in particular. Tells whether it was for something that lies there, or that you hold. */
    press(you, at = null, singing = false) {
      pressed = true;
      aimed = at;
      if (combing.busy) {
        then = at && pen?.idle ? under(you, at, true) : null;
        if (then) aimed = null;  // for a gift you lay the stick down
        return true;
      }
      const thing = under(you, at, singing), going = Boolean(act);
      if (going && thing === goal) return true;
      if (going) leave();        // not to that one, then
      if (thing) begin(you, thing);
      return going || Boolean(thing);
    },

    /** The gift or long stick that a press at some place on the screen would be for, and where that lies. */
    aim(you, at, singing) {
      const thing = under(you, at, singing, ({ gift, shape }) => gift || KINDS[shape].writes);
      return thing && lookAlong(you, thing, at);
    },

    /** A gift before your eyes, or whatever else is `wanted`: how far it is, and where on the screen. Of several the nearest. */
    glint(you, reach, wanted = ({ gift }) => gift) {
      let best = null;
      if (!you.aloft) for (const thing of strewn.about(you, reach)) {
        const seen = wanted(thing) && look(you, thing, { x: 0, y: 0 });
        if (seen && Math.abs(seen.x) < 0.9 && Math.abs(seen.y) < 0.9 && seen.far < (best?.far ?? Infinity)) best = { ...seen, thing };
      }
      return best;
    },
  };
  return combing;
}
