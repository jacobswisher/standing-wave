import { BufferAttribute, BufferGeometry, CustomBlending, DoubleSide, DstColorFactor, Group, Mesh, ShaderMaterial, SrcColorFactor } from 'three';
import { MARKS, marksNear, placed, settled } from './marks.js';
import { Field, mode, psiGLSL } from './psi.js';
import { hazeGLSL } from './sky.js';
import { land, shared, sunlitGLSL, view } from './world.js';

// How the marks show that lie under the beach (see marks.js): a line is a ribbon on the sand, a packet across, and what it
// does to the light of the sand below it is all there is to see of it. It is darker where an old ditch stays damp and paler over
// stones, both the most while the beach dries after rain; and while the sun is low there is a bright and a dark side to it, since
// the ground has settled there by a finger's breadth. It comes and goes along its way, as the soil does.
//
// From where you stand you do not see that. Who has once seen it from above knows where to look, and then sees some of it.

const SEEN = 150, SOON = 210;    // m, from how far; and from how far it is known where they are
const ABOVE = [3, 8.5];          // m that your eyes are over it when it begins to show, and when all of it does
const KNOWN = 0.42, STONES = 0.95; // how much of it you see from the ground, once you know; and of a labyrinth, or you could not walk it
const DEEP = 0.011, STONE = 0.05; // m, the ground has settled there, or stands out; and a stone

/** Where the soil is good at it, and where it is not. */
const soil = new Field('soil', [[0.24, 8.7, 0.4], [0.2, 4.6, 2.3], [0.18, 2.7, 4.1], [0.15, 1.6, 5.7], [0.12, 0.93, 1.3], [0.1, 0.55, 3.2]]
  .map(([a, wavelength, heading], n) => mode(a, wavelength, heading, { phase: 1.9 * n * n })));

const makeMaterial = () => new ShaderMaterial({
  side: DoubleSide, transparent: true, depthWrite: false,
  blending: CustomBlending, blendSrc: DstColorFactor, blendDst: SrcColorFactor, // twice the product: a half leaves it as it is
  uniforms: { ...shared, ...soil.uniforms, uKnown: { value: 0 } },
  vertexShader: /* glsl */ `
    ${psiGLSL}${hazeGLSL}${land.glsl}
    attribute vec4 line;       // across it, −1..1; along it, m; how much darker, or below 0 paler; how it is: 1 soft, 2 stones
    attribute vec3 aside;      // which way across is, and half its width, m
    uniform vec3 uEye, uLamp;
    uniform float uKnown, uBeam;
    ${sunlitGLSL}
    varying vec4 vLine;
    varying vec3 vPos;
    varying vec3 vShow;        // how much of it you see, and how the light falls across it and along it
    void main() {
      vPos = (modelMatrix * vec4(position, 1.)).xyz;
      vPos.y *= uPsi;
      vLine = line;
      vec3 ray = vPos - uEye;
      float far = length(ray), up = -ray.y, day = uBeam / (uBeam + .55 * uFill + .001);
      float seen = mix(uKnown, 1., smoothstep(${ABOVE.map((v) => v.toFixed(1)).join()}, up)) * smoothstep(.02, .22, up / far) * haze(ray, 1.).a * uPsi;
      float level = max(uLamp.y, .1), w = uWeather.w;
      vec2 low = day * sunlit(vPos) * ${DEEP} / level * uLamp.xz;
      vShow = seen * vec3((.8 + 3.2 * w * (1. - w)) * (1. - .8 * smoothstep(.75, 1., w)), dot(aside.xy, low) / aside.z, aside.y * low.x - aside.x * low.y);
      gl_Position = projectionMatrix * viewMatrix * vec4(mix(vPos, uEye, .15 / max(.3, up)), 1.); // as in castle.js
    }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}${soil.glsl}
    varying vec4 vLine;
    varying vec3 vPos;
    varying vec3 vShow;
    void main() {
      vec2 p = vPos.xz;
      float kind = floor(vLine.w + .5), narrow = kind == 1. ? .7 : 1.6, least = packet(narrow, -1.);
      vec2 swing = psi(1., 3.14159 * vLine.x);
      float over = (packet(narrow, swing.x) - least) / (1. - least), good = clamp(.74 + soil(p, dFdx(p), dFdy(p)).x, .12, 1.25);
      vec2 slope = vec2(-narrow * 3.14159 * swing.y * packet(narrow, swing.x), 0.);
      if (kind == 2.) {        // one stone after the other, no two alike, each a little way out of the sand
        const float next = .56;
        float own = 2.4 * floor(vLine.y / next + .5);
        vec2 beat = psi(1., 6.28318 / next * vLine.y), dx = dFdx(p), dy = dFdy(p);
        float stone = packet(1.3, beat.x), least = .3 + psi(.14, own).x + wave(p, dx, dy, vec2(17., 9.), .07, own).x + wave(p, dx, dy, vec2(-11., 23.), .05, own).x;
        float up = clamp((over * stone - least) / .4, 0., 1.);
        slope = ${(STONE / DEEP).toFixed(1)} * smoothstep(0., .5, up) * vec2(slope.x * stone, -1.3 * 6.28318 / next * beat.y * stone * over); // round above
        float blur = smoothstep(.3, .9, fwidth(vLine.y) / next); // smaller than what you can make out, they are a line
        slope *= 1. - blur;
        over = mix(up * up * (3. - 2. * up) * (.82 + psi(.18, 2.1 * own).x + wave(p, dx, dy, vec2(64., 38.), .09, own).x + wave(p, dx, dy, vec2(-41., 83.), .09, own).x), .4 * over, blur);
      }
      float much = vLine.z * over * good * vShow.x;
      vec3 light = 1. - much * (much > 0. ? vec3(.47, .52, .54) : vec3(.55, .54, .5));
      float lit = vLine.z * good * dot(slope, vShow.yz);
      light *= 1. + lit / (1. + abs(lit) / .42);
      gl_FragColor = vec4(.5 * pow(max(light, .05), vec3(1. / 2.2)), .5);
    }`,
});

/** The ribbons of a mark, on the land where it lies. */
function lay(mark) {
  const position = [], line = [], aside = [], index = [], turned = [Math.cos(mark.way), Math.sin(mark.way)];
  for (const [points, wide, much, { soft = false, stones = false } = {}] of MARKS[mark.kind].drawn(mark)) {
    const half = points.map(([x]) => Math.max(0.02, typeof wide === 'function' ? wide(x) : wide)), many = Math.max(...half) > 0.5 ? 6 : 2, from = position.length / 3;
    let along = 0;
    points.forEach((at, n) => {
      const before = points[Math.max(0, n - 1)], after = points[Math.min(points.length - 1, n + 1)];
      const dx = after[0] - before[0], dz = after[1] - before[1], long = Math.hypot(dx, dz) || 1, nx = -dz / long, nz = dx / long;
      along += n ? Math.hypot(at[0] - points[n - 1][0], at[1] - points[n - 1][1]) : 0;
      // its ends fade
      const end = Math.min(1, n + 0.02, points.length - 1 - n + 0.02);
      for (let k = 0; k <= many; k++) {
        const v = 2 * k / many - 1, [x, z] = placed(mark, [at[0] + v * half[n] * nx, at[1] + v * half[n] * nz]);
        position.push(x - mark.x, land.survey(x, z)[0], z - mark.z);
        line.push(v, along, much * (points.length > 3 ? end : 1), soft ? 1 : stones ? 2 : 0);
        aside.push(nx * turned[0] - nz * turned[1], nx * turned[1] + nz * turned[0], half[n]);
        if (n && k) { const a = from + n * (many + 1) + k; index.push(a, a - 1, a - many - 1, a - 1, a - many - 2, a - many - 1); }
      }
    });
  }
  const geometry = new BufferGeometry();
  for (const [name, values, size] of [['position', position, 3], ['line', line, 4], ['aside', aside, 3]]) geometry.setAttribute(name, new BufferAttribute(new Float32Array(values), size));
  geometry.setIndex(index);
  return geometry;
}

export function makeStains() {
  const group = new Group(), lying = new Map(); // key → what there is of it
  // One that is never seen, so that whatever draws the others is there before the first of them.
  const first = new Mesh(lay({ kind: 'house', x: 0, z: 0, way: 0, own: 0 }), makeMaterial());
  first.visible = false;
  group.add(first);
  let ready = false;

  const stains = {
    mesh: group,
    near: [],                    // the marks about you, nearest first, each with `up`: how high your eyes are over it, m

    /** Puts them where they are, for eyes that are at `eye`. `known`: the keys of those that you have seen before. */
    gather(you, eye, known) {
      soil.observe(you.x, you.z, 0);
      ready = settled(you.x, you.z, SOON) || ready;
      if (!ready) return;
      const near = marksNear(you.x, you.z, SEEN), seen = view();
      for (const [key, mesh] of lying) if (!near.some((one) => one.key === key)) {
        group.remove(mesh);
        mesh.geometry.dispose();
        mesh.material.dispose();
        lying.delete(key);
      }
      const missing = near.find(({ key }) => !lying.has(key)); // one at a time, as it takes a moment
      if (missing) {
        const mesh = new Mesh(lay(missing), makeMaterial());
        mesh.frustumCulled = false;
        lying.set(missing.key, mesh);
        group.add(mesh);
      }
      stains.near = near.filter(({ key }) => lying.has(key)).map((mark) => {
        const mesh = lying.get(mark.key), dx = mark.x - you.x, dz = mark.z - you.z, ground = land.at(dx, dz)[0], up = eye[1] - ground, knows = known.has(mark.key);
        mesh.position.set(dx, 0, dz);
        mesh.material.uniforms.uKnown.value = knows ? (mark.kind === 'labyrinth' ? STONES : KNOWN) : 0;
        mesh.visible = (up > ABOVE[0] - 1 || (knows && mark.away < 30)) && seen(dx, dz, mark.reach + 1, ground, 1);
        return { ...mark, dx, dz, ground, up };
      });
    },
  };
  return stains;
}
