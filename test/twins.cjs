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

    // The shadows of crowns. They have soft edges, all round: 2 mm farther on it is never much brighter. Looked
    // for where the lobes of a crown end while its two states agree.
    const { makeTrees, pastGLSL, sway } = await import('/src/trees.js'), { makeBody } = await import('/src/body.js');
    const LONG = 1024, LINES = 64, trees = makeTrees(), lamp = [0.36, 0.8, -0.48], middle = { value: [0, 0, 0, 0] };
    makeBody();
    shared.uLamp.value = lamp;
    shared.uAcross.value = [lamp[2] / 0.6, -lamp[0] / 0.6];
    const strip = new three.WebGLRenderTarget(LONG, LINES, { type: three.FloatType }), light = new Float32Array(LONG * LINES * 4);
    scene.children[0].material = new three.ShaderMaterial({
      uniforms: { ...shared, uMiddle: middle },
      vertexShader: 'void main() { gl_Position = vec4(position, 1.); }',
      fragmentShader: `uniform vec3 uLamp; uniform vec4 uMiddle;
        ${psiGLSL}${pastGLSL}
        void main() {
          vec2 at = floor(gl_FragCoord.xy), way = normalize(uLamp.xz);
          float side = (mod(at.y, 2.) * 2. - 1.) * (.9 * uMiddle.w + .002 * at.x), on = (at.y / ${LINES}. - .5) * 2.8 * uMiddle.w;
          vec2 p = uMiddle.xz - uLamp.xz * (uMiddle.y - 1.) / uLamp.y + side * uAcross + on * way;
          gl_FragColor = vec4(past(vec3(p.x, 1., p.y)), 0., 0., 1.);
        }`,
    });
    Object.assign(off, { jump: 0, crowns: 0, reached: 0 });
    for (const [x, z] of [[-16.8, 340], [300, 700]]) for (let t = 0; t < 18; t += 3) {
      landWaves.observe(x, z, 0);
      trees.gather(x, z, t);
      trees.look(t);
      for (let n = 0; n < Math.min(4, shared.uCasters.value); n++) {
        middle.value = [...shared.uCaster.value.slice(4 * n, 4 * n + 4)];
        renderer.setRenderTarget(strip);
        renderer.render(scene, new three.Camera());
        renderer.readRenderTargetPixels(strip, 0, 0, LONG, LINES, light);
        off.crowns++;
        for (let line = 0; line < LINES; line++) for (let i = 1; i < LONG; i++) {
          const here = light[4 * (line * LONG + i)];
          off.jump = Math.max(off.jump, Math.abs(here - light[4 * (line * LONG + i - 1)]));
          if (0.9 * middle.value[3] + 0.002 * i > middle.value[3]) off.reached += here < 0.5;
        }
      }
    }

    // And those of stems, wherever the wind bends them: dark where the light through the middle of the stem meets the
    // ground, and bright a hand's breadth beside that. Below the crown, that is, whose shadow is wider.
    const MANY = 48, places = { value: new Float32Array(4 * MANY) }, seenAt = new Float32Array(MANY * 3 * 4), small = new three.WebGLRenderTarget(MANY, 3, { type: three.FloatType });
    scene.children[0].material = new three.ShaderMaterial({
      uniforms: { ...shared, uAt: places },
      vertexShader: 'void main() { gl_Position = vec4(position, 1.); }',
      fragmentShader: `uniform vec3 uLamp; uniform vec4 uAt[${MANY}];
        ${psiGLSL}${pastGLSL}
        void main() {
          vec4 at = uAt[int(gl_FragCoord.x)];
          vec2 p = at.xz + (floor(gl_FragCoord.y) - 1.) * at.w * uAcross;
          gl_FragColor = vec4(past(vec3(p.x, at.y, p.y)), 0., 0., 1.);
        }`,
    });
    Object.assign(off, { stems: 0, pale: 0, dim: 1 });
    for (const lamp of [[0.36, 0.8, -0.48], [-0.9, 0.3, 0.3162]]) for (let t = 0.7; t < 12; t += 2.3) {
      const level = Math.hypot(lamp[0], lamp[2]);
      shared.uLamp.value = lamp;
      shared.uAcross.value = [lamp[2] / level, -lamp[0] / level];
      landWaves.observe(-16.8, 340, 0);
      trees.gather(-16.8, 340, t);
      for (const tree of trees.near.slice(0, 3)) {
        const { dx, dz, height, rise, reach } = tree, alone = (rise - (reach + 0.4) / level) / rise;
        if (alone < 0.2) continue;
        trees.near = [tree]; // or others might stand in its light
        trees.look(t);
        for (let n = 0; n < MANY; n++) {
          const u = 0.08 + (alone - 0.08) * n / MANY, [x, z] = sway(tree, t, u), up = u * (rise + 0.5) - 0.5, long = up / lamp[1]; // how high, and how far from there to its shadow
          places.value.set([dx + x - lamp[0] * long, height, dz + z - lamp[2] * long, 0.14 + 0.0047 * long], 4 * n);
        }
        renderer.setRenderTarget(small);
        renderer.render(scene, new three.Camera());
        renderer.readRenderTargetPixels(small, 0, 0, MANY, 3, seenAt);
        off.stems++;
        for (let n = 0; n < MANY; n++) {
          off.pale = Math.max(off.pale, seenAt[4 * (MANY + n)]);
          off.dim = Math.min(off.dim, seenAt[4 * n], seenAt[4 * (2 * MANY + n)]);
        }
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
  say('shadows of crowns are whole', worst.jump < 0.3 && worst.reached > 20, `${(100 * worst.jump).toFixed(0)} % brighter 2 mm farther on at most, ${worst.reached} places in the shade of lobes at their longest`);
  say('and those of stems bend with them', worst.stems > 10 && worst.pale < 0.4 && worst.dim > 0.95, `${(100 * worst.pale).toFixed(0)} % of the light in the middle of ${worst.stems} of them at most, ${(100 * worst.dim).toFixed(0)} % beside them at least`);
  await browser.close();
  server.close();
})();
