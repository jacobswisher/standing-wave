import {
  BufferAttribute, BufferGeometry, CustomBlending, DoubleSide, Matrix4, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, SrcColorFactor, Vector3, ZeroFactor,
} from 'three';
import { fall } from './birds.js';
import { KNOTS, LINE } from './flight.js';
import { hours } from './hours.js';
import { emission, film, lightGLSL, shedGLSL } from './light.js';
import { psiGLSL, re, TAU } from './psi.js';
import { airGLSL, hazeGLSL } from './sky.js';
import { land, mirrorGLSL, shared, sunlit, WIND } from './world.js';

// How a kite looks. Its sail is a drum with four corners. It shows one of the notes that such a drum has: where that stands
// still there is a pale line, as there would be if you had strewn sand on it. Waves of odd order, added up, run straight from
// corner to corner: that is its edge. The tail is a ribbon that waves run down on, with bows that are packets of them, and
// the string is a string.

const SPAR = 1.05, ABOVE = 0.76, BELOW = 1.5; // m, from where its two sticks cross to its corners
const AROUND = 48, OUT = 9, ALONG = 3 * (KNOTS - 1);
const POINTS = 33, NOTES = 6;    // of the string, and how many of its standing waves there are at once
const THICK = 0.0009;            // m, half of that of the string
const TOW = 0.5;                 // m, how far in front of the sail the string divides
const DISC = 0.0093;             // radians, how wide the sun is

// The notes, as [how many half waves along two sides of it, and whether the other way round adds or takes away].
const TUNED = [[1, 3, 1], [2, 4, -1], [3, 5, 1], [1, 4, -1], [2, 3, 1], [3, 4, -1]];
// The dyes: path difference in the still parts, how much more or less it is in the others, and the strength of the second beam.
const DYES = [[640, 80, 0.88], [430, 74, 0.95], [800, 74, 0.88], [962, 92, 0.92], [522, 64, 0.95]];

const quads = (index, rows, columns, from = 0) => {
  for (let i = 0; i < rows; i++) for (let j = 0; j < columns; j++) {
    const a = from + i * (columns + 1) + j, b = a + columns + 1;
    index.push(a, b, a + 1, b, b + 1, a + 1);
  }
};
function shape(...sheets) { // each: rows, columns, and what a point of it gets, given how far it is along both, 0..1
  const grid = [], index = [];
  for (const [rows, columns, point] of sheets) {
    quads(index, rows, columns, grid.length / 3);
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= columns; j++) grid.push(...point(i / rows, j / columns));
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(grid), 3));
  geometry.setIndex(index);
  return geometry;
}

const shapeGLSL = /* glsl */ `
uniform float uTime;
uniform vec4 uAir;       // how hard the wind presses on the sail; how much sun reaches it; a number of its own; whether it lies in the sand
// Its edge, a share of the way around: out to every side 1 at most.
vec2 edge(float a) {
  vec2 s = vec2(0.);
  for (float n = 1.; n < 10.; n += 2.) {
    vec2 z = psi(.8106 / (n * n), n * TAU * a);
    s += vec2(z.x, mod(n, 4.) < 2. ? z.y : -z.y);
  }
  return s;
}
// How far a place on it is bent towards you: the wind bows the one stick, bulges the cloth between both and lets its lower edges flutter.
float bulge(vec2 q) {
  float low = max(0., -q.y), far = abs(q.x) + abs(q.y);
  return -.17 * q.x * q.x - uAir.x * (.95 * abs(q.x * q.y) * (1.35 - far)
    - low * abs(q.x) * far * (psi(.1, 8. * q.y + 5. * abs(q.x) + 41. * uTime + uAir.z).x + psi(.06, 13. * q.y - 7. * q.x + 57. * uTime).x));
}
`;

const cloth = (own) => new ShaderMaterial({
  side: DoubleSide, uniforms: { ...shared, ...own },
  vertexShader: /* glsl */ `
    ${psiGLSL}${hazeGLSL}${mirrorGLSL}${shapeGLSL}
    uniform vec3 uEye, uTail[${KNOTS}];
    varying vec3 vPos, vNormal, vOn; // vOn: where on the sail, −1..1 each way, and how far down the tail; on the sail that is below 0
    varying vec4 vHaze;
    void main() {
      if (position.z < .5) {
        vec2 q = position.y * edge(position.x), e = vec2(.02, 0.);
        float tall = q.y > 0. ? ${ABOVE} : ${BELOW};
        vec3 n = vec3((bulge(q - e) - bulge(q + e)) / ${(0.04 * SPAR).toFixed(4)}, (bulge(q - e.yx) - bulge(q + e.yx)) / (.04 * tall), 1.);
        vPos = (modelMatrix * vec4(${SPAR} * q.x, tall * q.y, bulge(q), 1.)).xyz;
        vNormal = mat3(modelMatrix) * n; vOn = vec3(q, -1.);
      } else {
        float s = position.x * ${(KNOTS - 1).toFixed(1)};
        int i = min(int(s), ${KNOTS - 2});
        float f = s - float(i), s1 = position.x;
        vec3 a = uTail[max(i - 1, 0)], b = uTail[i], c = uTail[i + 1], d = uTail[min(i + 2, ${KNOTS - 1})];
        vec3 at = .5 * (2. * b + (c - a) * f + (2. * a - 5. * b + 4. * c - d) * f * f + (3. * b - a - 3. * c + d) * f * f * f);
        vec3 on = normalize(c - b + 1e-5), e1 = normalize(cross(on, vec3(.31, 1., .17))), e2 = cross(e1, on);
        // waves run down it, higher and higher
        float high = (1. - uAir.w) * s1;
        at += e1 * (psi(.17 * high, 16. * s1 - 8.5 * uTime + uAir.z).x + psi(.06 * high, 33. * s1 - 19. * uTime).x)
            + e2 * (psi(.13 * high, 19. * s1 - 10.5 * uTime + 1.).x + psi(.05 * high, 41. * s1 - 23. * uTime + uAir.z).x);
        float turned = 15. * s1 + (1. - uAir.w) * psi(1.3, 9. * s1 - 6.5 * uTime).x;
        vec3 across = cos(turned) * e1 + sin(turned) * e2;
        float wide = .011 + .105 * packet(3., cos(TAU * (8. * s1 + .2)));
        vPos = at + across * position.y * psi(wide, 0.).x;
        vNormal = cos(turned) * e2 - sin(turned) * e1; vOn = vec3(position.y, 0., s1);
      }
      vHaze = haze(vPos - uEye, 1.);
      gl_Position = projectionMatrix * viewMatrix * vec4(vPos.x, mirrored(vPos.y), vPos.z, 1.);
    }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}${lightGLSL}${airGLSL}${shedGLSL}
    uniform vec3 uEye, uLamp, uDye, uTuned, uLantern;
    uniform vec4 uAir;
    uniform float uBeam, uFine;                // uFine: how much of it a pixel covers, m
    varying vec3 vPos, vNormal, vOn;
    varying vec4 vHaze;
    // One of its notes: four waves that run across it and come back.
    float drum(vec2 q) {
      vec2 p = (vec2(q.x + q.y, q.x - q.y) + 1.) * .25 * TAU;
      float m = uTuned.x, n = uTuned.y;
      return psi(.25, m * p.x + n * p.y).x + psi(.25, m * p.x - n * p.y).x + uTuned.z * (psi(.25, n * p.x + m * p.y).x + psi(.25, n * p.x - m * p.y).x);
    }
    void main() {
      vec3 ray = vPos - uEye, v = normalize(ray), n = normalize(vNormal);
      bool behind = dot(n, v) > 0.;
      if (behind) n = -n;
      vec3 coat;
      float thin = 1., near;                   // how much light gets through; how near its lantern is
      if (vOn.z < 0.) {
        vec2 q = vOn.xy;
        float note = drum(q), gap = fwidth(note), still = note / (.045 + .7 * gap), far = abs(q.x) + abs(q.y), fine = fwidth(far);
        coat = film(uDye.x + uDye.y * note, uDye.z) * .92;
        coat = mix(coat, film(300., .42) * .95, .85 * exp(-still * still) / (1. + 9. * gap));
        float hem = smoothstep(.9 - fine, .9 + fine, far);
        coat *= 1. - .38 * hem;
        vec2 off = abs(q) * vec2(${SPAR}, q.y > 0. ? ${ABOVE} : ${BELOW});
        float stick = max(smoothstep(.009 + 1.2 * uFine, .007, off.x), smoothstep(.009 + 1.2 * uFine, .007, off.y)) * min(1., .02 / uFine);
        thin = (1. - .45 * hem) * (1. - .8 * stick);
        if (behind) coat = mix(coat, film(452., .6) * .22, .85 * stick);
        near = exp(-3.2 * dot(q, q));
      } else {
        coat = film(uDye.x + uDye.y * psi(1., 8. * .5 * TAU * vOn.z).x, uDye.z) * .92;
        near = .5 * exp(-30. * vOn.z);
      }
      float facing = dot(n, uLamp), under = .5 - .5 * n.y, sun = uAir.y;
      vec3 light = coat * (uFill * (.62 - .22 * under) + uBeam * sun * (.95 * max(0., facing) + .16 * under * max(0., uLamp.y)))
                 + coat * coat * 1.35 * thin * uBeam * sun * max(0., -facing)       // and through it, which makes it glow
                 + sun * .1 * sunlight(reflect(v, n), .012);
      float dusk = smoothstep(.75, .25, uFill);
      if (dusk > 0.) light += coat * (8. * dusk * shed(vPos, n) + uLantern * near);
      gl_FragColor = vec4(encode(mix(vHaze.rgb, light, vHaze.a)) + dither(gl_FragCoord.xy), 1.);
    }`,
});

// The string, the two short ones that it divides into, and the light of the lantern that hangs there.
const thread = (own) => new ShaderMaterial({
  side: DoubleSide, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
  uniforms: { ...shared, ...own },
  vertexShader: /* glsl */ `
    ${psiGLSL}${hazeGLSL}
    uniform vec3 uEye, uLine[${POINTS}], uEnds[3];   // uEnds: where it divides, and the two places on the sail
    uniform float uPixel;
    varying vec4 vHaze;
    varying vec4 vOn;        // where on it, −1..1 each way; how much of a pixel it covers; 1: the lantern
    void main() {
      vec3 at, on;
      float part = position.z;
      if (part < .5) {
        float s = position.x * ${(POINTS - 1).toFixed(1)};
        int i = min(int(s), ${POINTS - 2});
        on = uLine[i + 1] - uLine[i];
        at = uLine[i] + (s - float(i)) * on;
      } else if (part < 2.5) {
        on = uEnds[int(part)] - uEnds[0];
        at = uEnds[0] + position.x * on;
      } else at = uEnds[0];
      vec3 away = at - uEye;
      float far = length(away), pixel = uPixel * far;
      if (part > 2.5) {
        vec3 right = normalize(vec3(-away.z, 0., away.x) + 1e-5), up = cross(right, away / far);
        at += (right * position.x + up * position.y) * psi(max(.3, 7. * pixel), 0.).x;
        vOn = vec4(position.xy, min(1., .3 / (7. * pixel)), 1.);
      } else {
        float wide = max(${THICK}, .75 * pixel);
        at += normalize(cross(on, away) + 1e-6) * position.y * psi(wide, 0.).x;
        vOn = vec4(0., position.y, max(${THICK} / wide, .42 * exp(-far / 42.)), 0.);
      }
      vHaze = haze(at - uEye, 1.);
      gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
    }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}${lightGLSL}
    uniform vec3 uLantern;
    uniform vec4 uAir;
    uniform float uFill, uBeam;
    varying vec4 vHaze, vOn;
    void main() {
      if (vOn.w > .5) {                          // as bright in the middle as you can see, and a glow about it
        float far = dot(vOn.xy, vOn.xy);
        if (far > 1.) discard;
        vec3 light = uLantern * (2.2 * packet(60., 1. - far) + .16 * packet(5., 1. - far) * (1. - far)) * vHaze.a * (.4 + .6 * vOn.z);
        gl_FragColor = vec4(encode(light), 0.);
        return;
      }
      float share = psi(vOn.z * vHaze.a * (1. - vOn.y * vOn.y), 0.).x;
      vec3 light = film(462., .84) * (.5 * uFill + .6 * uBeam * uAir.y);
      gl_FragColor = vec4(share * encode(light), share);
    }`,
});

// Its shadow only takes light away, so that you still see the sand in it. The sun is a disc, so the farther it falls, the softer it is.
const shadow = (own) => new ShaderMaterial({
  transparent: true, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12,
  blending: CustomBlending, blendSrc: ZeroFactor, blendDst: SrcColorFactor,
  uniforms: { ...shared, ...own },
  vertexShader: /* glsl */ `
    uniform vec3 uFalls[4];      // where its middle falls, and its corners from there: to the right, up and down
    uniform float uSoft;         // how blurred its edge is, of the way from its middle
    varying vec2 vOn;
    void main() {
      vOn = position.xy * (1. + 1.4 * uSoft);
      vec3 at = uFalls[0] + vOn.x * uFalls[1] + (vOn.y > 0. ? vOn.y * uFalls[2] : -vOn.y * uFalls[3]);
      gl_Position = projectionMatrix * viewMatrix * vec4(at + vec3(0., .012, 0.), 1.);
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uLeft;          // what is left of the light in the middle of it
    uniform float uSoft, uPsi;
    varying vec2 vOn;
    void main() {
      vec2 p = abs(vec2(vOn.x + vOn.y, vOn.x - vOn.y));
      vec2 there = smoothstep(1. + uSoft, 1. - uSoft, p) - smoothstep(1. + uSoft, 1. - uSoft, 2. + p);
      gl_FragColor = vec4(mix(vec3(1.), uLeft, uPsi * there.x * there.y), 1.);
    }`,
});

let shapes = null;
const shapesOf = () => (shapes ??= {
  cloth: shape([AROUND, OUT, (a, b) => [a, b, 0]], [ALONG, 1, (a, b) => [a, 2 * b - 1, 1]]),
  thread: shape([POINTS - 1, 1, (a, b) => [a, 2 * b - 1, 0]], [1, 1, (a, b) => [a, 2 * b - 1, 1]], [1, 1, (a, b) => [a, 2 * b - 1, 2]], [1, 1, (a, b) => [2 * a - 1, 2 * b - 1, 3]]),
  shadow: shape([2, 2, (a, b) => [2 * a - 1, 2 * b - 1, 0]]),
});

const halves = Array.from({ length: NOTES }, (_, n) => Float32Array.from({ length: POINTS }, (_, i) => Math.sin((n + 1) * Math.PI * i / (POINTS - 1))));
const X = new Vector3(), Y = new Vector3(), Z = new Vector3(), way = new Vector3(), from = new Vector3(), to = new Vector3(), sag = new Vector3(), basis = new Matrix4();
/** What of some light reaches the screen: see encode in light.js. */
const shown = (light) => {
  const seen = (1 - Math.exp(-light * shared.uPupil.value)) ** (1 / 2.2);
  return seen - shared.uKeen.value * Math.sin(TAU * seen) / TAU;
};

/** The meshes of one kite, `own` is its number, 0..1. */
export function makeSail(own) {
  const [m, n, sign] = TUNED[Math.floor(own * 131) % TUNED.length], dye = DYES[Math.floor(own * 977) % DYES.length];
  const uniforms = {
    uAir: { value: [1, 1, TAU * own, 0] }, uDye: { value: dye }, uTuned: { value: [m, n, sign] }, uLantern: { value: [0, 0, 0] }, uFine: { value: 0.001 },
    uTail: { value: new Float32Array(3 * KNOTS) }, uLine: { value: new Float32Array(3 * POINTS) }, uEnds: { value: new Float32Array(9) },
    uFalls: { value: new Float32Array(12) }, uSoft: { value: 0.1 }, uLeft: { value: [1, 1, 1] },
  };
  const { cloth: a, thread: b, shadow: c } = shapesOf();
  const sail = new Mesh(a, cloth(uniforms)), line = new Mesh(b, thread(uniforms)), dark = new Mesh(c, shadow(uniforms));
  const { uAir, uTail, uLine, uEnds, uFalls, uSoft, uLeft, uLantern, uFine } = uniforms;
  for (const mesh of [sail, line, dark]) { mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; }
  line.renderOrder = 4;

  /** Where the ground stands in the way of the light that passes a corner of it, on a plane as `fall` gives it. */
  const lands = (out, [level, gx, gz], [lx, ly, lz]) => {
    const s = (out.y - level - gx * out.x - gz * out.z) / Math.max(0.03, ly - gx * lx - gz * lz);
    return out.set(out.x - s * lx, out.y - s * ly, out.z - s * lz);
  };

  return {
    sail, line, dark,
    middle: new Vector3(), facing: new Vector3(),

    /** Puts it where the kite is, whose string ends at `hand`; both are places in the world. */
    set(kite, hand, you, eye, t) {
      const { x, y, z, nose, lies, tail, pull, own: phase } = kite;
      way.set(...kite.way);
      // it leans back against the wind; and if there is none it lies on its back
      Y.set(...nose).addScaledVector(way, -0.24);
      to.set(way.x, 0, way.z).normalize();
      Y.lerp(to, lies).normalize();
      Z.copy(way).negate().addScaledVector(Y, way.dot(Y)).normalize().lerp(from.set(0, 1, 0), lies);
      X.crossVectors(Y, Z).normalize();
      Z.crossVectors(X, Y);
      const middle = this.middle.set(x - you.x, y, z - you.z);
      this.facing.copy(Z);
      sail.matrix.copy(basis.makeBasis(X, Y, Z)).setPosition(middle);
      sail.matrixWorld.copy(sail.matrix);
      const far = middle.distanceTo(eye);
      uFine.value = shared.uPixel.value * far;
      const sun = sunlit(middle.x, middle.y, middle.z);
      uAir.value = [Math.min(1.25, 0.35 + 0.16 * pull) * (1 - 0.9 * lies), sun, TAU * own, lies];
      uLantern.value = emission(598, 1).map((v) => 2.4 * hours.night * (1 + re(0.06, 5.1 * t) + re(0.05, 8.3 * t + 1)) * v);
      tail.forEach(([a, b, c], n) => uTail.value.set([a - you.x, b, c - you.z], 3 * n));
      uTail.value.set(from.copy(middle).addScaledVector(Y, -BELOW).toArray()); // it hangs on the lowest corner

      // the string: straight if it is tight, hanging if not, and always a few standing waves on it
      from.set(hand.x - you.x, hand.y, hand.z - you.z);
      to.copy(middle).addScaledVector(Z, TOW).addScaledVector(Y, 0.1);
      uEnds.value.set([...to, ...X.copy(middle).addScaledVector(Y, 0.8 * ABOVE), ...X.copy(middle).addScaledVector(Y, -0.72 * BELOW)]);
      const long = from.distanceTo(to), slack = Math.max(0, LINE - middle.distanceTo(from));
      way.subVectors(to, from).divideScalar(long);
      sag.set(0.45 * Math.cos(WIND), -1, 0.45 * Math.sin(WIND));
      sag.addScaledVector(way, -sag.dot(way)).normalize();
      X.crossVectors(way, sag);
      const deep = 0.011 * long + Math.sqrt(0.375 * long * slack), loud = 0.05 / (1 + slack);
      const waves = halves.map((_, n) => [re(loud / (n + 1), (n + 1) * 12.6 * t + 1.7 * n * n + phase), re(loud / (n + 1), (n + 1) * 12.9 * t + 2.9 * n + phase)]);
      for (let i = 0; i < POINTS; i++) {
        const s = i / (POINTS - 1);
        let down = 4 * deep * s * (1 - s), aside = 0;
        waves.forEach(([a, b], n) => { down += a * halves[n][i]; aside += b * halves[n][i]; });
        Z.lerpVectors(from, to, s).addScaledVector(sag, down).addScaledVector(X, aside);
        if (slack > 0.5 && Z.y < 12) Z.y = Math.max(Z.y, land.at(Z.x, Z.z)[0] + 0.012);
        uLine.value.set([Z.x, Z.y, Z.z], 3 * i);
      }

      // its shadow
      const lamp = shared.uLamp.value, plane = fall(middle.x, middle.y, middle.z, 3), [level, gx, gz, met] = plane;
      const beam = shared.uBeam.value * sun * Math.max(0, lamp[1]) * (met > 0 ? 1 : 0);
      dark.visible = beam > 0.01;
      if (!dark.visible) return;
      X.setFromMatrixColumn(sail.matrix, 0);
      const spots = [[0, 0], [SPAR, 0], [0, ABOVE], [0, -BELOW]].map(([a, b]) => lands(new Vector3().copy(middle).addScaledVector(X, a).addScaledVector(Y, b), plane, lamp));
      uFalls.value.set([...spots[0], ...spots.slice(1).flatMap((spot) => spot.sub(spots[0]).toArray())]);
      const away = (middle.y - level - gx * middle.x - gz * middle.z) / Math.max(0.05, lamp[1]);
      uSoft.value = Math.min(1.6, 0.03 + 0.5 * DISC * away / 0.62);
      const through = film(dye[0], dye[2]), sky = 0.5 * shared.uFill.value, all = sky + 0.9 * beam;
      uLeft.value = through.map((v) => 1 - (1 - shown(sky + 0.9 * beam * 0.32 * v) / shown(all)) / (1 + 0.6 * uSoft.value));
    },

    dispose() { for (const mesh of [sail, line, dark]) mesh.material.dispose(); },
  };
}
