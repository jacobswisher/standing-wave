// Clouds are painted on a map of the sky, piece by piece, and what they hide of the sun is worked out once more in JavaScript.
// Both must come to the same. The map must hold while the wind and you move on; no piece of it may show; and there must be few
// clouds on a fine day, and hardly a gap when it rains.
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
  const seen = await page.evaluate(async () => {
    const three = await import('three');
    const { psiGLSL, TAU } = await import('/src/psi.js'), { shared } = await import('/src/world.js'), { DAY, hours } = await import('/src/hours.js'), { weather } = await import('/src/weather.js');
    const { dimsGLSL, heapsGLSL, makeHeaps } = await import('/src/heaps.js');
    const renderer = new three.WebGLRenderer(), heaps = makeHeaps(hours), N = 96, WIDE = 1024, camera = new three.Camera();
    /** What such a program draws on so many pixels each way, four numbers each. */
    const draws = (body, size, type = three.FloatType) => {
      const target = new three.WebGLRenderTarget(size, size, { type }), out = new (type === three.FloatType ? Float32Array : Uint8Array)(4 * size * size);
      const scene = new three.Scene().add(new three.Mesh(new three.PlaneGeometry(2, 2), new three.ShaderMaterial({
        uniforms: shared, vertexShader: 'void main() { gl_Position = vec4(position, 1.); }', fragmentShader: `uniform vec3 uLamp; ${psiGLSL}${heapsGLSL}${dimsGLSL} void main() { ${body} }`,
      })));
      return () => { renderer.setRenderTarget(target); renderer.render(scene, camera); renderer.readRenderTargetPixels(target, 0, 0, size, size, out); renderer.setRenderTarget(null); return out; };
    };
    // the sky from 8° up, all around
    const [LOW, HIGH] = [0.14, 1.45], ways = Array.from({ length: N * N }, (_, n) => { const e = LOW + (HIGH - LOW) * (Math.floor(n / N) + 0.5) / N, a = TAU * (n % N + 0.5) / N; return [Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)]; });
    const around = draws(`float e = mix(${LOW}, ${HIGH}, gl_FragCoord.y / ${N}.), a = TAU * gl_FragCoord.x / ${N}.; gl_FragColor = heaps(vec3(cos(e) * cos(a), sin(e), cos(e) * sin(a)), .002);`, N);
    const map = draws('gl_FragColor = texelFetch(uHeap, ivec2(gl_FragCoord.xy), 0);', WIDE, three.UnsignedByteType);
    const land = draws(`vec2 p = (gl_FragCoord.xy / ${N}. - .5) * 1500.; gl_FragColor = vec4(dims(vec3(p.x, 3., p.y)));`, N);
    const mean = (list) => list.reduce((sum, v) => sum + v, 0) / list.length, at = (time) => { hours.time = time; hours.rate = 1; hours.step(0); };
    const reds = (all) => Array.from({ length: all.length / 4 }, (_, n) => all[4 * n]);
    const out = { twin: [], same: [], covers: {}, seams: [], holds: [], stays: [], shade: [], fair: [] };

    let you = { x: -16.8, z: 348 };
    for (const [name, time] of [['noon', 760], ['evening', 1110], ['rain', 1243], ['next noon', DAY + 780]]) {
      at(time);
      heaps.paint(renderer, you);
      const drawn = reds(around()), told = ways.map((way) => heaps.before(way, you));
      out.twin.push(mean(drawn.map((v, n) => Math.abs(v - told[n]))));
      out.same.push(mean(drawn.map((v, n) => +((v > 0.5) === (told[n] > 0.5)))));
      out.covers[name] = [mean(drawn), weather.gloom];
      // from one column or row to the next: where pieces meet, and elsewhere
      const whole = map(), step = [0, 0], many = [0, 0];
      for (let i = 1; i < WIDE; i++) for (let j = 0; j < WIDE; j += 3) {
        const border = i % 64 ? 0 : 1;
        step[border] += Math.abs(whole[4 * (j * WIDE + i)] - whole[4 * (j * WIDE + i - 1)]) + Math.abs(whole[4 * (i * WIDE + j)] - whole[4 * ((i - 1) * WIDE + j)]);
        many[border]++;
      }
      out.seams.push(step[1] / many[1] / (step[0] / many[0]));
      // the sun's light on the land about you: dims() of the shaders, and the same by JavaScript
      if (name !== 'rain') {
        const here = 1 - heaps.shade(you);
        shared.uDimmed.value = here;
        const lit = reds(land());
        for (let n = 40; n < N * N; n += 97) {
          const [x, z] = [n % N, Math.floor(n / N)].map((v) => ((v + 0.5) / N - 0.5) * 1500);
          out.shade.push(Math.abs(Math.min(1, lit[n] * here) - (1 - heaps.shade({ x: you.x + x, z: you.z + z }))));
          out.fair.push(lit[n] * here);
        }
      }
      // six seconds later, after a run
      const later = { x: you.x + 30, z: you.z - 28 };
      at(time + 6);
      const still = drawn;
      heaps.step(renderer, 0.016, later);
      const moved = reds(around());
      heaps.paint(renderer, later);
      const fresh = reds(around());
      out.holds.push(mean(fresh.map((v, n) => Math.abs(v - moved[n]))));
      out.stays.push(mean(fresh.map((v, n) => Math.abs(v - still[n]))));
    }

    // one passes before the sun
    let bright = null, dull = null;
    for (let time = 640; time < 940 && !(bright && dull); time += 4) {
      at(time);
      const hidden = heaps.shade(you), before = shared.uBeam.value;
      if (weather.gloom > 0.02 || (hidden > 0.02 && hidden < 0.75)) continue;
      for (let n = 0; n < 60; n++) { shared.uBeam.value = before; heaps.dim(you, 0.1); }
      if (hidden < 0.02) bright = shared.uBeam.value / before; else dull = shared.uBeam.value / before;
    }
    // with every picture a little more of the next map, until it is there, and takes over
    at(DAY + 700);
    heaps.paint(renderer, you);
    let pictures = 0, turns = 0;
    const first = shared.uHeap.value;
    while (shared.uHeap.value === first && pictures++ < 2000) { hours.time += 1 / 60; heaps.step(renderer, 1 / 60, you); if (shared.uHeapTurn.value) turns++; }
    return { ...out, bright, dull, pictures, turns };
  });
  const say = (name, ok, detail) => {
    if (!ok) process.exitCode = 1;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} (${detail})`);
  };
  const share = (v) => `${(100 * v).toFixed(0)} %`, all = (list, how = share) => list.map(how).join(', ');
  say('what clouds hide is where you see them', Math.max(...seen.twin) < 0.09 && Math.min(...seen.same) > 0.9, `${all(seen.twin)} off on average, and the same in ${all(seen.same)} of the sky`);
  const { noon, evening, rain } = seen.covers;
  say('few on a fine day, hardly a gap in the rain', noon[0] > 0.04 && noon[0] < 0.55 && evening[0] < 0.5 && rain[0] > 0.7, Object.entries(seen.covers).map(([name, [v]]) => `${name} ${share(v)}`).join(', '));
  say('no piece of the map shows', seen.seams.every((v) => v > 0.75 && v < 1.3), `steps where pieces meet are ${all(seen.seams)} of others`);
  say('wind and your steps take the map along', seen.holds.every((v, n) => v < 0.07 && v < 0.75 * seen.stays[n]), `${all(seen.holds)} off after six seconds and a run, ${all(seen.stays)} if it stood still`);
  const mean = (list) => list.reduce((sum, v) => sum + v, 0) / list.length;
  say('their shadows lie on the land', mean(seen.shade) < 0.13 && Math.min(...seen.fair) < 0.35 && Math.max(...seen.fair) > 0.95, `${share(mean(seen.shade))} off on average; between ${share(Math.min(...seen.fair))} and ${share(Math.max(...seen.fair))} of the light get there`);
  say('it gets dull when one is before the sun', seen.bright > 0.97 && seen.dull < 0.3, seen.bright && seen.dull ? `${share(seen.dull)} of its light instead of ${share(seen.bright)}` : 'none passed, or none did not');
  say('a new map comes little by little', seen.pictures > 400 && seen.pictures < 1200 && seen.turns > 120, `after ${seen.pictures} pictures, ${seen.turns} of them between the two`);
  await browser.close();
  server.close();
})();
