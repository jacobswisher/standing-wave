import { BufferAttribute, BufferGeometry, Mesh, ShaderMaterial } from 'three';
import { Field, mode, psiGLSL } from './psi.js';
import { lightGLSL } from './light.js';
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

export const skyGLSL = /* glsl */ `
uniform vec3 uSun;
uniform float uTime, uPixel;
${clouds.glsl}${rows.glsl}

// Clear air. The lower and the nearer the sun you look, the shorter the path difference.
vec3 air(vec3 d) {
  float level = sqrt(max(0., 1. - d.y * d.y));             // cosine of the elevation
  float toSun = dot(d, uSun);
  float side = .5 + .5 * dot(d.xz, uSun.xz) / max(1e-4, length(d.xz) * length(uSun.xz));
  side *= side;
  float low = packet(11., level);
  float glow = packet(7., toSun);
  float nm = 648. - low * mix(150., 232., side) - 115. * glow;
  float power = .34 + low * mix(.52, .50, side) + 1.1 * glow;
  return power * film(nm, mix(.50, .66, side));
}

// The sun is a narrow wave packet. 'spread' is the slope variance of the surface it is
// mirrored in: rough water widens it into a glitter path.
vec3 sunlight(vec3 d, float spread) {
  float kappa = 1. / (.00016 + 4. * spread);
  float core = packet(kappa, dot(d, uSun));
  return core * (kappa / (kappa + 260.)) * 26. * film(300., .9);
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
  float near = packet(2.5, dot(d, uSun));
  vec3 lit = film(470. - 140. * near, mix(.3, .55, near)) * (.5 + 1.35 * near * near);
  light = mix(light, lit, clamp(.62 * veil, 0., 1.));
  return light + (1. - .8 * clamp(veil, 0., 1.)) * sunlight(d, spread);
}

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
`;

export function makeSky() {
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
      ${psiGLSL}${lightGLSL}${skyGLSL}
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        vec3 light = sky(d, 0.);
        light += 2.2 * stars(d) * (1. - packet(9., sqrt(1. - d.y * d.y))) * (1. - packet(1.5, dot(d, uSun)));
        gl_FragColor = vec4(encode(light) + dither(gl_FragCoord.xy), 1.);
      }`,
  });
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
}
