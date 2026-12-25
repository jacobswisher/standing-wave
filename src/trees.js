import {
  BufferAttribute, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry,
  Mesh, ShaderMaterial,
} from 'three';
import { im, psiGLSL, re, scatter, TAU } from './psi.js';
import { emission, lightGLSL, SHADOWS } from './light.js';
import { placesNear } from './places.js';
import { skyGLSL } from './sky.js';
import { land, mirrorGLSL, shared } from './world.js';

// A tree is an atom on a string. The crown is a hydrogen electron in two states at once,
//     ψ = cos β · Y₁ + sin β · Y₂ e^{−iΔEt},
// drawn as the surface r = |ψ(θ, φ)|. Because the two states run at different energies the
// crown never settles. The stem is a string, fixed at the root, free at the tip.

const SPACING = 36, REACH = 7;   // metres between lattice sites; sites looked up each way
const CLOSE = 10, MOST = 160;    // trees drawn in detail; all others
const CLEARING = 15;             // m, around a place worth walking to, where none grows
const HORIZON = 215;             // no site nearer than this is ever missed

/** θ part of a spherical harmonic: sinᵐθ times the polynomial with q = l − m nodes. */
const legendre = (m, q, c) => {
  const s = Math.sqrt(1 - c * c) ** m;
  return s * [1, c, (2 * m + 3) * c * c - 1, c * ((2 * m + 5) * c * c - 3)][q];
};
const peak = (m, q) => {
  let most = 0;
  for (let c = 0; c <= 1; c += 0.005) most = Math.max(most, Math.abs(legendre(m, q, c)));
  return most;
};

// [m₁, q₁, m₂, q₂, β]
const SPECIES = [
  [3, 1, 0, 2, 0.6], [5, 1, 0, 1, 0.5], [2, 2, 2, 0, 0.7], [0, 3, 1, 2, 0.6],
  [4, 0, 0, 2, 0.6], [6, 2, 0, 0, 0.35], [1, 3, 3, 1, 0.8], [3, 2, 0, 3, 0.5],
];

// An electron that falls to the second level gives off light of these wavelengths, from the third,
// the fourth and the fifth. How often it falls from each of them gives a tree its colour.
const BALMER = [3, 4, 5].map((n) => 364.6 * n * n / (n * n - 4)), GLOW = 0.36;
const FALLS = [[1, 0.35, 0.12], [0.06, 1.9, 0.35], [0.4, 0.35, 1], [0.85, 0.15, 0.8]];

const orbitalGLSL = /* glsl */ `
float legendre(float m, float q, float c, float s) {
  float poly = q < .5 ? 1. : q < 1.5 ? c : q < 2.5 ? (2. * m + 3.) * c * c - 1. : c * ((2. * m + 5.) * c * c - 3.);
  return poly * (m < .5 ? 1. : pow(max(s, 1e-5), m));
}
// n: unit direction. state: m₁, q₁, m₂, q₂. blend: amplitudes of both, and ΔE·t.
float orbital(vec3 n, vec4 state, vec3 blend) {
  float s = length(n.xz), phi = atan(n.z, n.x);
  vec2 z = psi(blend.x * legendre(state.x, state.y, n.y, s) * cos(state.x * phi), 0.)
         + psi(blend.y * legendre(state.z, state.w, n.y, s) * cos(state.z * phi), -blend.z);
  return length(z);
}
`;

/** Needs shedGLSL and uLamp. */
export const pastGLSL = /* glsl */ `
${orbitalGLSL}
uniform vec4 uState[${SHADOWS}];   // quantum numbers of a crown
uniform vec3 uBlend[${SHADOWS}];
// Share of the light arriving at p that no tree stands in the way of.
float past(vec3 p) {
  float open = 1.;
  for (int i = 0; i < ${SHADOWS}; i++) {
    vec3 centre = uCrown[i].xyz - p;
    float along = dot(centre, uLamp), size = uCrown[i].w;
    vec3 miss = uLamp * along - centre;           // where the beam passes the crown
    float d = max(length(miss), 1e-4);
    if (along > 0. && d < size) {
      float edge = size * orbital(miss / d, uState[i], uBlend[i]) - d;
      open *= 1. - .8 * clamp(edge / (.04 + .012 * along) + .5, 0., 1.);
    }
    float t = dot(centre.xz, uLamp.xz) / dot(uLamp.xz, uLamp.xz);
    float off = length(centre.xz - t * uLamp.xz) / (.09 + .004 * t);
    if (t > 0. && uLamp.y * t < centre.y) open *= 1. - .8 * packet(1., cos(min(off, 3.14))) * step(off, 3.14) / (1. + .03 * t);
  }
  return open;
}
`;

const stemGLSL = /* glsl */ `
uniform float uTime;
// Sideways displacement at height u (0 root, 1 tip): the string's first two standing waves.
vec2 sway(float u, float own) {
  vec2 a = psi(.42 * sin(.25 * TAU * u), .7 * uTime + own);
  vec2 b = psi(.13 * sin(.75 * TAU * u), 2.1 * uTime + 1.7 * own);
  return vec2(a.x + b.y, .6 * a.y + b.x);
}
`;

function parameters(nu, nv) {
  const grid = [], index = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    grid.push(i / nu, j / nv);
    if (i < nu && j < nv) {
      const a = i * (nv + 1) + j, b = a + nv + 1;
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('grid', new BufferAttribute(new Float32Array(grid), 2));
  geometry.setIndex(index);
  return geometry;
}

const sway = ({ own }, t) => { // sway(1, own) of the shader
  const a = 0.7 * t + own, b = 2.1 * t + 1.7 * own;
  return [re(0.42, a) - im(0.13, b), im(0.252, a) - re(0.13, b)];
};

const sites = new Map();
/** Which tree, if any, grows at lattice site (i, j). */
function site(i, j) {
  const key = i * 1e5 + j;
  if (!sites.has(key)) sites.set(key, grow(i, j));
  return sites.get(key);
}

/** A crystal, shaken by its own waves. */
function grow(i, j) {
  const chance = scatter(i * 7.31 + j * 3.17);
  if (chance < 0.42) return null;
  const x = SPACING * (i + 0.36 * Math.sin(1.93 * i + 2.71 * j) + 0.1 * Math.sin(5.1 * j));
  const z = SPACING * (j + 0.36 * Math.sin(2.39 * i - 1.57 * j + 2) + 0.1 * Math.sin(4.3 * i));
  if (placesNear(x, z, CLEARING).length) return null;
  const pick = scatter(i * 1.7 + j * 9.2 + 5);
  const [m1, q1, m2, q2, beta] = SPECIES[Math.floor(pick * SPECIES.length)];
  const size = scatter(i * 4.4 - j * 2.9);
  const radius = 2.3 + 1.9 * size;
  return {
    x, z, radius, rise: radius + 2.6 + 3.2 * scatter(i + j * 6.1), own: TAU * chance,
    state: [m1, q1, m2, q2],
    blend: [Math.cos(beta) / peak(m1, q1), Math.sin(beta) / peak(m2, q2)],
    beat: 0.5 + 0.5 * size, // ΔE
    pick,
    falls: FALLS[Math.floor(scatter(i * 2.3 + j * 5.7 + 1) * FALLS.length)],
  };
}

export function makeTrees() {
  Object.assign(shared, {
    uState: { value: new Float32Array(SHADOWS * 4) },
    uBlend: { value: new Float32Array(SHADOWS * 3) },
  });
  const common = /* glsl */ `
    ${psiGLSL}${mirrorGLSL}${orbitalGLSL}${stemGLSL}
    attribute vec2 grid;
    attribute vec3 root, blend, hue;
    attribute vec4 form, state;   // form: radius, rise, own phase
    varying vec3 vPos, vNormal, vHue;
    varying vec2 vGrid;
    varying float vOwn;
    void place(vec3 at, vec3 normal) {
      vPos = at; vNormal = normal; vGrid = grid; vOwn = form.z; vHue = hue;
      gl_Position = projectionMatrix * viewMatrix * vec4(at.x, mirrored(at.y), at.z, 1.);
    }
    vec3 tip() { return root + vec3(0., form.y * uPsi, 0.) + vec3(sway(1., form.z), 0.).xzy; }`;

  const crownMaterial = new ShaderMaterial({
    side: DoubleSide, uniforms: shared,
    vertexShader: /* glsl */ `
      ${common}
      vec3 direction(float theta, float phi) {
        return vec3(sin(theta) * cos(phi), cos(theta), sin(theta) * sin(phi));
      }
      vec3 shell(float theta, float phi) {
        vec3 n = direction(theta, phi);
        return form.x * orbital(n, state, blend) * n;
      }
      void main() {
        float theta = .5 * TAU * clamp(grid.x, .002, .998), phi = TAU * grid.y;
        vec3 a = shell(theta, phi);
        vec3 b = shell(theta + .01, phi), c = shell(theta, phi + .01);
        place(tip() + a, cross(c - a, b - a));
        vHue *= dot(a, a) / (form.x * form.x + 1e-4);     // |ψ|², as everything that shines
      }`,
    fragmentShader: /* glsl */ `
      ${psiGLSL}${mirrorGLSL}${lightGLSL}${skyGLSL}
      uniform vec3 uEye, uLamp;
      uniform float uBeam;
      varying vec3 vPos, vNormal, vHue;
      varying vec2 vGrid;
      varying float vOwn;
      void main() {
        if (uMirror < 0. && vPos.y < uTide) discard;
        vec3 ray = vPos - uEye;
        float dist = length(ray);
        vec3 v = ray / dist;
        vec3 n = normalize(vNormal);
        if (dot(n, v) > 0.) n = -n;
        float facing = -dot(v, n);
        // a soap film: its thickness drains downwards and swirls; seen aslant it looks thinner
        float inside = sqrt(1. - (1. - facing * facing) / 1.77);
        float swirl = psi(1., 9. * vGrid.x * TAU / 6. + 2. * sin(TAU * vGrid.y + .3 * uTime) + vOwn).x;
        float nm = (620. + 60. * swirl) * inside * inside + 40.;
        vec3 r = reflect(v, n);
        vec3 light = film(nm, .8) * (.25 * uFill + 1.1 * air(vec3(r.x, abs(r.y), r.z)).g + .8 * uBeam * packet(3., dot(v, uLamp)));
        light += .5 * sunlight(r, .004);
        light += vHue * (.45 + .4 / (facing + .3));        // thin gas: more of it where you look along it
        light = mix(air(normalize(vec3(v.x, max(v.y, .015), v.z))), light, exp(-dist / 330.));
        gl_FragColor = vec4(encode(light) + dither(gl_FragCoord.xy), 1.);
      }`,
  });

  const stemMaterial = new ShaderMaterial({
    side: DoubleSide, uniforms: shared,
    vertexShader: /* glsl */ `
      ${common}
      void main() {
        float u = grid.x, a = TAU * grid.y;
        vec2 round = vec2(cos(a), sin(a));
        float thick = .035 + .07 * packet(1.5, cos(.5 * TAU * u));
        vec2 at = sway(u, form.z) + thick * uPsi * round;
        place(root + vec3(at.x, (u * (form.y + .5) - .5) * uPsi, at.y), vec3(round.x, 0., round.y));
      }`,
    fragmentShader: /* glsl */ `
      ${psiGLSL}${mirrorGLSL}${lightGLSL}${skyGLSL}
      uniform vec3 uEye, uLamp;
      uniform float uBeam;
      varying vec3 vPos, vNormal, vHue;
      varying vec2 vGrid;
      varying float vOwn;
      void main() {
        if (uMirror < 0. && vPos.y < uTide) discard;
        vec3 ray = vPos - uEye;
        float dist = length(ray);
        vec3 v = ray / dist;
        float lit = max(0., dot(normalize(vNormal), uLamp));
        vec3 light = film(560. - 230. * lit, .7) * (.22 * uFill + .9 * uBeam * lit) + .3 * vHue * vGrid.x * vGrid.x;
        light = mix(air(normalize(vec3(v.x, max(v.y, .015), v.z))), light, exp(-dist / 330.));
        gl_FragColor = vec4(encode(light) + dither(gl_FragCoord.xy), 1.);
      }`,
  });

  /** Up to `most` trees whose crowns are drawn as nu × nv patches. */
  function stand(most, nu, nv) {
    const buffers = {}, crown = parameters(nu, nv), stem = parameters(20, 7);
    for (const [name, size] of Object.entries({ root: 3, form: 4, state: 4, blend: 3, hue: 3 })) {
      buffers[name] = new InstancedBufferAttribute(new Float32Array(most * size), size).setUsage(DynamicDrawUsage);
      crown.setAttribute(name, buffers[name]);
      stem.setAttribute(name, buffers[name]);
    }
    const meshes = [new Mesh(stem, stemMaterial), new Mesh(crown, crownMaterial)];
    for (const mesh of meshes) mesh.frustumCulled = false;
    return {
      meshes,
      plant(trees, t) {
        trees.forEach((tree, n) => {
          // far trees grow out of the haze as you come closer
          const grown = Math.sin(TAU / 4 * Math.min(1, Math.max(0, (HORIZON - tree.away) / 45))) ** 2;
          buffers.root.setXYZ(n, tree.dx, tree.height, tree.dz);
          buffers.form.setXYZW(n, tree.radius * grown, tree.rise * grown, tree.own, 0);
          buffers.state.setXYZW(n, ...tree.state);
          buffers.blend.setXYZ(n, ...tree.blend, (tree.beat * t + tree.own) % TAU);
          buffers.hue.setXYZ(n, ...tree.hue);
        });
        for (const buffer of Object.values(buffers)) buffer.needsUpdate = true;
        crown.instanceCount = stem.instanceCount = trees.length;
      },
    };
  }
  const close = stand(CLOSE, 56, 72), distant = stand(MOST, 24, 36);

  /** Lists the trees around the observer at (x, z) in `near`, nearest first, and plants them. */
  function gather(x, z, t) {
    const ci = Math.round(x / SPACING), cj = Math.round(z / SPACING), found = [];
    const lines = BALMER.map((nm) => emission(nm, GLOW));
    for (let i = ci - REACH; i <= ci + REACH; i++) for (let j = cj - REACH; j <= cj + REACH; j++) {
      const tree = site(i, j);
      if (!tree) continue;
      const dx = tree.x - x, dz = tree.z - z, height = land.at(dx, dz)[0];
      const away = Math.hypot(dx, dz);
      if (away > HORIZON || height < -0.9 || height > 6) continue;
      const bright = 1 + 0.35 * Math.cos(0.7 * tree.beat * t + 2 * tree.own);
      const hue = [0, 1, 2].map((c) => bright * tree.falls.reduce((sum, share, k) => sum + share * lines[k][c], 0));
      found.push({ ...tree, dx, dz, height, away, hue });
    }
    found.sort((a, b) => a.away - b.away);
    close.plant(found.slice(0, CLOSE), t);
    distant.plant(found.slice(CLOSE, CLOSE + MOST), t);

    for (let n = 0; n < SHADOWS; n++) {
      const tree = found[n];
      if (!tree) { shared.uCrown.value.set([0, -1e4, 0, 0], n * 4); shared.uShine.value.fill(0, n * 3, n * 3 + 3); continue; }
      const [sx, sz] = sway(tree, t), fade = Math.min(1, Math.max(0, (95 - tree.away) / 20));
      shared.uCrown.value.set([tree.dx + sx, tree.height + tree.rise, tree.dz + sz, tree.radius * fade], n * 4);
      shared.uState.value.set(tree.state, n * 4);
      shared.uShine.value.set(tree.hue, n * 3);
      shared.uBlend.value.set([...tree.blend, (tree.beat * t + tree.own) % TAU], n * 3);
    }
    trees.near = found;
  }

  const trees = { meshes: [...close.meshes, ...distant.meshes], near: [], gather };
  return trees;
}
