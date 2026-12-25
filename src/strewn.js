import { BufferAttribute, DoubleSide, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial } from 'three';
import { STREWN } from './forms.js';
import { grainsGLSL, inView } from './ground.js';
import { lightGLSL, shedGLSL } from './light.js';
import { placesNear } from './places.js';
import { psiGLSL, scatter, TAU, vacuum } from './psi.js';
import { triangles, weave } from './sheets.js';
import { skyGLSL } from './sky.js';
import { pastGLSL } from './trees.js';
import { land, shared, sunlit, wrack } from './world.js';

// What the sea leaves on the sand: shells, pebbles, weed and sticks, most of it in the line where the
// highest waves end.

const REACH = 15, FAR = 42;        // m, how far from you small things are drawn, and large ones
const CLOSE = 4.5;                 // m, within which they are drawn in detail
const TRIES = 14;                  // chances of something lying in a square metre

// What is common in the line, below it and above it. `tones`: path difference and strength of the colour
// (see light.js), how bright, how much the first varies, in how many bands. `size`: least, most.
const KINDS = {
  weed: { common: [44, 1, 0.5], size: [0.6, 1.35], large: true, tones: [[474, 0.85, 0.15, 30, 3], [520, 0.7, 0.09, 40, 2], [446, 0.85, 0.24, 22, 4]] },
  stick: { common: [5, 0.6, 9], size: [0.5, 1.5], large: true, tones: [[372, 0.42, 0.42, 16, 7], [420, 0.5, 0.3, 14, 5]] },
  cockle: { common: [19, 22, 34], size: [0.75, 1.35], upturned: 0.45, tones: [[300, 0.5, 0.95, 60, 3], [345, 0.6, 0.85, 70, 4], [418, 0.62, 0.72, 45, 5], [470, 0.55, 0.5, 60, 4], [600, 0.3, 0.5, 60, 3]] },
  scallop: { common: [7, 6, 9], size: [0.8, 1.3], upturned: 0.5, tones: [[430, 0.7, 0.8, 40, 5], [300, 0.45, 0.95, 90, 4], [470, 0.7, 0.55, 40, 6], [520, 0.35, 0.6, 60, 4]] },
  mussel: { common: [12, 9, 6], size: [0.8, 1.35], upturned: 0.4, tones: [[640, 0.62, 0.075, 40, 5], [600, 0.5, 0.11, 60, 6]] },
  whelk: { common: [6, 5, 9], size: [0.7, 1.4], tones: [[330, 0.55, 0.85, 45, 9], [400, 0.6, 0.62, 60, 11], [300, 0.3, 0.8, 20, 6]] },
  'moon snail': { common: [6, 8, 6], size: [0.65, 1.3], tones: [[350, 0.6, 0.75, 50, 8], [420, 0.55, 0.55, 50, 7], [580, 0.35, 0.45, 40, 6]] },
  starfish: { common: [2, 5, 0.3], size: [0.8, 1.4], tones: [[432, 0.92, 0.8, 24, 3], [462, 0.9, 0.6, 24, 3]] },
  pebble: { common: [8, 24, 14], size: [0.5, 1.3], tones: [[350, 0.25, 0.4, 20, 2], [560, 0.2, 0.2, 30, 3], [450, 0.45, 0.36, 24, 2], [300, 0.2, 0.75, 12, 2]] },
  cobble: { common: [5, 19, 12], size: [0.6, 1.5], tones: [[380, 0.25, 0.3, 24, 2], [600, 0.25, 0.16, 30, 2], [330, 0.2, 0.5, 40, 6]] },
};
const NAMES = Object.keys(KINDS), totals = [0, 1, 2].map((zone) => NAMES.reduce((sum, name) => sum + KINDS[name].common[zone], 0));

// How far along its growth a part of a shell is, 0..1, given where it is on the sheet.
const ROUND = (u, v) => 0.5 - 0.5 * Math.cos(TAU * v);
const GROWN = { cockle: ROUND, scallop: ROUND, mussel: ROUND, starfish: (u) => 1 - Math.abs(2 * u - 1) };

/** One kind of thing as a mesh to be drawn again and again, its lowest part a little below y = 0. */
function shape(name, coarse) {
  const skins = STREWN[name].map((skin) => weave(skin, coarse)), geometry = new InstancedBufferGeometry();
  const count = skins.reduce((sum, { size }) => sum + size, 0), position = new Float32Array(count * 3), grown = [], index = [];
  const valve = KINDS[name].upturned;
  let start = 0;
  for (const skin of skins) {
    skin.sum(0, position, start);
    for (const n of triangles(skin, start)) index.push(n);
    for (let i = 0; i < skin.rows; i++) for (let j = 0; j < skin.v; j++) {
      grown.push((GROWN[name] ?? ((u) => u))(i / skin.u, j / skin.v), valve && j > skin.v / 2 ? 1 : 0);
    }
    start += skin.size;
  }
  let low = Infinity, high = -Infinity;
  for (let i = 1; i < position.length; i += 3) { low = Math.min(low, position[i]); high = Math.max(high, position[i]); }
  for (let i = 1; i < position.length; i += 3) position[i] -= low + 0.12 * (high - low);
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('grown', new BufferAttribute(new Float32Array(grown), 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return { geometry, high: 0.88 * (high - low) + 0.003 };
}

const lieGLSL = /* glsl */ `
attribute vec4 place;  // where it lies, and how large it is
attribute vec4 pose;   // which way it is turned (cosine, sine), and the slope of the sand there
attribute vec4 over;   // −1 if it lies on its back, and how far that lifts it; bands of colour; its own phase
attribute float sun;   // whether the sun gets there, past the dunes
// From the thing's own frame to where it lies. w: height above the sand.
vec4 lie(vec3 p) {
  p = vec3(p.x, over.x * p.y + over.y, p.z) * place.w * uPsi;
  vec2 q = vec2(pose.x * p.x + pose.y * p.z, pose.x * p.z - pose.y * p.x);
  return vec4(place.xyz + vec3(q.x, p.y + dot(pose.zw, q), q.y), p.y);
}
`;

const material = new ShaderMaterial({
  side: DoubleSide, uniforms: shared,
  vertexShader: /* glsl */ `
    ${psiGLSL}${lieGLSL}
    attribute vec2 grown;
    attribute vec4 tone;
    varying vec3 vPos, vNormal;
    varying vec4 vTone, vGrown;
    varying float vSunlit;
    void main() {
      vec3 n = vec3(normal.x, over.x * normal.y, normal.z);
      n = vec3(pose.x * n.x + pose.y * n.z, n.y, pose.x * n.z - pose.y * n.x);
      vNormal = vec3(n.x - pose.z * n.y, n.y, n.z - pose.w * n.y);
      vPos = lie(position).xyz; vTone = tone; vGrown = vec4(grown, over.zw);
      vSunlit = sun;
      gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.);
    }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}${lightGLSL}${skyGLSL}
    uniform vec3 uEye, uLamp;
    uniform float uBeam;
    ${shedGLSL}${pastGLSL}
    varying vec3 vPos, vNormal;
    varying vec4 vTone, vGrown;
    varying float vSunlit;
    void main() {
      vec3 ray = vPos - uEye, v = normalize(ray), n = normalize(vNormal);
      if (dot(n, v) > 0.) n = -n;
      float facing = dot(n, uLamp), direct = max(0., facing) * vSunlit;
      if (direct * uBeam > .0005) direct *= past(vPos);
      // it grew in bands, which one wave draws and a slower one bends
      float band = psi(1., TAU * vGrown.z * vGrown.x + vGrown.w + psi(1.2, 5. * vGrown.x + 3. * vGrown.w).x).x;
      vec3 coat = film(vTone.x + vTone.w * band, vTone.y) * vTone.z * (1. + .12 * band);
      coat = mix(coat, film(296. + 26. * vGrown.x, .42) * .8, .8 * vGrown.y);
      vec3 light = coat * (uFill * (.16 + .5 * (.5 + .5 * n.y)) + uBeam * (.95 * direct + .16 * vSunlit * (.5 + .5 * facing)));
      vec3 r = reflect(v, n);
      light += .55 * fresnel(dot(v, n), 1.5) * air(normalize(vec3(r.x, abs(r.y) + .05, r.z))) * smoothstep(-.3, .3, r.y);
      float dusk = smoothstep(.75, .25, uFill);
      if (dusk > 0.) light += coat * (8. * dusk * shed(vPos, n) + 1.6 * torch(vPos, n));
      light = mix(air(normalize(vec3(v.x, max(v.y, .015), v.z))), light, exp(-length(ray) / 330.));
      gl_FragColor = vec4(encode(light) + dither(gl_FragCoord.xy), 1.);
    }`,
});

// Its shadow is the thing itself, moved along the beam until it lies in the sand.
const shadow = new ShaderMaterial({
  side: DoubleSide, uniforms: shared, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4,
  vertexShader: /* glsl */ `
    ${psiGLSL}${lieGLSL}
    uniform vec3 uLamp;
    varying vec3 vPos, vNormal;
    varying float vSunlit;
    void main() {
      vec4 p = lie(position);
      vSunlit = sun;
      vNormal = normalize(vec3(-pose.z, 1., -pose.w));
      vPos = p.xyz - uLamp * max(0., p.w) * vNormal.y / max(.13, dot(uLamp, vNormal)) + vec3(0., .0015, 0.);
      gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.);
    }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}${lightGLSL}${skyGLSL}
    uniform vec3 uEye, uLamp;
    uniform float uBeam;
    ${shedGLSL}${grainsGLSL}
    varying vec3 vPos, vNormal;
    varying float vSunlit;
    void main() {
      vec3 ray = vPos - uEye, v = normalize(ray), n = normalize(vNormal);
      vec3 light = grains(vPos, n, .25 * max(0., dot(n, uLamp)) * vSunlit, 1., 0., 0.);
      light = mix(air(normalize(vec3(v.x, max(v.y, .015), v.z))), light, exp(-length(ray) / 330.));
      gl_FragColor = vec4(encode(light) + dither(gl_FragCoord.xy), 1.);
    }`,
});

/** What lies in the square metre (i, j): [{ x, z, … }]. */
function strew(i, j) {
  const at = (n) => scatter(i * 12.713 + j * 31.17 + n * 7.77), found = [];
  const [h0, gx, gz] = land.survey(i + 0.5, j + 0.5);
  if (h0 < -0.2 || h0 > 1.5 || placesNear(i + 0.5, j + 0.5, 1.6).length) return found;
  for (let k = 0; k < TRIES; k++) {
    const x = i + at(k), z = j + at(k + 20), height = h0 + gx * (x - i - 0.5) + gz * (z - j - 0.5);
    const off = height - wrack.survey(x, z)[0], along = Math.cos(0.37 * x + 0.21 * z + 1) * Math.cos(0.29 * z - 0.13 * x);
    const line = Math.exp(-((off / 0.016) ** 2)), zone = line > 0.2 ? 0 : off < 0 ? 1 : 2;
    const chance = zone === 0 ? 0.95 * line * (0.6 + 0.4 * along) : zone === 1 ? 0.03 * (1 + along) : 0.012 * (1 + along) * Math.exp(-off);
    if (at(k + 40) > chance) continue;
    let left = at(k + 60) * totals[zone];
    const kind = NAMES.find((name) => (left -= KINDS[name].common[zone]) < 0), { size, tones, upturned = 0, large } = KINDS[kind];
    const [h, sx, sz] = land.survey(x, z), turn = TAU * at(k + 80), tone = tones[Math.floor(at(k + 100) * tones.length)];
    // weed lies along the line that the wave drew
    const way = kind === 'weed' ? Math.atan2(gx, -gz) + 0.9 * (at(k + 80) - 0.5) : turn;
    found.push({
      x, z, h, kind, large, back: at(k + 120) < upturned, own: TAU * at(k + 140), tone,
      size: size[0] + (size[1] - size[0]) * at(k + 160), pose: [Math.cos(way), Math.sin(way), sx, sz],
    });
  }
  return found;
}

export function makeStrewn() {
  const mesh = new Group(), kinds = {};
  for (const name of NAMES) kinds[name] = [false, true].map((coarse) => {
    const { geometry, high } = shape(name, coarse), most = coarse ? 220 : 40;
    const slots = Object.fromEntries(Object.entries({ place: 4, pose: 4, over: 4, tone: 4, sun: 1 }).map(([key, size]) => {
      const slot = new InstancedBufferAttribute(new Float32Array(most * size), size).setUsage(DynamicDrawUsage);
      geometry.setAttribute(key, slot);
      return [key, slot];
    }));
    const pair = [new Mesh(geometry, shadow), new Mesh(geometry, material)];
    for (const one of pair) { one.frustumCulled = false; mesh.add(one); }
    return { geometry, high, most, slots, pair, count: 0 };
  });

  const cells = new Map();
  let near = [], from = [Infinity, 0];
  /** Lists what lies within reach of (x, z): small things near by, large ones farther off. */
  function look(x, z) {
    from = [x, z];
    if (cells.size > 40000) cells.clear();
    near = [];
    const ci = Math.floor(x), cj = Math.floor(z);
    for (let i = ci - FAR; i <= ci + FAR; i++) for (let j = cj - FAR; j <= cj + FAR; j++) {
      const away = Math.hypot(i - ci, j - cj);
      if (away > FAR) continue;
      const key = i * 1e6 + j;
      if (!cells.has(key)) cells.set(key, strew(i, j));
      for (const one of cells.get(key)) if (one.large || away < REACH + 2) near.push(one);
    }
  }

  return {
    mesh,
    /**
     * Puts it all where you see it. `packets`: holes and heaps, `covered(x, z)`: whether something is
     * spread over an offset.
     */
    gather(you, packets, covered, t) {
      if (Math.hypot(you.x - from[0], you.z - from[1]) > 1) look(you.x, you.z);
      for (const pair of Object.values(kinds)) for (const one of pair) one.count = 0;
      const seen = inView(0.4);
      for (const thing of near) {
        const { x, z, h, kind, large, size, pose, back, own, tone } = thing;
        const dx = x - you.x, dz = z - you.z, away = Math.hypot(dx, dz), reach = large ? FAR : REACH;
        if (away > reach || !seen(dx, dz)) continue;
        const one = kinds[kind][+(away > CLOSE)];
        if (one.count === one.most || covered(dx, dz)) continue;
        let height = vacuum.amplitude === 1 ? h : land.at(dx, dz)[0], gone = false;
        for (const [px, pz, high, width] of packets) {
          const r = ((px - x) ** 2 + (pz - z) ** 2) / width ** 2;
          if (r < (high < 0 ? 2 : 1) && Math.abs(high) > 0.03) gone = true; // dug out, or buried under what was
        }
        if (gone) continue;
        const grown = size * Math.sin(TAU / 4 * Math.min(1, (reach - away) / 3)) ** 2, n = one.count++;
        one.slots.place.setXYZW(n, dx, height, dz, grown);
        one.slots.pose.setXYZW(n, ...pose);
        one.slots.over.setXYZW(n, back ? -1 : 1, back ? one.high : 0, tone[4], own);
        one.slots.tone.setXYZW(n, ...tone);
        if (!(thing.until > t)) { thing.sun = sunlit(dx, height + 0.05, dz); thing.until = t + 1 + scatter(own); } // it moves slowly
        one.slots.sun.setX(n, thing.sun);
      }
      for (const pair of Object.values(kinds)) for (const { geometry, slots, pair: both, count } of pair) {
        geometry.instanceCount = count;
        for (const one of both) one.visible = count > 0;
        if (count) for (const slot of Object.values(slots)) slot.needsUpdate = true;
      }
    },
  };
}
