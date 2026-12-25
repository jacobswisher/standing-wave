import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, ShaderMaterial } from 'three';
import { psiGLSL, TAU } from './psi.js';
import { lightGLSL } from './light.js';
import { skyGLSL } from './sky.js';
import { orbitalGLSL, SHADOWS } from './trees.js';
import { foam, late, water } from './water.js';
import { tracesGLSL } from './traces.js';
import { drift, land, mirrorGLSL, ripples, shared } from './world.js';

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
// Dug sand: packets of height, steep-sided where it is missing. Height, slope, how disturbed.
vec4 dug(vec2 p) {
  vec4 s = vec4(0.);
  for (int i = 0; i < ${DUG}; i++) {
    vec2 d = (p - uDug[i].xy) / uDug[i].w;
    float r = dot(d, d), pit = step(uDug[i].z, 0.);
    float h = psi(uDug[i].z, 0.).x * exp(-mix(r, r * r, pit));
    s += vec4(h, -h * mix(2., 4. * r, pit) * d / uDug[i].w, abs(h));
  }
  return s;
}
`;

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

        // Is a dune between here and the lamp? Look towards it in lengthening steps.
        float cover = -1.;
        if (radius < 420. && vDepth < 1.5) {
          float rise = uLamp.y / length(uLamp.xz);
          vec2 way = normalize(uLamp.xz);
          for (float d = 5.; d < 175.; d *= 1.8) {
            cover = max(cover, (landFar(p + way * d) - vPos.y - rise * d) / (.05 * d + .15));
          }
        }
        vSunlit = .5 - .5 * sin(clamp(1.57 * cover, -1.57, 1.57));

        gl_Position = projectionMatrix * viewMatrix * vec4(vPos.x, mirrored(vPos.y), vPos.z, 1.);
      }`,
    fragmentShader: /* glsl */ `
      ${psiGLSL}${mirrorGLSL}${lightGLSL}${skyGLSL}${water.glsl}${foam.glsl}${tracesGLSL}${ripples.glsl}${drift.glsl}${orbitalGLSL}${dugGLSL}
      uniform vec4 uCrown[${SHADOWS}], uState[${SHADOWS}];  // centre and radius; quantum numbers
      uniform vec3 uBlend[${SHADOWS}], uShine[${SHADOWS}];
      uniform vec4 uFootfall[${RINGS_ALIVE}];
      uniform vec3 uRod[2];
      uniform vec4 uCoil;
      uniform vec3 uEye, uLamp, uSparkle;
      uniform float uBeam;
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

      // Share of the light arriving at p that no tree stands in the way of.
      float past(vec3 p) {
        float open = 1.;
        for (int i = 0; i < ${SHADOWS}; i++) {
          vec3 centre = uCrown[i].xyz - p;
          float along = dot(centre, uLamp), size = uCrown[i].w;
          vec3 miss = uLamp * along - centre;           // where the beam passes the crown
          float d = max(length(miss), 1e-4);
          if (along > 0. && d < size) {
            float edge = size * orbital(miss / d, uState[i], uBlend[i]) - d;
            open *= 1. - .8 * clamp(edge / (.04 + .012 * along) + .5, 0., 1.);
          }
          float t = dot(centre.xz, uLamp.xz) / dot(uLamp.xz, uLamp.xz);
          float off = length(centre.xz - t * uLamp.xz) / (.09 + .004 * t);
          if (t > 0. && uLamp.y * t < centre.y) open *= 1. - .8 * packet(1., cos(min(off, 3.14))) * step(off, 3.14) / (1. + .03 * t);
        }
        return open;
      }

      // The same for what lies about your feet: the detector, and heaps of dug sand.
      float pastNear(vec3 p) {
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
          float top = max(0., uDug[i].z) * exp(-aside / (w * w));
          if (ahead > .3 * w) open *= 1. - .85 * smoothstep(0., .04, top - rise * ahead - .01);
        }
        return open;
      }

      // Light that the crowns near you shed on a place facing n.
      vec3 shed(vec3 p, vec3 n) {
        vec3 sum = vec3(0.);
        for (int i = 0; i < ${SHADOWS}; i++) {
          vec3 way = uCrown[i].xyz - p;
          float far = dot(way, way), size = uCrown[i].w * uCrown[i].w;
          sum += uShine[i] * size * max(0., .3 + .7 * dot(n, way) / sqrt(far)) / (far + size);
        }
        return sum;
      }

      // Small things in wet sand and water light up where you step.
      float sparks(vec2 p) {
        float sum = 0.;
        for (int i = 0; i < ${RINGS_ALIVE}; i++) {
          vec2 away = p - uFootfall[i].xy;
          float r = dot(away, away), age = uFootfall[i].z;
          sum += exp(-r / (.018 + .05 * age) - 1.1 * age);
        }
        return sum;
      }

      // Sand: the more sun a slope catches, the shorter the path difference.
      vec3 sand(vec3 at, vec2 dx, vec2 dy, float wet, float dist) {
        vec4 slow = drift(at.xz, dx, dy);
        vec4 pit = dist < 16. ? dug(at.xz) : vec4(0.);
        float fresh = min(1., pit.w * 14.), deep = smoothstep(.01, .12, -pit.x);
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
        if (direct * uBeam > .0005) direct *= past(at) * (dist < 16. ? pastNear(at) : 1.);
        float lit = direct * mix(1., 1.75, uHour.x) / (direct + mix(.13, .75, uHour.x));
        float fill = .5 + .5 * facing;                  // |1 + e^{iα}|² / 4: light from all around
        float nm = 625. - 100. * mix(.38, fill, .3 + .7 * uHour.w) - 215. * lit + 45. * wet - 70. * fresh * (1. - lit);
        // sand from below is damp and dark, and little light finds its way into a hole
        vec3 light = film(nm - 14. * uHour.x * lit, mix(.3, .58 - .11 * uHour.x, uHour.w)) * (uFill * (.12 + .42 * fill) + uBeam * lit);
        if (uFill < .6) {
          vec3 dry = film(372., .55);
          light += dry * 8. * shed(at, n);
          if (dist < 14.) {
            vec3 way = uTorch.xyz - at;                 // the coil stands in the light of its lamp
            float off = abs(length(at.xz + way.xz * (uCoil.y - at.y) / way.y - uCoil.xz) - uCoil.w);
            light += dry * 2.2 * torch(at, n) * (1. - .8 * smoothstep(.018, .008, off) * step(0., uCoil.y - at.y));
            light += uSparkle * 1.6 * wet * sparks(at.xz);
          }
        }
        return light * (1. - .45 * max(wet, .5 * fresh)) * (1. - .35 * deep);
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
          float white = foam(p - .7 * uphill * swash.x / RUN, swash.z, length(dx) + length(dy));
          light = mix(light, film(300., .46) * (.5 * uFill + .85 * uBeam * vSunlit), white);
          light += uSparkle * white * (.35 + .65 * swash.z);
        }
        if (depth > 0. && uFill < .6 && dist < 14.) light += uSparkle * (2.5 * length(stirred) + .7 * sparks(p));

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
        shared.uFootfall.value.set([foot.x - x, foot.z - z, t - foot.at, foot.force], i * 4));
    },

    /** Hands over the holes and heaps, as [x, z, height, width]. */
    dig(packets, { x, z }) {
      shared.uDug.value.forEach((_, i, all) => { all[i] = +(i % 4 === 3); });
      packets.slice(0, DUG).forEach(([px, pz, height, width], i) =>
        shared.uDug.value.set([px - x, pz - z, height, width], i * 4));
    },
  };
}
