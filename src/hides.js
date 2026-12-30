import { BufferAttribute, BufferGeometry, CustomBlending, DataTexture, DoubleSide, FloatType, InstancedBufferGeometry, Mesh, NearestFilter, RGBAFormat, ShaderMaterial, SrcColorFactor, ZeroFactor } from 'three';
import { DEER, RABBIT } from './forms.js';
import { film, lightGLSL, shedGLSL } from './light.js';
import { wander } from './pelt.js';
import { psiGLSL } from './psi.js';
import { triangles, weave } from './sheets.js';
import { airGLSL, hazeGLSL } from './sky.js';
import { makeSlots, send } from './slots.js';
import { fallen } from './stilts.js';
import { FRAMES, LEG, LINE, ROW, WIDE } from './strides.js';
import { pastGLSL } from './trees.js';
import { lens, shared } from './world.js';

// How a roe deer and a rabbit look. Every part of them is a sheet drawn out straight (see forms.js); the graphics card bends it along the lines that strides.js
// gives it, one row of a table for each animal, so that however many there are, they are drawn all at once. Their hair is short: it is a few waves that run
// through the whole animal, and a soft rim where you look along it.

/** The colour of a path difference (see light.js), made so bright. */
const tint = (nm, v, bright) => { const colour = film(nm, v), most = Math.max(...colour); return colour.map((c) => bright * c / most); };
const ramp = (a, b, x) => { const s = Math.min(1, Math.max(0, (x - a) / (b - a))); return s * s * (3 - 2 * s); };
const mix = (a, b, s) => a.map((v, i) => v + (b[i] - v) * s);

const RUST = tint(462, 0.62, 0.36), FLANK = tint(452, 0.52, 0.47), FAWN = tint(940, 0.38, 0.6), CREAM = tint(362, 0.2, 0.84), FACE = tint(434, 0.32, 0.26), HOOF = tint(452, 0.1, 0.022), HORN = tint(422, 0.32, 0.19), TINE = tint(360, 0.2, 0.66);
const GREY = tint(392, 0.3, 0.215), SIDE = tint(378, 0.32, 0.32), NAPE = tint(450, 0.54, 0.38), WHITE = tint(328, 0.06, 0.85), INNER = tint(948, 0.22, 0.55), DUSK = tint(404, 0.26, 0.1);

// Which part a point belongs to. Legs, ears and eyes are counted on from there: right, then left.
const PARTS = { body: 0, tail: 1, fore: 2, hind: 4, head: 6, ear: 8, eye: 10, horn: 12 };

// What colour a part is at a point of its drawing, m, where its skin faces that way. Dark above and pale below, as whoever is hunted, so that the light from above evens it out.
const COATS = {
  deer: {
    body: ([x, y], [, up]) => mix(mix(mix(RUST, FLANK, ramp(0.55, -0.25, up)), FAWN, 0.85 * ramp(-0.25, -0.8, up) * ramp(-0.37, -0.25, x) * ramp(0.32, 0.2, x)), FACE, 0.3 * ramp(0.3, 0.6, x) * (0.4 + 0.6 * ramp(-0.6, 0.6, up))),
    fore: ([x, y], [, ahead], out) => (x > 0.546 ? HOOF : mix(mix(mix(FLANK, RUST, 0.45), FAWN, 0.5 * ramp(0.12, 0.3, x)), FAWN, 0.5 * ramp(0.2, -0.7, out) + 0.2 * ramp(0.2, -0.8, ahead)).map((v) => v * (1 - 0.25 * ramp(0.42, 0.54, x)))),
    hind: ([x, y], [, ahead], out) => (x > 0.658 ? HOOF : mix(mix(mix(FLANK, RUST, 0.5 * ramp(0.2, 0, x)), FAWN, 0.45 * ramp(0.2, 0.4, x)), FAWN, 0.5 * ramp(0.2, -0.7, out)).map((v) => v * (1 - 0.25 * ramp(0.53, 0.65, x)))),
    head: ([x, y, z], [ahead, up]) => {
      if (x > 0.1495 && y > -0.013 - 0.1 * (x - 0.15)) return HOOF;                                                             // a black nose
      const base = mix(mix(FACE, RUST, 0.45), FAWN, 0.55 * ramp(0.1, -0.7, up));
      if (x > 0.1 && y < -0.004 - 0.3 * Math.max(0, 0.14 - x)) return CREAM;                                                    // a white chin
      return mix(mix(base, HOOF, 0.62 * ramp(0.112, 0.13, x) * ramp(-0.018, 0, y)), FAWN, 0.5 * ramp(0.03, 0.018, Math.hypot(x - 0.046, y - 0.016)));
    },
    ear: ([x, y], n, out, opens) => mix(mix(FACE, RUST, 0.35).map((v) => v * (opens > 0 ? 0.5 : 1)), mix(CREAM, FACE, 0.2), ramp(0.2, 0.62, opens)), // pale inside a dark rim
    horn: ([, y]) => mix(HORN, TINE, ramp(0.13, 0.225, y)),
  },
  rabbit: {
    body: ([x, y], [, up]) => mix(mix(mix(GREY, SIDE, ramp(0.6, -0.2, up)), WHITE, 0.8 * ramp(-0.35, -0.85, up)), NAPE, 0.6 * ramp(0.055, 0.105, x) * ramp(-0.3, 0.3, up)),
    tail: ([, y]) => (y > 0.004 ? DUSK : WHITE),
    fore: ([x], [, ahead], out) => mix(mix(SIDE, NAPE, 0.3), WHITE, 0.5 * ramp(0.1, -0.8, out)),
    hind: ([x], [, ahead], out) => mix(mix(mix(GREY, SIDE, 0.8).map((v) => 1.12 * v), NAPE, 0.35 * ramp(0.1, 0.2, x)), WHITE, 0.5 * ramp(0.1, -0.8, out) + 0.4 * ramp(0.17, 0.2, x) * ramp(0.2, -0.6, ahead)),
    head: ([x, y, z], [, up]) => (x > 0.063 && y < 0.004 ? INNER : mix(mix(mix(GREY, SIDE, 0.4 + 0.4 * ramp(0.3, -0.5, up)), WHITE, 0.8 * ramp(-0.35, -0.9, up)), WHITE, 0.4 * ramp(0.025, 0.009, Math.hypot(x - 0.017, y - 0.01)) + 0.3 * ramp(0.045, 0.06, x) * ramp(0.2, -0.4, up))),
    ear: ([x, y], n, out, opens) => (y > 0.0915 ? DUSK : opens > 0.12 ? mix(INNER, SIDE, 0.3) : mix(GREY, SIDE, 0.5)),
  },
};
// Of each: its drawing; where on its trunk the bulk of it is, that keeps the sun from its legs: from which point of the line to which, how far below, how thick, m; where
// its right ear is fixed; how far down a leg goes into the trunk; how strong its hair is, seen from close by and from farther off, how fine, and how much finer lengthwise; and from how close every point of the drawing is needed, m
const LOOKS = {
  deer: { skins: DEER, bulk: [1, 4, 0.045, 0.1], hinge: [-0.014, 0.034, 0.025], joins: [0.17, 0.2], hair: [0.1, 0.1, 1, 1], near: 24, opens: [0.8, 0.45], patch: [1.05, 0.55, 0.008] },
  rabbit: { skins: RABBIT, bulk: [1, 5, 0.004, 0.05], hinge: [-0.013, 0.025, 0.008], joins: [0.055, 0.07], hair: [0.24, 0.24, 1.25, 3], near: 11, opens: [0.6, 0.75], patch: [0.42, 0.26, 0.0025] },
};

/** As far down the leg, m, as each point of its line is, and which of them a point so far down is at. */
const down = ([a, b, c, d]) => [0, a / 2, a, a + b / 2, a + b, a + b + c, a + b + c + d];
const knot = (at, x) => { let k = 0; while (k < at.length - 2 && at[k + 1] < x) k++; return k + (x - at[k]) / (at[k + 1] - at[k]); };

function shape(kind, coarse) {
  const { skins: drawn, joins, opens } = LOOKS[kind], { rear, step, fore, hind } = FRAMES[kind], knots = { fore: down(fore), hind: down(hind) };
  const skins = drawn.map((skin) => weave(skin, coarse)), count = skins.reduce((sum, { size }) => sum + size, 0), counted = {};
  const position = new Float32Array(3 * count), grid = new Float32Array(4 * count), along = new Float32Array(2 * count), coat = new Float32Array(4 * count), index = [];
  let start = 0;
  for (const skin of skins) {
    skin.sum(0, position, start);
    const own = triangles(skin, start), at = (n) => position.subarray(3 * n, 3 * n + 3);
    let volume = 0;                 // outwards is where that is not
    for (let i = 0; i < own.length; i += 3) {
      const [[ax, ay, az], [bx, by, bz], [cx, cy, cz]] = own.slice(i, i + 3).map(at);
      volume += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
    }
    if (volume < 0) own.reverse();
    for (const n of own) index.push(n);
    start += skin.size;
  }
  const geometry = new InstancedBufferGeometry(), plain = new BufferGeometry();
  plain.setAttribute('position', new BufferAttribute(position, 3));
  plain.setIndex(index);
  plain.computeVertexNormals();
  const normal = plain.attributes.normal.array;
  start = 0;
  for (const skin of skins) {
    const { coat: part } = skin, nth = counted[part] = (counted[part] ?? -1) + 1, side = nth % 2 ? -1 : 1, leg = knots[part], colour = COATS[kind][part];
    for (let n = start; n < start + skin.size; n++) {
      const p = [...position.subarray(3 * n, 3 * n + 3)], way = [...normal.subarray(3 * n, 3 * n + 3)], out = way[2] * side;
      let open = 1;
      if (leg) {                    // up there it is a part of the trunk
        const joined = 1 - ramp(0, joins[part === 'fore' ? 0 : 1], p[0]);
        open = 1 - 0.55 * joined * ramp(0.1, -0.5, out) - 0.25 * ramp(-0.1, -0.8, out) * ramp(0.75, 0.4, p[0] / leg.at(-1));
      } else if (part === 'body') open = 1 - 0.3 * ramp(-0.4, -0.9, way[1]) * ramp(rear * 0.98, rear * 0.6, p[0]);
      grid.set([...p, PARTS[part] + (part === 'horn' ? 0 : nth)], 4 * n);
      along.set([leg ? knot(leg, p[0]) : (p[0] - rear) / step, open], 2 * n);
      coat.set(part === 'eye' ? [0.02, 0.012, 0.008, 1] : [...colour(p, way, out, way[0] * opens[0] + out * opens[1]), 0], 4 * n);
    }
    start += skin.size;
  }
  for (const [name, list, size] of [['grid', grid, 4], ['normal', normal, 3], ['along', along, 2], ['coat', coat, 4]]) geometry.setAttribute(name, new BufferAttribute(list, size));
  geometry.setIndex(index);
  return geometry;
}

const boneGLSL = /* glsl */ `
attribute float who;       // which row of the table is its own
uniform highp sampler2D uLines;
vec4 bone(int k) { return texelFetch(uLines, ivec2(k, int(who + .5)), 0); }
vec4 falls() { return bone(${ROW.fall}); }
float suns() { return bone(${ROW.marks}).x; }
vec3 stands() { return bone(3).xyz; }
`;
const moveGLSL = /* glsl */ `${boneGLSL}
attribute vec4 grid;       // where on its drawing, m, and on which part of it
attribute vec2 along;      // how far along the line of that part; how open it is to the light of the sky
uniform vec4 uBulk;        // see LOOKS
uniform vec3 uHinge;
uniform float uPixel;
vec2 turned(vec2 p, float a) { vec2 z = psi(1., a); return vec2(z.x * p.x - z.y * p.y, z.y * p.x + z.x * p.y); }
/** A smooth line through some of the points; along it, up and to the right there. */
vec3 line(int first, int count, float s, out vec3 X, out vec3 Y, out vec3 Z) {
  float f = clamp(floor(s), 0., float(count - 2));
  int k = first + int(f);
  vec4 b = bone(k), c = bone(k + 1), a = f > .5 ? bone(k - 1) : 2. * b - c, d = f < float(count) - 2.5 ? bone(k + 2) : 2. * c - b;
  f = s - f;
  vec3 m = .5 * (c - a).xyz, o = .5 * (d - b).xyz, q = 3. * (c - b).xyz - 2. * m - o, r = 2. * (b - c).xyz + m + o;
  X = normalize(m + f * (2. * q + 3. * f * r));
  vec2 way = psi(1., mix(b.w, c.w, clamp(f, 0., 1.)));
  Z = vec3(-way.y, 0., way.x); Z = normalize(Z - dot(Z, X) * X); Y = cross(Z, X);
  return b.xyz + f * (m + f * (q + f * r));
}
/** Where a point of it is now, which way it faces there, and how much of a pixel it covers. */
vec3 move(float away, out vec3 n, out float thin) {
  float part = grid.w;
  vec4 skull = bone(${ROW.skull}), marks = bone(${ROW.marks}), own = bone(${ROW.body});
  vec3 p = grid.xyz, X, Y, Z, at;
  float size = skull.w;
  n = normal; thin = 1.;
  if (part < 5.5) {
    if (part > 1.5) {        // a leg is never drawn thinner than a pixel, but paler
      p.yz *= 1. - own.z * (part < 3.5 ? .5 : .28) * smoothstep(3.6, 2.4, along.x); // folded up it takes less room
      float r = length(p.yz) + 1e-5, least = .5 * uPixel * away / size;
      thin = min(1., r / least); p.yz /= thin;
      at = line(${LINE} + ${LEG} * int(part - 1.5), ${LEG}, along.x, X, Y, Z);
    } else if (part < .5) {
      p.yz *= 1. + own.y * packet(2., cos(clamp(p.x / uBulk.w, -3.1416, 3.1416)));
      p.yz = turned(p.yz, own.x); n.yz = turned(n.yz, own.x);
      p.yz *= 1. + marks.w * .13 * smoothstep(-.33, -.38, p.x); // it spreads the hair around its tail
      at = line(0, ${LINE}, along.x, X, Y, Z);
    } else {                  // a tail goes back from where the line begins
      vec3 T, U;
      vec2 up = psi(1., own.w);
      at = line(0, ${LINE}, .25, T, U, Z);
      X = -up.x * T + up.y * U; Y = up.y * T + up.x * U;
      at += size * (p.x * X - .006 * U);
    }
    n = n.x * X + n.y * Y + n.z * Z;
    return at + size * uPsi * (p.y * Y + p.z * Z);
  }
  X = bone(${ROW.skull + 1}).xyz; Z = bone(${ROW.skull + 2}).xyz; Y = cross(Z, X); size = bone(${ROW.skull + 1}).w;
  if (part > 7.5 && part < 9.5) { // an ear: laid back, and turned to where it listens
    vec4 ears = bone(${ROW.ears});
    float side = part < 8.5 ? 1. : -1.;
    vec2 way = part < 8.5 ? ears.xy : ears.zw;
    vec3 hinge = vec3(uHinge.xy, uHinge.z * side);
    p -= hinge;
    p.xz = turned(p.xz, side * way.y); n.xz = turned(n.xz, side * way.y);
    p.xy = turned(p.xy, way.x); n.xy = turned(n.xy, way.x);
    p += hinge;
  } else if (part > 11.5) p = mix(vec3(0.), p, marks.y);       // not every one has antlers
  else if (part > 9.5 && uTorch.w > .01) {                      // an eye that shines is seen from afar
    vec3 middle = vec3(uHinge.z > .015 ? vec2(.046, .015) : vec2(.017, .01), 0.);
    middle.z = (uHinge.z > .015 ? .0365 : .0215) * (part < 10.5 ? 1. : -1.);
    p = middle + (p - middle) * max(1., 1.7 * uPixel * away / (.01 * size));
  }
  n = n.x * X + n.y * Y + n.z * Z;
  return skull.xyz + size * uPsi * (p.x * X + p.y * Y + p.z * Z);
}
`;
const beyondGLSL = /* glsl */ `
uniform vec3 uLamp;
/** How much of the sun its trunk leaves to a leg at p. */
float beyond(vec3 p) {
  if (grid.w < 1.5 || grid.w > 5.5) return 1.;
  float size = bone(${ROW.skull}).w;
  vec3 a = bone(int(uBulk.x)).xyz, b = bone(int(uBulk.y)).xyz;
  a.y -= uBulk.z * size; b.y -= uBulk.z * size;
  vec3 u = b - a, w = a - p;
  float uv = dot(u, uLamp), uu = dot(u, u), wu = dot(w, u), wv = dot(w, uLamp), s = clamp((uv * wv - wu) / max(1e-4, uu - uv * uv), 0., 1.);
  vec3 q = w + s * u;
  float r = length(q - max(0., dot(q, uLamp)) * uLamp) / (uBulk.w * size), low = (max(a.y, b.y) - p.y) / (uBulk.w * size);
  return mix(1., smoothstep(.55, 1.05, r), smoothstep(.7, 1.5, low));
}
`;

const { bulk, hinge, hair } = Object.fromEntries(['bulk', 'hinge', 'hair'].map((name) => [name, (kind) => ({ value: LOOKS[kind][name] })]));
const measures = (kind, lines) => ({ uLines: { value: lines }, uBulk: bulk(kind), uHinge: hinge(kind) });

const coated = (kind, lines) => new ShaderMaterial({
  uniforms: { ...shared, ...measures(kind, lines), uHair: hair(kind) },
  side: DoubleSide, alphaToCoverage: true,
  vertexShader: /* glsl */ `
    ${psiGLSL}${hazeGLSL}${moveGLSL}${beyondGLSL}
    uniform vec3 uEye;
    attribute vec4 coat;       // its colour, and whether it is an eye
    varying vec3 vPos, vNormal, vAt;
    varying vec4 vCoat, vHaze;
    varying vec4 vSpot;        // how much sun it gets, how open it is to the sky, how much of a pixel it covers, and which part it is
    varying vec2 vMarks;       // whether it has spots, and how far the hair around its tail is spread
    void main() {
      float thin;
      vec4 marks = bone(${ROW.marks});
      vPos = move(length(stands() - uEye), vNormal, thin); vCoat = coat; vAt = grid.xyz; vMarks = marks.zw;
      vSpot = vec4(marks.x * beyond(vPos), along.y, thin, grid.w); vHaze = haze(vPos - uEye, 1.);
      gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.);
    }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}${lightGLSL}${airGLSL}
    uniform vec3 uLamp, uEye;
    uniform vec4 uHair;
    uniform float uBeam;
    ${shedGLSL}${pastGLSL}
    varying vec3 vPos, vNormal, vAt;
    varying vec4 vCoat, vHaze, vSpot;
    varying vec2 vMarks;
    void main() {
      vec3 n = normalize(vNormal), v = normalize(vPos - uEye), coat = vCoat.rgb * psi(1., 0.).x;
      float facing = dot(n, uLamp), direct = vSpot.x, under = .5 - .5 * n.y, looks = -dot(n, v);
      if (looks < 0.) { n = -n; looks = -looks; facing = -facing; }
      if (direct * uBeam > .0005) direct *= past(vPos);
      vec3 light;
      if (vCoat.w > .5) {         // an eye: the sky in it, and the sun
        vec3 r = reflect(v, n);
        light = coat * uFill + 1.6 * fresnel(looks, 1.4) * (air(normalize(vec3(r.x, abs(r.y) + .02, r.z))) * smoothstep(-.35, .15, r.y) + direct * sunlight(r, .002));
        if (uTorch.w > 0.) {      // a mirror behind it sends a lamp's light back the way it came
          vec3 way = normalize(uTorch.xyz - vPos);
          light += mix(film(392., .7), film(480., .9), step(1.2, uHair.z)) * uTorch.w * 2.4 * packet(5., -dot(way, uTorchWay)) * packet(60., -dot(way, v)) * smoothstep(.0, .4, dot(n, way));
        }
      } else {
        // hair: a few waves that run along it, seen as long as a pixel can tell them apart
        vec3 q = vAt * uHair.z * vec3(uHair.w, 1., 1.);
        float gap = length(fwidth(q)), fine = exp(-gap * gap * 5e5), rough = exp(-gap * gap * 1.6e4);
        float f = ${wander(4, 1900, 1.7, 0.16, 0.35).map((k, n) => `psi(.4, dot(q, ${k}) + ${(2.1 * n).toFixed(1)}).x`).join(' + ')};
        float r = ${wander(5, 330, 3.1, 0.2, 0.6).map((k, n) => `psi(.36, dot(q, ${k}) + ${(1.3 * n).toFixed(1)}).x`).join(' + ')};
        float strands = uHair.x * fine * f + uHair.y * rough * r;
        if (vSpot.w < .5) {
          if (uHair.z < 1.2) {    // a deer's white rump, larger when it is alarmed; and a fawn's spots, where two waves meet
            float off = length(vec3(vAt.x + .405, .8 * (vAt.y + .035), 1.1 * vAt.z)) - .02 * strands;
            coat = mix(coat, ${`vec3(${CREAM.map((v) => v.toFixed(3)).join(', ')})`}, smoothstep(.012, -.012, off - .082 - .04 * vMarks.y));
            float row = atan(abs(vAt.z), vAt.y + .02), spots = cos(6.2832 * vAt.x / .062 + 2.6 * sin(5. * row) + 2. * row) * cos(11. * row + .6);
            coat = mix(coat, vec3(.72, .64, .52), vMarks.x * smoothstep(.45, .8, spots + .3 * strands) * smoothstep(2.3, 1.7, row) * smoothstep(.27, .2, vAt.x));
          }
        }
        coat *= 1. + strands * smoothstep(.02, .1, max(coat.r, coat.g));
        float wrap = max(0., (facing + .22) / 1.22), sky = vSpot.y;
        light = coat * (uFill * sky * (.66 - .34 * under) + uBeam * (.95 * direct * wrap + .17 * vSpot.x * sky * under * max(0., uLamp.y)));
        // the tips of its hair, where you look along them, and where the light comes through
        float rim = 1. - looks, through_ = max(0., dot(v, uLamp));
        light += (coat * .55 + .003) * rim * rim * rim * (uFill * (1. - .7 * under) * sky + uBeam * direct * 1.4 * through_ * through_);
        float dusk = smoothstep(.75, .25, uFill);
        if (dusk > 0.) light += coat * (8. * dusk * shed(vPos, n) + 1.6 * torch(vPos, n));
      }
      float soft = mix(1., smoothstep(.0, .3, looks + .05), exp(-4e4 * dot(fwidth(vAt), fwidth(vAt))) * step(vCoat.w, .5)); // seen from close by its edge is none
      gl_FragColor = vec4(encode(mix(vHaze.rgb, light, vHaze.a)) + dither(gl_FragCoord.xy), vSpot.z * soft);
    }`,
});

// It keeps the light of the sky from the ground it stands or lies on: its trunk and its feet, as spheres, each a share of that sky.
const contact = (kind, lines) => new ShaderMaterial({
  uniforms: { ...shared, uLines: { value: lines }, uBulk: bulk(kind), uPatch: { value: [...LOOKS[kind].patch, 0.36 * FRAMES[kind].hind[2]] } },
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8, side: DoubleSide, blending: CustomBlending, blendSrc: ZeroFactor, blendDst: SrcColorFactor,
  vertexShader: /* glsl */ `
    ${psiGLSL}${hazeGLSL}${boneGLSL}
    attribute vec2 patch_;     // -1..1, along it and across
    uniform vec4 uBulk, uPatch; // how far around it, ahead and aside, m; how much nearer to you it is drawn, that no lump of the ground hides it; how large a foot is
    uniform vec3 uEye;
    varying float vDark;
    float left = 1.;
    void stops(vec3 p, vec3 at, float r) {
      vec3 d = at - p;
      float h = max(d.y, .75 * r), far = dot(d.xz, d.xz) + h * h;
      left *= 1. - min(.8, r * r * h / (far * sqrt(far)));
    }
    void main() {
      vec4 bed = bone(${ROW.bed});
      float size = bone(${ROW.skull}).w;
      vec3 a = bone(int(uBulk.x)).xyz, b = bone(int(uBulk.y)).xyz;
      vec2 way = normalize(b.xz - a.xz + 1e-4), at = mix(a.xz, b.xz, .55) + size * (patch_.x * uPatch.x * way + patch_.y * uPatch.y * vec2(-way.y, way.x));
      vec3 p = vec3(at.x, bed.x + dot(bed.yz, at), at.y);
      for (int k = 0; k < 4; k++) stops(p, mix(a, b, (float(k) + .5) / 4.) - vec3(0., uBulk.z * size, 0.), 1.05 * uBulk.w * size);
      for (int k = 0; k < 4; k++) stops(p, bone(${ROW.legs} + ${LEG} * k + 5).xyz, uPatch.w * size);
      float edge = min(1., length(patch_));
      vDark = psi(1., 0.).x * haze(p - uEye, 1.).a * bed.w * (1. - left) * (.5 + psi(.5, 3.1416 * edge).x);
      gl_Position = projectionMatrix * viewMatrix * vec4(mix(p + vec3(0., .004, 0.), uEye, uPatch.z), 1.);
    }`,
  fragmentShader: /* glsl */ `
    varying float vDark;
    void main() { gl_FragColor = vec4(vec3(1. - vDark), 1.); }`,
});
function patch(across = 14, over = 10) {
  const geometry = new InstancedBufferGeometry(), at = [], index = [];
  for (let i = 0, n = 0; i <= across; i++) for (let j = 0; j <= over; j++, n++) {
    at.push(2 * i / across - 1, 2 * j / over - 1);
    if (i < across && j < over) index.push(n, n + 1, n + over + 1, n + 1, n + over + 2, n + over + 1);
  }
  geometry.setAttribute('patch_', new BufferAttribute(new Float32Array(at), 2));
  geometry.setIndex(index);
  return geometry;
}

/** Up to `most` of a kind. put() adds one to what is drawn next: its row of numbers from strides.js, and what else there is to tell of it. */
export function makeHides(kind, most) {
  const data = new Float32Array(4 * WIDE * most), lines = new DataTexture(data, WIDE, most, RGBAFormat, FloatType), { near: close } = LOOKS[kind];
  lines.magFilter = lines.minFilter = NearestFilter;
  lines.needsUpdate = true;
  const material = coated(kind, lines), coarse = shape(kind, 1), sets = [[shape(kind, 0), material], [coarse, material], [coarse, fallen(moveGLSL, { ...shared, ...measures(kind, lines) })], [patch(), contact(kind, lines)]].map(([shape_, own]) => {
    const geometry = new InstancedBufferGeometry();
    for (const [name, attribute] of Object.entries(shape_.attributes)) geometry.setAttribute(name, attribute);
    geometry.setIndex(shape_.index);
    const one = new Mesh(geometry, own);
    one.frustumCulled = one.matrixAutoUpdate = false;
    return { mesh: one, geometry, slots: makeSlots(geometry, most, { who: 1 }), count: 0 };
  }), [near, far, dark, bed] = sets;
  bed.mesh.renderOrder = 1;
  let count = 0;
  return {
    meshes: sets.map(({ mesh }) => mesh), // (none of them has a reflection)
    clear() { count = 0; for (const set of sets) set.count = 0; },
    /**
     * `away`: how far from you. `sun`: how much of it it gets. `horns`, `spots`, `flare`: whether it has antlers, or spots, and how far it spreads the hair around its tail.
     * `ears`: how far back and how far aside the right one is, and the left one. `roll`, `breath`, `tail`: how far it leans over, how much its breath widens it, how far up its
     * tail is, radians. `lies`: how far its legs are folded up. `fall`: the plane its shadow falls on, y = a + b·x + c·z, how dark that is, and whether that is rock; `floor`: the ground right under it.
     */
    put(row, { away, sun = 1, horns = 0, spots = 0, flare = 0, ears = [0, 0, 0, 0], roll = 0, breath = 0, tail = 0, lies = 0, fall = [0, 0, 0, 0], floor = fall }) {
      if (count >= most) return;
      const at = 4 * WIDE * count, [high, gx, gz, gloom, rock] = fall, off = away / lens.power;
      data.set(row, at);
      data.set(ears, at + 4 * ROW.ears);
      data.set([sun, horns, spots, flare, roll, breath, lies, tail, high, gx, gz, rock ? -gloom : gloom, floor[0], floor[1], floor[2], off < 60 ? 0.9 : 0], at + 4 * ROW.marks);
      for (const set of [off < close ? near : far, gloom > 0.01 ? dark : null, off < 60 ? bed : null]) if (set) set.slots.who.setX(set.count++, count);
      count++;
    },
    done() {
      if (count) lines.needsUpdate = true;
      for (const { mesh: one, geometry, slots, count: many } of sets) {
        geometry.instanceCount = many;
        one.visible = many > 0;
        if (many) send(slots, many);
      }
    },
  };
}
