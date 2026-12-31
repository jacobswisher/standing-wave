import { BufferAttribute, BufferGeometry, DoubleSide, Frustum, Matrix4, Mesh, ShaderMaterial } from 'three';
import { psiGLSL, TAU } from './psi.js';
import { dimsGLSL, heapsGLSL } from './heaps.js';
import { lightGLSL, shedGLSL } from './light.js';
import { airGLSL, hazeGLSL, skyGLSL } from './sky.js';
import { shadeGLSL } from './shade.js';
import { growthGLSL, nearGLSL, soilGLSL } from './soil.js';
import { pastGLSL } from './trees.js';
import { drops, foam, late, nets, RUN, torn, water } from './water.js';
import { tracesGLSL } from './traces.js';
import { SOAK } from './weather.js';
import { sharesGLSL } from './isle.js';
import { clods, crumbs, drift, frame, jag, land, lens, LINE, ripples, seamGLSL, shared, sunlitGLSL, wrack } from './world.js';

// Land and sea are one surface: whichever wave stands higher. The mesh carries no shape of
// its own, only (ring, spoke) parameters: a fan, spread from the observer over the view.
const RINGS = 240, NEAR = 0.4, FAR = 1100;
const SPOKES = [104, 160], NARROW = 1.4; // the fewer are enough for a view less than so many radians wide
const STRETCH = Math.log(FAR / NEAR);

function parameters(rings, spokes) {
  const grid = new Float32Array((rings + 1) * (spokes + 1) * 2);
  const index = [];
  for (let r = 0, i = 0; r <= rings; r++) {
    for (let s = 0; s <= spokes; s++) {
      grid[i++] = r / rings;
      grid[i++] = s / spokes;
      if (r < rings && s < spokes) {
        const a = r * (spokes + 1) + s, b = a + spokes + 1;
        index.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('grid', new BufferAttribute(grid, 2));
  geometry.setIndex(index);
  return geometry;
}

const eyes = new Frustum(), through = new Matrix4();
const RINGS_ALIVE = 8, DIED = 5; // footfalls whose waves are still running; s after which none does
const DUG = 12;                  // holes and heaps in the sand around you

/** Needs uDug and what is in jag, all of them in `shared`. */
export const dugGLSL = /* glsl */ `
uniform vec4 uDug[${DUG}]; // x, z, height (a hole's is below 0), width
uniform int uDugs;
uniform float jagPhase[${jag.modes.length}];
// Dug sand: holes are packets of depth with steep sides, heaps are cones, and neither is quite round.
// Height, slope, how disturbed.
vec4 dug(vec2 p) {
  vec4 s = vec4(0.);
  vec2 bent = vec2(9.);
  for (int i = 0; i < uDugs; i++) {
    vec2 d = p - uDug[i].xy;
    float w = uDug[i].w, h = psi(uDug[i].z, 0.).x;
    if (dot(d, d) > 9. * w * w) continue;
    if (bent.x == 9.) bent = ${jag.modes.map((m, n) => `psi(${m.a.toFixed(4)}, dot(p, vec2(${m.kx.toFixed(5)}, ${m.kz.toFixed(5)})) + jagPhase[${n}])`).join(' + ')};
    d = (d + bent) / w;
    float r = dot(d, d);
    if (h < 0.) {
      h *= exp(-r * r);
      s += vec4(h, -4. * r * h * d / w, -h);
    } else {
      float far = sqrt(r + .02), left = 1. - far, soft = sqrt(left * left + .01);
      s += vec4(.5 * h * (left + soft), -.5 * h * (1. + left / soft) * d / (far * w), .5 * h * (left + soft));
    }
  }
  return s;
}
`;

/**
 * The light that comes back from sand at p facing n: the more sun a slope catches, the shorter the path
 * difference. direct, open: shares of the sun's light and of your lamp's that get there; wet, fresh
 * (just dug): 0..1. What else the ground there is made of has to be told before (see soil.js).
 * Needs lightGLSL, shedGLSL, soilGLSL or nearGLSL, uLamp and uBeam.
 */
export const grainsGLSL = /* glsl */ `
// Its colour, where so much of the light is the sun's: the path difference runs from none to full of it, in nm.
vec3 grainCoat(float hue, float none, float full, float deep) {
  float fair = 1. - uWeather.x, day = uHour.x * fair, blue = day * (1. - hue); // the rest by day is a blue sky's
  vec3 coat = film(mix(none, full, hue) + 150. * blue, deep * (1. - .82 * blue));
  if (hue > .78) return coat;
  // what catches half of it gets half of either light. (At dusk only more or less so: it is a sunset)
  vec3 sunny = film(mix(none, full, .78) + 33. * day, deep * (1. - .136 * day)), sky = film(none + 150. * day, deep * mix(.69, .18, day));
  return mix(coat, mix(sky, sunny, hue / .78), fair * mix(.4, 1., uHour.x));
}
vec3 grains(vec3 p, vec3 n, float direct, float open, float wet, float fresh) {
  float fill = dot(n, uLamp);
  vec2 lit = vec2(direct, max(direct, fill));     // what of the sun's light it gets, and would get if nothing stood in between
  lit *= mix(1., 1.75, uHour.x) / (lit + mix(.13, .75, uHour.x));
  fill = .5 + .5 * mix(fill, .5 * (fill + n.y), uWeather.x); // |1 + e^{iα}|² / 4: light from all around, from above if it is overcast,
  vec2 hue = mix(vec2(0., lit.y), vec2(.78), uWeather.x); // and then there is no other light, nor any shade
  float none = 625. - 100. * mix(.38, fill, .3 + .7 * uHour.w) + 45. * wet - 45. * fresh, full = none - 215. + 55. * fresh - 14. * uHour.x;
  float deep = mix(mix(.3, .58 - .11 * uHour.x, uHour.w), .2, uWeather.x);
  vec3 coat = grainCoat(hue.y, none, full, deep);
  if (lit.x < .99 * lit.y) coat = mix(grainCoat(hue.x, none, full, deep), coat, lit.x / lit.y); // half in the shade, it is half of either
  vec3 light = (coat * sandy + earthy) * (uFill * (.12 + .42 * fill) + uBeam * lit.x);
  float dusk = smoothstep(.75, .25, uFill);       // what shines by itself shows as the sky darkens
  if (dusk > 0.) light += (film(372., .55) * sandy + earthy) * (8. * dusk * shed(p, n) + 2.2 * open * torch(p, n));
  return light * (1. - .45 * max(wet, fresh));
}
`;

/** Slope of the rings your feet send out: packets that widen as they run. */
export const wakeGLSL = /* glsl */ `
uniform vec4 uFootfall[${RINGS_ALIVE}];
uniform int uFeet;
vec2 wake(vec2 p, float speed, float life) {
  vec2 slope = vec2(0.);
  for (int i = 0; i < uFeet; i++) {
    vec2 away = p - uFootfall[i].xy;
    float r = length(away) + 1e-3, age = uFootfall[i].z;
    if (age > 4. * life) break;
    float front = r - speed * age, wide = .07 + .16 * speed * age;
    float a = uFootfall[i].w * exp(-front * front / (wide * wide) - age / life) / (1. + 1.5 * r);
    slope += away / r * psi(a, 26. * front / (1. + .8 * age)).y;
  }
  return slope;
}
`;

/** Share of the lamp's light that gets past your detector to p. Needs uLamp and uAcross. */
export const coilGLSL = /* glsl */ `
uniform vec3 uRod[2];
uniform vec4 uCoil;
float pastCoil(vec3 p) {
  if (uCoil.y < -5. || abs(dot(p.xz - uCoil.xz, uAcross)) > 2.) return 1.;
  vec3 a = uRod[0] - p, u = uRod[1] - uRod[0];     // where beam and rod come closest
  float open = 1., b = dot(u, uLamp), s = clamp((b * dot(uLamp, a) - dot(u, a)) / (dot(u, u) - b * b + 1e-5), 0., 1.);
  vec3 q = a + s * u;
  float along = dot(q, uLamp);
  if (along > 0.) open *= smoothstep(.008, .016 + .008 * along, length(q - along * uLamp));
  float t = (uCoil.y - p.y) / uLamp.y;             // where it passes the coil's height
  if (t > 0.) open *= smoothstep(.008, .018, abs(length(uCoil.xz - p.xz - t * uLamp.xz) - uCoil.w));
  return open;
}
`;

/** What the wind has drawn in the sand. Needs ripples; slow: drift(p), which bends them. */
export const wrinklesGLSL = /* glsl */ `
vec2 wrinkles(vec2 p, vec4 slow, vec2 dx, vec2 dy) {
  const vec2 along = vec2(.315, .949);
  vec4 r = ripples(p + along * slow.x * 3.2, dx, dy);
  return clamp(.55 + 9. * slow.x, .15, 1.) * (r.yz + dot(r.yz, along) * 3.2 * slow.yz); // slope
}
// How much of the rain is left in it, 0..1: the hollows stay damp the longest.
float damp(float slow) { return smoothstep(0., 1., 1.5 * uWeather.w - .25 - 9. * slow * (1. - uWeather.w)); }
`;

/**
 * Sand that something keeps the light from, with all the ripples and prints it has: at p, where the land slopes by `slope`. `left`:
 * the share of the beam that still gets there, unless something else stands in its way, too. Needs lightGLSL, uLamp, uBeam and uTide.
 */
export const shadedGLSL = /* glsl */ `
${tracesGLSL}${ripples.glsl}${drift.glsl}${shedGLSL}${nearGLSL}${grainsGLSL}${wrinklesGLSL}${pastGLSL}${shadeGLSL}
vec3 shaded(vec3 p, vec2 slope, float left, out float wet) {
  if (left * uBeam > .0005) left *= past(p) * shade(p, .02);
  vec2 dx = dFdx(p.xz), dy = dFdy(p.xz);
  vec4 slow = drift(p.xz, dx, dy);
  soilNear(p.xz, slow.x);
  wet = max(packet(120., cos(clamp(uTide - p.y + ${RUN}, -1., 0.))), .72 * damp(slow.x));
  slope += .6 * slow.yz + traces(p.xz, dx, dy, length(p.xz)).yz + kinds.x * (1. - .85 * wet) * wrinkles(p.xz, slow, dx, dy);
  vec3 n = normalize(vec3(-slope.x, 1., -slope.y));
  return grains(p, n, left * max(0., dot(n, uLamp)), 1., wet, 0.);
}
`;

export function makeGround() {
  const uniforms = Object.assign(shared, {
    uReflection: { value: null },  // the mirrored world, encoded, alpha = something there
    uScreen: { value: [1, 1] },
    uGlass: { value: [1, 1, 1, 1] }, // how much of its texture the mirrored world takes up, and up to where that may be asked for, as shares of it
    uFootfall: { value: new Float32Array(RINGS_ALIVE * 4) }, // x, z, age, force
    uFeet: { value: 0 },
    uDug: { value: new Float32Array(DUG * 4).fill(1) },
    uDugs: { value: 0 },
    uRod: { value: new Float32Array(6) },  // the detector's two ends
    uCoil: { value: [0, -9, 0, 0.14] },    // its ring: centre and radius
  });

  // What the land and its reflection share.
  const fanGLSL = /* glsl */ `
    ${psiGLSL}${hazeGLSL}${land.glsl}${sharesGLSL}${growthGLSL}
    attribute vec2 grid;
    uniform vec4 uFan;
    uniform vec3 uEye, uLamp;
    uniform float uTide, uBrim;
    ${sunlitGLSL}${heapsGLSL}${dimsGLSL}
    varying vec3 vPos;      // x, z from the observer; y absolute
    varying vec4 vLand;     // height, slope, unresolved variance
    varying vec4 vHaze, vLie; // the shares of the lands, as isle() leaves them
    varying float vDepth, vSunlit, vBeach;
    varying vec2 vGrown;      // how high growth() is, and how far the next path
    // What there is to know of the land at p, once land() has been there.
    void grow(vec2 p, vec2 dx, vec2 dy) {
      vLie = lie;
      vBeach = beached;
      vGrown = vec2(0., 99.);
      if (beached < .9999 || lie.y * lie.z < .9999) vGrown = vec2(growth(p, dx, dy).x, offWay(p, dx, dy));
    }
    // Where a corner of the mesh is, and the steps to its neighbours.
    vec2 fan(out vec2 dx, out vec2 dy) {
      float heading = uFan.x + uFan.y * (grid.y - .5);
      vec2 p = grid.x == 0. ? vec2(0.) : ${NEAR} * exp(grid.x * ${STRETCH.toFixed(6)}) * vec2(sin(heading), -cos(heading));
      dx = p * ${(STRETCH / RINGS).toFixed(6)}; dy = vec2(-p.y, p.x) * uFan.y / uFan.z;
      return p - uFan.w * vec2(sin(uFan.x), -cos(uFan.x));
    }`;

  const surface = new ShaderMaterial({
    side: DoubleSide, uniforms,
    vertexShader: /* glsl */ `
      ${fanGLSL}${water.glsl}${late.glsl}${dugGLSL}
      varying vec4 vShore;    // of the still water: how deep it is, how late its waves come in, how high it stands; and how much of the swell comes in
      varying vec4 vOffing;   // and of the open sea's waves
      void main() {
        vec2 dx, dy, p = fan(dx, dy);
        vLand = land(p, dx, dy);
        grow(p, dx, dy);
        vec2 rest = rests(vLie, vBeach);
        float level = max(uTide, rest.x), far = dot(p, p);
        SEAWARD(rest, rolls)
        vOffing = offing;
        apart = max(length(dx), length(dy));
        vShore = vec4(level - vLand.x, 0., level, swell);
        if (vShore.x > -1.) vShore.y = late(p, dx, dy).x;
        if (vShore.x > -2. * RUN) {
          float gap = length(vec2(dot(vLand.yz, dx), dot(vLand.yz, dy)));
          level += surf(vShore.x, vShore.y, gap).x;
          if (vShore.x > 0.) level += sea(p, dx, dy).x * settled(vShore.x);
        }
        if (far < 256.) vLand.x += dug(p).x;
        vDepth = level - vLand.x;
        vPos = vec3(p.x, max(vLand.x, level), p.y);
        vSunlit = (far < 176400. && vDepth < 1.5 ? sunlit(vPos) : 1.) * dims(vPos);
        vHaze = haze(vPos - uEye, vSunlit);
        gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.);
      }`,
    fragmentShader: /* glsl */ `
      ${psiGLSL}${lightGLSL}${airGLSL}${skyGLSL}${water.glsl}${foam.glsl}${torn.glsl}${drops.glsl}${tracesGLSL}${ripples.glsl}${drift.glsl}${wrack.glsl}${crumbs.glsl}${clods.glsl}${seamGLSL}${dugGLSL}${soilGLSL}
      uniform vec3 uEye, uLamp, uSparkle;
      uniform float uBeam, uTide, uTime;
      uniform vec2 uStorm;
      ${nets.glsl}${shedGLSL}${pastGLSL}${grainsGLSL}${wrinklesGLSL}
      ${wakeGLSL}${coilGLSL}${shadeGLSL}
      uniform sampler2D uReflection;
      uniform vec2 uScreen;
      uniform vec4 uGlass;
      varying vec3 vPos;
      varying vec4 vLand, vHaze, vLie, vShore, vOffing;
      varying float vDepth, vSunlit, vBeach;
      varying vec2 vGrown;

      // Share of the lamp's light that gets past what lies about your feet: the detector, and heaps of
      // dug sand, on which p may lie 'own' metres high.
      float pastNear(vec3 p, float own) {
        float open = pastCoil(p), low = length(uLamp.xz), rise = uLamp.y / low;
        for (int i = 0; i < uDugs; i++) {
          vec2 d = uDug[i].xy - p.xz;
          float ahead = dot(d, uLamp.xz) / low, aside = dot(d, d) - ahead * ahead, w = uDug[i].w;
          if (uDug[i].z < 0. || aside > w * w || ahead < .3 * w) continue;
          float top = uDug[i].z * (1. - sqrt(max(0., aside)) / w);
          open *= smoothstep(.04, 0., top - max(0., own) - rise * ahead - .01);
        }
        return open;
      }

      // Small things in wet sand and water light up where you step.
      float sparks(vec2 p) {
        float sum = 0.;
        for (int i = 0; i < uFeet; i++) {
          vec2 away = p - uFootfall[i].xy;
          float r = dot(away, away), age = uFootfall[i].z;
          sum += step(.01, uFootfall[i].w) * exp(-r / (.018 + .05 * age) - 1.1 * age);
        }
        return sum;
      }

      // How rough it is, as its slope: lumps of turf and heather; the crust of salt, which grows in plates, and lifts where they meet.
      vec2 rough(vec2 p, vec4 slow, vec4 on, vec2 dx, vec2 dy, float dist) {
        vec2 slope = vec2(0.);
        float firm = kinds.z + kinds.w;
        if (firm > .02 && dist < 40.) {
          vec2 d = vec2(dFdx(on.w), dFdy(on.w));          // as high as this pixel's neighbours are
          float turn = dx.x * dy.y - dx.y * dy.x;
          slope += firm * mix(.018, .007, kinds.z / firm) * smoothstep(40., 25., dist) * clamp(vec2(d.x * dy.y - d.y * dx.y, d.y * dx.x - d.x * dy.x) / (abs(turn) < 1e-9 ? 1e-9 : turn), -40., 40.);
        }
        if (kinds.y > .02 && dist < 90.) {
          vec3 to = seam(p + 5. * slow.yz);
          float wide = .05 + .5 * (length(dx) + length(dy)), off = to.z + .05 * (on.w - .5), edge = exp(-off * off / (wide * wide)) * .05 / wide;
          sandy *= 1. + kinds.y * (.3 * edge - .09 + .16 * (on.w - .5));
          slope -= kinds.y * .036 * edge * off / (wide * wide) * to.xy;
        }
        return slope;
      }

      // (A phone has few registers. What needs many of them, the shadows, comes first. open: the share of the sun's that nothing keeps off.)
      vec3 sand(vec3 at, vec2 dx, vec2 dy, float wet, float dist, vec3 net, out float open) {
        vec3 from = at + vec3(net.x, 0., net.y);
        float direct = vSunlit, fresh = 0., crease = 0., near = length(at.xz); // from you, wherever your eyes are
        if (direct * uBeam > .0005) direct *= past(from) * shade(from, .02);
        vec4 pit = near < 16. ? dug(at.xz) : vec4(0.);
        if (near < 16. && direct * uBeam > .0005) direct *= pastNear(from, pit.x);
        open = direct;
        float deep = smoothstep(.01, .12, -pit.x);
        if (pit.w > .0004) {
          vec4 c = clods(at.xz, dx, dy);                // |ψ| is a clod, and creased where ψ is 0
          float side = c.x / sqrt(c.x * c.x + 4e-7);
          fresh = smoothstep(.002, .014, pit.w + 1.3 * abs(c.x) - .006);
          pit.yz += fresh * side * c.yz;
          crease = fresh * exp(-abs(c.x) * 900.) * smoothstep(.02, .004, length(dx) + length(dy));
        }
        vec4 trod = traces(at.xz, dx, dy, near);
        pit.xyz += trod.xyz;
        vec4 slow = drift(at.xz, dx, dy);
        vec2 slope = vLand.yz + slow.yz * .6 + pit.yz;
        if (abroad(vLie, vBeach)) {
          float large;
          vec4 on = cover(at.xz, large);
          soil(vLie, vBeach, grows(vGrown.x, slow.x) * smoothstep(-.02, .1, -vShore.x), on, trodden(vGrown.y, length(dx) + length(dy))); // (nothing grows under water)
          earthy *= .6 + .8 * large;
          wet *= 1. - .8 * kinds.y;
          direct *= 1. - .72 * wooded * smoothstep(50., 110., dist); // so far off no shadow of a tree is drawn
          slope += (1. - fresh) * rough(at.xz, slow, on, dx, dy, dist);
        }
        if (dist < 110. && kinds.x > 0.) slope += kinds.x * (1. - .9 * fresh) * (1. - .85 * wet) * (1. - .9 * min(1., trod.w)) * wrinkles(at.xz, slow, dx, dy);
        if (near < 14.) slope += .5 * wake(at.xz, 2.6, .28);
        vec3 n = normalize(vec3(-slope.x, 1., -slope.y));
        // while the sun is low it only reaches the rim of a hole
        direct *= max(0., dot(n, uLamp)) * (1. - .95 * (1. - uLamp.y) * smoothstep(.005, .045, -pit.x));
        float lamplit = 1., sheen = 0.;
        if (uTorch.w > 0. && near < 14.) {
          vec3 way = uTorch.xyz - at;                   // the coil stands in the light of its lamp
          float off = abs(length(at.xz + way.xz * (uCoil.y - at.y) / way.y - uCoil.xz) - uCoil.w);
          lamplit = 1. - smoothstep(.018, .008, off) * step(0., uCoil.y - at.y);
        }
        if (uWeather.w > 0.) {
          // the first drops of rain make dark spots, which soon run together
          float soaked = damp(slow.x);
          float early = smoothstep(.12, .02, uWeather.w - ${SOAK.toFixed(1)} * uWeather.z) * step(uWeather.w, .99);
          if (early > 0.) {
            soaked = mix(soaked, mix(spots(at.xz, uWeather.w), uWeather.w, smoothstep(3., 9., dist)), early);
          }
          soaked *= 1. - deep;
          wet = max(wet, .72 * soaked);
          sheen = soaked * (1. - fresh);
        }
        // sand from below is damp and dark, and little light finds its way into a hole
        if (fresh > 0.) dug(fresh);
        vec3 light = grains(at, n, direct, lamplit, wet, fresh);
        if (net.z != 1.) light *= 1. + (net.z - 1.) * uBeam * direct / (uBeam * direct + .6 * uFill + .001);
        if (abs(vLand.x - ${LINE}) < .08 && fresh < .9 && vShore.w > .7) { // crumbs of weed and shell, where the highest waves end
          float off = abs(vLand.x - wrack(at.xz, dx, dy).x) * 95.;
          if (off < 3.14) {
            // thicker here than there; slivers of weed lie one way or the other, and what is left of shells is smaller still
            vec2 q = at.xz;
            float line = packet(1., cos(off)) * (1. - fresh), thick = crumbs(q, dx, dy).x, blur = smoothstep(3., 11., dist), weed = 0., shell = 0.;
            if (blur < 1.) {
              const mat2 one = mat2(1.3, -1.7, .5, 4.6), other = mat2(4.2, -.7, 1.6, 1.4), small = mat2(2.1, 4.3, -4.7, 2.6);
              mat2 lie = thick > 0. ? one : other;
              weed = smoothstep(.34, .5, crumbs(lie * q, lie * dx, lie * dy).x + .5 * abs(thick));
              shell = smoothstep(.5, .6, crumbs(small * q, small * dx, small * dy).x - .55 * thick);
            }
            light *= 1. - .6 * line * mix(weed, .24, blur);
            light += film(300., .45) * (.3 * uFill + .7 * uBeam * direct) * line * mix(shell * (.75 - 1.2 * thick), .02, blur);
          }
        }
        if (near < 14. && uFill < .75) light += uSparkle * 1.6 * smoothstep(.75, .25, uFill) * wet * sparks(at.xz);
        if (sheen > .02) {                                    // a film of water shows a little of the sky
          vec3 v = normalize(vPos - uEye), r = reflect(v, n);
          light = mix(light, air(normalize(vec3(r.x, abs(r.y) + .03, r.z))), .6 * sheen * fresnel(max(.03, -dot(v, n)), 1.33));
        }
        light *= 1. - .985 * smoothstep(.02, .06, -trod.x);   // none into that of a crab
        return light * (1. - .35 * deep) * (1. - .45 * crease);
      }

      void main() {
        vec3 ray = vPos - uEye;
        float dist = length(ray), near = length(vPos.xz);
        vec3 v = ray / dist;
        vec2 p = vPos.xz, dx = dFdx(p), dy = dFdy(p);

        // The mesh is too coarse for small waves, so the waterline is found again per pixel.
        vec4 s = vec4(0.), swash = vec4(0.);
        swell = vShore.w;
        offing = vOffing;
        apart = max(length(dx), length(dy));
        float depth = vDepth, stirred = 0., gap = length(vec2(dFdx(vShore.x), dFdy(vShore.x)));
        if (vShore.x > -2. * RUN) {
          swash = surf(vShore.x, vShore.y, gap, length(vLand.yz));
          if (offing.x > .1 && vShore.x > 0. && swash.z > .01) swash.z = mix(swash.z, torn(p, swash.z, vShore.y, apart), smoothstep(0., .3, vShore.x));
          s.xyz = vec3(vShore.z + swash.x, rolling - swash.y * vLand.yz);
          if (vShore.x > 0.) {
            float rest = settled(vShore.x);
            if (rest > .012) { rest *= smoothstep(.012, .05, rest); s += sea(p, dx, dy) * vec4(vec3(rest), rest * rest); } // (they begin so gently that no line shows)
          }
          if (near < 14.) {
            vec2 rings = .55 * wake(p, 1.1, 1.3);
            s.yz += rings;
            stirred = length(rings);
          }
          if (uWeather.z > 0. && vShore.x > -.02 && dist < 24.) {
            vec2 rings = drops(p, uTime, uWeather.z) * smoothstep(24., 6., dist);
            s.yz += rings;
            stirred += .3 * length(rings);
          }
          depth = s.x - vLand.x;
        }

        // The bed is seen through the water, fading as the wave decays with depth.
        float path = max(0., depth) / max(.12, -v.y);
        vec3 net = vec3(0., 0., 1.);                    // how far aside sunlight came in, and how much of it
        float seen = 32. + 1.4 * max(0., uEye.y - 6.);   // m, how far: farther from high up
        if (depth > .01 && path < 3. && dist < seen && uBeam * vSunlit > .0005) { // (farther down there is little to see)
          vec2 slope;
          float clear = smoothstep(.01, .05, depth) * smoothstep(3., 1.8, path) * smoothstep(seen, .56 * seen, dist) * (1. - swash.z) * exp(-.4 * depth), focus = nets(p + uPlot + .7 * path * v.xz, depth, length(dx) + length(dy), slope, net.xy);
          net.z = mix(1., focus, clear);
          s.yz += .15 * clear * slope;
        }
        vec3 light = vec3(0.), clear = vec3(0.);
        float open = vSunlit;
        if ((1. - step(0., depth) * fresnel(v.y, 1.33)) * exp(-.34 * path) > .02) {
          float wet = packet(120., cos(clamp(vShore.x + RUN * swell, -1., 0.)));
          light = sand(vPos + .7 * path * vec3(v.x, 0., v.z), dx, dy, wet, dist, net, open);
          clear = exp(-path * vec3(.9, .42, .34));
        }
        light = mix(film(640., .7) * .22 * uFill, light, clear);
        thin *= smoothstep(.12, .55, length(s.yz));
        if (thin > .01) light += thin * (.45 + .55 * uHour.x) * film(785. - 70. * uHour.x, .75) * (.16 * uFill + .33 * uBeam * open * (.3 + .7 * smoothstep(-.3, .9, dot(v, uLamp)))); // through the crest of a wave
        // And a sheet of water, or the shine it left, throws back what is above it.
        float skin = depth > 0. ? 1. : .9 * swash.w;
        if (skin > .01) {
          vec3 n = normalize(vec3(-s.y, 1., -s.z)), r = reflect(v, n);
          r.y = abs(r.y);
          skin *= fresnel(dot(v, n), 1.33);
          vec4 image = textureLod(uReflection, uGlass.xy * min(gl_FragCoord.xy / uScreen + n.xz * .25, uGlass.zw), 0.);
          vec3 there = image.a * decode(image.rgb / max(image.a, .01));
          if (uStorm.x > 0.) there += (1. - image.a) * decode(image.rgb);    // northern lights hide nothing
          vec3 above = mix(vHaze.rgb, sky(r, s.w), exp(-uMist.x * dot(DENSE, THINS) / max(r.y, .004))); // through mist
          light = mix(light, there + (1. - image.a) * above, skin);
        }
        if (swash.z > .01) {
          vec2 uphill = vLand.yz / (length(vLand.yz) + .01);  // foam rides up and down with the wave
          vec3 white = foam(p - .7 * uphill * clamp(swash.x / RUN, -2., 2.), swash.z, length(dx) + length(dy));
          vec2 bumps = .0022 * white.yz + min(1., 2. * offing.x) * (s.yz + lumps);
          vec3 n = normalize(vec3(-bumps.x, 1., -bumps.y));
          float lit = open * max(0., 1. + (dot(n, uLamp) - uLamp.y) / (uLamp.y + .3)), dusk = smoothstep(.75, .25, uFill);
          vec3 shine = film(300., .46) * (.5 * uFill * (.4 + .6 * n.y) + .85 * uBeam * lit);
          if (dusk > 0.) shine += film(300., .46) * (5. * dusk * shed(vPos, n) + 1.4 * torch(vPos, n));
          light = mix(light, shine, white.x);
          light += uSparkle * white.x * (.35 + .65 * swash.z);
        }
        if (depth > 0. && uFill < .75 && near < 14.) light += uSparkle * smoothstep(.75, .25, uFill) * (2.5 * stirred + .7 * sparks(p));
        vec3 hazy = vHaze.rgb;
        if (uMist.x > 0.) hazy += uMist.x * back(v);
        gl_FragColor = vec4(encode(mix(hazy, light, vHaze.a)) + dither(gl_FragCoord.xy), 1.);
      }`,
  });

  // What water shows of the land is dim and shaken: its shape and its light will do.
  const reflection = new ShaderMaterial({
    side: DoubleSide, uniforms,
    vertexShader: /* glsl */ `
      ${fanGLSL}${water.glsl}${late.glsl}
      void main() {
        vec2 dx, dy, p = fan(dx, dy);
        vLand = land(p, dx, dy);
        grow(p, dx, dy);
        vPos = vec3(p.x, vLand.x, p.y);
        vec2 rest = rests(vLie, vBeach);
        SEAWARD(rest, rolls)
        apart = max(length(dx), length(dy));
        vDepth = max(uTide, rest.x) - vLand.x;
        if (vDepth > -2. * RUN) vDepth += surf(vDepth, late(p, dx, dy).x, length(vec2(dot(vLand.yz, dx), dot(vLand.yz, dy)))).x;
        vSunlit = (dot(p, p) < 176400. && vDepth < .5 ? sunlit(vPos) : 1.) * dims(vPos);
        vHaze = haze(vPos - uEye, vSunlit);
        gl_Position = projectionMatrix * viewMatrix * vec4(p.x, 2. * uBrim - vPos.y, p.y, 1.);
      }`,
    fragmentShader: /* glsl */ `
      ${psiGLSL}${lightGLSL}${airGLSL}
      uniform vec3 uLamp;
      uniform float uBeam, uBrim;
      ${shedGLSL}${soilGLSL}${grainsGLSL}
      varying vec3 vPos;
      varying vec4 vLand, vHaze, vLie;
      varying float vDepth, vSunlit, vBeach;
      varying vec2 vGrown;
      void main() {
        // the shore you stand on slopes down to the water, and its wet sand shows what is beyond, not itself
        if (vDepth > 0. || (vPos.y - uBrim < ${RUN} && dot(vLand.yz, vPos.xz) < 0.)) discard;
        vec3 n = normalize(vec3(-vLand.y, 1., -vLand.z));
        float wet = max(.72 * uWeather.w, packet(120., cos(clamp(uBrim - vPos.y + ${RUN}, -1., 0.))));
        if (abroad(vLie, vBeach)) soil(vLie, vBeach, grows(vGrown.x, 0.), vec4(.3, .3, .3, .5), 0.);
        vec3 light = grains(vPos, n, max(0., dot(n, uLamp)) * vSunlit, 0., wet, 0.);
        gl_FragColor = vec4(encode(mix(vHaze.rgb, light, vHaze.a)) + dither(gl_FragCoord.xy), 1.);
      }`,
  });

  const [direct, mirrored] = [surface, reflection].map((material, n) => {
    const shapes = SPOKES.map((spokes) => parameters(RINGS >> n, spokes >> n)), mesh = new Mesh(shapes[1], material);
    mesh.frustumCulled = false;
    mesh.shapes = shapes;
    return mesh;
  });

  return {
    direct, mirrored,

    /** Aims the mesh at what the camera sees; looking at your feet takes the full circle. It begins below your eyes. */
    fan(camera, { yaw, pitch, lean }) {
      const rise = Math.tan(camera.fov * TAU / 720) / lens.power;
      const reach = Math.cos(pitch) - rise * Math.abs(Math.sin(pitch));
      const spread = reach > 0.05 ? 2 * Math.atan2(rise * camera.aspect, reach) + 0.2 / lens.power : TAU, which = +(spread > NARROW);
      shared.uFan.value = [-yaw, spread, SPOKES[which], Math.max(0, -lean)];
      for (const mesh of [direct, mirrored]) mesh.geometry = mesh.shapes[which];
      if (spread < 3) return;      // then `view` in world.js has to know more
      camera.updateMatrixWorld();
      eyes.setFromProjectionMatrix(through.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      frame(eyes.planes.slice(0, 4).map(({ normal: { x, y, z }, constant }) => [x, y, z, constant]));
    },

    /** Hands over your footfalls, newest first, whose rings are still running. What else stirs the water is in rings.js. */
    ring(all, { x, z }, t) {
      const footfalls = all.slice(0, RINGS_ALIVE);
      footfalls.forEach((foot, i) =>
        shared.uFootfall.value.set([foot.x - x, foot.z - z, t - foot.at, foot.aloft ? 0 : foot.force], i * 4));
      shared.uFeet.value = footfalls.filter(({ at }) => t - at < DIED).length;
    },

    /** Hands over the holes and heaps, as [x, z, height, width]. */
    dig(packets, { x, z }) {
      shared.uDugs.value = Math.min(DUG, packets.length);
      const near = packets.length > DUG ? [...packets].sort((a, b) => Math.hypot(a[0] - x, a[1] - z) - Math.hypot(b[0] - x, b[1] - z)) : packets;
      near.slice(0, DUG).forEach(([px, pz, height, width], i) =>
        shared.uDug.value.set([px - x, pz - z, height, width], i * 4));
    },
  };
}
