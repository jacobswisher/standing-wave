import { TAU } from './psi.js';

// The moon, as it is: its seas and its largest craters are where they really are. Each sea is a wave packet on a sphere, dark where
// it is high, and their shores are bent by a few longer waves; each crater is one wave that runs outwards from its middle, a bowl,
// a wall and what fell down behind it. With the naked eye you see the seas. Through a spyglass (see spyglass.js) you see mountains,
// where the sun has just risen or is about to set there, and the rays about its youngest craters.

const RADIUS = 1737;              // km
/** Where that is on it: to the right, up and towards you, as it hangs in the south. Degrees north and east. */
const place = (north, east) => { const [a, b] = [north, east].map((v) => TAU * v / 360); return [Math.cos(a) * Math.sin(b), Math.sin(a), Math.cos(a) * Math.cos(b)]; };

// north, east, and how far they reach, degrees
const SEAS = [
  [33, -17, 18], [27.5, 18, 10.5], [10, 30, 11.5], [2, 40, 7], [17, 58.5, 7], [-6, 51, 9], [-15, 35, 5.4], [-20, -15, 9.5], [-24.4, -39, 6.4], [-9, -24, 7],
  [7, -31, 9], [32, -56, 13], [12, -53, 14], [-3, -46, 9], [57, -24, 5.5], [57, -6, 5], [55, 13, 5], [13, 4, 4.4], [2, 1, 3], [-5.2, -68.6, 3.4],
];
// north, east, and how wide they are, km. The first four are the youngest, and have rays.
const CRATERS = [
  [-43.3, -11.4, 85], [9.7, -20, 93], [8.1, -38, 32], [23.7, -47.4, 40],
  [-58.4, -14.4, 225], [-49.5, -21.7, 145], [-50, -6.2, 163], [-9.2, -1.8, 153], [-13.4, -2.8, 119], [-18.2, -1.9, 96], [14.5, -11.3, 58], [51.6, -9.3, 101], [29.7, -4, 83],
  [50.2, 17.4, 87], [44.3, 16.3, 67], [31.8, 29.9, 95], [46.7, 44.4, 87], [46.7, 39.1, 69], [27.7, 55.5, 126], [-8.9, 61.1, 132], [-16.4, 61.6, 131], [-25.1, 60.4, 177], [-36, 60.6, 125],
  [-11.4, 26.4, 100], [-13.2, 24, 98], [-18, 23.6, 100], [-29.7, 32.2, 88], [-21.2, 33, 124], [-41.8, 14, 114], [-41.1, 6, 126], [-33, 0.7, 132], [-32.5, -5.2, 234],
  [-44.4, -54.6, 227], [-17.5, -39.9, 110], [-5.5, 4.8, 151], [-11.3, 4.1, 129], [-44.9, 41.5, 190], [53.6, 56.5, 125], [-67.2, 4.4, 95], [-23.7, 16.7, 98], [-54.7, 33.8, 126], [-60.5, -27.8, 110],
];
const YOUNG = 4, WIDER = 1.2;     // so much wider than they are, or you would hardly see them

export const moonUniforms = {
  uSeas: { value: SEAS.flatMap(([north, east, far]) => [...place(north, east), Math.LN2 / (1 - Math.cos(TAU * far / 360))]) },
  uCraters: { value: CRATERS.flatMap(([north, east, wide]) => [...place(north, east), WIDER * wide / 2 / RADIUS]) },
};

/** Needs psiGLSL, lightGLSL, and uSun, uMoon and uPixel. */
export const moonGLSL = /* glsl */ `
uniform vec4 uSeas[${SEAS.length}];       // which way, and how narrow the packet is
uniform vec4 uCraters[${CRATERS.length}]; // which way, and how far to its wall
// Its light in a direction, and how much of that direction it covers. 'power': through how strong a spyglass you look.
vec4 moon(vec3 d, float power) {
  const float SIZE = .023;                                 // radians, five times what it should be
  if (dot(d, uMoon) < 1. - .52 * SIZE * SIZE) return vec4(0.);
  vec3 right = normalize(cross(uMoon, vec3(.70711, .70711, 0.))), up = cross(right, uMoon); // its north is that of the sky
  vec2 q = vec2(dot(d, right), dot(d, up)) / SIZE;
  float r = length(q), fine = uPixel / SIZE;
  vec3 n = vec3(q, sqrt(max(0., 1. - r * r))), sun = vec3(dot(uSun, right), dot(uSun, up), -dot(uSun, uMoon)); // z points at you
  // its seas, and the hills between them
  vec2 a = psi(1., 9.1 * n.x + 5.3 * n.y + 2.1 * n.z), b = psi(1., 14.7 * n.y - 8.3 * n.x + 1.7 * a.x), c = psi(1., 31. * n.x + 23. * n.z + 1.9 * b.x), e = psi(1., 47. * n.y - 38. * n.x + 1.6 * c.x);
  vec3 bent = normalize(n + vec3(.035 * a.x + .02 * c.x, .035 * b.x + .02 * e.x, 0.));
  float sea = 0.;
  for (int i = 0; i < ${SEAS.length}; i++) sea += packet(uSeas[i].w, dot(bent, uSeas[i].xyz));
  sea = smoothstep(.3, .75, sea);
  float pale = 1. - .62 * sea + (.07 * c.x + .07 * e.x) * (1. - .6 * sea);
  vec3 lean = (1. - .8 * sea) * .16 * exp(-900. * fine * fine) * vec3(c.y - e.y, c.y + e.y, 0.);
  for (int i = 0; i < ${CRATERS.length}; i++) {
    vec3 to = n - uCraters[i].xyz;
    float wide = uCraters[i].w, far = length(to);
    if (i < ${YOUNG} && far < 26. * wide) {                // what flew out of it lies about it in rays
      float way = atan(dot(to, vec3(-.6, .8, 0.)), to.x), turn = float(i) * 1.7;
      vec2 ray = psi(.5, 7. * way + turn + 1.3 * psi(1., 3. * way + turn).x) + psi(.5, 12. * way - turn);
      pale += (i < 1 ? .62 : .5) * (.25 + .75 * smoothstep(-.2, .9, ray.x)) * exp(-far / (i < 1 ? .3 : .13)) * smoothstep(.6, 1.6, far / wide);
    }
    far /= wide;
    if (far > 2.2) continue;
    float seen = exp(-pow(2.2 * fine / wide, 2.));
    lean -= to / (far * wide + 1e-4) * seen * psi(1.1 * exp(-.8 * far * far), .5 * TAU * far * far).y;
    pale -= .12 * seen * smoothstep(1., .5, far);
  }
  // Dust throws light back where it came from: when it is full, it is as bright at its rim as in its middle.
  float falls = dot(normalize(n + lean), sun), level = dot(n, sun), lit = max(0., falls) / (max(0., falls) + .55 * n.z + .08) * smoothstep(-.02, .1, level);
  float there = 1. - smoothstep(1. - fine, 1. + fine, r);
  vec3 light = film(mix(300., 320., sea), .35) * 1.5 * lit * pale + film(640., .3) * .02 * uPsi; // (and a little of what the sea here sends up there)
  return vec4(light * mix(1., 2.1, smoothstep(1., 4., power)), there); // (your pupils close: see spyglass.js)
}
`;
