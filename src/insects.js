import { BufferAttribute, CustomBlending, DoubleSide, InstancedBufferGeometry, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial } from 'three';
import { hours } from './hours.js';
import { LANDS, lands } from './isle.js';
import { film, lightGLSL } from './light.js';
import { psiGLSL, re, scatter, TAU } from './psi.js';
import { hazeGLSL } from './sky.js';
import { makeSlots, send } from './slots.js';
import { weather } from './weather.js';
import { land, mirrorGLSL, shared, sunlit } from './world.js';

// Butterflies by day, and fireflies by night.
//
// Where butterflies are blue, nothing on them is: light is thrown back by many thin layers, and which waves of it agree depends on where
// you look from. The eyes on the wings of a peacock are rings such as Newton saw between two lenses.
//
// Each firefly is a clock that flashes when it strikes. Each sees the others, and where they are ahead, it hurries, and where they are
// behind, it waits. If that pull is stronger than what makes them different, they all come to strike as one. (Kuramoto found that
// in 1975.) They mind each other the more, the less there is that disturbs them.

const FLIERS = 14, GLOWS = 96;    // at once
const WING = 0.072;               // m, from the body to the tip: as large as they come, for you to see them
const NEAR = 11, AFAR = 13;       // m, how far from you they live, and come from
const AWAY = 19;                  // m, how far fireflies do
const SPAN = TAU / 2.5;           // radians/s: how fast the clock of a firefly goes, and how much that differs
const APART = 0.15;

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const around = (a) => ((a % TAU) + 1.5 * TAU) % TAU - TAU / 2;
/** From 0 to 1 as x goes from a to b, like a swell. */
const swell = (x, a, b) => Math.sin(TAU / 4 * clamp((x - a) / (b - a), 0, 1)) ** 2;

// Of each: how large it is; what its wings are above, about their edges and beneath, as [film, strength, brightness]; how broad those edges
// are, and how much there is of white dots in them, of eyes, and of that blue; and where one likes to live.
export const KINDS = [
  { name: 'a blue', size: 0.8, coats: [[640, 0.95, 1.1], [430, 0.2, 0.05], [372, 0.32, 0.75]], marks: [0.1, 0.25, 0, 1], likes: { meadow: 1, heath: 1.4, dunes: 1 } },
  { name: 'a brimstone', size: 1.12, coats: [[888, 0.96, 1.25], [884, 0.9, 1], [866, 0.72, 0.95]], marks: [0.04, 0, 0, 0], likes: { meadow: 1, wood: 1 } },
  { name: 'a tortoiseshell', size: 0.95, coats: [[946, 0.97, 0.95], [430, 0.3, 0.09], [392, 0.55, 0.42]], marks: [0.17, 1, 0.12, 0], likes: { meadow: 1, heath: 0.5 } },
  { name: 'a white', size: 1.08, coats: [[300, 0.12, 3.4], [430, 0.15, 0.12], [340, 0.3, 2]], marks: [0.09, 0, 0, 0], likes: { meadow: 1, wood: 0.5, marsh: 1 } },
  { name: 'a peacock', size: 1.18, coats: [[474, 0.98, 0.66], [372, 0.3, 0.34], [430, 0.3, 0.05]], marks: [0.1, 0, 1, 0], likes: { meadow: 1.1, heath: 0.5 } },
  { name: 'a grayling', size: 0.9, coats: [[404, 0.62, 0.42], [420, 0.4, 0.16], [380, 0.42, 0.44]], marks: [0.16, 0.5, 0.35, 0], likes: { meadow: 0.5, heath: 1.5, dunes: 1.2 } },
];
const GLOW = 9;                   // the kind of what is nothing but light

function shape() {
  const corners = [], index = [], geometry = new InstancedBufferGeometry();
  for (const part of [0, 1, 2]) {
    const at = corners.length / 3;
    for (const [a, b] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) corners.push(a, b, part);
    index.push(at, at + 1, at + 2, at + 1, at + 3, at + 2);
  }
  geometry.setAttribute('corner', new BufferAttribute(new Float32Array(corners), 3));
  geometry.setIndex(index);
  return geometry;
}

/** How bright a firefly is when its clock stands there. */
const flash = (theta) => Math.exp(3.6 * (Math.cos(theta) - 1));

const six = (of) => ({ value: KINDS.flatMap(of) }), colour = ([nm, v, bright]) => film(nm, v).map((c) => c * bright);
const material = () => new ShaderMaterial({
  side: DoubleSide, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, // what covers something, and what only adds light
  uniforms: { ...shared, uAbove: six(({ coats }) => colour(coats[0])), uEdge: six(({ coats }) => colour(coats[1])), uBelow: six(({ coats }) => colour(coats[2])), uMarks: six(({ marks }) => marks), uGlow: { value: film(862) } },
  vertexShader: /* glsl */ `
    ${psiGLSL}${hazeGLSL}${mirrorGLSL}
    uniform vec3 uEye, uLamp, uAbove[${KINDS.length}], uEdge[${KINDS.length}], uBelow[${KINDS.length}];
    uniform vec4 uMarks[${KINDS.length}];
    uniform float uPixel;
    attribute vec3 corner;    // along the body, -1..1; out from it, 0..1; its wings, 0 and 1, and the body itself, 2
    attribute vec4 place;     // where it is; how long a wing is, m, or how large a glow
    attribute vec4 pose;      // which way it heads, how far up, and how far up its wings are, radians; and what it is
    attribute vec2 state;     // how much sun gets there, or how bright it glows; how much there is of it
    varying vec3 vAt;         // where on a wing, along and out; what it is: 0 a wing, 1 a body, 2 a glow
    varying vec4 vAbove, vEdge, vBelow; // its colours, and how much there is of dots, of eyes, and of blue
    varying vec4 vHaze;
    varying vec3 vLight;      // how squarely you look at the wing, how squarely the sun shines on it, and how much there is of that or of a glow
    varying float vBroad;     // how broad its edges are
    void main() {
      bool glows = pose.w > ${(GLOW - 0.5).toFixed(1)};
      int kind = int(min(pose.w, ${(KINDS.length - 1).toFixed(1)}) + .5);
      vec3 v = place.xyz - uEye, at = place.xyz;
      float away = length(v), size = place.w * state.y * uPsi;
      v /= away;
      vec2 way = psi(1., pose.x), rise = psi(1., pose.y);
      vec3 right = vec3(-way.y, 0., way.x), ahead = vec3(way.x * rise.x, rise.y, way.y * rise.x), up = cross(right, ahead);
      vLight = vec3(0., 0., state.x);
      if (glows) {               // a disc that faces you, and never smaller than a few pixels, but paler then
        float wide = max(size, 5. * uPixel * away);
        vec3 e = normalize(cross(v, vec3(0., 1., 0.))), u = cross(e, v);
        vAt = vec3(corner.x, 2. * corner.y - 1., 2.);
        at += wide * (e * vAt.x + u * vAt.y) * step(corner.z, .5);
        vLight.z *= size / wide;
      } else if (corner.z < 1.5) { // the farther wing first
        float side = (dot(v, right) > 0. ? 1. : -1.) * (corner.z < .5 ? 1. : -1.);
        vec2 lift = psi(1., pose.z);
        vec3 out_ = lift.x * right * side + lift.y * up, n = side * cross(out_, ahead);
        vAt = vec3(1.05 * corner.x, 1.06 * corner.y, 0.);
        at += size * (vAt.x * ahead + vAt.y * out_);
        vLight.xy = vec2(-dot(v, n), dot(uLamp, n));
      } else {
        vec3 across = normalize(cross(ahead, v));
        vAt = vec3(.62 * corner.x, .34 * (2. * corner.y - 1.), 1.);
        at += size * (vAt.x * ahead + vAt.y * across);
        vLight.y = .6;
      }
      vec4 marks = uMarks[kind];
      vBroad = marks.x;
      vAbove = vec4(uAbove[kind], marks.y); vEdge = vec4(uEdge[kind], marks.z); vBelow = vec4(uBelow[kind], marks.w);
      vHaze = haze(at - uEye, glows ? 0. : state.x);
      gl_Position = projectionMatrix * viewMatrix * vec4(at.x, mirrored(at.y), at.z, 1.);
    }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}${lightGLSL}
    uniform float uBeam, uFill, uMirror;
    uniform vec3 uGlow;
    varying vec3 vAt, vLight;
    varying vec4 vAbove, vEdge, vBelow, vHaze;
    varying float vBroad;
    void main() {
      vec2 q = vAt.xy;
      float r = length(q), soft = 1.3 * fwidth(r) + 1e-4, there;
      vec3 coat, light;
      if (vAt.z > 1.5) {             // light, and nothing else
        light = uGlow * vLight.z * (1.6 * packet(60., psi(1., min(1., r)).x) + .13 * pow(.5 + .5 * cos(.5 * TAU * min(1., r)), 2.)) * vHaze.a;
        vec3 seen = pow(1. - exp(-uPupil * light), vec3(1. / 2.2)); // bright enough for you to see its colour in the dark
        gl_FragColor = vec4(seen, uMirror < 0. ? max(seen.r, seen.g) : 0.);
        return;
      }
      if (vAt.z > .5) {              // its body, and two feelers
        float s = q.x, thick = s < .3 ? .052 * sqrt(max(0., 1. - (s + .1) * (s + .1) / .17)) : 0., feeler = abs(abs(q.y) - .62 * (s - .28)), tip = (s - .572) / .034, knob = max(.012 * step(s, .572), .026 * sqrt(max(0., 1. - tip * tip)));
        there = max(thick > 0. ? smoothstep(soft, -soft, abs(q.y) - thick) : 0., s > .28 && s < .606 ? smoothstep(soft + knob, 0., feeler) * min(1., .03 / soft) : 0.);
        coat = vEdge.rgb * (1.3 + .5 * cos(60. * s)) + .012 * uPsi;
        light = coat * (uFill + 1.1 * uBeam * vLight.z);
      } else {                       // two wings on either side: a pointed one, and a round one behind it
        float a = atan(q.x, q.y + 1e-4), front = packet(a > .74 ? 8. : 1.75, cos(a - .74)), back = .76 * packet(2.4, cos(a + .62)) * (1. + .03 * cos(15. * a)), rim = max(front, back), s = r / max(rim, .02);
        there = smoothstep(soft, -soft, r - rim) * step(0., q.y);
        bool above = vLight.x > 0.;
        float fine = smoothstep(.5, .16, soft), vein = packet(26., cos(front > back ? 11. * (a - .74) : 9. * (a + .62))) * smoothstep(.15, .5, s) * fine;
        float edge = smoothstep(1. - vBroad - .06, 1. - .6 * vBroad, s + .02 * cos(13. * a));
        coat = above ? vAbove.rgb : vBelow.rgb;
        float glance = abs(vLight.x), sheen = 0.;
        if (above && vBelow.a > .5) { // layers: the way through them is the shorter the more aslant you look
          float inside = sqrt(1. - (1. - glance * glance) / 5.);
          coat = film(656. * inside, .95) * (.75 + .5 * cos(26. * a) * cos(34. * r) * fine * .2);
          sheen = .55 * packet(7., glance);
        }
        coat = mix(coat, above ? vEdge.rgb : .7 * vBelow.rgb, edge * (above ? 1. : .5)) * (1. - (above ? .3 : .22) * vein);
        // white dots in the dark edge; beneath, rings of dark
        float dots = packet(5., cos(17. * a)) * packet(4., cos(9. * (s - .9))) * fine;
        coat = mix(coat, film(300., .1) * 2.4, dots * vAbove.a * edge * (above ? .9 : 0.));
        if (!above) coat *= 1. - .5 * packet(7., cos(20. * q.x) * cos(20. * q.y + 1.)) * fine * step(vEdge.a, .9);
        // the eyes: rings of a film that grows thicker outwards
        vec2 one = (q - .7 * vec2(sin(.72), cos(.72))) / .2, other = (q - .55 * vec2(sin(-.66), cos(-.66))) / .17;
        float d = min(dot(one, one), dot(other, other));
        if (above && d < 1.4) coat = mix(coat, film(50. + 560. * d, .94) * mix(1., .3, smoothstep(.8, 1.1, d)), vEdge.a * smoothstep(1.4, 1.05, d) * fine);
        // light falls on it from one side, and shines through it to the other
        float facing = vLight.y * (above ? 1. : -1.);
        light = coat * (uFill * .7 + uBeam * vLight.z * (facing > 0. ? .25 + .85 * facing : .22 - .5 * facing)) + coat * sheen * uBeam * vLight.z;
      }
      gl_FragColor = vec4((encode(mix(vHaze.rgb, light, vHaze.a)) + dither(gl_FragCoord.xy)) * there, there);
    }`,
});

export function makeInsects() {
  const geometry = shape(), slots = makeSlots(geometry, FLIERS + GLOWS, { place: 4, pose: 4, state: 2 }), mesh = new Mesh(geometry, material());
  mesh.frustumCulled = false;
  mesh.renderOrder = 1.6;
  geometry.instanceCount = 0;
  const swarm = Array.from({ length: GLOWS }, (_, n) => ({ own: TAU * scatter(n * 3.7 + 1), theta: TAU * scatter(n * 5.3 + 2), pace: SPAN * (1 + APART * (2 * scatter(n * 7.9 + 3) - 1)), high: 0.35 + 1.5 * scatter(n * 2.3 + 4) ** 1.5, x: Infinity, z: 0, ground: 0, shown: 0 }));
  let fliers = [], dice = 0, next = 0, visit = 0, count = 0;
  const chance = () => scatter(dice++ * 1.618 + 2.7);

  /** A flower that nobody sits on yet, at least and at most so far from a place, and at least so far from you; mostly one that you look at. */
  function flower({ sweet }, { x, z }, least, most, you, clear) {
    const ahead = chance() < 0.75 ? 34 : 0, ax = -Math.sin(you.yaw), az = -Math.cos(you.yaw);
    for (let k = 0; k < 48 && sweet.length; k++) {
      const tuft = sweet[Math.floor(chance() * sweet.length)], far = Math.hypot(tuft.x - x, tuft.z - z), dx = tuft.x - you.x, dz = tuft.z - you.z, off = Math.hypot(dx, dz);
      if (k < ahead && dx * ax + dz * az < 0.85 * off) continue;
      if (far > least && far < most && off > clear && off < NEAR && !fliers.some((one) => one.tuft === tuft)) return { tuft, stalk: Math.floor(2.99 * chance()) };
    }
    return null;
  }

  /** Another one comes. Which kind it is depends on where you are. */
  function come(plants, you, t) {
    const spot = flower(plants, you, 2.6, 8, you, 2.6);
    if (!spot) return;
    const from = Math.atan2(spot.tuft.z - you.z, spot.tuft.x - you.x) + 1.2 * chance() - 0.6, x = you.x + AFAR * Math.cos(from), z = you.z + AFAR * Math.sin(from);
    const shares = lands(you.x, you.z), fits = KINDS.map(({ likes }) => LANDS.reduce((sum, name, n) => sum + shares[n] * (likes[name] ?? 0), 0.02));
    let draw = chance() * fits.reduce((sum, v) => sum + v), kind = 0;
    while (kind < KINDS.length - 1 && (draw -= fits[kind]) > 0) kind++;
    fliers.push({ ...spot, kind, own: TAU * chance(), x, z, y: land.survey(x, z)[0] + 0.7 + 0.8 * chance(), vx: 0, vy: 0, vz: 0, way: from + TAU / 2, nose: 0.15, wings: 1, phase: 0, mode: 'flies', until: 0, shown: 0, leaves: false, sun: 1, seen: 0 });
  }

  /** What a butterfly does. */
  function act(one, plants, you, knee, t, dt) {
    const { own } = one, dx = one.x - you.x, dz = one.z - you.z, away = Math.hypot(dx, dz), shy = (1.2 + 0.5 * you.pace) * (1 - 0.97 * you.quiet), guest = one.tuft === null;
    const goal = guest ? knee : plants.tip(one.tuft, one.stalk, you, t);
    if (one.mode === 'sits') {
      if (t > one.until || (guest ? you.sat < 1 : away < shy) || weather.rain > 0.3) { // off to another flower
        const spot = flower(plants, one, 1.2, 9, you, guest || away < shy ? 2.5 : shy + 0.4) ?? flower(plants, you, 3, NEAR, you, 3);
        if (guest) visit = t + 45 + 60 * chance();
        if (spot) Object.assign(one, spot, { mode: 'flies', vy: 1.1 });
        else one.leaves = true;
        return;
      }
      Object.assign(one, { x: you.x + goal[0], y: goal[1] + 0.012, z: you.z + goal[2] });
      one.nose += (0.12 - one.nose) * (1 - Math.exp(-6 * dt));
      const opens = 0.92 + re(0.56, TAU * t / 3.7 + own + 1.2 * Math.cos(TAU * t / 11 + own)); // it suns itself
      one.wings += (opens - one.wings) * (1 - Math.exp(-7 * dt));
      if (guest) one.way += around(Math.atan2(-Math.cos(you.yaw), -Math.sin(you.yaw)) - 0.5 - one.way) * (1 - Math.exp(-2 * dt));
      return;
    }
    // It knows where it wants to go, and three waves that agree on nothing carry it elsewhere.
    const ex = goal[0] - dx, ey = goal[1] + 0.012 - one.y, ez = goal[2] - dz, far = Math.hypot(ex, ey, ez), loose = clamp((far - 0.05) / 1.2, 0, 1), speed = Math.min(1.5, 0.12 + 2 * far);
    const ground = land.at(dx, dz)[0], cruise = Math.max(0, ground + 0.75 + re(0.3, 0.9 * t + own) - goal[1]), ease = 1 - Math.exp(-7 * dt);
    one.vx += (ex / (far + 1e-4) * speed + loose * (re(1.2, 5.3 * t + own) + re(0.8, 3.1 * t + 2.3 * own)) - one.vx) * ease;
    one.vz += (ez / (far + 1e-4) * speed + loose * (re(1.2, 4.7 * t + 1.7 * own) + re(0.8, 2.9 * t + 3.1 * own)) - one.vz) * ease;
    one.vy += (clamp(3.4 * (ey + loose * cruise), -1.2, 1.4) + loose * re(0.8, 8.1 * t + own) - one.vy) * ease;
    if (!guest && away < 1.8) for (const [way, off] of [['vx', dx], ['vz', dz]]) one[way] += off / (away + 0.1) * (1.8 - away) * 24 * dt; // around you, not through you
    one.x += one.vx * dt;
    one.y = Math.max(ground + 0.05, one.y + one.vy * dt);
    one.z += one.vz * dt;
    if (Math.hypot(one.vx, one.vz) > 0.1) one.way += around(Math.atan2(one.vz, one.vx) - one.way) * (1 - Math.exp(-8 * dt));
    one.nose += (0.3 + clamp(0.35 * one.vy, -0.4, 0.5) - one.nose) * (1 - Math.exp(-6 * dt));
    const glides = loose * swell(Math.cos(1.7 * t + 3 * own), 0.4, 0.75) * swell(-one.vy, -0.2, 0.3);
    one.phase = (one.phase + TAU * 9.5 * dt) % TAU;
    one.wings = 0.5 + re(1, one.phase) * (1 - 0.85 * glides);
    if (far < 0.035) Object.assign(one, { mode: 'sits', until: t + (guest ? 16 + 24 * chance() : 4 + 11 * chance()), vx: 0, vy: 0, vz: 0 });
  }

  /** Puts something where it is to be drawn. */
  function put(dx, y, dz, size, [way, nose, wings, kind], bright, shown) {
    slots.place.setXYZW(count, dx, y, dz, size);
    slots.pose.setXYZW(count, way, nose, wings, kind);
    slots.state.setXY(count++, bright, shown);
  }

  /** Whether fireflies like it at a place, and how high the ground is there. */
  function dwells(x, z) {
    const shares = lands(x, z), much = LANDS.reduce((sum, name, n) => sum + shares[n] * ({ wood: 1, meadow: 1, marsh: 0.9, heath: 0.35 }[name] ?? 0), 0);
    return much > 0.3 + 0.5 * chance() ? Math.max(0, land.survey(x, z)[0]) : null;
  }

  const insects = {
    mesh,
    order: 0,                      // how much the fireflies agree, 0..1
    lit: 0,                        // how many of them there are
    /** The butterflies: where they are, as offsets from you, and what they do. */
    get about() { return fliers.map(({ kind, mode, tuft, x, y, z }) => ({ kind, name: KINDS[kind].name, mode, guest: tuft === null, dx: x - from[0], y, dz: z - from[1] })); },
    /** The fireflies that glow just now, likewise. */
    get glows() { return swarm.filter(({ shown, theta }) => shown > 0.5 && flash(theta) > 0.2).map(({ x, z, ground, high }) => ({ dx: x - from[0], y: ground + high, dz: z - from[1] })); },

    /** `plants`: see plants.js. `knee`: where yours is, as an offset from you. */
    step(you, plants, knee, t, dt) {
      from = [you.x, you.z];
      count = 0;
      const high = shared.uSun.value[1], fair = swell(high, 0.09, 0.25) * (1 - weather.rain) * (1 - 0.7 * weather.gloom), wanted = Math.round(FLIERS * fair * Math.min(1, plants.sweet.length / 70));
      if (fliers.length < wanted && t > next) { next = t + 0.35; come(plants, you, t); }
      else if (fliers.length > wanted + 2 && t > next) { next = t + 1; fliers[0].leaves = true; }
      // whoever keeps still for long enough is a flower
      if (you.sat === 1 && you.quiet > 0.72 && t > visit && !fliers.some(({ tuft }) => tuft === null)) {
        const [near] = fliers.filter(({ leaves }) => !leaves).sort((a, b) => Math.hypot(a.x - you.x, a.z - you.z) - Math.hypot(b.x - you.x, b.z - you.z));
        if (near) Object.assign(near, { tuft: null, mode: 'flies' });
        visit = t + 20;
      }
      for (const one of fliers) {
        act(one, plants, you, knee, t, dt);
        const dx = one.x - you.x, dz = one.z - you.z;
        if (Math.hypot(dx, dz) > NEAR + 7) one.leaves = true;
        one.shown = clamp(one.shown + (one.leaves ? -1.4 : 1.4) * dt, 0, 1);
        if (!(one.seen > t)) { one.sun = sunlit(dx, one.y, dz); one.seen = t + 0.6 + 0.3 * chance(); }
        put(dx, one.y - (one.mode === 'flies' ? re(0.012, one.phase) : 0), dz, WING * KINDS[one.kind].size, [one.way, one.nose, one.wings, one.kind], one.sun, one.shown);
      }
      fliers = fliers.filter(({ leaves, shown }) => !leaves || shown > 0);

      // By night. How far do their clocks agree, and what do they agree on?
      const dark = swell(hours.night, 0.45, 0.85) * (1 - swell(weather.rain, 0.05, 0.3));
      let c = 0, s = 0, lit = 0;
      for (const { theta, shown } of swarm) if (shown > 0.3) { c += Math.cos(theta); s += Math.sin(theta); lit++; }
      const order = lit > 2 ? Math.hypot(c, s) / lit : 0, clock = Math.atan2(s, c), pull = 0.1 + 1.7 * you.quiet ** 1.5;
      Object.assign(insects, { order, lit });
      for (const [n, one] of swarm.entries()) {
        const { own } = one, out = n < dark * GLOWS;
        one.theta = (one.theta + (one.pace + pull * order * Math.sin(clock - one.theta)) * dt) % TAU;
        if (!out && one.shown <= 0) continue;
        if (Math.hypot(one.x - you.x, one.z - you.z) > AWAY + 1) {
          const r = Math.sqrt(6 + (AWAY * AWAY - 6) * chance()), a = TAU * chance(), x = you.x + r * Math.cos(a), z = you.z + r * Math.sin(a), ground = dwells(x, z);
          Object.assign(one, { shown: 0, x: ground === null ? Infinity : x, z, ground: ground ?? 0 });
          if (ground === null) continue;
        }
        one.shown = clamp(one.shown + (out ? 0.7 : -0.7) * dt, 0, 1);
        one.x += re(0.28, 0.37 * t + own) * dt;
        one.z += re(0.28, 0.29 * t + 2.1 * own) * dt;
        const bright = flash(one.theta), y = one.ground + one.high + re(0.12, 0.5 * t + own) + re(0.07, one.theta - 0.6); // it swings up as it glows
        if (bright > 0.004) put(one.x - you.x, y, one.z - you.z, 0.16, [0, 0, 0, GLOW], bright * one.shown, one.shown);
      }
      geometry.instanceCount = count;
      mesh.visible = count > 0;
      if (count) send(slots, count);
    },
  };
  let from = [0, 0];
  return insects;
}
