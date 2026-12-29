import { Euler, Quaternion, Vector3 } from 'three';
import { keep, pouch } from './buried.js';
import { inHand, mix, over, tilting } from './moves.js';
import { scatter, TAU } from './psi.js';
import { shake } from './shake.js';
import { flatness, fling, loft, shore } from './stone.js';
import { KINDS } from './strewn.js';
import { makeToy } from './toy.js';
import { calm } from './walker.js';
import { land } from './world.js';

// A stone in your hand, or a stick. You take it along until you throw it. Over the water a flat stone skips; for what
// becomes of a stick see toy.js.

// Where it is, seen from your eye: as you carry it, reach back, and let go of it; how it is turned as you carry it; how far
// you bend for that, m; where you look then, radians.
const FLAT = { palm: [0.2, -0.21, -0.46], behind: [0.6, -0.24, 0.12], letGo: [0.34, -0.3, -0.6], turned: [0.5, null, 0.12], down: 0.3, look: -0.07 };
const HIGH = { palm: [0.25, -0.27, -0.56], behind: [0.34, 0.12, 0.16], letGo: [0.18, 0.2, -0.75], turned: [0.35, 0.5, 1.05], down: 0, look: 0.02 };
const FACED = 17;                // m, how far off water may be to be thrown at
const LANE = 2.4, FAR = 60;      // m: whatever lives must be farther than that from its way
const ROOM = 17;                 // m, from where a stick comes down, to whoever would mind who fetches it
const LOFT = 0.68, SHORT = 8;    // radians, how high a stick is thrown; and m, no shorter than that
const SEEN = 0.0022;             // radians: it is drawn no smaller than that

const TIMES = ['', 'once', 'twice', ...['three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'].map((n) => `${n} times`)];
const WHY = { round: 'straight down    the flat ones skip', steep: 'straight down    go closer to the water', wobbly: 'straight down    it wobbled', wave: 'a wave took it', slow: 'straight down' };

/** `alive()`: where in the world something lives that it could hit, or `alive(true)`: that would mind who fetches it. */
export function makeSkimming(camera, hud, sound, strewn, rings, alive) {
  const hand = new Vector3(...inHand), palm = new Vector3(), behind = new Vector3(), letGo = new Vector3(), spot = new Vector3(), angles = new Euler(), held = new Quaternion();
  const flights = [];
  let thrown = 0, skipped = 0, mine = null; // what you hold

  /** The way to a place on the screen, as a yaw. */
  function wayTo(at) {
    spot.set(at.x, at.y, 0.5).unproject(camera).sub(camera.position);
    return Math.atan2(-spot.x, -spot.z);
  }

  const inTheWay = (you, way) => alive().some(({ x, y = 0, z }) => {
    const dx = x - you.x, dz = z - you.z, along = -dx * Math.sin(way) - dz * Math.cos(way);
    return along > 0 && along < FAR && Math.abs(dx * Math.cos(way) - dz * Math.sin(way)) < LANE && y < you.eye + 1;
  });

  /** How far off the sand is that you see at a place on the screen, m, if a stick can be thrown so far. */
  function reach(at, most) {
    spot.set(at.x, at.y, 0.5).unproject(camera).sub(camera.position);
    return spot.y < 0 ? Math.min(most, Math.max(SHORT, camera.position.y * Math.hypot(spot.x, spot.z) / -spot.y)) : most;
  }

  /** Back, and out with it. Tells whether you did. */
  function* hurl(you, mesh, thing, at) {
    const way = wayTo(at), { size, thick, shape } = thing, { flies: [most], tosses } = KINDS[shape], { down, look } = tosses ? HIGH : FLAT;
    const far = tosses && reach(at, most ** 2 / 9), falls = { x: you.x - far * Math.sin(way), z: you.z - far * Math.cos(way) };
    if (tosses ? alive(true).some(({ x, z }) => Math.hypot(x - falls.x, z - falls.z) < ROOM) : inTheWay(you, way)) {
      hud.say([{ text: 'not that way    somebody lives there', y: 0.7, size: 10 }], 4);
      return false;
    }
    hud.hush();
    skim.throws = true;
    const lookOut = tilting(you, look), low = (s) => { if (!calm && down) { you.kneel = down * s; you.lean = 0.12 * s; } };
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
    const { x, y, z } = mesh.position, chance = 0.95 + 0.1 * scatter(++thrown + 7.7);
    if (tosses) {                // so fast that it comes down there
      const speed = chance * Math.sqrt(9.81 * far * far / (2 * Math.cos(LOFT) ** 2 * (far * Math.tan(LOFT) + y - land.at(falls.x - you.x, falls.z - you.z)[0])));
      const toy = skim.toy = Object.assign(makeToy(mesh, thing, way, strewn), { falls });
      flights.push({ mesh, thing, toy, stone: fling({ x: you.x + x, y, z: you.z + z, way, up: LOFT, speed, flat: 0, seed: 13 * thrown }) });
    } else {
      const speed = most * chance / size ** 0.25, up = Math.max(loft(way, speed, y), you.pitch > 0.25 ? you.pitch : -1); // who looks up, throws it up
      flights.push({ mesh, thing, small: 1.1 * size, turned: 0, stone: fling({ x: you.x + x, y, z: you.z + z, way, up, speed, flat: flatness(thick), seed: 13 * thrown }) });
      skipped++;
    }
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
    holds: false,                // your right hand is for a stone, or a stick
    toy: null,                   // the stick that you threw last: see toy.js
    throws: false,               // and you are about to let go of it: you stand still
    hand: null,                  // where that hand is, from where you stand, as long as there is one in it
    noises: [],                  // where one has just come down, since the last frame

    get flies() { return flights.length > 0; },
    /** What is in that hand, as a thing. */
    get what() { return mine?.thing ?? null; },
    /** Where the stone is that you have just thrown. */
    get flying() { return flights.findLast(({ toy, dropped }) => !toy && !dropped)?.stone ?? null; },
    /** How far to either side you see, m, of what is a metre away. */
    get wide() { return Math.tan(camera.fov * TAU / 720) * camera.aspect; },

    /** Whether you face water that is near enough. */
    faced: (you) => shore(you.yaw) < FACED,

    /** What to do with it, for whoever does not know yet. */
    hint(you, { shape }) {
      const { tosses } = KINDS[shape];
      if (tosses ? thrown > skipped + 1 : skipped > 1 || pouch.best > 3) return '';
      return `${tosses || skim.faced(you) ? '' : 'take it to the water    '}${hud.touch ? 'tap' : 'click'} to throw it`;
    },

    /**
     * You take it along until `asked()` tells where on the screen it is to go, or null: then you let it fall. Until then
     * that gives undefined.
     */
    *bear(you, mesh, thing, asked) {
      const { tosses } = KINDS[thing.shape], { turned: [x, y = null, z], ...way } = tosses ? HIGH : FLAT;
      const large = mesh.scale.x, small = (tosses ? 0.85 : 1.15) * thing.size, turn = y ?? mesh.rotation.y, begun = mesh.position.clone(), lay = mesh.quaternion.clone();
      let told = tosses, wish;
      palm.set(...way.palm);
      behind.set(...way.behind);
      letGo.set(...way.letGo);
      skim.holds = true;
      mine = Object.assign(mesh, { thing });
      for (let s = 0, passed = 0; ;) {
        const dt = yield, at = asked();
        if (at !== undefined) wish = at;
        passed += dt;
        s = Math.min(1, s + dt / 0.4);
        const e = s * s * (3 - 2 * s), [sway, bob] = you.bob;
        palm.x = Math.min(way.palm[0], -0.72 * skim.wide * way.palm[2]); // on a tall screen, nearer
        mesh.position.lerpVectors(begun, palm, e);
        mesh.position.x -= 0.5 * e * sway;                       // it lags behind your steps a little
        mesh.position.y -= 0.5 * e * bob + 0.004 * e * Math.cos(1.3 * passed);
        mesh.scale.setScalar(mix(large, small, e));
        mesh.quaternion.slerpQuaternions(lay, held.setFromEuler(angles.set(x, turn + (tosses ? 0.06 : 0.3) * Math.sin(0.7 * passed), z)), e);
        if (!told && s === 1 && !skipped && hud.quiet && skim.faced(you)) {
          hud.say([{ text: skim.hint(you, thing), y: 0.7, size: 10 }], 6);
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
      const { x: dx, y: high, z: dz } = mesh.position, falls = { x: you.x + dx, z: you.z + dz }, flight = { mesh, thing, small, turned: 0, dropped: true, stone: fling({ ...falls, y: high, way: you.yaw, up: 0, speed: 0.6, flat: 0 }) };
      if (tosses) flight.toy = skim.toy = Object.assign(makeToy(mesh, thing, you.yaw, strewn), { falls, dull: true }); // you do not want it any more
      flights.push(flight);
    },

    /** Moves on what flies. `solid`: what stands in the way, as offsets from you. */
    step(you, solid, dt, t) {
      skim.noises = [];
      skim.hand = null;
      if (mine) skim.hand = camera.localToWorld(spot.copy(mine.position)).clone();
      for (let n = flights.length - 1; n >= 0; n--) {
        const flight = flights[n], { mesh, stone, thing, small, dropped, toy } = flight;
        for (const { kind, x, z, force } of stone.step(dt, you, solid)) {
          const dx = x - you.x, dz = z - you.z, there = { dx, dz, away: Math.hypot(dx, dz), force, hard: kind === 'knock' };
          if (kind === 'touch' || kind === 'sink') rings.touch(x, z, t, force * thing.size ** 0.5);
          if (kind === 'touch') sound()?.skip(there, you);
          else if (kind === 'sink') sound()?.plop(there, you, 0.6 + 0.5 * thing.size * force);
          else sound()?.thud(there, you);
          skim.noises.push({ x, z });
        }
        if (toy) {
          toy.fly(dt, stone.x, stone.y, stone.z, you);
          if (stone.over) { flights.splice(n, 1); toy.land(stone.lies); }
          continue;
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
      skim.toy?.step(you, dt, t);
    },
  };
  return skim;
}
