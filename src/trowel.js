import { Vector3 } from 'three';
import { cast } from './metal.js';

// What digs. It is told where to be next and how soon, and gets there by itself.
//
// A pose is the place of its tip and the way its handle points, both as [right, up, back] from
// the middle of the hole, in metres, and how far it is rolled about the handle, in radians.
// No pose, null, means at your side, where you do not see it. That one is counted from your eye.
const SIDE = [[0.5, -0.5, 0.15], [0.4, 0.5, 0.8], 0];

const mix = (a, b, s) => a + (b - a) * s;

export function makeTrowel() {
  const mesh = cast('trowel'), along = new Vector3(), up = new Vector3();
  let from = null, now = null, to = null, passed = 1, lasts = 1;
  mesh.scale.setScalar(1.35);
  mesh.visible = false;

  return {
    mesh,

    /** Sends it on its way to a pose. */
    go(pose, seconds) {
      from = now;
      to = pose;
      passed = 0;
      lasts = seconds;
    },

    /** Moves it on, over a hole at `place` (a Vector3) that you dig facing `yaw`, seen from `eye`. */
    step(place, eye, yaw, dt) {
      passed = Math.min(lasts, passed + dt);
      const share = passed / lasts, s = share * share * (3 - 2 * share);
      const side = [SIDE[0].map((v, axis) => v + eye[axis]), SIDE[1], SIDE[2]], a = from ?? side, b = to ?? side;
      now = share === 1 ? to : [0, 1].map((i) => a[i].map((v, axis) => mix(v, b[i][axis], s))).concat(mix(a[2], b[2], s));
      mesh.visible = now !== null;
      if (!now) return;

      const world = (v, [right, rise, back]) =>
        v.set(right * Math.cos(yaw) + back * Math.sin(yaw), rise, back * Math.cos(yaw) - right * Math.sin(yaw));
      world(mesh.position, now[0]).add(place);
      mesh.face(world(along, now[1]), up.set(0, 1, 0));
      mesh.rotateX(now[2]);
    },
  };
}
