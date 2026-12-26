import {
  AddEquation, BufferAttribute, Camera, CustomBlending, DynamicDrawUsage, HalfFloatType, InstancedBufferAttribute,
  InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, Mesh, OneFactor, Scene, ShaderMaterial,
  UnsignedByteType, WebGLRenderTarget,
} from 'three';
import { psiGLSL } from './psi.js';
import { SHOE } from './trails.js';
import { water } from './water.js';
import { land, shared } from './world.js';

// Footprints, yours and those of others (see trails.js), and the holes of crabs. A print is a handful of wave packets
// of height. All of them are drawn into one map of the sand around you, which the ground reads like any other wave:
// [height, ∂x, ∂z], and how far they have flattened what the wind had drawn there.
//
// The map shrinks what is far, as your eyes do: r metres from its middle become r / (r + NEAR), times what
// brings REACH to 1.
const SEAL = 6, SEAT = 7;       // kinds of prints; for the others see trails.js
export const HOLE = 8, PRICKS = 9;
const YOURS = 360, MOST = 1600; // prints: of yours and of seals that are remembered, and all that are drawn at a time
const TURNS = 4;                // it takes so many frames to look after all of yours
const REACH = 30, NEAR = 6;     // m
const SLACK = 1;                // m, how far you may be from its middle
const SIZE = matchMedia('(pointer: coarse)').matches ? 1024 : 1536; // samples across it
const WIND = 260;               // s, for dry prints of yours to blow over
const WASH = 0.5;               // s, for a wave to take one
const K = (REACH + NEAR) / REACH;

Object.assign(shared, { uTraces: { value: null }, uTraceAt: { value: [0, 0] } });

export const tracesGLSL = /* glsl */ `
uniform sampler2D uTraces;
uniform vec2 uTraceAt;
// Height and slope of the prints at p, and how flat it is there; dx, dy lead to the neighbouring samples.
vec4 traces(vec2 p, vec2 dx, vec2 dy, float dist) {
  if (dist > ${REACH - SLACK}.) return vec4(0.);
  p += uTraceAt;
  float r = length(p) + 1e-4, s = ${(K / 2).toFixed(6)} / (r + ${NEAR}.);
  vec2 bend = p / (r * (r + ${NEAR}.));
  return textureGrad(uTraces, s * p + .5, s * (dx - p * dot(bend, dx)), s * (dy - p * dot(bend, dy))) * smoothstep(${REACH - SLACK}., ${(0.6 * REACH).toFixed(1)}, dist);
}
`;

export function makeTraces(renderer) {
  const fine = ['EXT_color_buffer_float', 'EXT_color_buffer_half_float'].some((name) => renderer.extensions.has(name));
  const map = new WebGLRenderTarget(fine ? SIZE : 1, fine ? SIZE : 1, {
    type: fine ? HalfFloatType : UnsignedByteType, depthBuffer: false,
    generateMipmaps: fine, minFilter: fine ? LinearMipmapLinearFilter : LinearFilter, anisotropy: 4,
  });
  shared.uTraces.value = map.texture;

  const place = new InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(DynamicDrawUsage);
  const foot = new InstancedBufferAttribute(new Float32Array(MOST * 3), 3).setUsage(DynamicDrawUsage);
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('corner', new BufferAttribute(new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), 2));
  geometry.setAttribute('place', place);
  geometry.setAttribute('foot', foot);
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
        vec2 on = corner * (foot.y * vec2(.26, .17) + .5 * sample_);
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
      // p: along the foot, and across it towards its inner side.
      vec3 print(vec2 p, float kind, bool toes) {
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
        if (kind < 5.5) return dent(p, vec2(.032, .016), -1.) + rim(p, vec2(.05, .038), .3); // a stroke
        if (kind > 7.5) {
          // a crab's hole, and what came out of it
          if (kind < 8.5) return dent(p, vec2(.021, .024), -1.) + rim(p - vec2(.075, .0), vec2(.055, .045), .17) + rim(p, vec2(.046, .048), .07);
          // the tips of its legs, on either side of it
          if (abs(p.x) > .054) return vec3(0.);
          float side = step(0., p.y), row = abs(p.y) - .07 - .006 * side;
          return dent(vec2(mod(p.x + .015 * side, .036) - .018, row), vec2(.0045, .0075), -1.);
        }
        p.y = abs(p.y);
        // where you sat
        if (kind > 6.5) return dent(p - vec2(0., .066), vec2(.095, .064), -1.) + rim(p, vec2(.15, .15), .35);
        // where a seal has come down: its belly, and the flippers beside it
        return dent(p, vec2(.18, .105), -.8) + dent(p - vec2(.04 + .4 * (p.y - .128), .128), vec2(.028, .014), -.42) + rim(p, vec2(.2, .14), .3);
      }
      void main() {
        vec2 q = gl_FragCoord.xy / ${(SIZE / 2).toFixed(1)} - 1.;
        float l = length(q), far = ${NEAR}. / (${K.toFixed(6)} - l);
        vec2 at = q * far, d = (at - vPlace.xy) / vFoot.y, way = vPlace.zw, across = vec2(-way.y, way.x) * sign(vFoot.z);
        // a sample is longer than it is wide, the farther the more: look along it
        float r = length(at) + ${NEAR}., long_ = r * r / ${(K * NEAR * SIZE / 2).toFixed(2)};
        vec2 along = at / (length(at) + 1e-4) * long_ / vFoot.y;
        int n = int(clamp(long_ / .022, 1., 14.));
        bool toes = r < 20.;
        vec3 s = vec3(0.);
        for (int i = 0; i < n; i++) {
          vec2 p = d + along * ((float(i) + .5) / float(n) - .5);
          s += print(vec2(dot(p, way), dot(p, across)), abs(vFoot.z), toes);
        }
        s /= float(n);
        float flat_ = min(1., max(0., -3.2 * s.x)) * smoothstep(0., .012, vFoot.x);
        s *= vFoot.x;
        s.yz /= vFoot.y;
        gl_FragColor = vec4(s.x, s.y * way + s.z * across, flat_);
      }`,
  }));
  mesh.frustumCulled = false;
  const scene = new Scene().add(mesh), camera = new Camera(), prints = [];
  const middle = { x: 0, z: 0 };    // of the map, in the world
  let due = Infinity;               // seconds until it must be drawn again
  let shown = '';                   // what of the others' prints was drawn last
  let side = -1;                    // your foot that landed last
  const waited = new Array(TURNS).fill(0); // s since each of these parts was looked after
  let turn = 0;
  renderer.domElement.addEventListener('webglcontextrestored', () => { due = 0; }); // a phone may take it away for a while

  function draw(others, left, lasting) {
    let count = 0;
    const put = ({ x, z, way, deep, size, kind, side }, rest) => {
      const dx = x - middle.x, dz = z - middle.z;
      if (count === MOST || dx * dx + dz * dz > REACH * REACH || deep * rest < 0.0005) return;
      place.setXYZW(count, dx, dz, way[0], way[1]);
      foot.setXYZ(count++, deep * rest, size, kind * side);
    };
    for (const print of prints) put(print, 1);
    for (const print of lasting) put(print, 1);
    for (const { prints: theirs } of others) for (const print of theirs) put(print, left);
    place.needsUpdate = foot.needsUpdate = true;
    geometry.instanceCount = count;
    renderer.setRenderTarget(map);
    renderer.render(scene, camera);
    due = Infinity;
  }

  return {
    apart: mesh,                    // never in the world, but to be compiled with it

    /** A foot lands, and you face `yaw`. */
    print({ x, z, force }, you) {
      const ground = land.at(x - you.x, z - you.z)[0], wet = shared.uTide.value - ground > -0.16;
      side = -side;
      const way = you.yaw - 0.11 * side; // toes point outwards
      prints.unshift({ x, z, ground, side, kind: SHOE, size: 1, way: [-Math.sin(way), -Math.cos(way)], deep: (wet ? 0.024 : 0.04) * force });
      if (prints.length > YOURS) prints.pop();
      due = 0;
    },

    /** A seal comes down on the sand. */
    drag({ x, z, way, size }, you) {
      prints.unshift({ x, z, ground: land.at(x - you.x, z - you.z)[0], side: 1, kind: SEAL, size: 1.75 * size, way, deep: 0.055 * size });
      if (prints.length > YOURS) prints.pop();
      due = Math.min(due, 0.1);
    },

    /** You get up from where you sat, `back` metres behind your feet. */
    seat(you, back) {
      const s = Math.sin(you.yaw), c = Math.cos(you.yaw), x = you.x + back * s, z = you.z + back * c;
      prints.unshift({ x, z, ground: land.at(back * s, back * c)[0], side: 1, kind: SEAT, size: 1.35, way: [-s, -c], deep: 0.045 });
      if (prints.length > YOURS) prints.pop();
      due = 0;
    },

    /**
     * Lets wind and water at yours, and draws what is left when it has changed. For the first see trails.js; `lasting`:
     * what is always there.
     */
    step(you, dt, { near, left }, lasting) {
      if (!fine) return;
      waited.forEach((_, n) => { waited[n] += dt; });
      turn = (turn + 1) % TURNS;
      for (let n = turn; n < prints.length; n += TURNS) {
        const print = prints[n], under = print.deep > 0.0005 && water.at(print.x - you.x, print.z - you.z, print.ground)[0] > print.ground;
        print.deep *= Math.exp(-waited[turn] / (under ? WASH : WIND));
        if (under) due = Math.min(due, 0.1);
      }
      waited[turn] = 0;
      due -= dt;
      const now = `${near.map(({ prints: theirs }) => theirs.length)} ${left.toFixed(2)}`;
      if (now !== shown || Math.hypot(you.x - middle.x, you.z - middle.z) > SLACK) {
        Object.assign(middle, { x: you.x, z: you.z });
        shown = now;
        due = 0;
      }
      if (due <= 0) draw(near, left, lasting());
      shared.uTraceAt.value = [you.x - middle.x, you.z - middle.z];
    },
  };
}
