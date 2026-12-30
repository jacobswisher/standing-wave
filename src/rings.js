import {
  BufferAttribute, CustomBlending, DoubleSide, Group, InstancedBufferGeometry, Mesh, OneFactor, ShaderMaterial, SrcAlphaFactor,
} from 'three';
import { lightGLSL } from './light.js';
import { dimsGLSL, heapsGLSL } from './heaps.js';
import { exposed, rests } from './isle.js';
import { psiGLSL, scatter } from './psi.js';
import { airGLSL, hazeGLSL } from './sky.js';
import { makeSlots, send } from './slots.js';
import { foam, late, water } from './water.js';
import { land, shared, view } from './world.js';

// Where something has touched the water. Out of the heap it leaves come waves of every length, the long ones ahead of
// the short, since those run faster. t seconds later, r metres away, those are there whose wave number is g t² / 4 r²
// (Cauchy and Poisson, 1815). That is what is drawn here, over the water, as a change in what it mirrors. And for a
// moment, drops in the air.

const MANY = 28, LIFE = 6;        // that are drawn; s
const LIGHT = 0.2, STEPS = 12;    // how strong it has to be for drops to fly, and foam to show; how many weaker ones there are at a time
const HUMP = 0.11;                // m, how wide the heap is that it leaves
const FASTEST = 0.76;             // m/s, of waves that are worth drawing
const CELLS = 12, DROPS = 7;      // of the sheet that they lie on; drops of a splash
const LOOKS = 300, FAR = 44, SPRAY = 56; // places a second at which breakers are looked for; m; splashes of theirs at a time

function sheet(cells, low) {
  const geometry = new InstancedBufferGeometry(), corners = [], index = [];
  for (let i = 0; i <= cells; i++) for (let j = 0; j <= cells; j++) {
    corners.push(2 * i / cells - 1, low + (1 - low) * j / cells);
    const n = i * (cells + 1) + j;
    if (i < cells && j < cells) index.push(n, n + 1, n + cells + 1, n + 1, n + cells + 2, n + cells + 1);
  }
  geometry.setAttribute('corner', new BufferAttribute(new Float32Array(corners), 2));
  geometry.setIndex(index);
  return geometry;
}

// It adds light, and lets through a share of what is behind.
const over = { side: DoubleSide, uniforms: shared, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: SrcAlphaFactor };
const levelGLSL = /* glsl */ `
${psiGLSL}${hazeGLSL}${land.glsl}${late.glsl}${water.glsl}
uniform vec3 uEye;
uniform float uTide;
attribute vec2 corner;
attribute vec4 ring;      // where, from you; its age, s; how strong
attribute float brim;     // how high a pond stands there, m; far below the tide if there is none
// How high the water stands there, and how deep it is.
vec2 level(vec2 p) {
  vec2 dx = vec2(.02, 0.), dy = dx.yx;
  float ground = land(p, dx, dy).x, still = uTide - ground, high = 0.;
  if (brim > uTide) return vec2(brim, brim - ground); // no swell gets there
  SEAWARD(vec2(0., 1.), rolls)
  if (still > -2. * RUN) high = surf(still, late(p, dx, dy).x, .02).x + (still > 0. ? sea(p, dx, dy).x * settled(still) : 0.);
  return vec2(uTide + high, still + high);
}
// A little nearer than it is, so that no wave hides what lies on it.
vec4 before(vec3 p) {
  vec4 near = projectionMatrix * viewMatrix * vec4(mix(p, uEye, .05), 1.), at = projectionMatrix * viewMatrix * vec4(p, 1.);
  return vec4(at.xy, near.z / near.w * at.w, at.w);
}
`;

const rings = new ShaderMaterial({
  ...over,
  vertexShader: /* glsl */ `
    ${levelGLSL}
    varying vec3 vPos, vRing;
    varying vec2 vOff;
    varying vec4 vHaze;
    void main() {
      vOff = corner * (.35 + ${FASTEST} * ring.z);
      vec2 p = ring.xy + vOff, high = level(p);
      vPos = vec3(p.x, high.x, p.y);
      vRing = vec3(ring.zw, high.y);
      vHaze = haze(vPos - uEye, 1.);
      gl_Position = before(vPos);
    }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}${lightGLSL}${airGLSL}${foam.glsl}
    uniform vec3 uEye, uSparkle;
    uniform float uBeam;
    varying vec3 vPos, vRing;
    varying vec2 vOff;
    varying vec4 vHaze;
    // What you see of the water where it faces n.
    vec3 glance(vec3 v, vec3 n) {
      vec3 r = reflect(v, n);
      r = normalize(vec3(r.x, abs(r.y) + .004, r.z));
      return mix(film(640., .6) * .2 * uFill, air(r) + sunlight(r, .0012), fresnel(dot(v, n), 1.33));
    }
    void main() {
      if (vRing.z < .004) discard;
      float r = length(vOff) + 1e-3, t = vRing.x, k = 2.4525 * t * t / (r * r), old = 1. - t / ${LIFE.toFixed(1)};
      vec2 way = vOff / r, gap = k * vec2(dot(way, dFdx(vOff)), dot(way, dFdy(vOff)));
      float share = k * k * ${(HUMP * HUMP).toFixed(4)} * exp(-k * k * ${(HUMP * HUMP / 4).toFixed(6)}); // of the waves that are there by now
      float high = vRing.y * .1 * share / (r + .12) * smoothstep(0., .4, old) * smoothstep(.004, .05, vRing.z);
      // waves finer than the pixels are not seen one by one, but as rough water
      float seen = exp(-.25 * dot(gap, gap)), slope = high * seen * psi(1., k * r).y / max(uPsi, 1e-4), rough = .7 * high * sqrt(1. - seen * seen);
      vec3 v = normalize(vPos - uEye), was = encode(mix(vHaze.rgb, glance(v, vec3(0., 1., 0.)), vHaze.a));
      vec3 light = .5 * (glance(v, normalize(vec3(-(slope + rough) * way.x, 1., -(slope + rough) * way.y)))
                       + glance(v, normalize(vec3(-(slope - rough) * way.x, 1., -(slope - rough) * way.y))));
      // where it fell there is foam for a moment, and by night all that is stirred lights up
      float white = min(1., 1.3 * vRing.y) * smoothstep(${LIGHT.toFixed(2)}, .4, vRing.y) * exp(-1.9 * t) * packet(1., 1. - 60. * r * r / (1. + 7. * t)), dusk = smoothstep(.75, .25, uFill);
      if (white > .02) white = foam(vPos.xz, white, length(dFdx(vOff)) + length(dFdy(vOff))).x;
      light = mix(light, film(300., .46) * (.5 * uFill + .85 * uBeam), white);
      light += dusk * uSparkle * (1.6 * white + 5. * high * (.6 + .4 * psi(1., k * r).x));
      vec3 now = encode(mix(vHaze.rgb, light, vHaze.a));
      float less = min(1., (dot(now, vec3(1.)) + .003) / (dot(was, vec3(1.)) + .003));   // it changes what is there by as much
      gl_FragColor = vec4(max(vec3(0.), now - was * less), less);
    }`,
});

const spray = new ShaderMaterial({
  ...over,
  vertexShader: /* glsl */ `
    ${levelGLSL}${heapsGLSL}
    uniform vec3 uLamp;
    ${dimsGLSL}
    varying vec2 vAt;
    varying vec4 vHaze;
    varying vec3 vRing;
    void main() {
      vec2 off = ring.xy - uEye.xz, aside = vec2(-off.y, off.x) / (length(off) + 1e-3);
      vAt = corner * vec2(.34, .5) * (.4 + .6 * ring.w);
      vec3 p = vec3(ring.xy + aside * vAt.x, 0.).xzy;
      p.y = level(ring.xy).x + vAt.y;
      vRing = vec3(ring.zw, dims(p));
      vHaze = haze(p - uEye, 1.);
      gl_Position = before(p);
    }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}${lightGLSL}
    uniform vec3 uSparkle;
    uniform float uBeam, uFill;
    varying vec2 vAt;
    varying vec4 vHaze;
    varying vec3 vRing;
    void main() {
      float t = vRing.x, strong = .4 + .6 * vRing.y, fine = length(fwidth(vAt)), cover = 0.;
      // what breakers throw up is finer, and most of it mist
      vec2 rim = vAt / (strong * vec2(.34, .5));
      float falls = smoothstep(1.4, 1.6, vRing.y), puff = .1 + .3 * t, mist = .34 * falls * smoothstep(0., .16, t) / (1. + 2. * t) * smoothstep(1., .6, abs(rim.x)) * smoothstep(1., .7, rim.y);
      for (int i = 0; i < ${DROPS}; i++) {   // each on its own arc
        float n = float(i), up = strong * (1.55 + .75 * cos(2.4 * n + 9. * vRing.y)), out_ = strong * (.62 - .2 * falls) * cos(1.9 * n + 1.);
        vec2 at = vec2(out_ * t + .04 * out_ + .3 * falls * cos(2.7 * n + 5. * vRing.y), up * t - 4.9 * t * t), d = vAt - at, go = vec2(out_, up - 9.8 * t);
        cover += mist * packet(1., 1. - dot(d, d) / (puff * puff));
        float size = (.011 + .006 * cos(3.7 * n)) * (1. - .55 * falls), long_ = size * (1. + (.5 - .3 * falls) * length(go)), wide = max(size, .6 * fine);
        go = normalize(go + 1e-4);
        float along = dot(d, go) / max(long_, .6 * fine), aside = dot(d, vec2(-go.y, go.x)) / wide;
        cover += size / wide * packet(1., 1. - .7 * (along * along + aside * aside));
      }
      cover = min(1., cover) * step(0., vAt.y) * smoothstep(.62, .3, t / strong);
      if (cover < .01) discard;
      vec3 light = film(280., .48) * (.62 * uFill + uBeam * vRing.z) + smoothstep(.75, .25, uFill) * 1.5 * uSparkle;
      gl_FragColor = vec4(encode(mix(vHaze.rgb, light, vHaze.a)) * cover, 1. - cover);
    }`,
});

export function makeRings() {
  const mesh = new Group();
  const [flat, high] = [[rings, CELLS, -1, 1.4], [spray, 1, 0, 1.6]].map(([material, cells, low, order]) => {
    const geometry = sheet(cells, low), one = new Mesh(geometry, material);
    geometry.instanceCount = 0;
    one.frustumCulled = one.matrixAutoUpdate = false;
    one.renderOrder = order;       // on the ground, before and after the fish
    mesh.add(one);
    return one;
  });
  const slots = makeSlots(flat.geometry, MANY, { ring: 4, brim: 1 }), thrown = makeSlots(high.geometry, MANY + SPRAY, { ring: 4, brim: 1 }), all = [], spume = [];
  let looked = 0, was = 0;

  /** Where one of the great waves has just fallen over, somewhere before your eyes, drops fly. Next to such a place there are likely to be others. */
  function breakers(you, t) {
    const ahead = exposed(you.x - 14 * Math.sin(you.yaw), you.z - 14 * Math.cos(you.yaw)) > 0.1;
    for (let left = ahead ? Math.min(20, LOOKS * (t - was)) : 0; left > 0; left--) {
      const draw = (k) => scatter(0.618 * looked + k), near = looked++ % 3 && spume[Math.floor(draw(0.5) * spume.length)];
      const far = 3 + (FAR - 3) * draw(0.31), way = you.yaw + 1.5 * (draw(0.77) - 0.5);
      const [x, z] = near && t - near.at < 1 ? [near.x + 7 * (draw(0.31) - 0.5), near.z + 7 * (draw(0.77) - 0.5)] : [you.x - far * Math.sin(way), you.z - far * Math.cos(way)];
      if (water.at(x - you.x, z - you.z)[2] < 0.75) continue;
      const [, gx, gz] = land.sand(x - you.x, z - you.z), steep = Math.hypot(gx, gz) + 0.02;
      spume.unshift({ x, z, at: t, force: 1.6 + 1.8 * draw(0.13), along: [3 * gx / steep, 3 * gz / steep] }); // it flies on with the wave
      spume.length = Math.min(spume.length, SPRAY);
    }
    was = t;
  }

  return {
    mesh,
    all,                           // newest first: [{ x, z, at, force, pond }]
    /** Something falls into the water at a place in the world, and drops fly. Or it is only a step, and there are but rings. */
    touch(x, z, at, force) {
      const steps = force < LIGHT ? all.filter((one) => one.force < LIGHT) : [];
      if (steps.length >= STEPS) all.splice(all.indexOf(steps.at(-1)), 1); // they leave room for what is more
      all.unshift({ x, z, at, force, pond: rests(x, z)[0] });
      all.length = Math.min(all.length, MANY);
    },
    /** `others`: what has stirred it without a splash. */
    step(you, others, t) {
      const seen = view();
      let count = 0, splashes = 0;
      breakers(you, t);
      for (const list of [all, others, spume]) for (const { x, z, at, force, along = [0, 0], pond = -9 } of list) {
        const age = t - at, dx = x + age * along[0] - you.x, dz = z + age * along[1] - you.z;
        if (age < 0 || age > LIFE || !seen(dx, dz, FASTEST * age + 0.5)) continue;
        if (list !== spume && count < MANY) { slots.ring.setXYZW(count, dx, dz, age, force); slots.brim.setX(count++, pond); }
        if (list !== others && force >= LIGHT && age < 0.42 + 0.3 * force) { thrown.ring.setXYZW(splashes, dx, dz, age, force); thrown.brim.setX(splashes++, pond); }
      }
      if (count) send(slots, count);
      if (splashes) send(thrown, splashes);
      flat.geometry.instanceCount = count;
      flat.visible = count > 0;
      high.geometry.instanceCount = splashes;
      high.visible = splashes > 0;
    },
  };
}
