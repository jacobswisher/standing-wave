import { Box3, Group, Vector3 } from 'three';
import { around as buried, dogTag, KEEPER, keep, pouch, shows } from './buried.js';
import { wooded } from './forest.js';
import { beat, chances, makeGait, POINTS } from './gait.js';
import { hours } from './hours.js';
import { makePelt } from './pelt.js';
import { re, TAU } from './psi.js';
import { water } from './water.js';
import { weather } from './weather.js';
import { land, lens, shared, skyline, sunlit, view } from './world.js';

// A dog that lives here somewhere. The first time it keeps its distance, until it has made up its mind about you. From then
// on it comes along for a while whenever it feels like it, or when you blow a whistle, if you have found one. It runs ahead,
// sniffs, looks where you stay, watches you dig, lies down beside you, and it would do nothing but bring back sticks.
//
// What it does is told as it does it: each doing is a tale that says, from one frame to the next, what it wants, as `will`.
// How it gets there, `move` and `feel` see to, and how its legs do, gait.js.

const HASTE = 10, RUN = 7.6, LOPE = 4.6, TROT = 2.5, WALK = 1.15, SWIM = 1.25; // m/s
const LOST = 80;                 // m, from where on it is no longer there
const STAYS = [400, 240], GONE = [200, 260]; // s, at least, and at most so much longer
const SHY = 0.95;                // trust, 0..1, from where on it is your friend
const SEALS = 24;                // m, how near it goes to them: it knows better
const HOLE = 0.13;               // m, how wide one is that it digs
const LOUD = 4200;               // m, from how near thunder is too much for it
const LONG = 0.24;               // m, from its middle to its hips and its chest

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const mix = (a, b, s) => a + (b - a) * s;
const soft = (x) => { const s = clamp(x, 0, 1); return s * s * (3 - 2 * s); };
const around = (a) => ((a % TAU) + 1.5 * TAU) % TAU - TAU / 2;
const ease = (now, to, rate, dt) => now + (to - now) * (1 - Math.exp(-rate * dt));

export function makeDog(hud) {
  const mesh = new Group(), flat = new Group(), gait = makeGait(), pelt = makePelt(), chance = chances(5);
  const along = new Vector3(), up = new Vector3(), spot = new Vector3(), box = new Box3();
  mesh.add(pelt.skin);
  flat.add(pelt.coat, pelt.sunk, pelt.contact);
  const life = pouch.dog;        // what of it is remembered: see buried.js
  const told = {}, smelled = new Set(); // what you have been told about it, and what it has shown you
  let you, about = {}, now = 0, will = {}, act = null;
  let ahead = [1, 0], still = 0; // the way you go, or look; for how long you have stood
  let next = null, until = 0;    // when it comes, and how long it means to stay
  let called = -Infinity, answered = -Infinity, fond = false, nosed = 0, chased = 0, played = 0; // when you whistled, and when it last let you know that it heard; whether it is to be stroked; until when it leaves noses and gulls alone; when you last threw something
  let barks = [], whines = Infinity, uneasy = -9, snap = 0, heat = 0, sun = 1, lit = 0, strokes = 0, mouthful = null, words = null, wades = 0, brave = 0, splashed = -99, met = 0, came = 0, noticed = 0, stoned = -9, stroked = -9, bent = 0;

  const far = ({ x, z }) => Math.hypot(x - dog.x, z - dog.z), away = () => Math.hypot(you.x - dog.x, you.z - dog.z);
  const towards = ({ x, z }) => Math.atan2(z - dog.z, x - dog.x);
  /** A place by you: so far ahead, and to your right. */
  const by = (on, right) => ({ x: you.x + on * ahead[0] - right * ahead[1], z: you.z + on * ahead[1] + right * ahead[0] });
  const eyes = () => ({ x: you.x, y: you.eye - you.kneel - 0.08, z: you.z });
  const friend = () => life.trust >= SHY, missed = () => !life.met && noticed < 1 && now > came + 12; // it has been here for a while, and you have not seen it
  const say = (key, text, lasts = 25) => { if (!told[key] && !(words?.until > now)) words = { key, lines: [text], until: now + lasts }; };
  const call = (kind, more) => dog.calls.push({ kind, dx: dog.x - you.x, dz: dog.z - you.z, away: away(), ...more });
  const bark = (times = 1) => { for (let n = 0; n < times; n++) barks.push(now + 0.08 + n * (0.36 + 0.12 * chance())); };

  /** Whether a place is among seals. */
  const herded = ({ x, z }, more = 0) => Boolean(about.shy) && Math.hypot(x - about.shy.x, z - about.shy.z) < SEALS + more;
  /** Whether it would like to be there: not in deep water, up a steep slope, inside a tree, or among seals. */
  function fine(x, z, deep = 0.12) {
    const [h, gx, gz] = land.survey(x, z);
    return shared.uTide.value - h < deep && Math.hypot(gx, gz) < 0.62 && !wooded(x, z, 0.9) && !herded({ x, z })
      && !about.solid.some(({ dx, dz, girth = 0.45 }) => Math.hypot(you.x + dx - x, you.z + dz - z) < girth + 0.4);
  }
  /** The first of some places that is, or none. */
  function find(pick, deep, tries = 14) {
    for (let n = 0; n < tries; n++) { const one = pick(n); if (fine(one.x, one.z, deep)) return one; }
    return null;
  }

  // What they are all made of. Each goes on until it is told how long the next frame takes.

  /** Goes there, until it is so near, or cannot get any nearer, or `how` tells it not to. Tells whether it got there. */
  function* go(place, pace, near = 0.3, most = 15, how) {
    for (let t = 0, stuck = 0; t < most; ) {
      const to = place(), left = far(to);
      if (left < near) return true;
      Object.assign(will, { to, near: 0.6 * near, pace: typeof pace === 'function' ? pace(left) : pace, aside: stuck > 0.5 ? Math.sign(Math.sin(3 * now)) || 1 : 0 });
      if (how?.(left) === false) return false;
      const dt = yield;
      t += dt;
      stuck = dog.speed < 0.2 && will.pace > 0.7 && Math.abs(around(towards(to) - dog.way)) < 1 ? stuck + dt : Math.max(0, stuck - dt);
      if (stuck > 2.4) return false;
    }
    return false;
  }
  function* stay(seconds, how) { for (let t = 0; t < seconds; t += yield) if (how?.(t) === false) return; }
  function* sniff(seconds) {
    let next = 0;
    yield* stay(seconds, (t) => {
      if (away() < 1.7 && you.pace > 0.3) return false;
      Object.assign(will, { sniffs: 1, to: { x: dog.x + Math.cos(dog.way + 0.9 * Math.cos(1.1 * now)), z: dog.z + Math.sin(dog.way + 0.9 * Math.cos(1.1 * now)) }, pace: 0.22 + 0.2 * Math.cos(1.9 * now), wag: 0.2, tail: 0.25 });
      if (t > next) { call('sniff'); next = t + 0.7 + 0.8 * chance(); }
      return true;
    });
  }
  /** As they do before they lie down. */
  function* turnAround() {
    for (let turned = 0, dt = 0; turned < 0.85 * TAU; turned += Math.abs(dog.turn) * dt) { Object.assign(will, { turns: 2.7, sniffs: 0.5 }); dt = yield; }
  }
  function* shake() {
    act.firm = true;
    call('shake');
    yield* stay(1.25, (t) => { will.shakes = Math.sin(TAU / 2 * clamp(t / 1.25, 0, 1)) ** 0.6; });
    dog.wet *= 0.3;
    act.firm = false;
  }
  /** Takes what lies before it. */
  function* grab(toy) {
    act.firm = true;
    yield* stay(0.34, () => { Object.assign(will, { sniffs: toy.state === 'lies' ? 1 : 0.3, face: towards(toy), look: toy, mouth: 0.6 }); });
    if (toy.state === 'lies' || toy.state === 'floats') {
      mouthful = { toy, mesh: toy.take() };
      flat.add(mouthful.mesh);
    }
    act.firm = false;
  }
  /** And lets go of it, where its mouth is. */
  function drop() {
    if (!mouthful) return;
    const [x, , z] = gait.mouth;
    mouthful.toy[dog.depth > 0.08 ? 'float' : 'leave'](you.x + x, you.z + z, Math.atan2(-gait.across[0], -gait.across[2]));
    mouthful = null;
    call('drop');
  }

  // What it does. Those that go on for as long as there is a reason to never end by themselves.
  const TALES = {
    /** You do not know each other yet. */
    *wary() {
      const room = () => mix(12, 2.4, life.trust ** 0.7) * (now < uneasy ? 0.7 : 1);
      for (;;) {
        if (missed()) { // then it goes where you look, and says something
          const side = [1, -1].find((s) => { const { x, z } = by(13, 4 * s); return fine(x, z); }) ?? 1;
          yield* go(() => by(12 + 2 * you.pace, 4 * side), (left) => clamp(left, TROT, HASTE), 1.5, 15, () => { will.look = eyes(); });
          if (noticed < 1) bark();
          yield* stay(3, () => { Object.assign(will, { face: towards(you), look: eyes(), ears: 0.4 }); return away() > 6; });
        }
        const from = Math.atan2(dog.z - you.z, dog.x - you.x), r = room(), sees = Math.atan2(ahead[1], ahead[0]);
        const to = find((n) => { const a = mix(from, from + around(sees - from), 0.7 * chance()) + 0.5 * (chance() - 0.5) * (1 + n / 5), out = r * (0.95 + 0.35 * chance()); return { x: you.x + out * Math.cos(a), z: you.z + out * Math.sin(a) }; });
        if (to && Math.abs(away() - r) > 0.25 * r) yield* go(() => to, away() > 18 ? TROT : WALK * 1.25, 0.5, 14, () => { will.tail = -0.25; will.look = Math.cos(1.3 * now) > -0.4 ? eyes() : null; });
        act.open = true;
        yield* stay(3.5 + 5 * chance(), (t) => {
          Object.assign(will, { face: towards(you), look: eyes(), tail: -0.2 + 0.5 * life.trust, wag: 0.35 * life.trust, ears: 0.3 * (1 - life.trust), roll: 0.3 * soft(3 * Math.cos(0.9 * now) - 2), pose: t > 1.2 && still > 3 && life.trust > 0.3 ? 'sit' : null });
          return away() < 1.8 * r;
        });
        if (chance() < 0.55) yield* sniff(1.5 + 2 * chance());
        act.open = false;
        yield;
      }
    },
    *flees() {
      act.firm = true;
      const from = Math.atan2(dog.z - you.z, dog.x - you.x), out = away() + 7;
      const to = find((n) => { const a = from + (chance() - 0.5) * (0.6 + 0.25 * n); return { x: you.x + out * Math.cos(a), z: you.z + out * Math.sin(a) }; });
      if (to) yield* go(() => to, LOPE, 0.6, 3.5, () => Object.assign(will, { tail: -0.7, ears: 0.8 }));
      act.firm = false;
      yield* stay(1.5, () => { Object.assign(will, { face: towards(you), look: eyes(), tail: -0.5, ears: 0.5 }); });
    },
    /** It has made up its mind. */
    *befriends() {
      yield* go(() => you, () => 1.4 + 0.8 * you.pace, 1.3, 14, () => Object.assign(will, { tail: 0.1, wag: 0.4, look: eyes(), neck: -0.3 }));
      yield* stay(1.6, () => { Object.assign(will, { face: towards(you), look: { x: you.x, y: 0.75 + land.at(0, 0)[0], z: you.z }, wag: 0.5, tail: 0.2, neck: -0.25 }); });
      if (away() > 2.6) return;
      act.firm = true;
      call('sniff');
      life.trust = life.met = 1;
      nosed = Math.min(nosed, now + 25);
      keep(you);
      greet('friend', 'it has made up its mind    it comes along');
      yield* joy(3.2);
    },
    /** You called, or it has come by itself, and you know each other. */
    *comes() {
      if (now - called < 3) { yield* stay(0.5, () => { will.look = eyes(); }); bark(2); }
      let round = chance() < 0.5 ? 1 : -1;
      yield* go(() => by(1.9, 0.5 * round), (left) => clamp(1.1 * left + 1.1 * you.pace, 1.4, HASTE), 0.8, 40, (left) => Object.assign(will, { look: eyes(), wag: left < 12 ? 0.8 : 0.2, tail: 0.5 }));
      act.firm = true;
      greet('again', '');
      called = -Infinity;
      yield* joy(2.6);
    },
    /** To be stroked. */
    *cuddles() {
      yield* go(() => by(1.12, 0.1), (left) => clamp(1.4 * left + you.pace, 0.8, LOPE), 0.35, 8, () => Object.assign(will, { look: eyes(), wag: 0.7, tail: 0.4 }));
      if (away() > 1.9) { fond = false; return; }
      stroked = now;
      greet(null, 'good dog');
      drop();
      yield* stay(3.4, (t) => {
        Object.assign(will, { face: towards(you), look: eyes(), wag: 0.9, tail: 0.45, ears: 0.9, shut: soft(2 * Math.sin(1.9 * t)) * 0.85, neck: 0.12, roll: 0.22 * Math.cos(2.1 * t), pose: t > 0.4 ? 'sit' : null });
        return you.pace < 0.6;
      });
      fond = false;
    },

    /** You hold its stick. */
    *begs() {
      const side = (dog.x - you.x) * -ahead[1] + (dog.z - you.z) * ahead[0] > 0 ? 1 : -1, r = mix(7, 3, life.trust);
      for (let here = false, since = 0, dt = 0; ;) {
        const to = by(r, 0.9 * side), left = far(to);
        here = left < (here ? 1.5 : 0.45);
        since = here ? since + dt : 0;
        Object.assign(will, { look: about.hand ?? eyes(), wag: 0.9, tail: 0.8 * life.trust });
        if (!here) Object.assign(will, { to, pace: Math.max(TROT, 1.35 * you.pace + 1.4), near: 0.3 });
        else {
          Object.assign(will, { face: towards(you), pose: since % 4.6 > 0.4 && since % 4.6 < 2 ? 'bow' : null });
          if (Math.floor((since + 3.2) / 4.6) !== Math.floor((since + 3.2 - dt) / 4.6) && friend()) bark(1);
        }
        dt = yield;
      }
    },
    /** You have thrown it. */
    *fetches() {
      const { toy } = about;
      let seen = 0;
      played = now;
      // off it goes, with its eyes on it
      while (toy.state === 'flies') { Object.assign(will, { to: toy.falls, pace: RUN, near: 1, look: toy, tail: 0.5 }); yield; }
      for (let tries = 0; tries < 3 && !mouthful && (toy.state === 'lies' || toy.state === 'floats'); tries++) {
        if (yield* go(() => toy, (left) => clamp(1.8 * left, 0.7, RUN), 0.6, 40, () => { Object.assign(will, { look: toy, tail: 0.4 }); if (far(toy) < 4) played = now; })) yield* grab(toy);
        else yield* stay(1, () => { will.look = toy; });
      }
      for (let turns = 0; mouthful && turns < 4; turns++) {
        // and back with it
        const side = chance() < 0.5 ? -1 : 1, r = mix(4.6, 1.72, life.trust), to = () => by(r, 0.22 * side);
        yield* go(to, (left) => clamp(1.3 * left + 1.1 * you.pace, 0.9, friend() ? 0.85 * RUN + 0.4 * you.pace : LOPE), 0.35, 60, () => Object.assign(will, { look: far(you) < 9 ? eyes() : null, tail: 0.7, wag: 0.3 }));
        yield* stay(0.45, () => { will.face = towards(you); will.look = eyes(); will.wag = 0.7; return Math.abs(around(towards(you) - dog.way)) > 0.15; });
        act.firm = true;
        yield* stay(0.36, (t) => { Object.assign(will, { sniffs: 1, face: towards(you), wag: 0.7, mouth: t > 0.2 ? 0.5 : null }); });
        act.firm = false;
        if (!seen++) { life.fetched++; if (!friend()) life.trust = Math.min(SHY - 0.005, life.trust + 0.34); keep(you); }
        drop();
        say('again', `it wants you to throw it again    ${hud.touch ? 'tap' : 'click'} the stick`);
        played = now;
        if (dog.wet > 0.6 && dog.depth < 0.15) yield* shake();
        // it waits, a little way back, with one eye on you and one on the stick
        const back = { x: dog.x - 1.15 * Math.cos(towards(you)), z: dog.z - 1.15 * Math.sin(towards(you)) };
        let gone = false;
        for (let t = 0, dt = 0; t < 45 && (toy.state === 'lies' || toy.state === 'floats') && !gone; t += dt) {
          const near = t < 1.6 && far(back) > 0.2;
          Object.assign(will, near ? { to: back, pace: 0.9, near: 0.15, backwards: true } : { face: towards(you), pose: t < 1.9 ? null : t < 3.4 ? 'bow' : t < 9 && t % 4.5 < 1.4 ? 'bow' : t > 24 ? 'lie' : t > 9 ? 'sit' : null });
          Object.assign(will, { look: t % 2.6 < 1.5 ? toy : eyes(), wag: t < 12 ? 0.8 : 0.35, tail: 0.6 });
          if (friend() && [2, 6.6, 11].some((at) => t >= at && t - dt < at)) bark(1);
          dt = yield;
          gone = Math.hypot(toy.x - you.x, toy.z - you.z) > 6 && still < 1; // you walk on: with it, then, after you
        }
        if (!gone || turns === 3) break;
        if (yield* go(() => toy, TROT, 0.6, 5, () => { will.look = toy; })) yield* grab(toy);
      }
      drop();
      toy.dull = toy.state !== 'yours';
    },
    /** It thunders. Playing helps, but if nobody plays it would rather be close to you. */
    *shelters() {
      const side = (dog.x - you.x) * -ahead[1] + (dog.z - you.z) * ahead[0] > 0 ? 1 : -1, sees = () => { const { toward } = about.thunder; return { x: dog.x + 60 * Math.cos(toward), y: gait.nose[1] + 9, z: dog.z + 60 * Math.sin(toward) }; };
      yield* stay(0.7, () => { Object.assign(will, { look: about.thunder && sees(), ears: 0.2, tail: -0.2 }); });
      let to = by(0, 0.68 * side);
      yield* go(() => (to = by(0, 0.68 * side)), (left) => clamp(1.4 * left + you.pace, 1, RUN), 0.3, 20, () => Object.assign(will, { look: eyes(), ears: 0.9, tail: -0.55, neck: -0.2 }));
      say('thunder', 'it does not care for thunder    it would rather be close to you');
      whines = now + 0.6;
      let way = Math.atan2(ahead[1], ahead[0]);
      for (;;) {
        // at your side as you walk, and where it is as long as you only look round
        if (you.pace > 0.3 || Math.hypot(to.x - you.x, to.z - you.z) > 1) to = by(0.1 + 0.25 * you.pace, 0.68 * side);
        if (far(to) > 0.45) Object.assign(will, { to, pace: clamp(1.2 * you.pace + 0.9 * far(to), 0.6, HASTE), near: 0.2 });
        else Object.assign(will, { face: way, pose: still > 1 ? 'sit' : null });
        if (still < 1 || Math.abs(around(Math.atan2(ahead[1], ahead[0]) - way)) > 1.9) way = Math.atan2(ahead[1], ahead[0]);
        Object.assign(will, { look: about.thunder && Math.cos(0.9 * now) > 0.1 ? sees() : eyes(), ears: 0.85, tail: -0.6, neck: -0.2 + 0.1 * Math.cos(0.5 * now), shut: 0 });
        yield;
      }
    },
    /** You hold a stone, or have thrown one. It is no stick. */
    *heels() {
      const side = (dog.x - you.x) * -ahead[1] + (dog.z - you.z) * ahead[0] > 0 ? 1 : -1;
      yield* go(() => by(-0.7, 1.4 * side), (left) => clamp(1.2 * left + you.pace, 1.2, RUN), 0.5, 10, () => { will.look = about.hand; });
      for (let look = null; ;) {
        const to = by(-0.7, 1.4 * side);
        look = about.flying ?? about.hand ?? look;     // where it went under there is nothing to be fetched
        if (far(to) > 2) Object.assign(will, { to, pace: Math.max(WALK, 1.3 * you.pace), near: 0.4 });
        else Object.assign(will, { face: about.flying ? towards(about.flying) : Math.atan2(ahead[1], ahead[0]), pose: still > 1 ? 'sit' : null });
        Object.assign(will, { look, roll: about.stone ? 0 : 0.4 * soft(3 * (now - stoned)) * Math.sign(Math.cos(1.6 * (now - stoned))), wag: 0.2 });
        yield;
      }
    },

    /** You sit, or are busy with something on the sand: it lies down beside you. */
    *lies() {
      const facing = Math.atan2(ahead[1], ahead[0]), place = (on, side) => by(on, side), own = (dog.x - you.x) * -ahead[1] + (dog.z - you.z) * ahead[0] > 0 ? 1 : -1;
      const to = [place(-0.1, own), place(-0.1, -own), place(-0.9, 1.1 * own), place(-1.3, -own)].find(({ x, z }) => fine(x, z, 0)) ?? { x: dog.x, z: dog.z };
      yield* go(() => to, (left) => clamp(0.9 * left, 0.8, LOPE), 0.2, 16, () => { will.wag = 0.3; will.tail = 0.2; });
      yield* turnAround();
      for (let t = 0; ; t += yield) {
        const naps = soft((t - 38) / 8), listens = soft(4 * Math.cos(0.21 * now) - 3), yours = soft(5 * Math.cos(0.17 * now + 2) - 3.6);
        Object.assign(will, { pose: 'lie', face: facing, neck: mix(-0.1, -1.5, naps * (1 - listens)), shut: naps * (1 - listens), wag: 0.5 * yours, tail: 0,
          look: yours > 0.4 ? eyes() : { x: dog.x + 9 * Math.cos(facing + 0.6 * Math.cos(0.23 * now)), y: gait.nose[1], z: dog.z + 9 * Math.sin(facing + 0.6 * Math.cos(0.23 * now)) } });
      }
    },
    /** You dig, and that is the best thing there is. */
    *watches() {
      const { pit } = about, from = Math.atan2(pit.z - you.z, pit.x - you.x), side = Math.sign(around(towards(pit) + TAU / 2 - from)) || 1;
      const places = [0.95, 0.35, -0.95, 1.7, -1.7].map((a) => ({ x: pit.x + 0.92 * Math.cos(from + a * side), z: pit.z + 0.92 * Math.sin(from + a * side) }));
      const to = places.find(({ x, z }) => fine(x, z)) ?? { x: dog.x, z: dog.z };
      yield* go(() => to, (left) => clamp(1.3 * left, 1, LOPE), 0.18, 7, () => { will.look = pit; will.tail = 0.4; });
      for (;;) {
        const wonders = soft(2.6 * Math.cos(0.8 * now) - 1.2);
        Object.assign(will, { face: towards(pit), look: about.held ?? { ...pit, y: land.at(pit.x - you.x, pit.z - you.z)[0] - 0.1 }, neck: about.held ? 0.05 : -0.55, roll: 0.42 * wonders * Math.sign(Math.cos(0.4 * now)), wag: 0.45, tail: 0.5 });
        if (about.held && chance() < 0.0015) bark(1);
        yield;
      }
    },
    /** You go where it does not: up on a jetty, or among seals. It stays as near as it may. */
    *waits() {
      for (const since = now; ;) {
        const from = { ...you }, to = find((n) => ({ x: you.x + (2 + 0.55 * n) * Math.cos(2.4 * n), z: you.z + (2 + 0.55 * n) * Math.sin(2.4 * n) }), 0.05, 70);
        if (to && far(to) > 6) yield* go(() => to, (left) => clamp(1.1 * left, WALK, away() > 30 ? HASTE : LOPE), 1, 20, () => { will.look = eyes(); });
        yield* stay(20, (t) => {
          if (called > answered && now > called + 0.4) { answered = called; bark(2); }
          Object.assign(will, { face: towards(you), look: eyes(), pose: t < 1 ? null : now - since > 40 ? 'lie' : 'sit', wag: 0.15 });
          return Math.hypot(you.x - from.x, you.z - from.z) < 5;
        });
        yield;
      }
    },
    /** You stand about. */
    *stays() {
      for (const since = now; ;) {
        const to = find(() => by(2.9 + 1.4 * chance(), (chance() < 0.5 ? -1 : 1) * (0.9 + 2 * chance())));
        if (to) yield* go(() => to, (left) => clamp(0.8 * left, 0.9, LOPE), 0.4, 9);
        const mine = chance();
        act.open = true;
        yield* stay(7 + 9 * chance(), (t) => {
          const you_ = Math.cos(0.45 * now + 6 * mine) > (mine < 0.5 ? -0.4 : 0.5), way = towards(you) + (mine < 0.6 ? 0 : 2.4);
          Object.assign(will, { face: way, pose: t < 0.7 ? null : now - since > 30 ? 'lie' : 'sit', look: you_ ? eyes() : gazing(way), wag: you_ ? 0.4 : 0.05, tail: 0.1, roll: you_ ? 0.3 * soft(3 * Math.cos(0.7 * now) - 2) : 0 });
        });
        if (chance() < 0.45) yield* sniff(1.5 + 2 * chance());
        yield;
      }
    },
    /** You walk, and it is about you: ahead, to and fro, with its nose in everything. */
    *along() {
      for (;;) {
        if (you.pace > 4) {        // you run, and it runs with you
          const on = 2 + 4 * chance(), side = (chance() < 0.5 ? -1 : 1) * (1.5 + 2 * chance());
          act.open = true;
          yield* go(() => by(on, side), (left) => clamp(you.pace + 1.3 * left - 0.8, TROT, HASTE), 0.3, 3 + 4 * chance(), () => { will.tail = 0.4; return you.pace > 3.4; });
          yield;
          continue;
        }
        const quick = you.pace, to = find((n) => by(4.6 + 5 * chance() + 1.5 * quick, (chance() < 0.5 ? -1 : 1) * (1.2 + (6 + n / 3) * chance())), you.depth > 0.3 ? 9 : 0.12) ?? by(-1.5, 1.5);
        act.open = false;
        yield* go(() => to, (left) => {
          const behind = (dog.x - you.x) * ahead[0] + (dog.z - you.z) * ahead[1] < 2.5;
          return clamp((behind ? 1.7 : 1.25) * you.pace + (away() > 13 ? 3.4 : 0.9), Math.min(TROT, 0.6 + left), away() > 13 ? HASTE : RUN);
        }, 0.5, 8, () => { Object.assign(will, { tail: 0.3, wag: 0.15 }); return Math.hypot(to.x - you.x, to.z - you.z) < 18; });
        act.open = true;
        for (let what = pastime(), dt = 0; !what.next(dt).done && (act.firm || away() < 10 + 2 * you.pace || you.pace < 0.5);) dt = yield; // until you are too far ahead
        yield;
      }
    },
    /** It has somewhere to be. */
    *leaves() {
      act.firm = true;
      yield* stay(1.3, () => { will.look = gazing(Math.atan2(-ahead[1], -ahead[0])); will.tail = 0.3; });
      say('leaves', 'it goes home for supper    it will be back', 12);
      yield* stay(0.9, () => { Object.assign(will, { face: towards(you), look: eyes(), wag: 0.8, tail: 0.4 }); });
      bark(1);
      const a = Math.atan2(-ahead[1], -ahead[0]), to = find((n) => { const b = a + (chance() - 0.5) * (0.6 + 0.3 * n); return { x: you.x + 95 * Math.cos(b), z: you.z + 95 * Math.sin(b) }; }, 0.1, 24) ?? { x: you.x + 95 * Math.cos(a), z: you.z + 95 * Math.sin(a) };
      act.firm = false;
      yield* go(() => to, 0.8 * LOPE, 4, 45, () => { will.tail = 0.3; });
      vanish();
    },
  };

  /** Off into the distance, that way. */
  const gazing = (way) => ({ x: dog.x + 30 * Math.cos(way + 0.7 * Math.cos(0.31 * now)), y: land.at(0, 0)[0] + 1.5, z: dog.z + 30 * Math.sin(way + 0.7 * Math.cos(0.31 * now)) });
  /** How glad it is to see you. */
  function* joy(seconds) {
    const turn = chance() < 0.5 ? 1 : -1;
    yield* stay(seconds, (t) => {
      if (t > 0.5 && t < 1.7) Object.assign(will, { turns: 4.2 * turn, wag: 1, tail: 0.6 });
      else Object.assign(will, { face: towards(you), look: eyes(), wag: 1, tail: 0.6, ears: 0.5, pose: t > seconds - 0.9 ? null : t > 1.9 && chance() < 0.02 ? 'bow' : null });
    });
  }
  function greet(key, text) {
    const name = dogTag();
    if (key && told[key]) return;
    const waits = key === 'friend' ? 60 : 9;     // for you to be free to listen
    if (name || text) words = { key, lines: [name ?? '', text], until: now + waits };
  }

  /** What there is to do at a place, when it got there before you. */
  function* pastime() {
    if (now > nosed && (yield* scent())) return;
    const gull = now > chased && chance() < 0.5 && about.gulls.find((one) => far(one) < 26 && Math.hypot(one.x - you.x, one.z - you.z) > 5 && fine(one.x, one.z, 0.3));
    const what = chance();
    if (gull) yield* chase(gull);
    else if (dog.wet > 0.6 && dog.swims < 0.1 && chance() < 0.7) yield* shake();
    else if (what < 0.5) yield* sniff(1.4 + 2.4 * chance());
    else if (what < 0.72) yield* stay(6, () => { Object.assign(will, { look: eyes(), wag: 0.35, tail: 0.4 }); return away() > 3.4; }); // where do you stay?
    else if (what < 0.8) yield* stay(1.5 + chance(), () => { Object.assign(will, { digs: 1, tail: 0.6, wag: 0.4 }); return away() > 1.6; });
    else yield* stay(0.5 + 1.2 * chance(), () => { Object.assign(will, { look: gazing(dog.way), tail: 0.4 }); });
  }
  function* chase(gull) {
    chased = now + 80 + 80 * chance();
    yield* go(() => gull, RUN, 1.6, 6, () => {
      Object.assign(will, { look: gull, tail: 0.3 });
      if (far(gull) < 6.5) dog.scares = { x: gull.x, z: gull.z, reach: 1 };
      return gull.mode === 'sat';
    });
    bark(2);
    yield* stay(1.8, () => { Object.assign(will, { look: gull, tail: 0.7, wag: 0.5 }); });
  }
  /** Now and then it smells something good under the sand near you, digs a little, and shows you. First of all the whistle that it used to run to. */
  function* scent() {
    nosed = now + 25;
    if (!about.seeks) return false;
    if (friend() && !pouch.found.whistle && !(life.shows && Math.hypot(life.shows[0] - you.x, life.shows[1] - you.z) < 25)) {
      const there = Array.from({ length: 20 }, () => by(4 + 5 * chance(), 9 * (chance() - 0.5))).find((one) => fine(one.x, one.z, -0.2) && !buried(one, 0.9).length);
      if (there) shows(there.x, there.z);
    }
    const [thing] = buried(by(5, 0), 8).filter(({ kind, key, x, z }) => kind >= KEEPER && !smelled.has(key) && fine(x, z, 0)).sort((a, b) => (b.name === 'whistle') - (a.name === 'whistle') || far(a) - far(b));
    if (!thing) return false;
    if (thing.name !== 'whistle') smelled.add(thing.key);
    nosed = now + 210 + 170 * chance();
    act.open = false;
    if (!(yield* go(() => thing, TROT, 0.55, 9, () => { will.sniffs = 0.4; }))) return true;
    yield* sniff(1.2);
    yield* go(() => thing, 0.8, 0.55, 3);
    const back = [Math.cos(dog.way), Math.sin(dog.way)], hole = { x: thing.x, z: thing.z, key: thing.key, deep: 0, heap: { x: thing.x - 0.85 * back[0], z: thing.z - 0.85 * back[1] } }; // between its hind legs
    dog.holes.unshift(hole);
    dog.holes.length = Math.min(2, dog.holes.length);
    let sound = 0;
    yield* stay(2.8, (t) => {
      Object.assign(will, { digs: 1, face: towards(thing), look: { ...thing, y: thing.h }, tail: 0.7, wag: 0.6 });
      hole.deep = 0.075 * soft(t / 2.6);
      if (t > sound) { call('dig'); sound = t + 0.23; }
    });
    bark(1);
    say('scent', 'it has smelled something');
    const from = Math.atan2(dog.z - thing.z, dog.x - thing.x), to = { x: thing.x + 1.05 * Math.cos(from + 0.5), z: thing.z + 1.05 * Math.sin(from + 0.5) };
    yield* go(() => to, 0.9, 0.2, 3);
    act.open = false;
    const waits = thing.name === 'whistle' && !pouch.found.whistle ? 60 : 24, off = () => Math.hypot(thing.x - you.x, thing.z - you.z);
    yield* stay(150, (t) => {
      Object.assign(will, { face: towards(thing), pose: t > 0.6 ? 'sit' : null, look: t % 3.4 < 1.7 ? eyes() : { ...thing, y: land.at(thing.x - you.x, thing.z - you.z)[0] }, wag: 0.6, tail: 0.3 });
      return !pouch.dug.has(thing.key) && off() < 20 && (t < waits || off() < 3);
    });
    return true;
  }

  /** What it ought to do now, how important that is, and by what it can be told from something else of the same kind. */
  function mind() {
    const { toy, holds, stone, pit, busy, aloft, thunder } = about, trusts = friend();
    if (thunder?.far < LOUD) uneasy = now + 5;
    const closing = (dog.x - you.x) * ahead[0] + (dog.z - you.z) * ahead[1] > 0.6 * away();
    if (!trusts && closing && away() < 3.2 + 3.4 * (1 - life.trust) && you.pace > 1.2 + 1.6 * life.trust && !mouthful) return ['flees', 6];
    if (trusts && (aloft || herded(you, 7))) return ['waits', 6];
    if (trusts && now - called < 60 && called > 0) return ['comes', 6];
    if (trusts && fond) return ['cuddles', 6];
    if (toy && !toy.dull && toy.state !== 'yours' && toy.state !== 'lost' && (mouthful || (far(toy) < 45 && !herded(toy)))) return ['fetches', 5, toy];
    if (holds) return ['begs', 4];
    if (trusts && now < uneasy) return ['shelters', 4];
    if (now > until && now - played > 60 && !busy && !pit) return ['leaves', 4];
    if (!trusts) return [life.trust > 0.93 ? 'befriends' : 'wary', 1];
    if (stone) stoned = now;
    if (now - stoned < 2.6) return ['heels', 4];
    if (pit) return ['watches', 3, `${pit.x.toFixed(0)} ${pit.z.toFixed(0)}`];
    if (busy) return ['lies', 3];
    return still > 5 ? ['stays', 2] : ['along', 1];
  }

  function think(dt) {
    will = { to: null, pace: 0, near: 0.2, face: null, turns: 0, pose: null, look: null, wag: 0, tail: 0, ears: 0, sniffs: 0, digs: 0, shakes: 0, neck: 0, roll: 0, shut: 0, mouth: null };
    const [what, rank, key = what] = mind();
    // it finishes what it is about, unless something better turns up
    if (!act || (key !== act.key && !act.firm && (rank > 2 || act.rank > 2 || act.open))) {
      if (mouthful && what !== 'fetches') drop();
      act = { what, key, rank, firm: false, open: false };
      act.tale = TALES[what]();
    }
    const mine = act;
    if (mine.tale.next(dt).done && act === mine) act = null;
  }

  /** Bends the way it goes around whatever stands there, and along the shore, if that gets it anywhere. */
  function avoid(hx, hz, left, dt) {
    const reach = Math.min(left, 0.9 + 0.75 * dog.speed), { x, z } = will.to, tide = shared.uTide.value, { shy } = about;
    if (shy) {                     // in a wide bow around seals
      const ox = shy.x - dog.x, oz = shy.z - dog.z, off = Math.hypot(ox, oz), aside = hx * oz - hz * ox, room = SEALS - 2;
      if (ox * hx + oz * hz > 0 && Math.abs(aside) < room && left > off - room) {
        const bow = off > room ? Math.asin(room / off) : TAU / 4 + 0.5 * (1 - off / room), [c, s] = [Math.cos(bow), Math.sin(aside > 0 ? -bow : bow)];
        [hx, hz] = [(ox * c - oz * s) / off, (ox * s + oz * c) / off];
      }
    }
    let bx = hx, bz = hz;
    if (you.depth < 0.3 && now > brave && (left > 5 || dog.swims < 0.5) && tide - land.at(x - you.x, z - you.z)[0] < 0.3) {
      const on = Math.min(left, 0.8 + 0.4 * dog.speed), out = mix(0.35, 1.5, dog.swims), [h, gx, gz] = land.at(dog.x + on * hx - you.x, dog.z + on * hz - you.z), deep = soft((tide - h - 0.1) / 0.22), steep = Math.hypot(gx, gz) + 1e-3;
      const side = Math.sign(gx * Math.sin(dog.way) - gz * Math.cos(dog.way)) || 1; // on in the way it runs along it already
      bx = mix(bx, (out * gx - side * gz) / steep, deep);
      bz = mix(bz, (out * gz + side * gx) / steep, deep);
      wades = deep > 0.5 ? wades + dt : Math.max(0, wades - dt);
      if (wades > 4) { brave = now + 9; wades = 0; }          // then it swims
    }
    const past = (ox, oz, girth) => {
      const on = ox * hx + oz * hz, off = hx * oz - hz * ox, room = girth + 0.3;
      if (on < 0 || on > reach + 0.2 || Math.abs(off) > room) return;
      const much = 1.5 * (room - Math.abs(off)) / Math.max(0.6, on) * (off > 0 ? 1 : -1);
      bx += hz * much;
      bz -= hx * much;
    };
    for (const { dx, dz, girth = 0.45 } of about.solid) past(you.x + dx - dog.x, you.z + dz - dog.z, girth);
    past(you.x - dog.x, you.z - dog.z, 0.55);
    if (you.pace > 0.5) past(you.x + 0.8 * you.vx - dog.x, you.z + 0.8 * you.vz - dog.z, 0.5);
    return [bx, bz];
  }

  function move(dt) {
    if (dog.speed > 1.8) dog.scares ??= { x: dog.x, z: dog.z, reach: 0.36 };
    const dx = dog.x - you.x, dz = dog.z - you.z, [ground, gx, gz] = land.at(dx, dz), [level] = water.at(dx, dz, ground), depth = level - ground;
    const was = dog.swims, down = Math.max(dog.sit, dog.lie, dog.bow), c = Math.cos(dog.way), s = Math.sin(dog.way);
    dog.level = level;
    dog.depth = depth;
    dog.swims = ease(dog.swims, soft((depth - 0.36) / 0.13), 7, dt);
    if (was < 0.5 && dog.swims >= 0.5 && dog.speed > 1) { call('splash'); dog.rings.push(0.8); }
    if (depth > 0.01) splashed = now;
    const dry = now > splashed + 9 || Math.max(dog.sit, dog.lie) > 0.5 && depth < 0.03; // where waves come it does not sit down
    const crowded = away() < 0.95 && you.pace > 0.3 && dog.lie < 0.5; // and it gets up if you walk into it
    for (const pose of ['sit', 'lie', 'bow']) dog[pose] = ease(dog[pose], will.pose === pose && !will.to && !crowded && (dry || (pose === 'bow' && depth < 0.12)) ? 1 : 0, { sit: 5.5, lie: 3.6, bow: 7 }[pose], dt);

    let fast = 0, turn = will.turns;
    if (will.to) {
      const ox = will.to.x - dog.x, oz = will.to.z - dog.z, left = Math.hypot(ox, oz) + 1e-3, stop = Math.max(0, left - will.near);
      let [hx, hz] = avoid(ox / left, oz / left, left, dt);
      if (will.aside) [hx, hz] = [hx * 0.2 - hz * will.aside, hz * 0.2 + hx * will.aside];
      const want = around(Math.atan2(hz, hx) - dog.way + (will.backwards ? TAU / 2 : 0)), quick = 4.6 / (1 + 0.26 * dog.speed);
      turn = clamp(5.5 * want, -quick, quick);
      fast = Math.min(will.pace, Math.sqrt(9 * stop) + 0.12) * clamp(Math.cos(want) * 1.25, 0, 1) / (1 + 1.1 * Math.max(0, gx * c + gz * s));
      fast = mix(fast * (1 - 0.6 * soft(depth / 0.4)), Math.min(will.pace, SWIM), dog.swims);
      if (down > 0.3) fast = turn = 0;            // it has to get up first
    } else if (will.face !== null) {
      const want = around(will.face - dog.way);
      turn = Math.abs(want) > 0.07 ? clamp(4 * want, -2.6, 2.6) * (1 - 0.75 * down) : 0;
    }
    dog.speed += clamp(fast - dog.speed, -11 * dt, 7.5 * dt);
    if (dog.speed < 0.02) dog.speed = 0;
    dog.turn = ease(dog.turn, turn, 11, dt);
    dog.way += dog.turn * dt;
    dog.astern = Boolean(will.backwards && will.to);
    const go = dog.astern ? -1 : 1;
    dog.x += go * dog.speed * Math.cos(dog.way) * dt;
    dog.z += go * dog.speed * Math.sin(dog.way) * dt;
    dog.phase += beat(dog.speed) * dt * (dog.speed > 0.05 || dog.swims > 0.3 ? 1 : 0);

    // out of whatever it has run into, with its chest and its hips
    for (const end of [LONG, -LONG]) {
      const out = (ox, oz, girth) => {
        const px = dog.x + end * Math.cos(dog.way) - ox, pz = dog.z + end * Math.sin(dog.way) - oz, d = Math.hypot(px, pz) + 1e-3, room = girth + 0.1;
        if (d < room) { dog.x += Math.min(1, 12 * dt) * (room - d) * px / d; dog.z += Math.min(1, 12 * dt) * (room - d) * pz / d; }
      };
      for (const { dx: sx, dz: sz, girth = 0.45 } of about.solid) out(you.x + sx, you.z + sz, girth);
      if (dog.lie < 0.3) out(you.x, you.z, 0.55);
    }
    // whoever swims is wet, whoever only wades is a little
    dog.wet = clamp(Math.max(dog.wet - dt / 140, depth > 0.05 ? Math.min(1, 0.3 + 2.4 * depth) * (depth > 0.2 ? 1 : dog.wet) : 0, Math.min(0.75, dog.wet + 0.05 * dt * weather.rain)), 0, 1);
  }

  /** What its face, its ears and its tail say. */
  function feel(dt) {
    const { x, y, z } = will.look ?? {}, [nx, ny, nz] = gait.nose, eye = [you.x + nx - x, you.z + nz - z], calm = dog.lie > 0.5 || dog.sit > 0.5;
    const wander = 0.3 * Math.cos(0.7 * now) + 0.15 * Math.cos(1.9 * now + 1);
    const yaw = will.look ? Math.atan2(-eye[1], -eye[0]) : dog.way + (dog.speed > 1 ? 0.3 : 1) * wander, pitch = will.look ? Math.atan2((y ?? 0) - ny, Math.hypot(...eye)) : -0.12 - 0.12 * soft(dog.speed / 4);
    dog.sniffs = ease(dog.sniffs, will.sniffs, 7, dt);
    dog.digs = ease(dog.digs, will.digs, 6, dt);
    dog.shakes = will.shakes;
    dog.gaze.yaw += around(yaw + (dog.sniffs > 0.5 ? around(dog.way - yaw) : 0) - dog.gaze.yaw) * (1 - Math.exp(-8 * dt));
    dog.gaze.pitch = ease(dog.gaze.pitch, mix(clamp(pitch, -1.3, 0.9), -0.85, Math.max(dog.sniffs, 0.8 * dog.digs)), 9, dt);
    dog.gaze.roll = ease(dog.gaze.roll, will.roll, 5, dt);
    dog.neck = ease(dog.neck, will.neck - 1.5 * dog.sniffs - 0.9 * dog.digs, 7, dt);
    dog.tail.up = ease(dog.tail.up, will.tail, 5, dt);
    dog.tail.wags = ease(dog.tail.wags, 0.75 * will.wag, 5, dt);
    heat = clamp(heat + dt * (dog.speed > 1.5 ? dog.speed / 90 : -1 / 50), 0, 1);

    if (now > whines) { if (act?.what === 'shelters') call('whine', { force: 0.7 + 0.3 * chance() }); whines = act?.what === 'shelters' ? now + 5 + 7 * chance() : Infinity; }
    while (barks.length && barks[0] <= now) { barks.shift(); snap = 1; call('bark', { force: 0.8 + 0.2 * chance() }); }
    snap *= Math.exp(-7 * dt);
    const pants = soft(3 * heat - 0.8) * (mouthful || will.sniffs || will.mouth !== null || dog.shakes || will.shut > 0.5 ? 0 : 1), gasp = Math.cos(TAU * strokes);
    strokes += dt * mix(0.42, 3.9, pants);
    if (pants > 0.5 && Math.floor(strokes) !== Math.floor(strokes - 3.9 * dt) && away() < 7) call('pant');
    const open = Math.max(snap, mouthful ? 0.2 : will.mouth ?? pants * (0.42 + 0.12 * gasp));
    const blink = Math.cos(1.1 * now) * Math.cos(0.43 * now + 1) > 0.95 || dog.shakes > 0.2 ? 1 : 0, face = pelt.uniforms.uFace.value;
    face[0] = ease(face[0], open, 22, dt);
    face[1] = ease(face[1], pants, 6, dt);
    face[2] = ease(face[2], Math.max(will.shut, blink), 16, dt);
    face[3] = re((0.018 + 0.02 * pants) * gasp, 0);
    const back = Math.max(will.ears, 0.55 * soft((dog.speed - 2) / 4), 0.35 * dog.swims, calm && will.shut > 0.5 ? 0.4 : 0);
    pelt.uniforms.uEars.value = pelt.uniforms.uEars.value.map((v, n) => ease(v, back + (Math.cos((0.83 + 0.3 * n) * now) * Math.cos(2.3 * now + n) > 0.93 ? 0.5 : 0) + 0.5 * dog.shakes * Math.cos(27 * now + n), 12, dt));
  }

  /** Its paws leave prints, and are heard. */
  function tread() {
    for (const print of gait.landed) {
      if (dog.depth > 0.03) { if (away() < 25) call('paddle', { force: clamp(dog.speed / 5, 0.2, 1) }); if (!print.hind) dog.rings.push(0.12 + 0.05 * Math.min(4, dog.speed)); }
      else {
        dog.marks.push({ ...print, deep: 0.017 + 0.0022 * Math.min(6, dog.speed) });
        if (away() < 9) call('paw', { force: clamp(0.25 + dog.speed / 8, 0, 1) });
      }
    }
    if (dog.digs > 0.6 && chance() < 0.12) dog.marks.push({ x: you.x + gait.nose[0] + 0.1 * (chance() - 0.5), z: you.z + gait.nose[2] + 0.1 * (chance() - 0.5), way: [Math.cos(dog.way), Math.sin(dog.way)], side: 1, deep: 0.024 });
  }

  /** What it carries lies across its mouth. */
  function carry() {
    if (!mouthful) return;
    const { mesh: stick, toy } = mouthful, [x, y, z] = gait.mouth;
    stick.position.set(x, y, z);
    stick.face(along.set(...gait.across), up.set(...gait.up));
    Object.assign(toy, { x: you.x + x, y, z: you.z + z });
  }

  function show() {
    const { uniforms, skin, coat, sunk, contact } = pelt, dx = dog.x - you.x, dz = dog.z - you.z, off = away(), inside = view()(dx, dz, 1.1);
    const [ground, gx, gz] = land.at(dx, dz);
    if (!(lit > now)) { sun = sunlit(dx, ground + 0.4, dz); lit = now + 0.5 + 0.4 * chance(); }
    pelt.look(off / lens.power, about.fine ?? 1);
    skin.visible = coat.visible = inside;
    sunk.visible = inside && dog.depth > 0.04 && off < 40;
    contact.visible = inside && dog.swims < 0.9 && off < 40;
    uniforms.uLine.value = gait.lines;
    uniforms.uSide.value = gait.sides;
    uniforms.uSkull.value = gait.skull;
    uniforms.uPelt.value = [dog.wet, 0.7 * dog.shakes, 0.3, 1];
    uniforms.uBed.value = [ground - gx * dx - gz * dz, gx, gz, 1 - dog.swims];
    uniforms.uLit.value = sun;
    uniforms.uLevel.value = Math.max(dog.level, shared.uTide.value);
    uniforms.uPaws.value = gait.feet.flatMap(({ x, y, z }) => [x - you.x, y, z - you.z, 1]);
  }

  /** Comes to be there, so far off, and best where you do not look. */
  function appear(r) {
    let best = null;
    for (let n = 0; n < 24; n++) {
      const a = TAU * (n + chance()) / 24, [c, s] = [Math.cos(a), Math.sin(a)], x = you.x + r * c, z = you.z + r * s;
      if (!fine(x, z, 0.02)) continue;
      const hides = skyline(you.x, you.z, you.eye, [c, s]) > 0.012 ? 0.6 : 0, cost = -c * Math.sin(you.yaw) - s * Math.cos(you.yaw) - hides + 0.3 * chance();
      if (!best || cost < best.cost) best = { x, z, cost, way: a + TAU / 2 };
    }
    if (!best) return false;
    Object.assign(dog, best, { here: true, speed: 0, turn: 0, phase: 0, sit: 0, lie: 0, bow: 0, swims: 0, digs: 0, shakes: 0, sniffs: 0, wet: 0, depth: 0 });
    Object.assign(dog.gaze, { yaw: best.way, pitch: 0, roll: 0 });
    gait.place();
    act = null;
    until = now + STAYS[0] + STAYS[1] * chance();
    came = now;
    noticed = 0;
    nosed = now + 50 + 60 * chance();
    chased = now + 25;
    if (friend() && called < now - 60) called = now - 3.5; // it comes to say hello
    return true;
  }
  /** It is out of sight. If it did not mean to go, it is soon back. */
  function vanish() {
    const seconds = act?.what === 'leaves' ? GONE[0] + GONE[1] * chance() : friend() ? 25 : 90;
    drop();
    Object.assign(dog, { here: false, solid: [] });
    act = null;
    fond = false;
    next = now + seconds;
  }

  const dog = {
    mesh, flat, casts: pelt.shadow, // the second has no reflection
    here: false,
    x: 0, z: 0, way: 0, speed: 0, turn: 0, phase: 0, sit: 0, lie: 0, bow: 0, swims: 0, digs: 0, shakes: 0, sniffs: 0, neck: 0, level: 0, depth: 0, wet: 0,
    gaze: { yaw: 0, pitch: 0, roll: 0 }, tail: { up: 0, wags: 0, beats: 2.3 },
    calls: [],                   // what is heard of it since the last frame
    marks: [], rings: [],        // the prints it left since then, and how strongly it stirred the water
    scares: null,                // where it has just run at somebody, or by: { x, z, reach }
    hand: null,                  // where yours is while you stroke it, from where you stand
    solid: [],                   // where you cannot walk
    holes: [],                   // that it has dug: { x, z, deep, heap }
    /** Those as the ground wants them: see `packets` in dig.js. */
    get dug() { return dog.holes.flatMap(({ x, z, deep, heap }) => (deep > 0.002 ? [[x, z, -deep, HOLE], [heap.x, heap.z, 0.6 * deep, 0.3]] : [])); },
    /** What it is doing. */
    get does() { return act?.what ?? ''; },

    /**
     * `situation`: what else is going on. `solid`: what stands in its way, as offsets from you; `gulls` that sit; `shy`: the
     * bank of seals next to you; `toy`: see toy.js; `holds`: whether you hold a stick, `stone`: a stone or have just
     * thrown one, `hand`: where that is, `flying`: where a stone is, `pit`: where you dig, `held`: what you hold up; `busy`: you
     * sit, or are at something that takes a while; `aloft`: you are on a jetty, or in the air; `seeks`: your detector is out; `thunder`: see squall.js;
     * `begun`: when you set out; `fine`: how much the graphics card can take, 0..1; `calm`: you do not want to be moved.
     */
    step(walker, situation, t, dt) {
      [you, about, now] = [walker, situation, t];
      Object.assign(dog, { calls: [], marks: [], rings: [], scares: null, solid: [], hand: null });
      still = you.pace > 0.25 ? 0 : still + dt;
      const goal = you.pace > 0.5 ? [you.vx / you.pace, you.vz / you.pace] : [-Math.sin(you.yaw), -Math.cos(you.yaw)];
      const turned = Math.atan2(ahead[1], ahead[0]), a = turned + around(Math.atan2(goal[1], goal[0]) - turned) * (1 - Math.exp(-4 * dt));
      ahead = [Math.cos(a), Math.sin(a)];
      for (const hole of dog.holes) if (Math.hypot(hole.x - you.x, hole.z - you.z) > 14 || pouch.dug.has(hole.key)) hole.deep *= Math.exp(-0.7 * dt);

      if (!dog.here) {
        pelt.skin.visible = pelt.coat.visible = pelt.sunk.visible = pelt.contact.visible = false;
        // the first time not at once, and not in the dark or in the rain
        next ??= about.begun === undefined ? null : about.begun + (friend() ? 45 + 60 * chance() : 150 + 90 * chance());
        const heard = now - called < 8;            // whoever you are
        if (!(heard || (next !== null && now > next && (friend() || (hours.night < 0.5 && weather.rain < 0.2)) && !about.busy && !about.aloft)) || !appear(friend() ? 48 : 38)) {
          if (next !== null && now > next) next = now + 6;
          return;
        }
      }
      if (away() > LOST && !mouthful) { vanish(); return; }
      // it gets used to whoever keeps still
      if (!friend() && away() < 26) life.trust = clamp(life.trust + dt * (now < uneasy ? 2 : 1) * (you.sat === 1 ? 1 / 24 : still > 1 ? 1 / 65 : you.pace < 1.8 ? 1 / 160 : you.pace > 4.5 ? -1 / 25 : 0), 0, life.met ? SHY - 0.005 : 0.4);
      think(dt);
      if (!dog.here) return;
      move(dt);
      feel(dt);
      gait.step(dog, you, dt, t);
      tread();
      carry();
      show();
      if (dog.lie > 0.4) dog.solid = [LONG, -LONG].map((end) => ({ dx: dog.x + end * Math.cos(dog.way) - you.x, dz: dog.z + end * Math.sin(dog.way) - you.z, girth: 0.34 }));

      const dx = dog.x - you.x, dz = dog.z - you.z, seen = away() < 30 && -dx * Math.sin(you.yaw) - dz * Math.cos(you.yaw) > 0.7 * away();
      noticed += seen ? dt : 0;
      if (!life.met && seen && !friend()) say('met', 'a dog    all by itself');
      else if (life.met && !friend() && seen && now > met + 14) say('shy', 'it is shy    keep still for a while, or throw it a stick');
      stroke(dt);
    },

    /** You are free to listen: what is there to say about it? */
    tell() {
      if (!words) return;
      const { key, lines, until: most } = words;
      words = null;
      if (now > most || told[key]) return;
      if (key) told[key] = true;
      if (key === 'met') { life.met = 1; met = now; }
      const [name, text = name] = lines, large = lines.length > 1 && name;
      hud.say([large && { text: name, y: 0.76, size: 20 }, { text, y: large ? 0.84 : 0.7, size: 10 }].filter(Boolean), 6);
    },

    /** You blow the whistle. Who does not know you yet would like to know who that is. */
    hear(t) {
      if (!friend() && t > called + 10) life.trust = Math.min(SHY - 0.005, life.trust + 0.08);
      called = t;
      life.called = 1;
    },

    /** What casts its shadow, for makeShade: { mesh, still, box, own }. */
    get shaded() {
      if (!dog.here || away() > 45) return undefined;
      box.makeEmpty();
      for (let k = 0; k < POINTS; k++) box.expandByPoint(spot.fromArray(gait.lines, 4 * k));
      box.expandByPoint(spot.set(...gait.nose)).expandByScalar(0.13);
      return { mesh: pelt.shadow, still: false, box, own: true };
    },

    /** A press at a place on the screen, −1..1 each way, that may well be meant for something `else`. Tells whether it was for the dog. */
    press(at, camera, other = false) {
      if (!dog.here || away() > 9 || other || mouthful) return false;
      const px = innerHeight / 2 / Math.tan(camera.fov * TAU / 720);
      const hit = [[...gait.nose, 0.1], ...[1, 3, 5, 7].map((k) => [...gait.lines.slice(4 * k, 4 * k + 3), 0.15])].some(([x, y, z, r]) => {
        const distance = spot.set(x, y, z).distanceTo(camera.position);
        spot.project(camera);
        return Math.abs(spot.z) < 1 && Math.hypot((spot.x - at.x) * innerWidth, (spot.y - at.y) * innerHeight) / 2 < r * px / distance + (hud.touch ? 22 : 6);
      });
      if (!hit) return false;
      if (friend()) fond = true;
      else words = { key: null, lines: ['not yet    it does not know you'], until: now + 3 };
      return true;
    },
  };

  /** You bend down to it, and up again. */
  function stroke(dt) {
    const t = now - stroked, s = t < 3.2 && !about.calm && !about.busy && !about.pit ? soft(Math.min(1, t / 0.6, (3.2 - t) / 0.6)) : 0;
    if (!s && !bent) return;
    you.kneel = 0.42 * s;
    you.lean = 0.2 * s;
    const [x, y, z] = dog.hand = gait.lines.slice(4 * 7, 4 * 7 + 3), look = s * (1 - Math.exp(-3.5 * dt));
    you.yaw += look * around(Math.atan2(-x, -z) - you.yaw);
    you.pitch += look * (Math.atan2(y - you.eye + you.kneel, Math.hypot(x, z)) - you.pitch);
    bent = s;
  }
  return dog;
}
