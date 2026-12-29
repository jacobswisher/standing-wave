import { BufferAttribute, BufferGeometry, CustomBlending, DoubleSide, DstColorFactor, Group, Mesh, ShaderMaterial, SrcColorFactor } from 'three';
import { ahead, out, streaksOf } from './dregs.js';
import { dugGLSL } from './ground.js';
import { psiGLSL, TAU } from './psi.js';
import { hazeGLSL } from './sky.js';
import { clods, drift, land, ripples, shared, view } from './world.js';

// How black sand looks (where it lies is told in dregs.js): a band on the beach that takes most of the light from the sand
// below, made up of many long, thin lenses. The last waves of the storm ran up slantwise from either side, and where two of
// them crossed they left a lattice of lighter lozenges; along its edges it runs out in thin layers. The wind has since
// blown the dark grains into the troughs of the ripples. It is a few millimetres thick: where you dig, the light sand comes
// up again.
//
// Nothing else is dark because of it: it is drawn right after the ground, before all that stands on it.

const SEEN = 150;                // m, from how far
const PAST = 1.5;                // it frays out as far as so many times half its width
const ACROSS = 8, FINER = 3;     // pieces across, and in a metre along it

const makeMaterial = () => new ShaderMaterial({
  side: DoubleSide, depthWrite: false, // (not `transparent`, or it would come after all that is not)
  blending: CustomBlending, blendSrc: DstColorFactor, blendDst: SrcColorFactor, // as in stains.js: a half leaves the sand as it is
  uniforms: { ...shared, uThere: { value: 0 } },
  vertexShader: /* glsl */ `
    ${psiGLSL}${hazeGLSL}
    attribute vec4 line;       // along it, m; across it, m, and in halves of its width; whether it is near an end, 0..1
    attribute vec2 own;        // its own phase; and from one edge of the ribbon to the other, −1..1
    uniform vec3 uEye;
    uniform float uThere;
    varying vec4 vLine;
    varying vec4 vPos;         // x, z from you; how far from your eyes; how much of it you see through the haze
    varying vec2 vOwn;
    void main() {
      vec3 at = (modelMatrix * vec4(position, 1.)).xyz;
      at.y *= uPsi;
      vec3 ray = at - uEye;
      float far = length(ray), up = max(.3, -ray.y);
      vLine = line;
      vLine.w *= uThere;
      vPos = vec4(at.xz, far, uPsi * haze(ray, 1.).a * smoothstep(${SEEN.toFixed(1)}, ${(0.7 * SEEN).toFixed(1)}, far));
      vOwn = own;
      gl_Position = projectionMatrix * viewMatrix * vec4(mix(at, uEye, min(.5, (.03 + .0012 * far) / up)), 1.); // a little nearer than the sand
    }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}${ripples.glsl}${drift.glsl}${clods.glsl}${dugGLSL}
    uniform vec4 uWeather;
    varying vec4 vLine;
    varying vec4 vPos;
    varying vec2 vOwn;
    void main() {
      float own = vOwn.x;
      vec2 q = vLine.xy, dx = dFdx(q), dy = dFdy(q), p = vPos.xy, px = dFdx(p), py = dFdy(p);
      float slow = wave(q, dx, dy, vec2(.71, .5), .5, 4.3 * own).x + wave(q, dx, dy, vec2(1.63, -1.1), .35, 6.1 * own).x + wave(q, dx, dy, vec2(3.1, 1.9), .16, 2.7 * own).x;
      // the thin layers they left, as in wood
      float layers = wave(q, dx, dy, vec2(.31, 5.2), .5, 3.7 * own + 1.4 * slow).x + wave(q, dx, dy, vec2(-.57, 12.7), .46, 1.3 * own - 2.6 * slow).x
        + wave(q, dx, dy, vec2(.88, 26.), .42, 5.1 * own + 3.7 * slow).x + wave(q, dx, dy, vec2(-1.7, 49.), .34, 2.9 * own - 4.9 * slow).x;
      // and the two trains of waves that crossed here
      float crossed = wave(q, dx, dy, vec2(12.7, 5.1), .5, 2.3 * own + 4.1 * slow).x * wave(q, dx, dy, vec2(-11.3, 6.3), .5, 5.7 * own - 3.7 * slow).x;
      float over = packet(1.3, psi(1., 3.14159 * min(1., abs(vLine.z) / ${PAST.toFixed(1)})).x);
      // it is not one piece, but many a long, thin lens, and wears out between them and towards its edges
      float lens = wave(q, dx, dy, vec2(.31, 1.7), .5, 1.9 * own + 1.6 * slow).x + wave(q, dx, dy, vec2(-.41, 4.1), .5, 4.4 * own - 1.7 * slow).x;
      float much = smoothstep(0., 1.1, 1.15 * over - (1. - vLine.w) + .6 * slow * over + .8 * lens + .6 * layers + .45 * crossed) * (.92 + .1 * layers);
      much *= smoothstep(0., .3, vLine.w) * smoothstep(1., .8, abs(vOwn.y));
      // the grains lie in the troughs of the ripples, and nowhere quite evenly
      const vec2 along = vec2(.315, .949); // as in ground.js
      if (vPos.z < 45.) {
        much *= 1. - smoothstep(.0006, .0056, ripples(p + along * drift(p, px, py).x * 3.2, px, py).x) * mix(.8, .34, much);
        much *= .97 + 3. * clods(p, px, py).x * smoothstep(12., 4., vPos.z);
      }
      if (dot(p, p) < 256.) much *= 1. - .93 * smoothstep(.002, .02, dug(p).w);
      much *= vPos.w;
      // iron ore is black, garnet dark red, and wet it all shines a little
      vec3 dark = mix(vec3(.05, .062, .105), vec3(.14, .075, .165), .5 * smoothstep(-.1, 1.3, layers + .5 * slow)) + .07 * uWeather.w;
      gl_FragColor = vec4(.5 * pow(mix(vec3(1.), dark, clamp(much, 0., 1.)), vec3(1. / 2.2)), .5);
    }`,
});

/** The ribbon of a streak, on the land where it lies. */
function lay({ x, z, points: found, n, i, j }) {
  const position = [], line = [], own = [], index = [], phase = (i * 2.4 + j * 3.9 + n * 1.7) % TAU;
  let along = 0;
  // finer than they were found, with waves between them that meet in every point
  const points = Array.from({ length: FINER * (found.length - 1) + 1 }, (_, m) => {
    const k = Math.min(found.length - 2, Math.floor(m / FINER)), s = m / FINER - k, [a, b, c, d] = [k - 1, k, k + 1, k + 2].map((n) => found[Math.min(found.length - 1, Math.max(0, n))]);
    return [0, 1, 2].map((v) => b[v] + s * (0.5 * (c[v] - a[v]) + s * (a[v] - 2.5 * b[v] + 2 * c[v] - 0.5 * d[v] + s * (1.5 * (b[v] - c[v]) + 0.5 * (d[v] - a[v])))));
  });
  points.forEach(([px, pz, half], m) => {
    const a = points[Math.max(0, m - 1)], b = points[Math.min(points.length - 1, m + 1)], dx = b[0] - a[0], dz = b[1] - a[1], long = Math.hypot(dx, dz) || 1;
    along += m ? Math.hypot(px - points[m - 1][0], pz - points[m - 1][1]) : 0;
    const [level, gx, gz] = land.survey(px, pz), steep = Math.max(0.01, Math.hypot(gx, gz));
    const end = Math.sin(TAU / 4 * Math.min(1, Math.min(m, points.length - 1 - m) / (4 * FINER))) ** 2;
    for (let k = 0; k <= ACROSS; k++) {
      // across it is up and down the slope, for some part: so it follows the land a little
      const off = 1.15 * PAST * (2 * k / ACROSS - 1) * half, ax = px - off * dz / long, az = pz + off * dx / long, [h] = land.survey(ax, az), across = 0.35 * Math.min(4, Math.max(-4, (h - level) / steep)) - 0.65 * off;
      position.push(ax - x, h, az - z);
      line.push(along, across, across / half, end);
      own.push(phase, 2 * k / ACROSS - 1);
      if (m && k) { const c = m * (ACROSS + 1) + k; index.push(c, c - 1, c - ACROSS - 1, c - 1, c - ACROSS - 2, c - ACROSS - 1); }
    }
  });
  const geometry = new BufferGeometry();
  for (const [name, values, size] of [['position', position, 3], ['line', line, 4], ['own', own, 2]]) geometry.setAttribute(name, new BufferAttribute(new Float32Array(values), size));
  geometry.setIndex(index);
  return geometry;
}

export function makeStreaks() {
  const group = new Group(), material = makeMaterial(), lying = new Map(); // key → what there is of it
  const last = { n: null, x: NaN, z: NaN }; // where and after which storm they were last looked for
  const add = (streak) => {
    const mesh = new Mesh(lay(streak), material);
    mesh.frustumCulled = false;
    mesh.renderOrder = -1;       // after the ground, before everything else
    group.add(mesh);
    return mesh;
  };
  // One that is never seen, so that whatever draws the others is there before the first of them.
  add({ x: 0, z: 0, i: 0, j: 0, n: 0, points: [[0, 0, 1], [1, 0, 1], [2, 0, 1]] }).visible = false;

  const streaks = {
    mesh: group,
    near: [],                    // those about you

    gather({ x, z }) {
      const [n, there] = out();
      material.uniforms.uThere.value = there;
      if (n !== last.n) { Object.assign(last, { n, x: NaN }); streaks.near = []; }
      // They are worked out a few at a time, and there is time for that: they come slowly.
      if (n !== null && !(Math.hypot(x - last.x, z - last.z) < 5) && ahead(n, x, z, SEEN)) {
        Object.assign(last, { x, z });
        streaks.near = streaksOf(n, x, z, SEEN);
      }
      const all = streaks.near, missing = all.find(({ key }) => !lying.has(key)), seen = view();
      if (lying.size > all.length || missing) for (const [key, mesh] of lying) if (!all.some((one) => one.key === key)) {
        group.remove(mesh);
        mesh.geometry.dispose();
        lying.delete(key);
      }
      if (missing) lying.set(missing.key, add(missing));
      for (const one of all) {
        const mesh = lying.get(one.key);
        if (!mesh) continue;
        mesh.position.set(one.x - x, 0, one.z - z);
        mesh.visible = there > 0.01 && seen(one.x - x, one.z - z, one.reach + 3, 0.4, 0.5);
      }
    },
  };
  return streaks;
}
