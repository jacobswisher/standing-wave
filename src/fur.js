import { BufferAttribute, BufferGeometry, CustomBlending, DoubleSide, MaxEquation, Mesh, OneFactor, ShaderMaterial, SrcAlphaFactor, SrcColorFactor, ZeroFactor } from 'three';
import { SEAL } from './forms.js';
import { film, lightGLSL, shedGLSL } from './light.js';
import { psiGLSL } from './psi.js';
import { casting, shadeGLSL } from './shade.js';
import { triangles, weave } from './sheets.js';
import { airGLSL, hazeGLSL } from './sky.js';
import { pastGLSL } from './trees.js';
import { shared } from './world.js';

// How a seal looks, on the sand, in the water and under it. Its shape is drawn stretched out straight; here it is bent
// along a line through its middle. How that line moves is told in seals.js.

export const POINTS = 13, STEP = 0.155, NOSE = 0.93; // of that line: how many, m between two, how far ahead the first lies
export const WAKE = 18, SINCE = 0.07; // places its tail has been at, s between two

/** The colour of a path difference (see light.js), made so bright. */
export const tint = (nm, v, bright) => {
  const colour = film(nm, v), most = Math.max(...colour);
  return `vec3(${colour.map((c) => (bright * c / most).toFixed(4)).join(', ')})`;
};

const LIMBS = { body: 0, fore: 1, hind: 3, eye: 5 }; // one more on its left

function shape(coarse) {
  const skins = SEAL.map((skin) => weave(skin, coarse)), count = skins.reduce((sum, { size }) => sum + size, 0);
  const position = new Float32Array(count * 3), limb = new Float32Array(count), index = [];
  let start = 0;
  for (const skin of skins) {
    skin.sum(0, position, start);
    // outwards is where the volume is not
    const own = triangles(skin, start), at = (n) => position.subarray(3 * n, 3 * n + 3);
    let volume = 0;
    for (let i = 0; i < own.length; i += 3) {
      const [[ax, ay, az], [bx, by, bz], [cx, cy, cz]] = own.slice(i, i + 3).map(at);
      volume += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
    }
    if (volume < 0) own.reverse();
    for (const n of own) index.push(n);
    limb.fill(LIMBS[skin.coat] + (skin.coat !== 'body' && position[3 * (start + (skin.size >> 1)) + 2] < 0 ? 1 : 0), start, start + skin.size);
    start += skin.size;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('limb', new BufferAttribute(limb, 1));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

const spineGLSL = /* glsl */ `
uniform vec4 uSpine[${POINTS}]; // the line through its middle, from the nose on; how far it is rolled over there
uniform vec4 uBed;         // the sand below it, y = x + y·X + z·Z; whether it lies on it, 0..1
uniform vec4 uFur;         // which pattern, how dark, how wet; its size
float bed(vec2 p) { return uBed.x + dot(uBed.yz, p); }
/** A smooth line through the points; ahead, up and to its right there. */
vec4 spine(float s, out vec3 X, out vec3 Y, out vec3 Z) {
  float f = clamp(floor(s), 0., ${POINTS - 2}.);
  int k = int(f);
  f = s - f;
  vec4 b = uSpine[k], c = uSpine[k + 1], a = k > 0 ? uSpine[k - 1] : 2. * b - c, d = k < ${POINTS - 2} ? uSpine[k + 2] : 2. * c - b;
  vec4 m = .5 * (c - a), o = .5 * (d - b), q = 3. * (c - b) - 2. * m - o, r = 2. * (b - c) + m + o;
  X = -normalize((m + f * (2. * q + 3. * f * r)).xyz); Y = normalize(vec3(0., 1., 0.) - X.y * X); Z = cross(X, Y);
  return b + f * (m + f * (q + f * r));
}
`;

const bentGLSL = /* glsl */ `${spineGLSL}
uniform vec4 uMoves;       // its breath; how far its fore flippers swing ahead, right and left; how far the hind ones spread
uniform vec3 uHang;        // how far down the fore flippers hang, right and left; whether its eyes are shut
attribute float limb;      // 0: body, 1 and 2: fore flipper, right and left, 3 and 4: hind flipper, 5 and 6: eye
vec2 turned(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
/** Where a point of it is now, and which way it faces. */
vec3 bent(vec3 p, inout vec3 n) {
  if (limb > .5 && limb < 4.5) {
    float side = p.z < 0. ? -1. : 1., a = -side * (limb < 1.5 ? uMoves.y : limb < 2.5 ? uMoves.z : uMoves.w);
    vec2 hinge = limb < 2.5 ? vec2(.4, .128 * side) : vec2(-.6, .032 * side);
    p.xz = hinge + turned(p.xz - hinge, a); n.xz = turned(n.xz, a);
    if (limb < 2.5) {
      hinge = vec2(-.062, .128 * side); a = side * (limb < 1.5 ? uHang.x : uHang.y);
      p.yz = hinge + turned(p.yz - hinge, a); n.yz = turned(n.yz, a);
    }
  }
  if (limb > 4.5) p.z *= 1. - .32 * uHang.z;
  if (limb < 2.5) p.yz *= 1. + uMoves.x * packet(2., cos(clamp(3.4 * (p.x - .15), -3.14, 3.14)));
  vec3 X, Y, Z;
  vec4 at = spine(clamp((${NOSE} - p.x) / ${STEP}, 0., ${POINTS - 1}.), X, Y, Z);
  p.yz = turned(p.yz, at.w); n.yz = turned(n.yz, at.w);
  if (limb < .5) {           // it is soft: where it lies on the sand it gets wide and flat
    float heavy = uBed.w * smoothstep(.32, .12, (at.y - bed(at.xz)) / uFur.w);
    p.y *= 1. - (p.y < 0. ? .2 : .06) * heavy; p.z *= 1. + .07 * heavy;
  }
  n = n.x * X + n.y * Y + n.z * Z;
  return at.xyz + uPsi * uFur.w * (p.y * Y + p.z * Z);
}
`;

// Pale below, dark above, with spots: where many waves that run through it all rise together. Wet, it is darker. It
// has a black nose, and its mouth is closed. p: where on the seal drawn straight; up: whether that side looks up.
const coatGLSL = /* glsl */ `
vec3 coat(vec3 p, float up, float limb, float gap, out float wet) {
  vec3 q = p + 3. * uFur.x;
  float spot = 0., blur = exp(-1800. * gap * gap);
${[[62, 31, 20], [-47, 55, -38], [30, -66, 51], [81, 12, -57], [-22, -49, -84], [95, -40, 33], [-71, 68, 44], [9, 93, -31]].map((k, n) => `  spot += psi(.36, dot(q, vec3(${k.map((v) => `${v}.`).join(', ')})) + ${(2.4 * n).toFixed(1)}).x;`).join('\n')}
  float back = smoothstep(-.75, .45, up), dark = smoothstep(.3, .62, spot) * blur * smoothstep(-.5, .3, up);
  vec3 c = mix(${tint(338, 0.2, 0.62)}, mix(${tint(330, 0.13, 0.46)}, ${tint(365, 0.12, 0.15)}, uFur.y), back);
  c = mix(c, ${tint(380, 0.12, 0.05)}, .85 * dark * (1. - .5 * uFur.y));
  if (limb > .5) c *= .62;
  else if (p.x > .6) {
    float side = abs(p.z), lip = abs(p.y + .015 + .24 * (.866 - p.x)), eye = distance(p.xy, vec2(.77, .037));
    c = mix(c, ${tint(560, 0.2, 0.05)}, smoothstep(.85, .858, p.x) * smoothstep(-.013, -.004, p.y - .5 * side + .006));
    vec2 slit = vec2(side - .005, p.y + .001), along = vec2(.011, .013);
    c *= 1. - .9 * step(.85, p.x) * smoothstep(.0035, .0015, length(slit - along * clamp(dot(slit, along) / dot(along, along), 0., 1.)));
    c *= 1. - .75 * smoothstep(.0035 + gap, .001, lip) * smoothstep(.772, .785, p.x);
    c *= 1. - .5 * smoothstep(.036, .02, eye) * step(.02, side);
  }
  wet = smoothstep(.0, .4, 1.4 * uFur.z - .3 * (.5 + .5 * up) - .1 * spot);
  return psi(1., 0.).x * c * (1. - .5 * wet);
}
`;

const VARYINGS = /* glsl */ `
varying vec3 vPos, vNormal, vAt;
varying vec2 vPart;       // which part it is, and whether that side of it looks up when it lies straight
varying vec4 vHaze;
`;

const above = (uniforms) => new ShaderMaterial({
  uniforms, side: DoubleSide,
  vertexShader: /* glsl */ `
    ${psiGLSL}${hazeGLSL}${bentGLSL}${VARYINGS}
    uniform vec3 uEye;
    uniform float uMirror, uLevel; // of the wet sand or the water that mirrors it
    void main() {
      vAt = position; vPart = vec2(limb, normal.y); vNormal = normal;
      vPos = bent(position, vNormal);
      vHaze = haze(vPos - uEye, 1.);
      vec3 at = vPos;
      if (uMirror < 0.) at.y = 2. * uLevel - max(at.y, uLevel);
      gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
    }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}${lightGLSL}${airGLSL}
    uniform vec3 uEye, uLamp;
    uniform float uBeam, uLit;
    uniform vec4 uFur, uBed;
    float bed(vec2 p) { return uBed.x + dot(uBed.yz, p); }
    ${shedGLSL}${pastGLSL}${shadeGLSL}${coatGLSL}${VARYINGS}
    void main() {
      vec3 v = normalize(vPos - uEye), n = normalize(vNormal);
      float facing = dot(n, uLamp), open = uLit;
      if (open * uBeam > .0005 && facing > 0.) open *= past(vPos) * shade(vPos + .04 * n);
      float under = .5 - .5 * n.y, wet = 1., gap = length(fwidth(vAt)), eye = step(4.5, vPart.x);
      float room = mix(1., .2 + .8 * smoothstep(0., .3, vPos.y - bed(vPos.xz)), smoothstep(.2, .8, under)); // little light gets between it and the sand
      vec3 c = eye > 0. ? psi(.018, 0.).xxx : coat(vAt, vPart.y, vPart.x, gap, wet);
      // the sand below throws light at its belly
      vec3 light = c * (uFill * room * (.66 - .36 * under) + uBeam * (.95 * open * max(0., facing) + .16 * uLit * room * under * max(0., uLamp.y)));
      float grazing = 1. + min(0., dot(v, n));
      light += c * .5 * (1. - wet) * grazing * grazing * grazing * uFill;     // the tips of its hair
      vec3 r = reflect(v, n);
      light += wet * fresnel(dot(v, n), 1.36) * (air(normalize(vec3(r.x, abs(r.y) + .02, r.z))) * smoothstep(-.35, .15, r.y) + open * sunlight(r, mix(.012, .0008, eye)));
      float dusk = smoothstep(.75, .25, uFill);
      if (dusk > 0.) light += c * (8. * dusk * shed(vPos, n) + 1.6 * torch(vPos, n));
      if (eye * uTorch.w > 0.) {  // a mirror behind its eyes sends a lamp's light back the way it came
        vec3 way = normalize(uTorch.xyz - vPos);
        light += film(390., .8) * uTorch.w * .5 * packet(5., -dot(way, uTorchWay)) * packet(60., -dot(way, v)) * smoothstep(.1, .5, dot(n, way));
      }
      gl_FragColor = vec4(encode(mix(vHaze.rgb, light, vHaze.a)) + dither(gl_FragCoord.xy), 1.);
    }`,
});

// Under water you see it where the light from it leaves the water, dimmer the deeper it swims.
export const sunkenGLSL = /* glsl */ `
uniform vec3 uEye;
uniform float uLevel;
varying float vDeep;
/** Sees to it that a point of it is drawn there. */
vec4 sunken(vec3 p) {
  vDeep = uLevel - p.y;
  vec2 at = uEye.xz + (p.xz - uEye.xz) / (1. + .7 * max(0., vDeep) / max(.3, uEye.y - uLevel));
  vPos = vec3(at.x, uLevel + .01, at.y);
  vec4 there = projectionMatrix * viewMatrix * vec4(vPos, 1.), near = projectionMatrix * viewMatrix * vec4(mix(vPos, uEye, .04), 1.);
  there.z = near.z / near.w * there.w; // over the water, whichever wave stands there just now
  return there;
}
`;
export const throughGLSL = /* glsl */ `
uniform vec3 uEye;
varying float vDeep;
/** Share of the light from it that gets to you, looking along v, and how far it has come through the water. */
float through(vec3 v, out float path) {
  if (vDeep < 0.) discard;
  path = vDeep / max(.12, -v.y);
  return uPsi * (1. - fresnel(v.y, 1.33)) * smoothstep(0., .05, vDeep) * exp(-.55 * path) * exp(-distance(vPos, uEye) / 60.);
}
`;

const below = (uniforms) => new ShaderMaterial({
  uniforms, transparent: true, depthWrite: false,
  blending: CustomBlending, blendSrc: OneFactor, blendDst: SrcAlphaFactor, // it adds light, and lets through a share of what is behind
  vertexShader: /* glsl */ `
    ${psiGLSL}${bentGLSL}${VARYINGS}${sunkenGLSL}
    void main() {
      vAt = position; vPart = vec2(limb, normal.y); vNormal = normal;
      gl_Position = sunken(bent(position, vNormal));
    }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}${lightGLSL}
    uniform vec3 uLamp;
    uniform vec4 uFur;
    uniform float uBeam, uFill, uLit;
    ${coatGLSL}${VARYINGS}${throughGLSL}
    void main() {
      vec3 v = normalize(vPos - uEye), n = normalize(vNormal);
      float path, seen = through(v, path), wet;
      vec3 c = coat(vAt, vPart.y, vPart.x, length(fwidth(vAt)), wet);
      vec3 light = c * (uFill * (.3 + .3 * n.y) + .8 * uBeam * uLit * max(0., .3 + .7 * dot(n, uLamp))) * exp(-path * vec3(.9, .42, .34));
      gl_FragColor = vec4(encode(light) * seen, 1. - seen);
    }`,
});

// By night the water that it stirs lights up: in a thin layer around it, which is brightest where you look along it,
// and behind it, where the water keeps the wave that its tail drew. Eddies drift through both.
const stirred = (uniforms) => new ShaderMaterial({
  uniforms, transparent: true, depthWrite: false, side: DoubleSide,
  blending: CustomBlending, blendEquation: MaxEquation, // however many layers of it you look through
  vertexShader: /* glsl */ `
    ${psiGLSL}${bentGLSL}${VARYINGS}${sunkenGLSL}
    uniform vec4 uWake[${WAKE}];  // where its tail has been, from now on back, and how strongly it stirred the water there
    uniform float uSince;       // s since the second of them
    varying vec3 vWake;         // across it; how long ago; how strongly
    void main() {
      vAt = position; vPart = vec2(limb, normal.y); vNormal = normal; vWake = vec3(0.);
      vec3 p;
      if (limb < 6.5) p = bent(position, vNormal);
      else {
        int k = int(position.x);
        vec3 along = uWake[max(k - 1, 0)].xyz - uWake[min(k + 1, ${WAKE - 1})].xyz;
        vWake = vec3(position.y, k == 0 ? 0. : uSince + ${SINCE} * (position.x - 1.), uWake[k].w);
        p = uWake[k].xyz;
        p += uPsi * uFur.w * (.05 + .17 * sqrt(vWake.y)) * position.y * normalize(cross(along + vec3(1e-4, 0., 0.), p - uEye));
      }
      gl_Position = sunken(p);
    }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}${lightGLSL}
    uniform vec3 uSparkle;
    uniform vec2 uStir;         // how strongly it stirs the water now; how far it has come, m
    uniform float uFill, uTime;
    varying vec3 vWake;
    ${VARYINGS}${throughGLSL}
    void main() {
      vec3 v = normalize(vPos - uEye);
      float path, seen = through(v, path), light;
      if (vPart.x < 6.5) {
        float s = vAt.x + uStir.y, turn = psi(1.3, 6. * s).x;
        float eddies = .55 + psi(.2, 9. * s + 62. * vAt.y + turn).x + psi(.17, 13. * s - 71. * vAt.z - turn).x + psi(.12, 31. * s + 40. * (vAt.y + vAt.z) + 2. * turn).x;
        light = uStir.x * eddies * (.4 * min(3., 1. / (abs(dot(normalize(vNormal), v)) + .16)) - .16) * mix(1.2, .7, smoothstep(-.8, .8, vAt.x));
      } else {
        float made = uTime - vWake.y, turn = 3. * vWake.x + psi(1., 17. * made).x;
        light = 1.6 * vWake.z * (.5 + psi(.2, 23. * made + 3. * turn).x + psi(.17, 57. * made - 5. * turn).x + psi(.15, 11. * made + 9. * vWake.x + turn).x)
              * exp(-2.6 * vWake.y) * smoothstep(-.03, .22, vWake.y) * smoothstep(1., .1, abs(vWake.x));
      }
      gl_FragColor = vec4(encode(max(0., light) * smoothstep(.75, .25, uFill) * 12. * uSparkle * seen), 0.);
    }`,
});

/** Its shape, and a strip for its wake: which of the places it goes with, and to which side of it. */
function trailing(shape) {
  const geometry = new BufferGeometry(), { position, normal, limb } = shape.attributes, start = position.count, index = [...shape.index.array];
  const more = (old, extra) => new BufferAttribute(Float32Array.from([...old.array, ...extra]), old.itemSize), strip = Array.from({ length: 2 * WAKE }, (_, n) => [n >> 1, 2 * (n % 2) - 1, 0]);
  for (let n = 0; n < 2 * WAKE - 2; n++) index.push(start + n, start + n + 1, start + n + 2);
  geometry.setAttribute('position', more(position, strip.flat()));
  geometry.setAttribute('normal', more(normal, strip.flatMap(() => [0, 1, 0])));
  geometry.setAttribute('limb', more(limb, strip.map(() => 7)));
  geometry.setIndex(index);
  return geometry;
}

// Where it lies, next to no light comes from above to the sand around it.
const ribbon = () => {
  const geometry = new BufferGeometry(), at = [], index = [], [along, across] = [24, 8];
  for (let i = 0, n = 0; i <= along; i++) for (let j = 0; j <= across; j++, n++) {
    at.push((POINTS - 1) * i / along, 2 * j / across - 1, 0);
    if (i < along && j < across) index.push(n, n + 1, n + across + 1, n + 1, n + across + 2, n + across + 1);
  }
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
  geometry.setIndex(index);
  return geometry;
};
const contact = (uniforms) => new ShaderMaterial({
  uniforms, transparent: true, depthWrite: false, side: DoubleSide, blending: CustomBlending, blendSrc: ZeroFactor, blendDst: SrcColorFactor,
  vertexShader: /* glsl */ `
    ${psiGLSL}${hazeGLSL}${spineGLSL}
    uniform vec3 uEye;
    varying float vClear;
    varying vec3 vNear; // how far out over its flank, how far along it, how high it is over the sand there
    void main() {
      vec3 X, Y, Z;
      vec4 at = spine(position.x, X, Y, Z);
      float broad = .26 * exp(-pow((position.x - 5.5) / 3.56, 2.)), size = uFur.w, aside = position.y * (broad + .24);
      vec3 p = at.xyz + uPsi * size * aside * Z;
      vNear = vec3(aside / (broad + .24), position.x, (at.y - bed(at.xz)) / size - .5 * broad);
      p.y = bed(p.xz) + .004; vClear = haze(p - uEye, 1.).a;
      gl_Position = projectionMatrix * viewMatrix * vec4(mix(p, uEye, .008), 1.);
    }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}
    uniform vec4 uBed;
    varying float vClear;
    varying vec3 vNear;
    void main() {
      float ends = smoothstep(0., 2.5, vNear.y) * smoothstep(12., 9.5, vNear.y);
      float dark = .62 * uBed.w * ends * packet(1.6, cos(3.1416 * vNear.x)) * smoothstep(1., .75, abs(vNear.x)) * exp(-9. * max(0., vNear.z));
      gl_FragColor = vec4(vec3(1. - vClear * dark), 1.);
    }`,
});

/** One seal. What it does is for seals.js to fill into its `uniforms` before it is drawn. */
export function makeFur() {
  const uniforms = {
    ...shared, uSpine: { value: new Float32Array(4 * POINTS) }, uMoves: { value: [0, 0, 0, 0] }, uHang: { value: [0, 0, 0] }, uFur: { value: [0, 0, 0, 1] },
    uBed: { value: [-9, 0, 0, 0] }, uLit: { value: 1 }, uLevel: { value: 0 }, uStir: { value: [0, 0] }, uWake: { value: new Float32Array(4 * WAKE) }, uSince: { value: 0 },
  };
  makeFur.shapes ??= [shape(false), shape(true), ribbon()];
  makeFur.shapes[3] ??= trailing(makeFur.shapes[0]);
  const [near, far, around, long] = makeFur.shapes;
  const meshes = { dry: above(uniforms), sunk: below(uniforms), glow: stirred(uniforms), shadow: casting('bent(position, n)', psiGLSL + bentGLSL, uniforms), contact: contact(uniforms) };
  for (const part in meshes) {
    meshes[part] = new Mesh({ contact: around, glow: long }[part] ?? near, meshes[part]);
    meshes[part].frustumCulled = meshes[part].matrixAutoUpdate = false;
  }
  meshes.contact.renderOrder = 1;
  meshes.sunk.renderOrder = 1.6;   // as the fish
  meshes.glow.renderOrder = 1.7;
  return {
    ...meshes, uniforms,
    /** From afar fewer points will do. */
    look(away) { for (const part of ['dry', 'sunk', 'shadow']) meshes[part].geometry = away > 45 ? far : near; },
  };
}
