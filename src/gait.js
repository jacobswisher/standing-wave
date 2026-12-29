import { re, scatter, TAU } from './psi.js';
import { land } from './world.js';

// How a dog moves. Its stride is one wave, and each leg goes with it in a phase of its own: that is what makes a walk, a
// trot or a gallop. A foot on the ground stays where it is, and the joints above follow. Here all of that becomes lines
// through its trunk, its tail and its legs; for how they are clothed see pelt.js, for what it is up to dog.js.

export const TRUNK = 9, TAIL = 6, LEG = 7, POINTS = TRUNK + TAIL + 4 * LEG; // points of each of its lines
export const REAR = -0.3, STEP = 0.0825, TAILSTEP = 0.06; // m: where on its trunk the first of them is, and from one to the next
export const BONES = { fore: [0.123, 0.175, 0.079, 0.052], hind: [0.168, 0.178, 0.112, 0.05] }; // m, as in life.mjs

// Where on the trunk hips and shoulders are, how far below its line and how far out; how far out and ahead of them the feet stand
const HIP = { at: -0.215, low: 0.04, out: 0.05 }, SHOULDER = { at: 0.165, low: 0.09, out: 0.052 }, BETWEEN = SHOULDER.at - HIP.at;
const MIDDLE = 3;                  // the point of its trunk that is above where it stands
const HIGH = 0.475;                // m, how high the line through its trunk is when it stands
const SOLE = 0.02;                 // m, how high the middle of a foot is over the ground

// What it can do besides standing. How high over the ground the line is at its hips and at its shoulders; where its hind feet
// and its forefeet are, ahead of hip and shoulder; how far their heels are down; how its back is bent, its neck and its tail raised
const POSES = {
  stand: { hips: HIGH, shoulders: HIGH, hind: -0.05, fore: -0.02, heel: 0.12, wrist: 0.2, bent: 0, neck: 0.98, tail: -0.5 },
  sit: { hips: 0.155, shoulders: 0.455, hind: 0.25, fore: 0.005, heel: 1.42, wrist: 0.12, bent: 0.5, neck: 0.8, tail: -0.05 },
  lie: { hips: 0.15, shoulders: 0.215, hind: 0.16, fore: 0.24, heel: 1.5, wrist: 1.5, bent: 0.1, neck: 0.95, tail: 0 },
  bow: { hips: HIGH, shoulders: 0.23, hind: -0.06, fore: 0.24, heel: 0.12, wrist: 1.45, bent: -0.35, neck: 0.95, tail: 0.9 },
};
const DOINGS = Object.keys(POSES).slice(1);

const mix = (a, b, s) => a + (b - a) * s;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const soft = (x) => { const s = clamp(x, 0, 1); return s * s * (3 - 2 * s); };
const around = (a) => ((a % TAU) + 1.5 * TAU) % TAU - TAU / 2;
const ease = (now, to, rate, dt) => now + (to - now) * (1 - Math.exp(-rate * dt));
const share = (x) => x - Math.floor(x);

/** Its strides in a second at such a speed, and the share of each for which a foot is on the ground. */
export const beat = (speed) => 1.51 * Math.max(0.25, speed) ** 0.4;
export const duty = (speed) => clamp(0.66 * Math.max(0.1, speed) ** -0.62, 0.1, 0.7);
/** When in a stride each foot lands, right and left forefoot, right and left hind foot: one after the other in a walk, crosswise in a trot, in pairs in a gallop. */
export const landing = (speed) => {
  const trots = soft((speed - 0.95) / 0.7), runs = soft((speed - 3) / 1.3);
  return [[0.75, 1, 0.6], [0.25, 0.5, 0.46], [0.5, 0.5, 0.13], [0, 0, 0]].map(([walk, trot, gallop]) => mix(mix(walk, trot, trots), gallop, runs));
};

/** The joint between two bones that reach from a to c, in the plane of `ahead` and up; `way`: to which side it points. */
function joint(a, c, [one, two], way) {
  const [dx, dy] = [c[0] - a[0], c[1] - a[1]], far = Math.max(1e-4, Math.hypot(dx, dy)), most = 0.999 * (one + two), d = Math.min(most, Math.max(far, 1.001 * Math.abs(one - two)));
  const along = (one * one - two * two + d * d) / (2 * d), out = way * Math.sqrt(Math.max(0, one * one - along * along));
  return [a[0] + (along * dx - out * dy) / far, a[1] + (along * dy + out * dx) / far];
}

export function makeGait() {
  const lines = new Float32Array(4 * POINTS), sides = new Float32Array(3 * POINTS), skull = new Float32Array(16);
  const feet = [[SHOULDER, 1], [SHOULDER, -1], [HIP, 1], [HIP, -1]].map(([girdle, side], n) => ({ n, girdle, side, x: 0, z: 0, y: 0, from: null, s: 1, lift: 0, air: false, load: 0 }));
  const now = { ...POSES.stand, high: 0, pitch: 0, neck: 0.7, aside: 0, runs: 0 };
  let begun = false;

  const gait = {
    lines, sides, skull,
    feet,
    landed: [],                    // feet that came down since the last frame: { x, z, way, hind }
    nose: [0, 0, 0],               // where that is, from where you stand, and its mouth, and the way it points
    mouth: [0, 0, 0],
    ahead: [1, 0, 0],
    across: [0, 0, 1],

    /** Puts it somewhere at once. */
    place() { begun = false; },

    /**
     * `dog`: where it is, `x`, `z`, `way`; `speed`, `turn`; `phase` of its stride; how far it does each of the DOINGS; `swims`,
     * `digs`, `shakes`, 0..1; `astern`: it goes backwards; `neck`: how much higher it holds it than it would; `gaze`: { yaw, pitch,
     * roll } of its head, in the world; `tail`: { up, wags, beats }; `level` of the water.
     */
    step(dog, you, dt, t) {
      const { x, z, way, speed, turn = 0, swims = 0, digs = 0, shakes = 0, tail } = dog, c = Math.cos(way), s = Math.sin(way);
      const at = (ahead, right) => [x - you.x + ahead * c - right * s, z - you.z + ahead * s + right * c];
      const want = { ...POSES.stand }, posed = DOINGS.reduce((sum, name) => sum + (dog[name] ?? 0), 0);
      for (const name of DOINGS) if (dog[name]) for (const key in want) want[key] += (dog[name] / Math.max(1, posed)) * (POSES[name][key] - POSES.stand[key]);
      const brisk = soft(speed / 0.5), runs = soft((speed - 3) / 1.3), trots = soft((speed - 0.95) / 0.7) * (1 - runs);
      now.runs = runs;
      gait.landed = [];

      // the sand under its feet, and how it is tilted
      const [ground, gx, gz] = land.at(x - you.x, z - you.z), grade = gx * c + gz * s, over = -gx * s + gz * c;
      const lands = landing(speed), rate = beat(speed), stays = duty(speed), wave = TAU * dog.phase;

      // Each foot is on the ground, or on its way to where it lands next.
      const homes = feet.map(({ girdle, side }) => {
        const hind = girdle === HIP, drift = hind ? want.hind : want.fore, wide = girdle.out + 0.012 + (hind ? 0.012 : 0.004) + 0.02 * posed - 0.03 * trots;
        return [girdle.at - 0.04 + drift + 0.04 * (1 - Math.min(1, posed)), side * wide * (1 + 0.25 * digs * (hind ? 1 : 0))];
      });
      feet.forEach((foot, n) => {
        const [ahead, right] = homes[n], stride = Math.min(0.24, 0.5 * speed * stays / rate) * (dog.astern ? -1 : 1), phase = share(dog.phase - lands[n]);
        const [hx, hz] = at(ahead, right), home = [hx + you.x, hz + you.z];
        if (!begun) Object.assign(foot, { x: home[0], z: home[1], air: false, s: 1, from: null });
        // where it would come down if it goes on like this
        const curve = way + 0.5 * turn / rate * stays, goal = [home[0] + stride * Math.cos(curve) * brisk, home[1] + stride * Math.sin(curve) * brisk];
        const off = Math.hypot(foot.x - home[0], foot.z - home[1]);
        if (brisk > 0.5) {
          const flies = phase > (foot.air ? foot.since : foot.far ? 0.4 * stays : stays); // or as soon as its leg is as long as it gets
          if (flies && !foot.air) Object.assign(foot, { air: true, from: [foot.x, foot.z], s: 0, since: Math.min(phase, stays) });
          if (foot.air) foot.s = flies ? Math.max(foot.s, (phase - foot.since) / (1 - foot.since)) : 1;
        } else {
          // standing about, it takes a step where it has to
          const other = feet[n ^ 1], cross = feet[(n + 2) % 4];
          if (!foot.air && off > (posed > 0.5 ? 0.05 : 0.075) && !other.air && !cross.air) Object.assign(foot, { air: true, from: [foot.x, foot.z], s: 0, since: 0 });
          if (foot.air) foot.s = Math.min(1, foot.s + dt / 0.2);
        }
        if (foot.air) {
          const e = foot.s * foot.s * (3 - 2 * foot.s);
          foot.x = mix(foot.from[0], goal[0], e);
          foot.z = mix(foot.from[1], goal[1], e);
          foot.lift = Math.sin(Math.PI * foot.s) * (0.045 + 0.045 * trots + 0.1 * runs) * (brisk > 0.5 ? 1 : 0.7);
          if (foot.s >= 1) {
            Object.assign(foot, { air: false, from: null, lift: 0 });
            if (begun && !swims) gait.landed.push({ x: foot.x, z: foot.z, way: [Math.cos(way), Math.sin(way)], hind: n > 1, side: foot.side });
          }
        }
        foot.y = land.at(foot.x - you.x, foot.z - you.z)[0] + SOLE + re(foot.lift, 0);
      });

      // Its trunk rides on them: up and down twice a stride as it trots, rocking and bending as it runs.
      const [front, back] = [[0, 1], [2, 3]].map((pair) => pair.reduce((sum, n) => sum + land.at(...at(homes[n][0], homes[n][1]))[0] / 2, 0));
      now.high = begun ? ease(now.high + (dog.astern ? -1 : 1) * speed * grade * dt, (front + back) / 2, 14, dt) : (front + back) / 2; // it does not lag behind uphill
      now.pitch = begun ? ease(now.pitch, front - back, 10, dt) : front - back;
      const bob = re(0.011 * trots * brisk, 2 * wave - 0.9) + re(0.032 * runs, wave - 2.4) + re(0.004 * brisk * (1 - trots) * (1 - runs), 2 * wave), rock = re(0.055 * runs, wave + 0.35);
      const crouch = 0.018 * trots + 0.06 * runs, idle = re(0.002, 1.7 * t);
      let hips = now.high - now.pitch / 2 + want.hips - crouch + bob - rock + idle, shoulders = now.high + now.pitch / 2 + want.shoulders - crouch + bob + rock + idle - 0.09 * (dog.sniffs ?? 0) - 0.13 * digs;
      const level = dog.level - 0.045 + re(0.012, TAU * 1.9 * t), dive = ground + 0.2;
      hips = mix(hips, Math.max(dive, level - 0.05), swims);
      shoulders = mix(shoulders, Math.max(dive, level + 0.012), swims);
      const pitch = Math.asin(clamp((shoulders - hips) / BETWEEN, -0.95, 0.95));

      // From one point of its trunk to the next: how steeply, and which way. It bends into a turn.
      const neck = want.neck + (dog.neck ?? 0) - 0.28 * runs - 0.12 * trots + re(0.05 * brisk, 2 * wave + 0.6) + 0.15 * swims, arch = want.bent + re(0.42 * runs, wave + 2.7);
      const gaze = dog.gaze ?? { yaw: way, pitch: -0.1, roll: 0 };
      now.aside = ease(now.aside, clamp(around(gaze.yaw - way), -2.1, 2.1), 9, dt);
      const shiver = (k) => re(0.62 * shakes, 27 * t + 0.62 * k) * (0.35 + 0.65 * Math.sin(Math.PI * clamp((TRUNK - k) / TRUNK, 0.1, 1)));
      const pieces = Array.from({ length: TRUNK - 1 }, (_, k) => {
        const n = clamp((k - 4.8) / 1.5, 0, 1), bend = k < 5 ? arch * (k - 2) * -0.16 : 0;
        const tilt = pitch + bend + n * (neck - 0.6 * pitch * Math.min(1, posed)) * (k === 5 ? 0.9 : 1), yaw = way + 0.075 * turn * (k - 3) * (1 - 0.6 * runs) + now.aside * [0, 0, 0, 0.02, 0.05, 0.22, 0.5, 0.62][k];
        return { tilt, yaw };
      });
      const off = REAR + MIDDLE * STEP - HIP.at - BETWEEN / 2, spine = [at(HIP.at + BETWEEN / 2 + off, 0)].map(([a, b]) => [a, (hips + shoulders) / 2 + off * Math.sin(pitch) + 0.012 * Math.abs(arch), b]), step = STEP;
      const go = ([a, h, b], { tilt, yaw }, d) => [a + d * Math.cos(tilt) * Math.cos(yaw), h + d * Math.sin(tilt), b + d * Math.cos(tilt) * Math.sin(yaw)];
      for (let k = MIDDLE; k < TRUNK - 1; k++) spine.push(go(spine.at(-1), pieces[k], step));
      for (let k = MIDDLE - 1; k >= 0; k--) spine.unshift(go(spine[0], pieces[k], -step));

      /** The side it turns to the right at a point: level, but for how far it is rolled over there. */
      const side = ({ tilt, yaw }, roll) => {
        const [cr, sr] = [Math.cos(roll), Math.sin(roll)], up = [-Math.sin(tilt) * Math.cos(yaw), Math.cos(tilt), -Math.sin(tilt) * Math.sin(yaw)];
        return [-Math.sin(yaw) * cr + up[0] * sr, up[1] * sr, Math.cos(yaw) * cr + up[2] * sr];
      };
      const put = (n, [px, py, pz], w, away) => { lines[4 * n] = px; lines[4 * n + 1] = py; lines[4 * n + 2] = pz; lines[4 * n + 3] = w; sides.set(away, 3 * n); };
      const roll = (k) => (dog.roll ?? 0) * (k > 5 ? 0.4 : 1) + shiver(k) + re(0.05 * brisk * (1 - runs), wave) + Math.atan(over) * 0.4 * (1 - swims);
      spine.forEach((point, k) => put(k, point, k, side(pieces[Math.min(TRUNK - 2, k)], roll(k))));

      // Its tail is a wave that runs from the root to the tip.
      const { up = 0, wags = 0, beats = 2.2 } = tail ?? {}, root = pieces[0];
      let end = go(spine[0], root, 0.012), lift = root.tilt * (0.4 + 0.6 * Math.min(1, posed));
      end[1] += 0.004;
      for (let k = 0; k < TAIL; k++) {
        // seen from its root the tail goes back: up is a rise against that
        const curl = want.tail + up + 0.2 * runs, slope = -lift * 0.5 + curl * (0.55 + 0.17 * k) - 0.25 * (1 - soft(curl + 0.6)) * (k < 2 ? 1 : -0.6);
        const swing = wags * re(1, TAU * beats * t - 0.55 * k) * (0.35 + 0.13 * k) + shiver(-k) * 0.8 - 0.05 * turn * k;
        const yaw = way + TAU / 2 + swing;
        const [bed] = land.at(end[0], end[2]);
        end[1] = Math.max(end[1], bed + 0.022);
        put(TRUNK + k, end, k, [-Math.sin(way) * Math.cos(swing) - Math.cos(way) * Math.sin(swing), 0, Math.cos(way) * Math.cos(swing) - Math.sin(way) * Math.sin(swing)]);
        end = go(end, { tilt: slope, yaw }, TAILSTEP);
      }

      // Each leg, from the foot up, in the plane that it swings in.
      feet.forEach((foot, n) => {
        const { girdle, side: out } = foot, hind = girdle === HIP, bones = hind ? BONES.hind : BONES.fore, first = TRUNK + TAIL + n * LEG;
        const place = (girdle.at - REAR) / STEP, k = Math.floor(place), f = place - k, piece = pieces[k], lean = side(piece, roll(place));
        const base = [0, 1, 2].map((m) => mix(spine[k][m], spine[k + 1][m], f)), upwards = [-Math.sin(piece.tilt) * c, Math.cos(piece.tilt), -Math.sin(piece.tilt) * s];
        const top = base.map((v, m) => v - girdle.low * upwards[m] + girdle.out * out * lean[m]);
        let foothold = [foot.x - you.x, foot.y, foot.z - you.z];
        // in the water they row
        const row = wave + (n === 0 || n === 3 ? 0 : TAU / 2), paddle = [top[0] + c * (0.05 + re(0.13, row)), top[1] - (hind ? 0.3 : 0.24) - re(0.07, row - TAU / 4), top[2] + s * (0.05 + re(0.13, row))];
        if (swims) foothold = foothold.map((v, m) => mix(v, paddle[m], swims));
        const scratch = hind ? 0 : digs, dig = TAU * 4.3 * t + (out > 0 ? 0 : TAU / 2);
        if (scratch) foothold = foothold.map((v, m) => mix(v, [top[0] + c * (0.13 + re(0.1, dig)), ground + 0.03 + Math.max(0, re(0.09, dig - TAU / 4)), top[2] + s * (0.13 + re(0.1, dig))][m], scratch));

        // seen from the side: [ahead, up]
        const flat = ([a, h, b]) => [(a - top[0]) * c + (b - top[2]) * s, h], hip = flat(top), ball = flat(foothold), air = foot.air || swims || scratch ? 1 : 0, fold = air ? Math.sin(Math.PI * (swims ? 0.5 + 0.5 * Math.sin(row) : scratch ? 0.5 + 0.5 * Math.sin(dig) : foot.s)) : 0;
        hip[0] += (hind ? clamp(0.36 * ball[0], -0.07, 0.07) * runs : clamp(0.36 * ball[0], -0.07, 0.08)) * (1 - Math.min(1, posed)); // the shoulder blade swings along, and as it runs its hips do
        const heel = hind ? want.heel - (posed > 0.3 ? 0 : clamp(-1.9 * ball[0] - 0.1, -0.35, 0.75)) - 0.55 * fold : want.wrist - (posed > 0.3 ? 0 : clamp(-1.3 * ball[0], -0.3, 0.45)) - 1.15 * fold;
        let ankle = [ball[0] - bones[2] * Math.sin(heel), ball[1] + bones[2] * Math.cos(heel)];
        const reach = 0.995 * (bones[0] + bones[1]);
        foot.far = false;
        if (Math.hypot(ankle[0] - hip[0], ankle[1] - hip[1]) > reach) { // its foot straightens, and if that is not enough comes along
          const whole = [reach, bones[2]], far = Math.hypot(ball[0] - hip[0], ball[1] - hip[1]), pull = Math.max(0, 1 - 0.998 * (reach + bones[2]) / far), way = Math.sign((ball[0] - hip[0]) * (ankle[1] - hip[1]) - (ball[1] - hip[1]) * (ankle[0] - hip[0])) || 1;
          foot.far = pull > 0.01 && ball[0] < hip[0] !== Boolean(dog.astern);
          for (const m of [0, 1]) ball[m] += pull * (hip[m] - ball[m]);
          ankle = joint(hip, ball, whole, way);
        }
        const before = hind ? 1 : -1; // its knees point ahead, its elbows back
        let knee = joint(hip, ankle, bones, before);
        const drop = Math.max(0, hip[1] - 0.03 - land.at(top[0] + c * knee[0], top[2] + s * knee[0])[0]);
        if (knee[1] < hip[1] - drop) { // down on the sand with it, and its heel comes up instead
          knee = [hip[0] + before * Math.sqrt(Math.max(0, bones[0] ** 2 - drop ** 2)), hip[1] - drop];
          ankle = joint(knee, ball, bones.slice(1), -before);
        }
        const droop = -1.25 * fold + (air ? 0.25 * foot.s : 0) + Math.atan(grade) * (1 - air), toe = [ball[0] + bones[3] * Math.cos(droop), ball[1] + bones[3] * Math.sin(droop) - 0.003];
        // and back into the world: the foot is where it is, the rest in between
        const wide = (foothold[2] - top[2]) * c - (foothold[0] - top[0]) * s, total = hip[1] - ball[1] || 1;
        const world = ([ahead, high]) => { const w = wide * clamp((hip[1] - high) / total, 0, 1) + (hind && posed > 0.3 ? 0.03 * out * Math.min(1, posed) * soft((ahead - 0.02) / 0.1) : 0); return [top[0] + ahead * c - w * s, high, top[2] + ahead * s + w * c]; };
        const half = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
        [hip, half(hip, knee), knee, half(knee, ankle), ankle, ball, toe].forEach((point, m) => put(first + m, world(point), m, m < 2 ? lean : [-s, 0, c]));
      });

      // The head sits on the end of its neck, and looks where it likes to, as far as that can turn.
      const last = pieces.at(-1), nape = spine.at(-1), yaw = last.yaw + clamp(around(gaze.yaw - last.yaw), -0.85, 0.85), nod = clamp(gaze.pitch, last.tilt - 1.75, last.tilt + 0.5), tip = (gaze.roll ?? 0) + shiver(TRUNK + 1) * 0.9;
      const X = [Math.cos(nod) * Math.cos(yaw), Math.sin(nod), Math.cos(nod) * Math.sin(yaw)], Z = side({ tilt: nod, yaw }, tip), Y = [Z[1] * X[2] - Z[2] * X[1], Z[2] * X[0] - Z[0] * X[2], Z[0] * X[1] - Z[1] * X[0]];
      const origin = nape.map((v, m) => v + 0.004 * X[m] + 0.012 * Y[m]);
      skull.set([...X, 0, ...Y, 0, ...Z, 0, ...origin, 1]);
      const point = (a, b) => origin.map((v, m) => v + a * X[m] + b * Y[m]);
      Object.assign(gait, { nose: point(0.188, 0), mouth: point(0.137, -0.022), ahead: X, across: Z, up: Y });
      begun = true;
      return gait;
    },
  };
  return gait;
}

/** Repeatable, and no two are the same. */
export const chances = (seed) => { let n = seed; return () => scatter(n++ * 1.618 + 0.7); };
