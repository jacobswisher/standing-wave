import {
  BufferAttribute, Camera, DoubleSide, InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, Mesh, Scene, ShaderMaterial, Vector2, WebGLRenderTarget,
} from 'three';
import { ALIVE, AT, SHOOTS, timberGLSL } from './boughs.js';
import { BLOWS, dressGLSL, limbGLSL, shootGLSL, skins, squares, treeGLSL } from './limbs.js';
import { lightGLSL, shedGLSL } from './light.js';
import { psiGLSL, TAU } from './psi.js';
import { shootsGLSL } from './shoots.js';
import { airGLSL, hazeGLSL } from './sky.js';
import { makeSlots, send } from './slots.js';
import { mirrorGLSL, shared, sunlit } from './world.js';

// Trees from afar. Where nobody can tell one needle from another, a picture of a tree stands for it. Every kind of pine is painted
// once from all sides, by the same waves that draw it when you stand before it: what colour it has where; and which way it faces,
// and how much of the light from all around gets there. So the sun lights the picture as it goes, as if it were the tree.

const SIDES = 8, WIDE = 0.465, LOW = -0.05, HIGH = 1.35; // from so many; and half as wide as a picture, and from where to where it goes, in heights of a tree
const PIXELS = [160, 240], KIND = { samples: 4 }; // and what kind of sheet they are painted on
const COMES = 9, THERE = 3;      // m before the tree itself goes: from where on there is a picture, too, and from where on all of it
const MOST = 3600;
const MID = (LOW + HIGH) / 2, HALF = (HIGH - LOW) / 2, f = (v) => v.toFixed(5);

const tileGLSL = /* glsl */ `
// Where all that is painted, 0..1: of such a kind, from such a side; what of it: 0, its colours; 1, which way it faces.
vec2 tile(vec2 at, float kind, float side, float what) { return (vec2(side, kind + ${f(ALIVE)} * what) + .5 + .5 * at) / vec2(${f(SIDES)}, ${f(2 * ALIVE)}); }
`;

/** What paints limbs, or shoots. `where`: the GLSL that finds a place p of them; `coat`: the GLSL that tells its colour, and how much of it is there. */
const paint = (needs, where, wants, coat) => new ShaderMaterial({
  uniforms: { ...shared, uWhat: { value: 0 } }, side: DoubleSide, alphaToCoverage: true,
  vertexShader: /* glsl */ `
    ${psiGLSL}${lightGLSL}${treeGLSL}${needs}${tileGLSL}
    attribute vec3 looks;     // whence, as cosine and sine; and which of the sides that is
    uniform float uWhat;
    varying vec2 vTile;
    varying vec3 vFaces;      // how far to the right it faces, and up; and how much of the sky's light gets there
    void main() {
      vec4 middle = timber(own.x, ${f(AT.crown)}), wide = timber(own.x, ${f(AT.crown + 1)});
      vec3 to = vec3(looks.x, 0., looks.y), right = vec3(looks.y, 0., -looks.x), p, n;
      float sky;
      ${where}
      vFaces = vec3(.5 + .5 * vec2(dot(n, right), n.y), sky);
      vTile = vec2(dot(p - middle.xyz, right) / ${f(WIDE)}, (p.y - ${f(MID)}) / ${f(HALF)});
      gl_Position = vec4((2. * looks.z + 1. + vTile.x) / ${f(SIDES)} - 1., vTile.y, -.5 * dot(p, to), 1.);
    }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}${lightGLSL}${wants}
    uniform float uWhat;
    varying vec2 vTile;
    varying vec3 vFaces;
    void main() {
      if (max(abs(vTile.x), abs(vTile.y)) > 1.) discard;
      float there = 1.;
      vec3 coat;
      ${coat}
      // so large a share of a pixel gets so much of it, and that is so much of what is there
      gl_FragColor = vec4(uWhat < .5 ? sqrt(2. * coat) : vFaces, 1.) * sqrt(there);
    }`,
});

const painters = () => [
  paint(limbGLSL + 'varying float vUp;', /* glsl */ `
      float thick;
      p = bark(.0024, n, thick);
      vec3 inside = (p - middle.xyz) / wide.xyz;
      sky = 1. - .62 * smoothstep(1.5, .3, dot(inside, inside));
      vUp = p.y;`,
  'varying float vUp;', /* glsl */ `
      float old = smoothstep(.45, .1, vUp);
      coat = 1.1 * film(mix(430., 410., old), mix(.42, .24, old)) * mix(.62, .56, old);`),
  paint(`${shootGLSL}${shootsGLSL}${dressGLSL}
    varying vec3 vShoot, vWood, vNeedle, vOther;`, /* glsl */ `
      vec4 at, way, inside;
      vec3 foot;
      p = shoot(1., vec3(0.), -to, at, way, inside, foot);
      n = normalize(normalize(inside.xyz + vec3(0., .4, 0.)) + .7 * way.xyz);
      sky = way.w;
      dress(inside.w, 0., vWood, vNeedle, vOther);
      vShoot = vec3(grid.y, grid.z, wears(inside.w, 0.));`,
  `${shootsGLSL}
    varying vec3 vShoot, vWood, vNeedle, vOther;`, /* glsl */ `
      vec4 s = worn(vShoot.xy, vShoot.z);
      there = s.a;
      if (there < .06) discard;
      coat = mix(vWood, mix(vNeedle, vOther, s.z), s.y) * s.x;`),
];

const pictures = new ShaderMaterial({
  uniforms: shared, side: DoubleSide, alphaToCoverage: true,
  vertexShader: /* glsl */ `
    ${psiGLSL}${hazeGLSL}${mirrorGLSL}${timberGLSL}
    attribute vec2 grid;      // a corner, -1..1
    attribute vec4 root;      // its foot, from where you were when they were counted; and how tall it is: below 0, left and right are swapped
    attribute vec4 own;       // which kind it is; how it is turned, as cosine and sine; its own phase
    attribute vec2 sun;       // how much of the sun's light gets to its foot, and to its top
    uniform vec4 uCounted;    // that place, from you; how far you see any; how the wind is
    uniform float uClose;     // m, up to where there is the tree itself
    uniform float uTime;
    uniform vec3 uEye, uLamp;
    varying vec4 vAt;         // where on its picture; how much of it is there; whether left and right are swapped
    varying vec4 vSide;       // which two of them, and how much of the second; which kind
    varying vec4 vPos;        // and how much of the sun's light gets there
    varying vec4 vHaze;
    varying vec4 vIn;         // where in its crown, to its right and up; how wide it is there, and how high, in heights of a tree
    void main() {
      vec3 foot = vec3(root.x + uCounted.x, root.y * uPsi, root.z + uCounted.y), swaps = vec3(1., 1., sign(root.w));
      float away = length(foot.xz), tall = abs(root.w) * psi(1., .25 * TAU * clamp((uCounted.z - away) / 40., 0., 1.)).y, there = smoothstep(uClose - ${f(COMES)}, uClose - ${f(THERE)}, away);
      vec2 to = (uEye.xz - foot.xz) / max(1., length(uEye.xz - foot.xz)), mine = vec2(dot(to, own.yz), swaps.z * dot(to, vec2(-own.z, own.y)));
      if (there * tall <= 0.) { gl_Position = vec4(2., 2., 2., 1.); return; }
      vec4 middle = timber(own.x, ${f(AT.crown)}), wide = timber(own.x, ${f(AT.crown + 1)});
      vec3 p = vec3(middle.xz + ${f(WIDE)} * grid.x * vec2(mine.y, -mine.x), ${f(MID)} + ${f(HALF)} * grid.y).xzy;
      // whoever looks down on it sees more of its top
      float over = max(0., .75 * atan((uEye.y - foot.y) / away - .1)), back = (p.y - middle.y) * sin(over);
      vIn = vec4(${f(WIDE)} * grid.x, p.y - middle.y, .5 * (wide.x + wide.z), wide.y);
      p = vec3(p.x - mine.x * back, middle.y + (p.y - middle.y) * cos(over), p.z - mine.y * back);
      float up = max(0., p.y), much = uCounted.w * up * up;
      vec2 lean = vec2(.014 * much + psi(.009 * much, 1.7 * uTime + own.w).x, psi(.006 * much, 2.3 * uTime + 1.7 * own.w).x);
      const vec2 blows = vec2(${BLOWS.map(f).join(', ')});
      p *= swaps;
      vPos.xyz = foot + tall * (vec3(p.x * own.y - p.z * own.z, p.y, p.x * own.z + p.z * own.y) + vec3(lean.x * blows + lean.y * vec2(-blows.y, blows.x), 0.).xzy);
      vPos.w = mix(sun.x, sun.y, min(1., up));
      float side = fract(atan(mine.y, mine.x) / TAU + 1.) * ${f(SIDES)}, first = floor(side);
      vSide = vec4(first, mod(first + 1., ${f(SIDES)}), smoothstep(.3, .7, side - first), own.x);
      vAt = vec4(grid, there, swaps.z);
      vHaze = haze(vPos.xyz - uEye, vPos.w);
      gl_Position = projectionMatrix * viewMatrix * vec4(vPos.x, mirrored(vPos.y), vPos.z, 1.);
    }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}${lightGLSL}${airGLSL}${mirrorGLSL}${tileGLSL}
    uniform vec3 uEye, uLamp;
    uniform float uBeam, uCrisp;
    uniform sampler2D uAfar;
    ${shedGLSL}
    varying vec4 vAt, vSide, vPos, vHaze, vIn;
    vec4 seen(float what) {
      vec4 one = texture2D(uAfar, tile(vAt.xy, floor(vSide.w + .5), floor(vSide.x + .5), what));
      return vSide.z < .004 ? one : mix(one, texture2D(uAfar, tile(vAt.xy, floor(vSide.w + .5), floor(vSide.y + .5), what)), vSide.z);
    }
    void main() {
      vec4 coat = seen(0.);
      float there = min(1., 1.35 * coat.a) * vAt.z;
      if (there < (uMirror < 0. ? .35 : uCrisp)) discard;
      coat.rgb /= coat.a;
      coat.rgb *= .5 * coat.rgb;
      vec3 v = normalize(vPos.xyz - uEye), right = sign(vAt.w) * normalize(vec3(-v.z, 0., v.x)), to = -normalize(vec3(v.x, 0., v.z)), look = seen(1.).rgb / coat.a;
      float open = vPos.w;
      look.xy = 2. * look.xy - 1.;
      vec3 n = normalize(look.x * right + vec3(0., look.y, 0.) + sqrt(max(0., 1. - dot(look.xy, look.xy))) * to);
      if (open * uBeam > .0005) {
        // what gets through the crown to the side of it that you see
        vec3 inside = vec3(vIn.xy / vIn.zw, 0.), beam = vec3(dot(uLamp, right), uLamp.y, dot(uLamp, to)) / vIn.zwz;
        inside.z = .8 * sqrt(max(0., 1. - dot(inside, inside)));
        float a = dot(beam, beam), b = dot(inside, beam), c = min(0., dot(inside, inside) - 1.);
        open *= exp(-5.5 * max(0., (sqrt(b * b - a * c) - b) / a));
      }
      float facing = dot(n, uLamp), half_ = max(0., .5 + .5 * facing), wood = smoothstep(.95, 1.15, coat.r / max(.001, coat.g)); // that is red, needles are green
      vec3 light = vec3(uFill * look.z * (.34 + .3 * n.y) + uBeam * open * mix(.2 + .8 * half_ * half_ + .8 * packet(7., dot(v, uLamp)), .95 * max(0., facing), wood));
      float dusk = smoothstep(.75, .25, uFill);
      if (dusk > 0.) light += 8. * dusk * shed(vPos.xyz, n);
      gl_FragColor = vec4(encode(mix(vHaze.rgb, light * coat.rgb, vHaze.a)) + dither(gl_FragCoord.xy), uMirror < 0. ? 1. : there * step(.0001, uPsi));
    }`,
});

export function makeAfar(limbs, far) {
  Object.assign(shared, { uAfar: { value: null }, uCounted: { value: [0, 0, far, 1] }, uClose: { value: 42 } });
  const geometry = new InstancedBufferGeometry(), slots = makeSlots(geometry, MOST, { root: 4, own: 4 }), suns = makeSlots(geometry, MOST, { sun: 2 }), mesh = new Mesh(geometry, pictures);
  geometry.setAttribute('grid', new BufferAttribute(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), 2));
  geometry.setIndex([0, 1, 2, 1, 3, 2]);
  mesh.frustumCulled = mesh.matrixAutoUpdate = mesh.visible = false;
  let counted = [0, 0], target = null, shown = [], turn = 0;
  /** Looks up how much of the sun's light gets to one of them, when you are at (x, z). */
  const shine = (tree, x, z) => { tree.shone = [0.4, tree.tall].map((up) => sunlit(tree.x - x, tree.ground + up, tree.z - z)); };

  /** All of one kind, from every side. */
  const sides = [], studies = painters().map((material, n) => {
    const shape = n ? squares(SHOOTS) : skins(limbs), at = makeSlots(shape, SIDES, { root: 4, own: 4, state: 4, looks: 3 });
    for (let side = 0; side < SIDES; side++) {
      const way = TAU * side / SIDES;
      at.root.setXYZW(side, 0, 0, 0, 1);
      at.own.setXYZW(side, 0, 1, 0, 0);
      at.state.setXYZW(side, 0, 1, 1, 1);
      at.looks.setXYZ(side, Math.cos(way), Math.sin(way), side);
    }
    shape.instanceCount = SIDES;
    sides.push(at);
    const study = new Mesh(shape, material);
    study.frustumCulled = false;
    return study;
  });

  return {
    mesh, studies, kind: KIND,
    /** Those are to be seen from afar from now on, who are all that stand near (x, z), nearest first. */
    plant(trees, x, z) {
      counted = [x, z];
      shown = trees.slice(0, MOST);
      const many = shown.length;
      for (let n = 0; n < many; n++) {
        const { x: tx, z: tz, ground, tall, flips, kind, turned, own } = shown[n];
        if (!shown[n].shone) shine(shown[n], x, z);
        suns.sun.setXY(n, ...shown[n].shone);
        slots.root.setXYZW(n, tx - x, ground, tz - z, tall * flips);
        slots.own.setXYZW(n, kind, Math.cos(turned), Math.sin(turned), own);
      }
      geometry.instanceCount = many;
      mesh.visible = many > 0;
      if (many) { send(slots, many); send(suns, many); }
    },
    /** You are at (x, z) now, and so much wind blows. The sun moves slowly: it is looked up again for a few of them at a time. */
    follow(x, z, wind) {
      shared.uCounted.value = [counted[0] - x, counted[1] - z, far, wind];
      const some = Math.min(shown.length, 24);
      for (let n = 0; n < some; n++) {
        turn = (turn + 1) % shown.length;
        shine(shown[turn], x, z);
        suns.sun.setXY(turn, ...shown[turn].shone);
      }
      if (some) send(suns, shown.length);
    },
    /** Paints the pictures, one kind after the other on a sheet that is given back: a phone may not have room for all of them so finely at once. */
    paint(renderer) {
      const before = renderer.getClearAlpha(), psi = shared.uPsi.value, scene = new Scene().add(...studies), camera = new Camera(), at = new Vector2();
      const wide = SIDES * PIXELS[0], [, high] = PIXELS, rows = 2 * ALIVE, sheet = new WebGLRenderTarget(wide, high, KIND);
      target ??= new WebGLRenderTarget(wide, rows * high, { depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter });
      renderer.initRenderTarget(target);
      shared.uPsi.value = 1;           // (they may be painted while the world still rises)
      renderer.setClearAlpha(0);
      for (let row = 0; row < rows; row++) {
        for (const { material } of studies) material.uniforms.uWhat.value = Math.floor(row / ALIVE);
        for (const all of sides) {
          for (let side = 0; side < SIDES; side++) all.own.setX(side, row % ALIVE);
          send(all, SIDES);
        }
        renderer.setRenderTarget(sheet);
        renderer.render(scene, camera);
        target.texture.generateMipmaps = row === rows - 1; // once all of them are there
        renderer.copyTextureToTexture(sheet.texture, target.texture, null, at.set(0, row * high));
      }
      sheet.dispose();
      renderer.setClearAlpha(before);
      shared.uPsi.value = psi;
      shared.uAfar.value = target.texture;
    },
  };
}
