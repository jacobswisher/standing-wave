import { BufferAttribute, BufferGeometry, DoubleSide, Matrix4, Mesh, Quaternion, ShaderMaterial, Vector3 } from 'three';
import { bodyGLSL } from './body.js';
import { FORMS, STANDING } from './forms.js';
import { lightGLSL, shedGLSL } from './light.js';
import { psiGLSL, scatter, TAU } from './psi.js';
import { shadeGLSL, standIn } from './shade.js';
import { triangles, weave } from './sheets.js';
import { airGLSL, hazeGLSL } from './sky.js';
import { land, mirrorGLSL, shared, sunlitGLSL } from './world.js';

// Solid things: the finds, the detector itself, and what stands about on the shore. Their shapes are
// standing waves on a sheet (see tools/forms.mjs). Their colour is the share of a wave that a conductor throws back,
// |ψ_out / ψ_in|², which is all that makes gold yellow.

// Index n and loss k of the wave inside the metal, at 650, 532 and 450 nm.
const METALS = {
  aluminium: [[1.49, 0.94, 0.62], [7.82, 6.42, 5.47]],
  silver: [[0.14, 0.13, 0.15], [4.2, 3.2, 2.5]],
  gold: [[0.16, 0.54, 1.4], [3.4, 2.23, 1.9]],
  copper: [[0.21, 1.1, 1.2], [3.7, 2.6, 2.4]],
  brass: [[0.44, 0.6, 1.2], [3.8, 2.7, 1.95]],
  nickel: [[2.1, 1.8, 1.6], [3.9, 3.3, 2.7]],
  iron: [[2.9, 2.9, 2.6], [3.1, 2.95, 2.8]],
  lead: [[2, 1.9, 1.7], [3.5, 3.3, 3.1]],
  plastic: [[1.5, 1.5, 1.5], [0, 0, 0]],
  glass: [[1.52, 1.53, 1.54], [0, 0, 0]],
  gem: [[1.76, 1.77, 1.78], [0, 0, 0]],
  wood: [[1.45, 1.45, 1.45], [0, 0, 0]],
  stone: [[1.5, 1.5, 1.5], [0, 0, 0]],
};

// What lies on top: path difference and strength of its colour (see light.js), how bright it
// is, how much it covers, and how rough it is: what is smoother than 0.08 mirrors like glass. Then, unless it is 26 nm, how much
// the path varies from place to place.
const COATS = {
  bare: [300, 0.5, 0.5, 0.06, 0.05],
  worn: [430, 0.6, 0.35, 0.3, 0.12],
  dull: [300, 0.5, 0.75, 0.42, 0.3],
  rust: [462, 0.9, 0.62, 0.97, 0.4],
  rusty: [455, 0.85, 0.55, 0.68, 0.3],
  tarnish: [500, 0.55, 0.16, 0.5, 0.14],
  grimy: [440, 0.7, 0.2, 0.5, 0.2],
  brown: [455, 0.8, 0.3, 0.62, 0.2],
  verdigris: [1285, 0.36, 0.42, 0.42, 0.2],
  weathered: [1240, 0.3, 0.4, 0.78, 0.45, 12],
  chalky: [300, 0.35, 0.8, 0.62, 0.4],
  crust: [470, 0.5, 0.07, 0.72, 0.22],
  enamel: [280, 0.6, 1.3, 1, 0.1],
  label: [610, 0.7, 0.3, 0.75, 0.3],
  black: [300, 0.3, 0.032, 1, 0.25],
  carbon: [600, 0.2, 0.075, 1, 0.1],
  screen: [590, 0.5, 0.02, 1, 0.1],
  sapphire: [606, 0.97, 0.9, 0.7, 0.03],
  'faded red': [480, 0.85, 0.6, 0.7, 0.3],
  'old gold': [404, 0.85, 0.62, 0.42, 0.2],
  'fine gold': [404, 0.85, 0.7, 0.24, 0.07],
  'chipped red': [492, 0.97, 0.75, 0.8, 0.2],
  'faded gold': [400, 0.8, 0.7, 0.66, 0.25],
  'orange plastic': [424, 0.86, 0.8, 0.94, 0.12, 8],
  'bottle green': [1314, 0.3, 0.13, 1, 0.03, 5],
  'letter in green glass': [1306, 0.17, 0.95, 1, 0.03, 5],
  cork: [402, 0.3, 1, 1, 0.5],
  oak: [452, 0.6, 0.2, 1, 0.5],
  driftwood: [372, 0.42, 0.42, 1, 0.5],
  charred: [580, 0.3, 0.035, 1, 0.4],
  embers: [580, 0.3, 0.05, 1, 0.5],
  stone: [350, 0.3, 0.34, 1, 0.5],
  'faded blue': [672, 0.5, 0.56, 0.84, 0.35],
  'buoy red': [481, 0.95, 0.62, 0.84, 0.3, 9],
  whitewash: [296, 0.34, 0.86, 1, 0.5],
  'red paint': [481, 0.94, 0.62, 1, 0.35, 7],
  'dark paint': [620, 0.4, 0.09, 1, 0.3],
  lamp: [300, 0.3, 0.16, 0.3, 0.04],
  sand: [0, 0, 0, 1, 0.5], // no colour of its own: see castle.js
  bone: [318, 0.3, 0.66, 1, 0.45],
  lichen: [330, 0.26, 0.3, 1, 0.5, 52],
  basalt: [300, 0.16, 0.05, 1, 0.42, 20],
  salt: [290, 0.12, 1.5, 1, 0.4, 8],
  bark: [412, 0.36, 0.17, 1, 0.5],
  thatch: [392, 0.52, 0.34, 1, 0.5],
  canvas: [366, 0.36, 0.72, 1, 0.5],
  'faded green': [1256, 0.3, 0.46, 0.95, 0.35],
  tarred: [452, 0.4, 0.05, 1, 0.45],
};
// Of some of them: how much the grain of the wood shows, or the streaks left by rain.
const GRAIN = { oak: 1, driftwood: 1, charred: 0.8, weathered: 0.4, 'faded blue': 0.45, whitewash: 0.22, 'red paint': 0.22, 'buoy red': 0.3, bone: 0.3, bark: 0.9, lichen: 0.13, thatch: 0.9, canvas: 0.12, 'faded green': 0.4, tarred: 0.7 };
// What shines by itself: 1 evenly, 2 in glowing spots.
const ALIGHT = { lamp: 1, embers: 2 };

const conductorGLSL = /* glsl */ `
// Share of a wave thrown back by a medium of index n + ik, met at an angle with this cosine.
vec3 conductor(float c, vec3 n, vec3 k) {
  vec3 s = n * n + k * k, b = 2. * n * c;
  vec3 along = (s * c * c - b + 1.) / (s * c * c + b + 1.);
  return .5 * (along + 1.) * (s - b + c * c) / (s + b + c * c);
}
`;

/**
 * You hold a find to the light: its sky is turned by an angle (given as cosine and sine), and
 * as bright behind you as ahead (third number 1), so that it shows its colour from any side.
 * The fourth, below 1, tilts what it mirrors towards the bright horizon.
 */
export const heldTo = { value: [1, 0, 1, 1] };
export const turnGLSL = /* glsl */ `
vec3 turn(vec3 d) { return vec3(uTurn.x * d.x - uTurn.y * d.z, d.y, uTurn.y * d.x + uTurn.x * d.z); }
vec3 bothWays(vec3 d) {
  vec2 sun = normalize(uLamp.xz);
  d.xz -= 2. * uTurn.z * min(0., dot(d.xz, sun)) * sun;
  return d;
}
`;

const grainGLSL = /* glsl */ `
// Wood grows a ring a year. Sawn lengthwise they are waves that run round a beam and hardly change
// along it. at: how far along, cosine and sine of the angle. Returns light and dark, and cracks.
vec2 grain(vec3 at) {
  float a = atan(at.z, at.y), gap = length(dFdx(at.yz)) + length(dFdy(at.yz));
  float bend = psi(1.2, .9 * at.x + 2. * a).x + psi(.8, 2.6 * at.x - a + 1.).x + psi(.2, 11. * at.x + 3. * a).x;
  vec3 seen = exp(-.25 * gap * gap * vec3(49., 361., 1369.));
  float rings = psi(.5, 7. * a + bend).x * seen.x + psi(.6, 19. * a + 1.6 * bend).x * seen.y + psi(.5, 37. * a - 2.7 * bend).x * seen.z;
  float crack = packet(50., psi(1., 4. * a + 1.1 * bend).x) * smoothstep(-.2, .7, psi(1., 1.3 * at.x + 2.1 * a).x);
  return vec2(rings, crack * exp(-9. * gap));
}
`;

/** Waves from everywhere, about so many radians per unit long, as terms of a sum in q: |ψ|² of that is 1 on average, and grainy. */
const waves = (many, long, seed) => Array.from({ length: many }, (_, n) => {
  const chance = (k) => scatter(n * 7.7 + k * 3.1 + seed), up = 2 * chance(0) - 1, turn = TAU * chance(1), k = long * (0.7 + 0.6 * chance(2));
  const way = [Math.sqrt(1 - up * up) * Math.cos(turn), up, Math.sqrt(1 - up * up) * Math.sin(turn)].map((v) => (k * v).toFixed(3));
  return `psi(${(1 / Math.sqrt(many)).toFixed(4)}, dot(q, vec3(${way})) + ${(TAU * chance(3)).toFixed(3)})`;
}).join('\n    + ');
const cakeGLSL = /* glsl */ `
// What years in the sand bake onto a thing: how thick that is about a place on it, about −1..1; and its clods and grains.
float cake(vec3 q) {
  return .8 * (${waves(6, 0.95, 4)}).x;
}
vec2 clod(vec3 q) {
  return ${waves(7, 2.6, 21)};
}
vec2 grit(vec3 q) {
  return ${waves(9, 7.5, 37)};
}
`;

// `uAlight` is given for what stands about on the shore: the light it gives off, if any. Such things
// also cast shadows on themselves, fade into the distance, and are mirrored in the water. All others may have a crust.
const material = ({ uTurn = { value: [1, 0, 0, 1] }, uAlight }) => ((shore, small) => new ShaderMaterial({
  side: DoubleSide, uniforms: { ...shared, uTurn, ...(uAlight && { uAlight }) },
  vertexShader: /* glsl */ `
    ${shore`${psiGLSL}${hazeGLSL}${mirrorGLSL}${land.glsl}`}
    attribute vec3 index, loss, coat;
    attribute vec4 cover; // share, roughness, blotches per metre, how much the colour varies
    ${shore`
    attribute vec4 grain;                    // how far along, cosine, sine, how much of it shows
    attribute float alight;
    uniform vec3 uEye, uLamp;
    varying vec4 vGrain, vHaze;
    varying float vAlight, vSunlit;
    ${sunlitGLSL}`}
    ${small`${psiGLSL}${cakeGLSL}
    attribute float crust;                   // how much of it is left there, 0..1: see crust.js
    varying float vCrust;
    varying vec3 vOut;                       // where its surface is, as vAt tells where that of the thing is`}
    varying vec3 vPos, vNormal, vAt, vIndex, vLoss, vFilm;
    varying vec3 vCover;
    void main() {
      vCover = cover.xyw;
      vec3 own = position;
      ${small`
      vCrust = crust;
      if (crust > 0.) own += normal * crust * (.8 + .6 * cake(position * cover.z) + .3 * length(clod(position * cover.z))) / cover.z;
      vOut = own * cover.z;`}
      vec4 at = modelMatrix * vec4(own * uPsi, 1.);
      vPos = at.xyz; vNormal = mat3(modelMatrix) * normal; vAt = position * cover.z;
      vIndex = index; vLoss = loss; vFilm = coat;
      ${shore`
      vGrain = grain; vAlight = alight;
      vSunlit = sunlit(at.xyz); vHaze = haze(at.xyz - uEye, vSunlit);
      at.y = mirrored(at.y);`}
      gl_Position = projectionMatrix * viewMatrix * at;
    }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}${lightGLSL}${airGLSL}${conductorGLSL}
    uniform vec3 uEye, uLamp;
    uniform float uBeam;
    uniform vec4 uTurn;
    varying vec3 vPos, vNormal, vAt, vIndex, vLoss, vFilm;
    varying vec3 vCover;
    ${small`varying float vCrust;
    varying vec3 vOut;
    ${cakeGLSL}`}
    ${shore`uniform vec2 uAcross;
    ${shadeGLSL}${bodyGLSL}${shedGLSL}${grainGLSL}
    uniform vec3 uAlight;
    uniform float uTime;
    varying vec4 vGrain, vHaze;
    varying float vAlight, vSunlit;`}
    ${turnGLSL}
    void main() {
      float around = 1., open = 1.;            // is it in the shade of a dune, or of something nearer?
      ${shore`
      around = vSunlit;
      if (around * uBeam > .0005) {            // (first, while few registers are taken)
        vec3 lit = normalize(vNormal) * -sign(dot(vNormal, vPos - uEye));
        if (dot(lit, uLamp) > 0.) open = around * pastYou(vPos) * shade(vPos + .03 * lit);
      }`}
      vec3 v = turn(normalize(vPos - uEye)), n = turn(normalize(vNormal));
      if (dot(n, v) > 0.) n = -n;
      vec3 r = bothWays(reflect(v, n));
      r = normalize(vec3(r.x + .01, r.y * uTurn.w, r.z));
      float cosine = max(.02, -dot(v, n)), rough = vCover.y;
      n = bothWays(n);
      vec2 fibre = vec2(0.);
      ${shore`if (vGrain.w > 0.) fibre = vGrain.w * grain(vGrain.xyz);`}

      // what it mirrors: sky above, sand below, their edge as blurred as the metal is rough
      vec3 up = air(normalize(vec3(r.x, abs(r.y) + .05, r.z)));
      float side = .5 + .5 * dot(normalize(r.xz + 1e-4), normalize(uLamp.xz));
      vec3 sand = film(430. - 80. * side, .58) * (.25 * uFill + .6 * uBeam * around * side);
      vec3 mirrored = mix(sand, up * 1.25, smoothstep(-rough, rough, r.y)) + open * sunlight(r, .002 + .12 * rough * rough) * (1. - .7 * rough);
      vec3 light = mirrored * conductor(cosine, vIndex, vLoss);

      // what lies on it, in blotches: a few waves through the thing, and hollows keep more
      float blotch = psi(.27, dot(vAt, vec3(.21, .17, .24)) + 1.).x + psi(.27, dot(vAt, vec3(-.33, .29, .11)) + 4.).x
                   + psi(.2, dot(vAt, vec3(.14, -.52, .47)) + 2.).x + psi(.2, dot(vAt, vec3(.66, .31, -.58)) + 5.).x
                   + psi(.13, dot(vAt, vec3(-.9, 1.1, .75)) + 3.).x + psi(.13, dot(vAt, vec3(1.2, .8, 1.1))).x;
      float covered = clamp(vCover.x * 1.5 - .25 + (1. - vCover.x) * vCover.x * 3. * blotch, 0., 1.);
      if (vCover.x < .1 || vCover.x > .99) covered = vCover.x;
      float facing = dot(n, uLamp);
      vec3 coat = film(vFilm.x + vCover.z * (blotch + 1.3 * fibre.x), vFilm.y) * vFilm.z * (1. + .3 * fibre.x) * (1. - .75 * fibre.y);
      ${small`
      if (vCrust > 0.) {                       // sand, caked on in lumps, which gives way where it is thin
        float lump = cake(vAt), clods = length(clod(vOut)), grains = length(grit(vOut));
        float thick = 1.7 * vCrust - .66 + .34 * lump + .2 * (clods - .9), there = smoothstep(-.03, .03, thick);
        float dry = smoothstep(-.7, 1.1, lump + .8 * (clods - .9)) * clamp(1.3 * thick, 0., 1.);
        vec3 dirt = film(mix(462., 385., dry), .6) * mix(.2, .5, dry) * (.45 + .6 * grains);
        // its lumps and grains catch the light
        vec3 m = normalize(vNormal) * -sign(dot(vNormal, vPos - uEye)), sx = dFdx(vPos), sy = dFdy(vPos), a = cross(sy, m), b = cross(m, sx);
        float unit = length(sx) / (length(dFdx(vOut)) + 1e-6), h = unit * (.6 * lump + .3 * clods + .07 * grains), det = dot(sx, a);
        m = turn(normalize(abs(det) * m - sign(det) * (dFdx(h) * a + dFdy(h) * b)));
        n = normalize(mix(n, bothWays(m), there));
        facing = dot(n, uLamp);
        coat = mix(coat, dirt, there);
        covered = mix(covered, 1., there);
        rough = mix(rough, .6, there);
      }`}
      light = mix(light, light * mix(1., .1, smoothstep(.04, .08, rough)) + coat * (uFill * (.4 + .5 * (.5 + .5 * n.y))
        + uBeam * (.3 * around * (.5 + .5 * facing) + .9 * open * max(0., facing))), covered);
      if (uTorch.w > 0.) {
        vec3 way = normalize(uTorch.xyz - vPos), m = normalize(vNormal), eye = normalize(uEye - vPos);
        if (dot(m, eye) < 0.) m = -m;
        float lamp = torch(vPos, m), shine = packet(1. / (rough * rough + .004), dot(reflect(-eye, m), way));
        light += coat * covered * lamp;
        light += film(330., .3) * conductor(cosine, vIndex, vLoss) * (1. - .9 * covered) * uTorch.w
               * (.26 + .8 * packet(1.5, dot(reflect(-eye, m), way)) + 2. * shine) * packet(9., -dot(way, uTorchWay));
      }
      ${shore`
      float dusk = smoothstep(.75, .25, uFill);
      if (dusk > 0.) light += coat * 8. * dusk * shed(vPos, n);
      if (vAlight > 1.5) { // embers: they glow, yellower the hotter, wherever slow waves meet that bend each other
        vec2 q = 1.5 * vAt.xz + vec2(psi(.55, 1.9 * vAt.z + .7 * vAt.x).x, psi(.55, 1.6 * vAt.x - 1.2 * vAt.z + 2.).x);
        float heat = psi(.34, dot(q, vec2(2.3, -1.1)) + .6 * uTime).x + psi(.34, dot(q, vec2(-.9, 2.7)) - .5 * uTime).x
                   + psi(.28, dot(q, vec2(4.1, 3.4)) + .9 * uTime).x + psi(.24, dot(q, vec2(-5.7, 4.9)) - 1.3 * uTime).x
                   + psi(.2, dot(q, vec2(7.9, -6.8)) + 1.7 * uTime).x;
        float glow = smoothstep(-.5, 1.3, heat);
        light += film(482. - 62. * glow, .97) * glow * (.15 + glow) * uAlight.r;
      } else if (vAlight > .5) light += uAlight;
      light = mix(vHaze.rgb, light, vHaze.a);`}
      gl_FragColor = vec4(encode(light) + dither(gl_FragCoord.xy), 1.);
    }`,
}))((strings, ...values) => (uAlight ? String.raw({ raw: strings }, ...values) : ''), (strings, ...values) => (uAlight ? '' : String.raw({ raw: strings }, ...values)));

const lying = material({}), held = material({ uTurn: heldTo });
const POINT = { position: 3, normal: 3, index: 3, loss: 3, coat: 3, cover: 4 }; // what there is to know about every point of a thing
/** Stands in for the first of them that comes up in a crust: see crust.js. */
export const caked = () => standIn(held, { ...POINT, crust: 1 });
/** And for whatever stands about on the shore. */
export const stands = () => standIn(standing({ value: [0, 0, 0] }), { ...POINT, grain: 4, alight: 1 });
const frame = new Matrix4(), X = new Vector3(), Y = new Vector3(), Z = new Vector3();

/** Turns something's x axis one way and its y axis as nearly as possible another. */
export function face(mesh, along, up) {
  X.copy(along).normalize();
  Z.crossVectors(X, up).normalize();
  Y.crossVectors(Z, X);
  mesh.quaternion.setFromRotationMatrix(frame.makeBasis(X, Y, Z));
}

/** The skins of a thing as one mesh of points, not yet put in place, and what covers them. */
function knit(skins) {
  const index = [], skin = { index: [], loss: [], coat: [], cover: [] };
  let count = 0;
  for (const one of skins) for (const _ of one.copies) {
    const { size, metal, coat } = one;
    for (const n of triangles(one, count)) index.push(n);
    const [n, k] = METALS[metal], [nm, strength, bright, cover, rough, uneven = 26] = COATS[coat];
    for (let i = 0; i < size; i++) {
      skin.index.push(...n);
      skin.loss.push(...k);
      skin.coat.push(nm, strength, bright);
      skin.cover.push(cover, rough, 14, uneven);
    }
    count += size;
  }
  const geometry = new BufferGeometry();
  const position = new BufferAttribute(new Float32Array(count * 3), 3);
  geometry.setAttribute('position', position);
  for (const [key, values] of Object.entries(skin)) {
    geometry.setAttribute(key, new BufferAttribute(new Float32Array(values), key === 'cover' ? 4 : 3));
  }
  geometry.setIndex(index);
  return geometry;
}

/**
 * The shape of something that stands about on the shore, or of what can be seen of it from afar. It is large, so this
 * goes step by step: see later.js.
 */
export function* stand(kind, coarse) {
  const skins = [];
  for (const skin of STANDING[kind]) {
    skins.push(weave(skin, coarse));
    yield;
  }
  const geometry = knit(skins), { position } = geometry.attributes;
  const grain = [], alight = [], middle = new Vector3(), before = new Vector3();
  let start = 0, along = 0;
  for (const skin of skins) for (const copy of skin.copies) {
    skin.sum(0, position.array, start);
    if (copy) for (let i = start; i < start + skin.size; i++) {
      const [x, y, z, turn, wide = 1, tall = wide] = copy, c = wide * Math.cos(turn), s = wide * Math.sin(turn);
      X.fromBufferAttribute(position, i);
      position.setXYZ(i, X.x * c + X.z * s + x / 1000, X.y * tall + y / 1000, X.z * c - X.x * s + z / 1000);
    }
    along += 3.7; // no two have the same grain
    for (let i = 0; i < skin.rows; i++) {
      middle.set(0, 0, 0);
      for (let j = 0; j < skin.v; j++) middle.add(X.fromBufferAttribute(position, start + i * skin.v + j));
      middle.divideScalar(skin.v);
      along += i ? middle.distanceTo(before) : 0;
      before.copy(middle);
      for (let j = 0; j < skin.v; j++) {
        const angle = TAU * j / skin.v;
        grain.push(along, Math.cos(angle), Math.sin(angle), GRAIN[skin.coat] ?? 0);
        alight.push(ALIGHT[skin.coat] ?? 0);
      }
    }
    start += skin.size;
    yield;
  }
  geometry.setAttribute('grain', new BufferAttribute(new Float32Array(grain), 4));
  geometry.setAttribute('alight', new BufferAttribute(new Float32Array(alight), 1));
  yield;
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  return geometry;
}
/** What it is drawn with; `uAlight.value` is the light its lamps or embers give off. */
export const standing = (uAlight) => material({ uAlight });

/** What a compass has inside: it swings to and fro, ever less, until it points north, as hours.js has it. */
function needle(inHand) {
  const mesh = cast('needle', inHand), north = new Vector3(), way = new Quaternion();
  let angle = 2, speed = 0, last = 0;
  mesh.onBeforeRender = () => {
    const passed = Math.min(0.3, Math.max(0, shared.uTime.value - last)), steps = Math.ceil(60 * passed), dt = passed / steps;
    north.set(1, 0, 0).applyQuaternion(mesh.parent.getWorldQuaternion(way).invert());
    for (let n = 0; n < steps; n++) {
      speed -= dt * (30 * Math.sin(angle - Math.atan2(north.z, north.y)) + 1.3 * speed);
      angle += dt * speed;
    }
    last = shared.uTime.value;
    mesh.rotation.x = angle;
    mesh.updateMatrixWorld();
  };
  return mesh;
}

/** Which side of a sheet is outside, nobody knows until it is closed: what then holds less than nothing is inside out. Turns that. */
function outward({ attributes: { position }, index: { array: index } }, skins) {
  const middle = new Vector3(), corner = (to, n) => to.fromBufferAttribute(position, index[n]).sub(middle);
  let start = 0, from = 0;
  for (const { size, u, v } of skins) {
    const to = from + 6 * u * v;
    let holds = 0;
    middle.set(0, 0, 0);
    for (let n = start; n < start + size; n++) middle.add(X.fromBufferAttribute(position, n));
    middle.divideScalar(size);
    for (let n = from; n < to; n += 3) holds += corner(X, n).dot(corner(Y, n + 1).cross(corner(Z, n + 2)));
    if (holds < 0) for (let n = from; n < to; n += 3) [index[n], index[n + 1]] = [index[n + 1], index[n]];
    start += size;
    from = to;
  }
}

/**
 * A mesh of some skins, in metres. `span` is its size along x, y and z, `reach` the distance
 * from its `middle` to its farthest point, `flat` tells a disc. focus(clock) sums its waves out of step; at clock 0 they agree.
 * face(along, up) turns its x axis one way and its y axis as nearly as possible another. `inHand` has it turn about its middle.
 */
export function mould(skins, geometry, material, inHand) {
  const mesh = new Mesh(geometry, material), middle = new Vector3(), { position } = geometry.attributes;
  mesh.frustumCulled = false;
  mesh.face = (along, up) => face(mesh, along, up);
  mesh.focus = (clock = 0) => {
    for (const part of mesh.children) part.focus(clock);
    let start = 0;
    for (const one of skins) { one.sum(clock, position.array, start); start += one.size; }
    if (inHand) geometry.translate(-middle.x, -middle.y, -middle.z);
    position.needsUpdate = true;
    geometry.computeVertexNormals();
    return mesh;
  };
  mesh.focus();
  geometry.computeBoundingBox();
  const span = geometry.boundingBox.getSize(new Vector3());
  geometry.boundingBox.getCenter(middle);
  mesh.middle = middle;
  mesh.span = span;
  mesh.reach = span.length() / 2;
  mesh.flat = span.x < 0.7 * Math.min(span.y, span.z);
  outward(geometry, skins);
  return mesh.focus();
}

/** The named thing, as a mesh. */
export function cast(name, inHand = false) {
  const skins = FORMS[name].map((skin) => weave(skin)), mesh = mould(skins, knit(skins), inHand ? held : lying, inHand);
  if (name === 'compass') {
    mesh.add(needle(inHand));
    mesh.children[0].position.copy(mesh.children[0].middle).sub(mesh.middle);
  }
  mesh.geometry.attributes.cover.array.forEach((_, i, cover) => { if (i % 4 === 2) cover[i] = 14 / mesh.reach; });
  return mesh;
}
