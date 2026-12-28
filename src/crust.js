import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Points, ShaderMaterial } from 'three';
import { airGLSL } from './sky.js';
import { lightGLSL } from './light.js';
import { psiGLSL, scatter, TAU } from './psi.js';
import { shared } from './world.js';

// What has lain in the sand for years comes up in a crust of it. You see that it is round, or long, but not what it is.
// Rub it with a finger and it comes away, grain by grain; once most of what you see is bare, the rest falls off.
// How a crust looks is told in metal.js.

const FINGER = 0.3;             // how far about a finger the crust gives way, of the size of the thing
const BITE = 0.62;              // how much of it goes where the finger has gone once across
export const ENOUGH = 0.55;     // of what you see must be bare for the rest to fall
const MANY = 320;               // grains in the air, at most
const LASTS = 0.95;             // s, till one is out of sight

/** Grains that fall, seen from your eye. */
function makeGrains() {
  const geometry = new BufferGeometry(), slots = {};
  for (const [name, size] of [['position', 3], ['speed', 3], ['born', 2]]) {
    slots[name] = new BufferAttribute(new Float32Array(MANY * size), size).setUsage(DynamicDrawUsage);
    geometry.setAttribute(name, slots[name]);
  }
  slots.born.array.fill(-9);
  const mesh = new Points(geometry, new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { ...shared, uClock: { value: 0 } },
    vertexShader: /* glsl */ `
      uniform float uPsi, uClock;
      uniform vec2 uScreen;
      attribute vec3 speed;
      attribute vec2 born;    // when, and how large it is
      varying float vLeft, vOwn;
      void main() {
        float age = uClock - born.x;
        vLeft = step(0., age) * (1. - smoothstep(${(0.6 * LASTS).toFixed(2)}, ${LASTS.toFixed(2)}, age)); vOwn = born.y;
        vec4 at = viewMatrix * modelMatrix * vec4((position + speed * age - vec3(0., 1.6 * age * age, 0.)) * uPsi, 1.);
        gl_Position = projectionMatrix * at;
        gl_PointSize = vLeft > 0. ? uScreen.y * projectionMatrix[1][1] * .0017 * (.6 + .8 * born.y) / -at.z : 0.;
      }`,
    fragmentShader: /* glsl */ `
      ${psiGLSL}${lightGLSL}${airGLSL}
      uniform float uBeam;
      varying float vLeft, vOwn;
      void main() {
        vec2 off = 2. * gl_PointCoord - 1.;
        float there = uPsi * packet(2.2, cos(min(3.14, 2.4 * length(off))));
        vec3 light = film(385. + 60. * vOwn, .55) * (.62 * uFill + .55 * uBeam) + film(380., .5) * 1.1 * uTorch.w;
        gl_FragColor = vec4(encode(light), vLeft * there);
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  let next = 0;
  return {
    mesh,
    /** One more, from a place, with a speed. */
    add([x, y, z], [u, v, w], now) {
      const n = next++ % MANY;
      slots.position.setXYZ(n, x, y, z);
      slots.speed.setXYZ(n, u, v, w);
      slots.born.setXY(n, now, scatter(next));
      for (const name in slots) slots[name].needsUpdate = true;
    },
    set clock(t) { mesh.material.uniforms.uClock.value = t; mesh.visible = t - slots.born.getX((next + MANY - 1) % MANY) < LASTS; },
  };
}

export function makeCrust(camera, hud) {
  const grains = makeGrains();
  let mesh = null, left = null, falls = false, clock = 0, count = 0;
  let area = null, seen = null, across = null, high = null, counts = null, many = 0; // see `facing`. Nothing is made anew while you rub
  let at = null, on = false;     // your finger, px from the middle of the screen, right and up; and whether it is there
  camera.add(grains.mesh);

  /** px that something has which is as large as it is far away. */
  const lens = () => innerHeight / 2 / Math.tan(camera.fov * TAU / 720);
  /** Where the thing is on the screen, px from the middle, and how large. */
  const spot = () => {
    const { position: { x, y, z }, scale, reach } = mesh, px = lens() / -z;
    return { x: x * px, y: y * px, r: reach * scale.x * px };
  };

  /** What you see of it: `many` points face you, `seen[k]` is so far `across` the screen and so `high`, px, and `counts` so much. */
  function facing() {
    mesh.updateMatrix();
    const m = mesh.matrix.elements, { position: { array: p }, normal: { array: q } } = mesh.geometry.attributes, px = lens(), size = mesh.scale.x;
    many = 0;
    for (let n = 0, i = 0; n < left.length; n++, i += 3) {
      const x = p[i], y = p[i + 1], z = p[i + 2], a = q[i], b = q[i + 1], c = q[i + 2];
      const vx = m[0] * x + m[4] * y + m[8] * z + m[12], vy = m[1] * x + m[5] * y + m[9] * z + m[13], vz = m[2] * x + m[6] * y + m[10] * z + m[14];
      const towards = -((m[0] * a + m[4] * b + m[8] * c) * vx + (m[1] * a + m[5] * b + m[9] * c) * vy + (m[2] * a + m[6] * b + m[10] * c) * vz);
      if (!(towards > 0)) continue;
      seen[many] = n;
      across[many] = px * vx / -vz;
      high[many] = px * vy / -vz;
      counts[many++] = towards / size / Math.sqrt(vx * vx + vy * vy + vz * vz) * area[n];
    }
  }

  /** A grain comes off at point n. */
  function shed(n, far) {
    const { matrix: { elements: m }, geometry: { attributes: { position, normal } } } = mesh, chance = (k) => scatter(++count * 1.7 + k) - 0.5;
    const turned = ([x, y, z]) => [m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z, m[2] * x + m[6] * y + m[10] * z];
    const from = turned([position.getX(n), position.getY(n), position.getZ(n)]), way = turned([normal.getX(n), normal.getY(n), normal.getZ(n)]), long = Math.hypot(...way) || 1;
    grains.add(from.map((v, k) => v + m[12 + k]), way.map((v, k) => far * (v / long + 0.8 * chance(k)) + (k === 1 ? 0.5 * far : 0)), clock);
  }

  const crust = {
    speed: 0,                    // of your finger on it, in sizes of the thing per second
    side: 0,                     // and how far to your right it is, −1..1
    bare: 1,                     // how much of what you see is

    /** Bakes one onto something that you are about to hold up. */
    cover(thing) {
      mesh = thing;
      const { geometry } = mesh, { array: p } = geometry.attributes.position, { array: index } = geometry.index, size = p.length / 3;
      left = new Float32Array(size).fill(1);
      geometry.setAttribute('crust', new BufferAttribute(left, 1).setUsage(DynamicDrawUsage));
      [area, across, high, counts] = Array.from({ length: 4 }, () => new Float32Array(size));
      seen = new Uint32Array(size);
      for (let i = 0; i < index.length; i += 3) { // to each point the triangles about it
        const a = 3 * index[i], b = 3 * index[i + 1], c = 3 * index[i + 2];
        const x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], u = p[c] - p[a], v = p[c + 1] - p[a + 1], w = p[c + 2] - p[a + 2];
        const wide = Math.sqrt((y * w - z * v) ** 2 + (z * u - x * w) ** 2 + (x * v - y * u) ** 2);
        area[index[i]] += wide;
        area[index[i + 1]] += wide;
        area[index[i + 2]] += wide;
      }
      for (const child of mesh.children) child.visible = false;
      falls = on = false;
      at = null;
      crust.bare = crust.speed = 0;
    },

    /** Your finger went along `path` since the last frame: see `written` in input.js. Tells whether it is on the thing. */
    rub(path, dt) {
      const { x, y, r } = spot(), wide = FINGER * r, ways = [];
      hud.rubs = { x: innerWidth / 2 + x, y: innerHeight / 2 - y, r: 1.25 * r };
      at ??= [x - 0.9 * r, y + 0.5 * r];
      let went = 0, free = false;
      for (const one of path ?? []) {
        if (one.x !== undefined) {
          const to = [one.x * innerWidth / 2, one.y * innerHeight / 2];
          if (on) ways.push([at, to]);
          at = to;
          on = true;
        } else if (one.dx !== undefined) {
          const to = [at[0] + one.dx, at[1] - one.dy], off = Math.hypot(to[0] - x, to[1] - y), most = 1.15 * r;
          if (off > most) { to[0] = x + (to[0] - x) * most / off; to[1] = y + (to[1] - y) * most / off; }
          ways.push([at, to]);
          at = to;
          on = free = true;
        } else on = false;
      }
      if (free) hud.point({ x: innerWidth / 2 + at[0], y: innerHeight / 2 - at[1] });
      facing();
      let all = 0, bare = 0, changed = false;
      for (const [from, to] of ways) {
        const long = Math.hypot(to[0] - from[0], to[1] - from[1]);
        if (Math.hypot((from[0] + to[0]) / 2 - x, (from[1] + to[1]) / 2 - y) < 1.2 * r) went += long;
        const steps = Math.ceil(long / (0.4 * wide));
        for (let k = 1; k <= steps; k++) {
          const px = from[0] + (to[0] - from[0]) * k / steps, py = from[1] + (to[1] - from[1]) * k / steps;
          for (let i = 0; i < many; i++) {
            const n = seen[i], off = ((across[i] - px) ** 2 + (high[i] - py) ** 2) / wide ** 2, was = left[n];
            if (off >= 1 || !was) continue;
            left[n] = Math.max(0, was - 0.75 * BITE * (long / steps / wide) * (1 - off));
            changed = true;
            if (was > 0.35 && left[n] <= 0.35 && scatter(++count * 0.37) < 8.4 / Math.sqrt(many)) shed(n, 0.05);
          }
        }
      }
      if (changed) mesh.geometry.attributes.crust.needsUpdate = true;
      for (let i = 0; i < many; i++) {
        all += counts[i];
        bare += counts[i] * (1 - Math.min(1, left[seen[i]] / 0.55));
      }
      crust.bare = all ? bare / all : 0;
      crust.side = Math.max(-1, Math.min(1, 2 * at[0] / innerWidth));
      crust.speed += (went / r / dt - crust.speed) * (1 - Math.exp(-18 * dt));
      return crust.speed > 0.4;
    },

    /** All that is left of it falls. */
    fall() {
      if (!mesh || falls) return;
      falls = true;
      hud.rubs = null;
      hud.point(null);
      crust.speed = 0;
      mesh.updateMatrix();
      for (const child of mesh.children) child.visible = true;
      const some = [];
      for (let n = 0; n < left.length; n++) if (left[n] > 0.2) some.push(n);
      for (let k = 0; k < Math.min(170, some.length); k++) shed(some[Math.floor(scatter(k * 3.3 + count) * some.length)], 0.12 * (0.4 + scatter(k + count)));
    },

    /** Moves on what falls. */
    step(dt) {
      clock += dt;
      grains.clock = clock;
      if (!falls) return;
      let most = 0;
      for (let n = 0; n < left.length; n++) most = Math.max(most, left[n] *= Math.exp(-(9 + 14 * scatter(n * 0.71)) * dt));
      if (most < 0.02) { left.fill(0); falls = false; mesh.geometry.attributes.crust.needsUpdate = true; mesh = null; return; }
      mesh.geometry.attributes.crust.needsUpdate = true;
    },
  };
  return crust;
}
