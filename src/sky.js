import { BufferAttribute, BufferGeometry, DataTexture, DataUtils, HalfFloatType, LinearFilter, Mesh, ShaderMaterial } from 'three';
import { mistbow, rainbow, SAMPLES, WIDEST } from './bow.js';
import { heapsGLSL } from './heaps.js';
import { later } from './later.js';
import { banks, mistGLSL } from './mist.js';
import { moonGLSL, moonUniforms } from './moon.js';
import { psiGLSL } from './psi.js';
import { lightGLSL, LIGHTS } from './light.js';
import { wanderersGLSL } from './wanderers.js';
import { shared } from './world.js';

const STARS = 9; // plane waves; a star is wherever nearly all of them happen to agree

/** Needs psiGLSL and lightGLSL. */
export const airGLSL = /* glsl */ `
uniform vec3 uSun, uMoon;
uniform vec4 uHour;    // day, depth of the sun below the horizon, moonlight, sunlight
uniform vec4 uWeather; // heavy cloud overhead, and opposite the sun; rain; how wet it left the sand
uniform vec4 uEmber;   // how red the sky about the low sun is; the sun itself: how bright, path difference; its last light
uniform float uFill;

// Clear air. The lower and the nearer the sun you look, the shorter the path difference. By day it
// is much the same all over: blue. Once the sun is down the light ebbs away, overhead first, and
// where it went the sky glows red.
vec3 air(vec3 d) {
  float level = sqrt(max(0., 1. - d.y * d.y));             // cosine of the elevation
  float side = .5 + .5 * dot(d.xz, uSun.xz) / max(1e-4, length(d.xz) * length(uSun.xz));
  side *= side;
  float low = packet(11., level), glow = packet(7., dot(d, uSun)), down = uHour.y;
  // path difference, strength of the second beam, power
  vec3 c = vec3(648. - low * mix(150., 232., side) - (115. - 105. * uEmber.x * low) * glow + 42. * down * low,
                mix(.50, .66, side), .34 + low * mix(.52, .50, side) + (1.1 - .3 * uEmber.x) * glow);
  c.z *= exp(-down * (.75 + 1.7 * max(0., d.y) + 1.1 * (1. - side)));
  vec3 light = c.z * film(c.x, c.y);
  if (uHour.x > 0.) {
    c = vec3(652. - 16. * low - 34. * glow, mix(.58, .26, packet(4., level)), .95 + .62 * low + .6 * glow);
    light = mix(light, c.z * film(c.x, c.y), uHour.x);
  }
  float moonlit = uHour.z * (.008 + .04 * packet(24., dot(d, uMoon)) + .12 * packet(500., dot(d, uMoon)));
  light += (.008 + .013 * low + moonlit) * film(668., .5);
  // heavy cloud is grey. Under it a gap stays open where the sun is low
  float heavy = mix(uWeather.y, uWeather.x, smoothstep(.1, .75, side)) * (1. - .75 * low * side * (1. - uHour.x));
  return mix(light, film(652. - 34. * side * (1. - uHour.x), .17) * (.03 + uFill * (.5 + .34 * low)), .93 * heavy);
}

// The sun is a narrow wave packet, and so is the moon's reflection. 'spread' is the slope variance
// of the surface they are mirrored in: rough water widens them into a glitter path.
vec3 sunlight(vec3 d, float spread) {
  float kappa = 1. / (.00016 + 4. * spread), share = kappa / (kappa + 260.);
  vec3 light = packet(kappa, dot(d, uSun)) * share * uEmber.y * film(uEmber.z, mix(.9, .4, uHour.x));
  if (uEmber.w > 0.) { // the air bends green light more than red, so the green sun sets a little later
    float off = d.y - .004;
    light += packet(kappa, dot(d, normalize(vec3(uSun.x, .004, uSun.z)))) * packet(7. * kappa, 1. - .5 * off * off) * share * uEmber.w * film(1330., 1.);
  }
  if (uHour.z > 0. && spread > 1e-6) light += packet(kappa, dot(d, uMoon)) * share * 5. * uHour.z * film(300., .4);
  return light;
}
`;

/**
 * Distance: the wave decays, and the light of the air itself takes over, or of the mist in it. rgb: that light, a:
 * the share of the wave that arrives. It changes so slowly that it is worked out for corners, not for pixels. Needs
 * psiGLSL. lit: whether the sun shines there.
 */
export const hazeGLSL = /* glsl */ `${lightGLSL}${airGLSL}${mistGLSL}${banks.glsl}
vec4 haze(vec3 ray, float lit) {
  float dist = length(ray), kept = exp(-dist * (1. + 1.7 * uWeather.z) / 330.);
  vec3 light = air(normalize(vec3(ray.x, max(ray.y, .015 * dist), ray.z)));
  if (uMist.x <= 0.) return vec4(light, kept);
  // on the way there you look through the mist between two heights. What water shows of it begins at the water
  float eye = max(0., uMist.y), end = max(0., eye + ray.y), gap = uMist.z > 0. ? eye + end : end - eye;
  gap = abs(gap) < .05 ? .05 : gap;
  vec2 from = exp(-(uMist.z > 0. ? 0. : gap == .05 ? end - .05 : eye) / THINS), much = DENSE * THINS * (from - exp(-end / THINS)) / gap * dist * dist / (dist + 9.);  // (you want to see your feet)
  vec2 dx = vec2(.03 * dist, 0.), dy = dx.yx;
  float bank = exp(.8 * banks(ray.xz, dx, dy).x + .5 * banks(.5 * ray.xz, dx, dy).x);
  float through = exp(-uMist.x * (much.x * bank + much.y)), left = through * kept;
  return vec4(((1. - through) * mistlight(ray / dist, .1 + .9 * lit) + through * (1. - kept) * light) / max(1e-4, 1. - left), left);
}
`;

/** Needs airGLSL. */
export const skyGLSL = /* glsl */ `${mistGLSL}
uniform float uPixel;
uniform sampler2D uBow;                                    // what drops send back: rain, and mist
${heapsGLSL}

// The rainbow, about the point opposite the sun: where there is rain and the sun shines on it.
vec3 bow(vec3 d) {
  float angle = acos(clamp(-dot(d, uSun), -1., 1.)) / ${WIDEST.toFixed(5)};
  if (angle > 1.) return vec3(0.);
  return uPsi * uPsi * texture2D(uBow, vec2(angle, .25)).rgb * smoothstep(1., .93, angle) * smoothstep(-.02, .05, d.y);
}
// The white bow of mist, and within it the glory.
vec3 back(vec3 d) {
  float angle = acos(clamp(-dot(d, uSun), -1., 1.)) / ${WIDEST.toFixed(5)};
  if (angle > 1.) return vec3(0.);
  return uPsi * uPsi * uHour.w * .75 * texture2D(uBow, vec2(angle, .75)).rgb * smoothstep(1., .8, angle);
}
// All the mist between some height and the sky: its light, and the share of a wave that gets through.
vec4 veil(vec3 d, float height, float bank) {
  vec2 much = DENSE * THINS * exp(-max(0., height) / THINS) / max(d.y, .004);
  return vec4(mistlight(d, 1.) + back(d), exp(-uMist.x * (much.x * bank + much.y)));
}

/** 'open': how much of what is beyond the clouds you see. */
vec3 sky(vec3 d, float spread, out float open) {
  vec3 light = air(d);
  vec4 heap = heaps(d, uPixel + 2. * sqrt(spread));
  // a veil of thin cloud, all of it in the light
  float near = packet(2.5, dot(d, uSun)), down = uHour.y;
  vec3 thin = mix(vec3(470. - 140. * near, mix(.3, .55, near), .5 + 1.35 * near * near), vec3(300., .3, 1.75 + .5 * near), uHour.x);
  vec3 lit = film(thin.x + 38. * down, thin.y) * thin.z * exp(-1.25 * down)
           + film(668., .3) * (.012 + uHour.z * (.02 + .12 * packet(5., dot(d, uMoon))));
  float side = .5 + .5 * dot(d.xz, uSun.xz) / max(1e-4, length(d.xz) * length(uSun.xz));
  float heavy = mix(uWeather.y, uWeather.x, smoothstep(.3, .87, side));
  light = mix(light, lit, heap.w * (1. - heavy)) * (1. + heavy * (heap.w - .2));
  // and below it heaps. The sun makes them white, and gold when it is low. Where it does not get to they have the light of the sky. Thin rims let through what comes from behind
  lit = (mix(film(366. + 100. * uEmber.x + 30. * down, .86) * 1.8, film(300., .3) * 3.6, uHour.x) * exp(-1.25 * down) + film(668., .3) * uHour.z * (.06 + .15 * packet(5., dot(d, uMoon)))) * (1. - .94 * uWeather.x);
  light = light * (1. - heap.x) + (heap.y + 1.6 * near * near * heap.x * (1. - heap.x)) * lit
        + (.5 * heap.x + .5 * heap.z) * uFill * mix(film(662., .3) * .62, film(640., .16) * .8, uHour.x) * mix(1., .8, uWeather.x);
  if (heavy > 0. && uHour.w > 0.) light += heavy * (1. - uWeather.x) * uHour.w * .3 * bow(d);  // before all of them
  open = (1. - min(.8, 1.3 * heap.w)) * (1. - heap.x);
  return light + open * sunlight(d, spread);
}
vec3 sky(vec3 d, float spread) { float open; return sky(d, spread, open); }
`;

const nightGLSL = /* glsl */ `${banks.glsl}${moonGLSL}${wanderersGLSL}
uniform float uTime, uPower;
uniform mat3 uStars;
uniform vec3 uEye, uShine[${LIGHTS}];
uniform vec4 uLight[${LIGHTS}];

vec3 stars(vec3 d) {
  vec2 z = vec2(0.);
  for (int i = 0; i < ${STARS}; i++) {
    float n = float(i);
    float y = 1. - 2. * (n + .5) / ${STARS}.;
    vec3 k = 330. * vec3(sqrt(1. - y * y) * cos(2.39996 * n), y, sqrt(1. - y * y) * sin(2.39996 * n));
    z += psi(1. / ${STARS}., dot(k, d) + n * n + .02 * n * uTime);
  }
  float agree = dot(z, z);
  return pow(agree, 9.) * film(180. + 200. * fract(agree * 31.), .7);
}

// Through a spyglass they stay as small as they are, and there are more of them. How fast the waves fall out of step at a
// place tells where, close by, they agree best, and how well. 'fine': how many of their crests there are in a radian;
// 'few': the higher, the fewer of them are bright.
vec3 spied(vec3 d, float fine, float own, float few) {
  vec2 z = vec2(0.);
  vec3 a = vec3(0.), b = vec3(0.);
  for (int i = 0; i < ${STARS}; i++) {
    float n = float(i), y = 1. - 2. * (n + .5) / ${STARS}.;
    vec3 k = fine * vec3(sqrt(1. - y * y) * cos(2.39996 * n), y, sqrt(1. - y * y) * sin(2.39996 * n));
    vec2 w = psi(1. / ${STARS}., dot(k, d) + n * n * (1. + own) + .02 * n * uTime);
    z += w;
    a -= w.y * k;
    b += w.x * k;
  }
  float agree = dot(z, z), bends = fine * fine / 3.;
  vec3 falls = 2. * (z.x * a + z.y * b);
  falls -= d * dot(falls, d);
  float best = agree + dot(falls, falls) / (4. * bends * max(.35, agree)), off = length(falls) / (2. * bends * max(.35, best)) * uPower;
  float bright = few < 9. ? pow(.5 + .5 * psi(1., 61. * best).x, 2.5) * smoothstep(.2, .45, agree) : 1.; // of very many each has its own
  return bright * pow(min(1., best), few) * exp(-9. * 36300. * off * off) * film(180. + 200. * fract(best * 31.), .7);
}

// Our galaxy from within: a packet about a great circle, torn by lanes of dust. Every wave of the
// dust is bent by the ones before it, and finer.
vec3 milkyWay(vec3 d) {
  const vec3 pole = vec3(-.817, .077, -.572), middle = vec3(.51, .56, -.653);
  float off = dot(d, pole), dust = 0., a = .5;
  if (abs(off) > .6) return vec3(0.);
  vec3 p = 5. * d;
  for (int i = 0; i < 6; i++) {
    float bend = psi(1., p.x + 1.7 * p.y + float(i)).x, z = psi(1., p.z - .8 * p.x + 1.9 * bend).x;
    dust += a * z;
    p = 1.83 * vec3(.8 * p.x - .6 * p.z, p.y + .5 * z, .6 * p.x + .8 * p.z);
    a *= .66;
  }
  float bulge = packet(3., dot(d, middle));
  float band = packet(mix(60., 18., bulge), sqrt(1. - off * off));
  float lane = packet(420., cos(off - .05 * dust));
  float light = band * (.55 + .5 * dust) * (1. - .85 * lane) * (.45 + 1.5 * bulge);
  return max(0., light) * film(mix(640., 400., .35 + .4 * bulge), .3);
}

// Salt in the air scatters the light of lamps.
vec3 halo(vec3 d) {
  vec3 sum = vec3(0.);
  for (int i = 0; i < ${LIGHTS}; i++) {
    vec3 way = uLight[i].xyz - uEye;
    float far = length(way), wide = uLight[i].w / far + 1e-4;
    sum += uShine[i] * packet(1. / (wide * wide), dot(d, way) / far);
  }
  return sum;
}

// The two beams of a lighthouse: what the air scatters of them towards you, the more of it the
// nearer your line of sight passes by them.
uniform vec4 uRay;
uniform vec3 uRayWay;
vec3 rays(vec3 d) {
  vec3 to = uRay.xyz - uEye;
  float b = dot(d, uRayWay), s = dot(to, d), u = dot(to, uRayWay), sine = max(.001, 1. - b * b);
  float along = (b * s - u) / sine, seen = (s - b * u) / sine;     // where the two lines come closest
  if (seen < 0.) return vec3(0.);
  vec3 gap = seen * d - to - along * uRayWay;
  float wide = .3 + .02 * abs(along);
  return film(330., .35) * uRay.w * .085 * exp(-dot(gap, gap) / (wide * wide) - abs(along) / 150. - seen / 330.) / (wide * sqrt(sine));
}
`;

export function makeSky() {
  const texels = new Uint16Array(8 * SAMPLES), table = new DataTexture(texels, SAMPLES, 2);
  Object.assign(table, { type: HalfFloatType, magFilter: LinearFilter, minFilter: LinearFilter });
  Object.assign(shared, { uBow: { value: table } }, moonUniforms);
  later(function* () { // nobody sees a bow within the first seconds
    const colours = [...yield* rainbow(), ...yield* mistbow()];
    for (let i = 0; i < texels.length; i++) texels[i] = DataUtils.toHalfFloat(i % 4 === 3 ? 1 : colours[3 * (i >> 2) + i % 4]);
    table.needsUpdate = true;
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('corner', new BufferAttribute(new Float32Array([-1, -1, 3, -1, -1, 3]), 2));
  geometry.setIndex([0, 1, 2]);
  const material = new ShaderMaterial({
    uniforms: shared,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec2 corner;
      varying vec3 vDir;
      void main() {
        vec4 far = inverse(projectionMatrix) * vec4(corner, 1., 1.);
        vDir = (inverse(viewMatrix) * vec4(far.xyz / far.w, 0.)).xyz;
        gl_Position = vec4(corner, 1., 1.);
      }`,
    fragmentShader: /* glsl */ `
      ${psiGLSL}${lightGLSL}${airGLSL}${skyGLSL}${nightGLSL}
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        vec4 mist = vec4(0., 0., 0., 1.);                  // (first, while few registers are taken)
        if (uMist.x > 0.) {
          vec2 way = d.xz / max(1e-4, length(d.xz)), dx = vec2(2., 0.), dy = dx.yx;
          mist = veil(d, uMist.y, d.y < .2 ? exp((1. - 5. * d.y) * (.8 * banks(way * 50., dx, dy).x + .6 * banks(way * 160., 2. * dx, 2. * dy).x)) : 1.);
        }
        float open;
        vec3 light = sky(d, 0., open);
        float dark = 1. / (1. + 60. * dot(light, light));  // the brighter the sky, the less gets through
        vec4 disc = moon(d, uPower);
        if (d.y > 0. && uHour.x < 1.) {
          vec3 at = uStars * d, way = milkyWay(at), many = uPower > 1. ? (1. + .5 * (uPower - 1.)) * (spied(at, 330., 0., 9.) + .3 * smoothstep(1.2, 4., uPower) * spied(at, 810., .37, 9.)) : stars(at);
          float fades = smoothstep(3.2, 6.5, uPower);
          if (fades > 0. && way.g > .004) { many += fades * way.g * (26. * spied(at, 1700., .71, 6.) + 34. * spied(at, 3100., .19, 6.)); way *= 1. - .55 * fades; } // the Milky Way is nothing but stars
          float open_ = dark * (1. - uWeather.x) * open * (1. - disc.a), level = sqrt(1. - d.y * d.y);
          light += open_ * ((1. - packet(9., level)) * ((2.2 + 60. * way.g) * many + .085 * min(uHour.y, 3.) * way) + (1. - packet(60., level)) * wanderers(d, uPower));
        }
        if (uFill < .75) light += .3 * smoothstep(.75, .25, uFill) * halo(d);
        if (uRay.w > 0.) light += rays(d);
        light += disc.a * disc.rgb * (.25 + .75 * dark) * (1. - .96 * uWeather.x) * open;
        gl_FragColor = vec4(encode(mix(mist.rgb, light, mist.a)) + dither(gl_FragCoord.xy), 1.);
      }`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
}
