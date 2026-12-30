import {
  Camera, DoubleSide, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Mesh, RGFormat, Scene, ShaderMaterial, WebGLRenderTarget,
} from 'three';
import { makeAfar } from './afar.js';
import { bodyGLSL } from './body.js';
import { ALIVE, AT, fell, RINGS, SHOOTS, timber } from './boughs.js';
import { SPACING } from './forest.js';
import { groveAt } from './grove.js';
import { later } from './later.js';
import { BLOWS, dressGLSL, limbGLSL, MIRRORED, shootGLSL, skins, squares, treeGLSL } from './limbs.js';
import { lightGLSL, shedGLSL } from './light.js';
import { im, psiGLSL, re, TAU, vacuum } from './psi.js';
import { airGLSL, hazeGLSL } from './sky.js';
import { makeShoots, shootsGLSL } from './shoots.js';
import { makeSlots, send } from './slots.js';
import { weather } from './weather.js';
import { gusts, land, mirrorGLSL, shared, sunlit, view } from './world.js';

// Pines on the dunes, and bare wood where the sea has come. All of them are drawn from the same few lines (see boughs.js): the
// graphics card bends them in the wind, puts bark around them, and at their ends the pictures of shoots (see shoots.js), each
// turned to whoever looks. Their shadows are drawn as the lamp sees them, all on one map, which is finest where you are.

const HORIZON = 330;             // m, no site nearer than this is ever missed
const REACH = Math.ceil(HORIZON / SPACING) + 1; // lattice sites looked up each way
const SHADY = 95;                // m, no farther are shadows cast
const MOST = 170;                // trees at once
const CLOSE = [28, 42], CROWD = 17; // m, up to where you see the tree itself, and beyond which a picture of it: the closer, the more there are than so many within that
const ABOUT = 118;               // m, within which it matters where they are at any moment
const THINS = 150;               // m, from where on others hide one of a wood
// The farther off, the fewer lines and shoots are drawn of a tree, up to how far off, m; what is left of the shoots is larger.
const NEAR = 16, LEAST = 0.13;   // m, up to where all of them are; the share that is left of them in the end
const LIMBS = [
  { far: 30, trunk: [12, 1], boughs: [6, 1], twigs: [3, 1], most: 30 },
  { far: 80, trunk: [7, 3], boughs: [4, 3], twigs: [3, 3], most: 70 },
  { far: HORIZON, trunk: [4, 6], boughs: [3, 6], most: MOST },
];
const kept = (away) => Math.min(1, Math.max(LEAST, (NEAR / Math.max(1, away)) ** 1.1));
const CROWNS = [{ from: 0, far: 30, most: 30 }, { from: 30, far: 62, most: 50 }, { from: 62, far: 110, most: 90 }, { from: 110, far: HORIZON, most: MOST }]
  .map((sort) => ({ ...sort, shoots: Math.ceil(SHOOTS * kept(sort.from)) }));

const MAP = 1024, GRID = 4;      // the map of shadows: pixels each way; m, in such steps its middle goes with you

const canopyGLSL = /* glsl */ `
uniform vec4 uCanopyAt;            // the middle of the map; how many trees cast shadows on it
uniform vec4 uCanopyWide;          // where a pixel is twice as wide as in the middle, m to the right and up; and what makes the map end where it does
uniform vec2 uAcross;
/** Where something is on the map, -1..1, that far from its middle, as the lamp sees it. */
vec2 canopy(vec2 at) { return at / (abs(at) + uCanopyWide.xy) * uCanopyWide.zw; }
`;
/** Needs psiGLSL and uLamp. */
export const pastGLSL = /* glsl */ `
${canopyGLSL}
uniform sampler2D uCanopy;         // how much of each beam the trees stop, and how far behind that middle
${bodyGLSL}
// Share of the light arriving at p that neither you nor a tree stand in the way of.
float past(vec3 p) {
  float open = pastYou(p);
  if (uCanopyAt.w < .5) return open;
  vec3 right = vec3(uAcross, 0.).xzy, d = p - uCanopyAt.xyz;
  vec2 at = vec2(dot(d, right), dot(d, cross(uLamp, right))), q = canopy(at);
  float edge = max(abs(q.x), abs(q.y)), behind = -dot(d, uLamp);
  if (edge > .99) return open;
  vec2 near = textureLod(uCanopy, .5 + .5 * q, 3.).xy;
  if (near.x < .004) return open;
  // sun and moon are discs: the farther a shadow falls, the softer it is
  vec2 fine = uCanopyWide.xy + abs(at);
  fine = uCanopyWide.xy * uCanopyWide.zw / (fine * fine);
  float soft = log2(1. + ${(0.009 * MAP / 2).toFixed(3)} * max(0., behind - near.y / near.x) * min(fine.x, fine.y));
  vec2 s = textureLod(uCanopy, .5 + .5 * q, min(4., soft)).xy;
  return open * (1. - s.x * smoothstep(.02, .2, behind - s.y / max(s.x, .001)) * smoothstep(.99, .9, edge));
}
`;

/** What is written into the map of shadows. */
const CASTS = /* glsl */ `
  ${canopyGLSL}
  varying float vBehind;
  /** How wide a pixel of the map is there, m. */
  float grain(vec3 at) { vec2 far = 1. + length(at - uCanopyAt.xyz) / uCanopyWide.xy; return ${(2 / MAP).toFixed(7)} * max(uCanopyWide.x * far.x * far.x / uCanopyWide.z, uCanopyWide.y * far.y * far.y / uCanopyWide.w); }
  void shadow(vec3 at) {
    vec3 right = vec3(uAcross, 0.).xzy, d = at - uCanopyAt.xyz;
    vBehind = -dot(d, uLamp);
    gl_Position = vec4(canopy(vec2(dot(d, right), dot(d, cross(uLamp, right)))), clamp(vBehind / 200., -1., 1.), 1.);
  }`;

const limbs = new ShaderMaterial({
  uniforms: shared, side: DoubleSide,
  vertexShader: /* glsl */ `
    ${psiGLSL}${hazeGLSL}${mirrorGLSL}${treeGLSL}${limbGLSL}
    varying vec3 vPos, vNormal;
    varying vec4 vHaze, vBark;     // around it, along it, how thick it is, m; how far up the tree
    varying vec3 vLight;           // how much of the lamp's light may get there; and of the sky's; whether it is bare wood
    void main() {
      vec3 n;
      float thick, away = length(root.xyz - uEye);
      vec4 middle = timber(own.x, ${AT.crown.toFixed(1)}), wide = timber(own.x, ${(AT.crown + 1).toFixed(1)});
      vec3 p = bark(.4 * uPixel * away / root.w, n, thick), inside = (p - middle.xyz) / wide.xyz;
      vPos = stands(p);
      vNormal = turned(n);
      float dead = step(${ALIVE.toFixed(1)}, own.x + .5);
      vBark = vec4(TAU * grid.w, (grid.x < ${RINGS.trunk.toFixed(1)} ? p.y : 3.6 * length(p - middle.xyz)) * root.w + own.w, max(thick * root.w, .004), p.y);
      float shade = through(p, inside, wide.xyz), deep = smoothstep(1.5, .3, dot(inside, inside));
      vLight = vec3(mix(state.y, state.z, clamp(p.y, 0., 1.)) * mix(mix(shade, 1., .8 * dead), 1., abs(state.w)), 1. - (.62 - .5 * dead) * deep, dead);
      vHaze = haze(vPos - uEye, vLight.x);
      gl_Position = projectionMatrix * viewMatrix * vec4(vPos.x, mirrored(vPos.y), vPos.z, 1.);
    }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}${lightGLSL}${airGLSL}${mirrorGLSL}
    uniform vec3 uEye, uLamp;
    uniform float uBeam, uPixel, uTide;
    ${shedGLSL}${pastGLSL}
    varying vec3 vPos, vNormal, vLight;
    varying vec4 vHaze, vBark;
    // Waves that run around it and along it: how many of them, radians to a metre, and their phase.
    const vec3 AROUND[8] = vec3[8](vec3(4., 17., .4), vec3(-6., 14., 2.1), vec3(7., -19., 4.4), vec3(-9., 12., 1.3), vec3(3., 27., 5.2), vec3(19., 47., 3.3), vec3(-26., 71., .9), vec3(34., -58., 2.7));
    /** Their sum, and its slope around it and along it, 1/m; without those too fine for a pixel that covers 'foot', m. 'grain': how much they are drawn out along it. */
    float furrows(vec2 at, float r, float grain, vec2 foot, out vec2 slope) {
      float sum = 0.;
      slope = vec2(0.);
      for (int i = 0; i < 8; i++) {
        vec3 k = AROUND[i];
        k.y *= grain;
        vec2 q = vec2(k.x / r, k.y), w = psi((i > 4 ? .28 : 1.) * smoothstep(2., .7, dot(abs(q), foot)), k.x * at.x + k.y * at.y + k.z);
        sum += w.x;
        slope -= w.y * q;
      }
      return sum;
    }
    /** How deep in a furrow a place is: 1 where the sum is 0. Then which way leads out of it, 1/m. 'foot': what a pixel covers, m; no furrow looks narrower. */
    vec3 cut(float sum, vec2 slope, float wide, vec2 foot) {
      float steep = length(slope) + 12., seen = max(wide, dot(abs(slope), foot) / steep) + 1e-6, off = sum / (steep * seen), in_ = wide / seen * exp(-off * off);
      return vec3(in_, 2. * off * in_ / (steep * seen) * slope);
    }
    void main() {
      vec3 v = vPos - uEye, n = normalize(vNormal);
      float away = length(v), dead = vLight.z, up = vBark.w;
      v /= away;
      // bark: plates between furrows, longer than wide; old and grey below, thin and red farther up. Bare wood has cracks along the grain
      float r = vBark.z, pixel = uPixel * away, fine = smoothstep(.016, .004, pixel), old = smoothstep(.45, .1, up), dark = 0., tone = 0.;
      // around it and along it: a place, how far the next pixel is, and how steep it is there
      vec2 q = vec2(vBark.x + dead * .35 * vBark.y, vBark.y), right = dFdx(q) * vec2(r, 1.), up_ = dFdy(q) * vec2(r, 1.), foot = abs(right) + abs(up_), rise = vec2(0.);
      if (fine > 0.) {
        float small = min(1., r / .1 + .25), deep = fine * small * mix(mix(.004, .012, old), .003, dead);
        vec2 slope, finer;
        float sum = furrows(q, r, mix(1., .14, dead), foot, slope), opens = .5 + .5 * psi(1., 5. * q.y + 2. * q.x + 2. * sum).x;
        float wide = mix(mix(.004, .013, old) * (.4 + .6 * opens), .006 * opens * opens, dead) * small;
        vec3 furrow = cut(sum, slope, wide, foot) * smoothstep(.22, .1, foot.x / r);
        dark = furrow.x;
        rise = furrow.yz;
        if (dead < .5) { // the plates are cracked, too
          float other = furrows(2. * q + 1.7, r, 1., 2. * foot, finer);
          vec3 crack = .6 * cut(other, 2. * finer, .4 * wide, foot) * smoothstep(.11, .05, foot.x / r);
          rise = rise * (1. - crack.x) + crack.yz * (1. - dark);
          dark = 1. - (1. - dark) * (1. - crack.x);
          // and layered: they come off in flakes, one below the other
          float flake = 2.5 * sum + 1.5 * other, step_ = .5 + .5 * sin(flake);
          vec2 edge = 2.5 * slope + 3. * finer;
          float clear = smoothstep(1.6, .6, dot(abs(edge), foot));
          rise += clear * (1. - dark) * .0022 * step_ * step_ * step_ / deep * edge;
          tone = clear * (cos(flake) - step_ * step_ * step_);
        } else { // fibres in the wood
          vec2 fibre = vec2(23. * q.x + 1.3 * sum, 51. * q.x - 2.1 * sum + 2. * q.y);
          float clear = smoothstep(1.6, .6, 51. / r * foot.x);
          tone = clear * (psi(.6, fibre.x).x + psi(.4, fibre.y).x);
          rise.x -= clear * .0005 / deep / r * (psi(.6 * 23., fibre.x).y + psi(.4 * 51., fibre.y).y);
        }
        rise *= deep;
        dark *= fine;
        tone *= fine;
      }
      vec3 sx = dFdx(vPos), sy = dFdy(vPos), ax = cross(sy, n), ay = cross(n, sx);
      float det = dot(sx, ax);
      n = normalize(abs(det) * n - sign(det) * (dot(rise, right) * ax + dot(rise, up_) * ay) + 1e-9 * n);
      vec3 coat = dead > .5
        ? film(382. - 10. * tone, .1 + .02 * tone) * (1. + .12 * tone) * mix(.82, 1.12, smoothstep(.1, .7, up))
        : film(mix(430., 410., old) + 6. * tone, mix(.42, .24, old)) * mix(.62, .56, old) * (1. + .16 * tone);
      coat *= 1. - mix(.5, .8, max(old, dead)) * dark;
      // the tide has left it dark and green as far as it comes
      float wet = smoothstep(.34, .1, vPos.y - uTide);
      coat *= mix(vec3(1.), film(838., .3) * .55, wet);
      float facing = dot(n, uLamp), open = vLight.x;
      if (open * uBeam > .0005 && facing > 0. && away < 90.) open *= past(vPos + .02 * n);
      vec3 light = coat * (uFill * vLight.y * (.42 + .2 * n.y) + uBeam * open * 1.05 * max(0., facing));
      float dusk = smoothstep(.75, .25, uFill);
      if (dusk > 0.) light += coat * (8. * dusk * shed(vPos, n) + 1.6 * torch(vPos, n));
      gl_FragColor = vec4(encode(mix(vHaze.rgb, light, vHaze.a)) + dither(gl_FragCoord.xy), 1.);
    }`,
});

const crowns = new ShaderMaterial({
  uniforms: shared, side: DoubleSide, alphaToCoverage: true,
  vertexShader: /* glsl */ `
    ${psiGLSL}${hazeGLSL}${mirrorGLSL}${treeGLSL}${shootGLSL}${shootsGLSL}${dressGLSL}
    uniform float uBeam;
    ${shedGLSL}${pastGLSL}
    varying vec3 vShoot, vWood, vNeedle, vOther;   // how far along it, and to its side; what it wears; the light that its wood gives back, and its needles
    varying vec4 vHaze;
    void main() {
      vec4 at, way, inside;
      vec3 p;
      float keep = clamp(pow(${NEAR.toFixed(1)} / max(1., length(root.xz)), 1.1), ${LEAST}, 1.) * (uMirror < 0. ? ${MIRRORED} : 1.);
      vec3 corner = shoot(keep, uEye, vec3(0.), at, way, inside, p), ray = p - uEye;
      float away = length(ray), tone = inside.w, bare = step(${ALIVE.toFixed(1)}, own.x + .5);
      ray /= max(.01, away);
      vec3 wide = timber(own.x, ${(AT.crown + 1).toFixed(1)}).xyz, n = normalize(turned(normalize(inside.xyz + vec3(0., .4, 0.)) + .7 * way.xyz));
      float open = mix(state.y, state.z, clamp(at.y, 0., 1.)), facing = dot(n, uLamp);
      if (open * uBeam > .0005) open *= mix(mix(through(at.xyz, inside.xyz, wide), 1., .8 * bare), abs(state.w) > .02 ? past(p) : 1., abs(state.w));
      float half_ = max(0., .5 + .5 * facing);
      vec3 light = vec3(uFill * way.w * (.34 + .3 * n.y) + uBeam * open * (.2 + .8 * half_ * half_ + .8 * packet(7., dot(ray, uLamp))));
      float dusk = smoothstep(.75, .25, uFill);
      if (dusk > 0.) light += 8. * dusk * shed(p, n) + 1.6 * torch(p, -ray);
      dress(tone, bare, vWood, vNeedle, vOther);
      vWood *= light; vNeedle *= light; vOther *= light;
      vHaze = haze(ray * away, open);
      vShoot = vec3(grid.y, grid.z, wears(tone, bare));
      gl_Position = projectionMatrix * viewMatrix * vec4(corner.x, mirrored(corner.y), corner.z, 1.);
    }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}${lightGLSL}${mirrorGLSL}${shootsGLSL}
    varying vec3 vShoot, vWood, vNeedle, vOther;
    varying vec4 vHaze;
    uniform float uCrisp;   // how much of a needle there must be in a pixel to show
    void main() {
      vec4 s = worn(vShoot.xy, vShoot.z);
      if (s.a < (uMirror < 0. ? .35 : uCrisp)) discard;
      vec3 light = mix(vWood, mix(vNeedle, vOther, s.z), s.y) * s.x;
      gl_FragColor = vec4(encode(mix(vHaze.rgb, light, vHaze.a)) + dither(gl_FragCoord.xy), uMirror < 0. ? 1. : s.a * step(.0001, uPsi));
    }`,
});

const casts = [
  new ShaderMaterial({
    uniforms: shared, side: DoubleSide,
    vertexShader: /* glsl */ `
      ${psiGLSL}${treeGLSL}${limbGLSL}${CASTS}
      void main() { vec3 n; float thick; shadow(stands(bark(.6 * grain(root.xyz) / root.w, n, thick))); }`,
    fragmentShader: /* glsl */ `
      varying float vBehind;
      void main() { gl_FragColor = vec4(1., vBehind, 0., 1.); }`,
  }),
  new ShaderMaterial({
    uniforms: shared, side: DoubleSide, alphaToCoverage: true,
    vertexShader: /* glsl */ `
      ${psiGLSL}${treeGLSL}${shootGLSL}${shootsGLSL}${CASTS}
      uniform float uKept;
      varying vec3 vShoot;
      void main() {
        vec4 at, way, inside;
        vec3 p;
        shadow(shoot(uKept, uEye, -uLamp, at, way, inside, p));
        vShoot = vec3(grid.y, grid.z, wears(inside.w, step(${ALIVE.toFixed(1)}, own.x + .5)));
      }`,
    fragmentShader: /* glsl */ `
      ${psiGLSL}${shootsGLSL}
      varying float vBehind;
      varying vec3 vShoot;
      void main() {
        float there = worn(vShoot.xy, vShoot.z).a;
        if (there < .06) discard;
        gl_FragColor = vec4(1., vBehind, 0., there);
      }`,
  }),
];
/** What casts the shadows of trees up to so far off, m; so many of them, and so large a share of their shoots. */
const SHADES = [{ far: 26, most: 14, limbs: 1, shoots: 0.5 }, { far: Infinity, most: 50, limbs: 2, shoots: 0.16 }];

/** How the wind takes hold of one. Bare wood hardly bends. */
const bends = (tree) => tree.wind * (tree.alive ? 1 : 0.3);
/** Where a point of a tree is: what `stands` in the shaders tells, too. */
function stands(tree, [px, py, pz], t) {
  const { own, turned, flips } = tree, c = Math.cos(turned), s = Math.sin(turned), force = bends(tree), much = force * Math.max(0, py) ** 2, stir = 0.03 * force * Math.hypot(px, pz), beat = 3.1 * t + 9 * px + 14 * pz + own;
  const on = 0.014 * much + re(0.009 * much, 1.7 * t + own) + 0.6 * im(stir, beat), aside = re(0.006 * much, 2.3 * t + 1.7 * own), size = tree.tall * (tree.grown ?? 1) * vacuum.amplitude;
  return [tree.dx + (px * c - pz * flips * s + on * BLOWS[0] - aside * BLOWS[1]) * size, tree.height + (py + re(stir, beat)) * size, tree.dz + (px * s + pz * flips * c + on * BLOWS[1] + aside * BLOWS[0]) * size];
}
/** The top of a bare one, where a gull could sit: an offset from you. Null as long as none is worked out. */
export const topOf = (tree, t) => (timber.texture && !tree.alive ? stands(tree, timber.forms[tree.kind].tip, t) : null);

export function makeTrees() {
  Object.assign(shared, {
    uTimber: { value: null }, uShoots: { value: null }, uCanopy: { value: null }, uCrisp: { value: 0.06 },
    uCanopyAt: { value: [0, 0, 0, 0] }, uCanopyWide: { value: [1, 1, 1, 1] }, uKept: { value: 1 },
  });
  /** Room for the trees of one sort. */
  const stand = (geometry, material, { most, far }, more = {}) => {
    const mesh = new Mesh(geometry, material), slots = makeSlots(geometry, most, { root: 4, own: 4, state: 4, ...more });
    mesh.frustumCulled = mesh.matrixAutoUpdate = mesh.visible = false;
    mesh.onBeforeRender = () => { geometry.drawRange.count = shared.uMirror.value < 0 ? geometry.userData.mirrored : Infinity; };
    return { mesh, slots, most, far, count: 0 };
  };
  const drawn = [LIMBS.map((sort) => stand(skins(sort), limbs, sort)), CROWNS.map((sort) => stand(squares(sort.shoots), crowns, sort))], afar = makeAfar(LIMBS[1], HORIZON);
  const shades = SHADES.map((sort) => {
    const pair = [stand(skins(LIMBS[sort.limbs]), casts[0], sort), stand(squares(Math.ceil(SHOOTS * sort.shoots)), casts[1], sort)];
    pair[1].mesh.onBeforeRender = () => { shared.uKept.value = sort.shoots; };
    return pair;
  });
  const built = new Promise((resolve) => later(function* () {
    shared.uTimber.value = (yield* fell()).texture;
    resolve();
  }, true));

  const forget = (sort) => { sort.count = 0; };
  const put = (sort, one) => {
    const { slots } = sort, n = sort.count++;
    slots.root.setXYZW(n, one.dx, one.height, one.dz, one.tall * one.grown);
    slots.own.setXYZW(n, one.kind, Math.cos(one.turned), Math.sin(one.turned), one.own);
    slots.state.setXYZW(n, bends(one), one.sun[0], one.sun[1], one.flips * Math.max(0.01, one.cast));
  };
  const show = (sort) => {
    sort.mesh.geometry.instanceCount = sort.count;
    sort.mesh.visible = sort.count > 0;
    if (sort.count) send(sort.slots, sort.count);
  };

  /** Lists the trees around the observer at (x, z) in `near`, nearest first. */
  let from = [Infinity, 0], all = [], here = [0, 0], close = CLOSE[1];
  const middle = { x: NaN, y: 0, z: 0 };
  function gather(x, z, t) {
    here = [x, z];
    if (Math.hypot(x - from[0], z - from[1]) > 4) {
      from = [x, z];
      all = [];
      const ci = Math.round(x / SPACING), cj = Math.round(z / SPACING);
      for (let i = ci - REACH; i <= ci + REACH; i++) for (let j = cj - REACH; j <= cj + REACH; j++) all.push(...groveAt(i, j));
      for (const tree of all) tree.far = Math.hypot(tree.x - x, tree.z - z);
      afar.plant(all.filter(({ alive, far, wood, own }) => alive && far > CLOSE[0] - 14 && far < HORIZON + 8 && !(wood && own < 0.62 * TAU * (far - THINS) / (HORIZON - THINS))).sort((a, b) => a.far - b.far), x, z);
      close = Math.min(CLOSE[1], Math.max(CLOSE[0], CLOSE[1] * Math.sqrt(CROWD / (1 + all.filter(({ alive, far }) => alive && far < CLOSE[1]).length))));
      all = all.filter(({ alive, far }) => far < (alive ? ABOUT : HORIZON) + 8);
    }
    shared.uClose.value += Math.max(-0.12, Math.min(0.12, close - shared.uClose.value));
    afar.follow(x, z, Math.max(0.08, 0.5 + 0.5 * weather.fair + 0.55 * weather.gloom));
    const found = [], risen = vacuum.amplitude > 0.9999;
    for (const tree of all) {
      tree.dx = tree.x - x;
      tree.dz = tree.z - z;
      tree.away = Math.hypot(tree.dx, tree.dz);
      if (tree.away > HORIZON) continue;
      tree.height = risen ? tree.ground : land.at(tree.dx, tree.dz)[0];
      const { middle: [mx, my, mz], reach } = timber.forms[tree.kind] ?? { middle: [0, 0.75, 0], reach: 0.55 };
      tree.rise = my * tree.tall;                       // the middle of its crown, and how far that reaches from above its foot
      tree.reach = (reach + Math.hypot(mx, mz)) * tree.tall;
      tree.wind = Math.max(0.08, 0.5 + 0.5 * weather.fair + 0.55 * weather.gloom + 0.6 * gusts.at(tree.dx, tree.dz)[0]);
      found.push(tree);
    }
    trees.near = found.sort((a, b) => a.away - b.away);
  }

  /** Moves the map of shadows on with you. They sway so slowly that every other frame will do: returns null in between, or else what tells whether something at such an offset from you is on the map. */
  function lay([x, z]) {
    const [lx, ly, lz] = shared.uLamp.value, flat = Math.hypot(lx, lz), [ax, az] = shared.uAcross.value;
    const cx = Math.round(x / GRID) * GRID, cz = Math.round(z / GRID) * GRID, moved = cx !== middle.x || cz !== middle.z;
    if (moved) Object.assign(middle, { x: cx, z: cz, y: land.survey(cx, cz)[0] });
    const at = [cx - x, middle.y, cz - z];
    trees.stale = moved || !trees.stale;
    shared.uCanopyAt.value = [...at, trees.stale ? 0 : shared.uCanopyAt.value[3]];
    if (!trees.stale) return null;
    // a level disc looks lower to the lamp than it is wide, and what stands on it hardly does
    const wide = [26, 26 * ly + 8 * flat], ends = [SHADY - 12, (SHADY - 12) * ly + 14 * flat];
    shared.uCanopyWide.value = [...wide, ...ends.map((end, n) => (end + wide[n]) / end)];
    return (dx, y, dz, margin) => {
      const d = [dx - at[0], y - at[1], dz - at[2]], right = d[0] * ax + d[2] * az, up = d[0] * ly * az + d[1] * (lz * ax - lx * az) - d[2] * ly * ax;
      return Math.abs(right) < ends[0] + margin && Math.abs(up) < ends[1] + margin;
    };
  }

  /** Whose shadows are on the map: those whose shadows you see. `lies`: whether something is on it. */
  function choose(t, seen, lies) {
    const [lx, ly, lz] = shared.uLamp.value;
    for (const sort of shades.flat()) forget(sort);
    for (const tree of trees.near) {
      tree.cast = 0;
      if (!trees.map) continue;
      const { dx, dz, reach, rise } = tree, long = (rise + reach) / Math.max(0.02, ly);
      if (!lies(dx, tree.height + rise, dz, reach)) continue;
      const pair = shades.find(([{ far, count, most }]) => tree.away < far && count < most);
      if (!pair) continue;
      // look along each, in lengthening steps
      let falls = seen(dx, dz, reach + 1, 0, tree.height + rise);
      for (let s = 0, next; s < long && !falls; s = next) {
        next = 1.4 * s + 6;
        falls = seen(dx - lx * (s + next) / 2, dz - lz * (s + next) / 2, reach + (next - s) / 2);
      }
      if (!falls) continue;
      tree.cast = Math.max(0, Math.min(1, (SHADY - tree.away) / 20));
      ready(tree, t);
      for (const sort of pair) put(sort, tree);
    }
    for (const sort of shades.flat()) show(sort);
    shared.uCanopyAt.value[3] = shades.reduce((sum, [{ count }]) => sum + count, 0);
  }

  /** Plants those that you see, and lets those cast shadows whose shadows you see. */
  function look(t) {
    const seen = view(), lies = lay(here);
    for (const sort of drawn.flat()) forget(sort);
    if (timber.texture) {
      if (lies) choose(t, seen, lies);
      for (const tree of trees.near) {
        if (tree.alive && tree.away > shared.uClose.value || !seen(tree.dx, tree.dz, tree.reach + 1, 0, tree.height + tree.rise)) continue;
        ready(tree, t);
        for (const sorts of drawn) {
          const sort = sorts.find(({ far, count, most }) => tree.away < far && count < most);
          if (sort) put(sort, tree);
        }
      }
    }
    for (const sort of drawn.flat()) show(sort);
  }

  /** The sun it has, and how much of it stands there: far trees grow out of the haze as you come closer. */
  function ready(tree, t) {
    const { dx, dz, height, tall, away } = tree;
    if (!(tree.until > t)) { tree.sun = [0.4, tall].map((up) => sunlit(dx, height + up, dz)); tree.until = t + 1 + tree.pick; } // it moves slowly
    tree.grown = Math.sin(TAU / 4 * Math.min(1, (HORIZON - away) / 40)) ** 2;
  }

  const scene = new Scene().add(...shades.flat().map(({ mesh }) => mesh)), camera = new Camera(), shoots = makeShoots();
  let painted = false;
  const trees = {
    meshes: [...drawn.flat().map(({ mesh }) => mesh), afar.mesh], casts: [...shades.flat().map(({ mesh }) => mesh), shoots.mesh, ...afar.studies], near: [], gather, look,
    built, // a promise: the world can begin with them
    map: null, stale: false,
    /** Draws their shadows. */
    shade(renderer) {
      if (!painted) {
        const gl = renderer.getContext();
        if (gl.isContextLost()) return;
        shoots.paint(renderer);
        afar.paint(renderer);
        renderer.setRenderTarget(null);
        shared.uCrisp.value = gl.getParameter(gl.SAMPLES) ? 0.06 : 0.35; // not every canvas can show half a pixel
        painted = true;
      }
      if (!trees.map) {
        if (!['EXT_color_buffer_float', 'EXT_color_buffer_half_float'].some((name) => renderer.extensions.has(name))) return;
        trees.map = new WebGLRenderTarget(MAP, MAP, { format: RGFormat, type: HalfFloatType, samples: 4, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter });
        shared.uCanopy.value = trees.map.texture;
        renderer.domElement.addEventListener('webglcontextrestored', () => { painted = false; });
      }
      if (!trees.stale || !shared.uCanopyAt.value[3]) return;
      renderer.setRenderTarget(trees.map);
      renderer.render(scene, camera);
    },
  };
  return trees;
}
