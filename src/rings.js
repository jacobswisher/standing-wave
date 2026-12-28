import {
  BufferAttribute, CustomBlending, DoubleSide, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedBufferGeometry,
  Mesh, OneFactor, ShaderMaterial, SrcAlphaFactor,
} from 'three';
import { lightGLSL } from './light.js';
import { psiGLSL } from './psi.js';
import { airGLSL, hazeGLSL } from './sky.js';
import { foam, late, water } from './water.js';
import { land, shared, view } from './world.js';

// Where something has touched the water. Out of the heap it leaves come waves of every length, the long ones ahead of
// the short, since those run faster. t seconds later, r metres away, those are there whose wave number is g t² / 4 r²
// (Cauchy and Poisson, 1815). That is what is drawn here, over the water, as a change in what it mirrors. And for a
// moment, drops in the air.

const MANY = 28, LIFE = 6;        // that are drawn; s
const HUMP = 0.11;                // m, how wide the heap is that it leaves
const FASTEST = 0.76;             // m/s, of waves that are worth drawing
const CELLS = 12, DROPS = 7;      // of the sheet that they lie on; drops of a splash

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
// How high the water stands there, and how deep it is.
vec2 level(vec2 p) {
  vec2 dx = vec2(.02, 0.), dy = dx.yx;
  float still = uTide - land(p, dx, dy).x, high = 0.;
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
      float white = min(1., 1.3 * vRing.y) * exp(-1.9 * t) * packet(1., 1. - 60. * r * r / (1. + 7. * t)), dusk = smoothstep(.75, .25, uFill);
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
    ${levelGLSL}
    varying vec2 vAt;
    varying vec4 vHaze;
    varying vec3 vRing;
    void main() {
      vec2 off = ring.xy - uEye.xz, aside = vec2(-off.y, off.x) / (length(off) + 1e-3);
      vAt = corner * vec2(.34, .5) * (.4 + .6 * ring.w);
      vRing = vec3(ring.zw, 1.);
      vec3 p = vec3(ring.xy + aside * vAt.x, 0.).xzy;
      p.y = level(ring.xy).x + vAt.y;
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
      for (int i = 0; i < ${DROPS}; i++) {   // each on its own arc
        float n = float(i), up = strong * (1.55 + .75 * cos(2.4 * n + 9. * vRing.y)), out_ = strong * .62 * cos(1.9 * n + 1.);
        vec2 at = vec2(out_ * t + .04 * out_, up * t - 4.9 * t * t), d = vAt - at, go = vec2(out_, up - 9.8 * t);
        float size = .011 + .006 * cos(3.7 * n), long_ = size * (1. + .5 * length(go)), wide = max(size, .6 * fine);
        go = normalize(go + 1e-4);
        float along = dot(d, go) / max(long_, .6 * fine), aside = dot(d, vec2(-go.y, go.x)) / wide;
        cover += size / wide * packet(1., 1. - .7 * (along * along + aside * aside));
      }
      cover = min(1., cover) * step(0., vAt.y) * smoothstep(.62, .3, t / strong);
      if (cover < .01) discard;
      vec3 light = film(300., .4) * (.62 * uFill + .9 * uBeam) + smoothstep(.75, .25, uFill) * 1.5 * uSparkle;
      gl_FragColor = vec4(encode(mix(vHaze.rgb, light, vHaze.a)) * cover, 1. - cover);
    }`,
});

export function makeRings() {
  const slot = new InstancedBufferAttribute(new Float32Array(4 * MANY), 4).setUsage(DynamicDrawUsage), mesh = new Group();
  const [flat, high] = [[rings, CELLS, -1, 1.4], [spray, 1, 0, 1.6]].map(([material, cells, low, order]) => {
    const geometry = sheet(cells, low), one = new Mesh(geometry, material);
    geometry.setAttribute('ring', slot);
    geometry.instanceCount = 0;
    one.frustumCulled = false;
    one.renderOrder = order;       // on the ground, before and after the fish
    mesh.add(one);
    return one;
  });
  const all = [];

  return {
    mesh,
    all,                           // newest first: [{ x, z, at, force }]
    /** Something falls into the water at a place in the world, and drops fly. */
    touch(x, z, at, force) {
      all.unshift({ x, z, at, force });
      all.length = Math.min(all.length, MANY);
    },
    /** `others`: what has stirred it without a splash. */
    step(you, others, t) {
      const seen = view();
      let count = 0, splashes = 0;
      for (const list of [all, others]) for (const { x, z, at, force } of list) {
        const age = t - at, dx = x - you.x, dz = z - you.z;
        if (age < 0 || age > LIFE || count === MANY || !seen(dx, dz, FASTEST * age + 0.5)) continue;
        slot.setXYZW(count++, dx, dz, age, force);
        if (list === all && age < 0.7) splashes = count;
      }
      if (count) slot.needsUpdate = true;
      flat.geometry.instanceCount = count;
      flat.visible = count > 0;
      high.geometry.instanceCount = splashes;
      high.visible = splashes > 0;
    },
  };
}
