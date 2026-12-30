import { BufferAttribute, BufferGeometry, Camera, DoubleSide, HalfFloatType, Mesh, Scene, ShaderMaterial, UnsignedByteType, Vector3, WebGLRenderTarget } from 'three';
import { copiesGLSL, makeCopies } from './copies.js';
import { shared } from './world.js';

// The shadows of the things near you that are too intricate to be worked out per pixel: maps of them as seen from the sun
// or the moon, telling how much of each beam they stop, and where. One is for a landmark, a group of seals or a ledge, one for a dog.
const SIZES = [512, 256];

Object.assign(shared, {
  uShade: { value: null }, uShadeToo: { value: null }, uShadeAt: { value: [0, 0, 0, 0, 0, 0, 0, 0] }, uShadeSize: { value: [0, 0, 0, 0] },
  uCastAt: { value: [0, 0, 0] }, uCastSize: { value: [1, 1] }, // of the one that is being drawn
});

const frameGLSL = /* glsl */ `
// How far something is to the right, up, and behind, seen from the lamp.
vec3 fromLamp(vec3 d) {
  vec3 right = vec3(uAcross, 0.).xzy;
  return vec3(dot(d, right), dot(d, cross(uLamp, right)), -dot(d, uLamp));
}
`;

/** Needs uLamp and uAcross. */
export const shadeGLSL = /* glsl */ `
${frameGLSL}${copiesGLSL}
uniform vec4 uShadeAt[2]; // the middle of what casts each of them
uniform vec4 uShadeSize;  // half the width and the height of each map; none: 0
uniform sampler2D uShade, uShadeToo; // see copies.js
// What a map tells about q, without the steps between its samples: of the four that are nearest each way, every one counts
// for as much as is left of a hump of a wave two of them off.
vec2 evenly(sampler2D one, float size, vec2 q, float level) {
  float wide = exp2(floor(level)) / size;
  vec2 at = q / wide - .5, f = fract(at), c = cos(.25 * TAU * f), s = sin(.25 * TAU * f), share = .25 * (2. + c - s);
  vec2 a = (at - f - .5 + (1. + c) / (2. + c - s)) * wide, b = (at - f + 1.5 + (1. - c) / (2. - c + s)) * wide;
  return mix(mix(copies(one, size, b, level).xy, copies(one, size, vec2(a.x, b.y), level).xy, share.x),
    mix(copies(one, size, vec2(b.x, a.y), level).xy, copies(one, size, a, level).xy, share.x), share.y);
}
// Share of the lamp's light that gets past it to what is d from its middle, and at least so far behind it, m; so many
// samples: to its edge, and to each of a coarse map of it.
float shadeOf(sampler2D one, vec3 d, vec2 size, float samples, float coarse, float behind) {
  vec3 at = fromLamp(d);
  if (any(greaterThan(abs(at.xy), size))) return 1.;
  vec2 q = .5 + .5 * at.xy / size, near = copyOf(one, 2. * samples, q, coarse).xy;
  if (near.x < .001) return 1.;
  // sun and moon are discs: the farther a shadow falls, the softer it is
  float soft = log2(1. + .009 * max(0., at.z - near.y / near.x) * samples / sqrt(size.x * size.y));
  vec2 s = copies(one, 2. * samples, q, soft + 1.).xy; // all or nothing, unless an edge is near
  if (s.x > .002 && s.x < .998) s = evenly(one, 2. * samples, q, soft);
  return 1. - s.x * smoothstep(.2 * behind, behind, at.z - s.y / max(s.x, .001));
}
// And past all of them to p, or past all but the first. (What casts one must not shade itself where the light grazes it;
// the sand never does, and lies right behind whatever stands in it.)
float shadeToo(vec3 p, float behind) { return shadeOf(uShadeToo, p - uShadeAt[1].xyz, uShadeSize.zw, ${SIZES[1] / 2}., 4., behind); }
float shadeToo(vec3 p) { return shadeToo(p, .1); }
float shade(vec3 p, float behind) { return shadeOf(uShade, p - uShadeAt[0].xyz, uShadeSize.xy, ${SIZES[0] / 2}., 5., behind) * shadeToo(p, behind); }
float shade(vec3 p) { return shade(p, .1); }
`;

/** What draws a thing into such a map. `where`: the place of a point of it, in GLSL, which may turn its `n`, and what that needs. */
export const casting = (where = '(modelMatrix * vec4(position * uPsi, 1.)).xyz', needs = 'uniform float uPsi;', uniforms = shared) => new ShaderMaterial({
  side: DoubleSide, uniforms,
  vertexShader: /* glsl */ `
    ${needs}
    uniform vec3 uLamp, uCastAt;
    uniform vec2 uAcross, uCastSize;
    ${frameGLSL}
    varying float vBehind;
    void main() {
      vec3 n = normal, at = fromLamp(${where} - uCastAt);
      vBehind = at.z;
      gl_Position = vec4(at.xy / uCastSize, at.z / 60., 1.);
    }`,
  fragmentShader: /* glsl */ `
    varying float vBehind;
    void main() { gl_FragColor = vec4(1., vBehind, 0., 1.); }`,
});

/**
 * Stands in for things that come later, so that the graphics card is ready for them before you set out: see arrival.js.
 * `points`: what is known about every point of theirs, and how many numbers that is, just as they will have it. There are three
 * points, all in one place. (Of fewer nothing is ever drawn, and then the card has not learned a thing.)
 */
export function standIn(material, points = { position: 3, normal: 3 }) {
  const mesh = new Mesh(new BufferGeometry(), material);
  for (const [name, size] of Object.entries(points)) mesh.geometry.setAttribute(name, new BufferAttribute(new Float32Array(3 * size), size));
  mesh.visible = false;
  return mesh;
}

/** Whether there can be pictures of numbers that are not only 0 to 255. */
export const floats = (renderer) => ['EXT_color_buffer_float', 'EXT_color_buffer_half_float'].some((name) => renderer.extensions.has(name));

export function makeShade(renderer) {
  const fine = floats(renderer), kind = { type: fine ? HalfFloatType : UnsignedByteType, samples: fine ? 4 : 0 };
  const maps = SIZES.map((size, n) => {
    const target = new WebGLRenderTarget(fine ? size : 1, fine ? size : 1, kind), copies = fine && makeCopies(size, kind);
    shared[['uShade', 'uShadeToo'][n]].value = (copies ? copies.sheet : target).texture;
    return { target, copies, drawn: { mesh: null, lamp: new Vector3(), psi: 0, size: [0, 0] } }; // what is on it
  });
  const scene = new Scene(), camera = new Camera(), middle = new Vector3(), half = new Vector3(), axis = new Vector3();
  renderer.domElement.addEventListener('webglcontextrestored', () => { for (const { drawn } of maps) drawn.mesh = null; });
  const plain = casting();

  /**
   * Draws the shadow of a mesh that has been put in its place, or of none, into one of the maps, 0 or 1. `still`: it has
   * not turned. `box`: what there is of it; `own`: it brings along what draws it.
   */
  function cast(nth, { mesh, still, box = mesh?.geometry.boundingBox, own = false } = {}) {
    const { target, copies, drawn } = maps[nth], sizes = shared.uShadeSize.value;
    const show = (size) => { [sizes[2 * nth], sizes[2 * nth + 1]] = size; };
    show([0, 0]);
    if (!mesh || !fine) return;
    const [x, y, z] = shared.uLamp.value, flat = Math.hypot(x, z);
    box.getCenter(middle).applyMatrix4(mesh.matrixWorld).toArray(shared.uShadeAt.value, 4 * nth);
    const moved = Math.abs(drawn.lamp.x - x) + Math.abs(drawn.lamp.y - y) + Math.abs(drawn.lamp.z - z);
    if (still && drawn.mesh === mesh && drawn.psi === shared.uPsi.value && moved < 0.0005) return show(drawn.size);
    box.getSize(half).multiplyScalar(0.5);
    // the map is as wide and as high as the thing looks from there, and a little more
    const size = [[z / flat, 0, -x / flat], [-x * y / flat, flat, -z * y / flat]].map(([a, b, c]) =>
      0.08 + 1.04 * [0, 1, 2].reduce((sum, n) => {
        axis.setFromMatrixColumn(mesh.matrixWorld, n);
        return sum + half.getComponent(n) * Math.abs(a * axis.x + b * axis.y + c * axis.z);
      }, 0));
    show(size);
    Object.assign(drawn, { mesh, psi: shared.uPsi.value, size });
    drawn.lamp.set(x, y, z);
    shared.uCastAt.value = middle.toArray();
    shared.uCastSize.value = size;
    scene.overrideMaterial = own ? null : plain;
    scene.children[0] = mesh; // without taking it out of the world
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    scene.children.length = 0;
    copies.draw(renderer, target.texture);
  }
  // what kinds of pictures that are; and what draws them, never in the world, but to be compiled with it
  return Object.assign(cast, { kind, apart: standIn(plain), copies: fine ? [[maps[0].copies.mesh, maps[0].copies.kind]] : [] });
}
