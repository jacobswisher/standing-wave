import { re, TAU, vacuum } from './psi.js';
import { land } from './world.js';

// How a roe deer and a rabbit move. A stride is one wave, and every foot goes with it in a phase of its own: one after the other in a walk, crosswise in a
// trot, and both hind feet together where it leaps. While a foot is on the ground it stays where it is. What comes out of that is a row of numbers: the line
// through its trunk and its neck, a line down each of its legs, and where its head is. hides.js puts a skin on those; what they are up to is told in grazers.js.

export const LINE = 9, LEG = 7;     // points of the line through trunk and neck, and of one down a leg
export const ROW = { line: 0, legs: LINE, skull: LINE + 4 * LEG, ears: LINE + 4 * LEG + 3, marks: LINE + 4 * LEG + 4, body: LINE + 4 * LEG + 5, fall: LINE + 4 * LEG + 6, bed: LINE + 4 * LEG + 7 };
export const WIDE = LINE + 4 * LEG + 8; // of four numbers each

// Of each kind, in m. Where on its trunk the line begins and how far one point is from the next; from which on it is a neck. Hip and shoulder: where along the line,
// how far below, how far out. The bones of a foreleg and of a hind leg; how high over the ground the last joint is that a foot stands on, and how steeply the foot
// goes down from there, radians; how much those bones lean along with the leg; how much of the corner at elbow and knee its flesh cuts. For each gait: when in a stride the feet land, right and left fore, right and left
// hind; for which share of it the fore ones and the hind ones stay down; how high they are lifted. `rate`: strides in a second at 1 m/s, and with what power of its
// speed that grows. `leaps`: how far the trunk goes up and down, how far it rocks, how far it bends. `turns`: which share of a look aside each piece of the line takes.
export const FRAMES = {
  deer: {
    rear: -0.4, step: 0.126, neck: 5, hip: [-0.272, 0.055, 0.056], shoulder: [0.15, 0.07, 0.055], fore: [0.145, 0.195, 0.165, 0.075], hind: [0.18, 0.235, 0.2, 0.078],
    sole: 0.052, dips: -0.78, leans: [2.3, 1.8], cuts: [0.35, 0.45], reach: 0.38, rate: [1.12, 0.39], between: [1.3, 2.3, 3.8, 5.2],
    walk: { lands: [0.75, 0.25, 0.5, 0], stays: [0.64, 0.64], lifts: [0.075, 0.045] }, trot: { lands: [1, 0.5, 0.5, 0], stays: [0.42, 0.42], lifts: [0.13, 0.075] }, run: { lands: [0.63, 0.54, 0.07, 0], stays: [0.21, 0.23], lifts: [0.2, 0.17] },
    leaps: [0.085, 0.052, 0.55], turns: [0, 0, 0, 0.03, 0.07, 0.22, 0.32, 0.36], nape: [0.012, 0.004],
    poses: {
      stands: { hips: 0.605, shoulders: 0.588, hind: -0.035, fore: -0.072, heel: 0.13, wrist: 0.02, bent: 0, neck: 0.78, nod: -0.32 },
      looks: { hips: 0.607, shoulders: 0.6, hind: -0.05, fore: -0.06, heel: 0.12, wrist: 0.02, bent: -0.05, neck: 1.16, nod: -0.16 },
      grazes: { hips: 0.6, shoulders: 0.535, hind: -0.03, fore: -0.03, heel: 0.14, wrist: 0.1, bent: 0.15, neck: -0.92, nod: -1.02 },
      lies: { hips: 0.155, shoulders: 0.2, hind: 0.17, fore: -0.03, heel: 1.5, wrist: -1.5, bent: 0.25, neck: 0.95, nod: -0.22 },
      runs: { hips: 0.575, shoulders: 0.575, hind: 0.02, fore: -0.03, heel: 0.13, wrist: 0.02, bent: 0, neck: 0.72, nod: -0.25 },
    },
  },
  rabbit: {
    rear: -0.15, step: 0.036, neck: 6, hip: [-0.088, 0.016, 0.03], shoulder: [0.044, 0.02, 0.022], fore: [0.055, 0.06, 0.022, 0.02], hind: [0.078, 0.092, 0.05, 0.036],
    sole: 0.011, dips: 0, leans: [5, 8.5], cuts: [0.4, 0.8], reach: 0.13, rate: [1.9, 0.36], between: [-2, -1, 1.6, 3.2],
    walk: { lands: [0.52, 0.45, 1, 0.97], stays: [0.58, 0.5], lifts: [0.022, 0.03] }, trot: { lands: [0.52, 0.45, 1, 0.97], stays: [0.56, 0.5], lifts: [0.022, 0.034] }, run: { lands: [0.6, 0.52, 1.03, 1], stays: [0.15, 0.17], lifts: [0.04, 0.045] },
    leaps: [0.042, 0.021, 0.9], turns: [0, 0, 0, 0, 0.05, 0.1, 0.3, 0.55], nape: [0.004, 0.002],
    poses: {
      stands: { hips: 0.092, shoulders: 0.088, hind: 0.052, fore: 0.012, heel: 1.36, wrist: 0.05, bent: 1.25, neck: 0.75, nod: -0.28 },
      looks: { hips: 0.082, shoulders: 0.128, hind: 0.05, fore: -0.004, heel: 1.42, wrist: 0, bent: 0.9, neck: 1.2, nod: -0.05 },
      rears: { hips: 0.088, shoulders: 0.205, hind: 0.045, fore: 0.06, heel: 1.42, wrist: 1.1, bent: 0.55, neck: 1.35, nod: 0.02, hangs: 0.085 },
      grazes: { hips: 0.098, shoulders: 0.07, hind: 0.05, fore: 0.006, heel: 1.36, wrist: 0.1, bent: 1.15, neck: 0.1, nod: -0.95 },
      washes: { hips: 0.084, shoulders: 0.15, hind: 0.045, fore: 0.05, heel: 1.42, wrist: 1.1, bent: 1.05, neck: 0.55, nod: -0.75, hangs: 0.055 },
      lies: { hips: 0.062, shoulders: 0.064, hind: 0.04, fore: 0.028, heel: 1.5, wrist: 1.45, bent: 0.5, neck: 0.75, nod: -0.12 },
      runs: { hips: 0.105, shoulders: 0.102, hind: 0.012, fore: 0.004, heel: 0.5, wrist: 0.05, bent: 0.5, neck: 0.55, nod: -0.22 },
    },
  },
};

const mix = (a, b, s) => a + (b - a) * s;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const soft = (x) => { const s = clamp(x, 0, 1); return s * s * (3 - 2 * s); };
const share = (x) => x - Math.floor(x);
const around = (a) => ((a % TAU) + 1.5 * TAU) % TAU - TAU / 2;

/** How many strides it makes in a second at such a speed. */
export const beat = (kind, speed) => FRAMES[kind].rate[0] * Math.max(0.35, speed) ** FRAMES[kind].rate[1];

/** The joint between two bones that reach from [ax, ay] to [cx, cy], in the plane of ahead and up; `way`: to which side it points. */
function joint(ax, ay, cx, cy, one, two, way) {
  const dx = cx - ax, dy = cy - ay, far = Math.max(1e-4, Math.hypot(dx, dy)), d = Math.min(0.999 * (one + two), Math.max(far, 1.001 * Math.abs(one - two)));
  const along = (one * one - two * two + d * d) / (2 * d), out = way * Math.sqrt(Math.max(0, one * one - along * along));
  return [ax + (along * dx - out * dy) / far, ay + (along * dy + out * dx) / far];
}

/**
 * One of them. step() goes by what it is told: `x`, `z`, `way`; `speed`, m/s, and `turn`, radians/s; `phase` of its stride; `size`; `pose`, one of those above, and how
 * fast it takes that on, `rate`; `yaw`, where it looks, and `nods`, how much farther up; `reaches`: its mouth goes down to the ground; `leap`: how high it leaps. `ground(x, z)`: how high that is.
 */
export function makeStride(kind, ground = (x, z) => land.at(x, z)[0]) {
  const frame = FRAMES[kind], { rear, step, neck: first, hip, shoulder, sole, leans, reach, cuts, poses } = frame, middle = (hip[0] + shoulder[0]) / 2, between = shoulder[0] - hip[0];
  const row = new Float32Array(4 * WIDE), spine = Array.from({ length: LINE }, () => [0, 0, 0]), tilts = new Float32Array(LINE), yaws = new Float32Array(LINE);
  const feet = [[shoulder, 1], [shoulder, -1], [hip, 1], [hip, -1]].map(([girdle, side], n) => ({ girdle, side, hind: n > 1, x: 0, z: 0, y: 0, low: 0, lift: 0, s: 1, air: false, since: 0, from: [0, 0, 0], far: false }));
  const now = { ...poses.stands, hangs: 0, lies: 0, high: 0, slope: 0, aside: 0, runs: 0, trots: 0, dips: 0 };
  let begun = false;

  const stride = {
    row, feet, now,
    landed: [],                     // the feet that came down since the last step
    nose: [0, 0, 0],                // where that is, from where you stand

    /** It is somewhere else all of a sudden. */
    place() { begun = false; },

    step(one, you, dt, t) {
      const { x, z, way, speed, turn = 0, size = 1, phase, rate = 5 } = one, c = Math.cos(way), s = Math.sin(way), want = poses[one.pose] ?? poses.stands, eased = begun ? 1 - Math.exp(-rate * dt) : 1;
      for (const key in want) now[key] += (want[key] - now[key]) * eased;
      now.hangs += ((want.hangs ?? 0) - now.hangs) * eased;
      now.lies = soft((0.8 * poses.stands.hips - now.hips) / (0.3 * poses.stands.hips));
      const [walks, trotting, gallops, running] = frame.between, moves = soft(speed / 0.35), runs = soft((speed - gallops) / (running - gallops)), trots = soft((speed - walks) / (trotting - walks)) * (1 - runs), strolls = 1 - runs - trots;
      Object.assign(now, { runs, trots });
      stride.landed = [];
      const gait = (get) => strolls * get(frame.walk) + trots * get(frame.trot) + runs * get(frame.run), [bob_, rocks, bends] = frame.leaps, bob = bob_ * (one.leap ?? 1), beats = beat(kind, speed);
      const at = (ahead, right) => [x - you.x + ahead * c - right * s, z - you.z + ahead * s + right * c];

      // Every foot is on the ground, or on its way to where it lands next.
      feet.forEach((foot, n) => {
        const { girdle, side, hind } = foot, stays = gait((g) => g.stays[hind ? 1 : 0]), lands = gait((g) => g.lands[n]), drift = hind ? now.hind : now.fore, out = side * (girdle[2] + 0.006) * (1 - 0.4 * runs);
        const [hx, hz] = at(size * (girdle[0] + drift - (hind ? 0 : 0.0)), size * out), on = Math.min(reach * size, 0.5 * speed * stays / beats) * moves, curve = way + 0.5 * turn * stays / beats, gx = hx + on * Math.cos(curve), gz = hz + on * Math.sin(curve);
        const there = share(phase - lands), low = () => ground(foot.x - you.x, foot.z - you.z);
        if (!begun) { Object.assign(foot, { x: hx + you.x, z: hz + you.z, air: false, s: 1, lift: 0 }); foot.y = foot.low = low(); }
        const off = Math.hypot(foot.x - you.x - hx, foot.z - you.z - hz);
        if (moves > 0.5) {
          const flies = there > (foot.air ? foot.since : foot.far ? 0.45 * stays : stays);
          if (flies && !foot.air) Object.assign(foot, { air: true, from: [foot.x, foot.z, foot.y], s: 0, since: Math.min(there, stays) });
          if (foot.air) foot.s = flies ? Math.max(foot.s, (there - foot.since) / (1 - foot.since)) : 1;
        } else {                    // standing about, it takes a step where it has to
          const other = feet[n ^ 1], cross = feet[(n + 2) % 4];
          if (!foot.air && off > 0.13 * between && !other.air && (kind === 'rabbit' || !cross.air)) Object.assign(foot, { air: true, from: [foot.x, foot.z, foot.y], s: 0, since: 0 });
          if (foot.air) foot.s = Math.min(1, foot.s + dt / (kind === 'deer' ? 0.32 : 0.16));
        }
        if (!foot.air && vacuum.amplitude < 1) foot.y = foot.low = low(); // the ground goes down under it
        if (foot.air) {
          const e = soft(foot.s);
          foot.x = mix(foot.from[0], gx + you.x, e);
          foot.z = mix(foot.from[1], gz + you.z, e);
          foot.low = low();
          foot.lift = size * Math.sin(Math.PI * foot.s) * gait((g) => g.lifts[hind ? 1 : 0]) * (moves > 0.5 ? 1 : 0.6);
          foot.y = Math.max(foot.low, mix(foot.from[2], foot.low, e)) + foot.lift;
          if (foot.s >= 1) {
            Object.assign(foot, { air: false, lift: 0, y: foot.low });
            if (begun) stride.landed.push({ x: foot.x, z: foot.z, way: [c, s], hind, side });
          }
        }
      });

      // Its trunk rides on them: up and down twice in a stride as it trots, once as it leaps, and then it rocks and bends as well.
      const [fore, back] = [shoulder, hip].map((girdle) => ground(...at(size * girdle[0], 0))), wave = TAU * phase, k = begun ? 1 - Math.exp(-(9 + 5 * runs) * dt) : 1;
      now.high += ((fore + back) / 2 - now.high) * (begun ? Math.min(1, k * (1 + 0.4 * speed)) : 1);
      now.slope += (fore - back - now.slope) * k;
      const hops = kind === 'rabbit' ? moves * (1 - runs) : 0, rises = re(0.65 * bob * runs, wave - TAU * 0.4) + re(0.35 * bob * runs, 2 * wave - TAU * 0.8) + re(0.012 * trots * moves * between / 0.42, 2 * wave - 0.9) + hops * 0.014 * Math.sin(Math.PI * share(phase)) ** 2, breath = re(0.0025 * between, 1.9 * t + 7 * x);
      const rock = re(rocks * runs, wave - TAU * 0.2) + hops * re(0.012, wave - TAU * 0.3), arch = now.bent + re(bends * runs, wave - TAU * 0.94) - hops * re(0.35, wave - TAU * 0.45);
      const hips = now.high - now.slope / 2 + size * (now.hips + rises - rock + breath), shoulders = now.high + now.slope / 2 + size * (now.shoulders + rises + rock + breath), pitch = Math.asin(clamp((shoulders - hips) / (between * size), -0.97, 0.97));

      // From one point of the line to the next: how steeply, and which way. It bends into a turn.
      now.aside += (clamp(around((one.yaw ?? way) - way), -2.2, 2.2) - now.aside) * (begun ? 1 - Math.exp(-7 * dt) : 1);
      const up = clamp(now.neck + now.dips + (one.nods ?? 0) * 0.4 - 0.22 * runs * (kind === 'deer' ? 1 : 0) + re(0.06 * moves * strolls, 2 * wave + 0.6) + re(0.1 * runs, wave - 2.2), -1.45, 1.5);
      for (let k = 0, yaw = way; k < LINE - 1; k++) {
        const n = k < first ? 0 : k === first ? 0.7 : 1, bend = k < first ? arch * (k - (first - 1) / 2) * -0.16 : 0;
        yaw += now.aside * frame.turns[k];
        tilts[k] = mix(pitch + bend, up, n);
        yaws[k] = yaw + 0.05 * turn * (k - 3) * (1 - 0.5 * runs);
      }
      // where hip and shoulder are on the line, that is as high as they should be
      const root = (middle - rear) / step, base = Math.floor(root), f = root - base, [mx, mz] = at(size * middle, 0), d = step * size;
      const go = (from, k, long) => { const flat = long * Math.cos(tilts[k]); return [from[0] + flat * Math.cos(yaws[k]), from[1] + long * Math.sin(tilts[k]), from[2] + flat * Math.sin(yaws[k])]; };
      spine[base] = go([mx, (hips + shoulders) / 2 + 0.32 * d * Math.abs(arch), mz], base, -f * d);
      for (let k = base; k < LINE - 1; k++) spine[k + 1] = go(spine[k], k, d);
      for (let k = base - 1; k >= 0; k--) spine[k] = go(spine[k + 1], k, -d);
      spine.forEach(([px, py, pz], k) => row.set([px, py, pz, k ? (yaws[k - 1] + yaws[Math.min(LINE - 2, k)]) / 2 : yaws[0]], 4 * k));

      // Each leg, from the foot up, in the plane that it swings in.
      feet.forEach((foot, n) => {
        const { girdle, side, hind } = foot, bones = hind ? frame.hind : frame.fore, place = (girdle[0] - rear) / step, k = Math.floor(place), g = place - k, tilt = tilts[k];
        const base = [0, 1, 2].map((m) => mix(spine[k][m], spine[k + 1][m], g)), low = girdle[1] * size, out = girdle[2] * side * size, top = [base[0] + low * Math.sin(tilt) * c - out * s, base[1] - low * Math.cos(tilt), base[2] + low * Math.sin(tilt) * s + out * c];
        const [one_, two, three, four] = bones.map((v) => v * size), hangs = hind ? 0 : soft(now.hangs / 0.05);
        let fx = foot.x - you.x, fy = foot.y + sole * size, fz = foot.z - you.z;
        if (hangs) {                // it holds its forefeet before its chest
          const washing = one.pose === 'washes' ? re(0.018, TAU * 2.6 * t + (side > 0 ? 0 : 0.9)) : 0, ahead = size * (now.hangs * 0.75 + (one.pose === 'washes' ? 0.012 : 0)), under = size * (one.pose === 'washes' ? 0.012 - washing : 0.052);
          [fx, fy, fz] = [mix(fx, top[0] + c * ahead + s * side * 0.006 * size, hangs), mix(fy, top[1] - under, hangs), mix(fz, top[2] + s * ahead - c * side * 0.006 * size, hangs)];
        }
        // seen from the side, from where it is hung up: ahead and up
        let ba = (fx - top[0]) * c + (fz - top[2]) * s, bh = fy - top[1];
        const whole = one_ + two + three, aside = (fz - top[2]) * c - (fx - top[0]) * s, wide = clamp(aside, -0.42 * whole, 0.42 * whole), fold = foot.air ? Math.sin(Math.PI * foot.s) : 0, posed = now.lies;
        const hung = clamp(0.3 * ba, -0.17 * one_, 0.17 * one_) * (1 - posed) * (0.4 + 0.6 * runs), swing = clamp((ba - (hind ? now.hind : now.fore) * size) / size * leans[hind ? 1 : 0], hind ? -1.75 : -0.7, hind ? 0.5 : 0.6) * (1 - posed) * (1 - hangs);
        const heel = (hind ? now.heel : now.wrist) + swing - (hind ? 0.5 : 1.25) * fold * (kind === 'deer' ? 1 : 0.55);
        let aa = ba - three * Math.sin(heel), ah = bh + three * Math.cos(heel);
        const most = 0.995 * (one_ + two);
        foot.far = Math.abs(aside) > 0.36 * whole; // it is time for it to come along
        if (Math.hypot(aa - hung, ah) > most) { // the foot straightens, and if that is not enough comes along
          const long = Math.hypot(ba - hung, bh), pull = Math.max(0, 1 - 0.998 * (most + three) / long), turned = Math.sign((ba - hung) * ah - bh * (aa - hung)) || 1;
          foot.far ||= pull > 0.01 && ba < hung;
          ba += pull * (hung - ba);
          bh -= pull * bh;
          [aa, ah] = joint(hung, 0, ba, bh, most, three, turned);
        }
        const before = hind ? 1 : -1; // its knees point ahead, its elbows back
        let [ka, kh] = joint(hung, 0, aa, ah, one_, two, before);
        if (hind) {                 // it does not like to lift its knee that high, so its heel gives way, as far as that can
          const folded = 1.03 * Math.abs(two - three), under = foot.low + 0.4 * sole * size - top[1];
          for (let high = (kind === 'deer' ? -0.42 : -0.1) * one_; high < kh; high += 0.04 * one_) {
            const ahead = hung + Math.sqrt(one_ * one_ - high * high), heel_ = joint(ahead, high, ba, bh, two, three, -1), far = Math.hypot(ba - ahead, bh - high);
            if (far < folded || far > two + three || heel_[1] < under) continue;
            [ka, kh] = [ahead, high];
            [aa, ah] = heel_;
          }
        }
        const drop = Math.max(0.2 * one_, top[1] - 0.3 * low - (foot.low + 0.35 * sole * size));
        if (kh < -drop) {           // down on the ground with it, and its heel comes up instead, on whichever side of it the foot can be reached from there
          search: for (let deep = Math.min(drop, 0.999 * one_); deep < -kh; deep += 0.05 * one_) for (const to of [before, -before]) {
            const ahead = hung + to * Math.sqrt(Math.max(0, one_ * one_ - deep * deep)), far = Math.hypot(ba - ahead, bh + deep);
            if (far > 0.999 * (two + three) || far < 1.01 * Math.abs(two - three)) continue;
            [ka, kh] = [ahead, -deep];
            [aa, ah] = joint(ka, kh, ba, bh, two, three, -before);
            break search;
          }
        }
        const droop = mix(frame.dips, hangs ? -1.2 : hind || kind === 'rabbit' ? 0 : -Math.PI, posed) - (kind === 'deer' ? 1.5 : 0.9) * fold + 0.4 * (foot.air ? foot.s ** 3 : 0) + (foot.air ? 0 : Math.max(0, -swing) * (kind === 'deer' ? -0.35 : -0.5)), ta = ba + four * Math.cos(droop), th = bh + four * Math.sin(droop);
        const put = (m, a, h, down) => { const w = wide * down / whole, i = 4 * (ROW.legs + n * LEG + m); row[i] = top[0] + a * c - w * s; row[i + 1] = top[1] + h; row[i + 2] = top[2] + a * s + w * c; row[i + 3] = way; };
        // its flesh does not follow the bones round that corner, but cuts it
        const s_ = one_ / (one_ + two), [ma, mh] = [mix(ka, mix(hung, aa, s_), cuts[hind ? 1 : 0]), mix(kh, ah * s_, cuts[hind ? 1 : 0])];
        put(0, hung, 0, 0);
        put(1, (hung + ma) / 2, mh / 2, one_ / 2);
        put(2, ma, mh, one_);
        put(3, (ma + aa) / 2, (mh + ah) / 2, one_ + two / 2);
        put(4, aa, ah, one_ + two);
        put(5, ba, bh, whole);
        put(6, ta, th, whole);
      });

      // The head sits on the end of its neck, and looks where it likes to, as far as that can turn.
      const last = yaws[LINE - 2], yaw = last + clamp(around((one.yaw ?? way) - last), -0.8, 0.8), nod = clamp(now.nod + (one.nods ?? 0) + re(0.03 * moves * strolls, 2 * wave), up - 1.9, up + 0.45), tip = one.tips ?? 0;
      const [cn, sn, cy, sy, ct, st] = [Math.cos(nod), Math.sin(nod), Math.cos(yaw), Math.sin(yaw), Math.cos(tip), Math.sin(tip)], X = [cn * cy, sn, cn * sy], upward = [-sn * cy, cn, -sn * sy], Z = [-sy * ct + upward[0] * st, upward[1] * st, cy * ct + upward[2] * st];
      const Y = [Z[1] * X[2] - Z[2] * X[1], Z[2] * X[0] - Z[0] * X[2], Z[0] * X[1] - Z[1] * X[0]], [na, nh] = frame.nape, from = spine[LINE - 1].map((v, m) => v + size * (na * X[m] + nh * Y[m]));
      row.set([...from, size, ...X, size * (one.head ?? 1), ...Z, 0], 4 * ROW.skull); // (a fawn's is large for it)
      const muzzle = kind === 'deer' ? [0.16, -0.012] : [0.062, -0.008];
      stride.nose = from.map((v, m) => v + size * (muzzle[0] * X[m] + muzzle[1] * Y[m]));
      // its mouth finds the ground, on whatever slope it stands
      const over = one.reaches ? stride.nose[1] - ground(stride.nose[0], stride.nose[2]) - 0.03 * size : 0;
      now.dips = one.reaches ? clamp(now.dips - over * (begun ? 1 - Math.exp(-6 * dt) : 0.8) / (0.33 * size * between / 0.42), -0.7, 0.5) : now.dips * (1 - eased);
      begun = true;
      return stride;
    },
  };
  return stride;
}
