// Writes src/drawn.js: the drawings of the notebook (see src/notes.js), as waves. Whoever lives on the island sits for theirs. The app is opened in
// a browser without a window, and each of them is put before an empty ground there, alone, in the light of a clear noon, and looked at from where you
// know it best; trace.mjs takes that picture apart. What nobody can put on a stool, flowers and whatever the sky does, is drawn by strokes.mjs.
// Needs playwright, as the tests do. `npm run drawings`, or only some of them: `npm run drawings -- deer gull`
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

globalThis.matchMedia ??= () => ({ matches: false });
const { pack, trace } = await import('./trace.mjs'), { unpack } = await import('../src/curves.js'), { STROKES } = await import('./strokes.mjs'), OUT = new URL('../src/drawn.js', import.meta.url), ACROSS = 768; // px of a picture

// Who: as what they are made (see `studio`), who of these they are, how they hold themselves; how high the picture is, m, where its middle lies, and from
// which side it is taken, radians round and up; and into how many paints it is taken apart, and how much of what is fine in it is let go, px.
const SITTERS = {
  gull: ['feathers', 'gull', {}, { high: 0.62, mid: [0, 0.2, 0], az: 1.25 }, { paints: 9 }],
  sanderling: ['feathers', 'sanderling', {}, { high: 0.3, mid: [0, 0.09, 0], az: 1.25 }, { paints: 9 }],
  'ghost crab': ['feathers', 'crab', {}, { high: 0.2, mid: [0, 0.045, 0], az: 0.2, el: 0.35 }, { paints: 9 }],
  seal: ['fur', 'seal', { raise: 0.75, tail: 0.5, gaze: 0.6, dark: 0.35 }, { high: 1.95, mid: [-0.02, 0.26, 0], az: 1.1, el: 0.12 }, { paints: 9 }],
  dog: ['pelt', 'dog', { sit: 1, gaze: { yaw: 0.75, pitch: 0.06, roll: 0.12 }, face: [0.45, 0.9, 0, 0] }, { high: 1, mid: [0.02, 0.36, 0], az: 1.15, el: 0.06 }, { paints: 10 }],
  flamingo: ['stilts', 'flamingo', { head: [0.23, 0.74, 0], bill: -0.15, comes: 1.35, leaves: [0.25, 0], pitch: 0.05 }, { high: 1.75, mid: [0.02, 0.8, 0], az: 1.35 }, { paints: 10 }],
  heron: ['stilts', 'heron', { head: [0.17, 0.33, 0], bill: -0.06, comes: 1.3, leaves: [0.3, 0], pitch: 0.42, hides: 0.24 }, { high: 1.1, mid: [0.05, 0.45, 0], az: 1.4 }, { paints: 10 }],
  stork: ['stilts', 'stork', { head: [0.27, 0.5, 0], bill: -0.42, comes: 1.35, pitch: 0.1 }, { high: 1.4, mid: [0.05, 0.62, 0], az: 1.35 }, { paints: 9 }],
  deer: ['hides', 'deer', { pose: 'stands' }, { high: 1.55, mid: [0.02, 0.6, 0], az: 1.2, el: 0.06 }, { paints: 9 }],
  fawn: ['hides', 'deer', { pose: 'stands', size: 0.6, spots: 1 }, { high: 0.95, mid: [0, 0.36, 0], az: 1.2, el: 0.06 }, { paints: 9 }],
  roebuck: ['hides', 'deer', { pose: 'looks', horns: 1 }, { high: 1.75, mid: [0.02, 0.68, 0], az: 1.2, el: 0.06 }, { paints: 9 }],
  rabbit: ['hides', 'rabbit', { pose: 'stands' }, { high: 0.46, mid: [0, 0.13, 0], az: 1.15, el: 0.1 }, { paints: 8 }],
  urchin: ['dwellers', 'urchin', {}, { high: 2, mid: [0, 0.35, 0], el: 0.45 }, { paints: 7 }],
  snakelocks: ['dwellers', 'snakelocks', {}, { high: 3.9, mid: [0, 0.75, 0], el: 0.4 }, { paints: 8 }],
  beadlet: ['dwellers', 'beadlet', {}, { high: 3.1, mid: [0, 0.42, 0], el: 0.6 }, { paints: 9, round: 1.6 }],
  star: ['dwellers', 'star', { way: 0.5 }, { high: 1.3, mid: [0.03, 0.05, 0], el: 0.95 }, { paints: 7, round: 2.5 }],
  limpet: ['dwellers', 'limpet', {}, { high: 1.4, mid: [0, 0.2, 0], el: 0.5 }, { paints: 8, round: 2 }],
  winkle: ['dwellers', 'winkle', {}, { high: 1.55, mid: [0, 0.3, 0], az: 3.75, el: 0.6 }, { paints: 8, round: 3 }],
  hermit: ['dwellers', 'hermit', {}, { high: 1.9, mid: [0, 0.38, 0.04], az: 4.4, el: 0.3 }, { paints: 10, round: 2.5 }],
  goby: ['dwellers', 'goby', {}, { high: 1.4, mid: [-0.05, 0.12, 0], az: 1.3, el: 0.4 }, { paints: 9, round: 2 }],
  crab: ['dwellers', 'crab', {}, { high: 2.2, mid: [0, 0.2, 0], az: 0, el: 0.6 }, { paints: 8 }],
  prawn: ['dwellers', 'prawn', {}, { high: 1.9, mid: [0.14, 0.2, 0], az: 1.45, el: 0.15 }, { paints: 9 }],
  wrack: ['dwellers', 'wrack', {}, { high: 1.4, mid: [0, 0.42, 0], az: 1.2, el: 0.15 }, { paints: 7 }],
  ribbons: ['dwellers', 'ribbons', {}, { high: 1.9, mid: [0, 0.35, 0], az: 0.9, el: 0.2 }, { paints: 7 }],
  ...Object.fromEntries(['blue', 'brimstone', 'tortoiseshell', 'white', 'peacock', 'grayling'].map((name, which) =>
    [name, ['wings', which, {}, { high: 2.3, mid: [0, 0, 0], el: 1.45 }, { paints: [5, 6, 8, 5, 9, 8][which] }]])),
};

/** Runs in the page. Lets one of them sit, and gives the picture: px × px points, [r, g, b, a] each, colours times how much there is of them, the lowest row first. */
async function studio([make, who, how, { az = Math.PI / 2, el = 0.08, mid, high }, px]) {
  const [THREE, { shared, land }] = await Promise.all([import('three'), import('/src/world.js')]), of = (name) => import(`/src/${name}.js`), { sin, cos, hypot, asin, min, max } = Math, within = (v, a, b) => min(b, max(a, v));
  const flat = { at: land.at, survey: land.survey };   // there is a floor in here, and it is level
  Object.assign(land, { at: () => [0, 0, 0], survey: () => [0, 0, 0] });

  const sits = {
    async feathers() {
      const some = (await of('feathers')).makeFeathers(who, 1);
      some.clear();
      some.put({ rest: true, at: [0, 0, 0], way: 0, pitch: 0, roll: 0, phase: 0, swing: 0, hold: 0, sun: 1, level: -9, ...how });
      some.done();
      return some.mesh.children;
    },
    async stilts() {
      const { head, bill, turn = 0, comes, leaves = [0, 0], pitch = 0, hides = 0 } = how, some = (await of('stilts')).makeStilts(who, 1), [above, below, apart] = some.kind.legs, stands = 0.985 * (above + below);
      some.clear();
      some.put({ at: [0, stands, 0], way: 0, pitch, head, bill, turn, comes, leaves, hides, spread: 0, phase: 0, swing: 0, hold: 0, left: [0.03, -stands, -apart, 0], right: [-0.05, -stands, apart, 0], sun: 1, level: -9 });
      some.done();
      return some.mesh.children.slice(0, 2);
    },
    async hides() {
      const some = (await of('hides')).makeHides(who, 1), { pose, size = 1, horns = 0, spots = 0 } = how, stride = (await of('strides')).makeStride(who, () => 0), one = { x: 0, z: 0, way: 0, speed: 0, turn: 0, phase: 0, size, pose, rate: 9, yaw: 0, nods: 0, reaches: false };
      for (let n = 0; n < 200; n++) stride.step(one, { x: 0, z: 0 }, 1 / 60, 0);
      some.clear();
      some.put(stride.row, { away: 1, sun: 1, horns, spots, flare: 0, ears: [0.1, 0.2, 0.1, 0.2], tail: 0, lies: 0 });
      some.done();
      return some.meshes.slice(0, 2);
    },
    async dwellers() {
      const folk = (await of('dwellers')).makeDwellers({ [who]: 1 });
      while (!folk.kinds[who]) await new Promise((go) => setTimeout(go, 20)); // it is made a little in every frame
      const { mesh } = folk.kinds[who], { index, attributes: { coat } } = mesh.geometry, lit = [];
      for (let n = 0; n < index.count; n += 3) if (coat.getX(index.getX(n)) > -500) lit.push(...[0, 1, 2].map((k) => index.getX(n + k)));
      mesh.geometry.setIndex(lit);     // without the darkness under it
      folk.clear();
      folk.put(who, { x: 0, y: 0, z: 0, size: 1, way: 0, gx: 0, gz: 0, shut: 0, beat: 0, hue: 0, bright: 1, lively: 1, sun: 1, level: -9, ...how });
      folk.send();
      return [mesh];
    },
    async wings() {
      const { mesh } = (await of('insects')).makeInsects(), { place, pose, state } = mesh.geometry.attributes;
      place.setXYZW(0, 0, 0, 0, 1);
      pose.setXYZW(0, -0.5, 0, 0.12, who);
      state.setXY(0, 1, 1);
      place.data.needsUpdate = mesh.visible = true;
      mesh.geometry.instanceCount = 1;
      return [mesh];
    },
    async pelt() {
      const pelt = (await of('pelt')).makePelt(), gait = (await of('gait')).makeGait(), { sit, gaze, face } = how, you = { x: 0, z: 0 };
      for (let n = 0; n < 180; n++) gait.step({ x: 0, z: 0, way: 0, speed: 0, turn: 0, phase: 0.2, level: -9, tail: { up: 0.8, wags: 0.3 }, neck: 0, gaze, sit }, you, 1 / 60, n / 60);
      const values = { uLine: gait.lines, uSide: gait.sides, uSkull: gait.skull, uPelt: [0, 0, 0.3, 1], uBed: [0, 0, 0, 1], uLit: 1, uLevel: -9, uPaws: gait.feet.flatMap(({ x, y, z }) => [x, y, z, 1]), uFace: face };
      for (const [name, value] of Object.entries(values)) pelt.uniforms[name].value = value;
      return [pelt.skin, pelt.coat];
    },
    async fur() {                    // see `pose` in seals.js
      const { makeFur, POINTS, STEP } = await of('fur'), fur = makeFur(), spine = new Float32Array(4 * POINTS), { raise, tail, gaze, dark } = how, MIDDLE = 6;
      const lies = [0.035, 0.045, 0.062, 0.078, 0.095, 0.102, 0.104, 0.095, 0.077, 0.052, 0.035, 0.06, 0.1], raised = [0.05, 0.4, 0.95, 0.85, 0.4, 0.12], turned = [1, 1, 0.8, 0.5, 0.22, 0.06], bent = [0, 0.12, 0.3, 0.45, 0.45, 0.35];
      const way = (k) => { const yaw = k < MIDDLE ? gaze * turned[k] : 0, tilt = asin(within((lies[k] - lies[k + 1]) / STEP, -0.9, 0.9)) + (k < MIDDLE ? raise * raised[k] : -tail * bent[k - MIDDLE]); return [cos(tilt) * cos(yaw), sin(tilt), cos(tilt) * sin(yaw)].map((v) => v * STEP); };
      const put = (k, at) => at.forEach((v, n) => { spine[4 * k + n] = v; });
      for (let k = MIDDLE, at = [0, lies[MIDDLE], 0]; k >= 0; k--) { put(k, at); if (k) at = at.map((v, n) => v + way(k - 1)[n]); }
      for (let k = MIDDLE, at = [0, lies[MIDDLE], 0]; k < POINTS - 1; k++) { at = at.map((v, n) => v - way(k)[n]); at[1] = max(at[1], k > 9 ? 0.05 : 0.03); put(k + 1, at); }
      const high = spine[13] + 0.42 * (spine[17] - spine[13]) - 0.062, hang = within(asin(within((high - 0.02) / 0.17, -0.2, 0.95)) - 0.43, -0.5, 1.2);
      const values = { uSpine: spine, uMoves: [0, 0, 0, 0.3], uHang: [hang, hang, 0], uBed: [0, 0, 0, 1], uFur: [1, dark, 0, 1], uLit: 1, uLevel: -9, uStir: [0, 0], uSince: 0 };
      for (const [name, value] of Object.entries(values)) fur.uniforms[name].value = value;
      return [fur.dry];
    },
  };
  globalThis.easel ??= new THREE.WebGLRenderer({ antialias: false });
  easel.outputColorSpace = THREE.LinearSRGBColorSpace;
  const meshes = await sits[make](), scene = new THREE.Scene().add(...meshes), camera = new THREE.PerspectiveCamera(2 * Math.atan(high / 60) * 180 / Math.PI, 1, 1, 100), up = new THREE.Vector3(0, 1, 0), to = new THREE.Vector3(cos(el) * cos(az), sin(el), cos(el) * sin(az));
  camera.position.set(...mid).addScaledVector(to, 30);
  camera.lookAt(...mid);
  for (const mesh of meshes) mesh.visible = true;
  // the light comes from the upper left, and a little from behind you
  const right = new THREE.Vector3().crossVectors(up, to).normalize(), sun = to.clone().multiplyScalar(0.56).addScaledVector(right, -0.55).addScaledVector(up, 0.62).normalize().toArray(), kept = {};
  const light = { uPsi: 1, uSun: sun, uLamp: sun, uBeam: 1.35, uFill: 1.18, uPupil: 1, uHour: [1, 0, 0, 1], uWeather: [0, 0, 0, 0], uMist: [0, 9, 0], uAurora: [0, 0, 0], uMirror: 1, uPower: 1, uEye: camera.position.toArray(), uPixel: high / 30 / px };
  for (const [name, value] of Object.entries(light)) { kept[name] = shared[name].value; shared[name].value = value; }
  const target = new THREE.WebGLRenderTarget(px, px, { samples: 4 });
  const [dark, white] = [0x000000, 0xffffff].map((ground) => { // once before black and once before white: what differs shone through it
    const data = new Uint8Array(4 * px * px);
    easel.setRenderTarget(target);
    easel.setClearColor(ground, 1);
    easel.clear();
    easel.render(scene, camera);
    easel.readRenderTargetPixels(target, 0, 0, px, px, data);
    return data;
  });
  for (const [name, value] of Object.entries(kept)) shared[name].value = value;
  Object.assign(land, flat);
  target.dispose();
  let text = '';
  for (let n = 0; n < 4 * px * px; n += 4) {
    const through = [0, 1, 2].reduce((sum, c) => sum + white[n + c] - dark[n + c], 0) / 3;
    text += String.fromCharCode(dark[n], dark[n + 1], dark[n + 2], within(Math.round(255 - through), 0, 255));
  }
  return btoa(text);
}

const asked = process.argv.slice(2), wanted = (name) => !asked.length || asked.includes(name), { DRAWN: before = {} } = existsSync(OUT) ? await import(OUT) : {}, drawn = {};
if (Object.keys(SITTERS).some(wanted)) {
  const { serve } = await import('./serve.mjs'), { chromium } = createRequire(import.meta.url)('playwright'), { server, url } = await serve(), browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 64, height: 64 } });
  page.on('pageerror', ({ message }) => { console.error(message); process.exitCode = 1; });
  await page.addInitScript(() => localStorage.setItem('standing-wave', JSON.stringify({ dug: [], found: {}, kept: [], at: { x: -16.8, z: 348, yaw: 0.4 }, time: 860 })));
  await page.goto(url);
  await page.waitForFunction(async () => (await import('/src/world.js')).shared.uTime.value > 0); // by now everybody shares the same light
  for (const [name, [make, who, how, view, taken]] of Object.entries(SITTERS)) if (wanted(name)) drawn[name] = [trace(Buffer.from(await page.evaluate(studio, [make, who, how, view, ACROSS]), 'base64'), ACROSS, taken)];
  await browser.close();
  server.close();
}
for (const [name, draw] of Object.entries(STROKES)) if (wanted(name)) drawn[name] = [draw()].flat();

const packed = (waves) => { const text = pack(waves); if (`${unpack(text)}` !== `${waves}`) throw new Error('this cannot be read again'); return text; };
for (const [name, parts] of Object.entries(drawn)) drawn[name] = parts.map(({ rim, paints }) => [rim.map(packed), paints.map(({ colour, waves }) => [colour, waves.map(packed)])]);
const all = [...Object.keys(SITTERS), ...Object.keys(STROKES)].filter((name) => drawn[name] ?? before[name]).map((name) => [name, drawn[name] ?? before[name]]);
writeFileSync(OUT, `// Generated by tools/draw.mjs.

// who: what the drawing consists of, from the back to the front, each [its outlines, its paints]. A paint is [what of the light is left on it, a film: its path difference, nm, strength
// and brightness, patches of it]; the first one is all over it. An outline, and every patch, is a closed curve z(t) = Σ cₖ e^{ikt}, x to the right and y up from the middle of the drawing.
// It is written down as cₖ for k = -K … K, a real and an imaginary part of each, in 4000ths of the height of the drawing, and these numbers as letters: see \`unpack\` in curves.js.
export const DRAWN = {
${all.map(([name, parts]) => `  ${JSON.stringify(name)}: ${JSON.stringify(parts)},`).join('\n')}
};
`);
console.log(`${fileURLToPath(OUT)}: ${all.length} drawings, ${(readFileSync(OUT).length / 1000).toFixed(0)} kB`);
for (const name of Object.keys(drawn)) console.log(`  ${name}: ${(JSON.stringify(drawn[name]).length / 1000).toFixed(1)} kB, ${drawn[name].reduce((sum, [, paints]) => sum + paints.reduce((n, [, waves]) => n + waves.length, 0), 0)} patches`);
