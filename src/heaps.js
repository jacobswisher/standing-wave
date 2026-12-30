import { Camera, Mesh, Scene, ShaderMaterial, Vector2, WebGLRenderTarget } from 'three';
import { copiesGLSL, makeCopies, makeSheet } from './copies.js';
import { everywhere } from './floor.js';
import { weather } from './weather.js';
import { Field, mode, psiGLSL, scatter, TAU } from './psi.js';
import { shared } from './world.js';

// Clouds. Heaps, flat below, where the air gets cold enough, and round on top: a few long waves tell where warm air rises, and
// how high; three sets of shorter ones, which run through all of space, make their heads bulge. And a thin veil above them,
// combed into rows by waves in the air. To look through all of that for every pixel would be too much for a phone. So the whole
// sky is painted on a map, a small piece with every picture. Wind takes that map along, and so do your steps, until the next one
// is done, and one goes over into the other.

const SIZE = 1024, PIECE = 64, PIECES = SIZE / PIECE;   // px
const RIM = 0.985;                                      // how much of the map the sky fills
const LASTS = 7, TURNS = 2.5;                           // s from one map to the next, and until that is all there
const OVER = 700;                                       // m, how high their feet are: lengths are in units of that
const WIND = [0.0075, 0.0052];                          // per second
const STEPS = 34, LOOKS = 12, REACH = 7;                // along a line of sight through them; and how far it goes on at most, as the crow flies
const HAZE = 14;                                        // so far away the air has swallowed two thirds of them
const SOFT = 0.13, THICK = 11;                          // how far in they are as dense as they get, and how dense that is
const DIMS = 0.8;                                       // the share of the sun's light that they keep from what is below
/** What hides so much of the sun, seen through that much air, keeps so much of its light from you. */
const keeps = (hidden, dy) => DIMS * Math.min(1, hidden * Math.exp(1.2 / HAZE / Math.max(0.1, dy)));

/** So many waves of about one length, from all sides; if they are `round`, from above and below, too: [kx, ky, kz, phase, ω]. */
const crowd = (many, k, own, spread, round, omega) => Array.from({ length: many }, (_, i) => {
  const way = 2.39996 * i + 1.7 * own, each = k * (1 - spread / 2 + spread * ((0.618 * i + own) % 1)), y = round ? 1 - 2 * (i + 0.5) / many : 0, r = Math.sqrt(1 - y * y);
  return [each * r * Math.cos(way), each * y, each * r * Math.sin(way), 7.3 * own + 2.1 * i, omega * (i % 2 ? 1 : -1)];
});
const LONG = crowd(6, 2.6, 1, 0.8, false, 0.004), BULGES = [crowd(5, 8, 1.37, 0.5, true, 0.012), crowd(5, 21, 1.74, 0.5, true, 0.02), crowd(5, 52, 2.11, 0.5, true, 0.03)];
const HIGH = 0.55, BULGE = [0.3, 0.13, 0.055], SHINES = [0.55, 0.3, 0.15]; // how high they grow, how far they bulge, and how much of that the light shows
const DEEP = 1;                                         // so far above their feet none of them gets
const all = [LONG, ...BULGES].flat();
/** Of a wave, over a place, at some time on the clock of hours.js, by which the wind blows up there: so they race when you hurry it along. */
const phase = ([kx, , kz, own, omega], [x, z], time) => (own + kx * x + kz * z - (omega + kx * WIND[0] + kz * WIND[1]) * time) % TAU;
const list = (waves) => `vec3[${waves.length}](${waves.map((k) => `vec3(${k.slice(0, 3).map((v) => v.toFixed(4)).join(', ')})`).join(', ')})`;

// The veil. `thin` says where there is any, `rows` combs it.
const thin = new Field('thin', [
  mode(1.00, 5.10, 0.9, { omega: 0.010 }),
  mode(0.85, 3.30, 2.3, { omega: 0.013, phase: 1 }),
  mode(0.65, 1.90, 0.2, { omega: 0.018, phase: 2 }),
  mode(0.40, 0.97, 1.7, { omega: 0.022, phase: 3 }),
]);
const rows = new Field('rows', [
  mode(0.55, 0.210, 1.20, { omega: 0.050, skew: 0.5 }),
  mode(0.40, 0.165, 1.42, { omega: 0.060, phase: 2, skew: 0.5 }),
  mode(0.30, 0.310, 0.95, { omega: 0.040, phase: 4, skew: 0.5 }),
]);

const uniforms = {
  uPsi: { value: 1 }, uFrom: { value: [0, 0] }, uLit: { value: [0, 1, 0] }, uLeast: { value: 0.5 }, uLane: { value: [0, 0, 0] }, uOwn: { value: new Float32Array(all.length) },
  ...thin.uniforms, ...rows.uniforms,
};
const paint = new ShaderMaterial({
  uniforms, depthTest: false, depthWrite: false,
  vertexShader: /* glsl */ `
    uniform vec2 uFrom;    // which piece of the map
    varying vec2 vAt;
    void main() { vAt = (2. * (uFrom + .5 + .5 * position.xy) / ${PIECES.toFixed(1)} - 1.) / ${RIM}; gl_Position = vec4(position.xy, 0., 1.); }`,
  fragmentShader: /* glsl */ `
    ${psiGLSL}${thin.glsl}${rows.glsl}
    uniform vec3 uLit;     // where the light comes from
    uniform vec3 uLane;    // where there are fewer of them, and how much
    uniform float uLeast, uOwn[${all.length}];
    varying vec2 vAt;
    const vec3 LONG[${LONG.length}] = ${list(LONG)};
    const vec3 BULGES[${BULGES.flat().length}] = ${list(BULGES.flat())};
    /** How far inside of a cloud p is; how that changes towards the light; and how high the cloud is there. The waves are 'gap' apart where they are looked at. */
    vec3 inside(vec3 p, float gap, float least) {
      vec2 v = vec2(0.);
      for (int i = 0; i < ${LONG.length}; i++) { vec2 z = psi(${Math.sqrt(2 / LONG.length).toFixed(4)}, dot(LONG[i], p) + uOwn[i]); v += vec2(z.x, -z.y * dot(LONG[i], uLit)); }
      float over = v.x - least, high = ${HIGH} * over * (1. - .18 * abs(over)), slope = ${HIGH} * v.y, up = p.y - 1.;
      if (high < up - ${(0.8 * BULGE.reduce((a, b) => a + b)).toFixed(3)}) return vec3(high - up + ${(0.8 * BULGE.reduce((a, b) => a + b) - 0.02).toFixed(3)}, 0., high);  // no bulge gets there
      float before = .35 * v.x;
${BULGES.map((waves, n) => `      if (gap < ${(5 / (8 * 2.6 ** n)).toFixed(4)}) { // finer ones cannot be seen
        vec3 q = p + vec3(.06 * before, 0., 0.);
        v = vec2(0.);
        for (int i = ${5 * n}; i < ${5 * n + 5}; i++) { vec2 z = psi(${Math.sqrt(2 / 5).toFixed(4)}, dot(BULGES[i], q) + uOwn[i + ${LONG.length}]); v += vec2(z.x, -z.y * dot(BULGES[i], uLit)); }
        float round_ = sqrt(v.x * v.x + .08), much = ${BULGE[n]} * exp(-.12 * gap * gap * ${(8 * 2.6 ** n) ** 2 | 0}.);  // |ψ|, but that no crease is sharp
        high += much * (round_ - .74);
        slope += ${SHINES[n]} * much * v.x / round_ * v.y;
        before = v.x;
      }`).join('\n')}
      return vec3(high - up, slope - uLit.y, high);
    }
    void main() {
      float r = dot(vAt, vAt);
      vec3 d = vec3(2. * vAt.x, 1. - r, 2. * vAt.y) / (1. + r);
      if (d.y < -.06) { gl_FragColor = vec4(0.); return; }
      float up = max(d.y, .02), texel = ${(2 / SIZE).toFixed(6)} * (1. + up) / sqrt(up), fine = mix(.045, .09, smoothstep(.6, .1, up));
      float least = uLeast + uLane.z * packet(6., dot(d.xz, uLane.xy) / max(1e-4, length(d.xz)));
      float left = 1., t = 1. / up, end = t + min(${DEEP.toFixed(1)} / up, ${REACH.toFixed(1)}), before = 0., went = 0.;
      t += .5 * fine * fract(psi(43758.5453, dot(gl_FragCoord.xy, vec2(12.9898, 78.233))).y);
      vec3 sum = vec3(0.);
      for (int i = 0; i < ${STEPS}; i++) {
        vec3 p = vec3(d.x, up, d.z) * t, in_ = inside(p, texel * t, least);
        float height = p.y - 1., thick = smoothstep(0., ${SOFT}, in_.x) * smoothstep(-.02, .1, height);
        if (thick + before > 0.) {
          float here = left * (1. - exp(-${(THICK / 2).toFixed(2)} * min(went, 1.5 * fine) * (thick + before)));
          float faces = .5 - .5 * in_.y / sqrt(in_.y * in_.y + 3.), deep = max(0., in_.z - height);
          sum += here * exp(-t / ${HAZE.toFixed(1)}) * vec3(1., faces * exp(-mix(1., 2.2, max(0., uLit.y)) * deep), min(1., height / .8));
          left -= here;
        }
        before = thick;
        went = in_.x < 0. ? max(.5 * fine, -.55 * in_.x) : mix(.5, 1.4, smoothstep(0., ${SOFT}, in_.x)) * fine; // the farther from any of them, the longer the step
        t += went;
        if (t > end || left < .02) break;
      }
      // the veil lies on a plane, and ends in the haze
      float high = max(d.y, 0.) + .06, seen = 1. - packet(60., sqrt(1. - min(1., high * high)));
      vec2 q = d.xz / high;
      float gap = ${(4 / SIZE / RIM).toFixed(6)} / (1. + r) * (1. + dot(q, q));
      vec2 dx = vec2(gap, 0.), dy = dx.yx;
      float cover = thin(q, dx, dy).x, veil = .5 + .5 * sin(clamp(.9 * cover, -1.57, 1.57));
      veil *= seen * veil * (.72 + .5 * rows(q + vec2(.36, .93) * cover * .16, dx, dy).x);
      gl_FragColor = vec4(sum * smoothstep(-.01, .07, d.y), clamp(.62 * veil, 0., 1.));
    }`,
});

/** How much of the sky they cover at some time of the day, 0..1, if nothing worse is coming. The sun makes them: there are most of them after noon. */
const cover = (time, sun) => (0.07 + 0.11 * Math.min(1, Math.max(0, 1.6 * sun))) * (0.5 + 1.2 * scatter(Math.floor(time / 1600) * 1.7 + 5));
const smooth = (s) => { const q = Math.min(1, Math.max(0, s)); return q * q * (3 - 2 * q); };
/** How high the sum of the long waves is only on such a share of the land. */
const least = (share) => { const s = Math.min(share, 1 - share), t = Math.sqrt(-2 * Math.log(s)), z = t - (2.3 + 0.27 * t) / (1 + 0.99 * t + 0.045 * t * t); return share < 0.5 ? z : -z; };

Object.assign(shared, { uHeap: { value: null }, uHeapNext: { value: null }, uBlown: { value: [0, 0, 0, 0] }, uHeapTurn: { value: 0 }, uDimmed: { value: 1 } });

/** Needs psiGLSL. */
export const heapsGLSL = /* glsl */ `
${copiesGLSL}
uniform sampler2D uHeap, uHeapNext;   // the sky and what comes after it: see copies.js
uniform vec4 uBlown;                  // how far the wind and you have moved each of them since it was painted
uniform float uHeapTurn;              // share of the latter
// What of the clouds you see that way: how much of the sky the heaps cover; how much of that is in the light; how high up it is; and how much
// of a veil there is above. 'wide': what a sample covers, radians.
vec4 heaps(vec3 d, float wide) {
  float up = max(0., d.y), fine = log2(max(1., ${(SIZE / 2).toFixed(1)} * wide / (1. + up)));
  vec3 a = normalize(vec3(d.xz - uBlown.xy * up, up)), b = normalize(vec3(d.xz - uBlown.zw * up, up));
  return mix(copies(uHeap, ${SIZE.toFixed(1)}, .5 + ${(RIM / 2).toFixed(4)} * a.xy / (1. + a.z), fine), copies(uHeapNext, ${SIZE.toFixed(1)}, .5 + ${(RIM / 2).toFixed(4)} * b.xy / (1. + b.z), fine), uHeapTurn);
}
`;
/** Needs heapsGLSL and uLamp. */
export const dimsGLSL = /* glsl */ `
uniform float uDimmed;                // how much of the sun's light gets through them to you
// How much of it gets to p, beside that: their shadows wander over the land.
float dims(vec3 p) {
  float up = 1.12 - p.y / ${OVER.toFixed(1)}, low = max(.1, uLamp.y);
  vec3 d = normalize(vec3(p.xz / ${OVER.toFixed(1)} + uLamp.xz / low * up, up).xzy);
  return (1. - ${DIMS} * uPsi * min(1., heaps(d, .03).x * exp(${(1.2 / HAZE).toFixed(4)} / max(.1, d.y)))) / uDimmed;
}
`;

export function makeHeaps(hours) {
  const maps = [makeSheet(SIZE), makeSheet(SIZE)], less = makeCopies(SIZE, {}, false), stamps = [{ time: 0, at: [0, 0] }, { time: 0, at: [0, 0] }], sheet = new WebGLRenderTarget(PIECE, PIECE, { depthBuffer: false });
  const mesh = new Mesh(everywhere(), paint), scene = new Scene().add(mesh), camera = new Camera(), corner = new Vector2();
  mesh.frustumCulled = false;
  const pieces = []; // but for those in the corners, where there is no sky
  for (let i = 0; i < PIECES; i++) for (let j = 0; j < PIECES; j++) {
    const near = (n) => Math.max(0, Math.abs(n + 0.5 - PIECES / 2) - 0.5) / (PIECES / 2);
    if (Math.hypot(near(i), near(j)) < 1) pieces.push([i, j]);
  }
  let now = 0, next = 0, turned = 0, does = 'rests', lit = [0, 1, 0]; // which map is all there; which piece of the other one comes next; how far one has gone over into the other; and where the sun was then
  let kept = 0;                                                       // how much light they keep from you

  /** How high the sum of the long waves has to be for one of them to grow, by day and in what weather; and where there are fewer. */
  function threshold() {
    const sun = shared.uSun.value, flat = Math.hypot(sun[0], sun[2]) || 1;
    return [least(Math.min(0.93, cover(hours.time, sun[1]) + 0.9 * weather.gloom)),
      [sun[0] / flat, sun[2] / flat, 1.3 * (1 - weather.gloom) * Math.max(0, 1 - Math.max(0, sun[1]) / 0.3)]]; // so that you see it go down
  }

  /** Holds fast how the sky is now, from where you are. */
  function begin(you) {
    const { time } = hours, at = [you.x / OVER, you.z / OVER];
    does = 'paints';
    next = 0;
    stamps[1 - now] = { time, at };
    all.forEach((wave, n) => { uniforms.uOwn.value[n] = phase(wave, at, time); });
    for (const field of [thin, rows]) field.observe(at[0] - WIND[0] * time, at[1] - WIND[1] * time, time);
    const sun = shared.uSun.value, moon = shared.uMoon.value;
    lit = sun;
    uniforms.uLit.value = sun[1] > -0.1 || moon[1] < 0 ? sun : moon;
    [uniforms.uLeast.value, uniforms.uLane.value] = threshold();
  }
  function piece(renderer) {
    const [i, j] = uniforms.uFrom.value = pieces[next++], { texture } = maps[1 - now];
    renderer.setRenderTarget(sheet);
    renderer.render(scene, camera);
    renderer.copyTextureToTexture(sheet.texture, texture, null, corner.set(i * PIECE, j * PIECE));
    if (next < pieces.length) return;
    less.draw(renderer, texture);
    renderer.copyTextureToTexture(less.sheet.texture, texture, null, corner.set(SIZE, 0));
  }
  /** How far a map has moved since it was painted. */
  const moved = ({ time, at }, you) => [WIND[0] * (hours.time - time) + at[0] - you.x / OVER, WIND[1] * (hours.time - time) + at[1] - you.z / OVER];
  /** Tells the shaders which map holds, and where. */
  function tell(you) {
    const other = does === 'turns' ? 1 - now : now;
    shared.uHeap.value = maps[now].texture;
    shared.uHeapNext.value = maps[other].texture;
    shared.uHeapTurn.value = Math.sin(TAU / 4 * turned) ** 2;
    shared.uBlown.value = [...moved(stamps[now], you), ...moved(stamps[other], you)];
  }

  /** How much of what is that way they hide, as the shader has it, but for their finest bulges. */
  function before([dx, dy, dz], you) {
    if (dy < 0.02) return 0;
    const [low, [lx, lz, fewer]] = threshold(), flat = Math.hypot(dx, dz) || 1, limit = low + fewer * Math.exp(6 * ((dx * lx + dz * lz) / flat - 1));
    const at = [you.x / OVER, you.z / OVER], own = all.map((wave) => phase(wave, at, hours.time)), way = Math.min(DEEP / dy, REACH) / LOOKS;
    const sum = (waves, first, x, y, z) => Math.sqrt(2 / waves.length) * waves.reduce((v, [kx, ky, kz], n) => v + Math.cos(kx * x + ky * y + kz * z + own[first + n]), 0);
    let left = 1, covers = 0;
    for (let i = 0; i < LOOKS && left > 0.02; i++) {
      const t = 1 / dy + (i + 0.5) * way, [x, y, z] = [dx * t, dy * t, dz * t], v = sum(LONG, 0, x, y, z), over = v - limit;
      let high = HIGH * over * (1 - 0.18 * Math.abs(over)) - (y - 1), last = 0.35 * v;
      if (high < -0.4) continue;
      for (const n of [0, 1]) {
        last = sum(BULGES[n], LONG.length + 5 * n, x + 0.06 * last, y, z);
        high += BULGE[n] * (Math.sqrt(last * last + 0.08) - 0.74);
      }
      const here = left * (1 - Math.exp(-THICK * way * smooth(high / SOFT) * smooth((y - 0.98) / 0.12)));
      covers += here * Math.exp(-t / HAZE);
      left -= here;
    }
    return covers * smooth((dy + 0.01) / 0.08);
  }

  const shade = (you) => keeps(before(shared.uLamp.value, you), shared.uLamp.value[1]);

  const heaps = {
    mesh, less: less.mesh, before, shade,
    /** All of the sky at once. */
    paint(renderer, you) {
      const target = renderer.getRenderTarget();
      for (const map of maps) renderer.initRenderTarget(map);
      begin(you);
      while (next < pieces.length) piece(renderer);
      renderer.setRenderTarget(target);
      [now, turned, does] = [1 - now, 0, 'rests'];
      kept = shade(you);
      tell(you);
    },
    /** After the hours have told how light it is: less, while one of them is before the sun. */
    dim(you, dt) {
      kept += (shade(you) - kept) * (1 - Math.exp(-1.5 * dt * Math.max(1, hours.rate)));
      shared.uBeam.value *= shared.uDimmed.value = 1 - kept;
    },
    /** With every picture: a little more of the next one; and more than a little when you hurry time along, or come back after a while. */
    step(renderer, dt, you) {
      const sun = shared.uSun.value, age = Math.abs(hours.time - stamps[now].time), hurry = hours.rate > 4 || sun[0] * lit[0] + sun[1] * lit[1] + sun[2] * lit[2] < 0.99 || age > 4 * LASTS ? 8 : 1;
      if (Math.hypot(...moved(stamps[now], you)) > 1.5) heaps.paint(renderer, you);   // you are somewhere else
      else if (does === 'paints') {
        const target = renderer.getRenderTarget();
        for (let n = 0; n < hurry && next < pieces.length; n++) piece(renderer);
        renderer.setRenderTarget(target);
        if (next === pieces.length) does = 'turns';
      } else if (does === 'turns') {
        turned = Math.min(1, turned + hurry * dt / TURNS);
        if (turned === 1) [now, turned, does] = [1 - now, 0, 'rests'];
      } else if (age > LASTS) begin(you);
      tell(you);
    },
  };
  return heaps;
}
