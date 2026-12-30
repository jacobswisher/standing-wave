import { BufferAttribute, BufferGeometry, CustomBlending, DataTexture, DataUtils, DoubleSide, Group, HalfFloatType, LinearFilter, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial } from 'three';
import { coilGLSL, grainsGLSL, wakeGLSL } from './ground.js';
import { later } from './later.js';
import { GRAIN, HALF, ledgesNear, MANY, NONE, scout, shape } from './ledges.js';
import { lightGLSL, shedGLSL } from './light.js';
import { psiGLSL, vacuum } from './psi.js';
import { shadeGLSL, standIn } from './shade.js';
import { airGLSL, hazeGLSL, skyGLSL } from './sky.js';
import { nearGLSL } from './soil.js';
import { pastGLSL } from './trees.js';
import { drops, late, nets, RUN, water } from './water.js';
import { land, lens, shared, sunlitGLSL, view } from './world.js';

// How ledges of rock look (where they are, and their shape, is told in ledges.js), and the water that stays on them.
// Whoever looks into a pool sees its bed where the beam from their eye, bent at the surface, meets it.

const SEEN = 170, WORKED = 210;    // m, from where one is drawn, and from where it is worked out
const AHEAD = 40;                  // m, and so far beyond that they are looked for
const NEAR = 26;                   // m, up to here every grain of its shape counts, beyond every third
const HIGH = 0.4;                  // m, no wave gets higher
const CASTS = 40;                  // m, from there you see its shadow

const SPAN = MANY.map((many) => many * GRAIN);
const f = (v) => v.toFixed(4);

/** Needs uShape. Its shape at a place on it, m from its middle: rock, level of the water there, sand on it, and how high it is about there. */
const formGLSL = /* glsl */ `
uniform sampler2D uShape;
uniform vec2 uTurn;                // which way it points: cosine, sine
uniform float uMine;               // whether the first of the maps in shade.js is of a ledge: these know their own shadows better
vec4 form(vec2 q) { return textureLod(uShape, (q + vec2(${f(HALF[0] + GRAIN / 2)}, ${f(HALF[1] + GRAIN / 2)})) / vec2(${f(SPAN[0])}, ${f(SPAN[1])}), 0.); }
float topOf(vec2 q) { vec4 s = form(q); return max(s.x, s.z); }
vec2 turned(vec2 q) { return vec2(uTurn.x * q.x - uTurn.y * q.y, uTurn.y * q.x + uTurn.x * q.y); }   // from the ledge into the world
vec2 back2(vec2 p) { return vec2(uTurn.x * p.x + uTurn.y * p.y, uTurn.x * p.y - uTurn.y * p.x); }     // and from there
`;

/** What the rock is made of, and what grows on it. */
const stoneGLSL = /* glsl */ `
// A wave whose phase another one bends, whose phase a third one bends: Σ Jₙ(β) of waves in all directions, and not one row of crests
// is to be seen. About three times as fine as k. Value and slope; 'gap': how far apart the samples are.
vec3 rough(vec2 q, vec2 k, float own, float gap) {
  float fine = 2.6 * gap * gap * dot(k, k);
  if (fine > 5.) return vec3(0.);
  vec2 l = vec2(-.69 * k.x - 1.11 * k.y, 1.11 * k.x - .69 * k.y), m = vec2(-.34 * k.x + .76 * k.y, -.76 * k.x - .34 * k.y);
  vec2 c = psi(1., dot(m, q) + own), b = psi(1., dot(l, q) + 2.1 * c.x + 2.3 * own), a = psi(exp(-fine), dot(k, q) + 2.4 * b.x + 4.1 * own);
  return vec3(a.x, -a.y * (k - 2.4 * b.y * (l - 2.1 * c.y * m)));
}
// Rough at every size, from a hand's breadth to a barleycorn. Value, about −1..1, and slope.
vec3 grit(vec2 q, float gap) {
  vec3 a = rough(q, vec2(17., 9.), .4, gap), b = rough(q, vec2(-22., 51.), 1.7 + .7 * a.x, gap), c = rough(q, vec2(131., 88.), 2.9 + .8 * b.x, gap), d = rough(q, vec2(-190., 410.), 5.1 + .8 * c.x, gap); // the finer bent by the coarser
  return vec3(.5 * a.x + .34 * b.x + .25 * c.x + .18 * d.x, .0024 * a.yz + .001 * b.yz + .00034 * c.yz + .00011 * d.yz);
}
// Cracks, where a wave passes 0 the other way round: how much of one is here.
float cracks(vec2 q, vec2 k, float bent, float gap) {
  float wide = .0006 + gap * gap * dot(k, k);
  return sqrt(.0006 / wide) * packet(1. / wide, cos(dot(k, q) + bent));
}
// Large blotches, −1..1 or so, of two kinds.
vec2 blotches(vec2 q) {
  float a = psi(.5, 2.9 * q.x + 1.7 * q.y + 1.).x + psi(.42, -4.1 * q.x + 5.3 * q.y + 2.).x, b = psi(.5, 3.7 * q.y - 2.3 * q.x + 4.).x + psi(.42, 6.1 * q.x + 3.9 * q.y).x;
  return vec2(a + psi(.33, 11.3 * q.x - 7.9 * q.y + 1.6 * b).x + psi(.24, 9.7 * q.x + 21. * q.y + 2. * a).x, b + psi(.33, 8.3 * q.x + 12.1 * q.y + 1.7 * a).x + psi(.24, -23. * q.x + 11. * q.y + 2. * b).x);
}
// Barnacles, one in each cell of a lattice so wide: a cone, and it is open at the top. How much of it is here, how dark it is, and which way it slopes.
vec4 barnacles(vec2 q, float wide, float much) {
  vec2 at = q / wide, cell = floor(at), own = mod(cell, 128.);
  float size = chance(own, 1.), r;
  vec2 off = at - cell - .5 - .46 * (vec2(chance(own, 2.), chance(own, 3.)) - .5);
  r = length(off) / mix(.25, .52, size);
  float there = step(chance(own, 4.), much) * smoothstep(1., .8, r);
  return vec4(there, .8 * smoothstep(.4, .22, r) + .3 * smoothstep(.55, 1., r), there * smoothstep(.3, .45, r) * off / (length(off) + 1e-3));
}
`;

const surfaceGLSL = /* glsl */ `
${formGLSL}${stoneGLSL}
const float LAST = 2.3;            // m, as far as a ridge of it casts a shadow

// Share of the lamp's light that gets past the ridges of the ledge to q, y m high.
float pastRidges(vec2 q, float y) {
  vec2 way = back2(uLamp.xz);
  float low = length(way), rise = uLamp.y / low, cover = -1.;
  way /= low;
  for (float d = .045; d < LAST && y + rise * d < .62; d *= 1.62) cover = max(cover, (topOf(q + way * d) - y - rise * d) / (.012 + .035 * d));
  return 1. - smoothstep(-.35, 1., cover);
}
// And past all that is not part of it.
float pastRest(vec3 p, float open) {
  if (open * uBeam < .0005) return open;
  open *= past(p) * (uMine > .5 ? shadeToo(p) : shade(p));
  return dot(p.xz, p.xz) < 100. ? open * pastCoil(p) : open;
}

// The light that comes back from it at q, p in the world, where its surface rises by 'slope' and is made so by 'here'. 'under': m of water
// over it; 'wet': whether water has just left it. 'net': how much of the sun's light the water above it gathers there.
vec3 surfaceOf(vec2 q, vec3 p, vec4 here, vec2 slope, float open, float under, float wet, vec2 dx, vec2 dy, float net) {
  float y = p.y, gap = .7 * (length(dx) + length(dy)), steep = length(slope);
  vec2 blots = blotches(q), bumps = vec2(0.);
  vec3 grain = grit(q, gap);
  float mottle = grain.x, sandy = smoothstep(-.008, .008, here.z - here.x + .012 * mottle + .006 * blots.x);
  float hollow = max(here.x, here.z) - here.w;             // below 0: in a hollow
  // its layers, where it is broken across them
  float edges = smoothstep(.3, .9, steep), lie = y + .06 * q.x - .03 * q.y + .006 * blots.x + .004 * mottle;
  float layers = edges * (psi(.5, lie * 105. + .7 * blots.y).x + exp(-3e3 * gap * gap) * (psi(.5, lie * 270.).x + psi(.4, lie * 610. + blots.y).x));
  vec3 coat = film(300. + 30. * blots.x + 30. * layers, .2 + .06 * blots.y) * (.6 + .08 * blots.y + .15 * mottle + .12 * layers);
  // it is cracked two ways, and here and there more
  float cracked = max(cracks(q, vec2(5.3, 1.9), 1.1 * blots.x + .5 * mottle, gap) * smoothstep(-.5, .3, blots.y), cracks(q, vec2(-2.3, 7.1), 1.3 * blots.y + .5 * mottle, gap) * smoothstep(-.3, .5, blots.x));
  cracked = max(cracked, .7 * cracks(q, vec2(11.7, -13.1), 2.2 * blots.y + 1.2 * blots.x + .6 * mottle, gap) * smoothstep(.0, .8, blots.x + blots.y));
  coat *= 1. - .6 * cracked;

  // Who grows how high up is told by how long it can do without water
  float high = y + .02 * blots.x + .016 * mottle + .1 * max(hollow, -.05);
  // where only spray gets, lichens: grey, and orange. Below them a black one, like tar
  float grey = smoothstep(.3, .37, high) * smoothstep(.25, .45, blots.y + .7 * mottle), orange = smoothstep(.34, .4, high) * smoothstep(.95, 1.08, blots.x + .6 * mottle);
  coat = mix(coat, film(300., .12) * (.8 + .2 * mottle), .62 * grey);
  coat = mix(coat, film(430., .74) * (.95 + .3 * mottle), .9 * orange);
  float tar = smoothstep(.235, .265, high) * smoothstep(.37, .31, high);
  coat = mix(coat, film(300., .2) * (.15 + .06 * mottle), .82 * tar * smoothstep(-1.1, -.4, blots.y + .7 * mottle));
  // where every tide gets, barnacles, unless it is a wall; and where it stays long, weed
  float shells = smoothstep(.05, .1, high) * smoothstep(.265, .2, high) * smoothstep(-.75, .35, blots.y + .8 * mottle + 6. * hollow) * (1. - sandy);
  float weed = smoothstep(.11, .045, high) * smoothstep(-.7, -.35, blots.x + .8 * mottle) * (1. - sandy);
  if (shells > .01) {
    float close = smoothstep(.0055, .002, gap), there = .6 * shells, dark = .3;
    if (close > 0.) {
      vec4 large = barnacles(q, .0135, shells), small = barnacles(vec2(.8 * q.x - .6 * q.y, .6 * q.x + .8 * q.y), .0082, 1.3 * shells);
      vec4 one = large.x > .3 ? large : vec4(small.xy, vec2(.8 * small.z + .6 * small.w, .8 * small.w - .6 * small.z));
      there = mix(there, one.x, close); dark = mix(dark, one.y, close);
      bumps = 1.1 * close * one.x * one.zw;
    }
    coat = mix(coat, film(296., .22) * (1.12 - .85 * dark), there);
  }
  if (weed > .01) {                                         // straps of it, combed by the last wave, lighter where they turn over
    vec2 comb = vec2(dot(q, vec2(.35, .94)), dot(q, vec2(-.94, .35)));
    float wander = 2.2 * psi(1., 7. * comb.y + 4. * comb.x + 2. * blots.x).x + 1.1 * psi(1., 19. * comb.y - 11. * comb.x).x, strands = exp(-1.6e3 * gap * gap) * (psi(.6, 118. * comb.x + 3. * wander).x + psi(.4, 211. * comb.x - 4. * wander + 1.).x);
    vec3 brown = film(438., .66) * .27, green = film(868., .6) * .4;
    coat = mix(coat, mix(brown, green, .8 * smoothstep(-.1, .9, blots.y)) * (1. + .5 * strands), .94 * weed);
    bumps += weed * .3 * strands * vec2(.35, .94);
  }
  if (under > 0.) {                                         // in a pool a pink crust, which cannot do without water at all, and tufts at its rim
    float crust = smoothstep(.01, .05, under) * smoothstep(-.5, .1, blots.y + .8 * mottle) * (1. - .85 * weed), tufts = smoothstep(.09, .02, under) * smoothstep(.3, .6, blots.x + .8 * mottle);
    coat = mix(coat, film(1008., .36) * (.74 + .16 * mottle), .72 * crust);
    coat = mix(coat, film(862., .62) * (.36 + .14 * mottle), .75 * tufts);
  }
  coat *= 1. - .42 * max(wet, .5 * step(.001, under));
  float moist = 0.;                                         // as moist as the sand of the beach at that height: see ground.js
  if (sandy > 0.) {
    moist = sandy * max(.5 * step(.001, under), max(.72 * uWeather.w, packet(120., cos(clamp(uTide - y + ${RUN}, -1., 0.)))));
    coat = mix(coat, vec3(.96, .95, .92) * (1. + .07 * (1. - moist) * mottle), sandy); // its colour is in grains()
    bumps = mix(bumps, .05 * (1. - .85 * moist) * psi(1., 88. * q.x + 31. * q.y + 2.8 * blots.x + 1.6 * blots.y + .8 * mottle).y * exp(-1.4e3 * gap * gap) * vec2(.94, .33), sandy);
  }

  slope += bumps + (1. - .7 * sandy) * grain.yz + (1. - sandy) * layers * .3 * slope / (steep + .01);
  vec2 world = turned(slope);
  vec3 n = normalize(vec3(-world.x, 1., -world.y));
  float direct = open * max(0., dot(n, uLamp)), shaded = clamp(1. + 3.4 * hollow, .52, 1.1);
  soilNear(p.xz, 0.);
  vec3 light = grains(p, n, direct, 1., moist, 0.);
  light = mix(vec3(dot(light, vec3(.3, .59, .11))), light, .55 + .45 * sandy) * coat * mix(shaded, 1., .6 * direct); // rock is not as many-coloured as sand
  return light * (1. + (net - 1.) * uBeam * direct / (uBeam * direct + .6 * uFill + .001));
}
`;

const rockMaterial = (own) => new ShaderMaterial({
  side: DoubleSide, uniforms: { ...shared, ...own },
  vertexShader: /* glsl */ `
    ${psiGLSL}${hazeGLSL}${land.glsl}
    uniform vec3 uEye, uLamp;
    varying vec3 vPos;
    varying vec4 vHaze;
    varying vec2 vOn;
    varying float vSunlit;
    ${sunlitGLSL}
    void main() {
      vOn = position.xz;
      vec4 at = modelMatrix * vec4(position.x, position.y * uPsi, position.z, 1.);
      vPos = at.xyz;
      vSunlit = sunlit(vPos);
      vHaze = haze(vPos - uEye, vSunlit);
      gl_Position = projectionMatrix * viewMatrix * at;
    }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}${lightGLSL}${airGLSL}${skyGLSL}${drops.glsl}
    uniform vec3 uEye, uLamp;
    uniform float uBeam, uTide, uTime;
    uniform vec2 uStorm, uScreen;
    uniform vec4 uGlass;
    uniform sampler2D uReflection;
    ${nets.glsl}${shedGLSL}${pastGLSL}${nearGLSL}${grainsGLSL}${coilGLSL}${wakeGLSL}${shadeGLSL}${surfaceGLSL}
    varying vec3 vPos;
    varying vec4 vHaze;
    varying vec2 vOn;
    varying float vSunlit;
    void main() {
      vec3 ray = vPos - uEye;
      float dist = length(ray), open = pastRest(vPos, vSunlit);
      vec3 v = ray / dist, p = vPos;
      vec2 q = vOn, dx = dFdx(q), dy = dFdy(q);
      vec4 here = form(q);
      float level = here.y, under = level - max(here.x, here.z), net = 1.;
      bool pool = level > -5. && under > 0.;
      vec3 up = vec3(0., 1., 0.), clear = vec3(1.);
      vec2 rings = vec2(0.);
      if (pool) {
        p.y = level;
        if (uWeather.z > 0.) rings = drops(p.xz, uTime, uWeather.z) * smoothstep(24., 6., dist);
        if (dot(p.xz, p.xz) < 64.) rings += .7 * wake(p.xz, .55, .6);
        rings += psi(.006, 41. * p.x + 23. * p.z + 3.1 * uTime).x * vec2(.87, .49) + psi(.006, -29. * p.x + 47. * p.z - 3.7 * uTime).x * vec2(-.52, .85);
        up = normalize(vec3(-rings.x, 1., -rings.y));
        // on it goes, bent, until it meets the bed
        vec3 on = refract(v, normalize(vec3(-.35 * rings.x, 1., -.35 * rings.y)), .752);
        vec2 way = back2(on.xz) / -on.y;
        float d = 0., before = 0., gap = under, step_ = (under + .05) / 5.;
        for (int i = 0; i < 9 && gap > 0.; i++) {
          before = gap; d += step_;
          here = form(q + way * d);
          gap = level - d - max(here.x, here.z);
          if (i == 4) step_ *= 1.6;
        }
        d -= step_ * clamp(-gap / max(1e-4, before - gap), 0., 1.);
        q += way * d;
        here = form(q);
        under = max(.001, level - max(here.x, here.z));
        p = vec3(p.x + on.x / -on.y * d, level - d, p.z + on.z / -on.y * d);
        clear = exp(-(d / -on.y + .6 * d) * vec3(1.15, .45, .38));
        vec2 slope, aside;
        net = mix(1., nets(p.xz + uPlot, .5 * under + .03, length(dx) + length(dy), slope, aside), .75 * smoothstep(.01, .06, under));
      } else {
        if (here.z > here.x + .034) discard;               // that is the sand of the beach, which lies there anyway
        under = 0.;
        p.y = uPsi * max(here.x, here.z);                  // (smoother than the mesh)
      }
      // which way it rises there
      vec2 e = vec2(${f(GRAIN)}, 0.);
      vec2 slope = vec2(topOf(q + e.xy) - topOf(q - e.xy), topOf(q + e.yx) - topOf(q - e.yx)) / ${f(2 * GRAIN)};
      if (open * uBeam > .0005) open *= pastRidges(q, p.y);
      float wet = pool ? 0. : max(smoothstep(.02, -.01, p.y - uTide - .06), level > -5. ? smoothstep(.022, .004, p.y - level) : 0.);
      wet = max(wet, .8 * uWeather.w);
      vec3 shine = vec3(0.);
      if (!pool && wet > .02) {                             // wet rock shines (it comes first, since a phone has few registers: see ground.js)
        vec2 fine = turned(slope + 1.5 * grit(q, .7 * (length(dx) + length(dy))).yz);
        vec3 n = normalize(vec3(-fine.x, 1., -fine.y)), r = reflect(v, n);
        shine = wet * .8 * smoothstep(.72, .97, n.y) * fresnel(max(.05, -dot(v, n)), 1.33) * air(normalize(vec3(r.x, abs(r.y) + .03, r.z)));
      }
      vec3 light = surfaceOf(q, p, here, slope, open, under, wet, dx, dy, net) * clear + shine;
      if (pool) {
        light = mix(film(640., .7) * .16 * uFill, light, clear.g);
        vec3 r = reflect(v, up);
        r.y = abs(r.y);
        float skin = fresnel(dot(v, up), 1.33);
        // what stands about it, and behind that the world
        vec4 image = textureLod(uReflection, uGlass.xy * min(gl_FragCoord.xy / uScreen + up.xz * .25, uGlass.zw), 0.);
        vec3 above = image.a * decode(image.rgb / max(image.a, .01)) + (1. - image.a) * mix(vHaze.rgb, sky(r, .00002 + .1 * dot(rings, rings)), exp(-uMist.x * dot(DENSE, THINS) / max(r.y, .004)));
        if (uStorm.x > 0.) above += (1. - image.a) * decode(image.rgb);
        vec2 way = back2(r.xz);
        float hit = 0.;
        for (float d = .05; d < 1.5 && hit <= 0.; d *= 1.6) {
          vec2 there = vOn + way * d;
          vec4 rim = form(there);
          if (max(rim.x, rim.z) > level + r.y * d) { hit = 1.; above = film(300., .2) * .1 * uFill; } // its rim, in the shade
        }
        light = mix(light, above, skin);
      }
      gl_FragColor = vec4(encode(mix(vHaze.rgb, light, vHaze.a)) + dither(gl_FragCoord.xy), 1.);
    }`,
});

/** The rock that the sea covers just now, seen through it: laid over the sea where that has been drawn already. */
const sunkMaterial = (own) => new ShaderMaterial({
  side: DoubleSide, uniforms: { ...shared, ...own }, transparent: true, depthWrite: false,
  blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
  vertexShader: /* glsl */ `
    ${psiGLSL}${hazeGLSL}${land.glsl}${water.glsl}${late.glsl}
    uniform vec3 uEye, uLamp;
    uniform float uTide;
    varying vec3 vPos;
    varying vec4 vHaze;
    varying vec3 vOn;
    varying float vSunlit;
    ${sunlitGLSL}
    void main() {
      vec2 p = (modelMatrix * vec4(position, 1.)).xz, none = vec2(0.);
      float still = uTide - land(p, none, none).x;
      SEAWARD(vec2(0., 1.), rolls)
      float level = uTide + surf(still, late(p, none, none).x, 0.).x;
      if (still > 0.) level += sea(p, none, none).x * settled(still);
      vPos = vec3(p.x, level, p.y);
      vOn = vec3(position.xz, still);
      vSunlit = sunlit(vPos);
      vHaze = haze(vPos - uEye, vSunlit);
      vec4 near = projectionMatrix * viewMatrix * vec4(mix(vPos, uEye, min(.05, .04 / max(.3, uEye.y - vPos.y))), 1.); // over the sea, whichever wave stands there
      gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.);
      gl_Position.z = near.z / near.w * gl_Position.w;
    }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}${lightGLSL}${airGLSL}
    uniform vec3 uEye, uLamp;
    uniform float uBeam, uTide, uTime;
    ${drops.glsl}${nets.glsl}${shedGLSL}${pastGLSL}${nearGLSL}${grainsGLSL}${coilGLSL}${shadeGLSL}${surfaceGLSL}
    varying vec3 vPos;
    varying vec4 vHaze;
    varying vec3 vOn;
    varying float vSunlit;
    void main() {
      vec2 q = vOn.xy, dx = dFdx(q), dy = dFdy(q);
      vec4 here = form(q);
      float depth = vPos.y - here.x;
      if (depth < 0. || (here.y > -5. && vPos.y < here.y - .004) || here.z > here.x + .03) discard;
      vec3 ray = vPos - uEye;
      float dist = length(ray), open = vSunlit;
      vec3 v = ray / dist, on = refract(v, vec3(0., 1., 0.), .752), p = vPos;
      vec2 way = back2(on.xz) / -on.y;
      float d = 0., before = 0., gap = depth, step_ = (depth + .05) / 4.;
      for (int i = 0; i < 6 && gap > 0.; i++) {
        before = gap; d += step_;
        here = form(q + way * d);
        gap = vPos.y - d - here.x;
      }
      if (gap > 0.) discard;                               // past the edge of it there is only the bed of the sea
      d -= step_ * clamp(-gap / max(1e-4, before - gap), 0., 1.);
      q += way * d;
      here = form(q);
      if (here.z > here.x) discard;
      p = vPos + on / -on.y * d;
      open = pastRest(vPos, open);
      vec2 e = vec2(${f(GRAIN)}, 0.), aside, tilt;
      vec2 slope = vec2(form(q + e.xy).x - form(q - e.xy).x, form(q + e.yx).x - form(q - e.yx).x) / ${f(2 * GRAIN)};
      if (open * uBeam > .0005) open *= pastRidges(q, p.y);
      float path = d / -on.y, net = mix(1., nets(p.xz + uPlot, d, length(dx) + length(dy), tilt, aside), .9 * exp(-.4 * d));
      vec3 light = surfaceOf(q, p, here, slope, open, d, 0., dx, dy, net) * exp(-path * vec3(.9, .42, .34));
      light = mix(film(640., .7) * .22 * uFill, light, exp(-path * .42));
      float much = uPsi * (1. - fresnel(v.y, 1.33)) * exp(-.55 * path) * smoothstep(.0, .012, d);
      gl_FragColor = vec4(encode(mix(vHaze.rgb, light, vHaze.a)), 1.) * much;
    }`,
});

export function makeRock() {
  const group = new Group(), there = new Map(), mine = { value: 0 }, nothing = { uShape: { value: null }, uTurn: { value: [1, 0] }, uMine: mine };
  let here = null, looked = null, knows = false; // you; where ledges have been looked for last; and whether any of that has come to an end
  group.add(...[rockMaterial, sunkMaterial].map((make) => standIn(make(nothing), { position: 3 })));

  /** Makes of what has been worked out what the graphics card needs, bit by bit. */
  function* build(site) {
    const made = yield* shape(site.ledge), { rock, sand, level, tread } = made, [na, nb] = MANY;
    const texels = new Uint16Array(4 * na * nb), half = DataUtils.toHalfFloat;
    for (let j = 0, n = 0; j < nb; j++) {
      for (let i = 0; i < na; i++, n++) texels.set([half(rock[n]), half(level[n]), half(sand[n]), half(tread[n])], 4 * n);
      if (j % 40 === 39) yield;
    }
    const map = new DataTexture(texels, na, nb);
    Object.assign(map, { type: HalfFloatType, magFilter: LinearFilter, minFilter: LinearFilter, needsUpdate: true });

    const shapes = [], sunk = [];
    for (const step of [1, 3]) {
      const own = new Map(), points = [], index = [], drowned = [];
      const corner = (i, j) => {
        const n = j * na + i;
        if (!own.has(n)) { own.set(n, points.length / 3); points.push(i * GRAIN - HALF[0], Math.max(rock[n], level[n]), j * GRAIN - HALF[1]); }
        return own.get(n);
      };
      for (let j = 0; j + step < nb; j += step) {
        for (let i = 0; i + step < na; i += step) {
          const four = [[i, j], [i + step, j], [i, j + step], [i + step, j + step]], at = four.map(([k, l]) => l * na + k);
          const bare = at.some((n) => rock[n] > sand[n] - 0.034), pool = at.some((n) => level[n] > rock[n]);
          if (!bare && !pool) continue;
          const [a, b, c, d] = four.map(([k, l]) => corner(k, l));
          index.push(a, c, b, b, c, d);
          if (bare && at.some((n) => rock[n] < HIGH)) drowned.push(a, c, b, b, c, d);
        }
        if (j % (20 * step) === 0) yield;
      }
      const position = new BufferAttribute(new Float32Array(points), 3);
      shapes.push(new BufferGeometry().setAttribute('position', position).setIndex(index));
      shapes.at(-1).computeBoundingBox();
      sunk.push(new BufferGeometry().setAttribute('position', position).setIndex(drowned));
      yield;
    }
    const { way } = site.ledge, own = { uShape: { value: map }, uTurn: { value: [Math.cos(way), Math.sin(way)] }, uMine: mine };
    const [mesh, over] = [new Mesh(shapes[0], rockMaterial(own)), new Mesh(sunk[0], sunkMaterial(own))];
    for (const one of [mesh, over]) { one.frustumCulled = false; one.rotation.y = -way; }
    mesh.renderOrder = -3;        // before the ground, most of which it hides
    over.renderOrder = 1.3;       // over sea and sky, under what swims in there
    Object.assign(site, made, { mesh, over, shapes, sunk, map });
    group.add(mesh, over);
  }

  /** What there is of it at an offset from you: see land.rock in world.js. */
  function at(x, z) {
    for (const { ledge, rock, sand, level, tread } of rocks.near) {
      const dx = here.x + x - ledge.x, dz = here.z + z - ledge.z, c = Math.cos(ledge.way), s = Math.sin(ledge.way), [na, nb] = MANY;
      const u = (dx * c + dz * s + HALF[0]) / GRAIN, v = (dz * c - dx * s + HALF[1]) / GRAIN, i = Math.floor(u), j = Math.floor(v);
      if (i < 0 || j < 0 || i > na - 2 || j > nb - 2) continue;
      const n = j * na + i, p = u - i, q = v - j, of = (all) => (1 - q) * ((1 - p) * all[n] + p * all[n + 1]) + q * ((1 - p) * all[n + na] + p * all[n + na + 1]);
      const stands = of(rock), lies = of(sand), water = of(level), high = Math.max(stands, lies), pool = water > NONE / 2 && water > high;
      if (!pool && stands < lies - 0.003) return null;
      const ga = ((1 - q) * (tread[n + 1] - tread[n]) + q * (tread[n + na + 1] - tread[n + na])) / GRAIN, gb = ((1 - p) * (tread[n + na] - tread[n]) + p * (tread[n + na + 1] - tread[n + 1])) / GRAIN;
      const { amplitude } = vacuum;
      return {
        high: amplitude * high, gx: amplitude * (ga * c - gb * s), gz: amplitude * (ga * s + gb * c), tread: amplitude * of(tread),
        stone: stands >= lies, level: pool ? amplitude * water : NONE,
      };
    }
    return null;
  }

  const rocks = {
    mesh: group,
    near: [],                     // ledges that can be seen, nearest first
    shaded: null,                 // the one whose shadow you see, for makeShade: { mesh, still, away }
    at,
    /** Whether there is rock or a pool at an offset from you, and no sand to lie on or to dig in. */
    covers: (x, z) => at(x, z) !== null,
    /** Whether it is the shadow of a ledge that the first map shows. */
    casts(does) { mine.value = Number(does); },

    /** Puts everything where it is, seen from where you are. */
    gather(you) {
      here = you;
      const { x, z } = you;
      if (!looked || Math.hypot(x - looked.x, z - looked.z) > AHEAD / 2) {
        looked = { x, z };
        later(function* () { yield* scout(x, z, WORKED + AHEAD); knows = true; }, true);
      }
      if (!knows) return;
      const near = ledgesNear(x, z, WORKED);
      for (const [key, site] of there) {
        if (near.some((ledge) => ledge.key === key) || !site.mesh) continue;
        group.remove(site.mesh, site.over);
        for (const one of [...site.shapes, ...site.sunk, site.map, site.mesh.material, site.over.material]) one.dispose();
        there.delete(key);
      }
      for (const ledge of near) if (!there.has(ledge.key)) {
        const site = { ledge };
        there.set(ledge.key, site);
        later(() => build(site), true);
      }
      const seen = view();
      rocks.near = near.filter(({ key, away }) => there.get(key).mesh && away < SEEN).map(({ key, away }) => {
        const site = there.get(key), { ledge, mesh, over, shapes, sunk } = site, dx = ledge.x - you.x, dz = ledge.z - you.z, which = +(away / lens.power > NEAR);
        const grown = Math.sin(Math.PI / 2 * Math.min(1, (SEEN - away) / 30)) ** 2; // out of the sand, while it is far
        mesh.geometry = shapes[which];
        over.geometry = sunk[which];
        for (const one of [mesh, over]) {
          one.position.set(dx, 0.9 * (grown - 1), dz);
          one.visible = seen(dx, dz, 13, 0, 0.5);
          one.updateMatrixWorld();
        }
        return Object.assign(site, { away, dx, dz });
      });
      const [first] = rocks.near;
      rocks.shaded = first?.away < CASTS ? { mesh: first.mesh, still: true, away: first.away } : null;
      for (const { mesh, over } of there.values()) if (mesh && !rocks.near.some((site) => site.mesh === mesh)) mesh.visible = over.visible = false;
    },
  };
  land.rock = at;
  return rocks;
}
