import { BufferAttribute, BufferGeometry, Mesh, ShaderMaterial } from 'three';
import { psiGLSL, TAU } from './psi.js';
import { calm } from './walker.js';
import { weather } from './weather.js';
import { lens, shared } from './world.js';

// A small spyglass, which is always in your pocket. Two fingers that spread bring closer what is between them, and a wheel, or a
// button for as long as you hold it, what you look at: up to eight times. You stand still for it, or sit; whoever walks on, or
// needs a hand for something else, puts it away. Everything asks `lens` how much closer it looks, and shows itself as finely as
// if you stood there. While you do not use it, it costs nothing.

export const MOST = 8;            // how many times closer everything looks at most
const USUAL = 4;                  // and when you hold it up for the first time
const LEAST = 1.2;                // for less nobody holds up a spyglass
const QUICK = 11;                 // 1/s: how fast it gets there
const RIM = [0.8, 1.03];          // where its edge begins, and where it is all dark: of half the longer side of the window
const STEPS = 48;
const GLARE = 0.035;              // so high the sun is too bright for it, as a sine

// What there is to look at by night: which way, how low the sun has to be, how strong a glass it takes, and what to say of it.
const planet = (n) => () => shared.uWander.value.slice(3 * n, 3 * n + 3);
const NIGHT = {
  moon: [() => shared.uMoon.value, 0.02, 2.5, 'mountains on the moon    and seas that never had any water'],
  venus: [planet(0), -0.01, 4, 'the evening star is a small crescent    the sun stands behind it'],
  jupiter: [planet(1), -0.05, 3.5, 'jupiter    three of its moons keep time, one to two to four'],
  saturn: [planet(2), -0.05, 5, 'saturn    galileo thought that it had ears'],
};
const POLE = [-0.817, 0.077, -0.572]; // that of the milky way: see sky.js
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Which way you look. */
const gaze = ({ yaw, pitch }) => [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];

/**
 * How you have to turn, and tilt your head, so that what was at one place in the picture is at another now, though it has come closer. Places: −1..1 each
 * way; `half`: how much you see to each side, and up and down, without the glass, as tangents.
 */
function follow({ pitch }, from, was, to, is, half) {
  const way = ({ x, y }, power) => { const at = [x * half[0] / power, y * half[1] / power, -1], long = Math.hypot(...at); return at.map((v) => v / long); };
  const [a, b, c] = way(from, was), up = b * Math.cos(pitch) - c * Math.sin(pitch), back = b * Math.sin(pitch) + c * Math.cos(pitch);
  const [d, e, f] = way(to, is), tilt = Math.asin(Math.max(-1, Math.min(1, up / Math.hypot(e, f)))) - Math.atan2(e, -f);
  return [Math.atan2(-a, -back) - Math.atan2(-d, -e * Math.sin(tilt) - f * Math.cos(tilt)), tilt - pitch];
}

/** The dark around what you see through it: a ring that reaches out of the window. The middle is not drawn at all. */
function makeRim() {
  const geometry = new BufferGeometry(), at = [], index = [];
  for (let n = 0; n <= STEPS; n++) {
    for (const r of [RIM[0], RIM[1], 1.5]) at.push(Math.cos(TAU * n / STEPS), Math.sin(TAU * n / STEPS), r);
    if (n < STEPS) for (const k of [0, 1]) { const a = 3 * n + k; index.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); }
  }
  geometry.setAttribute('place', new BufferAttribute(new Float32Array(at), 3));
  geometry.setIndex(index);
  const mesh = new Mesh(geometry, new ShaderMaterial({
    uniforms: { ...shared, uShut: { value: 0 } },
    transparent: true, depthTest: false, depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec3 place;  // which way from the middle, and how far
      uniform vec2 uScreen;
      varying float vFar;
      void main() {
        vFar = place.z;
        gl_Position = vec4(place.xy * place.z * max(uScreen.x, uScreen.y) / uScreen, 0., 1.);
      }`,
    fragmentShader: /* glsl */ `
      ${psiGLSL}
      uniform float uShut;   // how much of that there is
      varying float vFar;
      void main() {
        // half of a wave goes a longer way there, until there is nothing left of both
        vec2 z = psi(.5, 0.) + psi(.5, .5 * TAU * clamp((vFar - ${RIM[0]}) / ${(RIM[1] - RIM[0]).toFixed(3)}, 0., 1.));
        gl_FragColor = vec4(0., 0., 0., uShut * (1. - dot(z, z)));
      }`,
  }));
  mesh.renderOrder = 90;           // before all else
  mesh.frustumCulled = mesh.matrixAutoUpdate = mesh.visible = false;
  return mesh;
}

export function makeSpyglass() {
  const mesh = makeRim(), { uShut } = mesh.material.uniforms;
  let wants = 1, usual = USUAL, held = false, there = null; // and what stays where it is in the picture, meanwhile
  const glass = {
    mesh,
    /** Whether you look through it. */
    get up() { return wants > 1; },
    lower() { wants = 1; there = null; },
    /** `wish`: see input.js. `may`: whether you have a hand free for it; `half`: see `follow`. You turn so much more slowly, too. Returns whether that changed anything there is to see. */
    step(wish, may, dt, you, half) {
      const { closer, glass: holds, pinches, about, ahead, aside } = wish;
      if (holds !== held) wants = holds ? usual : 1;
      held = holds;
      wants = Math.min(MOST, Math.max(1, wants * closer));
      if (!pinches && wants < LEAST) wants = 1;
      if (!may || Math.hypot(ahead, aside) > 0.2) { wants = 1; there = null; }
      if (wants > 2) usual = wants;
      const before = lens.power, gap = Math.log(wants / before);
      lens.power = Math.abs(gap) < 0.002 || calm ? wants : before * Math.exp(gap * (1 - Math.exp(-QUICK * dt)));
      uShut.value = Math.sin(TAU / 4 * Math.min(1, (lens.power - 1) / 1.2)) ** 2;
      mesh.visible = lens.power > 1;
      wish.turn /= lens.power;
      wish.tilt /= lens.power;
      const from = there ?? about;
      there = about ?? there;
      if (from && (lens.power !== before || from !== there)) {
        const [turn, tilt] = follow(you, from, before, there, lens.power, half);
        wish.turn += turn;
        wish.tilt += tilt;
      }
      if (!pinches && lens.power === wants) there = null;
      return lens.power !== before;
    },
    /** Whether you have the sun in it. `fov`: degrees that you see from top to bottom without it. */
    dazzled(you, fov) {
      const { value: sun } = shared.uSun;
      return lens.power > 1.5 && sun[1] > GLARE && weather.gloom < 0.6 && dot(gaze(you), sun) > Math.cos(Math.min(1, fov * TAU / 720 / lens.power + 0.02));
    },
    /** How far your pupils stay open for what you see through it: the moon is as bright as a beach by day, and the night around it is not. */
    opens(you) {
      const { value: to } = shared.uMoon, off = Math.acos(Math.min(1, dot(gaze(you), to))) * lens.power, much = to[1] > -0.02 ? Math.min(1, (lens.power - 1) / 3) : 0;
      return 1 - 0.68 * much * (1 - 0.9 * weather.gloom) * Math.exp(-((off / 0.62) ** 4));
    },
    /** What you look at in the sky that has not been told yet: [name, words]. `know(name)`: whether it has. */
    meets(know, you) {
      const way = gaze(you), { value: [, high] } = shared.uSun;
      if (wants < 2 || weather.gloom > 0.35) return null;
      for (const [name, [there, low, least, words]] of Object.entries(NIGHT)) {
        const to = there();
        if (!know(name) && high < low && lens.power > least && to[1] > 0.04 && dot(way, to) > Math.cos(0.3 / lens.power)) return [name, words];
      }
      const { value: m } = shared.uStars, among = [0, 1, 2].map((i) => m[i] * way[0] + m[3 + i] * way[1] + m[6 + i] * way[2]);
      return !know('milky way') && high < -0.13 && way[1] > 0.4 && lens.power > 4 && Math.abs(dot(among, POLE)) < 0.07 ? ['milky way', 'the milky way    it is nothing but stars'] : null;
    },
  };
  return glass;
}
