// Land, water and sunlight are computed twice: in JavaScript, for what you walk on, wade through and hear, and
// for what is worked out once per thing, and in the shaders, for what you see. Both must come to the same.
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
    const { land, landWaves, mirrorGLSL, shared, sunlit, sunlitGLSL } = await import('/src/world.js');
    const { late, water } = await import('/src/water.js');
    const N = 64, SPREAD = 90; // points each way, metres
    const renderer = new three.WebGLRenderer(), target = new three.WebGLRenderTarget(N, N, { type: three.FloatType });
    const material = new three.ShaderMaterial({
      uniforms: shared,
      vertexShader: 'void main() { gl_Position = vec4(position, 1.); }',
      fragmentShader: `uniform vec3 uLamp;
        ${psiGLSL}${mirrorGLSL}${land.glsl}${water.glsl}${late.glsl}${sunlitGLSL}
        void main() {
          vec2 p = (floor(gl_FragCoord.xy) / ${N}. - .5) * ${SPREAD}., none = vec2(0.);
          float ground = land(p, none, none).x, still = uTide - ground;
          float level = uTide + surf(still, late(p, none, none).x, 0.).x + sea(p, none, none).x * settled(still);
          gl_FragColor = vec4(ground, level, sunlit(vec3(p.x, ground + .1, p.y)), 1.);
        }`,
    });
    const scene = new three.Scene().add(new three.Mesh(new three.PlaneGeometry(2, 2), material));
    const seen = new Float32Array(N * N * 4), off = { ground: 0, level: 0, sun: 0, wet: 0, shaded: 0 };
    for (const [x, z, t, lamp] of [[-16.8, 336, 10, [-0.8, 0.15, -0.58]], [812.4, -455.1, 3601.7, [0.7, 0.08, 0.71]], [-40321.6, 98765.4, 86399.2, [0.1, 0.05, -0.99]]]) {
      shared.uLamp.value = lamp;
      landWaves.observe(x, z, t);
      water.observe(x, z, t);
      renderer.setRenderTarget(target);
      renderer.render(scene, new three.Camera());
      renderer.readRenderTargetPixels(target, 0, 0, N, N, seen);
      for (let i = 0; i < N * N; i++) {
        const px = ((i % N) / N - 0.5) * SPREAD, pz = (Math.floor(i / N) / N - 0.5) * SPREAD;
        const ground = land.at(px, pz)[0], [level] = water.at(px, pz, ground);
        off.ground = Math.max(off.ground, Math.abs(ground - seen[4 * i]));
        off.sun = Math.max(off.sun, Math.abs(sunlit(px, ground + 0.1, pz) - seen[4 * i + 2]));
        off.shaded += seen[4 * i + 2] < 0.5;
        if (level < ground && seen[4 * i + 1] < ground) continue; // no water there, says either
        off.wet++;
        off.level = Math.max(off.level, Math.abs(level - seen[4 * i + 1]));
      }
    }
    return off;
  });
  const say = (name, ok, detail) => {
    if (!ok) process.exitCode = 1;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} (${detail})`);
  };
  say('the land is where you see it', worst.ground < 0.002, `${(worst.ground * 1000).toFixed(2)} mm off at most, any place or time`);
  say('the water is where you see it', worst.level < 0.002, `${(worst.level * 1000).toFixed(2)} mm off at most, ${worst.wet} places under water`);
  say('the sun gets where you see it get', worst.sun < 0.01 && worst.shaded > 500, `${(worst.sun * 100).toFixed(1)} % off at most, ${worst.shaded} places in the shade`);
  await browser.close();
  server.close();
})();
