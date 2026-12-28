import { Vector3 } from 'three';
import { keep, pouch } from './buried.js';
import { inHand, mix, over, tilting } from './moves.js';
import { scatter, TAU } from './psi.js';
import { shake } from './shake.js';
import { flatness, fling, loft, shore } from './stone.js';
import { KINDS } from './strewn.js';
import { calm } from './walker.js';

// A stone in your hand. You take it along until you throw it, and over the water a flat one skips.

const PALM = [0.2, -0.21, -0.46], BEHIND = [0.6, -0.24, 0.12], LET_GO = [0.34, -0.3, -0.6]; // where it is, seen from your eye
const FACED = 17;                // m, how far off water may be to be thrown at
const LANE = 2.4, FAR = 60;      // m: whatever lives must be farther than that from its way
const DOWN = 0.3;                // m, how far you bend for it
const SEEN = 0.0022;             // radians: it is drawn no smaller than that

const TIMES = ['', 'once', 'twice', ...['three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'].map((n) => `${n} times`)];
const WHY = { round: 'straight down    the flat ones skip', steep: 'straight down    go closer to the water', wobbly: 'straight down    it wobbled', wave: 'a wave took it', slow: 'straight down' };

/** `alive()`: where in the world something lives that it could hit. */
export function makeSkimming(camera, hud, sound, strewn, rings, alive) {
  const hand = new Vector3(...inHand), palm = new Vector3(...PALM), behind = new Vector3(...BEHIND), letGo = new Vector3(...LET_GO), spot = new Vector3();
  const flights = [];
  let thrown = 0, mine = null;   // what you hold

  /** The way to a place on the screen, as a yaw. */
  function wayTo(at) {
    spot.set(at.x, at.y, 0.5).unproject(camera).sub(camera.position);
    return Math.atan2(-spot.x, -spot.z);
  }

  const inTheWay = (you, way) => alive().some(({ x, y = 0, z }) => {
    const dx = x - you.x, dz = z - you.z, along = -dx * Math.sin(way) - dz * Math.cos(way);
    return along > 0 && along < FAR && Math.abs(dx * Math.cos(way) - dz * Math.sin(way)) < LANE && y < you.eye + 1;
  });

  /** Back, down, and out with it. Tells whether you did. */
  function* hurl(you, mesh, thing, at) {
    const way = wayTo(at), { size, thick, shape } = thing;
    if (inTheWay(you, way)) {
      hud.say([{ text: 'not that way    somebody lives there', y: 0.7, size: 10 }], 4);
      return false;
    }
    hud.hush();
    skim.throws = true;
    const lookOut = tilting(you, -0.07), low = (s) => { if (!calm) { you.kneel = DOWN * s; you.lean = 0.12 * s; } };
    yield* over(0.32, (s) => {
      low(s);
      lookOut(s);
      mesh.position.lerpVectors(palm, behind, s);
    });
    sound()?.whoosh();
    for (let s = 0; s < 1;) {
      s = Math.min(1, s + (yield) / 0.11);
      mesh.position.lerpVectors(behind, letGo, s * s);
    }
    camera.parent.attach(mesh);
    mine = null;
    skim.throws = false;
    const speed = KINDS[shape].flies[0] * (0.95 + 0.1 * scatter(++thrown + 7.7)) / size ** 0.25, { x, y, z } = mesh.position;
    const up = Math.max(loft(way, speed, y), you.pitch > 0.25 ? you.pitch : -1); // who looks up, throws it up
    flights.push({ mesh, thing, small: 1.1 * size, turned: 0, stone: fling({ x: you.x + x, y, z: you.z + z, way, up, speed, flat: flatness(thick), seed: 13 * thrown }) });
    shake(34);
    yield* over(0.4, (s) => low(1 - s));
    skim.holds = false;
    return true;
  }

  /** What became of it. */
  function tell(you, { touches, lies, why }) {
    const best = touches > pouch.best, times = TIMES[touches] ?? `${touches} times`;
    if (best) { pouch.best = touches; keep(you); }
    if (touches) hud.say([{ text: times, y: 0.76, size: 17 }, { text: lies ? 'and ashore' : best && touches > 2 ? 'none of yours has come so far before' : why === 'wave' ? WHY.wave : '', y: 0.84, size: 10 }], 5);
    else if (!lies) hud.say([{ text: WHY[why], y: 0.79, size: 10 }], 4);
  }

  const skim = {
    holds: false,                // your right hand is for a stone
    throws: false,               // and you are about to let go of it: you stand still
    hand: null,                  // where that hand is, from where you stand, as long as there is one in it
    noises: [],                  // where one has just come down, since the last frame

    get flies() { return flights.length > 0; },
    /** How far to either side you see, m, of what is a metre away. */
    get wide() { return Math.tan(camera.fov * TAU / 720) * camera.aspect; },

    /** Whether you face water that is near enough. */
    faced: (you) => shore(you.yaw) < FACED,

    /** What to do with it, for whoever does not know yet. */
    hint: (you) => (thrown > 1 || pouch.best > 3 ? '' : `${skim.faced(you) ? '' : 'take it to the water    '}${hud.touch ? 'tap' : 'click'} to throw it`),

    /**
     * You take it along until `asked()` tells where on the screen it is to go, or null: then you let it fall. Until then
     * that gives undefined.
     */
    *bear(you, mesh, thing, asked) {
      const large = mesh.scale.x, small = 1.15 * thing.size, { x, y, z } = mesh.rotation, begun = mesh.position.clone();
      let told = false, wish;
      skim.holds = true;
      mine = mesh;
      for (let s = 0, passed = 0; ;) {
        const dt = yield, at = asked();
        if (at !== undefined) wish = at;
        passed += dt;
        s = Math.min(1, s + dt / 0.4);
        const e = s * s * (3 - 2 * s), [sway, bob] = you.bob;
        palm.x = Math.min(PALM[0], -0.72 * skim.wide * PALM[2]); // on a tall screen, nearer
        mesh.position.lerpVectors(begun, palm, e);
        mesh.position.x -= 0.5 * e * sway;                       // it lags behind your steps a little
        mesh.position.y -= 0.5 * e * bob + 0.004 * e * Math.cos(1.3 * passed);
        mesh.scale.setScalar(mix(large, small, e));
        mesh.rotation.set(mix(x, 0.5, e), y + 0.3 * e * Math.sin(0.7 * passed), mix(z, 0.12, e));
        if (!told && s === 1 && !thrown && hud.quiet && skim.faced(you)) {
          hud.say([{ text: skim.hint(you), y: 0.7, size: 10 }], 6);
          told = true;
        }
        if (wish === null) break;
        if (!wish || s < 1) continue;
        if (yield* hurl(you, mesh, thing, wish)) return;
        wish = undefined;
      }
      skim.holds = false;
      mine = null;
      camera.parent.attach(mesh);
      const { x: dx, y: high, z: dz } = mesh.position;
      flights.push({ mesh, thing, small, turned: 0, dropped: true, stone: fling({ x: you.x + dx, y: high, z: you.z + dz, way: you.yaw, up: 0, speed: 0.6, flat: 0 }) });
    },

    /** Moves on what flies. `solid`: what stands in the way, as offsets from you. */
    step(you, solid, dt, t) {
      skim.noises = [];
      skim.hand = null;
      if (mine) skim.hand = camera.localToWorld(spot.copy(mine.position)).clone();
      for (let n = flights.length - 1; n >= 0; n--) {
        const flight = flights[n], { mesh, stone, thing, small, dropped } = flight;
        for (const { kind, x, z, force } of stone.step(dt, you, solid)) {
          const dx = x - you.x, dz = z - you.z, there = { dx, dz, away: Math.hypot(dx, dz), force, hard: kind === 'knock' };
          if (kind === 'touch' || kind === 'sink') rings.touch(x, z, t, force * thing.size ** 0.5);
          if (kind === 'touch') sound()?.skip(there, you);
          else if (kind === 'sink') sound()?.plop(there, you, 0.6 + 0.5 * thing.size * force);
          else sound()?.thud(there, you);
          skim.noises.push({ x, z });
        }
        const dx = stone.x - you.x, dz = stone.z - you.z, far = Math.hypot(dx, dz);
        flight.turned += 23 * dt;
        mesh.position.set(dx, stone.y, dz);
        mesh.rotation.set(0.3, flight.turned % TAU, 0, 'XYZ');
        mesh.scale.setScalar(Math.max(small, SEEN * far / mesh.reach));
        if (!stone.over) continue;
        flights.splice(n, 1);
        mesh.removeFromParent();
        mesh.geometry.dispose();
        if (stone.lies) strewn.put(thing, stone.x, stone.z);
        if (!dropped) tell(you, stone);
      }
    },
  };
  return skim;
}
