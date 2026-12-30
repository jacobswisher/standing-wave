import { Box3, Group } from 'three';
import { banksNear } from './banks.js';
import { wooded } from './forest.js';
import { makeFur, POINTS, SINCE, STEP, WAKE } from './fur.js';
import { hours } from './hours.js';
import { re, scatter, TAU, vacuum } from './psi.js';
import { water } from './water.js';
import { land, lens, shared, sunlit, view } from './world.js';

// Seals. They lie about on banks by the sea (see banks.js) and now and then one of them sings. Whoever comes close
// gets looked at, and too close, they are off: over the sand by a wave that runs through the whole body, from the
// tail to the head. From the water they look at you, and once you have gone they come back.

const SEEN = 260;                // m, from how far off they are there to be seen
const GROUPS = 2, MANY = 5;      // banks at a time, seals on each
const MIDDLE = 6;                // which of its points a seal lies on; those before it are chest, neck and head
const HOP = 1.5, DIVE = 3, SWIM = 1.2; // m/s, over the sand, away from you and at leisure

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const soft = (x) => { const s = clamp(x, 0, 1); return s * s * (3 - 2 * s); };
const around = (a) => ((a % TAU) + 1.5 * TAU) % TAU - TAU / 2;
const ease = (now, to, rate, dt) => now + (to - now) * (1 - Math.exp(-rate * dt));

// At each point: how high its middle lies over the sand if it lies on its belly, and on its side, m.
const FLAT = [0.035, 0.045, 0.062, 0.078, 0.095, 0.102, 0.104, 0.095, 0.077, 0.052, 0.035, 0.06, 0.1];
const SIDE = [0.05, 0.055, 0.075, 0.1, 0.13, 0.15, 0.155, 0.14, 0.11, 0.07, 0.035, 0.04, 0.05];
const ROLLED = [0.2, 0.25, 0.45, 0.75, 0.95, 1, 1, 1, 1, 1, 1, 1, 1];
// Of each piece between two points, from the nose on: how far it tilts when the head is raised, when it stands in the
// water, how far it turns along with the head, and how far the tail bends up.
const RAISED = [0.05, 0.4, 0.95, 0.85, 0.4, 0.12], UPRIGHT = [0, 0.3, 0.95, 1.25, 1.3, 1.3, 1.3, 1.25, 1.2, 1.1, 1, 1];
const TURNED = [1, 1, 0.8, 0.5, 0.22, 0.06], TAIL = [0, 0.12, 0.3, 0.45, 0.45, 0.35];
const FORE = 3.42;               // where along that line its fore flippers sit
const HUMP = [0.7, 0.8, 0.9, 1, 1, 1, 1, 1, 0.9, 0.7, 0.5, 0.35, 0.3]; // how far the wave lifts it, over its height

const one = (bank, n) => {
  const draw = (k) => scatter(bank.own * 97 + 7.7 * n + 3.1 * k), young = n === 1 + Math.floor(3 * scatter(97 * bank.own)), { x, z } = bank.slots[n];
  const rest = bank.way + 2.6 * (draw(4) - 0.5) + (draw(5) < 0.3 ? TAU / 2 : 0); // which way it likes to lie
  return {
    n, own: TAU * draw(1), young, size: young ? 0.64 : 0.86 + 0.24 * draw(2), dark: young ? 0 : (5.3 * bank.own + 0.382 * n) % 1, home: bank.slots[n],
    x, z, y: null, way: rest, rest, busy: false, turn: 0, speed: 0,
    mode: 'lies', to: null, until: 0, fear: 0, trust: 0, gone: 0, wet: 0.25 * draw(6), side: draw(7) < 0.5 ? -1 : 1, look: 0,
    raise: 0, gaze: 0, tail: 0, roll: 0, out: 0, under: 0.2, go: 0, phase: TAU * draw(8), swing: [0, 0], spread: 0, hang: [0, 0], shut: 0, sung: 0, stir: 0, run: 0, wake: null, since: 0, sun: 1, marked: null,
  };
};

export function makeSeals() {
  const mesh = new Group(), flat = new Group(), box = new Box3();
  const groups = Array.from({ length: GROUPS }, () => {
    const furs = Array.from({ length: MANY }, (_, n) => makeFur()), shadows = new Group().add(...furs.map(({ shadow }) => shadow));
    mesh.add(...furs.map(({ dry }) => dry));
    flat.add(...furs.flatMap(({ contact, sunk, glow }) => [contact, sunk, glow]));
    return { bank: null, all: [], furs, shadows, calm: 0 };
  });
  let you, trees = [], now = 0, dice = 0;
  const chance = () => scatter(dice++ * 1.618 + 3.3);
  const call = (kind, { x, z, size }, more) => seals.calls.push({ kind, dx: x - you.x, dz: z - you.z, away: Math.hypot(x - you.x, z - you.z), size, ...more });
  const splash = ({ x, z }, force) => { seals.rings.unshift({ x, z, at: now, force }); seals.rings.length = Math.min(8, seals.rings.length); };

  /** Where in the water one goes next: near you, because they are curious, but not too near, nor too far from their bank. */
  function choose({ bank, all }, seal, least) {
    const deep = (x, z) => land.survey(x, z)[0] < -0.5;
    let best = null;
    for (let k = 0; k < 24; k++) {
      const yours = k % 3 > 0, turn = yours ? TAU * chance() : bank.way + 1.4 * (chance() - 0.5), out = yours ? least + 12 * chance() : bank.far + 12 * chance();
      const from = yours ? you : bank, x = from.x + out * Math.cos(turn), z = from.z + out * Math.sin(turn), far = Math.hypot(x - you.x, z - you.z);
      if (!deep(x, z) || far < least || Math.hypot(x - bank.x, z - bank.z) > 55 || wooded(x, z, 3)) continue;
      if (all.some((other) => other !== seal && other.to && Math.hypot(other.to.x - x, other.to.z - z) < 2.4)) continue;
      const cost = far + 9 * chance() + (seal.deep > 0.9 ? 0.4 * Math.hypot(x - seal.x, z - seal.z) : 0);
      if (best && cost > best.cost) continue;
      if ([0.2, 0.4, 0.6, 0.8].every((f) => deep(seal.x + f * (x - seal.x), seal.z + f * (z - seal.z))) || !best) best = { x, z, cost };
    }
    return best ?? { x: bank.x + (bank.far + 6 + 3 * seal.n) * Math.cos(bank.way), z: bank.z + (bank.far + 6 + 3 * seal.n) * Math.sin(bank.way) };
  }

  /** What one of them makes of you, 0..1: from there on it is off. */
  function mind(group, seal, dt) {
    const far = Math.hypot(seal.x - you.x, seal.z - you.z), near = (seal.young ? 7.5 : 9) + 3.1 * Math.min(5, you.pace) - 2.5 * seal.trust - 1.8 * you.quiet;
    seal.trust = ease(seal.trust, far < 30 && you.pace < 0.3 ? 1 : 0, far < 30 && you.pace < 0.3 ? 0.035 : 0.2, dt); // it gets used to whoever keeps still
    seal.fear = clamp(seal.fear + dt * (far < near ? 0.6 + 0.35 * (near - far) : -0.12), 0, 1.3);
    seal.wary = far < near + 13 || seal.fear > 0.15;
    if (seal.fear < 1) return;
    for (const other of group.all) if (other !== seal && other.mode === 'lies') other.fear += Math.hypot(other.x - seal.x, other.z - seal.z) < 6 ? 0.7 : 0.4;
    call('snort', seal);
    seal.mode = 'off';
    seals.fled = now;
  }

  /** Turns towards a point and gets on, as fast as it can or likes to. Tells how far it still is. */
  function head(group, seal, { x, z }, most, wade, dt) {
    let dx = x - seal.x, dz = z - seal.z, ox = seal.x - you.x, oz = seal.z - you.z;
    const left = Math.hypot(dx, dz), off = Math.hypot(ox, oz), shy = 1.5 * Math.max(0, 1 - off / 7);
    [dx, dz, ox, oz] = [dx / (left + 0.01), dz / (left + 0.01), ox / (off + 0.01), oz / (off + 0.01)];
    const blocked = -dx * ox - dz * oz;                 // 1: you stand right in its way, so it goes round you
    if (blocked > 0 && off < Math.min(12, left)) {
      const side = Math.sign(dx * oz - dz * ox) || 1, round = 2.4 * blocked * (1 - off / 12);
      dx += round * oz * side;
      dz -= round * ox * side;
    }
    dx += shy * ox;
    dz += shy * oz;
    const fx = seal.x + 0.55 * seal.size * Math.cos(seal.way), fz = seal.z + 0.55 * seal.size * Math.sin(seal.way);
    for (const other of group.all) { // its nose finds a way around the others, all along them
      if (other === seal) continue;
      const c = Math.cos(other.way), s = Math.sin(other.way), along = clamp((fx - other.x) * c + (fz - other.z) * s, -0.74 * other.size, 0.66 * other.size);
      const px = fx - other.x - along * c, pz = fz - other.z - along * s, gap = Math.hypot(px, pz);
      if (gap > 1.3) continue;
      dx += 1.6 * (1.3 - gap) * px / (gap + 0.01);
      dz += 1.6 * (1.3 - gap) * pz / (gap + 0.01);
    }
    move(seal, Math.atan2(dz, dx), most * Math.min(1, 0.3 + left), wade, dt);
    return left;
  }

  /** Gets on, turning towards `way`. */
  function move(seal, way, most, wade, dt) {
    const want = around(way - seal.way), quick = 1.3 + 1.2 * wade;
    seal.turn = ease(seal.turn, clamp(2.5 * want, -quick, quick), 5, dt);
    // over the sand each wave carries it a bit farther
    const hop = 1 - (1 - wade) * 0.75 * Math.cos(seal.phase + 1);
    seal.speed = ease(seal.speed, most * Math.max(0.12, Math.cos(want)) * hop, wade > 0.5 ? 1.8 : 7, dt);
    seal.go = ease(seal.go, 1, 5, dt);
    seal.phase += TAU * dt * (wade > 0.5 ? 0.55 + 0.35 * seal.speed : 1.65);
  }

  /** Two of them cannot be in one place, nor can one be where a tree is. */
  function part({ all }, seal, dt) {
    let dx = 0, dz = 0;
    const push = (x, z, room) => {
      const far = Math.hypot(x, z);
      if (far < room) { dx += (room - far) * x / (far + 0.01); dz += (room - far) * z / (far + 0.01); }
    };
    const ends = ({ x, z, way, size }) => [0.66, 0.2, -0.3, -0.74].map((a) => [x + a * size * Math.cos(way), z + a * size * Math.sin(way)]), own = ends(seal);
    for (const other of all) {
      if (other === seal || Math.hypot(other.x - seal.x, other.z - seal.z) > 2) continue;
      for (const [x, z] of ends(other)) for (const [ax, az] of own) push(ax - x, az - z, 0.3 * (seal.size + other.size));
    }
    for (const tree of trees) for (const [ax, az] of own) push(ax - you.x - tree.dx, az - you.z - tree.dz, 0.4 + 0.3 * seal.size);
    const gives = Math.min(14, 1.1 / (Math.hypot(dx, dz) + 1e-6)) * dt; // no faster than anybody can
    seal.x += gives * dx;
    seal.z += gives * dz;
  }

  function act(group, seal, t, dt) {
    const { bank } = group, { own } = seal, dx = seal.x - you.x, dz = seal.z - you.z, away = Math.hypot(dx, dz);
    const [ground, gx, gz] = land.at(dx, dz), [level] = water.at(dx, dz, ground), depth = level - ground, wade = soft((depth - 0.16) / 0.3);
    const facing = around(Math.atan2(-dz, -dx) - seal.way), want = { raise: 0, gaze: 0, tail: 0, roll: 0, out: 0, under: 0.2, moving: false };
    if (seal.mode === 'lies') {
      mind(group, seal, dt);
      // left alone, it dozes, looks about, rolls over, holds head and tail up
      const idle = Math.cos(0.13 * t + own) + 0.7 * Math.cos(0.29 * t + 2.3 * own) + 0.4 * Math.cos(0.61 * t + 4 * own), pose = Math.cos(0.023 * t + 3 * own);
      const up = soft(1.2 * idle - 0.7), sings = seal.sung > now;
      want.raise = 0.9 * up;
      want.gaze = up * (0.9 * Math.cos(0.4 * t + own) + 0.4 * Math.cos(0.93 * t));
      want.tail = 0.2 + 0.8 * soft(0.6 + pose);
      want.roll = pose < 0.15 ? seal.side * 1.25 * (1 - 0.7 * up) : 0;
      if (seal.wary) {
        const elsewhere = Math.cos(0.7 * t + 2 * own) < -0.88; // it glances, for a moment
        Object.assign(want, { raise: 1, gaze: clamp(facing, -1.7, 1.7) * (elsewhere ? 0.3 : 1), tail: 0.5, roll: 0.35 * seal.side * soft(Math.abs(facing) - 1.6) });
      }
      // it turns where it lies to keep you in sight, and to be comfortable
      const turns = seal.wary ? (Math.abs(facing) > (seal.busy ? 1 : 1.6) ? seal.way + facing : null) : Math.abs(around(seal.rest - seal.way)) > (seal.busy ? 0.1 : 0.5) ? seal.rest : null;
      seal.busy = turns !== null;
      if (turns !== null) { move(seal, turns, 0.12, 0, dt); Object.assign(want, { moving: true, raise: 0.8, roll: 0 }); }
      if (sings) Object.assign(want, { raise: 1.25, gaze: 0.4 * seal.side, tail: 0.7, roll: 0 });
      if (level > ground + 0.05) seal.wet = 1;
    } else if (seal.mode === 'off' || seal.mode === 'home') {
      const home = seal.mode === 'home', c = Math.cos(bank.way), s = Math.sin(bank.way);
      // out: straight into the deep. Home: to where it can touch the ground, and up
      const lane = 0.62 * bank.far, off = home ? seal.home : { x: seal.home.x + (bank.far + 6) * c, z: seal.home.z + (bank.far + 6) * s };
      const gate = { x: seal.home.x + lane * c, z: seal.home.z + lane * s };
      if (home && !seal.landing && Math.hypot(gate.x - seal.x, gate.z - seal.z) < 2) seal.landing = true;
      const left = head(group, seal, home && !seal.landing ? gate : off, home ? (wade > 0.5 ? SWIM : 0.75 * HOP) : HOP + (DIVE - HOP) * wade, wade, dt);
      Object.assign(want, { raise: (1 - wade) * (0.75 + 0.2 * Math.cos(seal.phase)), tail: 0.15, moving: true, under: home ? 0.12 : 0.14 + 0.5 * soft(depth - 0.4) });
      if (home && left < 0.35) Object.assign(seal, { mode: 'lies', landing: false, fear: 0, trust: 0, side: chance() < 0.5 ? -1 : 1 });
      else if (!home && (depth > 0.8 || left < 3)) Object.assign(seal, { mode: 'under', to: choose(group, seal, 10), until: now + 40 });
      if (home && away < 13 && wade < 0.7) { seal.mode = 'off'; seal.landing = false; }
    } else if (seal.mode === 'under') {
      const left = head(group, seal, seal.to, Math.hypot(seal.to.x - seal.x, seal.to.z - seal.z) > 4 ? 0.75 * DIVE : SWIM, 1, dt);
      Object.assign(want, { moving: true, under: Math.min(0.9, Math.max(0.35, depth - 0.3)) });
      if (left < 0.8 || now > seal.until) { Object.assign(seal, { mode: 'looks', until: now + 7 + 13 * chance() }); splash(seal, 0.7); call('breath', seal); }
    } else {                     // its head stands out of the water, and it looks at you
      seal.turn = ease(seal.turn, clamp(1.2 * facing, -0.9, 0.9), 2, dt);
      seal.speed = ease(seal.speed, away > 26 ? 0.25 : 0, 1.5, dt);
      Object.assign(want, { out: 1, gaze: clamp(facing, -0.7, 0.7) + 0.15 * Math.cos(0.5 * t + own) });
      const close = 6.5 - 2.5 * you.quiet;
      if (now > seal.until || away < close || depth < 0.42) { Object.assign(seal, { mode: 'under', to: choose(group, seal, away < close ? 13 : close + 1.5), until: now + 25 }); splash(seal, 0.5); }
      else if (chance() < 0.5 * dt) splash(seal, 0.25);
    }
    if (seal.mode !== 'lies' && seal.mode !== 'off' && seal.mode !== 'home' && group.calm > 16 + 9 * seal.n) Object.assign(seal, { mode: 'home', landing: false });
    if (!want.moving) {
      seal.go = ease(seal.go, 0, 4, dt);
      if (seal.mode === 'lies') { seal.speed = ease(seal.speed, 0, 8, dt); seal.turn = ease(seal.turn, 0, 6, dt); }
      seal.phase += TAU * 0.5 * dt * wade;
    }
    seal.way += seal.turn * dt;
    seal.x += seal.speed * Math.cos(seal.way) * dt;
    seal.z += seal.speed * Math.sin(seal.way) * dt;
    if (want.moving) part(group, seal, dt);
    seal.raise = ease(seal.raise, want.raise, seal.wary ? 5 : 1.6, dt);
    seal.gaze = ease(seal.gaze, want.gaze, 3.2, dt);
    seal.tail = ease(seal.tail, want.tail, 1.2, dt);
    seal.roll = ease(seal.roll, want.roll, seal.wary ? 4 : 0.9, dt);
    seal.out = ease(seal.out, want.out, want.out ? 1.6 : 2.4, dt);
    seal.under = ease(seal.under, want.under, 1.5, dt);
    // its flippers push it over the sand, and are laid back in the water. Now and then it scratches itself
    const itch = seal.mode === 'lies' && !seal.wary ? soft(6 * Math.cos(0.09 * t + 5 * own) - 5) * Math.cos(11 * t) : 0;
    const row = seal.out * Math.cos(1.9 * t + own), push = (1 - wade) * seal.go * (0.25 + 0.6 * Math.cos(seal.phase + 2.2));
    seal.swing = [1, -1].map((side) => push - 0.75 * wade * (1 - seal.out) + 0.35 * side * row + (side === seal.side ? 0.55 * itch : 0));
    seal.spread = 0.1 + 0.12 * Math.cos(0.31 * t + own) * (1 - seal.go) + 0.25 * wade * seal.go * Math.cos(seal.phase - 0.9 * TAU);
    const dozes = seal.mode === 'lies' && !seal.wary && seal.raise < 0.2, blinks = Math.cos(1.3 * t + own) * Math.cos(0.47 * t + 2 * own) > 0.94;
    seal.shut = ease(seal.shut, dozes || blinks ? 1 : 0, dozes ? 3 : 25, dt);
    seal.stir = ease(seal.stir, wade * Math.min(1, seal.speed / 1.6), 3, dt);
    seal.run += seal.speed * dt;
    seal.wet = wade > 0.3 ? 1 : Math.max(0, seal.wet - dt / 150);
    const was = seal.deep ?? 0;
    seal.deep = wade;
    if (seal.mode === 'off' && was < 0.5 && wade >= 0.5) { call('splash', seal); splash(seal, 1); }
    if (seal.go > 0.5 && wade < 0.2) {      // every wave ends with a thump, and leaves its mark
      const beat = Math.floor((seal.phase + 2) / TAU);
      if (beat !== seal.beat) {
        seal.beat = beat;
        if (depth > 0.04) splash(seal, 0.7);
        if (away < 45) call(depth > 0.04 ? 'paddle' : 'thump', seal);
      }
      if (!seal.marked || Math.hypot(seal.x - seal.marked[0], seal.z - seal.marked[1]) > 0.44 * seal.size) {
        seal.marked = [seal.x, seal.z];
        seals.marks.push({ x: seal.x, z: seal.z, way: [Math.cos(seal.way), Math.sin(seal.way)], size: seal.size });
      }
    }
    Object.assign(seal, { ground, level });
    pose(seal, { dx, dz, ground, gx, gz, level, wade, depth }, t);
    drag(seal, dt);
  }

  /** How high the sand is under a piece of it. As long as it lies still, that needs no asking again. */
  function under(seal, k, x, z) {
    const { beds } = seal, n = 3 * k, wx = x + you.x, wz = z + you.z;
    if (Math.abs(beds[n] - wx) + Math.abs(beds[n + 1] - wz) > 0.003 || vacuum.amplitude < 1) {
      beds[n] = wx;
      beds[n + 1] = wz;
      [beds[n + 2]] = land.at(x, z);
    }
    return beds[n + 2];
  }

  /** Bends the line through its middle to what it does. */
  function pose(seal, { dx, dz, ground, gx, gz, level, wade, depth }, t) {
    const { size, way, spine } = seal, step = re(STEP * size, 0), c = Math.cos(way), s = Math.sin(way), grade = gx * c + gz * s, over = -gx * s + gz * c;
    const hop = (1 - wade) * seal.go, high = [], stand = seal.out * clamp((depth - 0.05) / (1.1 * size), 0.3, 1);
    for (let k = 0; k < POINTS; k++) {
      const roll = seal.roll * ROLLED[k], lies = Math.hypot(FLAT[k] * Math.cos(roll), SIDE[k] * Math.sin(roll));
      // the wave that carries it runs from the tail to the head
      high.push(size * (re(lies, 0) + hop * HUMP[k] * (re(0.065, 0) + re(0.065, seal.phase + 0.8 * TAU * k / (POINTS - 1)))) + grade * step * (MIDDLE - k));
    }
    // how each piece of it lies: which way, and how steeply
    const pieces = Array.from({ length: POINTS - 1 }, (_, k) => {
      const front = k < MIDDLE, sweep = wade * (0.12 + seal.go) * (1 - 0.7 * seal.out) * 0.5 * ((k + 1) / POINTS) ** 2 * Math.cos(seal.phase - 0.9 * TAU * k / POINTS);
      const yaw = way - 0.09 * seal.turn * (k + 0.5 - MIDDLE) + (front ? seal.gaze * TURNED[k] : 0) + sweep;
      const flat = Math.asin(clamp((high[k] - high[k + 1]) / (step + 1e-6), -0.9, 0.9));
      const tilt = (1 - wade) * flat + (front ? seal.raise * RAISED[k] * (1 - 0.4 * hop) : -(1 - wade) * seal.tail * TAIL[k - MIDDLE]) + stand * UPRIGHT[k];
      return [Math.cos(tilt) * Math.cos(yaw), Math.sin(tilt), Math.cos(tilt) * Math.sin(yaw)];
    });
    const rise = pieces.slice(1, MIDDLE).reduce((sum, [, y]) => sum + step * y, 0); // from its middle to its head
    const swims = seal.out * (level + re(0.1 * size, 0) - rise) + (1 - seal.out) * (level - re(seal.under, 0) + re(0.02, 1.7 * t + seal.own));
    const y = Math.max(ground + high[MIDDLE], swims);
    seal.y = y;
    let at = [dx, y, dz];
    const put = (k, [x, h, z]) => { spine[4 * k] = x; spine[4 * k + 1] = h; spine[4 * k + 2] = z; spine[4 * k + 3] = seal.roll * ROLLED[k] + (1 - wade) * Math.atan(over) * (k > 2 ? 1 : 0.4); };
    put(MIDDLE, at);
    for (let k = MIDDLE - 1; k >= 0; k--) { at = at.map((v, n) => v + step * pieces[k][n]); put(k, at); }
    at = [dx, y, dz];
    for (let k = MIDDLE; k < POINTS - 1; k++) {
      at = at.map((v, n) => v - step * pieces[k][n]);
      at[1] = Math.max(at[1], under(seal, k, at[0], at[2]) + size * re(k > 9 ? 0.05 : 0.03, 0)); // not into the sand
      put(k + 1, at);
    }
    // the fore flippers hang down until they lie on the sand
    const f = FORE % 1, k = 4 * Math.floor(FORE), [x, h, z, roll] = [0, 1, 2, 3].map((n) => spine[k + n] + f * (spine[k + n + 4] - spine[k + n]));
    const off = h - ground - gx * (x - dx) - gz * (z - dz);
    seal.hang = [1, -1].map((side) => {
      const high = off + size * (-0.062 * Math.cos(roll) - 0.128 * side * Math.sin(roll)), down = Math.asin(clamp((high / size - 0.02) / 0.17, -0.2, 0.95));
      return (1 - wade) * clamp(down - 0.43 - side * roll, -0.5, 1.2) + 0.35 * wade;
    });
    seal.bed = [ground - gx * dx - gz * dz, gx, gz, 1 - wade];
  }

  /** Its tail draws a wave into the water, which stays there for a while. */
  function drag(seal, dt) {
    const last = 4 * (POINTS - 1), tail = [seal.spine[last] + you.x, seal.spine[last + 1], seal.spine[last + 2] + you.z, seal.stir];
    if (seal.stir < 0.01 && !seal.wake?.some(([, , , light]) => light > 0.01)) { seal.wake = null; return; }
    seal.wake ??= Array.from({ length: WAKE }, () => [...tail.slice(0, 3), 0]);
    seal.since += dt;
    if (seal.since > SINCE) {
      seal.wake.splice(1, 0, tail);
      seal.wake.length = WAKE;
      seal.since %= SINCE;
    }
    seal.wake[0] = tail;
  }

  /** Hands one to what draws it. */
  function show(seal, fur, seen, t) {
    const { uniforms, dry, sunk, glow, shadow, contact } = fur, dx = seal.x - you.x, dz = seal.z - you.z, away = Math.hypot(dx, dz), inside = seen(dx, dz, 1.6);
    const { spine, level, wade = seal.deep } = seal;
    if (!(seal.lit > now)) { seal.sun = sunlit(dx, seal.y + 0.3, dz); seal.lit = now + 0.7 + 0.5 * chance(); }
    let top = -Infinity;
    for (let k = 0; k < POINTS; k++) top = Math.max(top, spine[4 * k + 1]);
    fur.look(away / lens.power);
    dry.visible = inside && top + 0.25 * seal.size > level;
    sunk.visible = inside && wade > 0.05 && away < 60;
    glow.visible = Boolean(seal.wake) && away < 60 && shared.uFill.value < 0.75 && seen(dx, dz, 5);
    shadow.visible = wade < 0.9;
    contact.visible = inside && wade < 0.9 && away < 60;
    const breath = re(0.03, 0) * Math.max(0, Math.cos(1.1 * t + seal.own)) ** 2 * (Math.cos(0.17 * t + 3 * seal.own) > -0.5 ? 1 : 0.2);
    uniforms.uSpine.value = spine;
    uniforms.uMoves.value = [breath, ...seal.swing, seal.spread];
    uniforms.uHang.value = [...seal.hang, seal.shut];
    uniforms.uBed.value = seal.bed;
    uniforms.uFur.value = [seal.own, seal.dark, seal.wet, seal.size];
    uniforms.uLit.value = seal.sun;
    uniforms.uLevel.value = Math.max(level, shared.uTide.value);
    uniforms.uStir.value = [seal.stir, seal.run];
    uniforms.uSince.value = seal.since;
    if (glow.visible) seal.wake.forEach(([x, y, z, light], n) => uniforms.uWake.value.set([x - you.x, y, z - you.z, light], 4 * n));
  }

  const seals = {
    mesh,
    flat,                        // what has no reflection: how they look under water, and the darkness under them
    groups,
    near: null,                  // the bank next to you, if there is one: { away, … }
    calls: [],                   // since the last frame
    rings: [],                   // on the water, newest first
    marks: [],                   // on the sand, since the last frame
    solid: [],                   // where you cannot walk
    fled: -Infinity,             // when one of them last did

    step(walker, near, t, dt) {
      [you, trees, now] = [walker, near, t];
      seals.calls = [];
      seals.marks = [];
      seals.solid = [];
      const banks = banksNear(you.x, you.z, SEEN).slice(0, GROUPS);
      seals.near = banks[0] ?? null;
      for (const group of groups) if (group.bank && !banks.some(({ key }) => key === group.bank.key)) group.bank = null;
      for (const bank of banks) {
        if (groups.some((group) => group.bank?.key === bank.key)) continue;
        const free = groups.find((group) => !group.bank);
        Object.assign(free, { bank, calm: 0, all: bank.slots.map((_, n) => ({ ...one(bank, n), spine: new Float32Array(4 * POINTS), beds: new Float64Array(3 * POINTS) })), next: t + 5 + 20 * chance() });
      }
      const seen = view();
      for (const group of groups) {
        const { bank, all, furs } = group;
        if (!bank) { for (const { dry, sunk, glow, shadow, contact } of furs) dry.visible = sunk.visible = glow.visible = shadow.visible = contact.visible = false; continue; }
        const away = Math.min(...all.map(({ home }) => Math.hypot(home.x - you.x, home.z - you.z)));
        group.away = away;
        group.calm = away > 36 ? group.calm + dt : 0;
        for (const seal of all) act(group, seal, t, dt);
        all.forEach((seal, n) => show(seal, furs[n], seen, t));
        sing(group, t);
        if (away < 40) for (const { x, z, way, size, deep } of all) if (deep < 0.5) for (const a of [0.42, -0.3]) {
          seals.solid.push({ dx: x + a * size * Math.cos(way) - you.x, dz: z + a * size * Math.sin(way) - you.z, girth: 0.42 * size + 0.12 });
        }
      }
    },

    /** Something falls down at a place: they do not like that. */
    startle(x, z) {
      for (const { bank, all } of groups) if (bank) for (const seal of all) {
        const far = Math.hypot(seal.x - x, seal.z - z);
        if (seal.mode === 'lies') seal.fear += 0.7 * Math.max(0, 1 - far / 15);
        else if (seal.mode === 'looks' && far < 6) seal.until = now;
      }
    },

    /** How far off the nearest are that lie there undisturbed, and which way, or null. */
    get resting() {
      const [group] = groups.filter(({ bank, all }) => bank && all.every(({ mode }) => mode === 'lies')).sort((a, b) => a.away - b.away);
      return group ? { away: group.away, dx: group.bank.x - you.x, dz: group.bank.z - you.z } : null;
    },

    /** The group whose shadows you see, for makeShade: { mesh, still, box, own, away }. */
    get shaded() {
      const group = groups.filter(({ bank }) => bank).sort((a, b) => a.away - b.away)[0], lying = group?.all.filter(({ deep }) => deep < 0.9) ?? [];
      if (!lying.length || group.away > 60) return null;
      box.makeEmpty();
      for (const { spine } of lying) for (let k = 0; k < POINTS; k++) box.expandByPoint({ x: spine[4 * k], y: spine[4 * k + 1], z: spine[4 * k + 2] });
      box.expandByScalar(0.3);
      return { mesh: group.shadows, still: false, box, own: true, away: group.away };
    },
  };

  /** At dusk, at night and in the mist, but only while nobody disturbs them. */
  function sing(group, t) {
    if (t < group.next) return;
    const quiet = Math.max(hours.night, hours.mist, 0.25), able = group.all.filter(({ mode, wary, young }) => mode === 'lies' && !wary && !young);
    group.next = t + (9 + 26 * chance()) / Math.sqrt(quiet);
    if (!able.length || group.away > 160) return;
    const singer = able[Math.floor(chance() * able.length)];
    singer.sung = now + 4.5;
    call('song', singer, { chance: chance() });
  }
  return seals;
}
