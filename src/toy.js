import { Vector3 } from 'three';
import { re, TAU } from './psi.js';
import { KINDS, lift } from './strewn.js';
import { water } from './water.js';
import { land } from './world.js';

// A stick that you have thrown. It flies end over end and stays where it falls. On the water it floats, and in time the
// waves carry it ashore. Whoever would like to have it thrown again may take it, and bring it back.

const INSHORE = 0.13;            // m/s, how fast it comes ashore
const AGROUND = 0.025;           // m, water that no longer carries it
const FAR = 90;                  // m, from where on it is lost

/** Whether a thing is such a stick. */
export const isToy = ({ shape }) => Boolean(KINDS[shape]?.tosses);

/** `mesh`: the stick `thing`, as you let go of it, going `way` (a yaw); `strewn`: where it lies in the end. */
export function makeToy(mesh, thing, way, strewn) {
  const along = new Vector3(), up = new Vector3(), adrift = { ...thing, tossed: true };
  let lying = null, turned = 0, yaw = way, dry = 0;

  /** Lays it so that it points there (a yaw), and so far up. */
  function point(one, tilt = 0) {
    const s = Math.sin(yaw), c = Math.cos(yaw);
    one.face(along.set(-s * Math.cos(tilt), Math.sin(tilt), -c * Math.cos(tilt)), up.set(s * Math.sin(tilt), Math.cos(tilt), c * Math.sin(tilt)));
  }
  function done() {
    mesh.removeFromParent();
    mesh.geometry.dispose();
  }

  const toy = {
    thing, x: 0, y: 0, z: 0,
    state: 'flies',              // or 'floats', 'lies', is 'held' by whoever brings it back, 'yours' again, or 'lost'
    falls: null,                 // about where it will come down: { x, z }
    /** As it floats, for whoever wants to pick it up: see strewn.js. */
    get adrift() { return toy.state === 'floats' ? adrift : null; },

    /** In the air, at such a place in the world. */
    fly(dt, x, y, z, you) {
      Object.assign(toy, { x, y, z });
      point(mesh, turned += 8.5 * dt);
      mesh.position.set(x - you.x, y, z - you.z);
    },

    /** It has come down, on the water or not. */
    land(lies) {
      yaw += turned % (TAU / 2) - 0.6;
      if (lies) toy.leave(toy.x, toy.z);
      else toy.float(toy.x, toy.z, yaw);
    },

    /** Lets it go in the water. */
    float(x, z, to) {
      yaw = to;
      Object.assign(toy, { state: 'floats', x, z });
      Object.assign(adrift, { x, z, h: toy.y, gone: false });
    },

    /** Lets it lie on the sand, as it points. */
    leave(x, z, to = yaw) {
      yaw = to;
      done();
      const [h] = land.survey(x, z);
      lying = strewn.put({ ...thing, tossed: true, pose: [-Math.sin(yaw), Math.cos(yaw), 0, 0] }, x, z);
      Object.assign(toy, { state: 'lies', x, y: h, z });
    },

    /** Somebody takes it. Gives what there is to be seen of it from now on, its x axis along the stick. */
    take() {
      if (toy.state === 'lies') {
        lying.gone = true;
        mesh = lift(thing);
      }
      toy.state = 'held';
      mesh.scale.setScalar(thing.size * re(1, 0));
      return mesh;
    },

    /** Moves it on, if it floats, and looks where it is. */
    step(you, dt, t) {
      if (toy.state === 'lies' && lying.gone) toy.state = 'yours';
      if (toy.state === 'floats' && adrift.gone) { done(); toy.state = 'yours'; }
      if (Math.hypot(toy.x - you.x, toy.z - you.z) > FAR && toy.state !== 'held' && toy.state !== 'lost') {
        if (toy.state === 'floats') done();
        toy.state = 'lost';
      }
      if (toy.state !== 'floats') return;
      const dx = toy.x - you.x, dz = toy.z - you.z, [ground, gx, gz] = land.at(dx, dz), [level] = water.at(dx, dz, ground), steep = Math.hypot(gx, gz) + 1e-3;
      toy.x += INSHORE * gx / steep * dt;
      toy.z += INSHORE * gz / steep * dt;
      yaw += 0.1 * Math.cos(0.37 * t) * dt;
      // it rides up and down with the water, one end after the other
      const ahead = [-0.3 * Math.sin(yaw), -0.3 * Math.cos(yaw)], slope = (water.at(dx + ahead[0], dz + ahead[1])[0] - water.at(dx - ahead[0], dz - ahead[1])[0]) / 0.6;
      toy.y = Math.max(ground, level) + re(0.004, 0);
      point(mesh, Math.atan(slope));
      mesh.position.set(dx, toy.y, dz);
      mesh.scale.setScalar(thing.size * re(1, 0));
      Object.assign(adrift, { x: toy.x, z: toy.z, h: toy.y, pose: [-Math.sin(yaw), Math.cos(yaw), 0, 0] });
      dry = level - ground < AGROUND ? dry + dt : 0;
      if (dry > 0.5) toy.leave(toy.x, toy.z);
    },
  };
  return toy;
}
