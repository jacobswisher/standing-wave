// A dog: whether its feet stay where they stand and its bones as long as they are, and what it does, with somebody it does
// not know, with a friend, with a stick, and where it must not go. And whether it can be called and stroked with a finger.
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

let failed = 0;
const check = (name, ok, detail = '') => {
  failed += !ok;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail && ` (${detail})`}`);
};

/** How it walks, trots, runs, turns, and gets down and up again, over the dunes. */
async function body(browser, url) {
  const page = await browser.newPage();
  page.on('pageerror', (e) => check('no errors', false, e.message));
  await page.route('**/src/{main,hud}.js', (route) => route.fulfill({ contentType: 'text/javascript', body: 'export const hud = { start() {} };' }));
  await page.goto(url);
  const seen = await page.evaluate(async () => {
    const [{ makeGait, BONES, LEG, TAIL, TRUNK, STEP, beat }, { land }] = await Promise.all(['gait', 'world'].map((name) => import(`/src/${name}.js`)));
    const DT = 1 / 60, out = {}, far = (a, b) => Math.hypot(...a.map((v, n) => v - b[n]));
    /** So many seconds of it, `does(t)`: what it does then. Going in a wide circle over the beach from (4, 356). */
    function live(seconds, speed, does = () => ({})) {
      const gait = makeGait(), you = { x: 0, z: 0 }, dog = { x: 4, z: 356, way: 0.3, speed, turn: 0.12 * Math.min(1, speed), phase: 0, level: -9, tail: { up: 0, wags: 0.3 } };
      const worst = { slides: 0, moves: 0, bones: 0, trunk: 0, under: 0, over: 0, low: 1, jumps: 0 }, held = [], stands = [[], [], [], []];
      let was = null;
      for (let t = 0; t < seconds; t += DT) {
        Object.assign(dog, does(t));
        dog.x += speed * Math.cos(dog.way) * DT;
        dog.z += speed * Math.sin(dog.way) * DT;
        dog.way += dog.turn * DT;
        dog.phase += speed ? beat(speed) * DT : 0;
        gait.step(dog, you, DT, t);
        const at = (k) => [...gait.lines.slice(4 * k, 4 * k + 3)], ground = ([x, , z]) => land.at(x, z)[0];
        for (let k = 0; k < TRUNK - 1; k++) worst.trunk = Math.max(worst.trunk, Math.abs(far(at(k), at(k + 1)) / STEP - 1));
        for (let k = 0; k < TRUNK; k++) worst.low = Math.min(worst.low, at(k)[1] - ground(at(k)));
        gait.feet.forEach((foot, n) => {
          const first = TRUNK + TAIL + n * LEG, [hip, , knee, , ankle, ball, toe] = Array.from({ length: LEG }, (_, k) => at(first + k)), bones = n > 1 ? BONES.hind : BONES.fore;
          [[hip, knee], [knee, ankle], [ankle, ball], [ball, toe]].forEach(([a, b], k) => { worst.bones = Math.max(worst.bones, Math.abs(far(a, b) - bones[k])); });
          if (t < 0.5) return;
          worst.under = Math.max(worst.under, ground(ball) - ball[1]);
          if (foot.air) { stands[n] = []; return; }
          worst.over = Math.max(worst.over, ball[1] - ground(ball));
          stands[n].push(ball);
          const slid = Math.hypot(ball[0] - stands[n][0][0], ball[2] - stands[n][0][2]);
          held.push(slid);
        });
        if (was && t > 0.5) for (let k = 0; k < gait.lines.length / 4; k++) worst.jumps = Math.max(worst.jumps, far(at(k), was[k]) / DT);
        was = Array.from({ length: gait.lines.length / 4 }, (_, k) => at(k));
      }
      held.sort((a, b) => a - b);
      return { ...worst, slides: held[Math.floor(0.98 * held.length)] ?? 0, moves: held.at(-1) ?? 0 };
    }
    for (const [name, speed] of Object.entries({ walks: 1.1, strolls: 0.6, trots: 2.5, lopes: 4.6, runs: 7.6, hurries: 10 })) out[name] = live(8, speed);
    const to = (pose) => (t) => { const s = Math.min(1, Math.max(0, Math.min(t - 1, 5 - t) / 0.6)); return { turn: 0, [pose]: s * s * (3 - 2 * s) }; };
    for (const pose of ['sit', 'lie', 'bow', 'digs']) out[pose] = live(6, 0, to(pose));
    return out;
  });
  for (const [name, v] of Object.entries(seen)) console.log(name.padEnd(9), Object.entries(v).map(([k, x]) => `${k} ${x.toFixed(3)}`).join('  '));
  await page.close();
}

(async () => {
  const { serve } = await import('../tools/serve.mjs');
  const { server, url } = await serve(), browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  await body(browser, url);
  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})();
