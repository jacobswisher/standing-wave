import {
  AddEquation, BufferAttribute, BufferGeometry, Camera, CustomBlending, DoubleSide, LinearFilter, LinearMipmapLinearFilter, MaxEquation, Mesh, OneFactor, RepeatWrapping, Scene, ShaderMaterial, WebGLRenderTarget,
} from 'three';
import { psiGLSL, scatter, TAU } from './psi.js';
import { shared } from './world.js';

// What covers ground that is no sand, seen from above: a turf, blade by blade; needles that have fallen from pines; heather, twig by
// twig; and lumps, which are a sum of a hundred waves that run all ways. It is painted once, on a tile that goes on where it ends,
// and lies on the ground of every land where such things grow (see soil.js). What stands up from it is in plants.js.

const TILE = 2, PIXELS = 512;      // m; px
const LUMPS = 96;                  // waves

/** Strokes of one kind, in metres: { x, y, way, long, bend, thick, from, to: its light at its root and at its end }. */
const STROKES = {
  turf() {
    const out = [];
    for (let n = 0; n < 15000; n++) {
      const draw = (k) => scatter(n * 3.71 + k * 11.3 + 1), light = 0.34 + 0.66 * draw(5) ** 1.3;
      out.push({ x: TILE * draw(1), y: TILE * draw(2), way: TAU * draw(3) + 0.5, long: 0.045 + 0.09 * draw(4), bend: 1.4 * (draw(6) - 0.5), thick: 0.0028 + 0.0018 * draw(7), from: 0.3 * light, to: light, tip: 0.25 });
    }
    return out;
  },
  needles() {
    const out = [];
    for (let n = 0; n < 6400; n++) {
      const draw = (k) => scatter(n * 2.93 + k * 9.1 + 700), light = 0.22 + 0.78 * draw(5) ** 1.7, way = TAU * draw(3), one = { x: TILE * draw(1), y: TILE * draw(2), long: 0.045 + 0.04 * draw(4), thick: 0.0021, from: light, to: 0.92 * light, tip: 0.7 };
      for (const side of [-1, 1]) out.push({ ...one, way: way + side * (0.05 + 0.16 * draw(6)), bend: side * 0.3 * draw(7) });   // they fall in pairs
    }
    for (let n = 0; n < 46; n++) { // and twigs among them
      const draw = (k) => scatter(n * 5.3 + k * 7.7 + 300), light = 0.45 + 0.35 * draw(5);
      out.push({ x: TILE * draw(1), y: TILE * draw(2), way: TAU * draw(3), long: 0.1 + 0.2 * draw(4) ** 2, bend: 0.8 * (draw(6) - 0.5), thick: 0.0035 + 0.0035 * draw(7), from: light, to: light, tip: 0.5 });
    }
    return out;
  },
  heather() {
    const out = [];
    for (let n = 0; n < 2100; n++) {
      const draw = (k) => scatter(n * 4.17 + k * 6.3 + 90), x = TILE * draw(1), y = TILE * draw(2), way = TAU * draw(3), long = 0.05 + 0.06 * draw(4), light = 0.35 + 0.65 * draw(5);
      out.push({ x, y, way, long, bend: 0.5 * (draw(6) - 0.5), thick: 0.0026, from: 0.12, to: 0.3 * light, tip: 0.8 });
      for (let m = 0; m < 7; m++) { // its flowers, towards the end
        const s = 0.25 + 0.1 * m, side = m % 2 ? 1 : -1;
        out.push({ x: x + s * long * Math.cos(way), y: y + s * long * Math.sin(way), way: way + side * (0.9 + 0.5 * draw(10 + m)), long: 0.012 + 0.008 * draw(30 + m), bend: 0, thick: 0.004, from: 0.35 * light, to: light * (0.45 + 0.5 * s), tip: 0.9 });
      }
    }
    return out;
  },
};

// The brighter stroke is the one on top.
const paint = new ShaderMaterial({
  uniforms: { uPsi: shared.uPsi }, side: DoubleSide, depthTest: false, depthWrite: false, blending: CustomBlending, blendEquation: MaxEquation, blendSrc: OneFactor, blendDst: OneFactor,
  vertexShader: /* glsl */ `
    attribute vec4 at;     // where it is on the tile; how far to its side, and half as thick as it is, px
    attribute vec2 look;   // which of them it is, and its light
    varying vec2 vSide, vLook;
    void main() { vSide = at.zw; vLook = look; gl_Position = vec4(at.xy, 0., 1.); }`,
  fragmentShader: /* glsl */ `
    varying vec2 vSide, vLook;
    void main() {
      float there = clamp(vSide.y + .5 - abs(vSide.x), 0., 1.) * min(1., 2. * vSide.y) * vLook.y;
      gl_FragColor = there * vec4(equal(vec3(floor(vLook.x + .5)), vec3(0., 1., 2.)), 0.);
    }`,
});

// Waves that go into the tile a whole number of times, the longer the higher.
const lumps = new ShaderMaterial({
  uniforms: { uPsi: shared.uPsi }, depthTest: false, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor,
  vertexShader: 'varying vec2 vAt; void main() { vAt = .5 + .5 * position.xy; gl_Position = vec4(position.xy, 0., 1.); }',
  fragmentShader: /* glsl */ `
    ${psiGLSL}
    varying vec2 vAt;
    void main() {
      float sum = 0.;
      for (int n = 0; n < ${LUMPS}; n++) {
        float i = float(n), size = 4. + 24. * pow((i + .5) / ${LUMPS.toFixed(1)}, 1.4), way = 2.39996 * i;
        sum += psi(1. / pow(size, .8), TAU * dot(floor(size * vec2(cos(way), sin(way)) + .5), vAt) + 1.7 * i * i).x;
      }
      gl_FragColor = vec4(0., 0., 0., clamp(.5 * uPsi + .14 * sum, 0., 1.));
    }`,
});

const STEPS = 3; // pieces to a stroke
function strokes() {
  const at = [], look = [], index = [];
  Object.values(STROKES).forEach((list, kind) => {
    for (const { x, y, way, long, bend, thick, from, to, tip } of list()) {
      for (const by of [0, -TILE, TILE]) for (const down of [0, -TILE, TILE]) {
        let px = x + by, py = y + down;
        if (px < -long || px > TILE + long || py < -long || py > TILE + long) continue;
        for (let k = 0; k <= STEPS; k++) {
          const v = k / STEPS, a = way + bend * v, c = Math.cos(a), s = Math.sin(a), half = PIXELS / TILE * thick * (1 - (1 - tip) * v), here = at.length / 4;
          for (const side of [-1, 1]) {
            const d = side * (half + 0.75), off = d * TILE / PIXELS;
            at.push(2 * (px - off * s) / TILE - 1, 2 * (py + off * c) / TILE - 1, d, half);
            look.push(kind, from + (to - from) * v);
          }
          if (k) index.push(here - 2, here - 1, here, here - 1, here + 1, here);
          px += long / STEPS * c;
          py += long / STEPS * s;
        }
      }
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('at', new BufferAttribute(new Float32Array(at), 4));
  geometry.setAttribute('look', new BufferAttribute(new Float32Array(look), 2));
  geometry.setIndex(index);
  return geometry;
}

const WRAP = 64; // m; all tiles go into it a whole number of times
Object.assign(shared, { uFloor: { value: null }, uTiled: { value: [0, 0] } });

/** One triangle, which covers more than the whole of a picture: x and y are 1 at its rims. */
export function everywhere() {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  return geometry;
}

/** Returns { meshes, paint(renderer) }: that puts the picture where every shader finds it. */
export function makeFloor() {
  const drawn = new Mesh(strokes(), paint), under = new Mesh(everywhere(), lumps);
  drawn.frustumCulled = under.frustumCulled = false;
  const map = new WebGLRenderTarget(PIXELS, PIXELS, { generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, depthBuffer: false, wrapS: RepeatWrapping, wrapT: RepeatWrapping, anisotropy: 4 });
  return {
    meshes: [under, drawn],
    observe(x, z) { shared.uTiled.value = [x % WRAP, z % WRAP]; },
    paint(renderer) {
      const before = renderer.getClearAlpha(), psi = shared.uPsi.value;
      shared.uPsi.value = 1;           // (it is painted while the world still rises)
      renderer.setClearAlpha(0);
      renderer.setRenderTarget(map);
      renderer.clear();
      renderer.render(new Scene().add(under, drawn), new Camera());
      renderer.setRenderTarget(null);
      renderer.setClearAlpha(before);
      shared.uPsi.value = psi;
      shared.uFloor.value = map.texture;
    },
  };
}

/** Needs uFloor and uTiled, both in `shared`. */
export const floorGLSL = /* glsl */ `
uniform sampler2D uFloor;
uniform vec2 uTiled;
// What covers it at p, as light, 0..1: x turf, y needles, z heather; w lumps, of a few dm. And larger lumps, of a few m.
vec4 cover(vec2 p, out float large) {
  p += uTiled;
  large = texture2D(uFloor, p.yx / ${(WRAP / 6).toFixed(5)}).a;
  // two tiles of different sizes, now one, now the other: so nobody sees them repeat
  return mix(texture2D(uFloor, p / ${TILE.toFixed(1)}), texture2D(uFloor, p.yx / ${(WRAP / 25).toFixed(3)}), smoothstep(.42, .58, large));
}
`;
