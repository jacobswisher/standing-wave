// Who flies from flower to flower by day, and who glows by night: whether butterflies sit on flowers, fly there, and keep away from whoever
// walks, but come to whoever keeps still; whether fireflies then strike as one; and what you see of them.
const { chromium } = require('playwright');

let failed = 0;
const check = (name, ok, detail = '') => {
  failed += !ok;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail && ` (${detail})`}`);
};

(async () => {
  const { serve } = await import('../tools/serve.mjs');
  const { server, url } = await serve(), browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 300, height: 300 } });
  page.on('pageerror', (e) => check('no errors', false, e.message));
  page.on('console', (m) => m.type() === 'error' && check('no errors', false, m.text().slice(0, 600)));
  await page.route('**/src/{main,hud}.js', (route) => route.fulfill({ contentType: 'text/javascript', body: 'export const hud = { start() {} };' }));
  await page.goto(url);
  const seen = await page.evaluate(async () => {
    const { PerspectiveCamera, Scene, WebGLRenderer } = await import('three');
    const { makeInsects } = await import('/src/insects.js'), { makePlants } = await import('/src/plants.js'), { hours } = await import('/src/hours.js');
    const { gusts, land, landWaves, shared } = await import('/src/world.js'), { weather } = await import('/src/weather.js');
    const DT = 1 / 30, SIDE = 300, tan = Math.tan(0.2);
    Object.assign(shared, { uFan: { value: [0, 2 * Math.PI, 0, 0] }, uPixel: { value: 2 * tan / SIDE } });
    const plants = makePlants();
    let t = 100;
    /** Lets them live about somebody for a while, and tells what they did. */
    function live(insects, you, hour, seconds, { walks = 0, settle = 0 } = {}) {
      const did = { sitting: 0, off: 0, flying: 0, landings: 0, jumps: 0, near: Infinity, order: 0, low: Infinity, high: 0, guest: 0, invalid: 0, most: 0, late: null }, knee = () => [0.1, you.eye - 1.2, -0.3], until = t + seconds, from = t + settle;
      hours.time = hour;
      hours.step(0);
      let before = [];
      for (let k = 0; t < until; k++, t += DT) {
        if (k % 3 === 0) for (const field of [landWaves, gusts]) field.observe(you.x, you.z, t);
        if (k < 40 || k % 20 === 0) plants.gather(you, () => false, t);
        you.x += walks * DT;
        you.pace = walks;
        insects.step(you, plants, knee(), t, DT);
        did.most = Math.max(did.most, insects.about.length);
        if (did.late === null && insects.lit > 30 && insects.order > 0.9) did.late = t - from;
        if (t < from) { before = insects.about; continue; }
        did.order = Math.max(did.order, insects.order);
        insects.about.forEach((one, n) => {
          const was = before.length === insects.about.length && before[n]?.kind === one.kind ? before[n] : null, high = one.y - land.at(one.dx, one.dz)[0];
          if (![one.dx, one.y, one.dz].every(Number.isFinite)) did.invalid++;
          if (one.mode === 'flies') did.flying++; else did.sitting++;
          if (one.guest && one.mode === 'sits') { did.guest++; did.off = Math.max(did.off, Math.hypot(one.dx - 0.1, one.dz + 0.3)); }
          else did.near = Math.min(did.near, Math.hypot(one.dx, one.dz));
          Object.assign(did, { low: Math.min(did.low, high), high: Math.max(did.high, high) });
          if (!was) return;
          if (Math.hypot(one.dx + walks * DT - was.dx, one.y - was.y, one.dz - was.dz) > 0.25) did.jumps++;
          if (was.mode === 'flies' && one.mode === 'sits') did.landings++;
        });
        before = insects.about;
      }
      return did;
    }
    const someone = (x, z, more = {}) => ({ x, z, eye: land.survey(x, z)[0] + 1.68, pace: 0, quiet: 0, yaw: 0, sat: 0, ...more }), NOON = 800, NIGHT = 60;
    const stands = live(makeInsects(), someone(-250, 2150), NOON, 90, { settle: 15 }), walks = live(makeInsects(), someone(-250, 2150), NOON, 40, { settle: 15, walks: 1.5 });
    const sits = live(makeInsects(), someone(-250, 2150, { sat: 1, quiet: 1 }), NOON, 70, { settle: 10 }), shore = live(makeInsects(), someone(-16.8, 348), NOON, 10);
    const rain = live(makeInsects(), someone(-250, 2150), 1243, 10), pours = weather.rain;
    const restless = live(makeInsects(), someone(-250, 2150), NIGHT, 60, { settle: 20 }), quiet = live(makeInsects(), someone(-250, 2150, { sat: 1, quiet: 1 }), NIGHT, 60), dry = live(makeInsects(), someone(-16.8, 348), NIGHT, 10);

    // what you see of one that sits, and of a firefly; and that there is nothing without ψ
    const renderer = new WebGLRenderer({ preserveDrawingBuffer: true }), camera = new PerspectiveCamera(0.4 * 180 / Math.PI, 1, 0.05, 100), data = new Uint8Array(4 * SIDE * SIDE), gl = renderer.getContext();
    renderer.setSize(SIDE, SIDE, false);
    /** Looks at a place from a little way off, and counts what is not black, and its colours. */
    function look(insects, [x, y, z], away) {
      const scene = new Scene().add(insects.mesh);
      camera.position.set(x + 0.5 * away, y + 0.6 * away, z + 0.62 * away);
      camera.lookAt(x, y, z);
      camera.updateMatrixWorld();
      shared.uEye.value = camera.position.toArray();
      insects.mesh.visible = true;
      renderer.setClearColor(0, 0);
      renderer.render(scene, camera);
      gl.readPixels(0, 0, SIDE, SIDE, gl.RGBA, gl.UNSIGNED_BYTE, data);
      const out = { some: 0, red: 0, green: 0, blue: 0 };
      for (let i = 0; i < data.length; i += 4) if (data[i] + data[i + 1] + data[i + 2] > 60) { out.some++; out.red += data[i]; out.green += data[i + 1]; out.blue += data[i + 2]; }
      return out;
    }
    const you = someone(-250, 2150), day = makeInsects();
    live(day, you, NOON, 30);
    const [one] = day.about.filter(({ mode }) => mode === 'sits'), wings = look(day, [one.dx, one.y, one.dz], 0.8);
    shared.uPsi.value = 0;
    const without = look(day, [one.dx, one.y, one.dz], 0.8);
    shared.uPsi.value = 1;
    const night = makeInsects();
    live(night, Object.assign(you, { sat: 1, quiet: 1 }), NIGHT, 45);
    let glow = { some: 0 }, dark = Infinity;
    for (let k = 0; k < 80; k++) { live(night, you, NIGHT, DT); const now = look(night, [0, you.eye - 0.8, 0], 22); if (now.some > glow.some) glow = now; dark = Math.min(dark, now.some); }
    return { stands, walks, sits, shore, rain, pours, restless, quiet, dry, wings, without, glow, dark };
  });
  const { stands, walks, sits, shore, rain, pours, restless, quiet, dry, wings, without, glow, dark } = seen;
  check('butterflies fly from flower to flower', stands.most > 10 && stands.landings > 30 && !stands.jumps && !stands.invalid && !walks.invalid, `${stands.most} of them, ${stands.landings} visits in 75 s, ${(100 * stands.flying / (stands.flying + stands.sitting)).toFixed(0)} % of the time in the air`);
  check('over the ground, and not high up', stands.low > 0.04 && stands.high < 2.2, `${stands.low.toFixed(2)} to ${stands.high.toFixed(2)} m`);
  check('they keep away from whoever walks', walks.near > 0.45 && stands.near > 0.7, `${walks.near.toFixed(1)} m, and ${stands.near.toFixed(1)} m if you stand`);
  check('and one sits down on the knee of whoever keeps still', sits.guest > 0 && sits.off < 0.05 && !stands.guest && !walks.guest, `for ${(sits.guest / 30).toFixed(0)} of 60 s`);
  check('there are none where nothing blooms, nor in the rain, nor by night', pours > 0.5 && shore.most + rain.most + restless.most === 0, `${shore.most}, ${rain.most}, ${restless.most}`);
  check('fireflies glow each in its own time while you stir', restless.order < 0.6, `they agree by ${(100 * restless.order).toFixed(0)} % at most`);
  check('and strike as one before long if you sit still', quiet.late !== null && quiet.late < 50, `after ${quiet.late?.toFixed(0)} s, by ${(100 * quiet.order).toFixed(0)} %`);
  check('but not on the beach', dry.order === 0);
  check('you see their wings, and the glow, which is yellow-green, and dark between', wings.some > 400 && glow.some > 25 * (dark + 1) && glow.green > glow.red && glow.red > 1.5 * glow.blue, `${wings.some} pixels; ${glow.some}, then ${dark}`);
  check('and nothing without ψ', without.some === 0);
  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})();
