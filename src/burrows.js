import { Box3, BufferAttribute, DoubleSide, InstancedBufferGeometry, Mesh, ShaderMaterial, Vector3 } from 'three';
import { grainsGLSL } from './ground.js';
import { lightGLSL, shedGLSL } from './light.js';
import { psiGLSL } from './psi.js';
import { casting, shadeGLSL } from './shade.js';
import { airGLSL, hazeGLSL } from './sky.js';
import { makeSlots, send } from './slots.js';
import { nearGLSL } from './soil.js';
import { pastGLSL } from './trees.js';
import { shared, sunlit } from './world.js';

// Where rabbits live: a hole in the ground under a low hump, and before it a fan of the sand that they have thrown out. How they use it is told in grazers.js.
// The hump rises and falls as half a wave does; the hole goes in under it, and gets dark. All of it is made of whatever the ground is made of there (see soil.js).

const { PI, cos, sin, max, min } = Math;
const [WIDE, HIGH, DEEP, LONG] = [0.105, 0.165, 0.62, 1.15]; // m: the hole, half of its width; how far in it can be seen; and the hump over it
const CASTS = 32;                  // m, from how close you see its shadow
const PARTS = { hump: 0, inside: 1, floor: 2, fan: 3 };
const quarter = (s) => cos(PI / 2 * min(1, max(0, s)));
const mixed = (a, b, s) => a + (b - a) * s;

function shape() {
  const at = [], index = [];
  /** A net of rows × columns points; make(s, t), both 0..1, tells where each is, m: into the hill, up, to the right. */
  const net = (part, rows, columns, make) => {
    const start = at.length / 4;
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= columns; j++) {
      at.push(...make(i / rows, j / columns), part);
      if (i < rows && j < columns) { const a = start + i * (columns + 1) + j, b = a + columns + 1; index.push(a, b, a + 1, a + 1, b, b + 1); }
    }
  };
  const lumps = (x, z) => 0.012 * cos(17 * x + 9 * z) * cos(13 * z - 5 * x + 1) + 0.006 * cos(41 * x - 23 * z + 2);
  // from the edge of the hole up the bank that it is in, which leans back, and from its crest down to where it is level with the ground
  net(PARTS.hump, 24, 24, (s, t) => {
    const a = PI * t, [c, up] = [cos(a), max(0, sin(a))], bank = min(1, s / 0.5), back = max(0, (s - 0.5) / 0.5), rise = sin(PI / 2 * bank), lean = 1 - quarter(bank);
    const edge = [0.05, HIGH * up ** 0.85, WIDE * c], crest = [0.12 + 0.12 * up, 0.285 * up ** 0.9, 0.4 * c], end = [0.32 + (LONG - 0.32) * up ** 0.8, -0.03, 0.58 * c], swell = 0.05 * sin(PI * min(1, 1.8 * bank)) * (0.4 + 0.6 * up);
    const [x, y, z] = back ? [mixed(crest[0], end[0], back), crest[1] * quarter(back) ** 1.15 - 0.03 * back, mixed(crest[2], end[2], back)] : [mixed(edge[0], crest[0], lean) - swell, mixed(edge[1], crest[1], rise), mixed(edge[2], crest[2], rise)];
    return [x, y - 0.04 * (1 - up) ** 4 * min(1, 3 * s) + 1.3 * lumps(x, z) * min(1, 3 * s) * min(1, 6 * up), z * (1 + 1.6 * lumps(2 * x, 1.7) * s)];
  });
  net(PARTS.inside, 8, 12, (s, t) => [0.04 + DEEP * s, HIGH * (1 - 0.15 * s) * sin(PI * t) ** 0.85 - 0.01, WIDE * (1 - 0.1 * s) * cos(PI * t)]);
  net(PARTS.floor, 12, 6, (s, t) => [-0.3 + (DEEP + 0.34) * s, 0.008, (WIDE + 0.03 * (1 - s)) * (1 - 2 * t)]);
  net(PARTS.fan, 12, 16, (s, t) => { const a = 1.15 * (2 * t - 1), r = 0.02 + 1.05 * s * (1 - 0.18 * (2 * t - 1) ** 2); return [-r * cos(a) + 0.02, 0.05 * sin(PI * s ** 0.6) * cos(a * 1.2) + 0.4 * lumps(r, a) * sin(PI * s) - 0.004, r * sin(a) * 0.75]; });
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('grid', new BufferAttribute(new Float32Array(at), 4));
  geometry.setIndex(index);
  geometry.setAttribute('position', new BufferAttribute(Float32Array.from({ length: at.length / 4 * 3 }, (_, n) => at[4 * Math.floor(n / 3) + n % 3]), 3));
  geometry.computeVertexNormals();
  const { array: normal } = geometry.attributes.normal;
  for (let n = 0; n < at.length / 4; n++) { // out of the hill, into the hole, or up
    const [x, y, z, part] = at.slice(4 * n, 4 * n + 4), [nx, ny, nz] = normal.slice(3 * n, 3 * n + 3), out = part === PARTS.hump ? nx * (x - 0.45) + ny * (y + 0.1) + nz * z : part === PARTS.inside ? -(ny * (y - 0.04) + nz * z) : ny;
    if (out < 0) for (let m = 0; m < 3; m++) normal[3 * n + m] *= -1;
  }
  geometry.deleteAttribute('position');
  return geometry;
}

const liesGLSL = /* glsl */ `
attribute vec4 grid;       // where on it: into the hill, up, to the right, m; and which part
attribute vec4 place;      // where the hole is, and which way it goes in
attribute vec4 slope;      // of the ground there; how much sun it gets; its own number
vec3 lies() {
  vec2 way = psi(1., place.w), off = grid.x * way + grid.z * vec2(-way.y, way.x);
  return vec3(place.x + off.x, place.y + dot(slope.xy, off) + uPsi * grid.y, place.z + off.y);
}
`;
// waves from all sides, none as long as another
const LUMPS = [[41, 0.2], [53, 1.45], [67, 2.7], [79, 0.8], [97, 2.05]].map(([k, way], n) => `psi(.2, dot(q, vec2(${(k * cos(way)).toFixed(2)}, ${(k * sin(way)).toFixed(2)})) + ${(1.7 * n).toFixed(1)}).x`).join(' + ');

const soil = () => new ShaderMaterial({
  uniforms: shared, side: DoubleSide, alphaToCoverage: true,
  vertexShader: /* glsl */ `
    ${psiGLSL}${hazeGLSL}${liesGLSL}
    uniform vec3 uEye;
    varying vec3 vPos, vNormal, vAt;
    varying vec4 vHaze;
    varying vec3 vOwn;       // which part, how much sun, its own number
    void main() {
      vec2 way = psi(1., place.w);
      vPos = lies();
      vNormal = vec3(normal.x * way.x - normal.z * way.y, normal.y, normal.x * way.y + normal.z * way.x);
      vAt = grid.xyz; vOwn = vec3(grid.w, slope.zw);
      vHaze = haze(vPos - uEye, 1.);
      gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.);
    }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}${lightGLSL}${airGLSL}
    uniform vec3 uLamp, uEye;
    uniform float uBeam;
    ${shedGLSL}${nearGLSL}${grainsGLSL}${pastGLSL}${shadeGLSL}
    varying vec3 vPos, vNormal, vAt, vOwn;
    varying vec4 vHaze;
    void main() {
      vec3 v = normalize(vPos - uEye), n = normalize(vNormal);
      // the sand, in lumps and grains
      vec2 q = vAt.xz + 3. * vOwn.z;
      float gap = length(fwidth(q)), lumps = exp(-gap * gap * 900.) * (${LUMPS});
      float small = exp(-gap * gap * 3e4) * (psi(.4, 610. * q.x - 280. * q.y).x + psi(.4, 720. * q.y + 330. * q.x + 2.).x);
      float inside = exp(-max(0., vAt.x - (vOwn.x > 1.5 ? -.05 : .02)) / .075), there = 1.;
      if (vOwn.x < .5) inside = 1.;
      else if (vOwn.x > 2.5) { float off = length(vAt.xz * vec2(1., 1.25)); there = smoothstep(1.02, .5, off + .09 * lumps + .03 * small); inside = 1.; }
      else if (vOwn.x > 1.5) there = smoothstep(-.28, -.06, vAt.x + .04 * lumps);
      soilNear(vPos.xz, 0.);
      dug(1.);
      sandy *= 1. + .1 * lumps + .12 * small;
      earthy *= 1.6 + .5 * lumps + .4 * small;
      float direct = vOwn.y * max(0., dot(n, uLamp)), under = .5 - .5 * n.y;
      if (vOwn.x > .5 && vOwn.x < 2.5) direct *= smoothstep(.04, -.12, vAt.x);
      if (direct * uBeam > .0005) direct *= past(vPos) * shade(vPos, .08);
      vec3 light = inside * grains(vPos, n, direct, 1., .72 * uWeather.w, .12 * (1. - under)) * (vOwn.x > .5 && vOwn.x < 2.5 ? .8 : 1.);
      gl_FragColor = vec4(encode(mix(vHaze.rgb, light, vHaze.a)) + dither(gl_FragCoord.xy), there * uPsi);
    }`,
});

/** Up to `most` holes. */
export function makeBurrows(most) {
  const geometry = shape(), slots = makeSlots(geometry, most, { place: 4, slope: 4 }), mesh = new Mesh(geometry, soil());
  const casts = new Mesh(geometry, casting('(grid.w < .5 ? lies() : place.xyz)', `${psiGLSL}${liesGLSL}`)), box = new Box3(), corner = new Vector3();
  casts.frustumCulled = casts.matrixAutoUpdate = mesh.frustumCulled = mesh.matrixAutoUpdate = mesh.visible = false;
  let suns = [], due = 0, known = null, drawn = 0;
  const burrows = {
    mesh, casts,
    shaded: null,                   // what throws a shadow here, for makeShade
    /** `mouths`: [{ x, z, h, gx, gz, way, own }], in the world. */
    step(mouths, you, t) {
      const near = mouths.filter(({ x, z }) => Math.hypot(x - you.x, z - you.z) < 70);
      mesh.visible = near.length > 0;
      burrows.shaded = null;
      if (!near.length) return;
      if (known !== mouths || drawn !== near.length) [known, drawn, due] = [mouths, near.length, 0];
      const still = due > 0, away = Math.min(...near.map(({ x, z }) => Math.hypot(x - you.x, z - you.z)));
      if (t > due) { due = t + 1.3; suns = near.map(({ x, z, h }) => sunlit(x - you.x, h + 0.2, z - you.z)); }
      near.forEach(({ x, z, h, gx, gz, way, own }, n) => { slots.place.setXYZW(n, x - you.x, h, z - you.z, way); slots.slope.setXYZW(n, gx, gz, suns[n], own); });
      geometry.instanceCount = near.length;
      send(slots, near.length);
      if (away > CASTS) return;
      box.makeEmpty();
      for (const { x, z, h, gx, gz } of near) for (const [dx, dz] of [[-LONG, -LONG], [LONG, LONG], [-LONG, LONG], [LONG, -LONG]]) for (const up of [-0.05, 0.36]) box.expandByPoint(corner.set(x - you.x + dx, h + gx * dx + gz * dz + up, z - you.z + dz));
      burrows.shaded = { mesh: casts, still, box, own: true, away };
    },
  };
  return burrows;
}
