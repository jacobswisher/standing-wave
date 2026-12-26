import { BufferAttribute, BufferGeometry, DataTexture, DataUtils, HalfFloatType, LinearFilter, Mesh, ShaderMaterial } from 'three';
import { mistbow, rainbow, SAMPLES, WIDEST } from './bow.js';
import { later } from './later.js';
import { banks, mistGLSL } from './mist.js';
import { Field, mode, psiGLSL } from './psi.js';
import { lightGLSL, LIGHTS } from './light.js';
import { shared } from './world.js';

// Undulatus: gravity waves in the air, made visible as rows of thin cloud. `clouds` says where
// there is any, `rows` combs it; lengths are in units of the cloud base's height.
export const clouds = new Field('clouds', [
  mode(1.00, 5.10, 0.9, { omega: 0.010 }),
  mode(0.85, 3.30, 2.3, { omega: 0.013, phase: 1 }),
  mode(0.65, 1.90, 0.2, { omega: 0.018, phase: 2 }),
  mode(0.40, 0.97, 1.7, { omega: 0.022, phase: 3 }),
]);
export const rows = new Field('rows', [
  mode(0.55, 0.210, 1.20, { omega: 0.050, skew: 0.5 }),
  mode(0.40, 0.165, 1.42, { omega: 0.060, phase: 2, skew: 0.5 }),
  mode(0.30, 0.310, 0.95, { omega: 0.040, phase: 4, skew: 0.5 }),
]);
Object.assign(shared, clouds.uniforms, rows.uniforms);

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
  vec3 light = packet(kappa, dot(d, uSun)) * share * uEmber.y * film(uEmber.z, .9);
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
${clouds.glsl}${rows.glsl}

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

vec3 sky(vec3 d, float spread) {
  vec3 light = air(d);
  // clouds lie on a plane overhead
  float up = max(d.y, 0.) + .06;
  vec2 q = d.xz / up;
  float haze = 1. - packet(60., sqrt(1. - min(1., up * up)));
  float gap = (uPixel + 2. * sqrt(spread)) * (1. + dot(q, q));  // between samples on that plane
  vec2 dx = vec2(gap, 0.), dy = vec2(0., gap);
  float cover = clouds(q, dx, dy).x;
  float comb = rows(q + vec2(.36, .93) * cover * .16, dx, dy).x;
  float veil = .5 + .5 * sin(clamp(.9 * cover, -1.57, 1.57));
  veil *= haze * veil * (.72 + .5 * comb);
  float near = packet(2.5, dot(d, uSun)), down = uHour.y;
  vec3 thin = mix(vec3(470. - 140. * near, mix(.3, .55, near), .5 + 1.35 * near * near), vec3(300., .3, 1.75 + .5 * near), uHour.x);
  vec3 lit = film(thin.x + 38. * down, thin.y) * thin.z * exp(-1.25 * down)
           + film(668., .3) * (.012 + uHour.z * (.02 + .12 * packet(5., dot(d, uMoon))));
  float side = .5 + .5 * dot(d.xz, uSun.xz) / max(1e-4, length(d.xz) * length(uSun.xz));
  float heavy = mix(uWeather.y, uWeather.x, smoothstep(.3, .87, side));
  light = mix(light, lit, clamp(.62 * veil, 0., 1.) * (1. - heavy));
  if (heavy > 0.) {
    light *= 1. + heavy * haze * (.16 * cover + .13 * comb);
    if (uHour.w > 0.) light += heavy * (1. - uWeather.x) * uHour.w * .3 * bow(d);
  }
  return light + (1. - .8 * clamp(veil, 0., 1.)) * sunlight(d, spread);
}
`;

const nightGLSL = /* glsl */ `${banks.glsl}
uniform float uTime;
uniform mat3 uStars;
uniform vec3 uEye, uShine[${LIGHTS}];
uniform vec4 uCrown[${LIGHTS}];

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

// Salt in the air scatters the light of crowns and lamps.
vec3 halo(vec3 d) {
  vec3 sum = vec3(0.);
  for (int i = 0; i < ${LIGHTS}; i++) {
    vec3 way = uCrown[i].xyz - uEye;
    float far = length(way), wide = uCrown[i].w / far + 1e-4;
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

// The moon, with its seas, lit by the sun from wherever that is now.
vec4 moon(vec3 d) {
  const float SIZE = .023;                                 // radians, five times what it should be
  if (dot(d, uMoon) < 1. - .52 * SIZE * SIZE) return vec4(0.);
  vec3 right = normalize(cross(uMoon, vec3(0., 1., 0.))), up = cross(right, uMoon);
  vec2 q = vec2(dot(d, right), dot(d, up)) / SIZE;
  float r = length(q);
  vec3 n = vec3(q, sqrt(max(0., 1. - r * r)));             // z points at you
  float sunlit = smoothstep(-.03, .22, dot(n, vec3(dot(uSun, right), dot(uSun, up), -dot(uSun, uMoon))));
  float seas = psi(.5, 3.1 * q.x + 2.3 * q.y + .4).x + psi(.45, 4.7 * q.y - 2.9 * q.x + 2.6).x
             + psi(.3, 7.9 * q.x + 5.2 * q.y + 1.).x + psi(.16, 17. * q.x - 11. * q.y).x + psi(.12, 13. * q.x + 23. * q.y).x;
  float there = 1. - smoothstep(1. - uPixel / SIZE, 1. + uPixel / SIZE, r);
  return vec4(film(300., .35) * sunlit * (1.05 - .42 * smoothstep(-.25, .75, seas)), there);
}
`;

export function makeSky() {
  const texels = new Uint16Array(8 * SAMPLES), table = new DataTexture(texels, SAMPLES, 2);
  Object.assign(table, { type: HalfFloatType, magFilter: LinearFilter, minFilter: LinearFilter });
  shared.uBow = { value: table };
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
        vec3 light = sky(d, 0.);
        float dark = 1. / (1. + 60. * dot(light, light));  // the brighter the sky, the less gets through
        if (d.y > 0. && uHour.x < 1.) {
          vec3 at = uStars * d;
          float clear = (1. - packet(9., sqrt(1. - d.y * d.y))) * dark * (1. - uWeather.x);
          vec3 way = milkyWay(at);
          light += clear * ((2.2 + 60. * way.g) * stars(at) + .085 * min(uHour.y, 3.) * way);
        }
        if (uFill < .75) light += .3 * smoothstep(.75, .25, uFill) * halo(d);
        if (uRay.w > 0.) light += rays(d);
        vec4 disc = moon(d);
        light += disc.a * disc.rgb * (.25 + .75 * dark) * (1. - .96 * uWeather.x);
        gl_FragColor = vec4(encode(mix(mist.rgb, light, mist.a)) + dither(gl_FragCoord.xy), 1.);
      }`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
}
