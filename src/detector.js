import { Group, Vector3 } from 'three';
import { listen } from './buried.js';
import { cast } from './metal.js';
import { water } from './water.js';
import { weather } from './weather.js';
import { WADES } from './walker.js';
import { land, shared } from './world.js';

// The metal detector in your right hand. Walking, you sweep it in time with your steps. Standing
// still, you hold the coil wherever you look, to find where the sand sings loudest.

const NEAR = 0.7, FAR = 2.1;   // m from your feet to the coil
const SWEEP = 0.42;            // radians to either side
const COIL = 0.138;            // m, its radius
const HOVER = 0.035;           // m, how high it is held over the sand
const SCREEN = [0.047, 0.0295]; // m, half the size of its display

// Ways to hold it: how far the coil points to the right (radians), how far out it is, how much
// it is lifted, and where the hand is (to the right, below the eye, behind).
const SEARCH = { aside: 0, reach: FAR, lift: 0, hand: [0.24, 0.7, -0.3] };
const CARRY = { aside: 0.62, reach: 1.35, lift: 0.5, hand: [0.36, 0.74, 0.05] }; // running, or on boards
const DRY = { aside: 0.55, reach: 1.45, lift: 0.5, hand: [0.4, 0.6, -0.26] };    // over water that is too deep to search
const REST = { aside: 0.55, reach: 1.75, lift: 0, hand: [0.85, 0.9, 0.25] };     // digging
const ASIDE = { aside: 0.6, reach: 1.75, lift: 0, hand: [0.34, 0.72, -0.16] };   // out of the way of something you see
const OTHER = { aside: -0.5, reach: 1.35, lift: 0.5, hand: [-0.36, 0.74, 0.05] }; // in your left hand, a stone in the right
const AWAY = { aside: 0.9, reach: 0.9, lift: -0.5, hand: [0.5, 1.9, 0.5] };
const LAID = { aside: 0.5, reach: 1.5, lift: 0, hand: [0.56, 0.9, -0.02], laid: 1 }; // beside you in the sand, while you sit
const PUSHED = { aside: 1.3, reach: 1.3, lift: 0, hand: [0.8, 0.9, -0.12], laid: 1 }; // and out of the way of what you build there
const LIES = 0.075;            // m, how high the grip is over the sand then
const PALM = [0.088, 0.06, 0], CUFF = [0.35, 0.12, 0]; // m, on the grip: where your hand is, and where your elbow rests

const SILENCE = { x: 0, y: 0, level: 0, under: 0, id: 0, deep: 0 };

export function makeDetector() {
  const [coil, rod, grip, pod] = ['coil', 'rod', 'grip', 'pod'].map((name) => cast(name));
  const along = new Vector3(), up = new Vector3(), foot = new Vector3(), hand = new Vector3(), palm = Object.assign(new Vector3(), { elbow: new Vector3() });
  const pose = { ...structuredClone(AWAY), laid: 0, dry: 0 }, lamp = { from: new Vector3(), onto: new Vector3() };
  let swing = 0, x = 0, z = -FAR; // the coil, from where you stand

  const detector = {
    mesh: new Group().add(coil, rod, grip, pod),
    out: true,            // whether you want it out
    steady: false,        // held to the sand, so that you can dig where it is
    at: { x: 0, z: 0 },   // the coil, in the world
    side: 0,              // how far to your right it is, −1..1
    reading: SILENCE,
    hands: [null, null],  // where yours are, the left and the right, from where you stand, while they hold it

    /**
     * Moves it with you, or lays it down while you dig, or `sit`, or out of the `way` of something, or into your `other`
     * hand: that tells how far to the side you see, m, of what is a metre away. Or puts it `away`. `builds`: whether you do so while you sit.
     */
    step(you, wish, { busy, sits, builds, way, other, away, clear }, dt, t) {
      const goal = !detector.out || away || (sits && you.aloft) ? AWAY : sits ? (builds ? PUSHED : LAID) : other ? OTHER : busy ? REST : you.aloft || (wish.run && you.pace > 1 && you.awash < WADES) ? CARRY : you.awash > WADES ? DRY : way ? ASIDE : SEARCH;
      const ease = 1 - Math.exp(-7 * dt), quick = 1 - Math.exp(-14 * dt);
      const walking = Math.min(1, you.pace / 1.2);
      swing += (walking - swing) * ease;

      let { reach } = goal;
      if (goal === SEARCH) {      // the stiller you stand, the closer it follows your eyes
        const height = you.eye - you.kneel - land.at(x, z)[0];
        const seen = you.pitch < -0.1 ? Math.min(FAR, Math.max(NEAR, you.lean + height / Math.tan(-you.pitch))) : FAR;
        reach += (seen - FAR) * (1 - walking);
      }
      pose.reach += (reach - pose.reach) * quick;
      pose.aside += (Math.max(goal.aside, goal === OTHER ? -0.7 * Math.atan(other) : -1) - pose.aside) * ease;
      pose.lift += (goal.lift - pose.lift) * ease;
      pose.laid += ((goal.laid ?? 0) - pose.laid) * ease;
      pose.hand.forEach((v, i) => { pose.hand[i] += (goal.hand[i] - v) * ease; });
      detector.mesh.visible = goal !== AWAY || pose.hand[1] < AWAY.hand[1] - 0.02;
      detector.steady = (goal === SEARCH || goal === ASIDE) && pose.lift < 0.1;

      // the coil: over the sand, and level with it unless lifted
      const sweep = goal === SEARCH ? SWEEP * swing * Math.sin(you.stride / 2) : 0;
      const heading = you.yaw - pose.aside + sweep, s = Math.sin(heading), c = Math.cos(heading);
      x = -pose.reach * s;
      z = -pose.reach * c;
      detector.at = { x: you.x + x, z: you.z + z };
      detector.side = Math.sin(you.yaw - heading);
      const [height, ...slope] = land.at(x, z), level = Math.exp(-6 * Math.max(0, pose.lift));
      const [gx, gz] = slope.map((g) => g * level);
      const least = you.eye - (you.aloft ? 1.25 : 2.4), over = water.at(x, z, height)[0];
      pose.dry += ((goal === DRY || goal === CARRY || goal === OTHER ? 1 : 0) - pose.dry) * ease; // it is not dragged through the water
      coil.position.set(x, Math.max(height + HOVER * (1 - 0.6 * pose.laid) + pose.lift, least), z);
      coil.position.y += pose.dry * Math.max(0, over + 0.17 - coil.position.y);
      coil.face(along.set(c, gx * c - gz * s, -s), up.set(-gx, 1, -gz));

      // the rod: from there to your hand, stretched to fit; the grip carries on from it
      const [right, low, back] = pose.hand, gait = 0.012 * swing * Math.cos(you.stride);
      const below = you.depth > 0 ? Math.min(low, Math.max(0.17, you.eye - you.kneel - water.at(0, 0)[0] - 0.16)) : low; // nor do you let go of it there
      const sin = Math.sin(you.yaw), cos = Math.cos(you.yaw);
      hand.set(right * cos + back * sin, you.eye - 0.75 * you.kneel - below + gait, back * cos - right * sin);
      if (pose.laid > 0.001) hand.y += pose.laid * (land.at(hand.x, hand.z)[0] + LIES - hand.y);
      foot.set(0, 0.036, 0).applyQuaternion(coil.quaternion).add(coil.position);
      rod.position.copy(foot);
      rod.scale.x = foot.distanceTo(hand);
      rod.face(along.subVectors(hand, foot), up.set(0, 1, 0));
      grip.position.copy(hand);
      grip.quaternion.copy(rod.quaternion);
      palm.set(...PALM).applyQuaternion(grip.quaternion).add(hand);
      palm.elbow.set(...CUFF).applyQuaternion(grip.quaternion).add(hand);
      detector.hands = [goal === OTHER ? palm : null, goal === SEARCH || goal === CARRY || goal === ASIDE ? palm : null];

      // the box with the display sits on the rod and looks you in the eye
      pod.position.set(-0.2, 0.075, 0).applyQuaternion(rod.quaternion).add(hand);
      foot.set(0, you.eye - you.kneel, 0).sub(pod.position);
      along.set(cos, 0, -sin);
      pod.face(along.addScaledVector(foot, -along.dot(foot) / foot.lengthSq()), up.crossVectors(foot, along));

      const wet = Math.min(1, Math.max(0, 8 * (over - height)));
      detector.reading = detector.out && !busy && !sits && !land.rock(x, z)
        ? listen(detector.at, t, { clear, wet, damp: weather.soaked, above: coil.position.y - height - HOVER }) : SILENCE;
      shared.uRod.value.set([...rod.position, ...hand]);
      shared.uCoil.value = [x, coil.position.y, z, COIL];
      if (!detector.mesh.visible) shared.uCoil.value[1] = shared.uRod.value[1] = shared.uRod.value[4] = -99; // no shadow
    },

    /**
     * Shines the lamp: from the grip onto the coil while you search, and wherever you look from
     * beside your head while your hands are busy, unless you have `put` it down.
     */
    shine(camera, strength, busy, put, dt) {
      const ease = shared.uTorch.value[3] ? 1 - Math.exp(-7 * dt) : 1;
      const from = busy ? along.set(0.3, 0.22, 0.05) : along.copy(pod.position);
      if (busy) camera.localToWorld(from);
      const onto = busy ? camera.localToWorld(up.set(0, 0, -1)) : up.copy(coil.position);
      if (put) { from.set(...put.from); onto.set(...put.onto); }
      lamp.from.lerp(from, ease);
      lamp.onto.lerp(onto, ease);
      shared.uTorch.value = [...lamp.from, strength];
      shared.uTorchWay.value = up.subVectors(lamp.onto, lamp.from).normalize().toArray();
    },

    /** Where the camera sees the display: its middle and its two half axes, in pixels. */
    screen(camera, width, height) {
      const [middle, right, top] = [[0, 0], [SCREEN[0], 0], [0, SCREEN[1]]].map(([a, b]) => {
        up.set(a, b, 0.014).applyMatrix4(pod.matrixWorld).project(camera);
        return [(up.x + 1) * width / 2, (1 - up.y) * height / 2, up.z];
      });
      const seen = detector.mesh.visible && middle[2] < 1
        && middle[0] > 0 && middle[0] < width && middle[1] > 0 && middle[1] < height - 20;
      return { seen, middle, right: right.map((v, i) => v - middle[i]), up: top.map((v, i) => v - middle[i]) };
    },
  };
  return detector;
}
