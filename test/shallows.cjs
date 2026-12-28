// The shallows: whether sunlight lands where the nets on the bed are bright, and what the little fish do.
const { chromium } = require('playwright');

let failed = 0;
const check = (name, ok, detail = '') => {
  failed += !ok;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail && ` (${detail})`}`);
};

(async () => {
  const { serve } = await import('../tools/serve.mjs');
  const { server, url } = await serve(), browser = await chromium.launch(), page = await browser.newPage();
  page.on('pageerror', (e) => check('no errors', false, e.message));
  page.on('console', (m) => m.type() === 'error' && check('no errors', false, m.text().slice(0, 400)));
  await page.route('**/src/{main,hud}.js', (route) => route.fulfill({ contentType: 'text/javascript', body: 'export const hud = { start() {} };' }));
  await page.goto(url);

  // A bundle of rays, one through every point of the surface, bent by the slope it has there. Where do they arrive?
  const light = await page.evaluate(async () => {
    const three = await import('three'), { psiGLSL } = await import('/src/psi.js'), { nets } = await import('/src/water.js'), { shared } = await import('/src/world.js');
    const N = 512, WIDE = 4, BINS = 80, DEPTHS = [0.15, 0.35, 0.8]; // m
    const renderer = new three.WebGLRenderer(), target = new three.WebGLRenderTarget(N, N, { type: three.FloatType }), depth = { value: 0 };
    const material = new three.ShaderMaterial({
      uniforms: { ...shared, uDepth: depth },
      vertexShader: 'void main() { gl_Position = vec4(position, 1.); }',
      fragmentShader: `${psiGLSL} uniform float uTime, uDepth; ${nets.glsl}
        void main() { vec2 slope, aside; float focus = nets(gl_FragCoord.xy / ${N}. * ${WIDE}., uDepth, 0., slope, aside); gl_FragColor = vec4(focus, aside, 1.); }`,
    });
    const scene = new three.Scene().add(new three.Mesh(new three.PlaneGeometry(2, 2), material)), seen = new Float32Array(N * N * 4), all = [];
    for (const [n, deep] of DEPTHS.entries()) {
      shared.uTime.value = 40 + 17.3 * n;
      depth.value = deep;
      renderer.setRenderTarget(target);
      renderer.render(scene, new three.Camera());
      renderer.readRenderTargetPixels(target, 0, 0, N, N, seen);
      const rays = new Float64Array(BINS * BINS), nets = new Float64Array(BINS * BINS), size = N / BINS;
      for (let i = 0; i < N * N; i++) {
        const x = i % N, y = Math.floor(i / N), at = (x, y) => (x >= 0 && y >= 0 && x < N && y < N ? BINS * Math.floor(y / size) + Math.floor(x / size) : -1);
        const lands = at(x + 0.5 - seen[4 * i + 1] * N / WIDE, y + 0.5 - seen[4 * i + 2] * N / WIDE);
        if (lands >= 0) rays[lands] += 1 / size ** 2;
        nets[at(x, y)] += seen[4 * i] / size ** 2;
      }
      let a = 0, b = 0, aa = 0, bb = 0, ab = 0, count = 0;
      for (let y = 8; y < BINS - 8; y++) for (let x = 8; x < BINS - 8; x++) {
        const p = Math.min(4, rays[y * BINS + x]), q = nets[y * BINS + x];
        a += p; b += q; aa += p * p; bb += q * q; ab += p * q; count++;
      }
      all.push({ deep, mean: b / count, spread: Math.sqrt(bb / count - (b / count) ** 2), alike: (ab * count - a * b) / Math.sqrt((aa * count - a * a) * (bb * count - b * b)) });
    }
    return all;
  });
  const say = (key, digits = 2) => light.map((one) => one[key].toFixed(digits)).join(', ');
  check('rays of light land where the nets on the sea bed are bright', light.every(({ alike }) => alike > 0.75), `${say('alike')} alike at ${say('deep')} m`);
  check('ripples move light about, but make none', light.every(({ mean, spread }) => Math.abs(mean - 1) < 0.12 && spread > 0.15), `${say('mean')} of it on average`);

  const seen = await page.evaluate(async () => {
    const { makeFish } = await import('/src/fish.js'), { makeWalker } = await import('/src/walker.js'), { land } = await import('/src/world.js');
    const fish = makeFish(), { you, step } = makeWalker({ x: 28, z: 293, yaw: 0 }), DT = 1 / 30, { all } = fish;
    let t = 500, tide = 480;
    const near = () => Math.min(...all.map(({ x, z }) => Math.hypot(x - you.x, z - you.z)));
    /** `seconds` of life. Tells how close to you they came, how shallow and how fast they swam, how far apart they were. */
    function live(seconds, wish) {
      const seen = { near: Infinity, shallow: Infinity, fast: 0, wide: 0, frights: 0, there: 0 };
      let was = fish.fright;
      for (const end = t + seconds; t < end; t += DT) {
        step({ ahead: 0, aside: 0, turn: 0, tilt: 0, ...wish() }, DT, t, tide, [], () => -Infinity);
        fish.step(you, [], t, DT);
        seen.there += fish.there * DT / seconds;
        if (!fish.there) continue;
        seen.near = Math.min(seen.near, near());
        for (const { deep, vx, vz, x, z } of all) {
          seen.shallow = Math.min(seen.shallow, deep);
          seen.fast = Math.max(seen.fast, Math.hypot(vx, vz));
          seen.wide = Math.max(seen.wide, Math.hypot(x - fish.x, z - fish.z));
        }
        seen.frights += fish.fright > was;
        was = fish.fright;
      }
      return seen;
    }
    const towards = () => { you.yaw = Math.atan2(-(fish.x - you.x), -(fish.z - you.z)); };
    const calm = live(40, () => ({})), chased = live(40, () => { towards(); return { ahead: 1 }; }), run = live(20, () => { towards(); return { ahead: 1, run: true }; });
    const after = live(30, () => ({}));
    live(8, () => ({}));
    const again = live(10, () => ({})), stone = { x: fish.x + 0.4, z: fish.z + 0.4 }, off = () => Math.hypot(fish.x - stone.x, fish.z - stone.z);
    fish.startle(stone.x, stone.z);
    const splash = { ...live(1.5, () => ({})), off: off() };
    let far = null;                 // somewhere without water
    for (let k = 0; k < 4000 && !far; k++) {
      const x = 300 * Math.sin(k), z = 600 + 300 * Math.cos(1.7 * k);
      if ([...Array(24)].every((_, n) => land.survey(x + (6 + n) * Math.cos(n), z + (6 + n) * Math.sin(n))[0] > 1)) far = [x, z];
    }
    [you.x, you.z] = far;
    live(6, () => ({}));
    return { calm, chased, run, after, again, splash, inland: live(5, () => ({})).there };
  });
  const { calm, chased, run, after, again, splash, inland } = seen;
  check('there are little fish in the shallows', calm.there > 0.9 && calm.shallow > 0.05 && calm.fast < 0.6, `never in less than ${(100 * calm.shallow).toFixed(0)} cm of water`);
  check('they scatter when you wade up to them', chased.frights > 1 && chased.near > 0.35 && run.near > 0.25 && Math.max(chased.fast, run.fast) < 4,
    `${chased.frights + run.frights} times, ${Math.min(chased.near, run.near).toFixed(2)} m at the closest, ${Math.max(chased.fast, run.fast).toFixed(1)} m/s`);
  check('but never onto the sand', Math.min(chased.shallow, run.shallow, after.shallow) > 0.02, `${(100 * Math.min(chased.shallow, run.shallow, after.shallow)).toFixed(0)} cm of water at least`);
  check('and gather again', again.wide < 2.2 && again.fast < 0.6 && !again.frights, `within ${again.wide.toFixed(1)} m of each other`);
  check('a stone that falls among them scatters them, too', splash.frights === 1 && splash.off > 1.3 && splash.shallow > 0.02, `${splash.off.toFixed(1)} m from there`);
  check('there are none inland', inland === 0);

  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})();
