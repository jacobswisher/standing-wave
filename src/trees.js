import {
  BufferAttribute, DoubleSide, InstancedBufferGeometry, Mesh, ShaderMaterial,
} from 'three';
import { bodyGLSL } from './body.js';
import { SPACING, treeAt } from './forest.js';
import { im, psiGLSL, re, TAU, vacuum } from './psi.js';
import { emission, lightGLSL, SHADOWS } from './light.js';
import { airGLSL, hazeGLSL } from './sky.js';
import { makeSlots, send } from './slots.js';
import { land, mirrorGLSL, shared, view } from './world.js';

// A tree is an atom on a string. The crown is a hydrogen electron in two states at once,
//     ψ = cos β · Y₁ + sin β · Y₂ e^{−iΔEt},
// drawn as the surface r = |ψ(θ, φ)|. Because the two states run at different energies the
// crown never settles. The stem is a string, fixed at the root, free at the tip.

const REACH = 7;                 // lattice sites looked up each way
const CLOSE = 10, MOST = 160;    // trees drawn in detail; all others
const HORIZON = 215;             // no site nearer than this is ever missed
const SHADY = 95;                // m, no farther are shadows cast

// An electron that falls to the second level gives off light of these wavelengths, from the third,
// the fourth and the fifth.
const BALMER = [3, 4, 5].map((n) => 364.6 * n * n / (n * n - 4)), GLOW = 0.36;

const orbitalGLSL = /* glsl */ `
// Re Y in the direction n. Its wave around the pole, sinᵐθ · e^{imφ}, is the m-th power of n.x + i n.z.
float harmonic(float m, float q, vec3 n) {
  vec2 z = vec2(1., 0.);
  for (float k = .5; k < m; k++) z = vec2(z.x * n.x - z.y * n.z, z.x * n.z + z.y * n.x);
  float c = n.y, cc = c * c;
  return z.x * (q < .5 ? 1. : q < 1.5 ? c : q < 2.5 ? (2. * m + 3.) * cc - 1. : c * ((2. * m + 5.) * cc - 3.));
}
// state: m₁, q₁, m₂, q₂. blend: the amplitude of the one, and that of the other, turning.
float orbital(vec3 n, vec4 state, vec3 blend) {
  float other = harmonic(state.z, state.w, n);
  return uPsi * length(vec2(blend.x * harmonic(state.x, state.y, n) + blend.y * other, blend.z * other));
}
`;

const THICK = '(.035 + .07 * packet(1.5, cos(.5 * TAU * up)))'; // a stem, m, so far `up`
const PACK = 0.9, SWAYS = 1.2;     // so much of what is behind the point is used; and m, wider than any wave of a stem is

/** Needs psiGLSL and uLamp. */
export const pastGLSL = /* glsl */ `
${orbitalGLSL}
uniform int uCasters;              // trees whose shadows fall on what you see
uniform vec4 uCaster[${SHADOWS}];  // centre and radius of a crown
uniform vec4 uState[${SHADOWS}];   // its quantum numbers; and behind the points of these, how its stem is bent: see packed()
uniform vec4 uBlend[${SHADOWS}];   // the amplitudes of both; how far it reaches
uniform vec2 uAcross;
${bodyGLSL}
// Share of the light arriving at p that neither you nor a tree stand in the way of.
float past(vec3 p) {
  float open = pastYou(p);
  for (int i = 0; i < uCasters; i++) {
    vec3 centre = uCaster[i].xyz - p;
    float reach = uBlend[i].w;
    if (abs(dot(centre.xz, uAcross)) > reach) continue;
    float along = dot(centre, uLamp), level = dot(uLamp.xz, uLamp.xz);
    vec3 miss = uLamp * along - centre;           // where the beam passes the crown
    float d = max(length(miss), 1e-4);
    if (along > 0. && d < reach) {
      vec3 n = miss / d;
      float edge = uCaster[i].w * orbital(n, floor(uState[i]), uBlend[i].xyz) - d;
      open *= 1. - .8 * clamp(edge / (.04 + .012 * along) + .5, 0., 1.);
    }
    // the stem, bent as in stemGLSL: how far up it, 0 to 1, does the beam pass? Its root is half a metre down
    vec4 bent = (fract(uState[i]) / ${PACK.toFixed(2)} - .5) * ${SWAYS.toFixed(2)};
    vec2 root = centre.xz - bent.xy + bent.zw, stem = centre.xz;
    float up, t;
    for (int n = 0; n < 3; n++) {
      t = dot(stem, uLamp.xz) / level;
      up = clamp((uLamp.y * t + .5) / (centre.y + .5), 0., 1.);
      stem = root + bent.xy * sin(.25 * TAU * up) + bent.zw * sin(.75 * TAU * up);
    }
    float thick = ${THICK}, soft = .004 + .0047 * t; // the sun is no point
    if (t > 0. && uLamp.y * t < centre.y) open *= 1. - .8 * min(1., 4. * thick / (thick + soft)) * smoothstep(thick + soft, thick - soft, abs(dot(stem, uAcross)));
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

/** The two waves of a stem: how far they bend it at most just now, m, each to the north and to the east. */
function waves(own, t) {
  const a = 0.7 * t + own, b = 2.1 * t + 1.7 * own;
  return [re(0.42, a), im(0.252, a), im(0.13, b), re(0.13, b)];
}
/** sway(u, own) of the shader. */
export function sway({ own }, t, u = 1) {
  const [ax, az, bx, bz] = waves(own, t), a = Math.sin(TAU / 4 * u), b = Math.sin(3 * TAU / 4 * u);
  return [a * ax + b * bx, a * az + b * bz];
}

/** The amplitudes of a tree's two states: the second turns against the first. */
const blend = ({ mix: [a, b], beat, own }, t) => [a, b * Math.cos(beat * t + own), -b * Math.sin(beat * t + own)];

export function makeTrees() {
  Object.assign(shared, {
    uCasters: { value: 0 },
    uCaster: { value: new Float32Array(SHADOWS * 4) },
    uState: { value: new Float32Array(SHADOWS * 4) },
    uBlend: { value: new Float32Array(SHADOWS * 4) },
  });
  const common = /* glsl */ `
    ${psiGLSL}${hazeGLSL}${mirrorGLSL}${orbitalGLSL}${stemGLSL}
    uniform vec3 uEye;
    attribute vec2 grid;
    attribute vec3 root, blend, hue;
    attribute vec4 form, state;   // form: radius, rise, own phase
    varying vec3 vPos, vNormal, vHue;
    varying vec4 vHaze;
    varying vec2 vGrid;
    varying float vOwn;
    void place(vec3 at, vec3 normal) {
      vPos = at; vNormal = normal; vGrid = grid; vOwn = form.z; vHue = hue; vHaze = haze(at - uEye, 1.);
      gl_Position = projectionMatrix * viewMatrix * vec4(at.x, mirrored(at.y), at.z, 1.);
    }
    vec3 tip() { return root + vec3(0., form.y * uPsi, 0.) + vec3(sway(1., form.z), 0.).xzy; }`;

  const crownMaterial = new ShaderMaterial({
    side: DoubleSide, uniforms: shared,
    vertexShader: /* glsl */ `
      ${common}
      vec3 shell(vec3 n) { return form.x * orbital(n, state, blend) * n; }
      void main() {
        float theta = .5 * TAU * clamp(grid.x, .002, .998), phi = TAU * grid.y;
        vec2 round = vec2(cos(phi), sin(phi));
        vec3 n = vec3(sin(theta) * round, cos(theta)).xzy, down = vec3(n.y * round, -sin(theta)).xzy, along = vec3(-round.y, 0., round.x);
        // the surface there, and a hundredth of a radian on, both ways
        vec3 a = shell(n), b = shell(normalize(n + .01 * down)), c = shell(normalize(n + .01 * length(n.xz) * along));
        place(tip() + a, cross(c - a, b - a));
        vHue *= dot(a, a) / (form.x * form.x + 1e-4);     // |ψ|², as everything that shines
      }`,
    fragmentShader: /* glsl */ `
      ${psiGLSL}${lightGLSL}${airGLSL}
      uniform vec3 uEye, uLamp;
      uniform float uBeam, uTime;
      varying vec3 vPos, vNormal, vHue;
      varying vec4 vHaze;
      varying vec2 vGrid;
      varying float vOwn;
      void main() {
        vec3 v = normalize(vPos - uEye), n = normalize(vNormal);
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
        gl_FragColor = vec4(encode(mix(vHaze.rgb, light, vHaze.a)) + dither(gl_FragCoord.xy), 1.);
      }`,
  });

  const stemMaterial = new ShaderMaterial({
    side: DoubleSide, uniforms: shared,
    vertexShader: /* glsl */ `
      ${common}
      void main() {
        float u = grid.x, a = TAU * grid.y;
        vec2 round = vec2(cos(a), sin(a));
        float up = u, thick = ${THICK};
        vec2 at = sway(u, form.z) + thick * uPsi * round;
        place(root + vec3(at.x, (u * (form.y + .5) - .5) * uPsi, at.y), vec3(round.x, 0., round.y));
      }`,
    fragmentShader: /* glsl */ `
      ${psiGLSL}${lightGLSL}${airGLSL}
      uniform vec3 uLamp;
      uniform float uBeam;
      varying vec3 vPos, vNormal, vHue;
      varying vec4 vHaze;
      varying vec2 vGrid;
      varying float vOwn;
      void main() {
        float lit = max(0., dot(normalize(vNormal), uLamp));
        vec3 light = film(560. - 230. * lit, .7) * (.22 * uFill + .9 * uBeam * lit) + .3 * vHue * vGrid.x * vGrid.x;
        gl_FragColor = vec4(encode(mix(vHaze.rgb, light, vHaze.a)) + dither(gl_FragCoord.xy), 1.);
      }`,
  });

  /** Up to `most` trees whose crowns are drawn as nu × nv patches. */
  function stand(most, nu, nv) {
    const crown = parameters(nu, nv), stem = parameters(20, 7), slots = makeSlots([crown, stem], most, { root: 3, form: 4, state: 4, blend: 3, hue: 3 });
    const meshes = [new Mesh(stem, stemMaterial), new Mesh(crown, crownMaterial)];
    for (const mesh of meshes) mesh.frustumCulled = mesh.matrixAutoUpdate = false;
    return {
      meshes,
      plant(trees, t) {
        trees.forEach((tree, n) => {
          // far trees grow out of the haze as you come closer
          const grown = Math.sin(TAU / 4 * Math.min(1, Math.max(0, (HORIZON - tree.away) / 45))) ** 2;
          slots.root.setXYZ(n, tree.dx, tree.height, tree.dz);
          slots.form.setXYZW(n, tree.radius * grown, tree.rise * grown, tree.own, 0);
          slots.state.setXYZW(n, ...tree.state);
          slots.blend.setXYZ(n, ...blend(tree, t));
          slots.hue.setXYZ(n, ...tree.hue);
        });
        send(slots, trees.length);
        crown.instanceCount = stem.instanceCount = trees.length;
      },
    };
  }
  const close = stand(CLOSE, 56, 72), distant = stand(MOST, 24, 36);

  /** Lists the trees around the observer at (x, z) in `near`, nearest first. */
  function gather(x, z, t) {
    const ci = Math.round(x / SPACING), cj = Math.round(z / SPACING), found = [];
    const lines = BALMER.map((nm) => emission(nm, GLOW)), risen = vacuum.amplitude > 0.9999;
    for (let i = ci - REACH; i <= ci + REACH; i++) for (let j = cj - REACH; j <= cj + REACH; j++) {
      const tree = treeAt(i, j);
      if (!tree) continue;
      tree.dx = tree.x - x;
      tree.dz = tree.z - z;
      tree.away = Math.hypot(tree.dx, tree.dz);
      if (tree.away > HORIZON) continue;
      tree.height = risen ? tree.ground : land.at(tree.dx, tree.dz)[0];
      const bright = 1 + 0.35 * Math.cos(0.7 * tree.beat * t + 2 * tree.own), [a, b, c] = tree.falls;
      for (let n = 0; n < 3; n++) tree.hue[n] = bright * (a * lines[0][n] + b * lines[1][n] + c * lines[2][n]);
      found.push(tree);
    }
    found.sort((a, b) => a.away - b.away);
    for (let n = 0; n < SHADOWS; n++) {
      shared.uCrown.value.set(found[n] ? crownOf(found[n], t) : [0, -1e4, 0, 0], n * 4);
      shared.uShine.value.set(found[n]?.hue ?? [0, 0, 0], n * 3);
    }
    trees.near = found;
  }

  /** The quantum numbers of a crown, and the two waves its stem is bent by, in one: the ground's shader has no room for more. */
  const packed = ({ state, own }, t) => waves(own, t).map((w, n) => state[n] + PACK * (w / SWAYS + 0.5));
  const crownOf = (tree, t) => {
    const [sx, sz] = sway(tree, t), fade = Math.min(1, Math.max(0, (SHADY - tree.away) / 20));
    return [tree.dx + sx, tree.height + tree.rise, tree.dz + sz, tree.radius * fade];
  };

  /** Plants those that you see, and lets those cast shadows whose shadows you see. */
  function look(t) {
    const seen = view(), inside = trees.near.map(({ dx, dz, reach, height, rise }) => seen(dx, dz, reach + 1, 0, height + rise)); // or in the water
    close.plant(trees.near.filter((_, n) => n < CLOSE && inside[n]), t);
    distant.plant(trees.near.filter((_, n) => n >= CLOSE && inside[n]).slice(0, MOST), t);

    const [lx, ly, lz] = shared.uLamp.value;
    let count = 0;
    for (const tree of trees.near) {
      if (tree.away > SHADY || count === SHADOWS) break;
      // look along its shadow, in lengthening steps
      const { dx, dz, radius, reach, rise } = tree, long = (rise + 2 * reach) / Math.max(0.02, ly);
      for (let s = 0, next; s < long; s = next) {
        next = 1.4 * s + 6;
        if (!seen(dx - lx * (s + next) / 2, dz - lz * (s + next) / 2, reach + (next - s) / 2)) continue;
        const crown = crownOf(tree, t);
        shared.uCaster.value.set(crown, count * 4);
        shared.uState.value.set(packed(tree, t), count * 4);
        shared.uBlend.value.set([...blend(tree, t), reach * crown[3] / radius], count++ * 4);
        break;
      }
    }
    shared.uCasters.value = count;
  }

  const trees = { meshes: [...close.meshes, ...distant.meshes], near: [], gather, look };
  return trees;
}
