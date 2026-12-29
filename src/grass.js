import { BufferAttribute, DoubleSide, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial } from 'three';
import { grainsGLSL } from './ground.js';
import { lightGLSL, shedGLSL } from './light.js';
import { placesNear } from './places.js';
import { Field, mode, psiGLSL, scatter, TAU, vacuum } from './psi.js';
import { airGLSL, hazeGLSL } from './sky.js';
import { pastGLSL } from './trees.js';
import { weather } from './weather.js';
import { gusts, land, shared, sunlit, view, WIND } from './world.js';

// Marram grass on the dunes. A blade is a rod held at one end, and bends as its gravest standing wave
// does, which is a quarter of a wave long. How far depends on the gust that is running over it.

const SPACING = 1.45;              // m, between the places where a tuft may grow
const REACH = 78;                  // m
const LOW = 1.5, HIGH = 9;         // m above the still sea, where it grows
// Blades to a tuft, segments to a blade, how many tufts at most, up to how far off (m), and how much
// broader the blades are, to make up for the ones left out.
const SORTS = [
  { blades: 44, segments: 6, most: 110, far: 12, broad: 1, shadow: { blades: 18, segments: 4 } },
  { blades: 20, segments: 3, most: 520, far: 32, broad: 1.5 },
  { blades: 9, segments: 2, most: 1200, far: REACH, broad: 2.3 },
];

/** Where on the dunes there is any: above 0, and the more the higher. */
const growth = new Field('growth', [
  mode(0.1, Infinity, 0), mode(0.6, 41, 0.9), mode(0.45, 23, 2.3, { phase: 1 }), mode(0.35, 11, 0.2, { phase: 2 }), mode(0.25, 6.3, 1.7, { phase: 4 }),
]);

const bladeGLSL = /* glsl */ `
attribute vec2 grid;      // up the blade, and to its left or right: how broad it is
attribute vec4 blade;     // which way it leans, how far, how long it is, its own phase
attribute vec4 root;      // of the tuft, and how tall it is
attribute vec4 own;       // the tuft's own phase, how dry it is, how much sun and how much wind gets there
uniform vec3 uEye, uLamp;
uniform float uTime, uPixel;

/** A point s of the way up the blade, where it heads, and how far off its root it is. */
vec3 bend(float s, out vec3 along) {
  float a = blade.x + own.x, tall = root.w * blade.z;
  vec2 lean = blade.y * vec2(cos(a), sin(a)) + (own.w + psi(.07 * own.w, 5.1 * uTime + 3. * own.x + blade.w).x) * vec2(${Math.cos(WIND).toFixed(4)}, ${Math.sin(WIND).toFixed(4)});
  float off = length(root.xz) + 1e-3;           // and it gives way to your legs
  lean += .9 * root.xz / off * exp(-off * off / .2);
  float far = length(lean);
  lean *= min(1., .92 / far); far = min(far, .92);
  float bow = psi(1., 0.).x - psi(1., .25 * TAU * s).x, steep = psi(.25 * TAU, .25 * TAU * s).y;
  along = vec3(lean * steep, 1. - .5 * far * far * steep * steep).xzy;
  // it is as long bent as it was upright
  float up = s * uPsi - far * far * 1.2337 * (.5 * s * uPsi - psi(.15915, .5 * TAU * s).y);
  vec2 from = .16 * blade.y * blade.y * psi(1., a);      // the outer ones start farther out, and lean more
  return tall * vec3(lean.x * bow + from.x, up, lean.y * bow + from.y) - vec3(0., .05, 0.); // rooted in the sand
}
`;

const material = new ShaderMaterial({
  side: DoubleSide, uniforms: shared,
  vertexShader: /* glsl */ `
    ${psiGLSL}${hazeGLSL}${bladeGLSL}
    varying vec3 vPos, vNormal;
    varying vec4 vHaze, vBlade;    // how far up, how dry, how much sun gets there, its own phase
    void main() {
      vec3 along, at = root.xyz + bend(grid.x, along), ray = at - uEye;
      // it shows you its flat side, however you look at it, and is never thinner than a pixel
      vec3 across = normalize(cross(along, ray));
      float wide = max(.0034 * blade.z * abs(grid.y) * pow(max(0., 1. - grid.x), .75), .55 * uPixel * length(ray) * step(grid.x, .99));
      vPos = at + across * sign(grid.y) * wide * uPsi;
      vNormal = normalize(vec3(cos(blade.x + own.x), .35, sin(blade.x + own.x)) - .6 * along);
      vBlade = vec4(grid.x, own.y, own.z, blade.w + own.x);
      vHaze = haze(vPos - uEye, own.z);
      gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.);
    }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}${lightGLSL}${airGLSL}
    uniform vec3 uEye, uLamp;
    uniform float uBeam;
    ${shedGLSL}${pastGLSL}
    varying vec3 vPos, vNormal;
    varying vec4 vHaze, vBlade;
    void main() {
      vec3 v = normalize(vPos - uEye), n = normalize(vNormal);
      float s = vBlade.x, facing = dot(n, uLamp), open = vBlade.z;
      if (open * uBeam > .0005) open *= past(vPos);
      // green below, straw towards the tip and where it is dry
      float dry = clamp(1.5 * vBlade.y + s - .45 + psi(.18, vBlade.w).x, 0., 1.);
      vec3 coat = film(mix(838., 896., dry), mix(.6, .44, dry)) * mix(.3, .6, dry);
      // light passes through a blade, best straight ahead; between the blades it is dim
      float deep = mix(.3, 1., smoothstep(0., .55, s));
      vec3 light = coat * deep * (uFill * .55 + uBeam * open * (.32 + .5 * abs(facing) + 1.5 * packet(5., dot(v, uLamp))));
      float dusk = smoothstep(.75, .25, uFill);
      if (dusk > 0.) light += coat * deep * (8. * dusk * shed(vPos, n) + 1.6 * torch(vPos, -v));
      gl_FragColor = vec4(encode(mix(vHaze.rgb, light, vHaze.a)) + dither(gl_FragCoord.xy), 1.);
    }`,
});

// The shadow of a blade: each point of it, moved along the beam until it meets the land.
const shadow = new ShaderMaterial({
  side: DoubleSide, uniforms: shared, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4,
  vertexShader: /* glsl */ `
    ${psiGLSL}${land.glsl}
    ${bladeGLSL}
    varying vec3 vPos, vNormal;
    varying float vDark, vSunlit;
    void main() {
      vec3 along, at = root.xyz + bend(grid.x, along);
      vec2 way = uLamp.xz / max(uLamp.y, .1);
      vec4 ground = vec4(root.y, 0., 0., 0.);
      vec2 q = at.xz;
      for (int i = 0; i < 2; i++) {
        q = at.xz - way * max(0., at.y - ground.x);
        ground = land(q, vec2(0.), vec2(0.));
      }
      float far = length(at.xz - q), wide = .0034 * blade.z * pow(max(0., 1. - grid.x), .75) + .0022 * far;
      vDark = .9 / (1. + .7 * far) * smoothstep(13., 9., length(root.xyz - uEye));
      vec2 across = normalize(vec2(-way.y, way.x) + .4 * vec2(-along.z, along.x));
      vNormal = normalize(vec3(-ground.y, 1., -ground.z));
      vSunlit = own.z;
      vPos = vec3(q.x, ground.x + .002, q.y) + vec3(across.x, 0., across.y) * grid.y * wide * uPsi;
      gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.);
    }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}${lightGLSL}${airGLSL}
    uniform vec3 uEye, uLamp;
    uniform float uBeam;
    ${shedGLSL}${grainsGLSL}
    varying vec3 vPos, vNormal;
    varying float vDark, vSunlit;
    void main() {
      vec3 n = normalize(vNormal);
      float direct = max(0., dot(n, uLamp)) * vSunlit;   // what would get there without the blade
      gl_FragColor = vec4(encode(grains(vPos, n, .2 * direct, 1., 0., 0.)), vDark * smoothstep(.0, .08, direct * uBeam));
    }`,
});

/** `blades` blades of `segments` pieces each, `broad` times as broad as grass is, all from one root. */
function tuft({ blades, segments, broad = 1 }) {
  const grid = [], blade = [], index = [];
  for (let b = 0; b < blades; b++) {
    const own = [TAU * ((b * 0.618) % 1), 0.12 + 0.55 * Math.sqrt((b + 0.5) / blades), 1 - 0.55 * scatter(b * 3.7), TAU * scatter(b * 9.1)];
    for (let s = 0; s <= segments; s++) for (const side of [-1, 1]) {
      const n = grid.length / 2;
      grid.push(s / segments, side * broad);
      blade.push(...own);
      if (s < segments && side < 0) index.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    }
  }
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('grid', new BufferAttribute(new Float32Array(grid), 2));
  geometry.setAttribute('blade', new BufferAttribute(new Float32Array(blade), 4));
  geometry.setIndex(index);
  return geometry;
}

const PATCH = 8;                   // sites along the side of a patch, which is looked up as one
/** The tufts of the patch (i, j). */
function sprout(i, j) {
  const found = [];
  for (let a = 0; a < PATCH; a++) for (let b = 0; b < PATCH; b++) {
    const u = i * PATCH + a, w = j * PATCH + b, at = (n) => scatter(u * 5.39 + w * 17.17 + n * 3.3);
    const x = SPACING * (u + 0.9 * at(1)), z = SPACING * (w + 0.9 * at(2)), here = growth.survey(x, z)[0];
    if (here < 0.3 * at(3)) continue;
    const [h, gx, gz] = land.survey(x, z), edge = Math.min(1, (h - LOW) / 1.2, (HIGH - h) / 2);
    if (edge < 0.4 * at(4) || Math.hypot(gx, gz) > 0.75 || placesNear(x, z, 7).length) continue;
    found.push({ x, z, h, tall: (0.55 + 0.5 * at(5)) * (0.55 + 0.45 * Math.min(1, edge, 1.6 * here)), own: TAU * at(6), dry: at(7), pick: at(8) });
  }
  return found;
}

export function makeGrass() {
  const mesh = new Group();
  const sorts = SORTS.map(({ most, far, ...sort }) => {
    const geometry = tuft(sort), root = new InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(DynamicDrawUsage);
    const own = new InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(DynamicDrawUsage);
    const shapes = [geometry, ...(sort.shadow ? [tuft(sort.shadow)] : [])];
    for (const shape of shapes) { shape.setAttribute('root', root); shape.setAttribute('own', own); }
    const meshes = shapes.map((shape, n) => new Mesh(shape, n ? shadow : material));
    for (const one of meshes) { one.frustumCulled = false; mesh.add(one); }
    return { root, own, most, far, meshes, count: 0 };
  });

  const patches = new Map(), wide = PATCH * SPACING;
  let near = [], from = [Infinity, 0];
  function look(x, z) {
    from = [x, z];
    if (patches.size > 4000) patches.clear();
    near = [];
    const ci = Math.floor(x / wide), cj = Math.floor(z / wide), n = Math.ceil(REACH / wide);
    for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) {
      if (Math.hypot((i + 0.5) * wide - x, (j + 0.5) * wide - z) > REACH + 0.75 * wide) continue;
      const key = `${i},${j}`;
      if (!patches.has(key)) patches.set(key, sprout(i, j));
      near.push(...patches.get(key));
    }
  }

  const grass = {
    mesh,
    brushed: 0,                    // how much of it is about your legs
    heard: [0, [0, 0]],            // how much of it the wind stirs where you hear it, and on which side
    /** Plants what you see of it. `covered`: see strewn.gather. */
    gather(you, covered, t) {
      if (Math.hypot(you.x - from[0], you.z - from[1]) > 2) look(you.x, you.z);
      for (const sort of sorts) sort.count = 0;
      const seen = view();
      grass.brushed = 0;
      const heard = [0, [0, 0]];
      for (const one of near) {
        const { x, z, h, tall, own, dry, pick } = one;
        const dx = x - you.x, dz = z - you.z, away = Math.hypot(dx, dz);
        if (away < 0.8) grass.brushed += tall * (0.8 - away);
        if (away < 14) {
          const loud = tall * Math.max(0, 0.45 + 0.6 * gusts.at(dx, dz)[0]) ** 2 / (1 + (away / 2.5) ** 2);
          heard[0] += loud;
          heard[1][0] += loud * dx / (away + 1);
          heard[1][1] += loud * dz / (away + 1);
        }
        if (away > REACH || !seen(dx, dz, 1, h)) continue;
        // farther off there is less of it, and what is left grows out of the sand as you come near
        const thin = Math.min(1, Math.max(0, (away - 26) / 40)), grown = Math.min(1, (1 - 0.62 * thin - pick) * 7, (REACH - away) / 12);
        if (grown <= 0 || covered(dx, dz)) continue;
        const sort = sorts.find(({ far, count, most }) => away < far && count < most);
        if (!sort) continue;
        const n = sort.count++, y = vacuum.amplitude === 1 ? h : land.at(dx, dz)[0];
        if (!(one.until > t)) { one.sun = sunlit(dx, y + 0.2, dz); one.until = t + 1 + pick; } // it moves slowly
        sort.root.setXYZW(n, dx, y, dz, tall * grown);
        sort.own.setXYZW(n, own, dry, one.sun, 0.42 + 0.34 * weather.fair + 0.5 * gusts.at(dx, dz)[0]);
      }
      grass.heard = heard;
      for (const { root, own, meshes, count } of sorts) {
        for (const one of meshes) { one.geometry.instanceCount = count; one.visible = count > 0; }
        if (count) root.needsUpdate = own.needsUpdate = true;
      }
    },
  };
  return grass;
}
