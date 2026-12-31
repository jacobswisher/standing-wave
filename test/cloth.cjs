// The cloth with what you kept: wherever you unroll it and in whatever window, all of it is in view, and the words stand below it.
const { chromium } = require('playwright');

const WINDOWS = [[411, 757], [757, 411], [1280, 720], [768, 1024], [320, 480], [2200, 900]];

(async () => {
  const { serve } = await import('../tools/serve.mjs'), { server, url } = await serve(), browser = await chromium.launch();
  let failed = 0;
  const check = (name, ok, value = '') => { console.log(`${ok ? '  ok  ' : 'FAILED'} ${name}${value === '' ? '' : `: ${value}`}`); failed += !ok; };
  const page = await browser.newPage();
  page.on('pageerror', (e) => check('no errors', false, e.message));
  await page.route('**/src/{main,hud}.js', (route) => route.fulfill({ contentType: 'text/javascript', body: 'export const hud = { start() {} };' }));
  await page.goto(url);
  const seen = await page.evaluate(async (windows) => {
    const [{ PerspectiveCamera, Vector3 }, { makeCloth }, { makeWalker }, { hours }, { land }, { pouch }, { scatter }] =
      await Promise.all(['three', ...['cloth', 'walker', 'hours', 'world', 'buried', 'psi'].map((name) => `/src/${name}.js`)].map((path) => import(path)));
    const PLACE = 0.78, NAME = 15, DT = 1 / 20, out = [];
    let dice = 700;
    const chance = () => scatter(dice++);
    pouch.found['old key'] = 1;
    pouch.kept.push(['old key', '1,99']);
    hours.time = 1000;
    hours.step(0, false);
    for (const [w, h] of windows) {
      const said = [], hud = { above: 1 - 2 * (PLACE - (1.64 * NAME + 8) / h), say: ({ text }) => said.push(text), hush() {} }, camera = new PerspectiveCamera(Math.min(80, Math.max(60, 2 * Math.atan(0.5 * h / w) * 180 / Math.PI)), w / h, 0.05, 900), cloth = makeCloth(camera, hud, () => null);
      const one = { window: `${w} x ${h}`, laid: 0, steep: 0, side: 0, top: 0, low: 9, large: 9, kneels: [9, -9] };
      for (let n = 0; n < 400 && one.laid < 24; n++) {
        const { you, step } = makeWalker({ x: -85 + 2400 * (chance() - 0.5), z: 1250 + 2800 * (chance() - 0.5), yaw: 6.28 * chance() }), wish = { turn: 0, tilt: 0, ahead: 0, aside: 0 };
        step(wish, DT, 0, hours.tide, [], () => -Infinity);
        said.length = 0;
        const [height, gx, gz] = land.survey(you.x, you.z), steep = Math.hypot(gx, gz);
        if (height < hours.tide + 0.9 || steep > 0.6 || (n % 2 && steep < 0.15)) continue; // where no wave comes, half of them on a slope
        cloth.toggle(you, { level() {} }, () => null);
        if (!cloth.busy) continue; // there is a pond
        for (let k = 0; k < 40; k++) cloth.step(you, wish, DT);
        camera.position.set(-you.lean * Math.sin(you.yaw), you.eye - you.kneel, -you.lean * Math.cos(you.yaw));
        camera.rotation.set(you.pitch, you.yaw, 0, 'YXZ');
        camera.updateMatrixWorld();
        const { mesh: { children: [sheet], position, quaternion } } = cloth, [wide, long] = sheet.material.uniforms.uSize.value;
        const corners = [-1, 1].flatMap((i) => [-1, 1].map((j) => new Vector3(i * wide / 2, 0, j * long / 2).applyQuaternion(quaternion).add(position).project(camera)));
        one.laid++;
        if (Math.max(...corners.map(({ y }) => y)) > 1) (one.odd ??= []).push({ x: +you.x.toFixed(1), z: +you.z.toFixed(1), steep: +steep.toFixed(2), kneel: +you.kneel.toFixed(2), lean: +you.lean.toFixed(2), pitch: +you.pitch.toFixed(2), busy: cloth.busy, h: +height.toFixed(2), at: position.toArray().map((v) => +v.toFixed(2)), ys: corners.map(({ y }) => +y.toFixed(2)) });
        one.steep = Math.max(one.steep, steep);
        one.side = Math.max(one.side, ...corners.map(({ x }) => Math.abs(x)));
        one.top = Math.max(one.top, ...corners.map(({ y }) => y));
        one.low = Math.min(one.low, ...corners.map(({ y }) => y));
        one.large = Math.min(one.large, Math.max(Math.max(...corners.map(({ x }) => Math.abs(x))) / 0.93, (Math.max(...corners.map(({ y }) => y)) - Math.min(...corners.map(({ y }) => y))) / 1.35)); // how much of the room it takes up
        one.kneels = [Math.min(one.kneels[0], you.kneel), Math.max(one.kneels[1], you.kneel)];
        for (let k = 0; k < 40 && cloth.busy; k++) cloth.step(you, { ahead: 1, aside: 0 }, DT);
        if (cloth.busy) one.stuck = true;
      }
      one.words = 1 - 2 * (PLACE - 1.64 * NAME / h); // the top of the first line
      one.said = [...new Set(said)].join(' / ');
      out.push(one);
    }
    return out;
  }, WINDOWS);
  for (const { odd, window } of seen) if (odd) console.log(window, JSON.stringify(odd.slice(0, 3)));
  for (const { window, laid, steep, side, top, low, words, large, kneels, said, stuck } of seen) {
    const all = laid === 24 && side < 0.98 && top < 0.98 && low > words && !stuck;
    check(`${window}: all of it is in view and above the words, on ${laid} slopes up to ${steep.toFixed(2)}`, all, `to the side ${side.toFixed(2)}, up to ${top.toFixed(2)}, down to ${low.toFixed(2)}, words from ${words.toFixed(2)}`);
    check(`${window}: and as large as there is room for`, large > 0.9 && kneels[1] < 1.5 && kneels[0] > -0.21, `${large.toFixed(2)}, you kneel ${kneels.map((v) => v.toFixed(2)).join(' to ')} m`);
    check(`${window}: one line about it, and no more`, /^1 of \d+ kinds of things$/.test(said), said);
  }
  await browser.close();
  server.close();
  console.log(failed ? `${failed} failed` : 'the cloth lies well');
  process.exitCode = failed ? 1 : 0;
})();
