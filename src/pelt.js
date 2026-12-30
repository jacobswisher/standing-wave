import { BufferAttribute, BufferGeometry, CustomBlending, DoubleSide, InstancedBufferGeometry, Mesh, OneFactor, ShaderMaterial, SrcAlphaFactor, SrcColorFactor, ZeroFactor } from 'three';
import { DOG } from './forms.js';
import { sunkenGLSL, throughGLSL, tint } from './fur.js';
import { BONES, LEG, POINTS, REAR, STEP, TAIL, TAILSTEP, TRUNK } from './gait.js';
import { lightGLSL, shedGLSL } from './light.js';
import { psiGLSL, scatter, TAU } from './psi.js';
import { casting, shadeGLSL } from './shade.js';
import { triangles, weave } from './sheets.js';
import { airGLSL, hazeGLSL } from './sky.js';
import { pastGLSL } from './trees.js';
import { shared } from './world.js';

// How a dog looks. Every part of it is a sheet drawn out straight, which is bent here along the lines of gait.js; the head is
// drawn as it is. Over its skin lie layers, each a little farther out, and in each of them only the hair is left that is so
// long: it grows where a few short waves that run through the dog meet in step.

const LAYERS = 14;
// Which part a point belongs to. The legs are counted on from there: right, then left.
const LIMBS = { body: 0, tail: 1, fore: 2, hind: 4, head: 6, jaw: 7, ear: 8, eye: 10, tongue: 12 };

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const soft = (x) => { const s = clamp(x, 0, 1); return s * s * (3 - 2 * s); };
const rise = (x, a, b) => soft((x - a) / (b - a));

/** Which points of its line a leg has beside its joints: see gait.js. As far down the leg, m, as each of them is. */
const down = ([a, b, c, d]) => [0, a / 2, a, a + b / 2, a + b, a + b + c, a + b + c + d];
const KNOTS = { fore: down(BONES.fore), hind: down(BONES.hind) };
const knot = (at, x) => { let k = 0; while (k < at.length - 2 && at[k + 1] < x) k++; return k + (x - at[k]) / (at[k + 1] - at[k]); };

/** How long the hair is at a point of the drawing, m. */
const HAIR = {
  body: (x, y, z) => 0.017 + 0.012 * rise(-y, 0.02, 0.1) + 0.017 * rise(x, 0.14, 0.23) * (0.7 + 0.5 * rise(-y, -0.02, 0.05)) - 0.02 * rise(x, 0.3, 0.36) + 0.014 * rise(-x, 0.18, 0.28),
  tail: (x, y) => (0.022 + 0.03 * rise(y, -0.01, 0.012)) * (0.5 + 0.5 * rise(x, 0, 0.08)) + 0.012 * rise(x, 0.17, 0.29),
  fore: (x, y) => 0.016 - 0.0105 * rise(x, 0.05, 0.2) + 0.024 * rise(-y, 0.002, 0.018) * rise(x, 0.05, 0.13) * (1 - rise(x, 0.2, 0.31)) - 0.002 * rise(x, 0.35, 0.4),
  hind: (x, y) => 0.018 - 0.0115 * rise(x, 0.12, 0.26) + 0.034 * rise(-y, 0.004, 0.03) * (1 - rise(x, 0.16, 0.33)) - 0.002 * rise(x, 0.45, 0.5),
  head: (x, y, z) => 0.0085 + 0.016 * rise(-x, -0.05, 0.02) * rise(-y, -0.03, 0.02) - 0.0062 * rise(x, 0.05, 0.12) - 0.0023 * rise(x, 0.169, 0.178),
  jaw: (x) => 0.004 - 0.002 * rise(x, 0.11, 0.15), ear: () => 0.008, eye: () => 0, tongue: () => 0,
};

function shape(coarse) {
  const skins = DOG.map((skin) => weave(skin, coarse)), count = skins.reduce((sum, { size }) => sum + size, 0), counted = {};
  const position = new Float32Array(count * 3), limb = new Float32Array(count), at = new Float32Array(count), hair = new Float32Array(count), index = [], hairy = [];
  let start = 0;
  for (const skin of skins) {
    skin.sum(0, position, start);
    // outwards is where the volume is not
    const own = triangles(skin, start), point = (n) => position.subarray(3 * n, 3 * n + 3), { coat } = skin;
    let volume = 0;
    for (let i = 0; i < own.length; i += 3) {
      const [[ax, ay, az], [bx, by, bz], [cx, cy, cz]] = own.slice(i, i + 3).map(point);
      volume += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
    }
    if (volume < 0) own.reverse();
    const nth = counted[coat] = (counted[coat] ?? -1) + 1;
    for (const n of own) index.push(n);
    if (HAIR[coat](0.1, 0, 0) > 0) for (const n of own) hairy.push(n);
    for (let n = start; n < start + skin.size; n++) {
      const [x, y, z] = point(n);
      limb[n] = LIMBS[coat] + nth;
      at[n] = KNOTS[coat] ? knot(KNOTS[coat], x) : coat === 'tail' ? x / TAILSTEP : (x - REAR) / STEP;
      hair[n] = Math.max(0, HAIR[coat](x, y, z));
    }
    start += skin.size;
  }
  const attributes = { position: [position, 3], limb: [limb, 1], knot: [at, 1], hair: [hair, 1] };
  const [skin, coat] = [[new BufferGeometry(), index], [new InstancedBufferGeometry(), hairy]].map(([geometry, own]) => {
    for (const [key, [array, size]] of Object.entries(attributes)) geometry.setAttribute(key, new BufferAttribute(array, size));
    geometry.setIndex(own);
    return geometry;
  });
  skin.computeVertexNormals();
  coat.setAttribute('normal', skin.attributes.normal);
  return { skin, coat };
}

const [TAILS, LEGS] = [TRUNK, TRUNK + TAIL];
const bentGLSL = /* glsl */ `
uniform vec4 uLine[${POINTS}]; // the lines through its trunk, its tail and its legs
uniform vec3 uSide[${POINTS}]; // and what is to the right there
uniform mat4 uSkull;       // where its head is
uniform vec4 uFace;        // how far its mouth is open, its tongue out, its eyes shut, and how much its breath widens it
uniform vec2 uEars;        // how far they are laid back, right and left
uniform vec4 uPelt;        // how wet it is, where its hair is on end, its own phase, and its size
attribute float limb, knot, hair;
vec2 turned(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
/** A smooth line through some of the points; along it, up and to the right there. */
vec3 line(int first, int count, float s, out vec3 X, out vec3 Y, out vec3 Z) {
  float f = clamp(floor(s), 0., float(count - 2));
  int k = first + int(f);
  vec3 b = uLine[k].xyz, c = uLine[k + 1].xyz, a = f > .5 ? uLine[k - 1].xyz : 2. * b - c, d = f < float(count) - 2.5 ? uLine[k + 2].xyz : 2. * c - b;
  f = s - f;
  vec3 m = .5 * (c - a), o = .5 * (d - b), q = 3. * (c - b) - 2. * m - o, r = 2. * (b - c) + m + o;
  X = normalize(m + f * (2. * q + 3. * f * r));
  Z = mix(uSide[k], uSide[k + 1], f); Z = normalize(Z - dot(Z, X) * X); Y = cross(Z, X);
  return b + f * (m + f * (q + f * r));
}
/** Where a point of it is now, and which way it faces, if it is so far out along its hair, 0..1; lay: which way that lies. */
vec3 bent(vec3 p, float out_, inout vec3 n, out vec3 lay) {
  float size = uPsi * uPelt.w, long_ = hair * (1. - .62 * uPelt.x) * out_;
  vec3 X, Y, Z, at;
  if (limb < 5.5) {
    bool leg = limb > 1.5;
    if (limb < .5) {
      p.yz *= 1. + uFace.w * packet(2., cos(clamp(5. * (p.x - .05), -3.14, 3.14)));
      at = line(0, ${TRUNK}, knot, X, Y, Z); lay = vec3(-.88, -.32, 0.);
    } else if (!leg) { at = line(${TAILS}, ${TAIL}, knot, X, Y, Z); lay = vec3(.9, .28, 0.); }
    else { at = line(${LEGS} + ${LEG} * int(limb - 1.5), ${LEG}, knot, X, Y, Z); lay = vec3(.9, -.25, 0.); }
    float ends = limb < .5 ? knot - clamp(knot, 0., ${TRUNK - 1}.) : 0.;
    n = n.x * X + n.y * Y + n.z * Z;
    lay = lay.x * X + lay.y * Y + lay.z * Z;
    at += size * (p.y * Y + p.z * Z);
  } else {
    vec3 hinge;
    lay = vec3(-.92, -.25, 0.);
    if (limb > 6.5 && limb < 7.5 || limb > 11.5) { // the lower jaw, and the tongue on it
      if (limb > 11.5) { p.x -= .08 * (1. - uFace.y); p.y = mix(-.022, p.y, uFace.y); p.z *= .4 + .6 * uFace.y; }
      hinge = vec3(.05, -.022, 0.);
      p.xy = hinge.xy + turned(p.xy - hinge.xy, -.55 * uFace.x); n.xy = turned(n.xy, -.55 * uFace.x);
    } else if (limb > 7.5 && limb < 9.5) {        // ears
      float side = limb < 8.5 ? 1. : -1., back = limb < 8.5 ? uEars.x : uEars.y, reach = smoothstep(.036, .07, p.y);
      hinge = vec3(.012, .04, .036 * side);
      p.xy = hinge.xy + turned(p.xy - hinge.xy, .95 * back * reach); n.xy = turned(n.xy, .95 * back * reach);
      p.zy = hinge.zy + turned(p.zy - hinge.zy, -side * .5 * max(0., back) * reach); n.zy = turned(n.zy, -side * .5 * max(0., back) * reach);
      lay = vec3(-.2, .9, .3 * side);
    }
    X = uSkull[0].xyz; Y = uSkull[1].xyz; Z = uSkull[2].xyz;
    at = uSkull[3].xyz + size * (p.x * X + p.y * Y + p.z * Z);
    n = n.x * X + n.y * Y + n.z * Z;
    lay = lay.x * X + lay.y * Y + lay.z * Z;
  }
  // hair rises out of the skin and bends over, along its lay and down
  float over = mix(1., .35, uPelt.y) * out_;
  return at + size * long_ * (n * (1. - .42 * over) + (lay * .95 + vec3(0., -.3 - .5 * uPelt.x, 0.)) * over);
}
/** So much of it stops the light. */
vec3 dense(vec3 p, inout vec3 n) { vec3 lay; return bent(p, .6, n, lay); }
`;

/** Waves that run through it in all directions, `along` it so much more slowly, their lengths up to so much apart. */
export const wander = (count, from, seed, along = 1, apart = 0.25) => Array.from({ length: count }, (_, n) => {
  const x = 2 * scatter(7.7 * n + seed) - 1, a = TAU * (n * 0.618 + 0.13 * seed), k = from * (1 + apart * (2 * scatter(3.1 * n + 2 * seed) - 1)), flat = Math.sqrt(1 - x * x);
  return `vec3(${[along * k * x, k * flat * Math.cos(a), k * flat * Math.sin(a)].map((v) => v.toFixed(1)).join(', ')})`;
});

// Black above, white below, and tan in between: a collar, a blaze, four socks and the tip of its tail are white. Where one
// colour ends a few waves make the border uneven.
const coatGLSL = /* glsl */ `
const vec3 BLACK = ${tint(560, 0.2, 0.016)}, WHITE = ${tint(296, 0.2, 0.86)}, TAN = ${tint(414, 0.72, 0.4)}, NOSE = ${tint(560, 0.2, 0.009)}, INNER = ${tint(455, 0.4, 0.2)}, TONGUE = ${tint(468, 0.7, 0.6)};
float edge(vec3 p) {
  return ${wander(4, 90, 0.3).map((k, n) => `psi(${(0.0052 - 0.0008 * n).toFixed(4)}, dot(p, ${k}) + ${(1.7 * n).toFixed(1)}).x`).join(' + ')};
}
vec3 coat(vec3 p, float limb, float inside) {
  float e = edge(p), side = abs(p.z), white = 0., tan_ = 0.;
  if (limb < .5) {
    float under = -p.y - .084 - .02 * smoothstep(.1, -.15, p.x) - .62 * side * smoothstep(-.12, .02, p.x) + e, ring = min(p.x - .222 - .42 * max(0., p.y) + e, .333 - .25 * max(0., p.y) - p.x + e);
    white = max(max(smoothstep(-.006, .006, ring), smoothstep(-.005, .008, under)), smoothstep(-.006, .006, p.x - .18 - .3 * side + e) * smoothstep(-.006, .006, -p.y - .01 + e));
  } else if (limb < 1.5) white = smoothstep(-.008, .008, p.x - .232 + 1.6 * e);
  else if (limb < 3.5) { white = smoothstep(-.006, .006, p.x - .15 + 1.4 * e); tan_ = smoothstep(-.006, .006, p.x - .118 + e); }
  else if (limb < 5.5) { white = smoothstep(-.006, .006, p.x - .33 + 1.4 * e + .5 * p.y); tan_ = smoothstep(-.006, .006, p.x - .282 + e + .6 * p.y); }
  else if (limb < 6.5) {
    float blaze = .0045 + .017 * smoothstep(.098, .135, p.x) + .012 * smoothstep(.03, -.03, p.x) + .35 * e;
    white = max(smoothstep(.0035, -.0035, side - blaze) * step(0., p.y + .02), smoothstep(-.004, .004, p.x - .114 - .9 * max(0., p.y - .0) + .5 * e - .0 * side));
    white = max(white, smoothstep(-.004, .006, -p.y - .034 + e) * smoothstep(.075, .1, p.x + .02));
    white = max(white, smoothstep(.0, -.012, p.x + .004 + e) * smoothstep(-.0, -.02, p.y));
    float brow = distance(vec3(p.xy, side), vec3(.087, .044, .024)), cheek = distance(vec3(p.x, 1.3 * p.y, side), vec3(.07, -.025, .048));
    tan_ = max(smoothstep(.0085, .005, brow + .1 * e), smoothstep(.028, .017, cheek + 1.3 * e));
  } else if (limb < 7.5) white = 1. - .97 * smoothstep(-.0035, -.001, p.y + .0238 - .06 * max(0., p.x - .09)) * smoothstep(.055, .07, p.x); // black lips
  vec3 c = mix(mix(BLACK, TAN, tan_), WHITE, white);
  if (limb > 7.5 && limb < 9.5) c = mix(BLACK, INNER, inside);
  if (limb > 5.5 && limb < 6.5) c = mix(c, NOSE, smoothstep(.1735, .176, p.x - .75 * max(0., -p.y - .001) - .22 * max(0., side - .009)));
  if (limb > 1.5 && limb < 5.5) {                    // between its toes, and its claws
    float tip = p.x - (limb < 3.5 ? ${KNOTS.fore[5].toFixed(3)} : ${KNOTS.hind[5].toFixed(3)});
    float gaps = min(min(side, abs(side - .0105)), 1.);
    c *= 1. - .7 * smoothstep(.0022, .0004, gaps) * smoothstep(.012, .03, tip) * step(0., p.y);
    c = mix(c, NOSE, smoothstep(.0475, .0495, tip) * smoothstep(.004, .0, abs(gaps - .005)) );
  }
  return c;
}
/** How far each hair stands out, 0..1; gap: how much of the coat a pixel covers. And how light it is, about 1. */
vec2 strand(vec3 p, float gap) {
  vec3 q = p * mix(1., .72, uPelt.x);
  float fine = exp(-gap * gap * 7e5), rough = exp(-gap * gap * 2.4e4), tall = smoothstep(.002, .013, vPart.z);
  float f = ${wander(5, 2300, 1.1, 0.13, 0.35).map((k, n) => `psi(.24, dot(q, ${k}) + ${(2.1 * n).toFixed(1)}).x`).join(' + ')};
  float r = ${wander(6, 520, 2.7, 0.16, 0.6).map((k, n) => `psi(.22, dot(q, ${k}) + ${(1.3 * n).toFixed(1)}).x`).join(' + ')};
  return vec2(.56 + .5 * fine * f + .42 * rough * r, 1. + (.2 * rough * r + .16 * fine * f) * (.25 + .75 * tall));
}
`;

const VARYINGS = /* glsl */ `
varying vec3 vPos, vNormal, vAt, vLay;
varying vec3 vPart;       // which part it is, how far out, and how long the hair is there
varying float vInner, vOpen; // whether it is the inner side of an ear; the share of the lamp's light that neither you nor a tree keep from it
varying vec4 vHaze;
`;

/** `hairy`: one of the layers of its coat, not its skin. */
const above = (uniforms, hairy) => new ShaderMaterial({
  uniforms, side: DoubleSide, alphaToCoverage: hairy,
  vertexShader: /* glsl */ `
    ${psiGLSL}${hazeGLSL}${bentGLSL}${VARYINGS}
    uniform vec3 uEye, uLamp;
    ${pastGLSL}
    uniform float uMirror, uLevel, uLayers; // the last but one: of the wet sand or the water that mirrors it
    void main() {
      float out_ = ${hairy ? '(float(gl_InstanceID) + 1.) / uLayers' : 'uMirror < 0. ? .6 : 0.'}; // there only its skin is seen: it stands for the coat, too
      vAt = position; vPart = vec3(limb, out_, hair); vNormal = normal; vInner = smoothstep(.15, .6, normal.x);
      vPos = bent(position, out_, vNormal, vLay);
      vHaze = haze(vPos - uEye, 1.); vOpen = past(vPos);
      vec3 at = vPos;
      if (uMirror < 0.) at.y = 2. * uLevel - max(at.y, uLevel);
      gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
    }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}${lightGLSL}${airGLSL}
    uniform vec3 uEye, uLamp;
    uniform vec2 uAcross;
    uniform float uBeam, uLit;
    uniform vec4 uBed, uFace, uPelt; // the sand below it, y = x + y·X + z·Z
    ${shedGLSL}${shadeGLSL}${VARYINGS}${coatGLSL}
    void main() {
      float gap = length(fwidth(vAt)), limb = floor(vPart.x + .5), solid = 1.;
      vec2 hair = vPart.z > 0. ? strand(vAt, gap) : vec2(1.);
      ${hairy ? /* glsl */ `
      float thin = mix(vPart.y, vPart.y * vPart.y, .35), blur = clamp(260. * gap, .03, .5);
      solid = smoothstep(-blur, blur, hair.x - thin) * uPsi;
      if (solid < .12) discard;` : ''}
      vec3 v = normalize(vPos - uEye), n = normalize(vNormal), T = normalize(vLay - .5 * dot(vLay, n) * n);
      float facing = dot(n, uLamp), open = uLit * vOpen;
      if (open * uBeam > .0005) open *= shade(vPos + .045 * n);
      float under = .5 - .5 * n.y, high = vPos.y - uBed.x - dot(uBed.yz, vPos.xz);
      float room = mix(1., .25 + .75 * smoothstep(0., .3, high), smoothstep(.2, .8, under)); // little light gets between it and the sand
      bool eye = limb > 9.5 && limb < 11.5;
      vec3 c = eye ? ${tint(424, 0.8, 0.075)} : limb > 11.5 ? TONGUE : coat(vAt, limb, vInner);
      float lid = 0.;
      if (eye) {                   // where it looks, and what of it the lids leave free
        vec3 q = (vAt - vec3(.086, .025, .033 * sign(vAt.z))) / .0115;
        float at = dot(q, normalize(vec3(.72, .06, .69 * sign(vAt.z))));
        c *= smoothstep(.93, .89, at);
        c = mix(c, .3 * BLACK, smoothstep(.62, .55, at));
        lid = max(smoothstep(-.1, .1, q.y - .62 + 1.9 * uFace.z), smoothstep(-.1, .1, -q.y - .8));
        c = mix(c, BLACK, lid);
      }
      // between its hairs it is dark, and wet it is dark and smooth
      float deep = ${hairy ? 'mix(mix(.9, .5, smoothstep(.003, .014, vPart.z)), 1.1, vPart.y)' : 'mix(.92, .4, smoothstep(.003, .014, vPart.z))'}, wet = uPelt.x * (1. - .3 * vPart.y);
      c *= psi(1., 0.).x * deep * hair.y * (1. - .5 * wet);
      float wrap = max(0., (facing + .28) / 1.28);
      vec3 light = c * (uFill * room * (.66 - .36 * under) + uBeam * (.95 * open * wrap + .16 * uLit * room * under * max(0., uLamp.y)));
      // light runs along the hair, and through the tips of it
      vec3 H = normalize(uLamp - v);
      float along = dot(T, H), through_ = max(0., dot(v, uLamp));
      ${hairy ? /* glsl */ `
      light += uBeam * open * smoothstep(-.1, .5, facing) * vPart.y * (.014 + .05 * wet) * pow(max(0., 1. - along * along), mix(26., 60., wet)) * hair.y;
      light += (c + .006) * uBeam * open * 1.5 * through_ * through_ * through_ * vPart.y * vPart.y;` : ''}
      float grazing = 1. + min(0., dot(v, n));
      light += (c * .5 + .002) * grazing * grazing * grazing * uFill * (1. - under) * vPart.y;
      vec3 r = reflect(v, n);
      float shine = eye ? 2.4 * (1. - .9 * lid) : limb > 11.5 ? .7 : limb == 6. && vAt.x > .175 ? .4 : .35 * wet;
      light += shine * fresnel(dot(v, n), 1.4) * (air(normalize(vec3(r.x, abs(r.y) + .02, r.z))) * smoothstep(-.35, .15, r.y) + open * sunlight(r, eye ? .0008 : .02));
      float dusk = smoothstep(.75, .25, uFill);
      if (dusk > 0.) light += c * (8. * dusk * shed(vPos, n) + 1.6 * torch(vPos, n));
      if (eye && uTorch.w > 0.) {  // a mirror behind its eyes sends a lamp's light back the way it came
        vec3 way = normalize(uTorch.xyz - vPos);
        light += (1. - lid) * film(400., .8) * uTorch.w * .5 * packet(5., -dot(way, uTorchWay)) * packet(60., -dot(way, v)) * smoothstep(.1, .5, dot(n, way));
      }
      gl_FragColor = vec4(encode(mix(vHaze.rgb, light, vHaze.a)) + dither(gl_FragCoord.xy), solid);
    }`,
});

// Under water it is dimmer, and wet.
const below = (uniforms) => new ShaderMaterial({
  uniforms, transparent: true, depthWrite: false,
  blending: CustomBlending, blendSrc: OneFactor, blendDst: SrcAlphaFactor, // it adds light, and lets through a share of what is behind
  vertexShader: /* glsl */ `
    ${psiGLSL}${bentGLSL}${VARYINGS}${sunkenGLSL}
    void main() {
      vAt = position; vPart = vec3(limb, 0., hair); vNormal = normal; vInner = 0.;
      gl_Position = sunken(bent(position, .4, vNormal, vLay));
    }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}${lightGLSL}
    uniform vec3 uLamp;
    uniform float uBeam, uFill, uLit;
    uniform vec4 uPelt;
    ${VARYINGS}${coatGLSL}${throughGLSL}
    void main() {
      vec3 v = normalize(vPos - uEye), n = normalize(vNormal);
      float path, seen = through(v, path), limb = floor(vPart.x + .5);
      vec3 c = .6 * coat(vAt, limb, 0.) * (1. - step(9.5, limb));
      vec3 light = c * (uFill * (.3 + .3 * n.y) + .8 * uBeam * uLit * max(0., .3 + .7 * dot(n, uLamp))) * exp(-path * vec3(.9, .42, .34));
      gl_FragColor = vec4(encode(light) * seen, 1. - seen);
    }`,
});

// It keeps light from the sand it stands on: its paws and its trunk, as spheres, each a share of the sky.
const [WIDE, ASIDE] = [1.05, 0.8];  // m, how far around it
const contact = (uniforms) => new ShaderMaterial({
  uniforms, transparent: true, depthWrite: false, side: DoubleSide, blending: CustomBlending, blendSrc: ZeroFactor, blendDst: SrcColorFactor,
  vertexShader: /* glsl */ `
    ${psiGLSL}${hazeGLSL}
    uniform vec4 uLine[${POINTS}], uBed;
    uniform vec3 uEye;
    varying vec3 vPos;
    varying float vClear;
    void main() {
      vec2 way = normalize(uLine[7].xz - uLine[0].xz + 1e-4), at = uLine[4].xz + position.x * way + position.y * vec2(-way.y, way.x);
      vPos = vec3(at.x, uBed.x + dot(uBed.yz, at), at.y);
      vClear = haze(vPos - uEye, 1.).a;
      gl_Position = projectionMatrix * viewMatrix * vec4(mix(vPos + vec3(0., .004, 0.), uEye, .008), 1.);
    }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}
    uniform vec4 uLine[${POINTS}], uPaws[4], uBed;
    varying vec3 vPos;
    varying float vClear;
    float left = 1.;
    void stops(vec3 at, float r) {
      vec3 d = at - vPos;
      float h = max(d.y, .7 * r), far = dot(d.xz, d.xz) + h * h;
      left *= 1. - min(.75, r * r * h / (far * sqrt(far)));
    }
    void main() {
      for (int k = 0; k < 4; k++) stops(uPaws[k].xyz, .034);
      for (int k = 0; k < 8; k += 2) stops(uLine[k].xyz, .125);
      stops(uLine[8].xyz, .08);
      vec2 way = normalize(uLine[7].xz - uLine[0].xz + 1e-4), at = vPos.xz - uLine[4].xz;
      float edge = length(vec2(dot(at, way) / ${WIDE.toFixed(2)}, dot(at, vec2(-way.y, way.x)) / ${ASIDE.toFixed(2)}));
      gl_FragColor = vec4(vec3(1. - psi(1., 0.).x * vClear * uBed.w * .9 * (1. - left) * (.5 + psi(.5, 3.1416 * min(1., edge)).x)), 1.);
    }`,
});
function patch() {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([x, y]) => [WIDE * x, ASIDE * y, 0])), 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  return geometry;
}

/** One dog. What it does is for dog.js to fill into its `uniforms` before it is drawn. */
export function makePelt() {
  const uniforms = {
    ...shared, uLine: { value: new Float32Array(4 * POINTS) }, uSide: { value: new Float32Array(3 * POINTS) }, uSkull: { value: new Float32Array(16) }, uFace: { value: [0, 0, 0, 0] },
    uEars: { value: [0, 0] }, uPelt: { value: [0, 0, 0, 1] }, uBed: { value: [-9, 0, 0, 0] }, uLit: { value: 1 }, uLevel: { value: -9 }, uLayers: { value: LAYERS },
    uPaws: { value: new Float32Array(16) },
  };
  const [near, far] = [shape(0), shape(1)];
  const meshes = {
    skin: new Mesh(near.skin, above(uniforms, false)), coat: new Mesh(near.coat, above(uniforms, true)), sunk: new Mesh(near.skin, below(uniforms)),
    contact: new Mesh(patch(), contact(uniforms)), shadow: new Mesh(far.skin, casting('dense(position, n)', psiGLSL + bentGLSL, uniforms)),
  };
  for (const mesh of Object.values(meshes)) mesh.frustumCulled = mesh.matrixAutoUpdate = false;
  meshes.contact.renderOrder = 1;
  meshes.sunk.renderOrder = 1.6;   // as the fish
  const pelt = {
    ...meshes, uniforms,
    /** From afar fewer points and fewer layers will do. `fine`: how much the graphics card can take, 0..1. */
    look(away, fine = 1) {
      const layers = away < 3 ? LAYERS : away < 8 ? 10 : away < 20 ? 6 : 3;
      meshes.skin.geometry = (away > 25 ? far : near).skin;
      meshes.coat.geometry = (away > 25 ? far : near).coat;
      meshes.coat.geometry.instanceCount = uniforms.uLayers.value = Math.max(3, Math.round(layers * fine));
    },
  };
  pelt.look(0);
  return pelt;
}
