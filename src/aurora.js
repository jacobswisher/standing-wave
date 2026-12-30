import { BufferAttribute, BufferGeometry, CustomBlending, DoubleSide, Mesh, OneFactor, OneMinusSrcColorFactor, ShaderMaterial } from 'three';
import { emission, lightGLSL } from './light.js';
import { psiGLSL } from './psi.js';
import { heapsGLSL } from './heaps.js';
import { hazeGLSL } from './sky.js';
import { shared } from './world.js';

// Northern lights: hours.js tells on which nights. Electrons come down along the earth's lines of force and make the air
// glow in the lines of oxygen and nitrogen: green from 100 km up, red far above that, violet along the hem.
// The hem of such a curtain is drawn by a wave: it is the path of ψ in the complex plane. Where waves of
// different length turn against each other, that path curls, and you see folds.
//
// First there is a quiet arc in the north. Then it breaks into folds and rays, and they come overhead.

const CURTAINS = 3, ALONG = 960, UP = 4;      // patches of each
const SPAN = 8, TOP = 2.1, LEAN = 0.34;       // in 100 km: to its ends; how tall it is; how far south it leans over that
const LINES = [557.7, 630, 427.8];            // nm
const SHED = 0.008;                           // how much of their light reaches the ground

export function makeAurora() {
  const grid = [], index = [];
  for (let n = 0; n < CURTAINS; n++) for (let i = 0; i <= ALONG; i++) for (let j = 0; j <= UP; j++) {
    const at = grid.length / 3;
    grid.push(SPAN * (2 * i / ALONG - 1), j / UP, n);
    if (i < ALONG && j < UP) index.push(at, at + UP + 1, at + 1, at + UP + 1, at + UP + 2, at + 1);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('grid', new BufferAttribute(new Float32Array(grid), 3));
  geometry.setIndex(index);
  shared.uLines = { value: new Array(9).fill(0) };

  const mesh = new Mesh(geometry, new ShaderMaterial({
    uniforms: shared, side: DoubleSide, transparent: true, depthWrite: false,
    blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcColorFactor, // light on light
    vertexShader: /* glsl */ `
      ${psiGLSL}${hazeGLSL}
      uniform vec3 uEye;
      uniform vec2 uStorm;
      uniform float uTime, uMirror;
      attribute vec3 grid;          // along it, to the east; from the hem to the top; which one
      varying vec4 vAt;             // where on the curtain; how bright; how far along it your line of sight runs inside it
      varying vec3 vAir, vWay;
      vec2 hem(float s) {
        float n = grid.z, wild = uStorm.y;
        vec2 z = psi(.25 + .25 * wild, .62 * s - .021 * uTime + 2.1 * n) + psi(.04 + .16 * wild, 1.9 * s + .047 * uTime + 1.3 * n * n)
               + wild * (psi(.17, 5.1 * s - .11 * uTime + 2.7 * n) + psi(.075, 11.3 * s + .23 * uTime + 4.1 * n));
        return vec2(s - z.y, mix(3.7, 2.4, wild) + mix(.7, 1., wild) * (n - .8) + z.x); // to the east, to the north
      }
      vec3 place(vec2 at, float up) { return vec3(at.y - ${LEAN} * up, 1. + up, at.x); }  // north is down the x axis
      float face(vec2 a, vec2 b, vec3 p) { return dot(normalize(vec3(a.x - b.x, ${LEAN} * (a.x - b.x), b.y - a.y)), normalize(p)); }
      void main() {
        float s = grid.x, up = ${TOP.toFixed(1)} * grid.y;
        vec2 at = hem(s), next = hem(s + .01), later = hem(s + .02);
        vec3 p = place(at, up), d = normalize(p);
        // Face to face it is thin, and faint. Where it runs towards you, there is more light in your line of sight.
        // Where it turns back, it ends as softly as it is thick.
        float facing = face(at, next, p), turns = abs(face(next, later, place(next, up)) - facing) / .01;
        float soft = 1. - smoothstep(.5, 3., turns) * exp(-25. * facing * facing);
        facing = abs(facing);
        float clear = (1. - packet(60., sqrt(1. - d.y * d.y))) * (1. - mix(uWeather.y, uWeather.x, .5));
        float surge = psi(.5, .9 * s - .3 * uTime + 2. * grid.z).x + .5;                    // it brightens in places, one after another
        float bright = uPsi * uPsi * uStorm.x * clear * smoothstep(${SPAN.toFixed(1)}, ${(0.55 * SPAN).toFixed(1)}, abs(s)) * (grid.z < .5 ? 1. : mix(.35, .85, uStorm.y));
        vAt = vec4(s + 3.7 * grid.z, grid.y, bright * mix(1.2, .45 + 1.5 * surge, uStorm.y) * soft / (facing + .18), .007 / (facing + .02));
        vAir = uMirror < 0. ? vec3(0.) : air(d);
        vWay = d;
        d.y *= uMirror;
        gl_Position = projectionMatrix * viewMatrix * vec4(uEye + 2500. * d, 1.);
      }`,
    fragmentShader: /* glsl */ `
      ${psiGLSL}${lightGLSL}${heapsGLSL}
      uniform vec2 uStorm;
      uniform float uTime, uPixel;
      uniform mat3 uLines;          // oxygen's green, oxygen's red, nitrogen's violet
      varying vec4 vAt;
      varying vec3 vAir, vWay;
      void main() {
        float s = vAt.x, up = vAt.y;
        // rays: where many come down at once
        vec2 z = psi(.32, 31. * s + .9 * uTime) + psi(.3, 53. * s - .7 * uTime + 2. * psi(1., 6.1 * s).x) + psi(.22, 89. * s + 1.4 * uTime) + psi(.16, 137. * s - 1.1 * uTime);
        float blur = 45. * vAt.w, rays = mix(1., 3.6 * dot(z, z), .9 * uStorm.y / (1. + blur * blur));
        float low = smoothstep(0., .035, up), tall = mix(.16, .1 + .13 * min(rays, 2.), uStorm.y);
        float high = smoothstep(.1, .45, up) * exp(-2.2 * up) * (.5 + .5 * rays);
        vec3 light = uLines * vec3(low * exp(-up / tall) * (.3 + .7 * rays), (.3 + .4 * uStorm.y) * high, uStorm.y * (.9 * low * exp(-up / .04) * rays + .3 * high));
        vec4 heap = heaps(normalize(vWay), uPixel);
        light *= .085 * vAt.z * (1. - heap.x) * (1. - .8 * heap.w);   // clouds are before it
        vec3 air = encode(vAir);
        gl_FragColor = vec4((encode(vAir + light) - air) / (1. - air), 0.);
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 1.2;          // over the sky, behind everything else

  return {
    mesh,
    step() {
      const [there, wild] = shared.uStorm.value, lines = LINES.map((nm) => emission(nm)), [near, far] = shared.uWeather.value;
      shared.uLines.value = lines.flat();
      shared.uAurora.value = [0, 1, 2].map((c) => SHED * there * (0.15 + 0.85 * wild) * (1 - (near + far) / 2) * (lines[0][c] + 0.2 * lines[1][c] + 0.3 * lines[2][c]));
      mesh.visible = there > 0;
    },
  };
}
