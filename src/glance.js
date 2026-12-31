import { Vector3 } from 'three';
import { hours } from './hours.js';
import { land, shared } from './world.js';

// How things look from where the camera is: how large they are in the picture, and whether the land hides them. For postcards (sights.js), and for
// whatever you draw in your notebook (watch.js). Lengths in m; places are offsets from you, and ways are directions.

const EDGE = 0.94;                 // so far from the middle of the picture a thing may be, 1 being its rim
const PART = 0.35;                 // and so much of it has to be in there

const spot = new Vector3();

export function glance(camera) {
  const { elements } = camera.projectionMatrix;
  /** How much of what is so large and has its middle there lies within the picture, along one of its sides. */
  const part = (at, half) => Math.max(0, Math.min(EDGE, at + half) - Math.max(-EDGE, at - half)) / Math.min(2 * half, 2 * EDGE);
  /** Where something in the sky is in the picture, −1..1 each way, or null if it is not in there. */
  function sees([x, y, z]) {
    spot.set(x, y, z).multiplyScalar(900).add(camera.position).project(camera);
    return spot.z < 1 && Math.abs(spot.x) < EDGE && Math.abs(spot.y) < EDGE ? spot : null;
  }
  /** Whether the land hides a place. */
  function hidden(dx, y, dz) {
    const { x, y: from, z } = camera.position;
    for (let n = 1; n < 40; n++) {
      const s = n / 40;
      if (land.at(x + (dx - x) * s, z + (dz - z) * s)[0] > from + (y - from) * s) return true;
    }
    return false;
  }
  /** How large a thing would be in the picture if nothing stood before it, as a share of its height, and how near its middle. 0: it is not in there. */
  function large(dx, y, dz, size) {
    const far = spot.set(dx, y, dz).distanceTo(camera.position), half = 0.5 * size / far;
    spot.project(camera);
    if (spot.z >= 1 || (hours.mist > 0.4 && far > 50)) return 0;
    const whole = part(spot.x, half * elements[0]) * part(spot.y, half * elements[5]), aside = Math.min(1, Math.hypot(spot.x, spot.y));
    return whole < PART ? 0 : Math.min(1, half * elements[5]) * whole * (1 - 0.3 * aside);
  }
  /** How much of a place shows over the land. `tall`: from foot to top. */
  const clear = (dx, y, dz, tall = 0) => (tall ? [-0.35, 0, 0.35].filter((s) => !hidden(dx, y + s * tall, dz)).length / 3 : hidden(dx, y, dz) ? 0 : 1);
  return {
    hidden, large, clear, sees,
    /** How large a thing is in the picture. `sure`: nothing is before it. */
    shows(dx, y, dz, size, tall = 0, sure = false) {
      const share = large(dx, y, dz, size);
      return share && !sure ? share * clear(dx, y, dz, tall) : share;
    },
    /** How much of what is in the sky is in the picture: `ways` there. */
    spans: (ways) => ways.filter((way) => way[1] > 0.02 && sees(way)).length / ways.length,
    /** How large something round in the sky is in the picture, that has such a radius, radians; or how near its middle a dot is. */
    round(way, radius) {
      const at = sees(way);
      return at && way[1] > 0.02 && shared.uWeather.value[0] < 0.5 ? (radius ? radius * elements[5] : 0.3 * Math.max(0, 1 - 2 * Math.hypot(at.x, at.y))) : 0;
    },
  };
}

const BOW = 0.727;                 // radians from the point opposite the sun: see bow.js
/** Which way the rainbow is, all along it. */
export function bowed(many = 48) {
  const back = shared.uSun.value.map((v) => -v), side = new Vector3(back[2], 0, -back[0]).normalize(), up = new Vector3(...back).cross(side).normalize();
  if (up.y < 0) up.negate();
  return Array.from({ length: many }, (_, n) => 2 * Math.PI * n / many).map((turn) => [0, 1, 2].map((i) =>
    Math.cos(BOW) * back[i] + Math.sin(BOW) * (Math.cos(turn) * up.getComponent(i) + Math.sin(turn) * side.getComponent(i))));
}
/** And northern lights. */
export const LIGHTS = [0.25, 0.4, 0.6, 0.85].flatMap((up) => [-1.3, -0.9, -0.45, 0, 0.45, 0.9, 1.3].map((way) => [Math.cos(up) * Math.cos(way), Math.sin(up), Math.cos(up) * Math.sin(way)]));
const POLE = [-0.817, 0.077, -0.572]; // that of the milky way: see sky.js
/** How far off the middle of the milky way it is that you look, as a sine. */
export function offMilky(way) {
  const { value: m } = shared.uStars, among = [0, 1, 2].map((i) => m[i] * way[0] + m[3 + i] * way[1] + m[6 + i] * way[2]);
  return Math.abs(among[0] * POLE[0] + among[1] * POLE[1] + among[2] * POLE[2]);
}
