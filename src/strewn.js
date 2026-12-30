import { BufferAttribute, DoubleSide, Group, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, ShaderMaterial } from 'three';
import { pouch } from './buried.js';
import { STREWN } from './forms.js';
import { giftsAbout } from './gifts.js';
import { shadedGLSL } from './ground.js';
import { coastal, shareOf } from './isle.js';
import { lightGLSL, shedGLSL } from './light.js';
import { heldTo, mould, turnGLSL } from './metal.js';
import { placesNear } from './places.js';
import { psiGLSL, scatter, TAU, vacuum } from './psi.js';
import { triangles, weave } from './sheets.js';
import { airGLSL, hazeGLSL } from './sky.js';
import { makeSlots, send } from './slots.js';
import { pastGLSL } from './trees.js';
import { land, lens, shared, sunlit, view, wrack } from './world.js';

// What the sea leaves on the sand: shells, pebbles, weed and sticks, most of it in the line where the
// highest waves end. And among them now and then a gift: see gifts.js.

const REACH = 15, FAR = 42;        // m, how far from you small things are drawn, and large ones
const GLINTS = 24;                 // m, from where gifts are seen
const CLOSE = 4.5, AFAR = 12;      // m, within which they are drawn in detail, and from where on large ones have the least
const TRIES = 14;                  // chances of something lying in a square metre

// What is common in the line, below it and above it. `tones`: path difference and strength of the colour
// (see light.js), how bright, how much the first varies, in how many bands. `size`: least, most; `thick`: how many times as
// thick as it was drawn, least, most. `says`: what there is to say about it if you pick it up; `flies`: how fast you can
// throw it, m/s, and what there is to say if it is flat; `tosses`: you throw it high up; `writes`: it is long enough to write
// with, and then it has a `name` of its own; `long`: so far from its middle, m, you can still take hold of it.
export const KINDS = {
  weed: { common: [44, 1, 0.5], size: [0.6, 1.35], large: true, tones: [[474, 0.85, 0.15, 30, 3], [520, 0.7, 0.09, 40, 2], [446, 0.85, 0.24, 22, 4]] },
  stick: { common: [5, 0.6, 9], size: [0.5, 1.5], large: true, long: 0.17, flies: [12], tosses: true, says: ['just right for throwing', 'somebody would love to bring it back'], tones: [[372, 0.42, 0.42, 16, 7], [420, 0.5, 0.3, 14, 5]] },
  cockle: { common: [19, 22, 34], size: [0.75, 1.35], upturned: 0.45, says: ['somebody lived in here', 'it had another half', 'its rings are its years'], tones: [[300, 0.5, 0.95, 60, 3], [345, 0.6, 0.85, 70, 4], [418, 0.62, 0.72, 45, 5], [470, 0.55, 0.5, 60, 4], [600, 0.3, 0.5, 60, 3]] },
  scallop: { common: [7, 6, 9], size: [0.8, 1.3], upturned: 0.5, says: ['it could swim, by clapping', 'it had two hundred eyes, all of them blue'], tones: [[430, 0.7, 0.8, 40, 5], [300, 0.45, 0.95, 90, 4], [470, 0.7, 0.55, 40, 6], [520, 0.35, 0.6, 60, 4]] },
  mussel: { common: [12, 9, 6], size: [0.8, 1.35], upturned: 0.4, says: ['it held on, until it did not', 'blue on the outside, and the sky on the inside'], tones: [[640, 0.62, 0.075, 40, 5], [600, 0.5, 0.11, 60, 6]] },
  whelk: { common: [6, 5, 9], size: [0.7, 1.4], hums: true, says: ['hold it to your ear'], tones: [[330, 0.55, 0.85, 45, 9], [400, 0.6, 0.62, 60, 11], [300, 0.3, 0.8, 20, 6]] },
  'moon snail': { common: [6, 8, 6], size: [0.65, 1.3], hums: true, says: ['hold it to your ear'], tones: [[350, 0.6, 0.75, 50, 8], [420, 0.55, 0.55, 50, 7], [580, 0.35, 0.45, 40, 6]] },
  starfish: { common: [2, 5, 0.3], size: [0.8, 1.4], says: ['it is alive'], tones: [[432, 0.92, 0.8, 24, 3], [462, 0.9, 0.6, 24, 3]] },
  pebble: { common: [8, 24, 14], size: [0.5, 1.3], thick: [0.42, 1.42], flies: [15, 'flat and round    a good one', 'as if it were made for skipping'], says: ['it was a mountain once', 'the sea has been working on it for ten thousand years'], tones: [[350, 0.25, 0.4, 20, 2], [560, 0.2, 0.2, 30, 3], [450, 0.45, 0.36, 24, 2], [300, 0.2, 0.75, 12, 2]] },
  branch: { common: [0.6, 0, 1.7], size: [1, 1.2], large: true, writes: true, long: 0.6, name: 'long stick', says: ['good for writing in the sand'], tones: [[372, 0.42, 0.42, 16, 9], [396, 0.46, 0.36, 14, 7]] },
  cobble: { common: [5, 19, 12], size: [0.6, 1.5], thick: [0.6, 1.3], flies: [11.5, 'flat    but it takes a strong arm'], says: ['the sea is not done with it yet', 'it was a mountain once'], tones: [[380, 0.25, 0.3, 24, 2], [600, 0.25, 0.16, 30, 2], [330, 0.2, 0.5, 40, 6]] },
};
/** Whether a thing is a stone that will skip. */
export const isFlat = ({ shape, thick }) => Boolean(KINDS[shape]?.flies && !KINDS[shape].tosses) && thick < 0.68;

const NAMES = Object.keys(KINDS), totals = [0, 1, 2].map((zone) => NAMES.reduce((sum, name) => sum + KINDS[name].common[zone], 0));

// How far along its growth a part of a thing is, 0..1, given where it is on the sheet.
const ROUND = (u, v) => 0.5 - 0.5 * Math.cos(TAU * v);
const GROWN = {
  cockle: ROUND, scallop: ROUND, mussel: ROUND, starfish: (u) => 1 - Math.abs(2 * u - 1),
  'holed stone': (u) => ROUND(0, u), 'sea urchin': (u, v) => ROUND(0, 5 * v), marble: (u, v) => 0.5 + 0.5 * Math.sin(TAU * v + 7 * u),
};
// How thick something clear is there, 0..1, as far as its slope does not tell.
const THICK = (u) => Math.abs(Math.cos(Math.PI * u)) ** 0.8, DEEP = { shard: THICK, slab: THICK, stub: THICK, amber: THICK };
// How far round you hold it first.
const FRONT = { duck: -1.2, whelk: 0.1, 'moon snail': 0.3 };
// Parts that are not like the rest of a thing: path difference and strength of their colour, and how bright.
const PAINTS = { blue: [604, 0.97, 0.62], orange: [440, 0.92, 1.3], black: [560, 0.3, 0.05], cord: [372, 0.42, 0.62], root: [420, 0.5, 0.42] };

/** One kind of thing: its skins, and what is known of every point on them. `fine`: how many times as many points. */
function sew(name, coarse, fine = 1) {
  const skins = STREWN[name].map(([kind, u, v, ...rest]) => weave([kind, u * fine, v * fine, ...rest], coarse)), geometry = new InstancedBufferGeometry();
  const grown = [], paint = [], index = [], valve = KINDS[name]?.upturned;
  let start = 0;
  for (const skin of skins) {
    const own = PAINTS[skin.coat];
    for (const n of triangles(skin, start)) index.push(n);
    for (let i = 0; i < skin.rows; i++) for (let j = 0; j < skin.v; j++) {
      grown.push((GROWN[name] ?? ((u) => u))(i / skin.u, j / skin.v), valve && j > skin.v / 2 ? 1 : 0);
      paint.push(...(own ?? [DEEP[name]?.(i / skin.u) ?? 1, 0, 0]), own ? 1 : 0);
    }
    start += skin.size;
  }
  for (const [key, values, size] of [['position', 3 * start, 3], ['grown', grown, 2], ['paint', paint, 4]]) {
    geometry.setAttribute(key, new BufferAttribute(new Float32Array(values), size));
  }
  geometry.setIndex(index);
  return { skins, geometry };
}

/** The same as a mesh to be drawn again and again, its lowest part a little below y = 0. */
function lay(name, coarse) {
  const { skins, geometry } = sew(name, coarse), { array } = geometry.attributes.position;
  let start = 0, low = Infinity, high = -Infinity;
  for (const skin of skins) { skin.sum(0, array, start); start += skin.size; }
  for (let i = 1; i < array.length; i += 3) { low = Math.min(low, array[i]); high = Math.max(high, array[i]); }
  for (let i = 1; i < array.length; i += 3) array[i] -= low + 0.12 * (high - low);
  geometry.computeVertexNormals();
  return { geometry, high: 0.88 * (high - low) + 0.003 };
}

const lieGLSL = /* glsl */ `
attribute vec4 place;  // where it lies, and how large it is
attribute vec4 pose;   // which way it is turned (cosine, sine), and the slope of the sand there
attribute vec4 over;   // how thick it is, below 0 if it lies on its back, and how far that lifts it; bands of colour; its own phase
attribute vec4 tone;   // its colour: see KINDS
attribute vec3 state;  // whether the sun gets there, past the dunes; how much light passes through it, below 0 if it is hollow; how smooth it is
attribute vec4 paint;  // the colour of a part that is not like the rest, and 1; or else how thick it is there, and 0
// From the thing's own frame to where it lies. w: height above the sand.
vec4 lie(vec3 p) {
  p = vec3(p.x, over.x * p.y + over.y, p.z) * place.w * uPsi;
  vec2 q = vec2(pose.x * p.x + pose.y * p.z, pose.x * p.z - pose.y * p.x);
  return vec4(place.xyz + vec3(q.x, p.y + dot(pose.zw, q), q.y), p.y);
}
`;

// `uTurn`: see heldTo in metal.js.
const material = (uTurn) => new ShaderMaterial({
  side: DoubleSide, uniforms: { ...shared, uTurn },
  vertexShader: /* glsl */ `
    ${psiGLSL}${hazeGLSL}${lieGLSL}
    uniform vec3 uEye;
    attribute vec2 grown;
    varying vec3 vPos, vNormal, vState;
    varying vec4 vTone, vGrown, vHaze, vAt;
    void main() {
      vec3 n = vec3(normal.x, normal.y / over.x, normal.z);
      n = vec3(pose.x * n.x + pose.y * n.z, n.y, pose.x * n.z - pose.y * n.x);
      vNormal = mat3(modelMatrix) * vec3(n.x - pose.z * n.y, n.y, n.z - pose.w * n.y);
      vPos = (modelMatrix * vec4(lie(position).xyz, 1.)).xyz;
      vTone = mix(tone, vec4(paint.xyz, 4.), paint.w); vGrown = vec4(grown, over.zw); vAt = vec4(position * 1000., paint.x);
      vState = vec3(state.x, state.yz * (1. - paint.w)); vHaze = haze(vPos - uEye, state.x);
      gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.);
    }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}${lightGLSL}${airGLSL}
    uniform vec3 uEye, uLamp;
    uniform float uBeam;
    uniform vec4 uTurn;
    ${shedGLSL}${pastGLSL}${turnGLSL}
    varying vec3 vPos, vNormal, vState;
    varying vec4 vTone, vGrown, vHaze, vAt;
    // Light from there, seen through something: the sky, or sand, and where they meet blurred.
    vec3 beyond(vec3 d, float blur, float open) {
      vec3 sand = film(352., .5) * (.42 * uFill + .62 * uBeam * open * max(.2, uLamp.y));
      return mix(sand, air(normalize(vec3(d.x, abs(d.y) + .04, d.z))), smoothstep(-blur, blur, d.y));
    }
    void main() {
      vec3 v = normalize(vPos - uEye), m = normalize(vNormal);
      if (dot(m, v) > 0.) m = -m;
      vec3 n = turn(m);
      v = turn(v);
      float facing = dot(n, uLamp), clear = vState.y, open = vState.x;
      if (uTurn.z < .5 && open * uBeam > .0005 && (facing > 0. || clear != 0.)) open *= past(vPos);
      float direct = max(0., facing) * open;
      // it grew in bands, which one wave draws and a slower one bends
      float band = psi(1., TAU * vGrown.z * vGrown.x + vGrown.w + psi(1.2, 5. * vGrown.x + 3. * vGrown.w).x).x;
      // seen from near by it is pitted all over
      float gap = 3.4 * length(fwidth(vAt.xyz)), pits = 0.;
      if (gap < 3.) {
        vec3 q = vAt.xyz + vGrown.w;
        vec2 slow = vec2(psi(1., dot(q, vec3(.83, -.37, .83)) + 1.7 * psi(1., dot(q, vec3(-.21, .5, .47))).x).x, psi(1., dot(q, vec3(-.47, .61, .93)) + 1.9 * psi(1., dot(q, vec3(.59, .3, -.27))).x).x);
        pits = psi(.36, dot(q, vec3(2.3, 1.3, 1.1)) + 3.1 * slow.x).x + psi(.36, dot(q, vec3(-1.4, 2.1, 2.3)) + 2.7 * slow.y).x
             + psi(.3, dot(q, vec3(.7, -2.4, 3.1)) + 2.3 * (slow.x - slow.y)).x + psi(.3, dot(q, vec3(-3.3, .9, 1.7)) + 2.1 * (slow.x + slow.y)).x;
        pits = (.5 * pits + .9 * packet(7., min(1., pits))) * exp(-.25 * gap * gap);
      }
      vec3 coat = film(vTone.x + vTone.w * band, vTone.y) * vTone.z * (1. + .12 * band + .16 * (1. - vState.z) * pits);
      coat = mix(coat, film(296. + 26. * vGrown.x, .42) * .8, .8 * vGrown.y);
      vec3 light = coat * (uFill * (.16 + .5 * (.5 + .5 * n.y)) + uBeam * (.95 * direct + .16 * vState.x * (.5 + .5 * facing)));
      vec3 r = bothWays(reflect(v, n));
      float dusk = smoothstep(.75, .25, uFill), way = abs(dot(n, v));
      if (clear != 0.) {       // the way light takes through it dyes it, the longer the deeper
        vec3 e = turn(m) == m ? v : normalize(vPos - uEye), dye = clamp(coat * 1.15, 0., 1.);
        float hollow = step(clear, 0.), rough = (1. - vState.z) * (1. - hollow);
        float deep = mix(vAt.w * mix(.35, 1., way), mix(.12, 1.7, pow(1. - way, 1.6)), hollow);
        vec3 d = normalize(e - (.55 - .4 * hollow) * (m + e * way) - .05 * rough * pits * m); // bent as by a lens
        vec3 seen = beyond(d, mix(.06, .34, rough), open);
        float glow = uBeam * open * (.5 * packet(3., dot(d, uLamp)) + mix(9., 2.2, rough) * packet(mix(260., 26., rough), dot(d, uLamp)));
        vec3 all = film(310., .4) * (uFill * (.62 + .3 * n.y) + uBeam * open * (.5 + .4 * facing) + glow);
        if (uTorch.w > 0.) all += film(330., .3) * 2.6 * torch(vPos, normalize(uTorch.xyz - vPos));
        light = pow(dye, vec3(1.5 * deep)) * mix(seen + film(310., .4) * glow, all, .62 * rough)
              + rough * (.05 + .04 * pits) * film(300., .3) * (uFill + 2.4 * uBeam * direct + 3. * torch(vPos, m));
      }
      light += fresnel(way, 1.5) * (mix(.55, 1., vState.z) * air(normalize(vec3(r.x, abs(r.y) + .05, r.z))) * smoothstep(-.3, .3, r.y)
        + (uBeam > .0005 && vState.z > .05 ? vState.z * open * sunlight(r, mix(.02, .0004, vState.z)) : vec3(0.)));
      if (dusk > 0.) light += coat * (8. * dusk * shed(vPos, n) + 1.6 * torch(vPos, m));
      gl_FragColor = vec4(encode(mix(vHaze.rgb, light, vHaze.a)) + dither(gl_FragCoord.xy), 1.);
    }`,
});
const lying = material({ value: [1, 0, 0, 1] }), held = material(heldTo);

// Its shadow is the thing itself, moved along the beam until it lies in the sand. What is clear throws coloured light there.
const shadow = new ShaderMaterial({
  side: DoubleSide, uniforms: shared, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4,
  vertexShader: /* glsl */ `
    ${psiGLSL}${hazeGLSL}${lieGLSL}
    uniform vec3 uEye, uLamp;
    varying vec3 vPos, vTone;
    varying vec4 vHaze;
    varying vec2 vSlope, vState;
    void main() {
      vec4 p = lie(position);
      vState = vec2(state.x, abs(state.y) * (1. - paint.w)); vTone = tone.xyz; vSlope = pose.zw;
      vPos = p.xyz - uLamp * max(0., p.w) / max(.13, uLamp.y - dot(uLamp.xz, pose.zw)) + vec3(0., .0015 + .0008 * paint.w, 0.);
      vHaze = haze(vPos - uEye, state.x);
      gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.);
    }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}${lightGLSL}${airGLSL}
    uniform vec3 uLamp;
    uniform float uBeam, uTide;
    ${shadedGLSL}
    varying vec3 vPos, vTone;
    varying vec4 vHaze;
    varying vec2 vSlope, vState;
    void main() {
      float wet;
      vec3 light = shaded(vPos, vSlope, mix(.25, .8, vState.y) * vState.x, wet);
      if (vState.y > 0.) light *= mix(vec3(1.), 1.5 * film(vTone.x, .85 * vTone.y) * vTone.z, .8 * vState.y);
      gl_FragColor = vec4(encode(mix(vHaze.rgb, light, vHaze.a)) + dither(gl_FragCoord.xy), 1.);
    }`,
});

/** What lies in the square metre (i, j): [{ x, z, … }]. */
function strew(i, j) {
  const at = (n) => scatter(i * 12.713 + j * 31.17 + n * 7.77), found = [];
  const [h0, gx, gz] = land.survey(i + 0.5, j + 0.5);
  if (h0 < -0.2 || h0 > 1.5 || placesNear(i + 0.5, j + 0.5, 1.6).length) return found;
  const often = Math.max(coastal(i, j), 0.3 * shareOf('marsh', i, j));
  if (!often) return found;
  for (let k = 0; k < TRIES; k++) {
    const x = i + at(k), z = j + at(k + 20), height = h0 + gx * (x - i - 0.5) + gz * (z - j - 0.5);
    const off = height - wrack.survey(x, z)[0], along = Math.cos(0.37 * x + 0.21 * z + 1) * Math.cos(0.29 * z - 0.13 * x);
    const line = Math.exp(-((off / 0.016) ** 2)), zone = line > 0.2 ? 0 : off < 0 ? 1 : 2;
    const chance = zone === 0 ? 0.95 * line * (0.6 + 0.4 * along) : zone === 1 ? 0.03 * (1 + along) : 0.012 * (1 + along) * Math.exp(-off);
    if (at(k + 40) > often * chance) continue;
    let left = at(k + 60) * totals[zone];
    const shape = NAMES.find((name) => (left -= KINDS[name].common[zone]) < 0), { size, thick = [1, 1], tones, upturned = 0, large, gloss = 0 } = KINDS[shape];
    const [h, sx, sz] = land.survey(x, z), turn = TAU * at(k + 80), tone = tones[Math.floor(at(k + 100) * tones.length)];
    // weed lies along the line that the wave drew
    const way = shape === 'weed' ? Math.atan2(gx, -gz) + 0.9 * (at(k + 80) - 0.5) : turn;
    found.push({
      x, z, h, shape, name: KINDS[shape].name ?? shape, large, back: at(k + 120) < upturned, own: TAU * at(k + 140), tone, clear: 0, gloss,
      size: size[0] + (size[1] - size[0]) * at(k + 160), thick: thick[0] + (thick[1] - thick[0]) * at(k + 180), pose: [Math.cos(way), Math.sin(way), sx, sz],
    });
  }
  return found;
}

/** Something that lies there, as a mesh to be held up: see mould in metal.js. */
export function lift({ shape, tone, clear, gloss, own, thick = 1 }) {
  const { skins, geometry } = sew(shape, false, shape in DEEP ? 3 : 2), values = { place: [0, 0, 0, 1], pose: [1, 0, 0, 0], over: [thick, 0, tone[4], own], tone: tone.slice(0, 4), state: [1, clear, gloss] };
  for (const [key, value] of Object.entries(values)) geometry.setAttribute(key, new InstancedBufferAttribute(new Float32Array(value), value.length));
  geometry.instanceCount = 1;
  const mesh = Object.assign(mould(skins, geometry, held, true), { front: FRONT[shape] ?? 0.8 });
  mesh.span.y *= thick;
  return mesh;
}

export function makeStrewn() {
  const mesh = new Group(), kinds = {};
  /** Has what it takes to draw one shape, near by and farther off. */
  function prepare(name) {
    kinds[name] = (KINDS[name]?.large ? [0, 1, 2] : [0, 1]).map((coarse) => {
      const { geometry, high } = lay(name, coarse), most = !KINDS[name] ? 12 : coarse ? 220 : 40;
      const slots = makeSlots(geometry, most, { place: 4, pose: 4, over: 4, tone: 4, state: 3 });
      const pair = [new Mesh(geometry, shadow), new Mesh(geometry, lying)];
      for (const one of pair) { one.frustumCulled = one.matrixAutoUpdate = false; mesh.add(one); }
      return { geometry, high, most, slots, pair, count: 0 };
    });
  }
  NAMES.forEach(prepare);

  const cells = new Map(), gifts = giftsAbout(FAR);
  let near = [], from = [Infinity, 0], least = REACH; // how far off small things are listed, too, but for 2 m
  /** Lists what lies within reach of (x, z): small things near by, large ones farther off. */
  function look(x, z) {
    from = [x, z];
    if (cells.size > 40000) cells.clear();
    near = gifts(x, z).filter(({ key }) => !pouch.dug.has(key));
    const ci = Math.floor(x), cj = Math.floor(z);
    for (let i = ci - FAR; i <= ci + FAR; i++) for (let j = cj - FAR; j <= cj + FAR; j++) {
      const away = Math.hypot(i - ci, j - cj);
      if (away > FAR) continue;
      const key = i * 1e6 + j;
      if (!cells.has(key)) cells.set(key, strew(i, j));
      for (const one of cells.get(key)) if (one.large || away < least + 2) near.push(one);
    }
  }
  /** Through a spyglass you see small things farther off, and no more of them, as you see less to both sides. */
  const reachOf = ({ large, gift }) => (large ? FAR : Math.min(FAR - 2, (gift ? GLINTS : REACH) * Math.sqrt(lens.power)));
  /** Bare rock is swept clean by every tide; and what lies in a pool, nobody sees. */
  const swept = (rock) => rock && (rock.stone || rock.level > rock.high);

  return {
    mesh,
    /** All that lies within so many metres of you. */
    about: (you, reach) => near.filter(({ gone, x, z }) => !gone && Math.hypot(x - you.x, z - you.z) < reach && !swept(land.rock(x - you.x, z - you.z))),

    /** Something small has come to lie elsewhere. Returns it as it lies there. */
    put(thing, x, z) {
      const [h, sx, sz] = land.survey(x, z), key = Math.floor(x) * 1e6 + Math.floor(z), moved = { ...thing, x, z, h, gone: false, until: 0, pose: [thing.pose[0], thing.pose[1], sx, sz] };
      cells.get(key)?.push(moved);
      near.push(moved);
      return moved;
    },

    /**
     * Puts it all where you see it. `packets`: holes and heaps, `covered(x, z)`: whether something is
     * spread over an offset.
     */
    gather(you, packets, covered, t) {
      const most = reachOf({});
      if (Math.hypot(you.x - from[0], you.z - from[1]) > 1 || most > least || (most === REACH && least > REACH)) { least = most > REACH ? FAR - 2 : REACH; look(you.x, you.z); }
      for (const pair of Object.values(kinds)) for (const one of pair) one.count = 0;
      const seen = view(), up = Math.max(0, shared.uEye.value[1] - you.eye); // from high up small things are too small to be seen
      for (const thing of near) {
        const { x, z, h, shape, size, thick = 1, pose, back, own, tone, clear, gloss, large } = thing;
        const dx = x - you.x, dz = z - you.z, away = Math.hypot(dx, dz), reach = reachOf(thing) - (large ? 0 : up);
        if (thing.gone || away > reach || !seen(dx, dz, 0.4, h)) continue;
        if (!kinds[shape]) prepare(shape);
        const ways = kinds[shape], one = ways[(away + up) / lens.power < CLOSE ? 0 : large && (away + up) / lens.power > AFAR ? ways.length - 1 : 1]; // of gifts there are only two
        if (one.count === one.most || covered(dx, dz)) continue;
        const rock = land.rock(dx, dz);
        if (swept(rock)) continue;
        let height = rock ? rock.high : vacuum.amplitude === 1 ? h : land.at(dx, dz)[0], under = false;
        for (const [px, pz, high, width] of packets) {
          const r = ((px - x) ** 2 + (pz - z) ** 2) / width ** 2;
          if (r < (high < 0 ? 2 : 1) && Math.abs(high) > 0.03) under = true; // dug out, or buried under what was
        }
        if (under) continue;
        const grown = size * Math.sin(TAU / 4 * Math.min(1, (reach - away) / 3)) ** 2, n = one.count++;
        one.slots.place.setXYZW(n, dx, height, dz, grown);
        one.slots.pose.setXYZW(n, ...pose);
        one.slots.over.setXYZW(n, back ? -thick : thick, back ? one.high : 0, tone[4], own);
        one.slots.tone.setXYZW(n, ...tone);
        if (!(thing.until > t)) { thing.sun = sunlit(dx, height + 0.05, dz); thing.until = t + 1 + scatter(own); } // it moves slowly
        one.slots.state.setXYZ(n, thing.sun, clear, gloss);
      }
      for (const pair of Object.values(kinds)) for (const { geometry, slots, pair: both, count } of pair) {
        geometry.instanceCount = count;
        for (const one of both) one.visible = count > 0;
        if (count) send(slots, count);
      }
    },
  };
}
