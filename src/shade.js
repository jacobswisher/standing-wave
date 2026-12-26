import { BufferAttribute, BufferGeometry, Camera, DoubleSide, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Mesh, Scene, ShaderMaterial, UnsignedByteType, Vector3, WebGLRenderTarget } from 'three';
import { shared } from './world.js';

// The shadow of the one thing near you, or of one group of seals, that is too intricate to be worked out per pixel: a
// map of it as seen from the sun or the moon, telling how much of each beam it stops, and where.
const SIZE = 512;

Object.assign(shared, { uShade: { value: null }, uShadeAt: { value: [0, 0, 0] }, uShadeSize: { value: [1, 1] } });

const frameGLSL = /* glsl */ `
uniform vec3 uShadeAt;    // the middle of what casts it
uniform vec2 uShadeSize;  // half the width and the height of the map; none: 0
// How far p is to the right, up, and behind that middle, seen from the lamp.
vec3 fromLamp(vec3 p) {
  vec3 d = p - uShadeAt, right = vec3(uAcross, 0.).xzy;
  return vec3(dot(d, right), dot(d, cross(uLamp, right)), -dot(d, uLamp));
}
`;

/** Needs uLamp and uAcross. */
export const shadeGLSL = /* glsl */ `
${frameGLSL}
uniform sampler2D uShade;
// Share of the lamp's light that gets past it to p.
float shade(vec3 p) {
  vec3 at = fromLamp(p);
  if (any(greaterThan(abs(at.xy), uShadeSize))) return 1.;
  vec2 q = .5 + .5 * at.xy / uShadeSize, near = textureLod(uShade, q, 5.).xy;
  if (near.x < .001) return 1.;
  // sun and moon are discs: the farther a shadow falls, the softer it is
  float soft = log2(1. + .009 * max(0., at.z - near.y / near.x) * ${SIZE / 2}. / sqrt(uShadeSize.x * uShadeSize.y));
  vec2 s = textureLod(uShade, q, soft).xy;
  return 1. - .87 * s.x * smoothstep(.02, .1, at.z - s.y / max(s.x, .001));
}
`;

/** What draws a thing into that map. `where`: the place of a point of it, in GLSL, which may turn its `n`, and what that needs. */
export const casting = (where = '(modelMatrix * vec4(position * uPsi, 1.)).xyz', needs = 'uniform float uPsi;', uniforms = shared) => new ShaderMaterial({
  side: DoubleSide, uniforms,
  vertexShader: /* glsl */ `
    ${needs}
    uniform vec3 uLamp;
    uniform vec2 uAcross;
    ${frameGLSL}
    varying float vBehind;
    void main() {
      vec3 n = normal, at = fromLamp(${where});
      vBehind = at.z;
      gl_Position = vec4(at.xy / uShadeSize, at.z / 60., 1.);
    }`,
  fragmentShader: /* glsl */ `
    varying float vBehind;
    void main() { gl_FragColor = vec4(1., vBehind, 0., 1.); }`,
});

/**
 * Stands in for things that come later, so that what draws them is compiled before you set out. Three makes another
 * program of it for shapes that have other attributes than these.
 */
export function standIn(material) {
  const nothing = () => new BufferAttribute(new Float32Array(3), 3), mesh = new Mesh(new BufferGeometry(), material);
  mesh.geometry.setAttribute('position', nothing()).setAttribute('normal', nothing());
  mesh.visible = false;
  return mesh;
}

export function makeShade(renderer) {
  const fine = ['EXT_color_buffer_float', 'EXT_color_buffer_half_float'].some((name) => renderer.extensions.has(name));
  const map = new WebGLRenderTarget(fine ? SIZE : 1, fine ? SIZE : 1, {
    type: fine ? HalfFloatType : UnsignedByteType, samples: fine ? 4 : 0,
    generateMipmaps: fine, minFilter: fine ? LinearMipmapLinearFilter : LinearFilter,
  });
  shared.uShade.value = map.texture;
  const scene = new Scene(), camera = new Camera(), middle = new Vector3(), half = new Vector3(), axis = new Vector3();
  const drawn = { mesh: null, lamp: new Vector3(), psi: 0, size: [0, 0] }; // what is on the map
  renderer.domElement.addEventListener('webglcontextrestored', () => { drawn.mesh = null; });
  const plain = casting();

  /**
   * Draws the shadow of a mesh that has been put in its place, or of none. `still`: it has not turned. `box`: what
   * there is of it; `own`: it brings along what draws it.
   */
  function cast(mesh, still, box = mesh?.geometry.boundingBox, own = false) {
    shared.uShadeSize.value = [0, 0];
    if (!mesh || !fine) return;
    const [x, y, z] = shared.uLamp.value, flat = Math.hypot(x, z);
    shared.uShadeAt.value = box.getCenter(middle).applyMatrix4(mesh.matrixWorld).toArray();
    const moved = Math.abs(drawn.lamp.x - x) + Math.abs(drawn.lamp.y - y) + Math.abs(drawn.lamp.z - z);
    if (still && drawn.mesh === mesh && drawn.psi === shared.uPsi.value && moved < 0.0005) {
      shared.uShadeSize.value = drawn.size;
      return;
    }
    box.getSize(half).multiplyScalar(0.5);
    // the map is as wide and as high as the thing looks from there, and a little more
    shared.uShadeSize.value = [[z / flat, 0, -x / flat], [-x * y / flat, flat, -z * y / flat]].map(([a, b, c]) =>
      0.08 + 1.04 * [0, 1, 2].reduce((sum, n) => {
        axis.setFromMatrixColumn(mesh.matrixWorld, n);
        return sum + half.getComponent(n) * Math.abs(a * axis.x + b * axis.y + c * axis.z);
      }, 0));
    Object.assign(drawn, { mesh, psi: shared.uPsi.value, size: shared.uShadeSize.value });
    drawn.lamp.set(x, y, z);
    scene.overrideMaterial = own ? null : plain;
    scene.children[0] = mesh; // without taking it out of the world
    renderer.setRenderTarget(map);
    renderer.render(scene, camera);
    scene.children.length = 0;
  }
  cast.apart = standIn(plain); // never in the world, but to be compiled with it
  return cast;
}
