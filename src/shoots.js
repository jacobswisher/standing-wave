import {
  BufferAttribute, BufferGeometry, Camera, CustomBlending, DoubleSide, LinearFilter, LinearMipmapLinearFilter, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, WebGLRenderTarget,
} from 'three';
import { psiGLSL, scatter, TAU } from './psi.js';
import { shared } from './world.js';

// What a shoot looks like. Some with needles standing out all around them, a dry one, and bare twigs are painted once, needle
// by needle, side by side into one picture, and every shoot of every tree wears one of them (see trees.js).

const TILES = [4, 2], WIDE = 320, HIGH = 256; // pixels to each
export const LONG = 1, ACROSS = 0.4, BACK = 0.12; // it is one long, that far to either side, and begins so far behind its foot
const GREEN = 5, STEPS = 3;                   // so many of them are alive; pieces to each needle

/** Lines of one of them: { x, y, way, long, bend, thick, deep: how near, light, needle: 1 or 0, tone, begins: how thick, in shares, it is at its beginning }. */
function lines(tile) {
  const draw = (n) => scatter(83.1 * tile + 1.91 * n + 4), out = [], axis = (t) => 0.05 * Math.sin(3 * t + tile) - 0.05 * Math.sin(tile);
  const wood = (x, y, way, long, bend, thick, deep = 0, begins = 1) => out.push({ x, y, way, long, bend, thick, deep, light: 0.8 + 0.2 * deep, needle: 0, tone: 0.5, begins });
  if (tile > GREEN) {
    // a bare twig, and those that leave it, and those that leave these
    wood(-BACK, axis(-BACK), 0.06, 0.95, 0.12 * Math.sin(tile * 3), 0.008);
    for (let n = 0; n < 9; n++) {
      const t = 0.04 + 0.085 * n + 0.04 * draw(n), side = n % 2 ? 1 : -1, way = side * (0.55 + 0.45 * draw(n + 20)), long = (0.42 - 0.34 * t) * (0.6 + 0.6 * draw(n + 40)), y = axis(t) * 1.2, deep = draw(n + 60) - 0.5;
      wood(t, y, way, long, -0.5 * side * draw(n + 80), 0.0045 * (1 - 0.5 * t), deep);
      for (let m = 0; m < 3; m++) {
        const s = 0.3 + 0.24 * m, off = (m % 2 ? 1 : -1) * (0.5 + 0.4 * draw(10 * n + m + 100));
        wood(t + s * long * Math.cos(way), y + s * long * Math.sin(way), way + off, long * (0.45 - 0.1 * m), 0, 0.0026, deep);
      }
    }
    return out;
  }
  const many = tile === GREEN ? 70 : 150 + 14 * (tile % 3), end = 0.5 + 0.03 * Math.sin(tile * 2);
  for (let n = 0; n < 6; n++) wood(-BACK + n * (end + BACK) / 6, axis(-BACK + n * (end + BACK) / 6), 0.05 * Math.cos(3 * n), (end + BACK) / 5.6, 0, 0.011 - 0.001 * n, 0, n ? 1 : 0.1);
  for (let n = 0; n < many; n++) {
    const s = ((n + draw(n)) / many) ** 0.85, t = end * s, round = TAU * draw(n + 200), open = 1.2 - 0.85 * s + 0.4 * (draw(n + 400) - 0.5) + (tile === GREEN ? 0.35 : 0);
    const side = Math.sin(open) * Math.cos(round), ahead = Math.cos(open), deep = Math.sin(open) * Math.sin(round), long = 0.335 * (0.72 + 0.4 * draw(n + 600)) * (1 - 0.2 * s ** 4);
    out.push({ x: t, y: axis(t), way: Math.atan2(side, ahead), long: long * Math.hypot(side, ahead), bend: -0.35 * side * (0.4 + draw(n + 800)), thick: 0.0036 + 0.001 * deep, deep, light: (0.78 + 0.22 * deep) * (0.82 + 0.36 * draw(n + 900)), needle: 1, tone: draw(n + 1000) });
  }
  return out;
}

const paint = new ShaderMaterial({
  uniforms: { uPsi: shared.uPsi }, side: DoubleSide, depthTest: false, depthWrite: false,
  blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
  vertexShader: /* glsl */ `
    attribute vec4 at;     // where it is in the picture; how far to its side, and half as thick as it is, px
    attribute vec3 look;   // light, whether it is a needle, its tone
    varying vec2 vSide;
    varying vec3 vLook;
    void main() { vSide = at.zw; vLook = look; gl_Position = vec4(at.xy, 0., 1.); }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}
    varying vec2 vSide;
    varying vec3 vLook;
    void main() {
      float there = clamp(vSide.y + .5 - abs(vSide.x), 0., 1.) * min(1., 2. * vSide.y);
      gl_FragColor = vec4(.5 * vLook.x, vLook.y, vLook.z, 1.) * there;
    }`,
});

/** Returns { mesh, paint(renderer) }: that puts the picture where every shader finds it. */
export function makeShoots() {
  const at = [], look = [], index = [], [across, down] = TILES;
  for (let tile = 0; tile < across * down; tile++) {
    const left = (tile % across) * WIDE, low = Math.floor(tile / across) * HIGH;
    for (const { x, y, way, long, bend, thick, light, needle, tone, begins } of lines(tile).sort((a, b) => a.deep - b.deep)) {
      let [px, py] = [x, y];
      for (let k = 0; k <= STEPS; k++) {
        const v = k / STEPS, to = way + bend * v, half = WIDE * thick * (needle ? 1 - 0.75 * v * v : (1 - 0.55 * v) * Math.min(1, begins + 1.2 * v)), c = Math.cos(to), s = Math.sin(to), here = at.length / 4;
        for (const side of [-1, 1]) {
          const d = side * (half + 0.75), X = left + WIDE * (px + BACK) - d * s, Y = low + HIGH / 2 + WIDE * py + d * c;
          at.push(2 * X / (across * WIDE) - 1, 2 * Y / (down * HIGH) - 1, d, half);
          look.push(light * (needle ? 0.62 + 0.5 * v : 1), needle, tone);
        }
        if (k) index.push(here - 2, here - 1, here, here - 1, here + 1, here);
        px += long / STEPS * c;
        py += long / STEPS * s;
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('at', new BufferAttribute(new Float32Array(at), 4));
  geometry.setAttribute('look', new BufferAttribute(new Float32Array(look), 3));
  geometry.setIndex(index);
  const mesh = new Mesh(geometry, paint);
  mesh.frustumCulled = false;
  const kind = { depthBuffer: false }, map = new WebGLRenderTarget(across * WIDE, down * HIGH, { ...kind, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter });
  return {
    mesh, kind,
    paint(renderer) {
      const before = renderer.getClearAlpha();
      renderer.setClearAlpha(0); // where nothing is painted, nothing is there
      renderer.setRenderTarget(map);
      renderer.clear();
      renderer.render(mesh, new Camera());
      renderer.setClearAlpha(before);
      shared.uShoots.value = map.texture;
      geometry.dispose();
    },
  };
}

/** Looks up what is at such a place of a shoot: how far along it, 0..1, and to its side, -1..1; `wears`: which of them it is. */
export const shootsGLSL = /* glsl */ `
uniform sampler2D uShoots;
/** Returns how much light it has there, whether it is a needle, what tone that has; and how much of it is there. */
vec4 worn(vec2 at, float wears) {
  vec2 q = (vec2(mod(wears + .5, ${TILES[0].toFixed(1)}) - .5, floor((wears + .5) / ${TILES[0].toFixed(1)})) + vec2(at.x, .5 + .5 * at.y)) / vec2(${TILES.map((n) => n.toFixed(1)).join(', ')});
  vec4 s = texture2D(uShoots, q);
  return vec4(s.rgb * vec3(2., 1., 1.) / max(.004, s.a), s.a);
}
/** Which of them it wears, by its own number. */
float wears(float own, float bare) { return bare > .5 ? ${(GREEN + 1).toFixed(1)} + step(.5, fract(7.3 * own)) : own > .965 ? ${GREEN.toFixed(1)} : floor(fract(7.3 * own) * ${GREEN.toFixed(1)}); }
`;
