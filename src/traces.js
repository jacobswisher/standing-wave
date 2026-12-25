import {
  AddEquation, BufferAttribute, Camera, CustomBlending, DynamicDrawUsage, HalfFloatType, InstancedBufferAttribute,
  InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, Mesh, OneFactor, Scene, ShaderMaterial,
  UnsignedByteType, WebGLRenderTarget,
} from 'three';
import { psiGLSL } from './psi.js';
import { water } from './water.js';
import { land, shared } from './world.js';

// Footprints. A print is a handful of wave packets of height. All of them are drawn into one map
// of the sand around you, [height, ∂x, ∂z], which the ground reads like any other wave.
const MOST = 140;       // prints that are remembered
const REACH = 9;        // m, from its middle to the edge of the map
const SLACK = 1;        // m, how far you may be from its middle
const SIZE = 1024;      // samples across it
const WIND = 260;       // s, for dry prints to blow over
const WASH = 0.5;       // s, for a wave to take one

Object.assign(shared, { uTraces: { value: null }, uTraceAt: { value: [0, 0] } });

export const tracesGLSL = /* glsl */ `
uniform sampler2D uTraces;
uniform vec2 uTraceAt;
// Height and slope of the prints at p; dx, dy lead to the neighbouring samples.
vec3 traces(vec2 p, vec2 dx, vec2 dy, float dist) {
  if (dist > ${REACH - SLACK}.) return vec3(0.);
  const float whole = ${2 * REACH}.;
  return textureGrad(uTraces, (p + uTraceAt) / whole + .5, dx / whole, dy / whole).xyz * smoothstep(${REACH - SLACK}., ${(0.65 * REACH).toFixed(2)}, dist);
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
  const depth = new InstancedBufferAttribute(new Float32Array(MOST), 1).setUsage(DynamicDrawUsage);
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('corner', new BufferAttribute(new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), 2));
  geometry.setAttribute('place', place);
  geometry.setAttribute('depth', depth);
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const mesh = new Mesh(geometry, new ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { uPsi: shared.uPsi },
    blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor,
    vertexShader: /* glsl */ `
      attribute vec2 corner;
      attribute vec4 place;    // from the middle of the map, and the way the toes point
      attribute float depth;
      varying vec2 vFoot;      // along the foot, across it
      varying vec3 vWay;
      void main() {
        vFoot = corner * vec2(.26, .17);
        vWay = vec3(place.zw, depth);
        vec2 at = place.xy + vFoot.x * place.zw + vFoot.y * vec2(-place.w, place.z);
        gl_Position = vec4(at / ${REACH}., 0., 1.);
      }`,
    fragmentShader: /* glsl */ `
      ${psiGLSL}
      varying vec2 vFoot;
      varying vec3 vWay;
      // Flat inside, steep at its edge: height and slope.
      vec3 dent(vec2 middle, vec2 wide, float a) {
        vec2 d = (vFoot - middle) / wide;
        float r = dot(d, d), h = psi(a, 0.).x * exp(-r * r);
        return vec3(h, -4. * r * h * d / wide);
      }
      void main() {
        vec3 s = dent(vec2(-.092, 0.), vec2(.046, .038), -1.) + dent(vec2(.054, .004), vec2(.09, .052), -1.);
        vec2 far = vFoot / vec2(.17, .085);       // what was pushed aside stands around it
        float rim = psi(.38, 0.).x * exp(-dot(far, far));
        s += vec3(rim, -2. * rim * far / vec2(.17, .085));
        s *= vWay.z;
        gl_FragColor = vec4(s.x, s.y * vWay.xy + s.z * vec2(-vWay.y, vWay.x), 0.);
      }`,
  }));
  mesh.frustumCulled = false;
  const scene = new Scene().add(mesh), camera = new Camera(), prints = [];
  const middle = { x: 0, z: 0 };    // of the map, in the world
  let due = Infinity;               // seconds until it must be drawn again
  renderer.domElement.addEventListener('webglcontextrestored', () => { due = 0; }); // a phone may take it away for a while

  function draw() {
    let count = 0;
    for (const { x, z, way, deep } of prints) {
      if (Math.max(Math.abs(x - middle.x), Math.abs(z - middle.z)) > REACH + SLACK) continue;
      place.setXYZW(count, x - middle.x, z - middle.z, ...way);
      depth.setX(count++, deep);
    }
    place.needsUpdate = depth.needsUpdate = true;
    geometry.instanceCount = count;
    renderer.setRenderTarget(map);
    renderer.render(scene, camera);
    due = Infinity;
  }

  return {
    /** A foot lands, and you face `yaw`. */
    print({ x, z, force }, you) {
      const ground = land.at(x - you.x, z - you.z)[0], wet = shared.uTide.value - ground > -0.16;
      const side = prints[0]?.side === 1 ? -1 : 1, way = you.yaw - 0.11 * side; // toes point outwards
      prints.unshift({ x, z, ground, side, way: [-Math.sin(way), -Math.cos(way)], deep: (wet ? 0.024 : 0.04) * force });
      if (prints.length > MOST) prints.pop();
      due = 0;
    },

    /** Lets wind and water at them, and draws what is left when it has changed. */
    step(you, dt) {
      if (!fine || !prints.length) return;
      for (const print of prints) {
        const under = print.deep > 0.0005 && water.at(print.x - you.x, print.z - you.z, print.ground)[0] > print.ground;
        print.deep *= Math.exp(-dt / (under ? WASH : WIND));
        if (under) due = Math.min(due, 0.1);
      }
      due -= dt;
      if (Math.hypot(you.x - middle.x, you.z - middle.z) > SLACK) {
        Object.assign(middle, { x: you.x, z: you.z });
        due = 0;
      }
      if (due <= 0) draw();
      shared.uTraceAt.value = [you.x - middle.x, you.z - middle.z];
    },
  };
}
