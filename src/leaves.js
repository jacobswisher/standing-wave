import { AddEquation, BufferAttribute, CustomBlending, DoubleSide, InstancedBufferGeometry, OneFactor, ShaderMaterial, ZeroFactor } from 'three';
import { grainsGLSL } from './ground.js';
import { lightGLSL, shedGLSL } from './light.js';
import { psiGLSL, re, scatter, TAU } from './psi.js';
import { shadeGLSL } from './shade.js';
import { airGLSL, hazeGLSL } from './sky.js';
import { nearGLSL } from './soil.js';
import { pastGLSL } from './trees.js';
import { land, mirrorGLSL, shared, WIND } from './world.js';

// What a small plant is made of. A leaf, or a stalk, is a rod held at one end, and bends as its gravest standing wave does, which is
// a quarter of a wave long. How far depends on the gust that is running over it, and that turns up its pale side, too. What a stalk
// carries, and how a frond is cut, is drawn by waves that run across it. (Which plants there are, and where, is told in plants.js.)

const KINDS = { leaf: 1, stalk: 2, frond: 3, flower: 4, spike: 5, plume: 6, stem: 7 }; // (a stem carries a flower, and is green)
const f = (v, digits = 4) => v.toFixed(digits);

export const bendGLSL = /* glsl */ `
attribute vec3 grid;      // up the leaf; to its left or right, as often as the number of its kind; half as broad as it is there, m (a flower: less than 0 at its lower edge)
attribute vec4 blade;     // which way it leans, how far, how long it is, its own phase
attribute vec2 foot;      // where in the tuft it grows, as a share of how tall that is
attribute vec4 root;      // of the tuft, and how tall it is
attribute vec4 own;       // the tuft's own phase, how dry it is or what it carries, how much sun and how much wind gets there
attribute vec2 slope;     // of the land there
uniform vec3 uEye, uLamp;
uniform vec4 uHabit;      // how far it gives way to the wind, how much of it is dry, up to what 'own.y' it has no stalks, how dark it is between its leaves
uniform vec4 uBlooms[6];  // of what it can carry, if that is a flower: how large, how many petals, how deep it is cut between them, how large its eye
uniform float uTime, uPixel;
int carries() { return int(clamp(own.y * 6., 0., 5.5)); }

/** A point s of the way up, where it heads, and how far off the foot of the tuft it is. */
vec3 bend(float s, float kind, out vec3 along) {
  vec2 turn = psi(1., own.x), from = root.w * vec2(foot.x * turn.x - foot.y * turn.y, foot.x * turn.y + foot.y * turn.x);
  float a = blade.x + own.x, tall = root.w * blade.z, wind = uHabit.x * own.w * (kind > 1.5 && kind < 2.5 || kind > 3.5 ? .6 : 1.);
  vec2 lean = blade.y * vec2(cos(a), sin(a)) + (wind + psi(.07 * wind, 5.1 * uTime + 3. * own.x + blade.w).x) * vec2(${f(Math.cos(WIND))}, ${f(Math.sin(WIND))});
  vec2 you = root.xz + from;
  float off = length(you) + 1e-3;               // and it gives way to your legs
  lean += .9 * you / off * exp(-off * off / .2);
  float far = length(lean) + 1e-5;
  lean *= min(1., .92 / far); far = min(far, .92);
  float bow = psi(1., 0.).x - psi(1., .25 * TAU * s).x, steep = psi(.25 * TAU, .25 * TAU * s).y;
  along = vec3(lean * steep, 1. - .5 * far * far * steep * steep).xzy;
  // it is as long bent as it was upright
  float up = s * uPsi - far * far * 1.2337 * (.5 * s * uPsi - psi(.15915, .5 * TAU * s).y);
  return tall * vec3(lean.x * bow, up, lean.y * bow) + vec3(from.x, dot(slope, from) - .04, from.y); // rooted in the ground
}
`;

// What is thinner than a pixel covers a part of it: as many of the pixel's samples as its share is.
export const leaves = (own) => new ShaderMaterial({
  side: DoubleSide, uniforms: { ...shared, ...own }, alphaToCoverage: true, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: ZeroFactor, blendSrcAlpha: OneFactor, blendDstAlpha: OneFactor,
  vertexShader: /* glsl */ `
    ${psiGLSL}${hazeGLSL}${mirrorGLSL}${bendGLSL}
    uniform vec3 uCoats[4];        // fresh, its pale side, dry, a stalk
    uniform vec3 uHeads[6];        // what it can carry
    uniform vec3 uEyes[6];         // and the eyes of that
    varying vec3 vPos;
    varying vec4 vNormal;          // and of what kind it is; of a flower, whence the light comes: along it, across it, and onto it
    varying vec3 vBloom, vEye;     // how many petals, how deep it is cut between them, how large its eye; and the colour of that
    varying vec4 vHaze, vCoat;     // its colour, and the share of a pixel that it covers
    varying vec4 vBlade;           // how far up, how much sun gets there; where across it, and along it
    void main() {
      float kind = floor(abs(grid.y) + .5), side = sign(grid.y), s = grid.x, half_ = abs(grid.z), flower = step(3.5, kind) * step(kind, 4.5), frond = step(2.5, kind) * step(kind, 3.5);
      vec3 along, at = root.xyz + bend(s, kind, along), ray = at - uEye;
      // it shows you its flat side, however you look at it, and is never drawn thinner than a pixel; only fronds lie as they lie
      vec3 across = normalize(cross(along, ray)), lies = vec3(-sin(blade.x + own.x), 0., cos(blade.x + own.x));
      if (frond > .5) across = normalize(lies + .35 * across * sign(dot(lies, across)));
      float phase = blade.w + own.x, wide = max(half_, .55 * uPixel * length(ray) * max(flower, step(s, .99))), thin = (half_ + 1e-5) / (wide + 1e-5);
      vPos = at + across * side * wide * uPsi;
      vNormal = vec4(normalize(vec3(cos(blade.x + own.x), .35, sin(blade.x + own.x)) - .6 * along), kind);
      if (frond > .5) { vec3 n = normalize(cross(across, along)); vNormal.xyz = n * sign(n.y + 1e-4); }
      vBloom = vEye = vec3(0.);
      if (flower > .5) {             // it looks up along its stalk and to the sun, a little this way or that, and a little to you
        vec4 bloom = uBlooms[carries()];
        vec3 face = normalize(along * .8 + .5 * uLamp - .75 * normalize(ray) + .45 * vec3(cos(3. * phase), 0., sin(3. * phase)));
        across = normalize(cross(face, ray)); lies = cross(across, face);
        half_ *= bloom.x * (1. + psi(.18, 9. * phase).x);
        wide = max(half_, .6 * uPixel * length(ray)); thin = (half_ + 1e-5) / (wide + 1e-5);
        vPos = at + (across * side + lies * sign(grid.z)) * wide * uPsi;
        vNormal.xyz = vec3(dot(uLamp, across), dot(uLamp, lies), dot(uLamp, face));
        vBloom = bloom.yzw; vEye = uEyes[carries()] * uPsi;
      }
      // pale where the wind turns it over; straw at the tips, where it is dry, and what is dead
      float pale = smoothstep(.5, 1.1, own.w + psi(.22, 3. * phase).x), dead = smoothstep(.72, .8, psi(1., 2.7 * phase).x + .3 * own.y);
      vec3 coat = mix(uCoats[0], uCoats[1], .55 * pale);
      coat = mix(coat, uCoats[2], uHabit.y * max(dead, .75 * smoothstep(.5, 1.05, s + .3 * own.y)));
      if (kind > 1.5 && kind < 2.5) coat = uCoats[3];
      vec3 head = uHeads[carries()];
      if (kind > 3.5) coat = kind > 6.5 ? uCoats[0] : head;
      bool gone = kind > 1.5 && kind < 2.5 && own.y < uHabit.z || kind > 3.5 && head.r + head.g < .0001;
      vCoat = vec4(coat * uPsi * (uPsi + psi(.12, 5. * phase).x), mix(1., thin * mix(1., thin, flower), max(flower, smoothstep(.02, .5, s))) + psi(.1, 7. * phase).x);
      vBlade = vec4(s, own.z, side, mix(s, sign(grid.z), flower));
      vHaze = haze(vPos - uEye, own.z);
      gl_Position = gone ? vec4(0., 0., -9., 1.) : projectionMatrix * viewMatrix * vec4(vPos.x, mirrored(vPos.y), vPos.z, 1.);
    }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}${lightGLSL}${airGLSL}${mirrorGLSL}
    uniform vec3 uEye, uLamp;
    uniform vec4 uHabit;
    uniform float uBeam;
    ${shedGLSL}${pastGLSL}
    varying vec3 vPos, vBloom, vEye;
    varying vec4 vNormal, vHaze, vCoat, vBlade;
    void main() {
      vec3 v = normalize(vPos - uEye), n = normalize(vNormal.xyz), coat = vCoat.rgb;
      float there = vCoat.a, kind = vNormal.w, across = abs(vBlade.z), up = vBlade.w, facing = dot(n, uLamp);
      if (kind > 2.5 && kind < 6.5) {
        if (kind < 3.5) {             // a frond is cut into leaflets, which point outwards and up
          float row = 15. * up - .9 * across, soft = fwidth(row), cut = cos(TAU * row);
          there *= max(step(across, .05), mix(smoothstep(-.25, .3, cut + .75 - 1.2 * across), .66, smoothstep(.3, .7, soft)));
          coat *= .82 + .24 * cut * (1. - smoothstep(.2, .5, soft));
        } else if (kind < 4.5) {      // petals, about an eye: a wave that runs round it, once for each of them
          vec2 q = vBlade.zw + vec2(1e-4, 0.);
          float r = length(q), a = atan(q.y, q.x), gap = 1.2 * fwidth(r), soft = smoothstep(.62, .3, .2 * gap * vBloom.x);
          float petal = mix(.35, cos(vBloom.x * a), soft), rim = 1. - vBloom.y * (.5 - .5 * petal) * (1. + .5 * cos(2. * vBloom.x * a) * soft);
          there *= smoothstep(gap, -gap, r - .96 * rim);
          coat *= .62 + .24 * petal + .3 * smoothstep(.1, .9, r);
          float eye = smoothstep(gap, -gap, r - vBloom.z);
          coat = mix(coat, vEye * (.8 + .3 * cos(21. * r) * soft), eye);
          facing = vNormal.z - (.9 - 1.5 * eye) * dot(vNormal.xy, q); // it is a cup, and its eye a knob
          n = vec3(0., 1., 0.);
        } else if (kind < 5.5) {      // bells, or whatever sits along a stem
          float bell = cos(TAU * (13. * up + .5 * step(0., vBlade.z)));
          there *= smoothstep(1.2, .75, across + .35 * (.5 - .5 * bell));
          coat *= .8 + .32 * bell;
        } else {                      // a plume
          float row = 62. * up - 2.2 * across, soft = smoothstep(.3, .8, fwidth(row)), strand = cos(TAU * row + .8 * cos(37. * up));
          there *= mix(smoothstep(-.35, .35, strand + .9 - 1.9 * across * across), .8 - .5 * across, soft);
          coat *= .85 + .3 * strand * (1. - soft);
        }
      }
      if (uMirror < 0.) { if (there < .35) discard; there = 1.; }
      float open = vBlade.y;
      if (open * uBeam > .0005) open *= past(vPos);
      // light passes through a leaf, best straight ahead; between the leaves it is dim
      float deep = mix(uHabit.w, 1., smoothstep(0., .5, vBlade.x));
      vec3 light = coat * deep * (uFill * .48 + uBeam * open * (.42 + .6 * abs(facing) + .8 * packet(5., dot(v, uLamp))));
      float dusk = smoothstep(.75, .25, uFill);
      if (dusk > 0.) light += coat * deep * (8. * dusk * shed(vPos, n) + 1.6 * torch(vPos, -v));
      gl_FragColor = vec4(encode(mix(vHaze.rgb, light, vHaze.a)) + dither(gl_FragCoord.xy), clamp(there, 0., 1.));
    }`,
});

// Their shadows: each point, moved along the beam until it meets the land.
export const darkness = (own) => new ShaderMaterial({
  side: DoubleSide, uniforms: { ...shared, ...own }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4,
  vertexShader: /* glsl */ `
    ${psiGLSL}${land.glsl}
    ${bendGLSL}
    varying vec3 vPos, vNormal;
    varying float vDark, vSunlit;
    void main() {
      float kind = floor(abs(grid.y) + .5), broad = abs(grid.z) * (kind > 2.5 && kind < 3.5 ? .6 : 1.);
      vec3 along, at = root.xyz + bend(grid.x, kind, along);
      vec2 way = uLamp.xz / max(uLamp.y, .1);
      vec4 ground = vec4(root.y, 0., 0., 0.);
      vec2 q = at.xz;
      for (int i = 0; i < 2; i++) {
        q = at.xz - way * max(0., at.y - ground.x);
        ground = land(q, vec2(0.), vec2(0.));
      }
      float far = length(at.xz - q), wide = broad + .0022 * far;
      vDark = .9 / (1. + .7 * far) * smoothstep(13., 9., length(root.xyz - uEye));
      if (kind > 3.5 && kind < 4.5) wide *= uBlooms[carries()].x;
      vec2 across = normalize(vec2(-way.y, way.x) + .4 * vec2(-along.z, along.x));
      vNormal = normalize(vec3(-ground.y, 1., -ground.z));
      vSunlit = own.z;
      q += (kind > 3.5 && kind < 4.5 ? wide * sign(grid.z) : 0.) * vec2(across.y, -across.x) * uPsi;
      vPos = vec3(q.x, ground.x + .002, q.y) + vec3(across.x, 0., across.y) * sign(grid.y) * wide * uPsi;
      gl_Position = kind > 1.5 && kind < 2.5 && own.y < uHabit.z ? vec4(0., 0., -9., 1.) : projectionMatrix * viewMatrix * vec4(vPos, 1.);
    }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}${lightGLSL}${airGLSL}
    uniform vec3 uEye, uLamp;
    uniform float uBeam;
    ${shedGLSL}${nearGLSL}${grainsGLSL}${pastGLSL}${shadeGLSL}
    varying vec3 vPos, vNormal;
    varying float vDark, vSunlit;
    void main() {
      vec3 n = normalize(vNormal);
      float direct = max(0., dot(n, uLamp)) * vSunlit;   // what would get there without the blade
      if (direct * uBeam > .0005) direct *= past(vPos) * shade(vPos, .02);
      soilNear(vPos.xz, 0.);
      gl_FragColor = vec4(encode(grains(vPos, n, .2 * direct, 1., 0., 0.)), vDark * smoothstep(.0, .08, direct * uBeam));
    }`,
});

/** What is its own about one blade of a part (see `tuft`): which way and how far it leans, how long it is, its phase; and where in the tuft it grows. */
function limb({ many, of = many, foot: far, long: [all, less, more], lean: [least, outer, any] }, part, b) {
  const own = (n) => scatter(b * 3.7 + 21.3 * n + 57 * part), out = Math.sqrt((b + 0.5) / of), way = TAU * ((b * 0.618 + 0.29 * part) % 1);
  return [[way + 1.4 * (own(2) - 0.5), least + outer * out ** 1.5 + any * own(3), (all - less * out) * (1 - more * own(1)), TAU * own(4)], [far * out * Math.cos(way), far * out * Math.sin(way)]];
}

/**
 * Where the tip of such a stalk is just now, m from the root of its tuft: what `bend` comes to in the shader. `yields`: how far that kind gives way to
 * the wind, `wind`: how much of it there is.
 */
export function tip(parts, part, b, { own, tall, gx, gz }, yields, wind, t) {
  const [[a, far, long, phase], [fx, fz]] = limb(parts[part], part, b), c = Math.cos(own), s = Math.sin(own), x = tall * (fx * c - fz * s), z = tall * (fx * s + fz * c);
  const blows = 0.6 * yields * wind, sways = blows + re(0.07 * blows, 5.1 * t + 3 * own + phase);
  const lx = far * Math.cos(a + own) + sways * Math.cos(WIND), lz = far * Math.sin(a + own) + sways * Math.sin(WIND), lean = Math.hypot(lx, lz), less = Math.min(1, 0.92 / lean), up = tall * long;
  return [x + up * lx * less, gx * x + gz * z - 0.04 + up * (1 - 0.61685 * (lean * less) ** 2), z + up * lz * less];
}

/**
 * The shape of a tuft, of what `parts` tells: `many` of each (as if there were many more `of` them); where they grow, as far out as
 * `foot`; how `long` they are: all, how much less so farther out, and how much that differs; how far they `lean`, by the same
 * three; and the `pieces` of one: of which kind, and how broad at each s of the way up, m.
 */
export function tuft(parts) {
  const grid = [], blade = [], foot = [], index = [];
  parts.forEach((spec, part) => {
    const { many, pieces } = spec;
    for (let b = 0; b < many; b++) {
      const [one, at] = limb(spec, part, b), [, , long] = one;
      for (const [kind, shape] of pieces) shape.forEach(([s, wide], k) => {
        for (const side of [-1, 1]) {
          const n = grid.length / 3;
          grid.push(s, side * KINDS[kind], kind === 'leaf' ? wide * long : wide);
          blade.push(...one);
          foot.push(...at);
          if (k < shape.length - 1 && side < 0) index.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
        }
      });
    }
  });
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('grid', new BufferAttribute(new Float32Array(grid), 3));
  geometry.setAttribute('blade', new BufferAttribute(new Float32Array(blade), 4));
  geometry.setAttribute('foot', new BufferAttribute(new Float32Array(foot), 2));
  geometry.setIndex(index);
  return geometry;
}
