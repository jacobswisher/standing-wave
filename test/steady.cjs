// That nothing stops the world: not a sound that fails, not a frame that fails, not a clock that jumps, and not a browser that
// forgets to ask for the next frame. And if there is no going on, it begins anew where you were, but not over and over.
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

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

  const shaken = page.evaluate(() => new Promise((done) => document.querySelector('canvas').addEventListener('webglcontextlost', () => { globalThis.forgets = false; done(true); }, { once: true })));
  await page.evaluate(() => { globalThis.forgets = true; });
  check('if that does not help, the graphics card begins anew', await Promise.race([shaken, page.waitForTimeout(20000).then(() => false)]) && await goesOn(60));

  await page.evaluate(() => { globalThis.old = true; globalThis.fails = Infinity; });
  const anew = await page.waitForFunction(() => !globalThis.old, null, { timeout: 30000, polling: 200 }).then(() => true, () => false);
  const at = await page.evaluate(() => JSON.parse(localStorage.getItem('standing-wave')).at);
  check('if there is no going on, it begins anew where you were', anew && await goesOn(90) && Math.hypot(at.x + 16.8, at.z - 346) < 0.5, JSON.stringify(at));
  await page.evaluate(() => { globalThis.old = true; globalThis.fails = Infinity; });
  await page.waitForTimeout(5000);
  check('but not over and over', await page.evaluate(() => globalThis.old));

  // Everything stands still, for good, and you leave. The next visit knows, and takes things easier.
  const others = await browser.newContext({ viewport: { width: 300, height: 240 }, hasTouch: true });
  const visit = async () => {
    const one = await others.newPage();
    await one.addInitScript(() => { globalThis.claude = { use: async (what) => (what === 'db' ? { doc: (path) => ({ set: async (stop) => { globalThis.told = [path, stop]; } }) } : null) }; }); // as on claude.ai
    await one.route('**/src/main.js', (route) => route.fulfill({ contentType: 'text/javascript', body: readFileSync(join(__dirname, '../src/main.js'), 'utf8').replace('const pace = makePace(', '$&globalThis.fine = ').replace('const visit = { begun: undefined };', '$& globalThis.here = () => called.filter(([, one]) => arrival?.here.has(one)).map(([name]) => name);') }));
    await one.goto(url);
    await one.waitForFunction(() => globalThis.fine && globalThis.here, null, { timeout: 60000 });
    return one;
  };
  const stuck = await visit(), first = await stuck.evaluate(() => globalThis.fine());
  const hangs = stuck.waitForEvent('console', { predicate: (message) => message.text() === 'hangs', timeout: 60000 });
  await stuck.evaluate(() => { // the card is not done with them, and a few frames later there are no more
    const card = WebGL2RenderingContext.prototype, { getSyncParameter } = card;
    let left = 8;
    card.getSyncParameter = function (...all) { return here().includes('landmarks') ? this.UNSIGNALED : getSyncParameter.apply(this, all); };
    (function next() { if (here().includes('landmarks') && !left--) for (console.log('hangs');;); requestAnimationFrame(next); })();
  });
  await hangs;
  await page.waitForTimeout(6000);
  await stuck.close();
  const next = await visit(), easier = await next.waitForFunction(() => globalThis.fine() < 1, null, { timeout: 20000 }).then(() => next.evaluate(() => globalThis.fine()), () => 1);
  check('if everything stands still for good, the next visit takes things easier', first === 1 && easier < 0.9, `${first}, then ${easier}`);
  const [path, stop] = await next.evaluate(() => globalThis.told ?? ['', {}]);
  check('and whoever mends it is told what was going on, and nothing about you', /^stops\/\d+$/.test(path) && stop.doing && stop.quiet >= 3
    && Object.keys(stop).every((what) => ['began', 'hidden', 'doing', 'step', 'card', 'window', 'x', 'z', 'hour', 'fine', 'frames', 'longest', 'went', 'sized', 'lost', 'still', 'quiet'].includes(what)), JSON.stringify(stop));
  await next.waitForFunction(() => here().length > 2, null, { timeout: 60000 });
  check('what had just come in stays away', stop.doing === 'lets in landmarks' && !await next.evaluate(() => here().includes('landmarks')), `${stop.doing}, now there are ${(await next.evaluate(() => here())).join(', ')}`);
  await next.close({ runBeforeUnload: false });
  const last = await visit();
  await last.waitForTimeout(3000);
  check('and one that ends as it should is held against nobody', await last.evaluate(() => globalThis.fine()) === easier);

  await browser.close();
  server.close();
  process.exit(results.every(Boolean) ? 0 : 1);
})();
