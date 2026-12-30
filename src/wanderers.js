import { TAU } from './psi.js';

// Three stars that are none. The first to be seen in the evening is Venus: it is close to the sun, and lit from behind, so that it is
// a small crescent, as the moon can be. Jupiter has four moons, and as you look at their paths from the side, each of them swings to
// and fro in one pure wave. Three of these keep time: while Ganymede swings once, Europa does so twice and Io four times, two octaves,
// and never do all three of them meet. And Saturn has its ring. To the naked eye they are but bright stars that do not twinkle.

const MOONS = [[5.9, 4, 0.8], [9.4, 2, 1.9], [15, 1, 0], [26.3, 0.429, 4]]; // how far out, in radii of Jupiter; how often, while the third goes round once; and from where on
const ROUND = 1500;               // s, in which that does
MOONS[2][2] = (TAU / 2 - MOONS[0][2] + 3 * MOONS[1][2]) / 2; // so that the first is always half a turn ahead of what the other two tell

/** Where Jupiter's moons are at such a time, in radii of it to the right. */
export const moonsAt = (time) => MOONS.map(([far, often, from]) => far * Math.sin(TAU * often * time / ROUND + from));
/** Where the three are among the stars: how far behind the sun, radians, and how far above the equator. */
export const WANDERERS = [[0.64, 0.2], [TAU / 2 + 0.55, -0.02], [TAU / 2 - 1.2, -0.13]];

/** Needs psiGLSL, lightGLSL, uSun and uPixel. */
export const wanderersGLSL = /* glsl */ `
uniform vec3 uWander[3];   // which way they are
uniform vec4 uMoons;       // Jupiter's, in radii of it
// Their light in a direction, through a spyglass that brings them so many times closer.
vec3 wanderers(vec3 d, float power) {
  const vec3 SIZES = vec3(.0018, .00142, .00088);          // radians, twelve to eighteen times what they should be, or nobody would see more than dots
  vec3 sum = vec3(0.);
  for (int i = 0; i < 3; i++) {
    float size = SIZES[i], cosine = dot(d, uWander[i]), reach = (i == 1 ? 28. : 4.) * size + 8. * uPixel;
    if (cosine < 1. - .5 * reach * reach) continue;
    vec3 right = normalize(cross(uWander[i], vec3(.70711, .70711, 0.))), up = cross(right, uWander[i]);
    vec2 q = vec2(dot(d, right), dot(d, up)) / size;       // in radii of it
    float fine = uPixel / size, r = length(q), disc = 1. - smoothstep(1. - 1.3 * fine, 1. + 1.3 * fine, r), seen = smoothstep(1., .3, fine);
    vec3 n = vec3(q, sqrt(max(0., 1. - r * r)));
    if (i < 2) sum += film(300., .16) * (i == 0 ? .5 : .25) * exp(-pow(r / (2.6 * fine), 2.)) * (1. - .8 * seen); // brighter than any star
    if (i == 0) {
      vec2 to = normalize(vec2(dot(uSun, right), dot(uSun, up)));
      float lit = smoothstep(-.06, .3, dot(n, vec3(.8 * to, -.6)));
      sum += film(300., .16) * mix(7., 1.1 * lit, seen) * disc;     // (a disc that you can see is not as bright as a dot is)
    } else if (i == 1) {
      float belts = .5 + .5 * psi(1., 8.6 * q.y + .5).x;
      sum += mix(film(330., .3), film(420., .5) * .7, .85 * seen * belts) * mix(4.2, .8 * (.35 + .65 * n.z), seen) * disc;
      for (int k = 0; k < 4; k++) {
        vec2 gap = (q - vec2(uMoons[k], 0.)) / max(1.2 * fine, .12);
        sum += film(330., .3) * (k == 2 ? 3.4 : 2.6) * smoothstep(1.4, 3., power) * exp(-dot(gap, gap)) * (1. - disc);
      }
    } else {
      vec2 on = vec2(.92 * q.x + .39 * q.y, .92 * q.y - .39 * q.x), flat_ = vec2(on.x, on.y / .36);
      float far = length(flat_), soft = 1.6 * fine, ring = smoothstep(1.3 - soft, 1.3 + soft, far) * (1. - smoothstep(2.27 - soft, 2.27 + soft, far));
      ring *= 1. - .7 * exp(-pow((far - 1.97) / max(.06, soft), 2.)) * step(soft, .4);
      float front = step(on.y, 0.);
      sum += film(372., .42) * mix(3.4, .8, seen) * max(disc * mix(1., .4 + .6 * n.z, seen) * (1. - front * ring * seen), .8 * ring * seen * (1. - disc * (1. - front)));
    }
  }
  return sum;
}
`;
