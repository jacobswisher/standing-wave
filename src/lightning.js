import { BufferAttribute, BufferGeometry, CustomBlending, DoubleSide, DynamicDrawUsage, Mesh, OneFactor, OneMinusSrcColorFactor, ShaderMaterial } from 'three';
import { emission, lightGLSL } from './light.js';
import { psiGLSL, re, TAU } from './psi.js';
import { clouds, hazeGLSL, rows } from './sky.js';
import { squall } from './squall.js';
import { calm } from './walker.js';
import { shared } from './world.js';

// How a lightning looks (where its channel runs is told in squall.js): a line a few pixels wide that is a packet across,
// a wider and fainter one about it, where rain scatters its light, and the cloud, which is lit from within. The land gets a
// little of that, too. Water mirrors it: see `uStorm` in ground.js.
//
// It flares up once, and most often a second time through the same channel, when its branches stay dark. That is all: nothing
// here ever flickers, and it never comes near. Whoever wants less motion gets one slow glow.

const MOST = 1000;                 // corners of a line's middle, at most
const WIDE = [1.7, 0.0026], HALO = 85; // half as wide, pixels, but at least so many radians; and its halo, m
const CLOUD = [1160, 1460];        // m, how high up it fades into the cloud
const AROUND = 1.35, HIGH = 1.35;  // radians, how much of the sky is lit up, to either side and upwards
const PANES = [28, 14];
const LINES = [[656.3, 0.8], [568, 0.5], [500.1, 1], [463, 0.8], [427.8, 0.9]]; // nm and share, of hydrogen and nitrogen
const FAR = 3600;                  // m, from where it is as bright as here told
const SHED = [0.05, 0.13];         // how much light falls on the land, by night and by day
const SOFT = 0.42;                 // how much brighter the cloud becomes at night than by day: your eyes are wide open then

const blend = { transparent: true, depthWrite: false, side: DoubleSide, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcColorFactor }; // light on light, as in aurora.js
const swell = (x, a, b) => Math.sin(TAU / 4 * Math.min(1, Math.max(0, (x - a) / (b - a)))) ** 2;
const flare = (since, fades) => (since < 0 ? 0 : swell(since, -0.01, 0.045) * Math.exp(-since / fades));

/** How bright it is so many seconds after it began: the first time, and all in all. */
function burning({ since, again }) {
  if (calm) return [0, 0.55 * swell(since, 0, 0.7) * (1 - swell(since, 0.8, 2.6))];
  const once = flare(since, 0.17);
  return [once, Math.max(once, again ? 0.8 * flare(since - again, 0.32) : 0)];
}

export function makeLightning() {
  const uniforms = {
    ...shared,
    uBurn: { value: [0, 0] }, uCloud: { value: 1 }, uGlow: { value: [0, 0, 0] }, uToward: { value: 0 },
    uLit: { value: new Float32Array(9) }, uLitWide: { value: [1, 1, 1] },
  };

  // ------------------------------------------------ the lines
  const lines = new BufferGeometry(), index = new Uint16Array(6 * MOST), values = {};
  for (const [name, size] of [['position', 3], ['aside', 3], ['how', 4]]) {
    values[name] = new Float32Array(2 * MOST * size);
    lines.setAttribute(name, new BufferAttribute(values[name], size).setUsage(DynamicDrawUsage));
  }
  lines.setIndex(new BufferAttribute(index, 1).setUsage(DynamicDrawUsage));
  const bolt = new Mesh(lines, new ShaderMaterial({
    ...blend, uniforms,
    vertexShader: /* glsl */ `
      ${psiGLSL}${hazeGLSL}
      uniform vec3 uEye;
      uniform vec2 uBurn;
      uniform float uMirror, uPixel;
      attribute vec3 aside;      // square to the line and to how you look at it
      attribute vec4 how;        // side; how wide, or below 0: half as wide, radians, for a halo; how bright; 1: only at first
      varying vec3 vLine;        // side; how bright; whether it is a halo
      varying vec3 vAir;
      void main() {
        float wide = how.y > 0. ? how.y * max(${WIDE[1]}, ${WIDE[0]} * uPixel * (uMirror < 0. ? 2. : 1.)) : -how.y;
        vec3 d = normalize(position + aside * how.x * wide);
        vLine = vec3(how.x, uPsi * uPsi * how.z * mix(uBurn.y, uBurn.x, how.w) * (1. - exp(-14. * max(0., d.y))), step(how.y, 0.)); // (low down there is more rain before it)
        vAir = uMirror < 0. ? vec3(0.) : air(d);
        d.y *= uMirror;
        gl_Position = projectionMatrix * viewMatrix * vec4(uEye + 2500. * d, 1.);
      }`,
    fragmentShader: /* glsl */ `
      ${psiGLSL}${lightGLSL}
      uniform vec3 uGlow;
      varying vec3 vLine;
      varying vec3 vAir;
      void main() {
        float over = psi(1., 3.14159 * vLine.x).x / max(uPsi, 1e-3);
        vec3 light = vLine.z > .5 ? .5 * uGlow * packet(1.7, over) * smoothstep(1., .7, abs(vLine.x))
          : 9. * film(300., .3) * packet(5., over) + 2.2 * uGlow * packet(1.5, over) * smoothstep(1., .6, abs(vLine.x));
        vec3 air = encode(vAir);
        gl_FragColor = vec4((encode(vAir + vLine.y * light) - air) / (1. - air), 0.);
      }`,
  }));

  /** Puts a lightning where it is. */
  function draw({ ways, lit, far, strikes }) {
    let at = 0, many = 0;
    const near = Math.min(1.25, (FAR / far) ** 0.6);
    /** One line through some points, so wide, and so bright at each. */
    function line(points, wide, bright, first) {
      if (at + points.length > MOST) return;
      points.forEach((p, n) => {
        const a = points[Math.max(0, n - 1)], b = points[Math.min(points.length - 1, n + 1)], t = b.map((v, i) => v - a[i]);
        const d = p.map((v) => v / Math.hypot(...p)), s = [d[1] * t[2] - d[2] * t[1], d[2] * t[0] - d[0] * t[2], d[0] * t[1] - d[1] * t[0]], size = Math.hypot(...s) || 1, much = near * bright(n / (points.length - 1), p[1]);
        for (const side of [-1, 1]) {
          const k = 2 * (at + n) + (side > 0 ? 1 : 0);
          values.position.set(d, 3 * k);
          values.aside.set(s.map((v) => v / size), 3 * k);
          values.how.set([side, wide, much, first], 4 * k);
        }
        if (n) { const k = 2 * (at + n); index.set([k - 2, k - 1, k, k - 1, k + 1, k], many); many += 6; }
      });
      at += points.length;
    }
    ways.forEach(({ points, bright, first }, w) => {
      const own = 2.1 * w + points[0][0];
      // it fades into the cloud, and a branch towards its end; and what crawls is seen here and there only
      const seen = (s, y) => (strikes ? 1 - swell(y, ...CLOUD) : swell(0.4 + re(0.55, 2.4 * TAU * s + own) + re(0.4, 5.3 * TAU * s + 2 * own), 0, 0.9) * swell(s, 0, 0.08)) * (first ? 1 - 0.85 * swell(s, 0.3, 1) : 1);
      if (bright > 0.45) {
        const every = 6, soft = Array.from({ length: Math.floor((points.length - 1) / every) + 1 }, (_, n) => {
          const some = points.slice(Math.max(0, every * n - 4), every * n + 5);
          return some[0].map((_, i) => some.reduce((sum, p) => sum + p[i], 0) / some.length);
        });
        line(soft, -HALO / far, (s, y) => bright * seen(s, y), +first);
      }
      line(points, 0.5 + 0.5 * Math.min(1, 1.3 * bright), (s, y) => bright * seen(s, y), +first);
    });
    lines.setDrawRange(0, many);
    for (const name in values) lines.attributes[name].needsUpdate = true;
    lines.index.needsUpdate = true;
    lit.forEach(([x, z, bright, wide], n) => {
      uniforms.uLit.value.set([x / 1000, z / 1000, near * bright], 3 * n);
      uniforms.uLitWide.value[n] = wide / 1000;
    });
  }

  // ------------------------------------------------ the cloud
  const grid = [], panes = [], [along, up] = PANES;
  for (let i = 0; i <= along; i++) for (let j = 0; j <= up; j++) {
    const at = grid.length / 3;
    grid.push(2 * i / along - 1, j / up, 0);
    if (i < along && j < up) panes.push(at, at + up + 1, at + 1, at + up + 1, at + up + 2, at + 1);
  }
  const dome = new BufferGeometry();
  dome.setAttribute('position', new BufferAttribute(new Float32Array(grid), 3));
  dome.setIndex(panes);
  const cloud = new Mesh(dome, new ShaderMaterial({
    ...blend, uniforms,
    vertexShader: /* glsl */ `
      ${psiGLSL}${hazeGLSL}
      uniform vec3 uEye, uLit[3];     // where it is lit, km, and how brightly
      uniform vec3 uLitWide;
      uniform vec2 uBurn;
      uniform float uMirror, uToward, uCloud;
      varying vec4 vLit;              // where you look, and how bright it is there
      varying vec3 vAir;
      void main() {
        float a = uToward + ${AROUND.toFixed(2)} * position.x, high = ${HIGH.toFixed(2)} * position.y * mix(.55, 1., position.y);
        vec3 d = vec3(cos(high) * cos(a), sin(high), cos(high) * sin(a));
        vec2 over = 1.3 * d.xz / max(.035, d.y); // where you look through its base
        float light = 0.;
        for (int i = 0; i < 3; i++) {
          vec2 off = (over - uLit[i].xy) / uLitWide[i];
          light += uLit[i].z / (1. + dot(off, off)) / (1. + .25 * dot(off, off)); // it is scattered on and on
        }
        light *= smoothstep(1., .55, abs(position.x)) * smoothstep(1., .7, position.y) * (1. - packet(90., sqrt(1. - d.y * d.y)) * .7);
        vLit = vec4(d, uPsi * uPsi * uBurn.y * uCloud * light);
        vAir = uMirror < 0. ? vec3(0.) : air(d);
        gl_Position = projectionMatrix * viewMatrix * vec4(uEye + 2500. * vec3(d.x, d.y * uMirror, d.z), 1.);
      }`,
    fragmentShader: /* glsl */ `
      ${psiGLSL}${lightGLSL}${clouds.glsl}${rows.glsl}
      uniform vec3 uGlow;
      uniform float uPixel;
      varying vec4 vLit;
      varying vec3 vAir;
      void main() {
        // the same clouds as in sky.js: where they are thick, less gets through
        vec3 d = normalize(vLit.xyz);
        vec2 q = d.xz / (max(d.y, 0.) + .06);
        float gap = uPixel * (1. + dot(q, q)), cover = clouds(q, vec2(gap, 0.), vec2(0., gap)).x;
        float comb = rows(q + vec2(.36, .93) * cover * .16, vec2(gap, 0.), vec2(0., gap)).x;
        float light = vLit.w * exp(-.55 * cover - .5 * comb);
        vec3 air = encode(vAir);
        gl_FragColor = vec4((encode(vAir + light * (.17 * uGlow + .13 * film(300., .4))) - air) / (1. - air), 0.);
      }`,
  }));

  let drawn = null;
  cloud.renderOrder = 1.15;        // over the sky, behind everything else
  bolt.renderOrder = 1.2;
  for (const one of [cloud, bolt]) { one.frustumCulled = false; one.visible = false; }

  return {
    meshes: [cloud, bolt],

    /** After the hours have told how light it is. */
    step() {
      const { flash } = squall;
      if (flash && flash !== drawn) { draw(flash); uniforms.uToward.value = flash.toward; }
      drawn = flash;
      const [once, all] = flash ? burning(flash) : [0, 0], there = all > 0.004;
      bolt.visible = there && !calm;
      cloud.visible = there;
      if (!there) return;
      uniforms.uBurn.value = [once, all];
      uniforms.uGlow.value = LINES.reduce((sum, [nm, share]) => emission(nm, share).map((c, i) => c + sum[i]), [0, 0, 0]);
      const { value: fill } = shared.uFill, [night, day] = SHED, light = Math.min(1, fill);
      uniforms.uCloud.value = SOFT + (1 - SOFT) * light;
      shared.uFill.value = fill + all * Math.min(1, (FAR / flash.far) ** 1.5) * (night + (day - night) * light);
      shared.uStorm.value = [Math.max(1e-6, shared.uStorm.value[0]), shared.uStorm.value[1]]; // so that water shows it
    },
  };
}
