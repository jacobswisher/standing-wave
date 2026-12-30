import { makeFeathers } from './feathers.js';
import { wooded } from './forest.js';
import { hours } from './hours.js';
import { coastal, shareOf } from './isle.js';
import { placesNear } from './places.js';
import { re, scatter, TAU } from './psi.js';
import { HOLE, PRICKS } from './traces.js';
import { water } from './water.js';
import { weather } from './weather.js';
import { land, shared, sunlit, view } from './world.js';

// Ghost crabs. Each lives in a hole of its own, above the line where the highest waves end. It sees you from far off and
// is gone before you are there. But whoever keeps still is a rock to it: first two eyes come up, then the rest.

const CELL = 5, SHARE = 0.4;     // m; how many of these squares have a hole in them
const LOW = 0.36, HIGH = 1.5;    // m above the still sea, where they dig
const REACH = 26, MANY = 14;     // m, from how far off there is something to see; crabs at a time
const TRACKS = 8;                // m, from where on you can make out their tracks
const ROAM = 2.6;                // m, how far one goes from its hole
const DOWN = 0.055;              // m, how far down it sits

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const around = (a) => ((a % TAU) + 1.5 * TAU) % TAU - TAU / 2;
const ease = (now, to, rate, dt) => now + (to - now) * (1 - Math.exp(-rate * dt));

/** The hole in a square of the lattice, if there is one, with what its crab has written in the sand around it. */
function dig(i, j) {
  const draw = (n) => scatter(i * 5.77 + j * 11.93 + n * 3.31 + 71);
  if (draw(0) > SHARE) return null;
  const x = CELL * (i + 0.15 + 0.7 * draw(1)), z = CELL * (j + 0.15 + 0.7 * draw(2)), [h, gx, gz] = land.survey(x, z);
  if (h < LOW || h > HIGH || Math.hypot(gx, gz) > 0.3 || Math.max(coastal(x, z), shareOf('marsh', x, z)) < draw(18) || wooded(x, z, 1) || placesNear(x, z, 9).length) return null;
  const down = Math.atan2(-gz, -gx), way = down + 1.6 * (draw(3) - 0.5), size = 0.85 + 0.45 * draw(4);
  const tracks = [];
  for (let k = 0; k < 3; k++) {    // ways that it takes, most of them towards the sea
    const from = way + 0.6 * TAU * (draw(5 + k) - 0.5) * (k ? 1 : 0.2), bend = 0.9 * (draw(9 + k) - 0.5), long = 0.7 + 1.9 * draw(13 + k);
    for (let far = 0.16; far < long; far += 0.085) {
      const a = from + bend * far;
      tracks.push({ x: x + far * Math.cos(a), z: z + far * Math.sin(a), way: [Math.cos(a + bend * far), Math.sin(a + bend * far)], deep: 0.0032 * (1 - 0.7 * far / long), size: 0.8 * size, kind: PRICKS, side: 1 });
    }
  }
  return { key: `${i},${j}`, x, z, way, size, own: draw(17), mouth: { x, z, way: [Math.cos(way), Math.sin(way)], deep: 0.09, size, kind: HOLE, side: 1 }, tracks };
}

export function makeCrabs() {
  const herd = makeFeathers('crab', MANY), squares = new Map();
  let holes = [], from = [Infinity, 0], you, others = null, now = 0, dice = 0;
  const chance = () => scatter(dice++ * 1.618 + 5.1);

  /** Lists the holes around you, the nearest first. Whoever lives there comes and goes with them. */
  function look() {
    from = [you.x, you.z];
    const n = Math.ceil(REACH / CELL) + 1, ci = Math.floor(you.x / CELL), cj = Math.floor(you.z / CELL), were = new Map(holes.map((hole) => [hole.key, hole.crab]));
    holes = [];
    for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) {
      const key = i * 1e6 + j;
      if (!squares.has(key)) squares.set(key, dig(i, j));
      const hole = squares.get(key), away = hole && Math.hypot(hole.x - you.x, hole.z - you.z);
      if (hole && away < REACH + 2 && !land.rock(hole.x - you.x, hole.z - you.z)) holes.push({ ...hole, away });
    }
    holes.sort((a, b) => a.away - b.away).length = Math.min(holes.length, MANY);
    for (const hole of holes) hole.crab = were.get(hole.key) ?? settle(hole);
    if (squares.size > 20000) squares.clear();
  }

  /** One that you have not met yet: up and about if you are far enough away. */
  const settle = ({ x, z, way, own, away }) => ({
    x, z, way: way + TAU / 4, own, mode: 'down', up: 0, speed: 0, course: way, side: 1, phase: TAU * own, reach: 0, feed: TAU / 4, eats: false,
    to: null, until: away > 14 ? now + 3 * chance() : now + 4 + 9 * chance(), sun: 1, seen: 0,
  });

  /** How near it lets you come, m. */
  const shy = ({ own }) => (you.pace > 0.3 ? 5 + 0.9 * you.pace : 4.4) * (1 - 0.74 * you.quiet) * (0.85 + 0.3 * own);

  /** Somewhere it could go to from where it is: near its hole, on dry sand, not towards you nor another crab. */
  function wander(hole) {
    const { crab } = hole, least = 1.2 * shy(crab);
    for (let k = 0; k < 6; k++) {
      const a = hole.way + TAU * (chance() - 0.5) * (k < 3 ? 0.6 : 1), r = 0.25 + (ROAM - 0.25) * chance(), x = hole.x + r * Math.cos(a), z = hole.z + r * Math.sin(a), dx = x - you.x, dz = z - you.z;
      const ground = land.at(dx, dz)[0];
      if (Math.hypot(dx, dz) < least || ground < shared.uTide.value + 0.2 || land.rock(dx, dz) || holes.some(({ crab: other }) => other !== crab && Math.hypot(other.x - x, other.z - z) < 0.35)) continue;
      return { x, z };
    }
    return null;
  }

  /** Runs sideways towards a point. Tells how far it still is. */
  function run(crab, { x, z }, most, dt) {
    const dx = x - crab.x, dz = z - crab.z, left = Math.hypot(dx, dz);
    if (left > 0.02) crab.course = Math.atan2(dz, dx);
    // whichever of its sides needs less turning goes first
    const turn = (side) => around(crab.course - side * TAU / 4 - crab.way);
    if (crab.speed < 0.2) crab.side = Math.abs(turn(1)) < Math.abs(turn(-1)) ? 1 : -1;
    crab.way += turn(crab.side) * (1 - Math.exp(-13 * dt));
    crab.speed = ease(crab.speed, Math.min(most, 9 * left), 16, dt);
    const step = Math.min(left, crab.speed * dt);
    crab.x += step * Math.cos(crab.course);
    crab.z += step * Math.sin(crab.course);
    return left - step;
  }

  function act(hole, dt) {
    const { crab } = hole, away = Math.hypot(crab.x - you.x, crab.z - you.z), near = shy(crab), afraid = away < near || weather.rain > 0.35 || (others && Math.hypot(crab.x - others.x, crab.z - others.z) < 2 + 0.6 * others.speed);
    const lively = 0.45 + 0.55 * Math.max(hours.night, 1 - shared.uHour.value[0]); // they do not like the heat of the day
    let up = 0;
    crab.eats = false;
    if (crab.mode === 'down') {
      Object.assign(crab, { x: hole.x, z: hole.z, speed: 0 });
      if (afraid) crab.until = Math.max(crab.until, now + 1.5 + 3 * crab.own);
      else if (now > crab.until) Object.assign(crab, { mode: 'peeks', until: now + 1.6 + 3 * chance() });
    } else if (crab.mode === 'peeks') { // two eyes and two claws over the edge
      up = 0.52;
      if (afraid) Object.assign(crab, { mode: 'down', until: now + 3 + 5 * chance() });
      else if (now > crab.until) Object.assign(crab, { mode: 'out', to: wander(hole), until: now + (30 + 60 * chance()) * lively, rests: 0 });
    } else if (crab.mode === 'home' || afraid || now > crab.until) {
      up = 1;
      if (crab.mode !== 'home') { crab.mode = 'home'; if (away < 9) crabs.calls.push({ kind: 'scuttle', dx: crab.x - you.x, dz: crab.z - you.z, away }); }
      if (run(crab, hole, afraid ? 2.3 : 0.8, dt) < 0.02) Object.assign(crab, { mode: 'down', until: now + (5 + 14 * chance()) / lively });
    } else {
      up = 1;
      if (crab.to) {
        if (run(crab, crab.to, 0.7 + 0.8 * crab.own, dt) < 0.02) Object.assign(crab, { to: null, rests: now + 1.5 + 6 * chance() });
      } else {
        crab.speed = ease(crab.speed, 0, 18, dt);
        crab.eats = Math.cos(0.8 * now + TAU * crab.own) > -0.5;
        if (now > crab.rests) {
          crab.to = wander(hole);
          crab.rests = now + 2;
          if (crab.to && away < 6) crabs.calls.push({ kind: 'scuttle', dx: crab.x - you.x, dz: crab.z - you.z, away });
        }
      }
    }
    crab.up = up > crab.up ? Math.min(up, crab.up + 2.2 * dt) : Math.max(up, crab.up - 6 * dt);
    crab.reach = ease(crab.reach, crab.speed > 0.03 ? 0.011 + 0.012 * Math.min(1, crab.speed / 1.4) : 0, 20, dt);
    crab.phase += crab.side * TAU / 4 * crab.speed * dt / Math.max(0.011, crab.reach) / hole.size; // so that the feet on the ground stay where they are
    // the claws bring food to its mouth, and rest between two mouthfuls
    crab.feed = crab.eats ? crab.feed + TAU * 1.3 * dt : ease(crab.feed % TAU, TAU / 4, 8, dt);
  }

  /** Hands one to what draws it. */
  function show(hole, seen) {
    const { crab, size } = hole, dx = crab.x - you.x, dz = crab.z - you.z, away = Math.hypot(dx, dz, Math.max(0, shared.uEye.value[1] - you.eye));
    if (crab.up < 0.02 || away > REACH || !seen(dx, dz, 0.3)) return;
    const [h, gx, gz] = land.at(dx, dz), c = Math.cos(crab.way), s = Math.sin(crab.way), grown = size * Math.sin(TAU / 4 * Math.min(1, (REACH - away) / 5)) ** 2;
    if (!(crab.seen > now)) { crab.sun = sunlit(dx, h + 0.05, dz); crab.seen = now + 0.5 + 0.3 * chance(); }
    const wet = water.at(dx, dz, h)[0] > h;
    herd.put({
      rest: true, at: [dx, h - re(DOWN * (1 - crab.up), 0) + re(0.0015, 2.1 * now + TAU * crab.own), dz], size: grown, way: crab.way,
      pitch: Math.atan(gx * c + gz * s), roll: -Math.atan(gz * c - gx * s) + 0.5 * (1 - crab.up) * crab.side,
      phase: crab.phase, swing: crab.reach, hold: crab.feed, sun: crab.sun,
      fall: wet ? undefined : [h - gx * dx - gz * dz, gx, gz, clamp(1.6 * crab.up - 0.4, 0, 1)], level: shared.uTide.value,
    });
  }

  const crabs = {
    mesh: herd.mesh, shadow: herd.darkness,
    calls: [],                   // since the last frame: [{ kind, dx, dz, away }]
    get holes() { return holes; },
    /** What there is of them in the sand, for traces.js. */
    get prints() { return holes.flatMap(({ mouth, tracks, away }) => (away < TRACKS ? [mouth, ...tracks] : [mouth])); },
    /** The nearest that is about, or null. */
    get out() {
      const about = holes.filter(({ crab }) => crab.mode === 'out').map(({ crab }) => ({ dx: crab.x - you.x, dz: crab.z - you.z, away: Math.hypot(crab.x - you.x, crab.z - you.z) }));
      return about.sort((a, b) => a.away - b.away)[0] ?? null;
    },

    /** `runs`: a dog that is about, { x, z, speed }, or null. */
    step(walker, t, dt, runs = null) {
      [you, others, now] = [walker, runs, t];
      crabs.calls = [];
      if (Math.hypot(you.x - from[0], you.z - from[1]) > 1.5) look();
      const seen = view();
      herd.clear();
      for (const hole of holes) {
        act(hole, dt);
        show(hole, seen);
      }
      herd.done();
    },
  };
  return crabs;
}
