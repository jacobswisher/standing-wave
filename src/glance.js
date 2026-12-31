import { Vector3 } from 'three';
import { hours } from './hours.js';
import { squall } from './squall.js';
import { land, shared } from './world.js';

// How things look from where the camera is: how large they are in the picture, and whether the land hides them. For postcards (sights.js), and for
// whatever you draw in your notebook (notice.js). Lengths in m; places are offsets from you, and ways are directions.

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
    const { x, y: from, z } = camera.position, many = Math.min(40, 5 + Math.ceil(Math.hypot(dx - x, dz - z)));
    for (let n = 1; n < many; n++) {
      const s = n / many;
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
function bowed(many = 48) {
  const back = shared.uSun.value.map((v) => -v), side = new Vector3(back[2], 0, -back[0]).normalize(), up = new Vector3(...back).cross(side).normalize();
  if (up.y < 0) up.negate();
  return Array.from({ length: many }, (_, n) => 2 * Math.PI * n / many).map((turn) => [0, 1, 2].map((i) =>
    Math.cos(BOW) * back[i] + Math.sin(BOW) * (Math.cos(turn) * up.getComponent(i) + Math.sin(turn) * side.getComponent(i))));
}
/** And northern lights. */
const LIGHTS = [0.25, 0.4, 0.6, 0.85].flatMap((up) => [-1.3, -0.9, -0.45, 0, 0.45, 0.9, 1.3].map((way) => [Math.cos(up) * Math.cos(way), Math.sin(up), Math.cos(up) * Math.sin(way)]));
const POLE = [-0.817, 0.077, -0.572]; // that of the milky way: see sky.js
/** How far off the middle of the milky way it is that you look, as a sine. */
function offMilky(way) {
  const { value: m } = shared.uStars, among = [0, 1, 2].map((i) => m[i] * way[0] + m[3 + i] * way[1] + m[6 + i] * way[2]);
  return Math.abs(among[0] * POLE[0] + among[1] * POLE[1] + among[2] * POLE[2]);
}

/**
 * What there is in the sky and in the picture: { who: how much of it, or how large }, by the names they have in notes.js. `view`: see above; `lights`: whether there
 * are northern lights.
 */
export function heavens({ spans, sees, round }, { yaw, pitch }, lights) {
  const [gloom, beyond] = shared.uWeather.value, [sx, sy, sz] = shared.uSun.value, shines = shared.uHour.value[3], power = shared.uPower.value, { flash } = squall, all = {};
  const gaze = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
  if (shared.uEmber.value[3] > 0.8) all['green flash'] = spans([[sx, Math.max(sy, 0.021), sz]]);
  if (flash && flash.since < 0.7) all.lightning = spans(flash.ways.filter(({ first }) => !first || flash.since < 0.3).flatMap(({ points }) => points).filter((_, n) => n % 5 === 0).map((way) => spot.set(...way).normalize().toArray()));
  if (shines * (beyond - gloom) > 0.25) all.rainbow = spans(bowed());
  if (hours.mist > 0.5 && shines > 0.6 && sy > 0.035) { // about the point opposite the sun
    all['white bow'] = spans(bowed());
    all.glory = Number(Boolean(sees([-sx, -sy, -sz])));
  }
  if (lights && shared.uStorm.value[0] * (1 - gloom) > 0.35) all['northern lights'] = spans(LIGHTS);
  if (sy < 0) {
    all.moon = round(shared.uMoon.value, 0.023);
    if (power > 3) ['venus', 'jupiter', 'saturn'].forEach((name, n) => { all[name] = round(shared.uWander.value.slice(3 * n, 3 * n + 3)); });
  }
  if (sy < -0.13 && gloom < 0.35 && gaze[1] > 0.4 && offMilky(gaze) < (power > 2 ? 0.07 : 0.2)) all['milky way'] = 0.4;
  return Object.fromEntries(Object.entries(all).filter(([, much]) => much > 0));
}
