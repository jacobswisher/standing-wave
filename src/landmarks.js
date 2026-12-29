import { BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, ShaderMaterial, Vector3 } from 'three';
import { hours } from './hours.js';
import { atOnce, later } from './later.js';
import { emission, film, lightGLSL, LIGHTS, SHADOWS } from './light.js';
import { face, stand, standing } from './metal.js';
import { breathe, PIPES } from './organ.js';
import { placesNear } from './places.js';
import { psiGLSL, re, TAU } from './psi.js';
import { standIn } from './shade.js';
import { water } from './water.js';
import { land, mirrorGLSL, shared, view } from './world.js';

// What stands about on the shore: puts it on the sand, or on the sea, and lights its lamps.

const HORIZON = 330;               // m
const SHADED = 120;                // m, no farther are shadows cast
const FAR = 65;                    // m, beyond it fewer points will do

// Half the length and width over which a thing settles into the sand (none: it stands upright), whether it lies on it all
// along, up and down, and what of it is solid, as [x, z, radius]…, in metres along and across it.
const row = (from, to, step, z, r) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, n) => [from + n * step, z, r]);
const STANCE = {
  wreck: { foot: [5, 1.6], solid: [...row(-4.8, 4.2, 1, -1.75, 0.5), ...row(-3.8, 3.2, 1.05, 1.8, 0.35), [6.4, 0, 0.6], [5.5, -0.6, 0.6], [5.5, 0.6, 0.5], [-6.2, 0, 0.7], [0.7, 0, 0.3]] },
  jetty: { solid: Array.from({ length: 11 }, (_, k) => [[0.5 + 2.4 * k, -0.97, 0.26], [0.5 + 2.4 * k, 0.97, 0.26]]).flat() },
  boat: { foot: [1.6, 0.6], solid: row(-1.8, 1.4, 0.8, 0, 0.95).concat([[2, 0, 0.45]]) },
  fire: { foot: [1, 1], solid: [[0, 0, 0.95], [-0.8, -1.55, 0.4], [0, -1.7, 0.4], [0.8, -1.55, 0.4], [1.7, 0.4, 0.38], [1.55, 1.05, 0.38]] },
  buoy: { solid: [[0, 0, 1.35]] },
  lighthouse: { solid: [[0, 0, 3], [3.2, 0, 1]] },
  organ: { solid: [...PIPES.map(({ x, round }) => [x, 0, round + 0.04]), [PIPES[0].x - 0.34, 0, 0.08], [PIPES.at(-1).x + 0.42, 0, 0.12]] },
  bones: { foot: [4.5, 1.2], lies: true, solid: [...row(-1.6, 2.3, 0.3, -1.02, 0.25), ...row(-1.6, 2.3, 0.3, 1.02, 0.25), [3, 0, 1], ...row(4.1, 5.9, 0.45, 0.08, 0.4)] },
};
const DECK = { height: 0.17, from: -0.1, to: 16.9, half: 1.05 }; // of a jetty, over the sand where it begins

const TURN = TAU / 12;             // rad/s, of the lighthouse's lamp, which shines two ways
const BLAST = 24, EARSHOT = 900;   // s between two of its horn, in mist; m from which you hear it
const HEARD = 120;                 // m, how far an organ is

const billboard = (nu, nv) => {
  const grid = [], index = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    grid.push(i / nu, 2 * j / nv - 1);
    if (i < nu && j < nv) {
      const a = i * (nv + 1) + j, b = a + nv + 1;
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('grid', new BufferAttribute(new Float32Array(grid), 2)); // up, across
  geometry.setIndex(index);
  return geometry;
};

/** Something thin that rises from a place and always faces you: flames, smoke. */
const rising = (geometry, vertex, fragment) => {
  const mesh = new Mesh(geometry, new ShaderMaterial({
    side: DoubleSide, transparent: true, depthWrite: false, uniforms: { ...shared, uFrom: { value: [0, 0, 0] } },
    vertexShader: /* glsl */ `
      ${psiGLSL}${mirrorGLSL}
      attribute vec2 grid;
      uniform vec3 uFrom, uEye;
      uniform float uTime;
      varying vec3 vPos;
      varying vec2 vGrid;
      void main() {
        vec2 off = normalize(uFrom.xz - uEye.xz), across = vec2(-off.y, off.x);
        vec3 at;
        ${vertex}
        vPos = uFrom + uPsi * at; vGrid = grid;
        gl_Position = projectionMatrix * viewMatrix * vec4(vPos.x, mirrored(vPos.y), vPos.z, 1.);
      }`,
    fragmentShader: /* glsl */ `
      ${psiGLSL}${lightGLSL}
      uniform vec3 uFrom, uEye;
      uniform float uTime, uFill, uBeam;
      varying vec3 vPos;
      varying vec2 vGrid;
      void main() {
        vec4 light = vec4(0.);
        ${fragment}
        light.a *= exp(-distance(vPos, uEye) / 330.);
        gl_FragColor = vec4(encode(light.rgb), light.a);
      }`,
  }));
  mesh.frustumCulled = false;
  return mesh;
};

// Tongues of flame: packets across, swayed by waves that run upwards. Salt colours them blue at the root.
const FLAME = [1.25, 0.62];        // m, how high the sheet is, and half how wide
const makeFlames = () => rising(billboard(1, 1),
  `at = vec3(across.x * grid.y * ${FLAME[1]}, grid.x * ${FLAME[0]}, across.y * grid.y * ${FLAME[1]});`, /* glsl */ `
  vec2 p = vec2(vGrid.y * ${FLAME[1]}, vGrid.x * ${FLAME[0]});
  float hot = 0.;
  for (int i = 0; i < 6; i++) {
    float n = float(i), own = 2.4 * n;
    float high = (.52 + .24 * sin(own * 1.7 + 1.)) * (1. + .26 * psi(1., (2.9 + .6 * n) * uTime + own).x + .16 * psi(1., (6.1 - .4 * n) * uTime).x);
    float y = p.y / high;
    float lean = y * (.075 * psi(1., 6.5 * p.y - 6. * uTime + own).x + .035 * psi(1., 15. * p.y - 10. * uTime + 2. * own).x);
    float wide = .125 * sqrt(max(0., 1. - y)) * (.6 + .75 * packet(2., cos(4. * (y - .22)))) + .002;
    float off = (p.x - .115 * (n - 2.5) * (1. - .6 * min(y, 1.)) - lean) / wide;
    hot += exp(-off * off) * step(y, 1.);
  }
  float body = 1. - exp(-1.5 * hot), root = packet(9., cos(min(3.1, 5.5 * p.y)));
  float dusk = smoothstep(.75, .25, uFill);
  light.rgb = mix(film(450., .97), film(400., .94), smoothstep(.4, .97, body)) * (.6 + (2.4 + 3. * dusk) * body * body) * (1. - .8 * root)
            + film(640., .9) * .6 * root;
  light.rgb /= uPupil;                   // your eyes narrow when you look into it
  light.a = min(1., body * (1. + .35 * dusk)) * smoothstep(0., .1, p.y) * (.9 + .1 * dusk - .5 * root);`);

// Smoke: the same waves, growing as they rise, and slower.
const SMOKE = 26;                  // m
const makeSmoke = () => rising(billboard(40, 6), /* glsl */ `
  float h = grid.x * ${SMOKE}., wide = .12 + .085 * h;
  float x = .02 * h * h + psi(.055 * h, .55 * h - 1.1 * uTime).x + psi(.035 * h, 1.15 * h - 1.7 * uTime + 1.).x;
  float z = psi(.05 * h, .43 * h - .9 * uTime + 2.).x;
  at = vec3(x + across.x * grid.y * wide, .7 + h, z + across.y * grid.y * wide);`, /* glsl */ `
  float h = vGrid.x * ${SMOKE}.;
  float thread = .55 + .45 * psi(1., 5. * vGrid.y + 1.5 * psi(1., .9 * h - 1.6 * uTime).x).x;
  light.rgb = film(330., .3) * (.42 * uFill + .4 * uBeam) + film(420., .9) * .8 * exp(-1.2 * h) / uPupil;
  light.a = .5 * uPsi * packet(2.6, cos(vGrid.y * 3.14)) * thread * smoothstep(0., 1.2, h) * exp(-h / 9.) * (1. - vGrid.x);`);

export function makeLandmarks() {
  const group = new Group(), shapes = {}, standingNow = new Map();
  const along = new Vector3(), up = new Vector3(), middle = new Vector3();
  const flames = makeFlames(), smoke = makeSmoke();
  let lamps = 0;                // lit this frame
  let blasts = 0, last = 0;
  smoke.renderOrder = 2;
  flames.renderOrder = 3;
  group.add(flames, smoke, standIn(standing({ value: [0, 0, 0] })));

  /** Settles a place into the land: which way is up there, and how high it lies. */
  function settle({ kind, x, z, way }) {
    const c = Math.cos(way), s = Math.sin(way), { foot } = STANCE[kind];
    if (!foot) return { c, s, sink: 0, up: [0, 1, 0] };
    const [long, wide] = foot, at = (a, b) => land.survey(x + a * c - b * s, z + a * s + b * c)[0];
    const ends = [at(-long, 0), at(long, 0)], sides = [at(0, -wide), at(0, wide)];
    const rise = (ends[1] - ends[0]) / (2 * long), tilt = (sides[1] - sides[0]) / (2 * wide);
    return { c, s, rise, sink: (ends[0] + ends[1] + sides[0] + sides[1]) / 4 - at(0, 0), up: [-rise * c + tilt * s, 1, -rise * s - tilt * c] };
  }

  /** The shape of a place, or of what can be seen of it from `far` off. */
  function shape(it, far) {
    const { kind, own } = it, found = own[far] ?? (shapes[kind + far] ??= atOnce(stand(kind, far)));
    if (STANCE[kind].lies && !own[far]) own[far] = drape(found.clone(), it);
    return own[far] ?? found;
  }

  /** Has all shapes ready before you come to the first of them. */
  later(function* () {
    for (const kind in STANCE) for (const far of [true, false]) {
      const made = shapes[kind + far] ?? (yield* stand(kind, far));
      shapes[kind + far] ??= made; // meanwhile it may have been needed
    }
  });

  /** Bends what lies on the sand to its ups and downs. */
  function drape(geometry, { x, z, height, c, s, rise, sink }) {
    const { position } = geometry.attributes, { min, max } = geometry.boundingBox, off = new Map(), tilt = (a, b) => land.survey(x + a * c - b * s, z + a * s + b * c)[0] - height - sink - rise * a;
    const lean = (tilt(0, 1.2) - tilt(0, -1.2)) / 2.4, at = (i, j) => { // on a grid of metres: it has no shorter waves
      const key = 100 * i + j;
      if (!off.has(key)) off.set(key, tilt(min.x + i, min.z + j) - lean * (min.z + j));
      return off.get(key);
    };
    for (let n = 0; n < position.count; n++) {
      const a = Math.min(max.x, position.getX(n)) - min.x, b = Math.min(max.z, position.getZ(n)) - min.z, i = Math.floor(a), j = Math.floor(b), p = a - i, q = b - j;
      position.setY(n, position.getY(n) + (1 - p) * ((1 - q) * at(i, j) + q * at(i, j + 1)) + p * ((1 - q) * at(i + 1, j) + q * at(i + 1, j + 1)));
    }
    return geometry;
  }

  function raise(place) {
    const uAlight = { value: [0, 0, 0] }, it = { ...place, ...settle(place), own: {}, uAlight, rocking: [[0, 0], [0, 0]] }; // lean, and its change
    it.mesh = new Mesh(shape(it, place.away > FAR), standing(uAlight));
    it.mesh.frustumCulled = false;
    group.add(it.mesh);
    return it;
  }

  const landmarks = {
    mesh: group,
    near: [],                   // what stands near you, nearest first
    solid: [],                  // where you cannot walk: [{ dx, dz, girth }]
    tolls: [],                  // bells struck since the last frame
    horn: null,                 // which sounds now: { dx, dz, away }
    shaded: null,               // the one whose shadow you see, for makeShade: { mesh, still, away }

    /** Puts everything where it is, seen from where you are. */
    gather(you, t) {
      const near = placesNear(you.x, you.z, HORIZON);
      for (const [key, { mesh, own }] of standingNow) {
        if (near.some((place) => place.key === key)) continue;
        group.remove(mesh);
        mesh.material.dispose();
        for (const geometry of Object.values(own)) geometry.dispose();
        standingNow.delete(key);
      }
      const missing = near.find(({ key }) => !standingNow.has(key)); // one at a time, as it takes a moment
      if (missing) standingNow.set(missing.key, raise(missing));

      flames.visible = smoke.visible = false;
      shared.uRay.value = [0, 0, 0, 0];
      lamps = 0;
      landmarks.solid = [];
      landmarks.tolls = [];
      landmarks.near = near.filter(({ key }) => standingNow.has(key)).map(({ key, away }) => {
        const it = standingNow.get(key), { mesh, kind, c, s } = it;
        mesh.geometry = shape(it, away > FAR);
        mesh.visible = true;
        const dx = it.x - you.x, dz = it.z - you.z, ground = land.at(dx, dz)[0];
        let height = ground + it.sink, upright = it.up, own = it.x + it.z;
        if (kind === 'buoy') {    // the swell rocks it
          height = water.at(dx, dz, ground)[0];
          upright = [re(0.1, 1.31 * t + own) + re(0.05, 2.17 * t), 1, re(0.09, 1.13 * t + 2 * own) + re(0.05, 1.9 * t)];
        }
        if (kind === 'buoy') toll(it, upright, { dx, dz, away });
        // what is far grows out of the haze
        const grown = Math.sin(TAU / 4 * Math.min(1, Math.max(0, (HORIZON - away) / 30))) ** 2;
        mesh.position.set(dx, height, dz);
        mesh.scale.setScalar(grown);
        face(mesh, along.set(c, (it.rise ?? 0), s), up.set(...upright));
        mesh.updateMatrixWorld();
        if (kind in SHINING) SHINING[kind](it, t);
        if (kind === 'organ') it.pipes = away < HEARD ? breathe(it.pipes, { dx, dz, c, s }, t - last) : null;
        if (away < 40) for (const [x, z, girth] of STANCE[kind].solid) {
          landmarks.solid.push({ dx: dx + x * c - z * s, dz: dz + x * s + z * c, girth });
        }
        return { ...it, away, dx, dz, height, tilt: upright };
      });
      for (; SHADOWS + lamps < LIGHTS; lamps++) {
        shared.uCrown.value.set([0, -1e4, 0, 0], (SHADOWS + lamps) * 4);
        shared.uShine.value.fill(0, (SHADOWS + lamps) * 3, (SHADOWS + lamps) * 3 + 3);
      }

      landmarks.horn = null;
      const blast = Math.floor(t / BLAST);
      if (hours.mist > 0.3 && blast !== blasts) {
        const from = placesNear(you.x, you.z, EARSHOT).find(({ kind }) => kind === 'lighthouse');
        if (from) landmarks.horn = { dx: from.x - you.x, dz: from.z - you.z, away: from.away };
      }
      blasts = blast;

      last = t;
      const [first] = landmarks.near;
      landmarks.shaded = first?.away < SHADED ? { mesh: first.mesh, still: first.kind !== 'buoy', away: first.away } : null;
    },

    /** Leaves out what stands beside the view. */
    look() {
      const seen = view();
      for (const { mesh, dx, dz, height } of landmarks.near) {
        const { min, max } = mesh.geometry.boundingBox;
        mesh.visible = seen(dx, dz, Math.hypot(Math.max(max.x, -min.x), Math.max(max.z, -min.z)), 0, Math.max(height, 0) + max.y);
      }
    },

    /** Where the boards lie so low over the sand that nobody who is so high gets through beneath, as `solid`. */
    low(high) {
      return landmarks.near.filter(({ kind, away }) => kind === 'jetty' && away < 30).flatMap(({ dx, dz, c, s, height }) =>
        Array.from({ length: 9 }, (_, n) => 0.9 + 1.9 * n).map((a) => ({ dx: dx + a * c, dz: dz + a * s, girth: 1.3 })).filter((one) => height + DECK.height - land.at(one.dx, one.dz)[0] < high));
    },

    /** How high the boards are that you would stand on there, over an offset from you; none: −∞. */
    floor(x, z) {
      for (const { kind, dx, dz, c, s, height, away } of landmarks.near) {
        if (kind !== 'jetty' || away > 30) continue;
        const a = (x - dx) * c + (z - dz) * s, b = (z - dz) * c - (x - dx) * s;
        if (a > DECK.from && a < DECK.to && Math.abs(b) < DECK.half) return height + DECK.height;
      }
      return -Infinity;
    },
  };

  /** Four clappers hang around the bell. One strikes when it leans far enough, and swings back. */
  function toll({ rocking }, [x, , z], from) {
    [x, z].forEach((lean, n) => {
      const [before, was] = rocking[n], onward = lean - before;
      if (onward * was < 0 && Math.abs(lean) > 0.098) landmarks.tolls.push({ ...from, force: Math.min(1, Math.abs(lean) / 0.14) });
      rocking[n] = [lean, onward];
    });
  }

  /** Lights the next free lamp: where on the thing it is, how large, its colour, and how bright. */
  function lit({ mesh, uAlight }, at, radius, hue, power, own) {
    uAlight.value = hue.map((v) => v * own);
    if (SHADOWS + lamps >= LIGHTS) return;
    middle.set(...at).applyMatrix4(mesh.matrixWorld);
    shared.uCrown.value.set([...middle, radius], (SHADOWS + lamps) * 4);
    shared.uShine.value.set(hue.map((v) => v * power), (SHADOWS + lamps) * 3);
    lamps++;
  }
  const SHINING = {
    fire(it, t) {
      const { x, y, z } = it.mesh.position, flicker = 1 + re(0.12, 9.1 * t) + re(0.09, 14.7 * t + 1) + re(0.07, 23 * t + 2);
      lit(it, [0, 0.4, 0], 0.62, film(428, 0.9), 1.15 * flicker, (1.3 + hours.night) / shared.uPupil.value);
      if (flames.visible) return; // of the nearest one only
      flames.visible = smoke.visible = true;
      flames.material.uniforms.uFrom.value = [x, y + 0.02, z];
      smoke.material.uniforms.uFrom.value = [x, y, z];
    },
    buoy(it, t) {                 // one long flash, then dark
      const flash = Math.max(0, re(1, TAU * t / 5 + it.x)) ** 6;
      lit(it, [0, 2.47, 0], 0.26, emission(645, 1), 5 * flash * hours.night, 3 * flash * hours.night);
    },
    lighthouse(it, t) {
      const { x, z } = it.mesh.position, turned = TURN * t + it.z, way = [Math.cos(turned), Math.sin(turned)];
      const you = Math.abs(way[0] * x + way[1] * z) / (Math.hypot(x, z) || 1); // does it point at you?
      const on = Math.min(1, 1.6 * hours.night + 0.8 * hours.mist);
      lit(it, [0, 12.8, 0], 1.1, film(330, 0.35), on * (0.5 + 5 * Math.exp(90 * (you - 1))), on * (0.6 + 5 * Math.exp(40 * (you - 1))));
      if (shared.uRay.value[3]) return;
      middle.set(0, 12.8, 0).applyMatrix4(it.mesh.matrixWorld);
      shared.uRay.value = [...middle, on];
      shared.uRayWay.value = [way[0], 0, way[1]];
    },
  };
  return landmarks;
}
