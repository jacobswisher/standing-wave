import { DoubleSide, Group, Mesh, ShaderMaterial } from 'three';
import { grainsGLSL, wrinklesGLSL } from './ground.js';
import { atOnce } from './later.js';
import { lightGLSL, shedGLSL } from './light.js';
import { stand } from './metal.js';
import { psiGLSL } from './psi.js';
import { airGLSL, hazeGLSL } from './sky.js';
import { tracesGLSL } from './traces.js';
import { trails } from './trails.js';
import { pastGLSL } from './trees.js';
import { drift, land, ripples, shared, sunlit } from './world.js';

// A castle of sand, where a child has been today (see trails.js). It is lit like the sand it is made of. By night it
// sinks back into the beach with everybody's prints.

const FAR = 60;             // m

const place = { uAt: { value: [0, 0, 0] }, uWay: { value: [1, 0] }, uSlope: { value: [0, 0] }, uHigh: { value: 1 }, uSunlit: { value: 1 } };
const vertex = (put, near) => /* glsl */ `
  ${psiGLSL}${hazeGLSL}${land.glsl}
  attribute vec3 coat;
  uniform vec3 uEye, uAt, uLamp;
  uniform vec2 uWay, uSlope;
  uniform float uHigh, uSunlit;
  varying vec3 vPos, vNormal, vCoat;
  varying vec4 vHaze;
  varying float vUp;           // m over the sand
  vec3 turned(vec3 p) { return vec3(uWay.x * p.x - uWay.y * p.z, p.y, uWay.y * p.x + uWay.x * p.z); }
  void main() {
    vec3 p = uPsi * turned(position * vec3(1., uHigh, 1.));
    vCoat = coat;
    vUp = p.y - dot(uSlope, p.xz);
    ${put}
    vHaze = haze(vPos - uEye, uSunlit);
    // as deep in the picture as if it lay ${near} m higher: above every ripple
    gl_Position = projectionMatrix * viewMatrix * vec4(mix(vPos, uEye, ${near} / max(.3, uEye.y - vPos.y)), 1.);
  }`;
const fragment = (light) => /* glsl */ `
  ${psiGLSL}${lightGLSL}${airGLSL}${tracesGLSL}${ripples.glsl}${drift.glsl}
  uniform vec3 uEye, uLamp;
  uniform float uBeam, uSunlit;
  ${shedGLSL}${grainsGLSL}${wrinklesGLSL}${pastGLSL}
  varying vec3 vPos, vNormal, vCoat;
  varying vec4 vHaze;
  varying float vUp;
  void main() {
    vec3 light;
    ${light}
    gl_FragColor = vec4(encode(mix(vHaze.rgb, light, vHaze.a)) + dither(gl_FragCoord.xy), 1.);
  }`;

const body = new ShaderMaterial({
  side: DoubleSide, uniforms: Object.assign(place, shared),
  vertexShader: vertex('vPos = uAt + p; vNormal = turned(normal);', '.05'),
  fragmentShader: fragment(/* glsl */ `
    if (vUp < 0.) discard;
    vec3 n = normalize(vNormal);
    if (dot(n, normalize(vPos - uEye)) > .2) n = -n;
    float facing = dot(n, uLamp), direct = max(0., facing) * uSunlit;
    if (direct * uBeam > .0005) direct *= past(vPos);
    light = vCoat.z > 0.
      ? film(vCoat.x, vCoat.y) * vCoat.z * (uFill * (.4 + .5 * (.5 + .5 * n.y)) + uBeam * (.9 * direct + .3 * uSunlit * (.5 + .5 * facing)) + 8. * smoothstep(.75, .25, uFill) * shed(vPos, n) + torch(vPos, n))
      : grains(vPos, normalize(n + vec3(0., .6, 0.)), direct, 1., max(.25, .72 * uWeather.w), 0.); // (the beach lights it from below, too)`),
});
// Its shadow is the castle itself, moved along the beam until it lies on the land. There, too, are ripples and prints.
const shadow = new ShaderMaterial({
  side: DoubleSide, uniforms: place,
  vertexShader: vertex(/* glsl */ `
    float steep = max(.13, uLamp.y - dot(uSlope, uLamp.xz)), far = max(0., vUp) / steep;
    vec3 from = uAt + p;
    far = max(0., far + (from.y - uLamp.y * far - land(from.xz - uLamp.xz * far, vec2(0.), vec2(0.)).x) / steep); // (the land is not flat)
    vec4 there = land(from.xz - uLamp.xz * far, vec2(0.), vec2(0.));
    vPos = vec3(from.x - uLamp.x * far, there.x, from.z - uLamp.z * far);
    vNormal = there.xyz;`, '.03'),
  fragmentShader: fragment(/* glsl */ `
    vec2 p = vPos.xz, dx = dFdx(p), dy = dFdy(p);
    vec4 slow = drift(p, dx, dy);
    float wet = .72 * damp(slow.x);
    vec2 slope = vNormal.yz + .6 * slow.yz + traces(p, dx, dy, distance(vPos, uEye)).yz + (1. - .85 * wet) * wrinkles(p, slow, dx, dy);
    vec3 n = normalize(vec3(-slope.x, 1., -slope.y));
    light = grains(vPos, n, .1 * max(0., dot(n, uLamp)) * uSunlit, 1., wet, 0.);`),
});

export function makeCastle() {
  const mesh = new Group(), geometry = atOnce(stand('castle')), pair = [new Mesh(geometry, shadow), new Mesh(geometry, body)];
  for (const one of pair) { one.frustumCulled = false; mesh.add(one); }
  let at = null;            // where the nearest one is, from you

  return {
    mesh,
    /** Puts it where it is, if there is one near you. */
    gather(you) {
      const { left } = trails, [spot] = left > 0.01 ? trails.spots(you, FAR).filter(({ kind }) => kind === 'castle') : [];
      at = spot ? [spot.x - you.x, spot.z - you.z] : null;
      for (const one of pair) one.visible = Boolean(at);
      if (!at) return;
      const [height, gx, gz] = land.at(...at), way = spot.x + spot.z, grown = left * Math.min(1, (FAR - Math.hypot(...at)) / 6);
      place.uAt.value = [at[0], height, at[1]];
      place.uWay.value = [Math.cos(way), Math.sin(way)];
      place.uSlope.value = [gx, gz];
      place.uHigh.value = grown;
      place.uSunlit.value = sunlit(at[0], height + 0.15, at[1]);
    },
    /** Whether it stands over an offset from you. */
    covers: (x, z) => Boolean(at) && Math.hypot(x - at[0], z - at[1]) < 0.45,
  };
}
