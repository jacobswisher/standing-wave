import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Group, InstancedBufferGeometry, Mesh, Vector3 } from 'three';
import { sandMade, site } from './castle.js';
import { hours } from './hours.js';
import { around, over, tilting } from './moves.js';
import { scatter, TAU } from './psi.js';
import { shake } from './shake.js';
import { makeSlots, send } from './slots.js';
import { CELL, HIGHEST, N, pack, SOAK, Towers, unpack } from './towers.js';
import { calm } from './walker.js';
import { RUN, tideAt, water } from './water.js';
import { land, shared, sunlit, view } from './world.js';

// Sand castles of your own. You sit where the sand is damp, and let it drip out of your hand, wet as it is: every drop stays
// where it falls, and towers grow (see towers.js). What becomes of them is up to the sea and the rain.

const MOST = 3, FAR = 60;            // castles, and m from where they are drawn
const DAMP = 0.42;                   // m: how high up the beach the sand is still wet enough, once you dig your hand into it
const REACH = [0.3, 1.7], ROOM = 0.46; // m: from you, and from the middle of a castle
const BEGINS = [0.6, 1.25], APART = 0.8; // m, from you to the middle of a new one, and from that to any other
const RATE = 21, HANDFUL = 62, FETCH = 0.42; // drops a second, how many there are in a hand, and s to fetch the next
const DROP = [0.0085, 0.0165];       // m, how wide one is
const OVER = 0.12, FALL = 9.8;       // m, how high your hand is over what is there; m/s²
const FALLING = 24;                  // drops in the air at most
const DRIES = 260;                   // s
const PALM = 0.055;                  // m, half as wide as what presses it flat
const ABOVE = 56;                    // px: how far above your finger it drips, so that you see it
const BESIDE = 0.34;                 // m: who presses so far beside it is done
const UP = -0.34;                    // radians: and looks at it, and at the sea
const NEAR = 0.74, BOW = 0.5;        // m, from your eyes to its middle along the sand, if you do not have to bend farther for that
const DEEP = 0.03;                   // m: water that deep does all that water can do
const RAINS = 0.02;                  // and the heaviest rain that share of it
const MELTS = 12;                    // s in water, after which nothing is left of any
const KEY = 'standing-wave sand';

const HALF = (N - 1) / 2, between = ([a, b], s) => a + (b - a) * s, within = (v, most, least = -most) => Math.min(most, Math.max(least, v));

/** Sand that has dripped. vCoat: how much of the beam gets there, how deep in a hollow it lies, how wet it is, each 0..1; vAt: where on it. */
const DRIPPED = [/* glsl */ `
    varying vec3 vAt;`, /* glsl */ `
      vec3 v = normalize(vPos - uEye);
      // warts, where it is steep: more than its height alone can tell
      float gap = 60. * length(fwidth(vAt)), side = 1. - n.y, flank = side * exp(-gap * gap), knob = 0.;
      if (flank > .01) {
        vec3 g = vec3(0.);
        ${[[210, 330, 130, 0], [-260, 290, 170, 2], [90, 410, -300, 4], [330, -250, 220, 1], [-150, 380, -260, 5], [520, 210, 480, 3]].map(([x, y, z, own]) => `{ const vec3 k = vec3(${x}., ${y}., ${z}.); vec2 w = psi(.0011, dot(k, vAt) + ${own}.); g -= k * w.y; knob += w.x; }`).join('\n        ')}
        n = normalize(n - flank * (g - n * dot(g, n)));
        direct = max(0., dot(n, uLamp)) * uSunlit * (direct > 0. ? 1. : 0.);
      }
      float wet = max(vCoat.z, .8 * uWeather.w), open = (1. - .55 * vCoat.y) * (.62 + .38 * n.y) * (1. + 85. * flank * knob); // darker between them
      // wet sand is darker, and browner where the sun gets to it
      float lit = direct * vCoat.x, soaks = mix(.2, .95, wet) * min(1., 4. * lit);
      // by day light comes from all around, by night from a lamp on one side
      float dusk = smoothstep(.75, .25, uFill);
      light = grains(vPos, normalize(n + vec3(0., mix(2.2, .35, dusk), 0.)), lit, vCoat.x, soaks, 0.) * open * (1. - .4 * wet * (1. - soaks));
      light += film(462. + 88. * dusk, .55) * uBeam * uSunlit * max(0., uLamp.y) * (.22 + .4 * dusk) * side * (1. - .5 * vCoat.y) * (1. - .4 * wet) * (1. + 85. * flank * knob); // and the beach about it
      if (wet > .02) { // it shines as long as water stands in it
        vec3 r = reflect(v, n);
        light += wet * wet * open * fresnel(max(0., -dot(n, v)), 1.4) * (.45 * air(normalize(vec3(r.x, abs(r.y) + .05, r.z))) + (uBeam > .0005 ? vCoat.x * uSunlit * sunlight(r, .06) : vec3(0.)));
      }`];

/** Shows one castle, whichever it is given. Its buffers are made once there is one. */
function makeStage() {
  const where = { ...site(), uNow: { value: 0 } };
  const needs = /* glsl */ `
    attribute vec4 top;        // how high it is, m; how that changes with x and z; how deep in a hollow it lies, 0..1
    attribute vec2 more;       // when something last dripped on it, s; how much of the beam gets there
    uniform float uNow;
    varying vec3 vAt;`, form = /* glsl */ `
      vec2 cell = ${CELL.toFixed(4)} * (vec2(float(gl_VertexID % ${N}), float(gl_VertexID / ${N})) - ${HALF.toFixed(1)});
      p = vec3(cell.x, top.x + dot(uSlope, cell), cell.y);
      n = normalize(vec3(-top.y - uSlope.x, 1., -top.z - uSlope.y));
      vCoat = vec4(more.y, top.w, exp(-max(0., uNow - more.x) / ${DRIES}.), top.x);
      vAt = p;`;
  const pair = sandMade(where, [needs, form], DRIPPED, 'vCoat.w < .0025'), mesh = new Group(), small = new BufferGeometry();
  small.setAttribute('top', new BufferAttribute(new Float32Array(12), 4)).setAttribute('more', new BufferAttribute(new Float32Array(6), 2)).setIndex([0, 1, 2]);
  for (const material of pair) mesh.add(Object.assign(new Mesh(small, material), { frustumCulled: false, matrixAutoUpdate: false }));
  mesh.visible = false;

  let geometry = null, top, more, index, faces, many = 0, castle = null;
  let row = 0, due = 0, beam = [0, 0, 0]; // of its lines the next to be lit, how many still have to, and by what light
  function begin() {
    geometry = new BufferGeometry();
    top = new BufferAttribute(new Float32Array(4 * N * N), 4).setUsage(DynamicDrawUsage);
    more = new BufferAttribute(new Float32Array(2 * N * N), 2).setUsage(DynamicDrawUsage);
    index = new BufferAttribute(new Uint16Array(6 * N * N), 1).setUsage(DynamicDrawUsage);
    faces = new Uint8Array(N * N);
    geometry.setAttribute('top', top).setAttribute('more', more).setIndex(index);
    for (const one of mesh.children) one.geometry = geometry;
  }
  const lines = (attribute, j0, j1) => { attribute.addUpdateRange(j0 * N * attribute.itemSize, (j1 - j0 + 1) * N * attribute.itemSize); attribute.needsUpdate = true; };

  /** Something about its height has changed there. */
  function change([i0, i1, j0, j1]) {
    const { high } = castle.towers, [a0, a1, b0, b1] = [Math.max(6, i0 - 6), Math.min(N - 7, i1 + 6), Math.max(6, j0 - 6), Math.min(N - 7, j1 + 6)], was = many;
    for (let j = b0; j <= b1; j++) for (let i = a0; i <= a1; i++) {
      const n = i + N * j, h = high[n], six = 6 * N, four = 4 * (N + 1), other = 4 * (N - 1);
      const about = (high[n - 6] + high[n + 6] + high[n - six] + high[n + six] + high[n - four] + high[n + four] + high[n - other] + high[n + other]) / 8;
      top.array[4 * n] = h;
      top.array[4 * n + 1] = (high[n + 1] - high[n - 1]) / (2 * CELL);
      top.array[4 * n + 2] = (high[n + N] - high[n - N]) / (2 * CELL);
      top.array[4 * n + 3] = Math.min(1, Math.max(0, (about - h) / 0.035));
      if (!faces[n] && (h || high[n + 1] || high[n + N] || high[n + N + 1])) {
        faces[n] = 1;
        index.array.set([n, n + N, n + 1, n + 1, n + N, n + N + 1], many);
        many += 6;
      }
    }
    lines(top, b0, b1);
    if (many > was) { index.addUpdateRange(was, many - was); index.needsUpdate = true; }
    geometry.setDrawRange(0, many);
    due = N;
  }

  /** How much of the beam gets to some lines of it, past its own towers. */
  function light(count) {
    const { towers: { high, box }, slope } = castle, [lx, ly, lz] = beam, low = Math.hypot(lx, lz) || 1, most = castle.most;
    if (!box) return;
    const rise = (ly - slope[0] * lx - slope[1] * lz) / low, [ax, az] = [lx / low, lz / low], i0 = Math.max(6, box[0] - 2), i1 = Math.min(N - 7, box[1] + 2), j0 = Math.max(6, box[2] - 2), j1 = Math.min(N - 7, box[3] + 2);
    if (row < j0 || row > j1) row = j0;
    const from = row, to = Math.min(j1, row + count - 1);
    for (let j = from; j <= to; j++) for (let i = i0; i <= i1; i++) {
      const y = high[i + N * j] + 0.002;
      let cover = -1;
      for (let d = 2; d < 130; d *= 1.28) {
        const line = y + rise * d * CELL, a = Math.round(i + ax * d), b = Math.round(j + az * d);
        if (line > most || a < 0 || b < 0 || a >= N || b >= N) break;
        cover = Math.max(cover, (high[a + N * b] - line) / (0.05 * d * CELL + 0.004));
      }
      more.array[2 * (i + N * j) + 1] = 0.5 - 0.5 * Math.sin(Math.min(1.57, Math.max(-1.57, 1.57 * cover)));
    }
    lines(more, from, to);
    row = to + 1;
    due = Math.min(due, j1 - j0 + 1) - count;
  }

  const stage = {
    mesh, where,
    get castle() { return castle; },
    /** From now on it shows that one. */
    show(one) {
      if (one === castle) return;
      castle = one;
      row = 0;
      if (!castle) { mesh.visible = false; return; }
      if (!geometry) begin();
      top.array.fill(0);
      for (let n = 0; n < N * N; n++) { more.array[2 * n] = -1e5; more.array[2 * n + 1] = 1; }
      faces.fill(0);
      many = 0;
      beam = [...shared.uLamp.value];
      if (castle.towers.box) { change(castle.towers.box); light(N); }
      top.clearUpdateRanges();        // all of it
      more.clearUpdateRanges();
      index.clearUpdateRanges();
      top.needsUpdate = more.needsUpdate = index.needsUpdate = true;
    },
    change,
    /** A drop has come to lie there, or a wave has gone over `all` of it. */
    wetten([i0, i1, j0, j1], all = false) {
      const [a, b, r] = [(i0 + i1) / 2, (j0 + j1) / 2, all ? N : 0.36 * (i1 - i0)];
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (Math.hypot(i - a, j - b) < r) more.array[2 * (i + N * j)] = hours.time;
      lines(more, j0, j1);
    },
    /** Before every picture. */
    look(you, seen) {
      if (!castle) return;
      const dx = castle.x - you.x, dz = castle.z - you.z, away = Math.hypot(dx, dz);
      mesh.visible = many > 0 && away < FAR && seen(dx, dz, 0.6 + castle.most / Math.max(0.13, shared.uLamp.value[1]), castle.base, 0.6); // and so far goes its shadow
      if (!mesh.visible) return;
      where.uAt.value = [dx, castle.base, dz];
      where.uSlope.value = castle.slope;
      where.uSunlit.value = castle.sunlit = sunlit(dx, castle.base + 0.1, dz);
      where.uNow.value = hours.time;
      const lamp = shared.uLamp.value;
      if (lamp.some((v, n) => Math.abs(v - beam[n]) > 0.004)) { beam = [...lamp]; due = N; }
      if (due > 0 && away < 14 && shared.uBeam.value > 0.0005) light(away < 4 ? 10 : 3);
    },
  };
  return stage;
}

/** The wet sand in your hand, and what falls out of it. */
function makeDrops() {
  const geometry = new InstancedBufferGeometry(), grid = [], faces = [], ROUND = 14, DOWN = 9;
  for (let j = 0; j <= DOWN; j++) for (let i = 0; i <= ROUND; i++) {
    const a = TAU * i / ROUND, b = Math.PI * j / DOWN;
    grid.push(Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a));
    const n = i + (ROUND + 1) * j;
    if (i < ROUND && j < DOWN) faces.push(n, n + 1, n + ROUND + 1, n + 1, n + ROUND + 2, n + ROUND + 1);
  }
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(grid), 3)).setIndex(faces);
  const slots = makeSlots(geometry, FALLING + 1, { place: 4, how: 2 }), where = site();
  const mesh = new Group().add(...sandMade(where, [/* glsl */ `
    attribute vec4 place;      // m from its middle; and how wide
    attribute vec2 how;        // how long it is drawn out; how lumpy, and in its own way
    varying vec3 vAt;`, /* glsl */ `
      float lumps = 1. + abs(how.y) * (.13 * cos(5. * position.y + 3. * position.x + 40. * how.y) + .1 * cos(7. * position.z - 4. * position.y + 70. * how.y));
      vAt = place.w * lumps * position * vec3(1., how.x, 1.);
      p = place.xyz + vAt;
      n = normalize(position / vec3(1., how.x, 1.));
      vCoat = vec4(1., 0., 1., 1.);`], DRIPPED,
  ).map((material) => Object.assign(new Mesh(geometry, material), { frustumCulled: false, matrixAutoUpdate: false })));
  geometry.instanceCount = 0;
  mesh.visible = false;
  return { mesh, where, geometry, slots };
}

class Castle {
  late = 0;                          // s, for which it should have stood in water long ago
  passed = 0; soaked = 0;            // s since water last did something to it, and s of rain
  deep = [-9, -9];                   // m, how deep the water has been since then at its middle and at its lower edge
  washed = false;                    // whether the sea has reached it
  sunlit = 1;

  constructor(x, z, towers = new Towers(), late = 0) {
    const [base, ...slope] = land.survey(x, z);
    Object.assign(this, { x, z, base, slope, towers, late });
  }

  get most() { return this.towers.most; }

  /** How far from its middle there is something of it, m. */
  get reach() {
    const { box } = this.towers;
    return box ? CELL * Math.max(HALF - box[0], box[1] - HALF, HALF - box[2], box[3] - HALF) : 0;
  }

  /** How high the beach is there, in the world. */
  ground(x, z) { return this.base + this.slope[0] * (x - this.x) + this.slope[1] * (z - this.z); }

  /** And at its lower edge. */
  get low() { return this.base - this.reach * Math.hypot(...this.slope); }
}

export function makeDrip(camera, hud, sound, digging) {
  const stages = Array.from({ length: MOST + 1 }, makeStage), drops = makeDrops(), mesh = new Group().add(drops.mesh, ...stages.map((stage) => stage.mesh));
  const spot = new Vector3(), falling = [];
  let castles = [], best = 0, built = false, changed = false, act = null, looks = null, will = null, wanted = null, dt = 0, last = hours.time, times = 0, taken = false, mourned = false;
  let bows = 0;                      // m, how far you shall bend forward
  let hand = null, chance = 0;       // { x, y, z, holds, shown }: where in the world it is, how much is left in it, how much of it you see

  try {
    const { all, high } = JSON.parse(localStorage.getItem(KEY)) ?? {};
    castles = (all ?? []).map(({ x, z, sand, late }) => new Castle(x, z, unpack(sand), late));
    best = high ?? 0;
    built = castles.length > 0 || best > 0;
  } catch { castles = []; }

  const stageOf = (castle) => stages.find((stage) => stage.castle === castle);
  /** The way from your eye through a place on the screen. */
  const through = ({ x, y }) => spot.set(x, y, 0.5).unproject(camera).sub(camera.position).normalize();
  /** Where that comes to the sand, or to what is built on it: { x, z, high }, in the world, or null. */
  function under(at, you, castle) {
    const way = through(at), from = camera.position;
    for (let far = 0.25; far < 4; far += 0.008) {
      const [x, y, z] = [from.x + far * way.x, from.y + far * way.y, from.z + far * way.z];
      const high = castle ? castle.ground(x + you.x, z + you.z) + castle.towers.at(x + you.x - castle.x, z + you.z - castle.z) : land.at(x, z)[0];
      if (y <= high) return { x: x + you.x, z: z + you.z, high };
    }
    return null;
  }
  /** And where it comes to a certain height. */
  function level(at, you, high) {
    const way = through(at), far = Math.min(3, (high - camera.position.y) / Math.min(-0.05, way.y));
    return { x: you.x + camera.position.x + far * way.x, z: you.z + camera.position.z + far * way.z };
  }
  /** The top of a tower, for whoever hits it a little below. */
  function top(castle, at) {
    let best = at, most = castle.towers.at(at.x - castle.x, at.z - castle.z) + 0.01;
    for (let n = 0; n < 36; n++) {
      const r = 0.009 * (1 + n % 3), a = TAU * n / 36, [x, z] = [at.x + r * Math.cos(a), at.z + r * Math.sin(a)], h = castle.towers.at(x - castle.x, z - castle.z);
      if (h > most) { most = h; best = { ...at, x, z, high: castle.ground(x, z) + h }; }
    }
    return best;
  }

  /** You build, until you get up, or press beside it. Tells whether you want to look about then. */
  function* build(you, there, castle) {
    if (!castle) {
      castle = new Castle(there.x, there.z);
      castles.unshift(castle);
      for (const old of castles.slice(MOST)) old.late = MELTS; // there are not more of them, so the oldest falls down
    }
    digging.level(castle.x, castle.z, ROOM);
    drip.at = castle;
    drip.busy = hud.writes = true;
    const { yaw } = you, turned = calm ? 0 : around(Math.atan2(you.x - castle.x, you.z - castle.z) - yaw);
    const off = Math.hypot(castle.x - you.x, castle.z - you.z) - you.lean;
    bows = calm ? 0 : Math.max(0, Math.min(BOW, off - NEAR));
    const look = tilting(you, 0.08 - Math.atan2(camera.position.y - castle.base, off - bows));
    const cursor = { x: 0, y: 0 }, say = (...lines) => hud.say(lines.map((text, n) => ({ text, y: 0.1 + 0.06 * n, size: 10 })), 7);
    let down = false, wipes = false, held = null, since = 0, fetch = 0, high = castle.most, highest = false, rests = 0, away = 0;
    if (++times === 1) say(hud.touch ? 'hold a finger on it    wet sand drips from your hand' : 'hold the button down    wet sand drips from your hand', hud.touch ? 'tap beside it when you are done' : document.pointerLockElement ? 'look up when you are done' : 'click beside it when you are done');
    else if (times === 2) say(hud.touch ? 'two fingers press it flat' : 'the other button presses it flat');
    else hud.hush();
    hand = { ...there, y: castle.ground(there.x, there.z) + castle.towers.at(there.x - castle.x, there.z - castle.z) + OVER, holds: 1, shown: 0 };
    yield* over(0.6, (s) => { look(s); you.yaw = yaw + s * turned; });

    for (;;) {
      dt = yield;
      away *= Math.exp(-1.5 * dt);
      for (const one of will.nib ?? []) {
        if (one.x !== undefined) Object.assign(cursor, { x: one.x, y: one.y + (hud.touch ? 2 * ABOVE / innerHeight : 0) });
        else if (one.dx !== undefined) {
          const x = cursor.x + 2 * one.dx / innerWidth, y = cursor.y - 2 * one.dy / innerHeight;
          Object.assign(cursor, { x: within(x, 0.9), y: within(y, 0.9) });
          away += Math.hypot(x - cursor.x, y - cursor.y); // beyond the edge of what you see
        }
        if ((one.down || one.wipes) && !down && !wipes) {
          const hit = under(cursor, you, castle), beside = (at) => !at || Math.hypot(at.x - castle.x, at.z - castle.z) > ROOM + BESIDE;
          if (one.x !== undefined && beside(hit) && beside(under(one, you, castle))) return true;
          held = hit && { ...top(castle, hit), start: null }; // and there it stays, however high it grows
        }
        ({ down = false, wipes = false } = one);
      }
      if (away > 0.7) return false;
      // where your hand is
      let goal = down || wipes ? held : under(cursor, you, castle);
      if (goal && (down || wipes)) {
        const now = level(cursor, you, held.high);
        held.start ??= now;
        goal = { x: held.x + now.x - held.start.x, z: held.z + now.z - held.start.z };
      }
      if (goal) {
        // not farther than you can reach, nor than there is room
        let dx = goal.x - castle.x, dz = goal.z - castle.z;
        const off = Math.max(1, Math.hypot(dx, dz) / ROOM);
        [dx, dz] = [castle.x + dx / off - you.x, castle.z + dz / off - you.z];
        const far = Math.hypot(dx, dz) || 1, to = within(far, REACH[1], REACH[0]) / far;
        goal = { x: you.x + to * dx, z: you.z + to * dz };
        const about = [[0, 0], [0.02, 0], [-0.02, 0], [0, 0.02], [0, -0.02]].map(([a, b]) => castle.towers.at(goal.x - castle.x + a, goal.z - castle.z + b));
        const height = castle.ground(goal.x, goal.z) + Math.max(...about) + (wipes ? 0.03 : OVER), ease = 1 - Math.exp(-(down ? 24 : 14) * dt);
        if (hand.shown < 0.02) Object.assign(hand, goal, { y: height });
        hand.x += (goal.x - hand.x) * ease;
        hand.z += (goal.z - hand.z) * ease;
        hand.y += (height - hand.y) * (1 - Math.exp(-7 * dt));
      }
      const shows = goal && fetch <= 0 && (down || wipes || !hud.touch) ? 1 : 0;
      hand.shown += (shows - hand.shown) * (1 - Math.exp(-16 * dt));

      if (down && fetch <= 0 && hand.shown > 0.6) {
        for (since += RATE * dt; since > 1; since--) {
          if (falling.length >= FALLING) continue;
          const own = (k) => scatter(chance * 1.31 + 7.7 * k), a = TAU * own(1), r = 0.0065 * Math.sqrt(-Math.log(0.002 + 0.997 * own(2)));
          chance++;
          falling.push({ castle, x: hand.x + r * Math.cos(a), y: hand.y - 0.012 - 0.03 * own(3), z: hand.z + r * Math.sin(a), v: 0.35 + 0.3 * own(4), r: between(DROP, own(5)) });
          hand.holds -= 1 / HANDFUL;
        }
        if (hand.holds <= 0) {       // and you dig it into the wet sand beside you
          fetch = FETCH;
          sound()?.dip();
        }
      }
      if (fetch > 0) { fetch -= dt; if (fetch <= 0) hand.holds = 1; }
      if (wipes) {
        const box = castle.towers.press(hand.x - castle.x, hand.z - castle.z, PALM, 1 - Math.exp(-3.2 * dt));
        if (box) { stageOf(castle)?.change(box); changed = true; }
      }

      // what there is to be said about it
      rests = down || wipes ? 0 : rests + dt;
      if (castle.most > high + 0.02 && castle.most > 0.15 && rests > 0.7 && !falling.length) {
        high = castle.most;
        highest ||= best > 0.2 && high > best + 0.005;
        best = Math.max(best, high);
        hud.say([{ text: `${Math.round(100 * high)} cm${highest ? '    your highest' : ''}`, y: 0.79, size: 10 }], 4);
      }
    }
  }

  /** You are done, and look up, if you would like to. It stays. */
  function leave(you, up) {
    const { at: castle } = drip;
    act = hand = null;
    bows = 0;
    drip.busy = hud.writes = false;
    drip.at = null;
    if (up) { const look = tilting(you, UP); looks = over(1.1, look); looks.next(); }
    if (!castle.towers.box && !falling.length) castles = castles.filter((one) => one !== castle);
    else {
      built = true;
      let until = 0;
      while (until < 1300 && tideAt(hours.tide + until) + 0.85 * RUN < castle.low) until += 5;
      const minutes = Math.round(until / 60);
      if (castle.most > 0.06) hud.say([{ text: until >= 1300 ? 'the sea does not come up here    the rain does' : minutes < 1 ? 'the sea is on its way' : `the sea will be here in about ${minutes} minute${minutes > 1 ? 's' : ''}`, y: 0.1, size: 10 }], 6);
    }
    drip.keep();
  }

  /** What water does to one of them. `passed`: s, on the clock of the tides; `rain`: 0..1. */
  function weather(castle, you, passed, rain) {
    const { towers, base, low, slope: [gx, gz] } = castle, dx = castle.x - you.x, dz = castle.z - you.z, away = Math.hypot(dx, dz);
    if (!towers.box) return;
    if (away > FAR) {                // nobody sees it: a sum will do
      if (tideAt(hours.tide) + 0.6 * RUN > low) castle.late += 0.35 * passed;
      castle.late = Math.min(MELTS, castle.late + RAINS * rain * passed);
      return;
    }
    const steep = Math.hypot(gx, gz) || 1e-6, foot = castle.reach, wets = [];
    [[0, base], [foot, low]].forEach(([down, ground], n) => {
      castle.deep[n] = Math.max(castle.deep[n], water.at(dx - down * gx / steep, dz - down * gz / steep, ground)[0] - ground);
    });
    castle.passed += passed;
    castle.soaked += RAINS * rain * passed;
    if (castle.late > 0) { castle.late -= SOAK; wets.push([1, 0, 0]); }
    if (castle.soaked > 0.15 * SOAK) { castle.soaked = 0; wets.push([0.15, 0, 0]); }
    if (castle.passed > SOAK) {
      const [middle, edge] = castle.deep.map((v) => v / DEEP), more = (edge - middle) / foot / steep;
      if (Math.max(middle, edge) > 0) for (let n = 0; n < Math.min(4, castle.passed / SOAK - 0.5); n++) wets.push([middle, -more * gx, -more * gz]);
      castle.passed = 0;
      castle.deep = [-9, -9];
      castle.washed ||= Math.max(middle, edge) > 0.3;
      if (castle.washed && away < 14 && castle !== drip.at && hud.quiet && !taken) { taken = true; hud.say([{ text: 'the sea has come for your castle', y: 0.7, size: 10 }], 5); }
    }
    const stage = stageOf(castle);
    for (const wet of wets) {
      const box = towers.soak(wet);
      if (!box) continue;
      stage?.change(box);
      if (Math.max(...wet) > 0.5) stage?.wetten(box, true);
      changed = true;
    }
    if (!wets.length || castle.most > 0.004 || castle === drip.at) return;
    castles = castles.filter((one) => one !== castle);
    if (castle.washed && !mourned && away < 14 && hud.quiet) { mourned = true; hud.say([{ text: 'and there is a beach again', y: 0.7, size: 10 }], 5); }
  }

  /** You begin with a castle, or go on with one, where you have pressed. Tells whether that is possible. */
  function begin(you, hit) {
    let [dx, dz] = [hit.x - you.x, hit.z - you.z];
    const far = Math.hypot(dx, dz) || 1, by = within(far, BEGINS[1], BEGINS[0]) / far;
    [dx, dz] = [by * dx, by * dz];
    if (water.at(dx, dz)[0] > land.at(dx, dz)[0] + 0.01 || land.rock(dx, dz)) return false;
    looks = null;
    drip.builds = true;
    act = build(you, { x: you.x + dx, z: you.z + dz }, castles.find((one) => Math.hypot(one.x - you.x, one.z - you.z) < REACH[1] && Math.hypot(one.x - you.x - dx, one.z - you.z - dz) < APART));
    act.next();
    return true;
  }

  const drip = {
    mesh, flat: null,
    busy: false,                     // you build one
    builds: false,                   // or have done so since you sat down
    at: null,                        // that one
    /** All there are, for whoever walks about here: [{ dx, dz, girth }]. */
    solid: [],
    /** Whether you have ever built one. */
    get built() { return built; },
    /** By night: where you put your lamp down, and what it shines at. */
    lamp: null,
    /** Where your hand is, from you. */
    hand: null,
    /** How far you bend over it, m. */
    bow: 0,

    /** Whether the sand is damp enough where you sit. */
    fits: (you) => !you.aloft && !land.rock(0, 0) && land.at(0, 0)[0] < DAMP,

    /** You press on something while you sit. Tells whether it was for this: not far away, and where you can reach there is no water. */
    press(you, at) {
      if (act) return true;
      if (!drip.fits(you)) return false;
      const hit = under(at, you, castles.find((one) => Math.hypot(one.x - you.x, one.z - you.z) < REACH[1]));
      if (hit && you.sat < 1) wanted = hit;       // as soon as you sit
      return Boolean(hit) && (you.sat < 1 || begin(you, hit));
    },

    /** Moves everything on. `sits`: whether you still do; `rain`: 0..1. After your own step. */
    step(you, wish, sits, passed, rain) {
      will = wish;
      dt = passed;
      if (act && !sits) leave(you, false);
      if (wanted && (!sits || you.sat === 1)) { if (sits) begin(you, wanted); wanted = null; }
      drip.builds &&= sits;
      const next = act?.next(dt);
      if (next?.done) leave(you, next.value);
      if (looks && (!sits || wish.turn || wish.tilt || looks.next(dt).done)) looks = null;
      for (const one of [...falling]) {
        const { castle } = one, x = one.x - castle.x, z = one.z - castle.z;
        one.v += FALL * dt;
        one.y -= one.v * dt;
        if (one.y > castle.ground(one.x, one.z) + castle.towers.at(x, z)) continue;
        falling.splice(falling.indexOf(one), 1);
        const box = castle.towers.drop(x, z, one.r), stage = stageOf(castle);
        stage?.wetten(box);
        stage?.change(box);
        changed = true;
        sound()?.drip(one.r / DROP[1], (one.x - you.x) * Math.cos(you.yaw) - (one.z - you.z) * Math.sin(you.yaw));
        shake(5, 1, 90);
      }
      drip.bow += (bows - drip.bow) * (1 - Math.exp(-4 * dt));
      const clock = hours.time - last;
      last = hours.time;
      for (const castle of [...castles]) weather(castle, you, Math.max(0, clock), rain);
      drip.solid = castles.map((castle) => ({ dx: castle.x - you.x, dz: castle.z - you.z, girth: 0.6 * castle.reach, reach: castle.reach })).filter(({ dx, dz }) => Math.hypot(dx, dz) < FAR);
      drip.lamp = drip.hand = null;
      if (!act) return;
      const { x, z, base } = drip.at, dx = x - you.x, dz = z - you.z, far = Math.hypot(dx, dz) || 1;
      drip.lamp = { from: [dx + 0.75 * dz / far - 0.3 * dx / far, base + 0.55, dz - 0.75 * dx / far - 0.3 * dz / far], onto: [dx, base + 0.08, dz] };
      if (hand.shown > 0.3) drip.hand = { x: hand.x - you.x, y: hand.y + 0.03, z: hand.z - you.z };
    },

    /** Somebody steps there, or digs. */
    tread(x, z, wide = 0.1) {
      for (const castle of castles) {
        if (Math.hypot(castle.x - x, castle.z - z) > castle.reach + 2 * wide) continue;
        const box = castle.towers.press(x - castle.x, z - castle.z, wide, 0.85);
        if (!box) continue;
        stageOf(castle)?.change(box);
        changed = true;
      }
    },

    /** Shows those that are near you. */
    gather(you) {
      const near = castles.filter(({ x, z }) => Math.hypot(x - you.x, z - you.z) < FAR), seen = view();
      for (const stage of stages) if (stage.castle && !near.includes(stage.castle)) stage.show(null);
      for (const castle of near) if (!stageOf(castle)) stages.find((stage) => !stage.castle)?.show(castle);
      for (const stage of stages) stage.look(you, seen);

      const { slots: { place, how }, where, geometry } = drops, castle = drip.at ?? falling[0]?.castle;
      let count = 0;
      if (castle) {
        const put = (x, y, z, size, long, own) => { place.setXYZW(count, x - castle.x, y - castle.base, z - castle.z, size); how.setXY(count++, long, own); }; // `own`: how lumpy, and in its own way
        if (hand?.shown > 0.02) put(hand.x, hand.y + 0.012, hand.z, hand.shown * (0.016 + 0.019 * Math.max(0, hand.holds) ** 0.5), 0.8, 1 + 0.02 * hand.holds);
        for (const { x, y, z, v, r } of falling) put(x, y, z, 0.62 * r, 1 + 0.25 * v, 0.4);
        where.uAt.value = [castle.x - you.x, castle.base, castle.z - you.z];
        where.uSlope.value = castle.slope;
        where.uSunlit.value = castle.sunlit;
        send(drops.slots, count);
      }
      geometry.instanceCount = count;
      drops.mesh.visible = count > 0;
    },

    /** Whether one stands over an offset from you. */
    covers: (x, z) => drip.solid.some(({ dx, dz, reach }) => Math.hypot(x - dx, z - dz) < reach + 0.03),

    /** Remembers them, if this browser does. */
    keep() {
      if (!changed) return;
      changed = false;
      try { localStorage.setItem(KEY, JSON.stringify({ all: castles.map(({ x, z, towers, late }) => ({ x, z, sand: pack(towers), late })), high: best })); } catch { /* they last until you leave */ }
    },
  };
  return drip;
}
