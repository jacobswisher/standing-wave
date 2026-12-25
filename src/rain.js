import { BufferAttribute, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial } from 'three';
import { lightGLSL } from './light.js';
import { psiGLSL, scatter } from './psi.js';
import { shared, WIND } from './world.js';

// Rain. Every drop is a packet of light on a wave that runs downwards. When it leaves the box around you
// at the bottom it comes in again at the top, somewhere else in the same wave.

const MOST = 1400;                // drops
const BOX = [11, 7];              // m: how wide the box is, and how high
const SPEED = 7.2, SLANT = 2.1;   // m/s, down and with the wind
const SHUTTER = 1 / 26;           // s: how long the eye takes to see one, which draws it into a streak

Object.assign(shared, { uBox: { value: [0, 0] } });

export function makeRain() {
  const geometry = new InstancedBufferGeometry(), homes = new Float32Array(MOST * 4).map((_, n) => scatter(n * 1.37 + 3));
  geometry.setAttribute('corner', new BufferAttribute(new Float32Array([-1, 0, 1, 0, 1, 1, -1, 1]), 2));
  geometry.setAttribute('home', new InstancedBufferAttribute(homes, 4));   // where in the box, its phase, its own number
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const mesh = new Mesh(geometry, new ShaderMaterial({
    uniforms: shared, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `
      ${psiGLSL}
      uniform vec3 uEye, uSun;
      uniform vec4 uHour;
      uniform vec2 uBox;                             // where you are, in boxes
      uniform float uTime, uPixel, uBeam, uFill;
      attribute vec2 corner;
      attribute vec4 home;
      varying vec3 vAt;                              // across, along; how much of it a pixel sees
      varying float vGlint;
      void main() {
        float speed = ${SPEED.toFixed(1)} * (.8 + .4 * home.w), turns = fract(home.z + uTime * speed / ${BOX[1].toFixed(1)});
        vec3 fall = vec3(${(SLANT * Math.cos(WIND)).toFixed(4)}, -speed, ${(SLANT * Math.sin(WIND)).toFixed(4)});
        vec2 aside = fract(home.xy - uBox + fall.xz * uTime / ${BOX[0].toFixed(1)}) - .5;
        vec3 p = vec3(aside * ${BOX[0].toFixed(1)}, ${BOX[1].toFixed(1)} * (.62 - turns)).xzy + vec3(0., uEye.y, 0.) + fall * ${SHUTTER.toFixed(5)} * (corner.y - .5);
        vec3 ray = p - uEye;
        float far = length(ray), thin = .0013, wide = max(thin, .6 * uPixel * far);
        p += wide * corner.x * normalize(cross(ray, fall));
        vAt = vec3(corner.x, 2. * corner.y - 1., thin / wide * smoothstep(.35, 1.1, far) * smoothstep(${(BOX[0] / 2).toFixed(1)}, ${(BOX[0] / 3).toFixed(1)}, length(ray.xz)));
        // a drop bends the light on by up to 40 degrees: against the sun it shines
        vGlint = 1.9 * uFill + 5. * uBeam * uHour.w * packet(7., dot(ray / far, uSun));
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: /* glsl */ `
      ${psiGLSL}${lightGLSL}
      varying vec3 vAt;
      varying float vGlint;
      void main() {
        float a = packet(1.6, cos(3.14159 * vAt.x)) * packet(1.2, cos(3.14159 * vAt.y));
        gl_FragColor = vec4(encode(film(320., .22) * vGlint), min(1., 1.5 * uPsi * a * sqrt(vAt.z)));
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;             // in front of everything

  return {
    mesh,
    /** As much of it as there is now. */
    fall({ x, z }, rain) {
      shared.uBox.value = [x, z].map((v) => (v / BOX[0]) % 1);
      geometry.instanceCount = Math.round(MOST * rain);
      mesh.visible = geometry.instanceCount > 0;
    },
  };
}
