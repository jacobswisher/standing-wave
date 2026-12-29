import { Group, Vector3 } from 'three';
import { keep, pouch } from './buried.js';
import { BREEZE, fly, launch, LINE, ownOf, windAt } from './flight.js';
import { hours } from './hours.js';
import { cast } from './metal.js';
import { approach, around, mix, over, tilting } from './moves.js';
import { kitesNear } from './pegs.js';
import { TAU } from './psi.js';
import { makeSail } from './sail.js';
import { shake } from './shake.js';
import { calm, GAZE } from './walker.js';
import { water } from './water.js';
import { weather } from './weather.js';
import { gusts, land, WIND } from './world.js';

// Here and there somebody has tied down a kite, and it flies all by itself. You can take the string and walk on with it, your
// hands free, lead it through the sky, see what it sees, and tie it down again wherever you like. There it stays.

const SEEN = 340;                // m, from how far you see one
const PEG = 0.29, IN = 0.15;     // m: along the peg to where the string is wound about it, and how deep it stands
const NEAR = 4.6, ARM = 0.95;    // m, from where you can go and take it, and how near you go
const TOLD = 9;                  // m, from where you are told what it is
const DOWN = 0.74;               // m, how far you bend
const HANG = 2.3;                // m down the string from the kite, there its camera hangs
const LONG = 0.42;               // s: who holds the key, or the sign, for so long, wants to tie it down
const EDGE = 1.25;               // radians to either side of the wind, no farther can it fly

const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
const soft = (s) => s * s * (3 - 2 * s);
/** What is left of an angle, if you take so much off it. */
const beyond = (a, much) => Math.sign(a) * Math.max(0, Math.abs(a) - much);

export function makeKites(camera, hud, sound) {
  const group = new Group(), flat = new Group(), flying = new Map(); // what water shows of them, and what it does not; key → what there is of each
  const spot = new Vector3(), along = new Vector3(), hung = new Vector3();
  let mine = null;                 // the one whose string you hold
  let act = null, will = null, moving = false, rested = false; // what your hands do, as in comb.js
  let holds = 0, held = false, ties = false; // for how long you have held the key, whether that has been answered, and with that you want to tie it down
  let lead = null, raised = 0;     // where you lead it, and how far you have raised your hands for that
  let above = false, risen = 0, yaw = 0, pitch = 0; // whether you look down from it, how far up you are, and where you look
  let heard = null, looked = false, now = 0, since = Infinity; // what you have been told about, and since when you hold one

  // One that never flies, so that whatever draws the others is there before the first of them.
  const first = makeSail(0), pattern = [first.line, first.dark, cast('peg')];
  for (const mesh of [first.sail, ...pattern]) mesh.visible = false;
  group.add(first.sail);
  flat.add(...pattern);

  const say = (text, seconds = 5) => hud.say([{ text, y: 0.7, size: 10 }], seconds);

  /** Where the string of one that is tied down ends, in the world. */
  const pegged = ({ x, z, ground }) => ({ x: x - 0.17 * PEG * Math.cos(WIND), y: ground + PEG - IN, z: z - 0.17 * PEG * Math.sin(WIND) });
  /** And that of yours: at your belt, or before you. */
  function grip(you) {
    const up = soft(raised), right = mix(-0.21, -0.05, up), ahead = you.lean + mix(0.12, 0.42, up), high = you.eye - 0.75 * you.kneel - mix(0.74, 0.44, up) + you.bob[1];
    const s = Math.sin(you.yaw), c = Math.cos(you.yaw);
    return { x: you.x + right * c - ahead * s, y: high, z: you.z - right * s - ahead * c };
  }

  function raise({ key, x, z }) {
    const own = ownOf(key), sail = makeSail(own), peg = cast('peg'), it = { key, x, z, own, sail, peg, ground: land.survey(x, z)[0], taken: 0 };
    it.before = pegged(it);
    it.kite = launch(it.before, TAU * own);
    group.add(sail.sail);
    flat.add(sail.line, sail.dark, peg);
    return it;
  }
  function drop(it) {
    group.remove(it.sail.sail);
    flat.remove(it.sail.line, it.sail.dark, it.peg);
    it.sail.dispose();
    it.peg.geometry.dispose();
    flying.delete(it.key);
  }

  /** Where on the screen something is, −1..1 each way, if it is before you, and how far. */
  function onScreen(at) {
    spot.copy(at);
    const far = spot.distanceTo(camera.position);
    spot.project(camera);
    return Math.abs(spot.z) < 1 ? { x: spot.x, y: spot.y, far } : null;
  }
  const px = (a, b) => Math.hypot((a.x - b.x) * innerWidth, (a.y - b.y) * innerHeight) / 2;
  /** The peg that a press at a place on the screen is for, and where it is there. While the detector sings you mean what you hear, if you do not hit the peg itself. */
  function under(you, at, singing = false) {
    if (you.aloft || you.sat || mine) return null;
    for (const it of flying.values()) {
      if (Math.hypot(it.x - you.x, it.z - you.z) > NEAR) continue;
      const { x, y, z } = pegged(it), seen = onScreen(along.set(x - you.x, y, z - you.z));
      if (seen && px(seen, at) < (singing ? 8 : hud.touch ? 38 : 24) + 90 / seen.far) return { it, ...seen };
    }
    return null;
  }

  /** Bends down to something, so much of the way, or up again. */
  function bend(you, { x, z }, share) {
    const distance = Math.hypot(x - you.x, z - you.z);
    you.kneel = DOWN * share;
    you.lean = share * Math.min(0.6, Math.max(0, distance - 0.4));
    return -Math.atan2(you.eye - you.kneel - land.at(x - you.x, z - you.z)[0], Math.max(0.3, distance - you.lean));
  }
  function* down(you, there) {
    const { yaw: was, pitch: high } = you, turning = around(Math.atan2(you.x - there.x, you.z - there.z) - was);
    yield* over(0.5, (s) => {
      if (calm) return;
      const eyes = bend(you, there, s);
      you.yaw = was + s * turning;
      you.pitch = mix(high, eyes, s);
    });
  }

  function* take(you, it) {
    kites.leads = !calm && Math.hypot(it.x - you.x, it.z - you.z) > ARM;
    const there = yield* approach(you, { x: it.x, z: it.z, h: it.ground }, ARM, () => will, () => moving);
    kites.leads = false;
    if (!there) return;
    kites.busy = kites.still = true;
    yield* down(you, it);
    sound()?.pick({ ring: [420, 0.05] }, 0);
    shake(24);
    mine = it;
    since = now;
    // your eyes go up the string to where it flies
    const { yaw: was, pitch: low } = you, { kite } = it;
    yield* over(1.7, (s) => {
      it.taken = Math.min(1, 1.6 * s);
      if (calm) return;
      bend(you, it, 1 - Math.min(1, 1.6 * s));
      const dx = kite.x - you.x, dz = kite.z - you.z;
      you.yaw = was + s * around(Math.atan2(-dx, -dz) - was);
      you.pitch = mix(low, 0.86 * Math.atan2(kite.y - you.eye, Math.hypot(dx, dz)), s);
    });
    it.taken = 1;
    hud.say([{ text: 'it pulls a little', y: 0.76, size: 17 },
      { text: hud.touch ? 'lead it with a finger    tap it to see what it sees' : 'hold the button on it and lead it    click it to see what it sees', y: 0.84, size: 10 },
      { text: hud.touch ? 'hold the little kite up there to tie it down' : 'hold k to tie it down', y: 0.9, size: 10 }], 9);
  }

  function* tie(you) {
    const it = mine, s = Math.sin(you.yaw), c = Math.cos(you.yaw), there = { x: you.x - 0.72 * s, z: you.z - 0.72 * c };
    kites.busy = kites.still = true;
    yield* down(you, there);
    Object.assign(it, there, { ground: land.survey(there.x, there.z)[0] });
    sound()?.scoop(false);
    shake(30);
    yield* over(0.35, (share) => { it.taken = 1 - share; });
    it.taken = 0;
    mine = lead = null;
    leave(it, there);
    keep(you);
    const lookUp = tilting(you, GAZE);
    yield* over(0.6, (share) => { if (!calm) bend(you, there, 1 - share); lookUp(share); });
    say('here it stays    you will see it from far off');
  }

  /** Remembers where it is. */
  const leave = ({ key }, { x, z }) => { pouch.kites[key] = [x, z].map((v) => Math.round(100 * v) / 100); };

  function begin(some) {
    hud.hush();
    rested = moving = false;
    act = some;
    act.next();
  }

  /** You are up there, or down here again. */
  function look(you, on) {
    if (on && (mine.kite.lies > 0.4 || mine.kite.y - you.eye < 7)) { say('there is not enough wind    it waits for some'); return; }
    above = on;
    if (!on) return;
    const dx = you.x - mine.kite.x, dz = you.z - mine.kite.z;
    yaw = Math.atan2(-dx, -dz);
    pitch = -Math.atan2(mine.kite.y - you.eye, Math.hypot(dx, dz)) + 0.16;
    if (!looked) { looked = true; say(`there you are    ${hud.touch ? 'tap' : 'click'} to come down again`, 7); }
  }

  function tieDown(you) {
    if (you.aloft) say('not here    the peg wants sand');
    else if (you.depth > 0.03) say('not here    the peg would not hold');
    else begin(tie(you));
  }

  const kites = {
    mesh: group, flat,
    busy: false, still: false, leads: false, // as in comb.js
    get above() { return above || risen > 0; }, // whether you look down from it, or are on the way
    get flown() { return Boolean(mine && mine.kite.lies < 0.1); }, // whether you hold the string of one that is up there
    get ties() { return ties; },             // whether you want to tie yours down, as soon as you stand
    all: () => [...flying.values()].map(({ key, x, z, taken, kite }) => ({ key, x, z, taken, y: kite.y, lies: kite.lies, pull: kite.pull, tight: kite.tight })),
    /** Where they are, from where you stand: [{ x, y, z, mine }]. */
    sails: (you) => [...flying.values()].filter(({ kite }) => kite.lies < 0.1).map((one) => ({ x: one.kite.x - you.x, y: one.kite.y, z: one.kite.z - you.z, mine: one === mine })),
    height: 0,                               // how far up you are, 0..1
    hand: null,                              // where your left hand is, from where you stand, while you lead it
    heard: { flap: [0, 1, 0], hum: [0, 1, 0] }, // how loud a sail and a string are, how the wind blows there, as a share of a good one, and from which side
    swoops: null,                            // where it comes down so low and fast that birds fly up

    /** Down again. */
    land(you) { look(you, false); },

    /** A press at a place on the screen: tells whether it was for a kite. */
    press(you, at, singing) {
      if (above) look(you, false);
      if (risen > 0 || (act && (kites.busy || under(you, at)))) return true;
      if (mine) {
        const seen = onScreen(mine.sail.middle);
        if (!seen || px(seen, at) > 40 + 900 / seen.far) return false;
        look(you, true);
        return true;
      }
      const found = under(you, at, singing);
      if (found) begin(take(you, found.it));
      return Boolean(found);
    },

    /** Where on the screen the peg is that such a press would be for. */
    aim: under,
    /** One before your eyes that is near enough. */
    glint(you, reach) {
      if (mine || you.aloft) return null;
      for (const it of flying.values()) {
        const { x, y, z } = pegged(it), seen = Math.hypot(it.x - you.x, it.z - you.z) < reach && onScreen(along.set(x - you.x, y, z - you.z));
        if (seen && Math.abs(seen.x) < 0.9 && Math.abs(seen.y) < 0.9) return seen;
      }
      return null;
    },

    /** Before you walk: what you want to do with it. `otherwise`: your hands are busy with something else, `sits`: you sit. */
    wish(you, wish, otherwise, sits, dt) {
      will = wish;
      const walks = Boolean(wish.ahead || wish.aside);
      rested ||= !walks;
      moving = walks && rested;
      if (act && otherwise && kites.leads) { act = null; kites.leads = false; }
      if (act?.next(dt).done) { act = null; kites.busy = kites.still = kites.leads = false; }

      if (wish.kite) {
        holds += dt;
        if (!held && !act && !otherwise) {
          if (mine && lead) held = true; // it leads it
          else if (mine && holds > LONG) held = ties = true;
          else if (!mine && !sits && !you.aloft) {
            const one = [...flying.values()].find((it) => Math.hypot(it.x - you.x, it.z - you.z) < NEAR);
            held = true;
            if (one) begin(take(you, one));
          }
        }
      } else {
        if (holds && !held && mine && !act && !otherwise) look(you, !above);
        holds = 0;
        held = false;
      }
      if (ties && above) look(you, false); // first you come down, and get up
      if (ties && !sits && !act && !risen) { ties = false; if (mine && !otherwise) tieDown(you); }

      if (above) {                 // your eyes are up there, and your feet go where those look
        yaw += wish.turn;
        pitch = clamp(pitch + wish.tilt, -1.5, 0.7);
        const push = Math.hypot(wish.ahead, wish.aside), turn = around(yaw - Math.atan2(wish.aside, wish.ahead) - you.yaw), ease = 1 - Math.exp(-7 * dt);
        Object.assign(wish, { turn: push > 0.05 ? ease * turn : 0, tilt: ease * (GAZE - you.pitch), ahead: push * Math.max(0, Math.cos(turn)), aside: 0 });
      }

      const leads = mine && !act && !above && !otherwise;
      for (const { x, y, dx, dy, down: pressed } of (leads && wish.nib) || []) {
        if (!pressed) lead = null;
        else if (x !== undefined) lead = { at: { x, y } };
        else {
          lead ??= { yaw: Math.atan2(you.x - mine.kite.x, you.z - mine.kite.z), pitch: Math.atan2(mine.kite.y - you.eye, Math.hypot(mine.kite.x - you.x, mine.kite.z - you.z)) };
          if (dx !== undefined) { lead.yaw -= 0.0026 * dx; lead.pitch = clamp(lead.pitch - 0.0026 * dy, 0, 1.45); }
        }
      }
      if (!leads) lead = null;
      if (lead && !raised) hud.hush();
      raised = clamp(raised + (lead ? 4 : -4) * dt, 0, 1);
      if (!lead) return;
      // it stays in view
      const { kite } = mine, ease = 1 - Math.exp(-(lead.at ? 1.6 : 3.4) * dt), half = Math.atan(Math.tan(camera.fov * TAU / 720) * camera.aspect), high = camera.fov * TAU / 720;
      wish.turn += ease * beyond(around(Math.atan2(you.x - kite.x, you.z - kite.z) - you.yaw), lead.at ? 0.62 * half : 0.1);
      wish.tilt += ease * beyond(Math.atan2(kite.y - you.eye, Math.hypot(kite.x - you.x, kite.z - you.z)) - you.pitch, lead.at ? 0.55 * high : 0.08);
    },

    /** Once you stand where you stand now: the wind blows, and all of them fly on. */
    step(you, dt, t) {
      now = t;
      const near = kitesNear(you.x, you.z, SEEN, pouch.kites);
      for (const it of [...flying.values()]) if (it !== mine && !near.some(({ key }) => key === it.key)) drop(it);
      const missing = near.find(({ key }) => !flying.has(key)); // one at a time, as it takes a moment
      if (missing) flying.set(missing.key, raise(missing));

      kites.swoops = null;
      for (const it of flying.values()) {
        const { kite } = it, [gust] = gusts.at(kite.x - you.x, kite.z - you.z), end = pegged(it), hand = grip(you), { taken } = it;
        for (const k of ['x', 'y', 'z']) end[k] = mix(end[k], hand[k], taken);
        const ground = (x, z) => { const [h] = land.at(x - you.x, z - you.z); return Math.max(h, water.at(x - you.x, z - you.z, h)[0]); };
        fly(kite, end, it.before, (high) => windAt(high, gust, { ...weather, mist: hours.mist }), ground, it === mine && lead ? goal(you, end) : null, dt, t);
        it.before = end;
        if (it === mine) {
          const speed = Math.hypot(kite.vx, kite.vy, kite.vz);
          if (lead && kite.pull > 9) shake(Math.min(36, 2.2 * kite.pull), 1, 320);
          if (speed > 4 && kite.y - ground(kite.x, kite.z) < 6) kites.swoops = { x: kite.x, z: kite.z };
        }
      }
      if (mine && !kites.busy && you.depth < 0.03 && !you.aloft) leave(mine, you); // if you go now, somebody ties it down there
      kites.hand = mine && raised > 0.3 ? spot.set(mine.before.x - you.x, mine.before.y, mine.before.z - you.z).clone() : null;
    },

    /** Places the camera, if you look down from it. Tells how far up you are, 0..1. */
    rise(you, dt) {
      if (above && (!mine || mine.kite.lies > 0.6)) above = false;
      risen = clamp(risen + (above ? 1 : -1.3) * dt / (calm ? 0.01 : 2.3), 0, 1);
      if (!mine && !risen) return 0;
      if (mine) {
        const { x, y, z, way } = mine.kite;
        along.set(x - HANG * way[0], y - HANG * way[1], z - HANG * way[2]);
        hung.lerp(along, risen ? 1 - Math.exp(-2.4 * dt) : 1);
      }
      if (!risen) return 0;
      const s = soft(risen), sin = Math.sin(yaw), cos = Math.cos(yaw);
      camera.position.lerp(spot.set(hung.x - you.x + 0.3 * cos, hung.y, hung.z - you.z - 0.3 * sin), s); // beside the string
      camera.rotation.set(mix(you.pitch, pitch, s), you.yaw + s * around(yaw - you.yaw), calm || !mine ? 0 : 0.05 * s * mine.kite.lean, 'YXZ');
      return s;
    },

    /** Puts all of them where the camera sees them now. */
    show(you, t) {
      const s = Math.sin(you.yaw), c = Math.cos(you.yaw), cw = Math.cos(WIND), sw = Math.sin(WIND);
      for (const it of flying.values()) {
        it.sail.set(it.kite, it.before, you, camera.position, t);
        const { x, y, z } = it.before, free = it.taken > 0.4;
        // it leans away from what pulls at it; at your belt it hangs across
        if (free) it.peg.face(along.set(-0.9 * c, 0.25, 0.9 * s), spot.set(-s, 0, -c));
        else it.peg.face(along.set(-0.17 * cw, 1, -0.17 * sw), spot.set(cw, 0, sw));
        it.peg.position.set(x - you.x, y, z - you.z).addScaledVector(along.normalize(), -PEG);
      }
      const seen = mine && !act && !above && !risen ? onScreen(mine.sail.middle) : null;
      hud.leads = seen && Math.abs(seen.x) < 1.1 && Math.abs(seen.y) < 1.1 ? { x: (seen.x + 1) * innerWidth / 2, y: (1 - seen.y) * innerHeight / 2, r: 40 + 900 / seen.far } : null;
      hud.flies = mine ? (above ? 2 : 1) : 0;
      kites.height = soft(risen);
      listen(you);
    },

    /** Tells you what it is that you have come to. */
    tell(you) {
      for (const it of flying.values()) {
        const away = Math.hypot(it.x - you.x, it.z - you.z);
        if (away > 40 && heard === it.key) heard = null;
        if (it === mine || away > TOLD || heard === it.key) continue;
        heard = it.key;
        if (it.key in pouch.kites) return;
        hud.say([{ text: 'a kite', y: 0.76, size: 20 }, { text: 'somebody tied it down and went home. it flies for whoever comes', y: 0.84, size: 10 }], 7);
        return;
      }
      if (mine && !looked && now > since + 30) { looked = true; say(hud.touch ? 'tap your kite to see what it sees' : 'press k to see what your kite sees'); }
    },
  };

  /** Where you lead it: the place in the sky that your finger is on, as far as the wind lets it go there. */
  function goal(you, end) {
    if (lead.at) {
      spot.set(lead.at.x, lead.at.y, 0.5).unproject(camera).sub(camera.position);
      lead.yaw = Math.atan2(-spot.x, -spot.z);
      lead.pitch = Math.atan2(spot.y, Math.hypot(spot.x, spot.z));
    }
    const high = clamp(lead.pitch, 0.13, 1.4), aside = clamp(around(-lead.yaw - TAU / 4 - WIND), -EDGE, EDGE), flat = LINE * Math.cos(high);
    return { x: end.x + flat * Math.cos(WIND + aside), y: end.y + LINE * Math.sin(high), z: end.z + flat * Math.sin(WIND + aside) };
  }

  /** How the nearest of them sounds from where your ears are. */
  function listen(you) {
    const rx = Math.cos(camera.rotation.y), rz = -Math.sin(camera.rotation.y);
    let loud = 0, blows = 0, side = 0, hum = 0, drawn = 1, there = 0;
    for (const it of flying.values()) {
      const { kite, sail: { middle } } = it, far = middle.distanceTo(camera.position), [gust] = gusts.at(middle.x, middle.z);
      const [speed, heading] = windAt(30, gust, { ...weather, mist: hours.mist });
      const wind = Math.hypot(speed * Math.cos(heading) - kite.vx, kite.vy, speed * Math.sin(heading) - kite.vz) / BREEZE;
      const one = wind ** 2 * (1 - kite.lies) / (1 + (far / 7) ** 1.7), dx = it.before.x - you.x, dz = it.before.z - you.z, near = Math.hypot(dx, dz);
      loud += one;
      blows += one * wind;
      side += one * (middle.x * rx + middle.z * rz) / Math.max(2, far);
      const sings = Math.min(1.6, kite.pull / 6) / (1 + (Math.max(0, near - 0.6) / 1.6) ** 2);
      if (sings > hum) { hum = sings; drawn = wind; there = 0.7 * (dx * rx + dz * rz) / Math.max(0.6, near); }
    }
    kites.heard = { flap: loud > 1e-4 ? [Math.min(1.2, loud), blows / loud, 0.8 * side / loud] : [0, 1, 0], hum: [hum * (1 - risen), drawn, there] };
  }
  return kites;
}
