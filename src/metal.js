import { BufferAttribute, BufferGeometry, DoubleSide, Matrix4, Mesh, ShaderMaterial, Vector3 } from 'three';
import { FORMS } from './forms.js';
import { lightGLSL } from './light.js';
import { psiGLSL, TAU } from './psi.js';
import { skyGLSL } from './sky.js';
import { shared } from './world.js';

// Solid things: the finds and the detector itself. Their shapes are standing waves on a sheet
// (see tools/forms.mjs). Their colour is the share of a wave that a conductor throws back,
// |ψ_out / ψ_in|², which is all that makes gold yellow.

// Index n and loss k of the wave inside the metal, at 650, 532 and 450 nm.
const METALS = {
  aluminium: [[1.49, 0.94, 0.62], [7.82, 6.42, 5.47]],
  silver: [[0.14, 0.13, 0.15], [4.2, 3.2, 2.5]],
  gold: [[0.16, 0.54, 1.4], [3.4, 2.23, 1.9]],
  copper: [[0.21, 1.1, 1.2], [3.7, 2.6, 2.4]],
  brass: [[0.44, 0.6, 1.2], [3.8, 2.7, 1.95]],
  nickel: [[2.1, 1.8, 1.6], [3.9, 3.3, 2.7]],
  iron: [[2.9, 2.9, 2.6], [3.1, 2.95, 2.8]],
  lead: [[2, 1.9, 1.7], [3.5, 3.3, 3.1]],
  plastic: [[1.5, 1.5, 1.5], [0, 0, 0]],
  glass: [[1.52, 1.53, 1.54], [0, 0, 0]],
  gem: [[1.76, 1.77, 1.78], [0, 0, 0]],
};

// What lies on top: path difference and strength of its colour (see light.js), how bright it
// is, how much it covers, and how rough the metal under it is.
const COATS = {
  bare: [300, 0.5, 0.5, 0.06, 0.05],
  worn: [430, 0.6, 0.35, 0.3, 0.12],
  dull: [300, 0.5, 0.75, 0.42, 0.3],
  rust: [462, 0.9, 0.62, 0.97, 0.4],
  rusty: [455, 0.85, 0.55, 0.68, 0.3],
  tarnish: [500, 0.55, 0.16, 0.5, 0.14],
  grimy: [440, 0.7, 0.2, 0.5, 0.2],
  brown: [455, 0.8, 0.3, 0.62, 0.2],
  verdigris: [1285, 0.36, 0.42, 0.42, 0.2],
  chalky: [300, 0.35, 0.8, 0.62, 0.4],
  crust: [470, 0.5, 0.07, 0.72, 0.22],
  enamel: [280, 0.6, 1.3, 1, 0.1],
  label: [610, 0.7, 0.3, 0.75, 0.3],
  black: [560, 0.3, 0.035, 1, 0.25],
  carbon: [590, 0.4, 0.05, 1, 0.1],
  screen: [590, 0.5, 0.02, 1, 0.03],
  sapphire: [606, 0.97, 0.9, 0.7, 0.03],
  'faded red': [480, 0.85, 0.6, 0.7, 0.3],
  'chipped red': [492, 0.97, 0.75, 0.8, 0.2],
  'faded gold': [400, 0.8, 0.7, 0.66, 0.25],
};

const conductorGLSL = /* glsl */ `
// Share of a wave thrown back by a medium of index n + ik, met at an angle with this cosine.
vec3 conductor(float c, vec3 n, vec3 k) {
  vec3 s = n * n + k * k, b = 2. * n * c;
  vec3 along = (s * c * c - b + 1.) / (s * c * c + b + 1.);
  return .5 * (along + 1.) * (s - b + c * c) / (s + b + c * c);
}
`;

/**
 * You hold a find to the light: its sky is turned by an angle (given as cosine and sine), and
 * as bright behind you as ahead (third number 1), so that it shows its colour from any side.
 * The fourth, below 1, tilts what it mirrors towards the bright horizon.
 */
export const heldTo = { value: [1, 0, 1, 1] };

const material = (uTurn) => new ShaderMaterial({
  side: DoubleSide, uniforms: { ...shared, uTurn },
  vertexShader: /* glsl */ `
    attribute vec3 index, loss, film, cover; // cover: share, roughness, blotches per metre
    uniform float uPsi;
    varying vec3 vPos, vNormal, vAt, vIndex, vLoss, vFilm;
    varying vec2 vCover;
    void main() {
      vCover = cover.xy;
      vec4 at = modelMatrix * vec4(position * uPsi, 1.);
      vPos = at.xyz; vNormal = mat3(modelMatrix) * normal; vAt = position * cover.z;
      vIndex = index; vLoss = loss; vFilm = film;
      gl_Position = projectionMatrix * viewMatrix * at;
    }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}${lightGLSL}${skyGLSL}${conductorGLSL}
    uniform vec3 uEye, uLamp;
    uniform float uBeam;
    uniform vec4 uTurn;
    varying vec3 vPos, vNormal, vAt, vIndex, vLoss, vFilm;
    varying vec2 vCover;
    vec3 turn(vec3 d) { return vec3(uTurn.x * d.x - uTurn.y * d.z, d.y, uTurn.y * d.x + uTurn.x * d.z); }
    vec3 bothWays(vec3 d) {
      vec2 sun = normalize(uLamp.xz);
      d.xz -= 2. * uTurn.z * min(0., dot(d.xz, sun)) * sun;
      return d;
    }
    void main() {
      vec3 v = turn(normalize(vPos - uEye)), n = turn(normalize(vNormal));
      if (dot(n, v) > 0.) n = -n;
      vec3 r = bothWays(reflect(v, n));
      r = normalize(vec3(r.x + .01, r.y * uTurn.w, r.z));
      float cosine = max(.02, -dot(v, n)), rough = vCover.y;
      n = bothWays(n);

      // what it mirrors: sky above, sand below, their edge as blurred as the metal is rough
      vec3 up = air(normalize(vec3(r.x, abs(r.y) + .05, r.z)));
      float side = .5 + .5 * dot(normalize(r.xz + 1e-4), normalize(uLamp.xz));
      vec3 sand = film(430. - 80. * side, .58) * (.25 * uFill + .6 * uBeam * side);
      vec3 mirrored = mix(sand, up * 1.25, smoothstep(-rough, rough, r.y)) + sunlight(r, .002 + .12 * rough * rough) * (1. - .7 * rough);
      vec3 light = mirrored * conductor(cosine, vIndex, vLoss);

      // what lies on it, in blotches: a few waves through the thing, and hollows keep more
      float blotch = psi(.27, dot(vAt, vec3(.21, .17, .24)) + 1.).x + psi(.27, dot(vAt, vec3(-.33, .29, .11)) + 4.).x
                   + psi(.2, dot(vAt, vec3(.14, -.52, .47)) + 2.).x + psi(.2, dot(vAt, vec3(.66, .31, -.58)) + 5.).x
                   + psi(.13, dot(vAt, vec3(-.9, 1.1, .75)) + 3.).x + psi(.13, dot(vAt, vec3(1.2, .8, 1.1))).x;
      float covered = clamp(vCover.x * 1.5 - .25 + (1. - vCover.x) * vCover.x * 3. * blotch, 0., 1.);
      if (vCover.x < .1 || vCover.x > .99) covered = vCover.x;
      float facing = dot(n, uLamp);
      vec3 coat = film(vFilm.x + 26. * blotch, vFilm.y) * vFilm.z
        * (uFill * (.4 + .5 * (.5 + .5 * n.y)) + uBeam * (.3 * (.5 + .5 * facing) + .9 * max(0., facing)));
      light = mix(light, coat + light * .1, covered);
      if (uTorch.w > 0.) {
        vec3 way = normalize(uTorch.xyz - vPos), m = normalize(vNormal), eye = normalize(uEye - vPos);
        if (dot(m, eye) < 0.) m = -m;
        float lamp = torch(vPos, m), shine = packet(1. / (rough * rough + .004), dot(reflect(-eye, m), way));
        light += film(vFilm.x + 26. * blotch, vFilm.y) * vFilm.z * covered * lamp;
        light += film(330., .3) * conductor(cosine, vIndex, vLoss) * (1. - .9 * covered) * uTorch.w
               * (.26 + .8 * packet(1.5, dot(reflect(-eye, m), way)) + 2. * shine) * packet(9., -dot(way, uTorchWay));
      }
      gl_FragColor = vec4(encode(light) + dither(gl_FragCoord.xy), 1.);
    }`,
});

/** One skin of a thing: its mesh, and the values of every wave on it, ready to be summed. */
function weave([loop, u, v, metal, coat, waves]) {
  const rows = u + (loop ? 0 : 1), size = rows * v;
  const most = Math.max(...waves.map((wave) => wave.length - 2));
  const along = new Float32Array(rows * most); // the waves of 1, cos u, sin u… or cos nu
  for (let i = 0; i < rows; i++) for (let k = 0; k < most; k++) {
    const n = loop ? (k + 1) >> 1 : k, x = (loop ? TAU : Math.PI) * n * i / u;
    along[i * most + k] = loop && k && !(k % 2) ? Math.sin(x) : Math.cos(x);
  }
  const threads = waves.map(([axis, m, ...a]) => ({
    axis, m, a,
    across: Float32Array.from({ length: v }, (_, j) => (m < 0 ? Math.sin(-m * TAU * j / v) : Math.cos(m * TAU * j / v))),
  }));
  return {
    rows, u, v, size, metal, coat,
    /** Adds the sheet up, in metres, into `out` from vertex `start`. */
    sum(clock, out, start) {
      out.fill(0, start * 3, (start + size) * 3);
      for (const { axis, m, a, across } of threads) {
        const turned = a.map((amplitude, k) => {
          const n = loop ? (k + 1) >> 1 : k;
          return amplitude * Math.cos((n * n + m * m) * clock) / 1000;
        });
        for (let i = 0; i < rows; i++) {
          let s = 0;
          for (let k = 0; k < turned.length; k++) s += turned[k] * along[i * most + k];
          // at a pole the sheet closes, and no wave with angular momentum m gets near one
          if (m && !loop) s *= 1 - Math.exp(-((Math.min(i, u - i) / (0.003 * u * Math.abs(m))) ** 2));
          for (let j = 0; j < v; j++) out[(start + i * v + j) * 3 + axis] += s * across[j];
        }
      }
    },
  };
}

const lying = material({ value: [1, 0, 0, 1] }), held = material(heldTo);
const frame = new Matrix4(), X = new Vector3(), Y = new Vector3(), Z = new Vector3();

/**
 * A mesh of the named thing, in metres. `span` is its size along x, y and z, `reach` the distance
 * from its middle to its farthest point, `flat` tells a disc. focus(clock) sums its waves out of step; at clock 0 they agree.
 * face(along, up) turns its x axis one way and its y axis as nearly as possible another.
 */
export function cast(name, inHand = false) {
  const skins = FORMS[name].map(weave), index = [], skin = { index: [], loss: [], film: [], cover: [] };
  let count = 0;
  for (const { rows, u, v, size, metal, coat } of skins) {
    const at = (i, j) => count + (i % rows) * v + (j % v);
    for (let i = 0; i < u; i++) for (let j = 0; j < v; j++) {
      index.push(at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1));
    }
    const [n, k] = METALS[metal], [nm, strength, bright, cover, rough] = COATS[coat];
    for (let i = 0; i < size; i++) {
      skin.index.push(...n);
      skin.loss.push(...k);
      skin.film.push(nm, strength, bright);
      skin.cover.push(cover, rough, 1);
    }
    count += size;
  }
  const geometry = new BufferGeometry();
  const position = new BufferAttribute(new Float32Array(count * 3), 3);
  geometry.setAttribute('position', position);
  for (const [key, values] of Object.entries(skin)) {
    geometry.setAttribute(key, new BufferAttribute(new Float32Array(values), 3));
  }
  geometry.setIndex(index);
  const mesh = new Mesh(geometry, inHand ? held : lying), middle = new Vector3();
  mesh.frustumCulled = false;
  mesh.face = (along, up) => {
    X.copy(along).normalize();
    Z.crossVectors(X, up).normalize();
    Y.crossVectors(Z, X);
    mesh.quaternion.setFromRotationMatrix(frame.makeBasis(X, Y, Z));
  };
  mesh.focus = (clock = 0) => {
    let start = 0;
    for (const one of skins) { one.sum(clock, position.array, start); start += one.size; }
    if (inHand) geometry.translate(-middle.x, -middle.y, -middle.z);
    position.needsUpdate = true;
    geometry.computeVertexNormals();
    return mesh;
  };
  mesh.focus();
  geometry.computeBoundingBox();
  const span = geometry.boundingBox.getSize(new Vector3());
  geometry.boundingBox.getCenter(middle);
  mesh.span = span;
  mesh.reach = span.length() / 2;
  mesh.flat = span.x < 0.7 * Math.min(span.y, span.z);
  geometry.attributes.cover.array.forEach((_, i, cover) => { if (i % 3 === 2) cover[i] = 14 / mesh.reach; });
  return mesh.focus();
}
