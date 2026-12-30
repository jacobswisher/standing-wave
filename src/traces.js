import {
  AddEquation, BufferAttribute, Camera, CustomBlending, HalfFloatType, InstancedBufferGeometry, LinearFilter, Mesh, OneFactor, Scene, ShaderMaterial,
  UnsignedByteType, WebGLRenderTarget,
} from 'three';
import { pouch } from './buried.js';
import { psiGLSL } from './psi.js';
import { floats } from './shade.js';
import { makeSlots, send } from './slots.js';
import { FURROW, POKE } from './strokes.js';
import { PAW, SHOE, STROKE } from './trails.js';
import { water } from './water.js';
import { soft } from './ways.js';
import { land, shared } from './world.js';

// Footprints, yours, those of others (see trails.js) and a dog's, the holes of crabs, and what you write with a stick (see pen.js).
// A print is a handful of wave packets of height. All of them are drawn into one map of the sand around you, which the ground reads like any other wave:
// [height, ∂x, ∂z], and how far they have flattened what the wind had drawn there.
//
// The map shrinks what is far, as your eyes do: r metres from its middle become r / (r + NEAR), times what
// brings REACH to 1.
const SEAL = 6, SEAT = 7;       // kinds of prints; for the others see trails.js and strokes.js
export const HOLE = 8, PRICKS = 9;
export const TOES = 12, SLOT = 13; // a rabbit's, and a deer's (10 and 11: see strokes.js)
const MOST = 3900;              // prints that are drawn at a time
const REACH = 30, NEAR = 6;     // m
const SLACK = 1;                // m, how far you may be from its middle
const SIZE = matchMedia('(pointer: coarse)').matches ? 1024 : 1536; // samples across it
const WASH = 0.5;               // s, for a wave to take one
const DRY = 0.45;               // m: no wave comes up so high
const SOLE = 0.15;              // m, how far from the middle of a foot it smooths what was written
const K = (REACH + NEAR) / REACH;

Object.assign(shared, { uTraces: { value: null }, uTraceAt: { value: [0, 0] } });

export const tracesGLSL = /* glsl */ `
uniform sampler2D uTraces;
uniform vec2 uTraceAt;
// Height and slope of the prints at p, far metres from you, and how flat it is there; dx, dy lead to the neighbouring samples.
vec4 traces(vec2 p, vec2 dx, vec2 dy, float far) {
  if (far > ${REACH - SLACK}.) return vec4(0.);
  p += uTraceAt;
  float r = length(p) + 1e-4, s = ${(K / 2).toFixed(6)} / (r + ${NEAR}.);
  vec2 bend = p / (r * (r + ${NEAR}.)), a = s * (dx - p * dot(bend, dx)), b = s * (dy - p * dot(bend, dy)), long_ = dot(a, a) > dot(b, b) ? a : b;
  // a pixel is longer than it is wide, and covers two or three samples, hardly ever more: from up at a kite, and then they even out
  float many = ${(SIZE / 4).toFixed(1)} * length(long_), even = smoothstep(${REACH - SLACK}., ${(0.6 * REACH).toFixed(1)}, far) / (1. + many * many * many * many);
  return .5 * even * (textureLod(uTraces, s * p + .5 - .25 * long_, 0.) + textureLod(uTraces, s * p + .5 + .25 * long_, 0.));
}
`;

export function makeTraces(renderer) {
  const fine = floats(renderer);
  const map = new WebGLRenderTarget(fine ? SIZE : 1, fine ? SIZE : 1, {
    type: fine ? HalfFloatType : UnsignedByteType, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter,
  });
  shared.uTraces.value = map.texture;

  const geometry = new InstancedBufferGeometry(), slots = makeSlots(geometry, MOST, { place: 4, foot: 3 }), { place, foot } = slots;
  geometry.setAttribute('corner', new BufferAttribute(new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), 2));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const mesh = new Mesh(geometry, new ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { uPsi: shared.uPsi },
    blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor,
    vertexShader: /* glsl */ `
      attribute vec2 corner;
      attribute vec4 place;    // from the middle of the map, and the way the toes point
      attribute vec3 foot;     // how deep, how large, and what kind: below 0 if it is a left one
      varying vec4 vPlace;
      varying vec3 vFoot;
      void main() {
        vPlace = place; vFoot = foot;
        float r = length(place.xy) + ${NEAR}., sample_ = r * r / ${(K * NEAR * SIZE / 2).toFixed(2)};
        vec2 on = corner * (foot.y * (abs(abs(foot.z) - ${STROKE}.) < .5 ? vec2(.12, .09) : vec2(.26, .17)) + .5 * sample_);
        vec2 at = place.xy + on.x * place.zw + on.y * vec2(-place.w, place.z);
        gl_Position = vec4(at * ${K.toFixed(6)} / (length(at) + ${NEAR}.), 0., 1.);
      }`,
    fragmentShader: /* glsl */ `
      ${psiGLSL}
      varying vec4 vPlace;
      varying vec3 vFoot;
      // Flat inside, steep at its edge: height and slope.
      vec3 dent(vec2 d, vec2 wide, float a) {
        d /= wide;
        float r = dot(d, d), h = psi(a, 0.).x * exp(-r * r);
        return vec3(h, -4. * r * h * d / wide);
      }
      // What was pushed aside stands around it.
      vec3 rim(vec2 p, vec2 wide, float a) {
        p /= wide;
        float h = psi(a, 0.).x * exp(-dot(p, p));
        return vec3(h, -2. * h * p / wide);
      }
      // A groove, or the heaps beside it. If the map is too coarse for it there, it is drawn wider and less deep.
      float coarse;            // m
      vec3 groove(vec2 p, vec2 wide, float a) {
        float w = length(vec2(wide.y, coarse));
        return rim(p, vec2(wide.x, w), a * wide.y / w);
      }
      // p: along the foot, and across it towards its inner side.
      vec3 print(vec2 p, float kind, bool toes) {
        if (kind > ${TOES - 0.5}) {
          if (kind < ${TOES + 0.5}) return dent(p - vec2(.006, 0.), vec2(.036, .0155), -1.) + dent(p - vec2(.034, .002), vec2(.015, .012), -.45) + rim(p, vec2(.066, .036), .28); // long, and deeper at the toes
          float half_ = p.y < 0. ? -1. : 1.; // two hooves side by side, pointed ahead
          p.y = abs(p.y);
          return (dent(p - vec2(-.002, .0105 - .1 * max(0., p.x)), vec2(.0245, .0085), -1.) + dent(p - vec2(.012, .0085), vec2(.012, .007), -.35) + rim(p, vec2(.05, .036), .3)) * vec3(1., 1., half_);
        }
        if (kind < 1.5) { // a shoe: heel, waist and sole
          return dent(p - vec2(-.1, .0), vec2(.04, .036), -1.) + dent(p - vec2(-.034, -.005), vec2(.047, .026), -.5) + dent(p - vec2(.055, .002), vec2(.077, .047), -.95)
               + rim(p, vec2(.17, .085), .38);
        }
        if (kind < 2.5) { // bare: heel, outer edge, ball, and five toes
          vec3 s = dent(p - vec2(-.09, .001), vec2(.041, .034), -1.) + dent(p - vec2(-.02, -.016), vec2(.062, .021), -.5)
                 + dent(p - vec2(.05, .001), vec2(.041, .047), -.9) + rim(p, vec2(.165, .08), .3);
          if (toes) s += dent(p - vec2(.113, .027), vec2(.02, .0165), -.85) + dent(p - vec2(.119, .0), vec2(.0135, .0105), -.7) + dent(p - vec2(.111, -.018), vec2(.0125, .01), -.65)
                       + dent(p - vec2(.099, -.034), vec2(.012, .01), -.6) + dent(p - vec2(.083, -.047), vec2(.0115, .01), -.55);
          return s;
        }
        if (kind < 3.5) { // a paw: a pad and four toes
          vec3 s = dent(p - vec2(-.012, 0.), vec2(.023, .029), -1.) + rim(p, vec2(.06, .055), .3);
          return s + dent(p - vec2(.027, .012), vec2(.0145, .0105), -.9) + dent(p - vec2(.027, -.012), vec2(.0145, .0105), -.9)
                   + dent(p - vec2(.009, .034), vec2(.0135, .0105), -.8) + dent(p - vec2(.009, -.034), vec2(.0135, .0105), -.8);
        }
        if (kind < 4.5) { // a hoof: deepest at the toe, and between its heels the frog leaves a ridge
          return dent(p, vec2(.066, .06), -.8) + dent(p - vec2(.03, 0.), vec2(.032, .05), -.3) + dent(p - vec2(-.045, 0.), vec2(.048, .014), .75) + rim(p, vec2(.125, .115), .3);
        }
        // strokes: as long as they are apart, such packets add up to an even line
        if (kind < 5.5) return groove(p, vec2(.032, .0165), -1.) + groove(p, vec2(.046, .038), .3);
        if (kind > ${FURROW - 0.5}) return kind > ${POKE - 0.5} ? rim(p, vec2(.021), -1.1) + rim(p, vec2(.044), .3) // the tip of a stick, pressed in,
          : groove(p, vec2(.082, .0145), -1.) + groove(p, vec2(.095, .034), .3);                                // or dragged along
        if (kind > 7.5) {
          // a crab's hole, and what came out of it
          if (kind < 8.5) return dent(p, vec2(.021, .024), -1.) + rim(p - vec2(.075, .0), vec2(.055, .045), .17) + rim(p, vec2(.046, .048), .07);
          // the tips of its legs, on either side of it
          if (abs(p.x) > .054) return vec3(0.);
          float side = step(0., p.y), row = abs(p.y) - .07 - .006 * side;
          return dent(vec2(mod(p.x + .015 * side, .036) - .018, row), vec2(.0045, .0075), -1.);
        }
        vec3 sides = vec3(1., 1., p.y < 0. ? -1. : 1.);
        p.y = abs(p.y);
        // where you sat
        if (kind > 6.5) return sides * (dent(p - vec2(0., .066), vec2(.095, .064), -1.) + rim(p, vec2(.15, .15), .35));
        // where a seal has come down: its belly, and the flippers beside it
        return sides * (dent(p, vec2(.18, .105), -.8) + dent(p - vec2(.04 + .4 * (p.y - .128), .128), vec2(.028, .014), -.42) + rim(p, vec2(.2, .14), .3));
      }
      void main() {
        vec2 q = gl_FragCoord.xy / ${(SIZE / 2).toFixed(1)} - 1.;
        float l = length(q), far = ${NEAR}. / (${K.toFixed(6)} - l);
        vec2 at = q * far, d = (at - vPlace.xy) / vFoot.y, way = vPlace.zw, across = vec2(-way.y, way.x) * sign(vFoot.z);
        // a sample is longer than it is wide, the farther the more: look along it
        float r = length(at) + ${NEAR}., long_ = r * r / ${(K * NEAR * SIZE / 2).toFixed(2)};
        vec2 along = at / (length(at) + 1e-4) * long_ / vFoot.y;
        bool line = abs(abs(vFoot.z) - ${STROKE}.) < .5 || abs(abs(vFoot.z) - ${(FURROW + POKE) / 2}) < 1.; // thin ones
        int n = int(clamp(long_ / .022, 1., 14.));
        coarse = .55 * long_;
        bool toes = r < 20.;
        vec3 s = vec3(0.);
        for (int i = 0; i < n; i++) {
          vec2 p = d + along * ((float(i) + .5) / float(n) - .5);
          s += print(vec2(dot(p, way), dot(p, across)), abs(vFoot.z), toes);
        }
        s /= float(n);
        float flat_ = min(1., max(0., -3.2 * s.x));
        // what a stick pushed aside covers the ripples along its way
        if (line) flat_ = max(flat_, .5 * rim(vec2(dot(d, way), dot(d, across)), vec2(.05, .046), 1.).x);
        flat_ *= smoothstep(0., .012, vFoot.x);
        s *= vFoot.x;
        s.yz /= vFoot.y;
        gl_FragColor = vec4(s.x, s.y * way + s.z * across, flat_);
      }`,
  }));
  mesh.frustumCulled = false;
  const scene = new Scene().add(mesh), camera = new Camera();
  // What is remembered, newest first: at most how much, how many seconds the wind needs for it, and how many frames it takes to look after all of it
  const kind = (marks, most, wind, turns) => ({ marks, most, wind, turns, turn: 0, waited: new Array(turns).fill(0) });
  const feet = kind([], 360, 260, 4), written = kind(pouch.written, 1200, 900, 16), dragged = kind([], 400, 260, 8), paws = kind([], 700, 220, 8), tracks = kind([], 640, 900, 16), yours = [feet, written, dragged, paws, tracks];
  const middle = { x: 0, z: 0 };    // of the map, in the world
  let due = Infinity;               // seconds until it must be drawn again
  let fresh = [];                   // what can be added to it as it is
  let shown = '';                   // what of the others' prints was drawn last
  let side = -1;                    // your foot that landed last
  let count = 0;
  renderer.domElement.addEventListener('webglcontextrestored', () => { due = 0; }); // a phone may take it away for a while

  function put({ x, z, way, deep, size, kind, side }, rest = 1) {
    const dx = x - middle.x, dz = z - middle.z;
    if (count === MOST || dx * dx + dz * dz > REACH * REACH || deep * rest < 0.0005) return;
    place.setXYZW(count, dx, dz, way[0], way[1]);
    foot.setXYZ(count++, deep * rest, size, kind * side);
  }
  /** Draws what was put there, on top of what there is, or on nothing. */
  function draw(onTop) {
    send(slots, count);
    geometry.instanceCount = count;
    count = 0;
    renderer.autoClear = !onTop;
    renderer.setRenderTarget(map);
    renderer.render(scene, camera);
    renderer.autoClear = true;
  }

  function add({ marks, most }, mark) {
    marks.unshift(mark);
    if (marks.length > most) marks.pop();
  }

  /** Lets wind and water at some of it, in this frame at one part of them. */
  function wear(some, you, dt) {
    const { marks, wind, turns, waited } = some, turn = some.turn = (some.turn + 1) % turns;
    for (let n = 0; n < turns; n++) waited[n] += dt;
    for (let n = marks.length - 1 - turn; n >= 0; n -= turns) {
      const mark = marks[n], ground = mark.ground ??= land.survey(mark.x, mark.z)[0];
      const under = ground < DRY && mark.deep > 0.0005 && water.at(mark.x - you.x, mark.z - you.z, ground)[0] > ground;
      mark.deep *= Math.exp(-waited[turn] / (under ? WASH : wind));
      if (under) { due = Math.min(due, 0.1); some.washed = true; }
    }
    waited[turn] = 0;
    if (turn === 0) for (let n = marks.length - 1; n >= 0; n--) if (marks[n].deep < 0.0005) marks.splice(n, 1); // it is gone
  }

  return {
    apart: mesh,                    // never in the world, but to be compiled with it

    /** A foot lands, and you face `yaw`. What was written there is smoothed. */
    print({ x, z, force }, you) {
      const ground = land.at(x - you.x, z - you.z)[0], wet = shared.uTide.value - ground > -0.16;
      side = -side;
      const way = you.yaw - 0.11 * side; // toes point outwards
      add(feet, { x, z, ground, side, kind: SHOE, size: 1, way: [-Math.sin(way), -Math.cos(way)], deep: (wet ? 0.024 : 0.04) * force * soft(x, z) });
      for (const { marks } of [written, dragged]) for (const mark of marks) if (Math.hypot(mark.x - x, mark.z - z) < SOLE) mark.deep *= 0.3;
      due = 0;
    },

    /** The feet of an animal come down: { x, z, way, side, deep }, and if it is no dog also { kind, size }. */
    tread(prints, you) {
      for (const { x, z, way, side: at, deep, kind = PAW, size = 1 } of prints) {
        if (land.rock(x - you.x, z - you.z)) continue;
        const mark = { x, z, way, side: at, deep, kind, size };
        add(kind === PAW ? paws : tracks, mark);
        fresh.push(mark);
      }
    },

    /** A seal comes down on the sand. */
    drag({ x, z, way, size }, you) {
      add(feet, { x, z, ground: land.at(x - you.x, z - you.z)[0], side: 1, kind: SEAL, size: 1.75 * size, way, deep: 0.055 * size });
      due = Math.min(due, 0.1);
    },

    /** You get up from where you sat, `back` metres behind your feet. */
    seat(you, back) {
      const s = Math.sin(you.yaw), c = Math.cos(you.yaw), x = you.x + back * s, z = you.z + back * c;
      if (land.rock(back * s, back * c)) return;
      add(feet, { x, z, ground: land.at(back * s, back * c)[0], side: 1, kind: SEAT, size: 1.35, way: [-s, -c], deep: 0.045 });
      due = 0;
    },

    /** The tip of your stick goes through the sand, to write, or because you drag it along. For strokes see strokes.js. */
    scratch(strokes, along = false) {
      for (const stroke of strokes) add(along ? dragged : written, stroke);
      fresh.push(...strokes);
    },
    /** You smooth the sand about a place. */
    smooth(x, z, reach) {
      for (const { marks } of yours) for (const mark of marks) if (Math.hypot(mark.x - x, mark.z - z) < reach) mark.deep *= 0.45;
      due = 0;
    },
    /** Whether something of yours is written within so many metres of a place. */
    writtenNear: (x, z, reach) => written.marks.some((mark) => mark.deep > 0.002 && Math.hypot(mark.x - x, mark.z - z) < reach),
    /** Whether the waves have taken something that you wrote, since you asked last. */
    get washed() { const was = written.washed; written.washed = false; return was; },

    /**
     * Lets wind and water at yours, and draws what is left when it has changed. For the first see trails.js; `lasting`:
     * what is always there.
     */
    step(you, dt, { near, left }, lasting) {
      if (!fine) return;
      for (const some of yours) wear(some, you, dt);
      due -= dt;
      const now = `${near.map(({ prints }) => prints.length)} ${left.toFixed(2)}`;
      if (now !== shown || Math.hypot(you.x - middle.x, you.z - middle.z) > SLACK) {
        Object.assign(middle, { x: you.x, z: you.z });
        shown = now;
        due = 0;
      }
      if (due <= 0) {
        for (const { marks } of yours) for (const mark of marks) put(mark);
        for (const mark of lasting()) put(mark);
        for (const { prints } of near) for (const mark of prints) put(mark, left);
        draw(false);
        due = Infinity;
      } else if (fresh.length) {
        for (const mark of fresh) put(mark);
        draw(true);
      }
      fresh = [];
      shared.uTraceAt.value = [you.x - middle.x, you.z - middle.z];
    },
  };
}
