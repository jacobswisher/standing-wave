// That nothing stops the world: not a sound that fails, not a frame that fails, not a clock that jumps, and not a browser that
// forgets to ask for the next frame. And if there is no going on, it begins anew where you were, but not over and over.
const { chromium } = require('playwright');

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail && ` (${detail})`}`);
};

(async () => {
  const { serve } = await import('../tools/serve.mjs'), { server, url } = await serve(), browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });

  // Every sound there is, on a phone so slow that the clock of the sound goes on while one is being made.
  const ears = await browser.newPage(), wrong = [];
  ears.on('pageerror', (e) => wrong.push(e.message));
  await ears.route('**/ears', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html><script type="importmap">{"imports":{"three":"/vendor/three.module.min.js"}}</script>' }));
  await ears.goto(url + 'ears');
  const [played, moved] = await ears.evaluate(async () => {
    const { makeSound } = await import('/src/sound.js'), { addUp } = await import('/src/later.js');
    const ctx = new AudioContext(), sound = makeSound(ctx), rest = (ms) => new Promise((done) => setTimeout(done, ms));
    await ctx.resume();
    while (addUp(0.1)) await rest(0);
    let slow = 0, moved = 0;
    const { createGain, createOscillator } = BaseAudioContext.prototype;
    const wait = (make) => function slowly() { // as long as it takes for its time to go on
      const made = make.call(this), from = this.currentTime, end = performance.now() + 60;
      while (slow && this.currentTime === from && performance.now() < end);
      moved += this.currentTime > from;
      return made;
    };
    Object.assign(BaseAudioContext.prototype, { createGain: wait(createGain), createOscillator: wait(createOscillator) });
    slow = 1;
    const at = { dx: 0.3, dz: 0.2, away: 0.4, chance: 0.6, size: 1 }, you = { yaw: 0.3 };
    const all = [() => sound.step({ depth: 0, force: 1 }), () => sound.step({ depth: 0.4, force: 1 }), () => sound.step({ depth: 0, force: 1, aloft: true }), () => sound.step({ depth: 0, force: 1, stone: true }), () => sound.scoop(true), () => sound.clink(),
      ...['cry', 'long', 'alarm', 'twitter', 'peep', 'wings'].map((kind) => () => sound.call({ kind, ...at }, you)), ...['song', 'thump', 'paddle', 'splash', 'snort', 'breath'].map((kind) => () => sound.seal({ kind, ...at }, you)),
      ...['bark', 'whine', 'pant', 'sniff', 'shake', 'dig', 'drop', 'splash', 'paddle', 'run'].map((kind) => () => sound.dog({ kind, ...at }, you)), () => sound.card('taken'), () => sound.card(), () => sound.whoosh(), () => sound.arrive(), () => sound.blow(), () => sound.tread(3, true), () => sound.plop(at, you)];
    for (const one of all) { one(); await rest(1); }
    return [all.length, moved];
  });
  check('no sound fails because time goes on while it is made', !wrong.length && moved > 50, wrong[0] ?? `${played} of them, and ${moved} times it did`);
  await ears.close();

  const context = await browser.newContext({ viewport: { width: 300, height: 240 }, hasTouch: true }), page = await context.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/src/pace.js', (route) => route.fulfill({ contentType: 'text/javascript', body: 'export const makePace = () => ({ quality: 0.3, restart() {}, look() {}, lap() {} });' }));
  await page.addInitScript(() => {
    if (!localStorage.getItem('standing-wave')) localStorage.setItem('standing-wave', JSON.stringify({ dug: ['0,0'], found: { nail: 1 }, kept: [], at: { x: -16.8, z: 346, yaw: 0.4 }, time: 1100 }));
    const now = performance.now.bind(performance), ask = requestAnimationFrame.bind(globalThis);
    performance.now = () => { if (globalThis.fails > 0) { globalThis.fails--; throw new Error('spoilt'); } return now(); };
    globalThis.requestAnimationFrame = (draw) => (globalThis.forgets ? 0 : ask((t) => draw(t + (globalThis.ahead ?? 0))));
  });
  await page.goto(url);
  /** Waits for some more frames. */
  const goesOn = async (seconds = 20) => {
    await page.evaluate(async () => { globalThis.shared ??= (await import('/src/world.js')).shared; globalThis.since = shared.uTime.value; });
    return page.waitForFunction(() => { globalThis.were = (globalThis.were ?? 0) + (shared.uTime.value !== since); globalThis.since = shared.uTime.value; return were > 6; }, null, { timeout: 1000 * seconds, polling: 'raf' })
      .then(() => true, () => false).finally(() => page.evaluate(() => { globalThis.were = 0; }));
  };
  check('it begins', await goesOn(90) && !errors.length, errors.join(' | '));
  await page.evaluate(() => { globalThis.fails = 3; });
  check('after a frame that fails there is another', await goesOn() && errors.length > 0 && errors.every((text) => text.includes('spoilt')), errors.join(' | '));
  await page.evaluate(async () => { globalThis.ahead = 1e8; await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))); globalThis.ahead = 0; });
  check('if the clock was wrong once, nobody waits for that time to come', await goesOn());
  await page.evaluate(async () => { globalThis.forgets = true; await new Promise((done) => setTimeout(done, 1500)); globalThis.forgets = false; const ask = requestAnimationFrame; globalThis.polls = ask; });
  const still = await page.evaluate(async () => { const { uTime } = shared, was = uTime.value; await new Promise((done) => setTimeout(done, 700)); return uTime.value === was; });
  check('if the browser forgets to ask for a frame, somebody else does', still && await goesOn(), still ? '' : 'it never stood still');

  await page.evaluate(() => { globalThis.old = true; globalThis.fails = Infinity; });
  const anew = await page.waitForFunction(() => !globalThis.old, null, { timeout: 30000, polling: 200 }).then(() => true, () => false);
  const at = await page.evaluate(() => JSON.parse(localStorage.getItem('standing-wave')).at);
  check('if there is no going on, it begins anew where you were', anew && await goesOn(90) && Math.hypot(at.x + 16.8, at.z - 346) < 0.5, JSON.stringify(at));
  await page.evaluate(() => { globalThis.old = true; globalThis.fails = Infinity; });
  await page.waitForTimeout(5000);
  check('but not over and over', await page.evaluate(() => globalThis.old));
  await browser.close();
  server.close();
  process.exit(results.every(Boolean) ? 0 : 1);
})();
