import {
  BufferAttribute, Camera, DoubleSide, HalfFloatType, InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, Mesh, Scene, ShaderMaterial, WebGLRenderTarget,
} from 'three';
import { bodyGLSL } from './body.js';
import { ALIVE, AT, BOUGHS, fell, RINGS, SHOOTS, timber, timberGLSL, TWIGS } from './boughs.js';
import { SPACING } from './forest.js';
import { groveAt } from './grove.js';
import { later } from './later.js';
import { lightGLSL, shedGLSL } from './light.js';
import { im, psiGLSL, re, TAU, vacuum } from './psi.js';
import { airGLSL, hazeGLSL } from './sky.js';
import { ACROSS, BACK, makeShoots, shootsGLSL } from './shoots.js';
import { makeSlots, send } from './slots.js';
import { weather } from './weather.js';
import { gusts, land, mirrorGLSL, shared, sunlit, view, WIND } from './world.js';

// Pines on the dunes, and bare wood where the sea has come. All of them are drawn from the same few lines (see boughs.js): the
// graphics card bends them in the wind, puts bark around them, and at their ends the pictures of shoots (see shoots.js), each
// turned to whoever looks. Their shadows are drawn as the lamp sees them, every tree on its own piece of one map.

const HORIZON = 330;             // m, no site nearer than this is ever missed
const REACH = Math.ceil(HORIZON / SPACING) + 1; // lattice sites looked up each way
const SHADY = 95, SHADOWS = 8;   // m, no farther are shadows cast; and by so many of them at once
const MOST = 170;                // trees at once
// The farther off, the fewer lines and shoots are drawn of a tree, up to how far off, m; what is left of the shoots is larger.
const NEAR = 16, LEAST = 0.13;   // m, up to where all of them are; the share that is left of them in the end
const MIRRORED = 0.45;           // the share of these in the water, which is never still
const LIMBS = [
  { far: 30, trunk: [12, 1], boughs: [6, 1], twigs: [3, 1], most: 30 },
  { far: 80, trunk: [7, 3], boughs: [4, 3], twigs: [3, 3], most: 70 },
  { far: HORIZON, trunk: [4, 6], boughs: [3, 6], most: MOST },
];
const kept = (away) => Math.min(1, Math.max(LEAST, (NEAR / Math.max(1, away)) ** 1.1));
const CROWNS = [{ from: 0, far: 30, most: 30 }, { from: 30, far: 62, most: 50 }, { from: 62, far: 110, most: 90 }, { from: 110, far: HORIZON, most: MOST }]
  .map((sort) => ({ ...sort, shoots: Math.ceil(SHOOTS * kept(sort.from)) }));

const BLOWS = [Math.cos(WIND), Math.sin(WIND)];
const TILES = [4, 2], TILE = 256; // the shadows are that many side by side, and one above the other; pixels each

/** Needs psiGLSL and uLamp. */
export const pastGLSL = /* glsl */ `
uniform int uCasters;              // trees whose shadows fall on what you see
uniform vec4 uCaster[${SHADOWS}];  // the middle of each, and half as wide as its piece of the map
uniform sampler2D uCanopy;         // how much of each beam they stop, and how far behind that middle
uniform vec2 uAcross;
${bodyGLSL}
// Share of the light arriving at p that neither you nor a tree stand in the way of.
float past(vec3 p) {
  float open = pastYou(p);
  vec3 right = vec3(uAcross, 0.).xzy, above = cross(uLamp, right);
  for (int i = 0; i < uCasters; i++) {
    vec3 d = p - uCaster[i].xyz;
    vec2 at = vec2(dot(d, right), dot(d, above)) / uCaster[i].w;
    float behind = -dot(d, uLamp);
    if (max(abs(at.x), abs(at.y)) > .98 || behind < -uCaster[i].w) continue;
    vec2 q = (vec2(i % ${TILES[0]}, i / ${TILES[0]}) + .5 + .5 * at) / vec2(${TILES.map((n) => n.toFixed(1)).join(', ')});
    vec2 near = textureLod(uCanopy, q, 3.).xy;
    if (near.x < .004) continue;
    // sun and moon are discs: the farther a shadow falls, the softer it is
    float soft = log2(1. + .009 * max(0., behind - near.y / near.x) * ${(TILE / 2).toFixed(1)} / uCaster[i].w);
    vec2 s = textureLod(uCanopy, q, min(4., soft)).xy;
    open *= 1. - .85 * s.x * smoothstep(.02, .2, behind - s.y / max(s.x, .001));
  }
  return open;
}
`;

const treeGLSL = /* glsl */ `
${timberGLSL}
attribute vec4 root;       // its foot, from where you stand, and how tall it is
attribute vec4 own;        // which kind it is; how it is turned, as cosine and sine; its own phase
attribute vec4 state;      // how the wind is there; how much sun its foot gets, and its top; how far its shadow is worked out: below 0, left and right are swapped
uniform float uTime, uPixel;
uniform vec3 uEye, uLamp;

vec3 turned(vec3 d) { d.z *= sign(state.w); return vec3(d.x * own.y - d.z * own.z, d.y, d.x * own.z + d.z * own.y); }
/** Where a point of a tree is, from where you stand. All of it leans as one wave, and every bough has its own. */
vec3 stands(vec3 p) {
  float up = max(0., p.y), off = length(p.xz), much = state.x * up * up;
  vec2 lean = vec2(.014 * much + psi(.009 * much, 1.7 * uTime + own.w).x, psi(.006 * much, 2.3 * uTime + 1.7 * own.w).x);
  vec2 bough = psi(.03 * state.x * off, 3.1 * uTime + 9. * p.x + 14. * p.z + own.w);
  const vec2 blows = vec2(${BLOWS.map((v) => v.toFixed(5)).join(', ')});
  vec2 aside = (lean.x + .6 * bough.y) * blows + lean.y * vec2(-blows.y, blows.x);
  return root.xyz + (turned(p) + vec3(aside.x, bough.x, aside.y)) * root.w * uPsi;
}
/** The share of the lamp's light that gets through the crown to a point of it: exact where its shadow is worked out, about right elsewhere. */
float through(vec3 p, vec3 inside, vec3 wide) {
  vec3 beam = vec3(dot(uLamp.xz, own.yz), uLamp.y, sign(state.w) * dot(uLamp.xz, vec2(-own.z, own.y))) / wide;
  float a = dot(beam, beam), b = dot(inside, beam), c = min(0., dot(inside, inside) - 1.);
  return exp(-5.5 * max(0., (sqrt(b * b - a * c) - b) / a));
}
`;

/** What is written into the map of shadows. */
const CASTS = /* glsl */ `
  varying vec4 vCast;   // from its middle: to the right, up; how far behind it, m; how much of its shadow is there
  attribute vec4 tile;  // the middle of the tree, and half as wide as the map of it
  uniform vec2 uAcross;
  void shadow(vec3 at) {
    vec3 right = vec3(uAcross, 0.).xzy, d = at - tile.xyz;
    float behind = -dot(d, uLamp), n = floor(own.w / 100.);
    vCast = vec4(vec2(dot(d, right), dot(d, cross(uLamp, right))) / tile.w, behind, abs(state.w));
    vec2 q = (vec2(mod(n, ${TILES[0].toFixed(1)}), floor(n / ${TILES[0].toFixed(1)})) + .5 + .5 * vCast.xy) / vec2(${TILES.map((n) => n.toFixed(1)).join(', ')});
    gl_Position = vec4(2. * q - 1., clamp(.5 * behind / tile.w, -1., 1.), 1.);
  }`;

const limbGLSL = /* glsl */ `
attribute vec4 grid;       // on the line of a limb: a point, the one before and the one after; and how far around it
/** Where a point of the bark is, in the tree, which way it faces; and how thick the limb is there, how far up. */
vec3 bark(float least, out vec3 facing, out float thick) {
  vec4 here = timber(own.x, grid.x), before = timber(own.x, grid.y), after = timber(own.x, grid.z);
  float way = TAU * floor(here.w) / 256., a = TAU * grid.w;
  thick = .25 * fract(here.w);
  vec3 ahead = normalize(after.xyz - before.xyz), across = vec3(-sin(way), 0., cos(way));
  across = normalize(across - ahead * dot(across, ahead));
  facing = cos(a) * across + sin(a) * cross(ahead, across);
  // at the foot it spreads into roots
  float foot = grid.x < ${(RINGS.trunk - 0.5).toFixed(1)} ? packet(3., 1.) * exp(-26. * max(0., here.y + .02)) : 0.;
  return here.xyz + max(thick, least) * (1. + foot * (.16 + .1 * cos(3. * a + own.w) + .07 * cos(5. * a + 2. * own.w))) * facing;
}
`;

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
    uniform float uBeam, uPixel;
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

const shootGLSL = /* glsl */ `
attribute vec3 grid;       // which shoot; how far along it, and to which side of it
// 'keep': the share of all shoots that are drawn; those with the highest ranks go first.
const float REST = ${(1 / SHOOTS).toFixed(7)};
/** A corner of a shoot, which turns its flat side to the eye, or to a beam, if there is one. Returns what is known of it, too, and the place it sits at. */
vec3 shoot(float keep, vec3 eye, vec3 beam, out vec4 at, out vec4 way, out vec4 inside, out vec3 middle) {
  float first = ${AT.shoots.toFixed(1)} + 3. * grid.x, rank = (grid.x + .5) * REST;
  at = timber(own.x, first); way = timber(own.x, first + 1.); inside = timber(own.x, first + 2.);
  middle = stands(at.xyz);
  vec3 ray = beam == vec3(0.) ? normalize(middle - eye) : beam, ahead = turned(way.xyz);
  float loose = psi(.09 * state.x, 6.3 * uTime + 40. * inside.w + own.w).x;
  ahead = normalize(ahead + loose * vec3(.6, 1., -.4));
  vec3 flat_ = ahead - ray * dot(ahead, ray), across = cross(ahead, ray);
  float aslant = max(1e-3, length(flat_));
  // seen from its end it is as long as it is wide
  ahead += flat_ / aslant * max(0., .6 - aslant);
  float big = at.w * root.w * uPsi * smoothstep(keep, .84 * keep, rank) / sqrt(keep);
  return middle + big * (ahead * (grid.y - ${BACK}) + across / aslant * grid.z * ${ACROSS});
}
`;

const crowns = new ShaderMaterial({
  uniforms: shared, side: DoubleSide, alphaToCoverage: true,
  vertexShader: /* glsl */ `
    ${psiGLSL}${hazeGLSL}${mirrorGLSL}${treeGLSL}${shootGLSL}${shootsGLSL}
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
      vWood = light * mix(film(414., .26) * .4, film(380., .12) * .8, bare);
      vNeedle = light * (tone > .965 ? film(420., .4) * .4 : film(822. + 26. * tone, .72 - .1 * tone) * mix(.15, .24, tone));
      vOther = light * (tone > .965 ? film(432., .5) * .35 : film(840. + 26. * tone, .7 - .1 * tone) * mix(.16, .25, tone));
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
      ${psiGLSL}${treeGLSL.replaceAll('own.w', 'mod(own.w, 100.)')}${limbGLSL.replaceAll('own.w', 'mod(own.w, 100.)')}${CASTS}
      void main() { vec3 n; float thick; shadow(stands(bark(.6 * tile.w / ${(TILE / 2).toFixed(1)} / root.w, n, thick))); }`,
    fragmentShader: /* glsl */ `
      varying vec4 vCast;
      void main() { if (max(abs(vCast.x), abs(vCast.y)) > 1.) discard; gl_FragColor = vec4(1., vCast.z, 0., 1.) * vCast.w; }`,
  }),
  new ShaderMaterial({
    uniforms: shared, side: DoubleSide, alphaToCoverage: true,
    vertexShader: /* glsl */ `
      ${psiGLSL}${treeGLSL.replaceAll('own.w', 'mod(own.w, 100.)')}${shootGLSL.replaceAll('own.w', 'mod(own.w, 100.)')}${shootsGLSL}${CASTS}
      varying vec3 vShoot;
      void main() {
        vec4 at, way, inside;
        vec3 p;
        shadow(shoot(.5, uEye, -uLamp, at, way, inside, p));
        vShoot = vec3(grid.y, grid.z, wears(inside.w, step(${ALIVE.toFixed(1)}, own.x + .5)));
      }`,
    fragmentShader: /* glsl */ `
      ${psiGLSL}${shootsGLSL}
      varying vec4 vCast;
      varying vec3 vShoot;
      void main() {
        float there = worn(vShoot.xy, vShoot.z).a;
        if (max(abs(vCast.x), abs(vCast.y)) > 1. || there < .06) discard;
        gl_FragColor = vec4(vec2(1., vCast.z) * vCast.w, 0., there);
      }`,
  }),
];

/** The bark of all limbs of a tree. Of each sort of them: how many sides, and every how many points of its line. */
function skins({ trunk, boughs, twigs }) {
  const grid = [], index = [];
  const wrap = (first, rings, [sides, every]) => {
    const at = [];
    for (let k = 0; k < rings - 1; k += every) at.push(k);
    at.push(rings - 1);
    at.forEach((k, n) => {
      for (let a = 0; a <= sides; a++) {
        const here = grid.length / 4;
        grid.push(first + k, first + at[Math.max(0, n - 1)], first + at[Math.min(at.length - 1, n + 1)], a / sides);
        if (n && a) index.push(here, here - 1, here - sides - 1, here - 1, here - sides - 2, here - sides - 1);
      }
    });
  };
  wrap(AT.trunk, RINGS.trunk, trunk);
  for (let n = 0; n < BOUGHS; n++) wrap(AT.boughs + n * RINGS.bough, RINGS.bough, boughs);
  const geometry = new InstancedBufferGeometry();
  geometry.userData.mirrored = index.length; // without the twigs
  if (twigs) for (let n = 0; n < BOUGHS * TWIGS; n++) wrap(AT.twigs + n * RINGS.twig, RINGS.twig, twigs);
  geometry.setAttribute('grid', new BufferAttribute(new Float32Array(grid), 4));
  geometry.setIndex(index);
  return geometry;
}

/** A square for each of so many shoots. */
function squares(many) {
  const grid = new Float32Array(12 * many), index = [];
  for (let n = 0; n < many; n++) {
    grid.set([n, 0, -1, n, 0, 1, n, 1, -1, n, 1, 1], 12 * n);
    index.push(4 * n, 4 * n + 1, 4 * n + 2, 4 * n + 1, 4 * n + 3, 4 * n + 2);
  }
  const geometry = new InstancedBufferGeometry();
  geometry.userData.mirrored = 6 * Math.ceil(many * MIRRORED);
  geometry.setAttribute('grid', new BufferAttribute(grid, 3));
  geometry.setIndex(index);
  return geometry;
}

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
    uCasters: { value: 0 }, uCaster: { value: new Float32Array(SHADOWS * 4) },
  });
  /** Room for the trees of one sort. */
  const stand = (geometry, material, { most, far }, more = {}) => {
    const mesh = new Mesh(geometry, material), slots = makeSlots(geometry, most, { root: 4, own: 4, state: 4, ...more });
    mesh.frustumCulled = mesh.matrixAutoUpdate = mesh.visible = false;
    mesh.onBeforeRender = () => { geometry.drawRange.count = shared.uMirror.value < 0 ? geometry.userData.mirrored : Infinity; };
    return { mesh, slots, most, far, count: 0 };
  };
  const drawn = [LIMBS.map((sort) => stand(skins(sort), limbs, sort)), CROWNS.map((sort) => stand(squares(sort.shoots), crowns, sort))];
  const few = { most: SHADOWS, far: SHADY }, shades = [stand(skins(LIMBS[1]), casts[0], few, { tile: 4 }), stand(squares(SHOOTS / 2), casts[1], few, { tile: 4 })];
  const built = new Promise((resolve) => later(function* () {
    shared.uTimber.value = (yield* fell()).texture;
    resolve();
  }, true));

  const forget = (sort) => { sort.count = 0; };
  const put = (sort, one, phase = one.own) => {
    const { slots } = sort, n = sort.count++;
    slots.root.setXYZW(n, one.dx, one.height, one.dz, one.tall * one.grown);
    slots.own.setXYZW(n, one.kind, Math.cos(one.turned), Math.sin(one.turned), phase);
    slots.state.setXYZW(n, bends(one), one.sun[0], one.sun[1], one.flips * Math.max(0.01, one.cast));
    return n;
  };
  const show = (sort) => {
    sort.mesh.geometry.instanceCount = sort.count;
    sort.mesh.visible = sort.count > 0;
    if (sort.count) send(sort.slots, sort.count);
  };

  /** Lists the trees around the observer at (x, z) in `near`, nearest first. */
  let from = [Infinity, 0], all = [];
  function gather(x, z, t) {
    if (Math.hypot(x - from[0], z - from[1]) > 4) {
      from = [x, z];
      all = [];
      const ci = Math.round(x / SPACING), cj = Math.round(z / SPACING);
      for (let i = ci - REACH; i <= ci + REACH; i++) for (let j = cj - REACH; j <= cj + REACH; j++) all.push(...groveAt(i, j));
      all = all.filter((tree) => Math.hypot(tree.x - x, tree.z - z) < HORIZON + 8);
    }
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

  /** Plants those that you see, and lets those cast shadows whose shadows you see. */
  function look(t) {
    const seen = view(), [lx, ly, lz] = shared.uLamp.value;
    for (const sort of drawn.flat()) forget(sort);
    for (const one of shades) forget(one);
    shared.uCasters.value = 0;
    if (!timber.texture) return;
    // whose shadows? Look along each, in lengthening steps
    for (const tree of trees.near) {
      tree.cast = 0;
      const n = shades[0].count;
      if (tree.away > SHADY || n === SHADOWS || !trees.map) continue;
      const { dx, dz, reach, rise } = tree, long = (rise + reach) / Math.max(0.02, ly);
      let falls = seen(dx, dz, reach + 1, 0, tree.height + rise);
      for (let s = 0, next; s < long && !falls; s = next) {
        next = 1.4 * s + 6;
        falls = seen(dx - lx * (s + next) / 2, dz - lz * (s + next) / 2, reach + (next - s) / 2);
      }
      tree.cast = falls ? Math.min(1, (SHADY - tree.away) / 20) : 0;
      if (falls) tree.nth = n;
      if (falls) { ready(tree, t); put(shades[0], tree, tree.own % TAU + 100 * n); put(shades[1], tree, tree.own % TAU + 100 * n); }
      if (!falls) continue;
      // its piece of the map holds it from the foot to the top
      const { middle: [mx, , mz], reach: wide, high } = timber.forms[tree.kind], c = Math.cos(tree.turned), s = Math.sin(tree.turned), across = 0.6 * tree.tall, half = 0.5 * high * tree.tall + 0.2;
      const at = [dx + across * (mx * c - tree.flips * mz * s), tree.height + half - 0.3, dz + across * (mx * s + tree.flips * mz * c), Math.max(Math.hypot(half, 0.5 * wide * tree.tall), 1.05 * wide * tree.tall)];
      shared.uCaster.value.set(at, 4 * n);
      for (const one of shades) one.slots.tile.setXYZW(n, ...at);
    }
    shared.uCasters.value = shades[0].count;
    for (const tree of trees.near) {
      if (!seen(tree.dx, tree.dz, tree.reach + 1, 0, tree.height + tree.rise)) continue;
      ready(tree, t);
      for (const sorts of drawn) {
        const sort = sorts.find(({ far, count, most }) => tree.away < far && count < most);
        if (sort) put(sort, tree);
      }
    }
    for (const sort of drawn.flat()) show(sort);
    for (const one of shades) show(one);
  }

  /** The sun it has, and how much of it stands there: far trees grow out of the haze as you come closer. */
  function ready(tree, t) {
    const { dx, dz, height, tall, away } = tree;
    if (!(tree.until > t)) { tree.sun = [0.4, tall].map((up) => sunlit(dx, height + up, dz)); tree.until = t + 1 + tree.pick; } // it moves slowly
    tree.grown = Math.sin(TAU / 4 * Math.min(1, (HORIZON - away) / 40)) ** 2;
  }

  const scene = new Scene().add(...shades.map(({ mesh }) => mesh)), camera = new Camera(), shoots = makeShoots();
  let painted = false;
  const trees = {
    meshes: drawn.flat().map(({ mesh }) => mesh), casts: [...shades.map(({ mesh }) => mesh), shoots.mesh], near: [], gather, look,
    built, // a promise: the world can begin with them
    map: null,
    /** Draws their shadows. */
    shade(renderer) {
      if (!painted) {
        const gl = renderer.getContext();
        if (gl.isContextLost()) return;
        shoots.paint(renderer);
        renderer.setRenderTarget(null);
        shared.uCrisp.value = gl.getParameter(gl.SAMPLES) ? 0.06 : 0.35; // not every canvas can show half a pixel
        painted = true;
      }
      if (!trees.map) {
        if (!['EXT_color_buffer_float', 'EXT_color_buffer_half_float'].some((name) => renderer.extensions.has(name))) return;
        trees.map = new WebGLRenderTarget(TILES[0] * TILE, TILES[1] * TILE, { type: HalfFloatType, samples: 4, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter });
        shared.uCanopy.value = trees.map.texture;
        renderer.domElement.addEventListener('webglcontextrestored', () => { painted = false; });
      }
      if (!shades[0].count) return;
      renderer.setRenderTarget(trees.map);
      renderer.render(scene, camera);
    },
  };
  return trees;
}
