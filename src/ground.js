import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, ShaderMaterial } from 'three';
import { psiGLSL, TAU } from './psi.js';
import { lightGLSL, shedGLSL } from './light.js';
import { skyGLSL } from './sky.js';
import { shadeGLSL } from './shade.js';
import { pastGLSL } from './trees.js';
import { foam, late, water } from './water.js';
import { tracesGLSL } from './traces.js';
import { clods, crumbs, drift, jag, land, LINE, mirrorGLSL, ripples, shared, sunlitGLSL, wrack } from './world.js';

// Land and sea are one surface: whichever wave stands higher. The mesh carries no shape of
// its own, only (ring, spoke) parameters: a fan, spread from the observer over the view.
const RINGS = 240, SPOKES = 160, NEAR = 0.4, FAR = 1100;
const STRETCH = Math.log(FAR / NEAR);

function parameters(rings, spokes) {
  const grid = new Float32Array((rings + 1) * (spokes + 1) * 2);
  const index = [];
  for (let r = 0, i = 0; r <= rings; r++) {
    for (let s = 0; s <= spokes; s++) {
      grid[i++] = r / rings;
      grid[i++] = s / spokes;
      if (r < rings && s < spokes) {
        const a = r * (spokes + 1) + s, b = a + spokes + 1;
        index.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('grid', new BufferAttribute(grid, 2));
  geometry.setIndex(index);
  return geometry;
}

const RINGS_ALIVE = 8; // footfalls whose waves are still running
const DUG = 12;   // holes and heaps in the sand around you

const dugGLSL = /* glsl */ `
uniform vec4 uDug[${DUG}]; // x, z, height (a hole's is below 0), width
uniform float jagPhase[${jag.modes.length}];
// Dug sand: holes are packets of depth with steep sides, heaps are cones, and neither is quite round.
// Height, slope, how disturbed.
vec4 dug(vec2 p) {
  vec4 s = vec4(0.);
  vec2 bent = vec2(9.);
  for (int i = 0; i < ${DUG}; i++) {
    vec2 d = p - uDug[i].xy;
    float w = uDug[i].w, h = psi(uDug[i].z, 0.).x;
    if (h == 0. || dot(d, d) > 9. * w * w) continue;
    if (bent.x == 9.) bent = ${jag.modes.map((m, n) => `psi(${m.a.toFixed(4)}, dot(p, vec2(${m.kx.toFixed(5)}, ${m.kz.toFixed(5)})) + jagPhase[${n}])`).join(' + ')};
    d = (d + bent) / w;
    float r = dot(d, d);
    if (h < 0.) {
      h *= exp(-r * r);
      s += vec4(h, -4. * r * h * d / w, -h);
    } else {
      float far = sqrt(r + .02), left = 1. - far, soft = sqrt(left * left + .01);
      s += vec4(.5 * h * (left + soft), -.5 * h * (1. + left / soft) * d / (far * w), .5 * h * (left + soft));
    }
  }
  return s;
}
`;

/**
 * The light that comes back from sand at p facing n: the more sun a slope catches, the shorter the path
 * difference. direct, open: shares of the sun's light and of your lamp's that get there; wet, fresh
 * (just dug): 0..1. Needs lightGLSL, shedGLSL, uLamp and uBeam.
 */
export const grainsGLSL = /* glsl */ `
vec3 grains(vec3 p, vec3 n, float direct, float open, float wet, float fresh) {
  float lit = direct * mix(1., 1.75, uHour.x) / (direct + mix(.13, .75, uHour.x));
  float fill = .5 + .5 * dot(n, uLamp);           // |1 + e^{iα}|² / 4: light from all around
  float blue = uHour.x * (1. - lit);              // by day it is the blue sky that lights the shade
  float nm = 625. - 100. * mix(.38, fill, .3 + .7 * uHour.w) - 215. * lit + 45. * wet + fresh * (55. * lit - 45.) + 150. * blue - 14. * uHour.x * lit;
  vec3 light = film(nm, mix(.3, .58 - .11 * uHour.x, uHour.w) * (1. - .62 * blue)) * (uFill * (.12 + .42 * fill) + uBeam * lit);
  float dusk = smoothstep(.75, .25, uFill);       // what shines by itself shows as the sky darkens
  if (dusk > 0.) light += film(372., .55) * (8. * dusk * shed(p, n) + 2.2 * open * torch(p, n));
  return light * (1. - .45 * max(wet, fresh));
}
`;

/** Tells what is in view: whether something is that lies at an offset from you, give or take `margin` metres. */
export function inView(margin) {
  const [heading, spread] = shared.uFan.value;
  if (spread > 3) return () => true;
  const fx = Math.sin(heading), fz = -Math.cos(heading), wide = Math.tan(spread / 2);
  return (dx, dz) => Math.abs(dx * fz - dz * fx) < (dx * fx + dz * fz + margin) * wide + margin;
}

export function makeGround() {
  const material = new ShaderMaterial({
    side: DoubleSide,
    uniforms: Object.assign(shared, {
      uReflection: { value: null },  // the mirrored world, encoded, alpha = something there
      uScreen: { value: [1, 1] },
      uFan: { value: [0, TAU] },     // heading and spread of the mesh
      uFootfall: { value: new Float32Array(RINGS_ALIVE * 4) }, // x, z, age, force
      uDug: { value: Float32Array.from({ length: DUG * 4 }, (_, i) => +(i % 4 === 3)) },
      uRod: { value: new Float32Array(6) },  // the detector's two ends
      uCoil: { value: [0, -9, 0, 0.14] },    // its ring: centre and radius
    }),
    vertexShader: /* glsl */ `
      ${psiGLSL}${mirrorGLSL}${land.glsl}${water.glsl}${late.glsl}${dugGLSL}
      attribute vec2 grid;
      uniform vec3 uLamp;
      ${sunlitGLSL}
      uniform vec2 uFan;
      varying vec3 vPos;      // x, z from the observer; y absolute
      varying vec4 vLand;     // height, slope, unresolved variance
      varying vec2 vShore;    // depth of the still water, and how late its waves come in
      varying float vDepth;
      varying float vSunlit;
      void main() {
        float radius = ${NEAR} * exp(grid.x * ${STRETCH.toFixed(6)});
        float heading = uFan.x + uFan.y * (grid.y - .5);
        vec2 p = grid.x == 0. ? vec2(0.) : radius * vec2(sin(heading), -cos(heading));
        vec2 dx = p * ${(STRETCH / RINGS).toFixed(6)}, dy = vec2(-p.y, p.x) * uFan.y / ${SPOKES}.;
        vLand = land(p, dx, dy);
        vShore = vec2(uTide - vLand.x, late(p, dx, dy).x);
        float level = uTide;
        if (vShore.x > -2. * RUN) {
          float gap = length(vec2(dot(vLand.yz, dx), dot(vLand.yz, dy)));
          level += surf(vShore.x, vShore.y, gap).x + sea(p, dx, dy).x * settled(vShore.x);
        }
        if (radius < 16.) vLand.x += dug(p).x;
        vDepth = level - vLand.x;
        vPos = vec3(p.x, max(vLand.x, level), p.y);
        vSunlit = radius < 420. && vDepth < 1.5 ? sunlit(vPos) : 1.;

        gl_Position = projectionMatrix * viewMatrix * vec4(vPos.x, mirrored(vPos.y), vPos.z, 1.);
      }`,
    fragmentShader: /* glsl */ `
      ${psiGLSL}${mirrorGLSL}${lightGLSL}${skyGLSL}${water.glsl}${foam.glsl}${tracesGLSL}${ripples.glsl}${drift.glsl}${wrack.glsl}${crumbs.glsl}${clods.glsl}${dugGLSL}
      uniform vec3 uEye, uLamp, uSparkle;
      uniform float uBeam;
      ${shedGLSL}${pastGLSL}${grainsGLSL}
      uniform vec4 uFootfall[${RINGS_ALIVE}];
      uniform vec3 uRod[2];
      uniform vec4 uCoil;
      ${shadeGLSL}
      uniform sampler2D uReflection;
      uniform vec2 uScreen;
      varying vec3 vPos;
      varying vec4 vLand;
      varying vec2 vShore;
      varying float vDepth;
      varying float vSunlit;

      // Slope of the rings your feet send out: packets that widen as they run.
      vec2 wake(vec2 p, float speed, float life) {
        vec2 slope = vec2(0.);
        for (int i = 0; i < ${RINGS_ALIVE}; i++) {
          vec2 away = p - uFootfall[i].xy;
          float r = length(away) + 1e-3, age = uFootfall[i].z;
          float front = r - speed * age, wide = .07 + .16 * speed * age;
          float a = uFootfall[i].w * exp(-front * front / (wide * wide) - age / life) / (1. + 1.5 * r);
          slope += away / r * psi(a, 26. * front / (1. + .8 * age)).y;
        }
        return slope;
      }

      // The same for what lies about your feet: the detector, and heaps of dug sand, on which p may lie
      // 'own' metres high.
      float pastNear(vec3 p, float own) {
        float open = 1.;
        vec3 a = uRod[0] - p, u = uRod[1] - uRod[0];    // where beam and rod come closest
        float b = dot(u, uLamp), s = clamp((b * dot(uLamp, a) - dot(u, a)) / (dot(u, u) - b * b + 1e-5), 0., 1.);
        vec3 q = a + s * u;
        float along = dot(q, uLamp);
        if (along > 0.) open *= 1. - .8 * smoothstep(.016 + .008 * along, .008, length(q - along * uLamp));
        float t = (uCoil.y - p.y) / uLamp.y;            // where it passes the coil's height
        if (t > 0.) open *= 1. - .8 * smoothstep(.018, .008, abs(length(uCoil.xz - p.xz - t * uLamp.xz) - uCoil.w));
        float low = length(uLamp.xz), rise = uLamp.y / low;
        for (int i = 0; i < ${DUG}; i++) {
          vec2 d = uDug[i].xy - p.xz;
          float ahead = dot(d, uLamp.xz) / low, aside = dot(d, d) - ahead * ahead, w = uDug[i].w;
          float top = max(0., uDug[i].z) * max(0., 1. - sqrt(max(0., aside)) / w);
          if (ahead > .3 * w) open *= 1. - .85 * smoothstep(0., .04, top - max(0., own) - rise * ahead - .01);
        }
        return open;
      }

      // Small things in wet sand and water light up where you step.
      float sparks(vec2 p) {
        float sum = 0.;
        for (int i = 0; i < ${RINGS_ALIVE}; i++) {
          vec2 away = p - uFootfall[i].xy;
          float r = dot(away, away), age = uFootfall[i].z;
          sum += step(.01, uFootfall[i].w) * exp(-r / (.018 + .05 * age) - 1.1 * age);
        }
        return sum;
      }

      vec3 sand(vec3 at, vec2 dx, vec2 dy, float wet, float dist) {
        vec4 slow = drift(at.xz, dx, dy);
        vec4 pit = dist < 16. ? dug(at.xz) : vec4(0.);
        float fresh = 0., crease = 0., own = pit.x, deep = smoothstep(.01, .12, -pit.x);
        if (pit.w > .0004) {
          vec4 c = clods(at.xz, dx, dy);                // |ψ| is a clod, and creased where ψ is 0
          float side = c.x / sqrt(c.x * c.x + 4e-7);
          fresh = smoothstep(.002, .014, pit.w + 1.3 * abs(c.x) - .006);
          pit.yz += fresh * side * c.yz;
          crease = fresh * exp(-abs(c.x) * 900.) * smoothstep(.02, .004, length(dx) + length(dy));
        }
        vec3 trodden = traces(at.xz, dx, dy, dist);
        pit.x += trodden.x;
        vec2 slope = vLand.yz + slow.yz * .6 + pit.yz + trodden.yz;
        if (dist < 110.) {
          const vec2 along = vec2(.315, .949);
          vec4 r = ripples(at.xz + along * slow.x * 3.2, dx, dy);
          slope += (1. - .9 * fresh) * (1. - .85 * wet) * clamp(.55 + 9. * slow.x, .15, 1.) * (r.yz + dot(r.yz, along) * 3.2 * slow.yz);
        }
        if (dist < 14.) slope += .5 * wake(at.xz, 2.6, .28);
        vec3 n = normalize(vec3(-slope.x, 1., -slope.y));
        float facing = dot(n, uLamp);
        // while the sun is low it only reaches the rim of a hole
        float direct = max(0., facing) * vSunlit * (1. - .95 * (1. - uLamp.y) * smoothstep(.005, .045, -pit.x));
        if (direct * uBeam > .0005) direct *= past(at) * shade(at) * (dist < 16. ? pastNear(at, own) : 1.);
        float open = 1.;
        if (uTorch.w > 0. && dist < 14.) {
          vec3 way = uTorch.xyz - at;                   // the coil stands in the light of its lamp
          float off = abs(length(at.xz + way.xz * (uCoil.y - at.y) / way.y - uCoil.xz) - uCoil.w);
          open = 1. - .8 * smoothstep(.018, .008, off) * step(0., uCoil.y - at.y);
        }
        // sand from below is damp and dark, and little light finds its way into a hole
        vec3 light = grains(at, n, direct, open, wet, fresh);
        if (abs(vLand.x - ${LINE}) < .08 && fresh < .9) { // crumbs of weed and shell, where the highest waves end
          float off = abs(vLand.x - wrack(at.xz, dx, dy).x) * 95.;
          if (off < 3.14) {
            float line = packet(1., cos(off)) * (1. - fresh), bits = crumbs(at.xz, dx, dy).x, blur = smoothstep(3., 11., dist);
            light *= 1. - .6 * line * mix(smoothstep(.4, .56, bits), .24, blur);
            light += film(300., .45) * (.3 * uFill + .7 * uBeam * direct) * line * mix(smoothstep(.55, .66, -bits), .012, blur);
          }
        }
        if (dist < 14.) light += uSparkle * 1.6 * smoothstep(.75, .25, uFill) * wet * sparks(at.xz);
        return light * (1. - .35 * deep) * (1. - .45 * crease);
      }

      void main() {
        if (uMirror < 0. && vDepth > 0.) discard;
        vec3 ray = vPos - uEye;
        float dist = length(ray);
        vec3 v = ray / dist;
        vec2 p = vPos.xz, dx = dFdx(p), dy = dFdy(p);

        // The mesh is too coarse for small waves, so the waterline is found again per pixel.
        vec4 s = vec4(0.), swash = vec4(0.);
        vec2 stirred = vec2(0.);
        float depth = vDepth, gap = length(vec2(dFdx(vShore.x), dFdy(vShore.x)));
        if (uMirror > 0. && vShore.x > -2. * RUN) {
          float rest = settled(vShore.x);
          s = sea(p, dx, dy) * vec4(vec3(rest), rest * rest);
          swash = surf(vShore.x, vShore.y, gap);
          s.xyz += vec3(uTide + swash.x, -swash.y * vLand.yz);
          if (dist < 14.) { stirred = .55 * wake(p, 1.1, 1.3); s.yz += stirred; }
          depth = s.x - vLand.x;
        }
        vec3 light = vec3(0.);
        if (depth < .1) {
          float wet = packet(120., cos(clamp(vShore.x + RUN, -1., 0.)));
          light = sand(vPos, dx, dy, wet, dist);
        }
        float skin = depth > 0. ? 1. - exp(-depth * 60.) : .9 * swash.w; // sheet of water, or the shine it left
        if (skin > .01 && uMirror > 0.) {
          vec3 n = normalize(vec3(-s.y, 1., -s.z));
          vec3 r = reflect(v, n);
          r.y = abs(r.y);
          vec3 above = sky(r, s.w);
          vec4 image = textureLod(uReflection, gl_FragCoord.xy / uScreen + n.xz * .25, 0.);
          above = mix(above, decode(image.rgb / max(image.a, .01)), image.a);

          // the bed, seen through the water, fading as the wave decays with depth
          float bounced = fresnel(dot(v, n), 1.33), path = depth / max(.12, -v.y);
          vec3 below = light;
          if (depth > 0.) {
            vec3 through = exp(-path * vec3(.9, .42, .34));
            below = film(640., .7) * .22 * uFill;
            if ((1. - bounced) * through.b > .02) {
              below = mix(below, sand(vPos + .7 * path * vec3(v.x, 0., v.z), dx, dy, 1., dist), through);
            }
          }
          light = mix(light, mix(below, above, bounced), skin);
        }
        if (swash.z > .01) {
          vec2 uphill = vLand.yz / (length(vLand.yz) + .01);  // foam rides up and down with the wave
          vec3 white = foam(p - .7 * uphill * swash.x / RUN, swash.z, length(dx) + length(dy));
          vec3 n = normalize(vec3(-.0022 * white.y, 1., -.0022 * white.z));
          float lit = vSunlit * (1. + (dot(n, uLamp) - uLamp.y) / (uLamp.y + .3)), dusk = smoothstep(.75, .25, uFill);
          vec3 shine = film(300., .46) * (.5 * uFill + .85 * uBeam * lit);
          if (dusk > 0.) shine += film(300., .46) * (5. * dusk * shed(vPos, n) + 1.4 * torch(vPos, n));
          light = mix(light, shine, white.x);
          light += uSparkle * white.x * (.35 + .65 * swash.z);
        }
        if (depth > 0. && uFill < .75 && dist < 14.) light += uSparkle * smoothstep(.75, .25, uFill) * (2.5 * length(stirred) + .7 * sparks(p));

        // Distance: the wave decays and the air's own light takes over.
        vec3 far = air(normalize(vec3(v.x, max(v.y, .015), v.z)));
        light = mix(far, light, exp(-dist / 330.));
        gl_FragColor = vec4(encode(light) + dither(gl_FragCoord.xy), 1.);
      }`,
  });
  // one mesh for the eye, a coarser one for the reflection
  const [direct, mirrored] = [1, 2].map((coarse) => {
    const mesh = new Mesh(parameters(RINGS / coarse, SPOKES / coarse), material);
    mesh.frustumCulled = false;
    return mesh;
  });

  return {
    direct, mirrored,

    /** Aims the mesh at what the camera sees; looking at your feet takes the full circle. */
    fan(camera, { yaw, pitch }) {
      const rise = Math.tan(camera.fov * TAU / 720);
      const reach = Math.cos(pitch) - rise * Math.abs(Math.sin(pitch));
      shared.uFan.value = [-yaw, reach > 0.05 ? 2 * Math.atan2(rise * camera.aspect, reach) + 0.2 : TAU];
    },

    /** Hands over the footfalls, newest first, whose rings are still running. */
    ring(footfalls, { x, z }, t) {
      footfalls.forEach((foot, i) =>
        shared.uFootfall.value.set([foot.x - x, foot.z - z, t - foot.at, foot.aloft ? 0 : foot.force], i * 4));
    },

    /** Hands over the holes and heaps, as [x, z, height, width]. */
    dig(packets, { x, z }) {
      shared.uDug.value.forEach((_, i, all) => { all[i] = +(i % 4 === 3); });
      packets.slice(0, DUG).forEach(([px, pz, height, width], i) =>
        shared.uDug.value.set([px - x, pz - z, height, width], i * 4));
    },
  };
}
