import { AddEquation, BufferAttribute, CustomBlending, DoubleSide, Group, InstancedBufferGeometry, Mesh, OneFactor, ShaderMaterial, ZeroFactor } from 'three';
import { grainsGLSL } from './ground.js';
import { lightGLSL, shedGLSL } from './light.js';
import { placesNear } from './places.js';
import { Field, mode, psiGLSL, scatter, TAU, vacuum } from './psi.js';
import { shadeGLSL } from './shade.js';
import { airGLSL, hazeGLSL } from './sky.js';
import { makeSlots, send } from './slots.js';
import { pastGLSL } from './trees.js';
import { weather } from './weather.js';
import { gusts, land, shared, sunlit, view, WIND } from './world.js';

// Marram grass on the dunes, in tussocks: narrow leaves, rolled up against the drought, some of them dead, and here and there
// a stalk with an ear. A leaf is a rod held at one end, and bends as its gravest standing wave does, which is a quarter of a
// wave long. How far depends on the gust that is running over it, and that turns up its pale side, too.

const SPACING = 1.45;              // m, between the places where a tuft may grow
const REACH = 78;                  // m
const LOW = 1.5, HIGH = 9;         // m above the still sea, where it grows
// Leaves to a tussock, segments to a leaf, how many tussocks at most, up to how far off (m), and how much
// broader the leaves are, to make up for the ones left out. And a stalk, from the root up: where, and half as broad as it is there, m.
const EAR = [[0, 0.0013], [0.45, 0.0012], [0.74, 0.001], [0.77, 0.0045], [0.85, 0.0074], [0.94, 0.0056], [1, 0.0008]];
const SORTS = [
  { blades: 60, segments: 5, stalks: 3, ear: EAR, most: 90, far: 9, broad: 1 },
  { blades: 32, segments: 3, stalks: 2, ear: [EAR[0], EAR[2], EAR[4], EAR[6]], most: 480, far: 30, broad: 1.4 },
  { blades: 15, segments: 2, stalks: 1, ear: [EAR[0], EAR[2], EAR[4], EAR[6]], most: 1200, far: REACH, broad: 2 },
];
const SHADOWS = { blades: 24, segments: 4, stalks: 3, ear: EAR, most: 110, far: 13 };

/** Where on the dunes there is any: above 0, and the more the higher. */
const growth = new Field('growth', [
  mode(0.1, Infinity, 0), mode(0.6, 41, 0.9), mode(0.45, 23, 2.3, { phase: 1 }), mode(0.35, 11, 0.2, { phase: 2 }), mode(0.25, 6.3, 1.7, { phase: 4 }),
]);

const bladeGLSL = /* glsl */ `
attribute vec3 grid;      // up the leaf, to its left or right (twice as much for a stalk), and half as broad as it is there, m
attribute vec4 blade;     // which way it leans, how far, how long it is, its own phase
attribute vec2 foot;      // where in the tussock it grows, as a share of how tall that is
attribute vec4 root;      // of the tussock, and how tall it is
attribute vec4 own;       // the tussock's own phase, how dry it is, how much sun and how much wind gets there
attribute vec2 slope;     // of the land there
uniform vec3 uEye, uLamp;
uniform float uTime, uPixel;

/** A point s of the way up the blade, where it heads, and how far off its root it is. */
vec3 bend(float s, out vec3 along) {
  float a = blade.x + own.x, tall = root.w * blade.z;
  float stiff = abs(grid.y) > 1.5 ? .6 : 1.;
  vec2 lean = blade.y * vec2(cos(a), sin(a)) + stiff * (own.w + psi(.07 * own.w, 5.1 * uTime + 3. * own.x + blade.w).x) * vec2(${Math.cos(WIND).toFixed(4)}, ${Math.sin(WIND).toFixed(4)});
  float off = length(root.xz) + 1e-3;           // and it gives way to your legs
  lean += .9 * root.xz / off * exp(-off * off / .2);
  float far = length(lean);
  lean *= min(1., .92 / far); far = min(far, .92);
  float bow = psi(1., 0.).x - psi(1., .25 * TAU * s).x, steep = psi(.25 * TAU, .25 * TAU * s).y;
  along = vec3(lean * steep, 1. - .5 * far * far * steep * steep).xzy;
  // it is as long bent as it was upright
  float up = s * uPsi - far * far * 1.2337 * (.5 * s * uPsi - psi(.15915, .5 * TAU * s).y);
  vec2 turn = psi(1., own.x), from = root.w * vec2(foot.x * turn.x - foot.y * turn.y, foot.x * turn.y + foot.y * turn.x);
  return tall * vec3(lean.x * bow, up, lean.y * bow) + vec3(from.x, dot(slope, from) - .04, from.y); // rooted in the sand
}
`;

// What is thinner than a pixel covers a part of it: as many of the pixel's samples as its share is.
const material = new ShaderMaterial({
  side: DoubleSide, uniforms: shared, alphaToCoverage: true, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: ZeroFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneFactor,
  vertexShader: /* glsl */ `
    ${psiGLSL}${hazeGLSL}${bladeGLSL}
    varying vec3 vPos, vNormal;
    varying vec4 vHaze, vCoat;     // its colour, and the share of a pixel that it covers
    varying vec2 vBlade;           // how far up, and how much sun gets there
    void main() {
      vec3 along, at = root.xyz + bend(grid.x, along), ray = at - uEye;
      // it shows you its flat side, however you look at it, and is never drawn thinner than a pixel
      vec3 across = normalize(cross(along, ray));
      float s = grid.x, phase = blade.w + own.x, wide = max(grid.z, .55 * uPixel * length(ray) * step(s, .99)), stalk = step(1.5, abs(grid.y));
      vPos = at + across * sign(grid.y) * wide * uPsi;
      vNormal = normalize(vec3(cos(blade.x + own.x), .35, sin(blade.x + own.x)) - .6 * along);
      // grey-green, and pale where the wind turns it over; straw at the tips, where it is dry, and what is dead
      float pale = smoothstep(.5, 1.1, own.w + psi(.22, 3. * phase).x), dead = smoothstep(.72, .8, psi(1., 2.7 * phase).x + .3 * own.y);
      vec3 coat = mix(film(836., .28) * .55, film(832., .1) * .95, .55 * pale);
      coat = mix(coat, film(350., .96) * .55, max(dead, .75 * smoothstep(.5, 1.05, s + .3 * own.y)));
      coat = mix(coat, film(346., .82) * .72, stalk);
      vCoat = vec4(coat * (1. + psi(.12, 5. * phase).x), mix(1., (grid.z + 1e-5) / (wide + 1e-5), smoothstep(.02, .5, s)) + psi(.1, 7. * phase).x);
      vBlade = vec2(s, own.z);
      vHaze = haze(vPos - uEye, own.z);
      gl_Position = stalk > 0. && own.y < .5 ? vec4(0., 0., -9., 1.) : projectionMatrix * viewMatrix * vec4(vPos, 1.);
    }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}${lightGLSL}${airGLSL}
    uniform vec3 uEye, uLamp;
    uniform float uBeam;
    ${shedGLSL}${pastGLSL}
    varying vec3 vPos, vNormal;
    varying vec4 vHaze, vCoat;
    varying vec2 vBlade;
    void main() {
      vec3 v = normalize(vPos - uEye), n = normalize(vNormal), coat = vCoat.rgb;
      float facing = dot(n, uLamp), open = vBlade.y;
      if (open * uBeam > .0005) open *= past(vPos);
      // light passes through a leaf, best straight ahead; between the leaves it is dim
      float deep = mix(.42, 1., smoothstep(0., .5, vBlade.x));
      vec3 light = coat * deep * (uFill * .48 + uBeam * open * (.42 + .6 * abs(facing) + .8 * packet(5., dot(v, uLamp))));
      float dusk = smoothstep(.75, .25, uFill);
      if (dusk > 0.) light += coat * deep * (8. * dusk * shed(vPos, n) + 1.6 * torch(vPos, -v));
      gl_FragColor = vec4(encode(mix(vHaze.rgb, light, vHaze.a)) + dither(gl_FragCoord.xy), clamp(vCoat.a, 0., 1.));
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
      float far = length(at.xz - q), wide = grid.z + .0022 * far;
      vDark = .9 / (1. + .7 * far) * smoothstep(13., 9., length(root.xyz - uEye));
      vec2 across = normalize(vec2(-way.y, way.x) + .4 * vec2(-along.z, along.x));
      vNormal = normalize(vec3(-ground.y, 1., -ground.z));
      vSunlit = own.z;
      vPos = vec3(q.x, ground.x + .002, q.y) + vec3(across.x, 0., across.y) * sign(grid.y) * wide * uPsi;
      gl_Position = abs(grid.y) > 1.5 && own.y < .5 ? vec4(0., 0., -9., 1.) : projectionMatrix * viewMatrix * vec4(vPos, 1.);
    }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}${lightGLSL}${airGLSL}
    uniform vec3 uEye, uLamp;
    uniform float uBeam;
    ${shedGLSL}${grainsGLSL}${pastGLSL}${shadeGLSL}
    varying vec3 vPos, vNormal;
    varying float vDark, vSunlit;
    void main() {
      vec3 n = normalize(vNormal);
      float direct = max(0., dot(n, uLamp)) * vSunlit;   // what would get there without the blade
      if (direct * uBeam > .0005) direct *= past(vPos) * shade(vPos, .02);
      gl_FragColor = vec4(encode(grains(vPos, n, .2 * direct, 1., 0., 0.)), vDark * smoothstep(.0, .08, direct * uBeam));
    }`,
});

/** A tussock of `blades` leaves, `segments` pieces each, `broad` times as broad as they are, and `stalks` with an ear. */
function tuft({ blades, segments, stalks, ear, broad = 1 }) {
  const grid = [], blade = [], foot = [], index = [];
  const grow = (own, at, shape, kind) => shape.forEach(([s, wide], k) => {
    for (const side of [-kind, kind]) {
      const n = grid.length / 3;
      grid.push(s, side, wide);
      blade.push(...own);
      foot.push(...at);
      if (k < shape.length - 1 && side < 0) index.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    }
  });
  for (let b = 0; b < blades; b++) { // those farther out lean more, and are shorter
    const own = (n) => scatter(b * 3.7 + 21.3 * n), out = Math.sqrt((b + 0.5) / blades), way = TAU * ((b * 0.618) % 1), long = (1 - 0.35 * own(1)) * (1.06 - 0.26 * out);
    const leaf = Array.from({ length: segments + 1 }, (_, k) => k / segments).map((s) => [s, 0.0029 * broad * long * (1 - s ** 2.4) ** 0.8]);
    grow([way + 1.4 * (own(2) - 0.5), 0.05 + 0.5 * out ** 1.5 + 0.14 * own(3), long, TAU * own(4)], [0.17 * out * Math.cos(way), 0.17 * out * Math.sin(way)], leaf, 1);
  }
  for (let b = 0; b < stalks; b++) {
    const own = (n) => scatter(b * 5.9 + 17.1 * n + 3), way = TAU * own(1);
    grow([way, 0.04 + 0.16 * own(2), 1.12 + 0.22 * own(3), TAU * own(4)], [0.09 * Math.cos(way), 0.09 * Math.sin(way)], ear, 2);
  }
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('grid', new BufferAttribute(new Float32Array(grid), 3));
  geometry.setAttribute('blade', new BufferAttribute(new Float32Array(blade), 4));
  geometry.setAttribute('foot', new BufferAttribute(new Float32Array(foot), 2));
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
    found.push({ x, z, h, gx, gz, tall: (0.62 + 0.45 * at(5)) * (0.55 + 0.45 * Math.min(1, edge, 1.6 * here)), own: TAU * at(6), dry: at(7), pick: at(8) });
  }
  return found;
}

export function makeGrass() {
  const mesh = new Group();
  const [shadows, ...sorts] = [SHADOWS, ...SORTS].map(({ most, far, ...sort }, n) => {
    const shape = tuft(sort), slots = makeSlots(shape, most, { root: 4, own: 4, slope: 2 }), drawn = new Mesh(shape, n ? material : shadow);
    drawn.frustumCulled = drawn.matrixAutoUpdate = false;
    mesh.add(drawn);
    return { slots, most, far, drawn, count: 0 };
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
      for (const sort of [shadows, ...sorts]) sort.count = 0;
      const seen = view();
      grass.brushed = 0;
      const heard = [0, [0, 0]];
      for (const one of near) {
        const { x, z, h, gx, gz, tall, own, dry, pick } = one;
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
        const y = vacuum.amplitude === 1 ? h : land.at(dx, dz)[0], wind = 0.34 + 0.34 * weather.fair + 0.5 * gusts.at(dx, dz)[0];
        if (!(one.until > t)) { one.sun = sunlit(dx, y + 0.2, dz); one.until = t + 1 + pick; } // it moves slowly
        for (const what of away < SHADOWS.far && one.sun * shared.uBeam.value > 0.01 && shadows.count < SHADOWS.most ? [sort, shadows] : [sort]) {
          const n = what.count++;
          what.slots.root.setXYZW(n, dx, y, dz, tall * grown);
          what.slots.own.setXYZW(n, own, dry, one.sun, wind);
          what.slots.slope.setXY(n, gx, gz);
        }
      }
      grass.heard = heard;
      for (const { slots, drawn, count } of [shadows, ...sorts]) {
        drawn.geometry.instanceCount = count;
        drawn.visible = count > 0;
        if (count) send(slots, count);
      }
    },
  };
  return grass;
}
