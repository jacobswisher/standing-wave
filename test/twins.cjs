// Land and water are computed twice: in JavaScript, for what you walk on, wade through and hear,
// and in the shaders, for what you see. Both must come to the same.
const { chromium } = require('playwright');

(async () => {
  const { serve } = await import('../tools/serve.mjs');
  const { server, url } = await serve();
  const browser = await chromium.launch();
  const page = await browser.newPage();
  page.on('pageerror', (e) => { console.log('FAIL', e.message); process.exitCode = 1; });
  page.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 600)));
  await page.route('**/src/{main,hud}.js', (route) => route.fulfill({ contentType: 'text/javascript', body: 'export const hud = { start() {} };' }));
  await page.goto(url);
  const worst = await page.evaluate(async () => {
    const three = await import('three');
    const { psiGLSL } = await import('/src/psi.js');
    const { land, landWaves, mirrorGLSL, shared } = await import('/src/world.js');
    const { late, water } = await import('/src/water.js');
    const N = 64, SPREAD = 90; // points each way, metres
    const renderer = new three.WebGLRenderer(), target = new three.WebGLRenderTarget(N, N, { type: three.FloatType });
    const material = new three.ShaderMaterial({
      uniforms: shared,
      vertexShader: 'void main() { gl_Position = vec4(position, 1.); }',
      fragmentShader: `${psiGLSL}${mirrorGLSL}${land.glsl}${water.glsl}${late.glsl}
        void main() {
          vec2 p = (floor(gl_FragCoord.xy) / ${N}. - .5) * ${SPREAD}., none = vec2(0.);
          float ground = land(p, none, none).x, still = uTide - ground;
          float level = uTide + surf(still, late(p, none, none).x, 0.).x + sea(p, none, none).x * settled(still);
          gl_FragColor = vec4(ground, level, 0., 1.);
        }`,
    });
    const scene = new three.Scene().add(new three.Mesh(new three.PlaneGeometry(2, 2), material));
    const seen = new Float32Array(N * N * 4), off = { ground: 0, level: 0, wet: 0 };
    for (const [x, z, t] of [[-16.8, 336, 10], [812.4, -455.1, 3601.7], [-40321.6, 98765.4, 86399.2]]) {
      landWaves.observe(x, z, t);
      water.observe(x, z, t);
      renderer.setRenderTarget(target);
      renderer.render(scene, new three.Camera());
      renderer.readRenderTargetPixels(target, 0, 0, N, N, seen);
      for (let i = 0; i < N * N; i++) {
        const px = ((i % N) / N - 0.5) * SPREAD, pz = (Math.floor(i / N) / N - 0.5) * SPREAD;
        const ground = land.at(px, pz)[0], [level] = water.at(px, pz, ground);
        off.ground = Math.max(off.ground, Math.abs(ground - seen[4 * i]));
        if (level < ground && seen[4 * i + 1] < ground) continue; // no water there, says either
        off.wet++;
        off.level = Math.max(off.level, Math.abs(level - seen[4 * i + 1]));
      }
    }
    return off;
  });
  for (const [what, most] of [['ground', 0.002], ['level', 0.002]]) {
    const ok = worst[what] < most;
    if (!ok) process.exitCode = 1;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${what === 'ground' ? 'the land' : 'the water'} is where you see it (${(worst[what] * 1000).toFixed(2)} mm off at most, ${what === 'level' ? `${worst.wet} places under water` : 'any place or time'})`);
  }
  await browser.close();
  server.close();
})();
