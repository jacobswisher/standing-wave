import { BufferAttribute, BufferGeometry, Camera, LinearFilter, Mesh, Scene, ShaderMaterial, WebGLRenderTarget } from 'three';

// Smaller and smaller copies of a picture, each half as wide as the one before, for whoever needs it less sharp. All of them
// lie on one sheet: the picture on the left, and its copies beside it, one above the other.
//
// A graphics card can make such copies by itself. But that of many a phone (Mali-G710, G715) gives up for good if it is told to
// do so again and again while the picture goes on: see chromium's issue 40279678. Therefore nobody here asks it to, but once at the start.

const LEAST = 8;                  // px, across the smallest
const ACROSS = 16;                // so many looks each way are enough for a sample of any of them

/** May be there more than once. `size`: how wide the picture is, px; `q`: where, 0..1; `level`: how often it is halved. */
export const copiesGLSL = /* glsl */ `
#ifndef COPIES
#define COPIES
// One of them, n a whole number.
vec4 copyOf(sampler2D sheet, float size, vec2 q, float n) {
  float wide = exp2(-n), edge = .5 / (size * wide);
  vec2 at = clamp(q, edge, 1. - edge) * wide;
  if (n > .5) at += vec2(1., 1. - 2. * wide);
  return textureLod(sheet, at / vec2(1.5, 1.), 0.);
}
// And whatever lies between two of them.
vec4 copies(sampler2D sheet, float size, vec2 q, float level) {
  float n = clamp(floor(level), 0., log2(size) - ${(Math.log2(LEAST) + 1).toFixed(1)});
  return mix(copyOf(sheet, size, q, n), copyOf(sheet, size, q, n + 1.), clamp(level - n, 0., 1.));
}
#endif
`;

const uniforms = { uPicture: { value: null }, uSamples: { value: 1 }, uPart: { value: [1, 1] } };
const paint = new ShaderMaterial({
  uniforms, depthTest: false, depthWrite: false,
  vertexShader: /* glsl */ `
    attribute vec3 tile;   // where on the picture, 0..1; and how often it is halved
    varying vec3 vTile;
    void main() { vTile = tile; gl_Position = vec4(position.xy, 0., 1.); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D uPicture;
    uniform float uSamples;
    uniform vec2 uPart;    // how much of the texture the picture takes up
    varying vec3 vTile;
    void main() {
      // every look falls between four samples, and so sees all of them
      float wide = exp2(floor(vTile.z + .5)), many = clamp(.5 * wide, 1., ${ACROSS.toFixed(1)});
      int n = int(many + .5);
      vec4 sum = vec4(0.);
      for (int i = 0; i < n; i++) for (int j = 0; j < n; j++) sum += textureLod(uPicture, uPart * (vTile.xy + (vec2(float(i), float(j)) + .5 - .5 * many) * wide / (many * uSamples)), 0.);
      gl_FragColor = sum / (many * many);
    }`,
});

/** The sheet for a picture that is `size` px wide, or, without the picture itself, what lies beside it. */
function tiles(size, whole) {
  const places = [], own = [], index = [], all = [...(whole ? [[0, 0, 0]] : [])];
  for (let n = 1; size / 2 ** n >= LEAST; n++) all.push([n, whole ? 1 : 0, 1 - 2 ** (1 - n)]);
  for (const [n, x, y] of all) {
    const wide = 2 ** -n, first = places.length / 3;
    for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      places.push(2 * (x + a * wide) / (whole ? 1.5 : 0.5) - 1, 2 * (y + b * wide) - 1, 0);
      own.push(a, b, n);
    }
    index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(places), 3));
  geometry.setAttribute('tile', new BufferAttribute(new Float32Array(own), 3));
  geometry.setIndex(index);
  return geometry;
}

const scene = new Scene(), camera = new Camera();

/** A sheet for a picture that is `size` px wide, and for its copies. */
export const makeSheet = (size, kind, wide = 1.5) => new WebGLRenderTarget(size * wide, size, { ...kind, samples: 0, depthBuffer: false, minFilter: LinearFilter, magFilter: LinearFilter });

/**
 * For pictures that are `size` px wide, a power of two, of some `kind` (what a WebGLRenderTarget is made with). `whole`: whether
 * the picture itself goes onto the sheet, too; or else it lies on such a sheet already. Returns { sheet, mesh, kind, draw(renderer, texture) }.
 */
export function makeCopies(size, kind = {}, whole = true) {
  const sheet = makeSheet(size, kind, whole ? 1.5 : 0.5), mesh = new Mesh(tiles(size, whole), paint);
  mesh.frustumCulled = false;
  return {
    sheet, mesh, kind: { ...kind, samples: 0, depthBuffer: false },
    draw(renderer, texture) {
      uniforms.uPicture.value = texture;
      uniforms.uSamples.value = size;
      uniforms.uPart.value = [whole ? 1 : 2 / 3, 1];
      scene.children[0] = mesh;
      renderer.setRenderTarget(sheet);
      renderer.render(scene, camera);
      scene.children.length = 0;
      uniforms.uPicture.value = null;
    },
  };
}
