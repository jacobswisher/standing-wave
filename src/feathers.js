import { BufferAttribute, DoubleSide, Group, InstancedBufferGeometry, Mesh, ShaderMaterial } from 'three';
import { BIRDS } from './forms.js';
import { shadedGLSL } from './ground.js';
import { film, lightGLSL, shedGLSL } from './light.js';
import { psiGLSL, TAU } from './psi.js';
import { triangles, weave } from './sheets.js';
import { airGLSL, hazeGLSL } from './sky.js';
import { makeSlots, send } from './slots.js';
import { pastGLSL } from './trees.js';
import { land, shared } from './world.js';

// How birds look, in the air and on their feet, and crabs. What they do is told in birds.js and crabs.js.

/** The colour of a path difference (see light.js), made so bright. */
const tint = (nm, v, bright) => {
  const colour = film(nm, v), most = Math.max(...colour);
  return colour.map((c) => bright * c / most);
};
const WHITE = tint(296, 0.2, 0.95), PALE = tint(600, 0.08, 0.7), GREY = tint(630, 0.13, 0.42), BLACK = tint(560, 0.2, 0.045);
const SAND = tint(350, 0.22, 0.52), DUSKY = tint(400, 0.2, 0.2), YELLOW = tint(405, 0.95, 0.85), FLESH = tint(455, 0.5, 0.62);
const STRAW = tint(372, 0.42, 0.66), IVORY = tint(330, 0.3, 0.86);

// Each part's colour, given where on it a point lies: x along the animal, y up, r away from its middle, m,
// and whether that side looks up.
const COATS = {
  gull: {
    body: () => WHITE, beak: () => YELLOW, leg: () => FLESH, foot: () => FLESH,
    wing: ({ r, upper }) => (r > 0.47 ? (r > 0.61 ? WHITE : BLACK) : upper ? GREY : PALE),
    folded: ({ x }) => (x < -0.17 ? BLACK : GREY),
  },
  sanderling: {
    body: ({ x, y, upper }, rest) => (upper && y > (rest ? 0.072 : 0.004) ? (x < -0.05 ? DUSKY : SAND) : WHITE),
    beak: () => BLACK, leg: () => BLACK,
    wing: ({ x, r, upper }) => (upper ? (r > 0.03 && r < 0.13 && x < 0.012 ? WHITE : DUSKY) : WHITE), // a white bar along it
    folded: ({ x }) => (x < -0.07 ? BLACK : SAND),
  },
  crab: {
    shell: ({ x, y, r, upper }) => (!upper ? IVORY : y > 0.026 && Math.abs(x + 0.004) < 0.004 && r > 0.004 && r < 0.011 ? DUSKY : r > 0.017 ? SAND : STRAW),
    walker: ({ r }) => (r > 0.054 ? SAND : STRAW), claw: () => IVORY, stalk: ({ y }) => (y > 0.0355 ? BLACK : STRAW),
  },
};
// How high the hips are, how far out the shoulders, how long a wing is from there, and an eye, at rest and in
// the air: how far ahead, how high, how far out at least, how large.
const BUILD = {
  gull: { hinge: [0.14, 0.03, 0.61], eye: [0.106, 0.309, 0.014, 0.0046], flying: [0.159, 0.018, 0.014, 0.0046] },
  sanderling: { hinge: [0.05, 0.012, 0.185], eye: [0.0535, 0.1015, 0.006, 0.0027], flying: [0.056, 0.0095, 0.006, 0.0027] },
  crab: { hinge: [0.018, 0, 1], eye: [0, 0, 9, 0] },
};
// The first number of each kind of limb: they are counted on from there, first the one on its right, then on its left.
const LIMBS = { wing: 1, leg: 2, foot: 2, walker: 4, claw: 12 };

function shape(kind, rest) {
  const geometry = new InstancedBufferGeometry(), skins = BIRDS[rest ? `${kind} at rest` : kind].map((skin) => weave(skin));
  const count = skins.reduce((sum, { size }) => sum + size, 0), position = new Float32Array(count * 3), limb = [], coat = [], index = [];
  const counted = {};
  let start = 0;
  for (const skin of skins) {
    skin.sum(0, position, start);
    // outwards is where the volume is not
    const own = triangles(skin, start), [x, y, z] = [0, 1, 2].map((k) => (n) => position[3 * n + k]);
    let volume = 0;
    for (let i = 0; i < own.length; i += 3) {
      const [a, b, c] = own.slice(i, i + 3);
      volume += x(a) * (y(b) * z(c) - z(b) * y(c)) + y(a) * (z(b) * x(c) - x(b) * z(c)) + z(a) * (x(b) * y(c) - y(b) * x(c));
    }
    if (volume < 0) own.reverse();
    for (const n of own) index.push(n);
    const at = LIMBS[skin.coat] ?? 0, same = counted[skin.coat] = (counted[skin.coat] ?? -1) + 1;
    for (let n = 0; n < skin.size; n++) limb.push(at > 1 ? at + same : at);
    skin.start = start;
    start += skin.size;
  }
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const { normal } = geometry.attributes;
  for (const skin of skins) for (let n = skin.start; n < skin.start + skin.size; n++) {
    const [x, y, z] = position.subarray(3 * n, 3 * n + 3);
    coat.push(...COATS[kind][skin.coat]({ x, y, r: Math.abs(z), upper: normal.getY(n) > 0 }, rest));
  }
  geometry.setAttribute('limb', new BufferAttribute(new Float32Array(limb), 1));
  geometry.setAttribute('coat', new BufferAttribute(new Float32Array(coat), 3));
  return geometry;
}

const moveGLSL = /* glsl */ `
attribute vec4 place;   // where it is, and how large
attribute vec4 pose;    // which way it looks (cosine, sine), how far up, and how far it leans over
attribute vec4 beat;    // of its wings or legs: phase, how far; how high it holds the wings, or the phase of its claws; how much sun it gets
attribute vec4 fall;    // the plane its shadow falls on, y = x + y·X + z·Z, and how dark that is: below 0 on rock
attribute float limb;   // 0: body, 1: wing, 2 and 3: a leg, 4 to 11: a crab's, 12 and 13: a claw
uniform vec3 uHinge;    // how high its hips are if it stands, how far out its shoulders, how long its wings
vec2 turned(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }
/** Where a point of it is now, and which way it faces. */
vec3 move(out vec3 n) {
  vec3 p = position;
  vec2 hips = vec2(0., uHinge.x);
  n = normal;
  if (limb == 1.) {        // a wave runs out along the wing, and bends it
    float side = p.z < 0. ? -1. : 1., r = max(0., side * p.z - uHinge.y);
    float a = beat.z + psi(beat.y, beat.x - 1.3 * r / uHinge.z).x;
    vec2 q = turned(vec2(r, p.y), a), m = turned(vec2(side * n.z, n.y), a);
    p.z = side * (min(side * p.z, uHinge.y) + q.x); p.y = q.y;
    n.z = side * m.x; n.y = m.y;
  }
  if (limb > 11.5) {       // claws bring food to the mouth, one after the other
    float lift = max(0., psi(1., beat.z + (limb - 12.) * .5 * TAU).x) * smoothstep(.014, .05, p.x);
    p += lift * vec3(-.014, .012, 0.);
  } else if (limb > 3.5) { // a crab's legs reach out and pull. Of any two that are neighbours only one is in the air
    float left = mod(limb, 2.), out_ = smoothstep(.015, .06, abs(p.z));
    vec2 z = psi(1., beat.x + (floor(.5 * limb) + left) * .5 * TAU);
    p.z += beat.y * z.x * out_;
    p.y += .55 * beat.y * max(0., -z.y) * out_;
  }
  if (limb > 1.5 && limb < 3.5) { // one leg swings forward while the other pushes back
    vec2 z = psi(1., beat.x + (limb - 2.) * .5 * TAU);
    p.xy = hips + turned(p.xy - hips, beat.y * z.x);
    p.y += .3 * uHinge.x * beat.y * max(0., -z.y);
  } else {
    p.xy = hips + turned(p.xy - hips, pose.z); n.xy = turned(n.xy, pose.z);
  }
  p.yz = turned(p.yz, pose.w); n.yz = turned(n.yz, pose.w);
  p.xz = p.xz * pose.x + vec2(-p.z, p.x) * pose.y;
  n.xz = n.xz * pose.x + vec2(-n.z, n.x) * pose.y;
  return place.xyz + p * place.w * uPsi;
}
`;

const hinge = (kind, rest) => ({ value: rest ? BUILD[kind].hinge : [0, ...BUILD[kind].hinge.slice(1)] });
const known = (kind, rest) => Boolean(BIRDS[rest ? `${kind} at rest` : kind]);

const feathers = (kind, rest) => new ShaderMaterial({
  uniforms: { ...shared, uHinge: hinge(kind, rest), uGaze: { value: rest ? BUILD[kind].eye : BUILD[kind].flying } },
  side: DoubleSide,
  vertexShader: /* glsl */ `
    ${psiGLSL}${hazeGLSL}${moveGLSL}
    uniform vec3 uEye;
    attribute vec3 coat;
    attribute float level;   // of the wet sand or the water that mirrors it
    uniform float uMirror;
    varying vec3 vPos, vNormal, vCoat, vAt;
    varying vec2 vSpot;      // how much sun it gets, and how much light gets through it
    varying vec4 vHaze;
    void main() {
      vPos = move(vNormal); vCoat = coat; vAt = position;
      vSpot = vec2(beat.w, limb == 1. ? 1. : 0.); vHaze = haze(vPos - uEye, 1.);
      vec3 at = vPos;
      if (uMirror < 0.) at.y = 2. * level - at.y;
      gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
    }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}${lightGLSL}${airGLSL}
    uniform vec3 uLamp;
    uniform vec4 uGaze;
    uniform float uBeam;
    ${shedGLSL}${pastGLSL}
    varying vec3 vPos, vNormal, vCoat, vAt;
    varying vec2 vSpot;
    varying vec4 vHaze;
    void main() {
      vec3 n = normalize(vNormal);
      float facing = dot(n, uLamp), direct = max(0., facing) * vSpot.x, under = .5 - .5 * n.y;
      if (direct * uBeam > .0005) direct *= past(vPos);
      float eye = distance(vAt.xy, uGaze.xy), gap = fwidth(eye) + 1e-5, side = abs(vAt.z);
      vec3 coat = psi(1., 0.).x * vCoat * (1. - .95 * smoothstep(uGaze.w + gap, uGaze.w - gap, eye) * step(uGaze.z, side) * step(side, .03));
      // the sand below throws light at its belly, and a wing lets some of it through
      vec3 light = coat * (uFill * (.62 - .3 * under) + uBeam * (.95 * direct + vSpot.x * (.16 * under * max(0., uLamp.y) + .34 * vSpot.y * max(0., -facing))));
      float dusk = smoothstep(.75, .25, uFill);
      if (dusk > 0.) light += coat * (8. * dusk * shed(vPos, n) + 1.6 * torch(vPos, n));
      gl_FragColor = vec4(encode(mix(vHaze.rgb, light, vHaze.a)) + dither(gl_FragCoord.xy), 1.);
    }`,
});

// The shadow of a bird is the bird, moved along the beam until it meets the plane, and then on to where the land really is.
const shadow = (kind, rest) => new ShaderMaterial({
  uniforms: { ...shared, uHinge: hinge(kind, rest) },
  side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8,
  vertexShader: /* glsl */ `
    ${psiGLSL}${hazeGLSL}${land.glsl}${moveGLSL}
    uniform vec3 uEye, uLamp;
    varying vec3 vPos;
    varying vec2 vSlope, vDark;
    varying vec4 vHaze;
    void main() {
      vec3 n, p = move(n), ground = fall.xyz;   // how high it is under you, and its slope
      vec2 q = p.xz, was;
      float s = max(0., p.y - ground.x - dot(ground.yz, q)) / max(.03, uLamp.y - dot(ground.yz, uLamp.xz));
      q -= s * uLamp.xz;
      if (fall.w > .01 && dot(q, q) < 900.) for (int i = 0; i < 2; i++) {
        ground = land(q, vec2(0.), vec2(0.)).xyz; was = q;
        s = max(0., s + (p.y - s * uLamp.y - ground.x) / max(.03, uLamp.y - dot(ground.yz, uLamp.xz)));
        q = p.xz - s * uLamp.xz; ground.x -= dot(ground.yz, was);
      }
      vPos = vec3(q.x, ground.x + dot(ground.yz, q) + .003, q.y);
      vSlope = ground.yz;
      vDark = vec2(.82 * abs(fall.w), beat.w); vHaze = haze(vPos - uEye, 1.);
      gl_Position = abs(fall.w) > .01 ? projectionMatrix * viewMatrix * vec4(vPos, 1.) : vec4(0., 0., -9., 1.);
    }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}${lightGLSL}${airGLSL}
    uniform vec3 uEye, uLamp;
    uniform float uBeam, uTide;
    ${shadedGLSL}
    varying vec3 vPos;
    varying vec2 vSlope, vDark;
    varying vec4 vHaze;
    void main() {
      vec3 v = normalize(vPos - uEye);
      float wet;
      vec3 light = shaded(vPos, vSlope, (1. - vDark.x) * vDark.y, wet);
      light = mix(light, air(normalize(vec3(v.x, abs(v.y), v.z))), .5 * wet * fresnel(v.y, 1.33));  // wet sand shines
      gl_FragColor = vec4(encode(mix(vHaze.rgb, light, vHaze.a)) + dither(gl_FragCoord.xy), 1.);
    }`,
});

/** A flock of up to `most` animals of a kind. put() adds one to what is drawn next. */
export function makeFeathers(kind, most) {
  const mesh = new Group(), darkness = new Group();
  const [flying, resting] = [false, true].map((rest) => {
    if (!known(kind, rest)) return null;
    const geometry = shape(kind, rest), slots = makeSlots(geometry, most, { place: 4, pose: 4, beat: 4, fall: 4, level: 1 });
    const drawn = new Mesh(geometry, feathers(kind, rest)), dark = new Mesh(geometry, shadow(kind, rest));
    drawn.frustumCulled = dark.frustumCulled = drawn.matrixAutoUpdate = dark.matrixAutoUpdate = false;
    mesh.add(drawn);
    darkness.add(dark);
    return { drawn, dark, geometry, slots, count: 0 };
  });
  const both = [flying, resting].filter(Boolean);
  return {
    mesh, darkness,
    clear() { for (const flock of both) flock.count = 0; },
    put({ rest, at, size = 1, way, pitch = 0, roll = 0, phase = 0, swing = 0, hold = 0, sun = 1, fall: [high, gx, gz, dark, rock] = [0, 0, 0, 0], level = 0 }) {
      const flock = rest ? resting : flying, n = flock.count++, { slots } = flock;
      slots.place.setXYZW(n, ...at, size);
      slots.pose.setXYZW(n, Math.cos(way), Math.sin(way), pitch, roll);
      slots.beat.setXYZW(n, phase % TAU, swing, hold, sun);
      slots.fall.setXYZW(n, high, gx, gz, rock ? -dark : dark);
      slots.level.setX(n, level);
    },
    done() {
      for (const { drawn, dark, geometry, slots, count } of both) {
        geometry.instanceCount = count;
        drawn.visible = dark.visible = count > 0;
        if (count) send(slots, count);
      }
    },
  };
}
