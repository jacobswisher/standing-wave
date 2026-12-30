// Postcards: whether they are what you see, say what is on them and nothing else, and get to where you keep pictures.
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

let failed = 0;
const check = (name, ok, detail = '') => {
  failed += !ok;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail && ` (${detail})`}`);
};

const HUD = 'export const hud = { start() {} };';

/** Ways to keep one, without a world. */
async function ways(browser, url) {
  const page = await browser.newPage({ viewport: { width: 390, height: 780 } });
  page.on('pageerror', (e) => check('no errors', false, e.message));
  await page.route('**/src/{main,hud}.js', (route) => route.fulfill({ contentType: 'text/javascript', body: HUD }));
  await page.goto(url);
  const seen = await page.evaluate(async () => {
    const [{ makePostcards }, { pouch }, { vacuum }, { shared }] = await Promise.all(['postcard', 'buried', 'psi', 'world'].map((name) => import(`/src/${name}.js`)));
    document.title = 'standing wave';
    vacuum.amplitude = shared.uPsi.value = 1;
    const middle = { x: 0, y: 0.14 }, corner = { x: 0.95, y: -0.95 }, out = {}, links = [];
    HTMLAnchorElement.prototype.click = function () { links.push(this.download); };
    const wait = (ms) => new Promise((done) => setTimeout(done, ms));
    /** Takes one, does something, and tells what has been said and what has become of it. */
    async function one({ claude, share, touch = true }, act) {
      window.claude = claude;
      Object.defineProperty(navigator, 'canShare', { configurable: true, value: share && (() => true) });
      Object.defineProperty(navigator, 'share', { configurable: true, value: share });
      const said = [], hud = { touch, say: (lines) => said.push(...lines.map(({ text }) => text)), hush() { said.push('-'); } }, cards = makePostcards(hud, () => null), before = pouch.cards;
      const picture = document.createElement('canvas'), [w, h] = cards.size;
      Object.assign(picture, { width: w, height: h });
      const live = (seconds, moves = false) => { for (let t = 0; t < seconds; t += 0.05) cards.step(moves, 0.05); };
      cards.take(picture, { line: 'a test', more: 'nothing else' });
      live(1);
      await act(cards, live);
      return { said: said.join(' '), shown: cards.shown, more: pouch.cards - before, links: links.splice(0).join() };
    }
    const tap = (at) => async (cards, live) => { cards.press(at); await wait(250); live(0.2); };
    const kept = [], store = (error) => ({ use: async (what) => (what === 'downloads' ? { save: async (file) => { if (error) throw Object.assign(new Error(error), { code: error }); kept.push([file.filename, file.data.type, file.data.size]); } } : null) });
    out.claude = await one({ claude: store() }, tap(middle));
    out.kept = kept.splice(0)[0];
    out.declined = await one({ claude: store('declined') }, tap(middle));
    out.refused = await one({ claude: store('host_unavailable') }, tap(middle));
    out.missing = await one({ claude: { use: async () => null } }, tap(middle));
    out.shared = await one({ share: async ({ files: [file] }) => { kept.push([file.name, file.type]); } }, tap(middle));
    out.handed = kept.splice(0)[0];
    out.aborted = await one({ share: async () => { throw new DOMException('no', 'AbortError'); } }, tap(middle));
    out.unable = await one({ share: async () => { throw new DOMException('no', 'NotAllowedError'); } }, tap(middle));
    out.desk = await one({ share: async () => { kept.push(1); }, touch: false }, tap(middle));
    out.beside = await one({}, tap(corner));
    // whoever walks on lets it go; but not at once, if they were walking when they took it
    out.walks = [];
    await one({}, async (cards, live) => { live(0.2, true); out.walks.push(cards.shown); });
    await one({}, async (cards) => {
      const picture = document.createElement('canvas');
      [picture.width, picture.height] = cards.size;
      cards.take(picture, { line: 'on the way', more: '' });
      for (let n = 0; n < 20; n++) cards.step(true, 0.1);
      out.walks.push(cards.shown);
      for (let n = 0; n < 12; n++) cards.step(true, 0.1);
      out.walks.push(cards.shown);
      for (let n = 0; n < 8; n++) cards.step(true, 0.1);
      out.walks.push(cards.canvas.width);
    });
    return out;
  });
  const { claude, kept, declined, refused, missing, shared, handed, aborted, unable, desk, beside, walks } = seen;
  const gone = ({ said, shown, more }, words) => !shown && more === 1 && said.endsWith(words), stays = ({ shown, more, links }) => shown && !more && !links;
  check('tap it, and claude.ai keeps it, if you are there', gone(claude, 'saved') && kept[0] === 'standing wave.jpg' && kept[1] === 'image/jpeg' && kept[2] > 5e3, `${kept}`);
  check('unless you would rather not', stays(declined) && !/no way/.test(declined.said));
  check('and if it cannot, you are told what else to do', stays(refused) && stays(missing) && [refused, missing].every(({ said }) => /screenshot/.test(said)));
  check('a phone asks who is to have it', gone(shared, 'on its way') && handed.join() === 'standing wave.jpg,image/jpeg' && stays(aborted), `${handed}`);
  check('or saves it, as everything else does', gone(unable, 'saved') && gone(desk, 'saved') && unable.links === 'standing wave.jpg' && desk.links === 'standing wave.jpg');
  check('tap beside it, and it is gone', !beside.shown && !beside.more && !beside.links);
  check('or just walk on', !walks[0] && walks[1] && !walks[2] && walks[3] === 1, `${walks}`);
  await page.close();
}

/** The app itself, small and coarse. */
async function open(browser, url, options, pouch) {
  const page = await (await browser.newContext(options)).newPage();
  page.on('pageerror', (e) => check('no errors', false, e.message));
  page.on('console', (message) => { if (message.type() === 'error') check('no errors', false, message.text().slice(0, 300)); });
  await page.route('**/src/pace.js', (route) => route.fulfill({ contentType: 'text/javascript', body: 'export const makePace = () => ({ quality: 0.4, restart() {}, look() {}, lap() {} });' }));
  const main = readFileSync(join(__dirname, '../src/main.js'), 'utf8').replace('const hint = makeHint();', (line) => `${line} Object.assign(globalThis, { you, camera, hours, shared, detector, renderer, cards, arrived: () => arrival.here.has(aurora) });`);
  await page.route('**/src/main.js', (route) => route.fulfill({ contentType: 'text/javascript', body: main }));
  await page.addInitScript((kept) => {
    localStorage.setItem('standing-wave', kept);
    const now = performance.now.bind(performance);
    globalThis.later = 0;
    performance.now = () => now() + later;
  }, JSON.stringify({ dug: ['0,0'], found: { nail: 1 }, kept: [], ...pouch }));
  await page.goto(url);
  await page.waitForFunction(() => globalThis.you && globalThis.shared?.uPsi.value > 0.99 && arrived(), null, { timeout: 150000 }); // and the last of the world has come
  await page.evaluate(async () => {
    const { hud } = await import('/src/hud.js'), { say } = hud, { take } = cards;
    globalThis.said = [];
    hud.say = (lines, ...rest) => { said.push(lines.map(({ text }) => text).join(' / ')); return say.call(hud, lines, ...rest); };
    cards.take = (picture, words) => { globalThis.taken = { words, size: [picture.width, picture.height], coil: detector.mesh.visible }; return take.call(cards, picture, words); };
    globalThis.frames = (n) => new Promise((done) => { (function next() { if (n--) requestAnimationFrame(next); else done(); })(); });
    /** Puts you somewhere, at some time, and lets the world around you come. */
    globalThis.put = async ({ time, ...pose }, wait = 10) => { Object.assign(you, pose); if (time) hours.time = time; await frames(wait); if (time) hours.time = time; Object.assign(you, pose); await frames(2); };
  });
  return page;
}

/** What one looks like: read from the file. */
const look = (page, bytes) => page.evaluate(async (data) => {
  const image = await createImageBitmap(new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))])), { width, height } = image, pen = new OffscreenCanvas(width, height).getContext('2d');
  pen.drawImage(image, 0, 0);
  const part = (x, y, w, h) => { const { data: px } = pen.getImageData(x, y, w, h), list = []; for (let i = 0; i < px.length; i += 4) list.push([px[i], px[i + 1], px[i + 2]]); return list; };
  const dark = (list) => list.filter(([r, g, b]) => r + g + b < 380).length / list.length, light = (list) => list.every((rgb) => Math.min(...rgb) > 205);
  const inner = part(56, 56, width - 112, height - 232), inks = new Set(inner.map(([r, g, b]) => (r >> 4) * 256 + (g >> 4) * 16 + (b >> 4)));
  return {
    size: [width, height], rim: [part(0, 0, width, 50), part(0, 0, 50, height), part(width - 44, 60, 40, height / 2)].every(light), colours: inks.size,
    words: dark(part(60, height - 150, width >> 1, 60)), below: dark(part(60, height - 30, width >> 1, 26)), stamped: dark(part(width - 200, height - 170, 120, 90)),
  };
}, bytes);

/** At a desk. */
async function desk(browser, url) {
  const page = await open(browser, url, { viewport: { width: 480, height: 300 } });
  await page.keyboard.press('KeyE');                   // this one only starts the walk
  const take = () => page.evaluate(async () => {
    globalThis.taken = null;
    dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyP' }));
    dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyP' }));
    for (let n = 0; n < 40 && !globalThis.taken; n++) await frames(1);
    return globalThis.taken;
  });
  const state = () => page.evaluate(() => { const { width, height } = renderer.domElement; return [width, height, camera.aspect.toFixed(4), camera.fov.toFixed(3), ...shared.uScreen.value, detector.mesh.visible, cards.shown].join(); });

  // the fire, in the evening
  await page.evaluate(() => put({ x: 46, z: 315, yaw: -2.2, pitch: -0.12, time: 1100 }, 20));
  const before = await state(), first = await take(), after = await state();
  check('press p, and what you see is a picture of its own size', first?.size.join() === '1688,968' && before.replace('false', 'true') === after, `${first?.size.join('×')}; the window still ${after.split(',').slice(0, 2).join('×')}`);
  check('without your detector', first.coil === false && after.split(',')[6] === 'true');
  check('it says what is on it', first.words.line === 'a driftwood fire in the evening', `${first.words.line} / ${first.words.more}`);
  await page.evaluate(() => frames(12));
  const lies = await page.evaluate(() => { const { left, right, top, bottom } = cards.canvas.getBoundingClientRect(); return [(left + right) / 2 / innerWidth, (top + bottom) / 2 / innerHeight]; });
  check('it lies in the middle, a little higher', Math.abs(lies[0] - 0.5) < 0.02 && Math.abs(lies[1] - 0.43) < 0.03, `${lies.map((v) => v.toFixed(2))}`);
  check('and you are told what to do with it', (await page.evaluate(() => said.at(-1))) === 'click to keep it    or just walk on');
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.keyboard.press('KeyE')]);
  const { size, rim, colours, words, below, stamped } = await look(page, readFileSync(await download.path()).toString('base64'));
  check('a press, and you have it as a file', download.suggestedFilename() === 'standing wave.jpg' && size.join() === '1800,1200', download.suggestedFilename());
  check('with a white rim, a line, a stamp, and the world on it', rim && words > 0.02 && words < 0.2 && below < 0.01 && stamped > 0.2 && colours > 60, `${colours} colours, ${(100 * words).toFixed(0)} % ink where it says something`);
  await page.waitForFunction(() => !cards.shown, null, { timeout: 60000 });
  check('and it is remembered that you know how', await page.evaluate(async () => (await import('/src/buried.js')).pouch.cards) === 1);

  // Only what is there is named. The pictures for that may be small.
  await page.evaluate(() => { Object.defineProperty(cards, 'size', { get: () => [422, 242] }); });
  const says = [];
  for (const [pose, wanted, unwanted] of [
    [{ x: 46, z: 315, yaw: 0.94, pitch: -0.12, time: 1100 }, /./, /fire/],                 // the fire is behind you
    [{ x: -16.8, z: 348, yaw: 0.4, pitch: -1.45, time: 760 }, /^(sand|my shadow)/, /./],   // straight down
    [{ x: 98, z: 487, yaw: -2.18, pitch: -0.1, time: 760 }, /jetty/, /fire/],
    [{ x: -8, z: 390, yaw: -2.3, pitch: -0.1, time: 760 }, /./, /jetty/],                  // the same, 190 m away
    [{ x: -16.8, z: 348, yaw: 1.2, pitch: 1.1, time: 1640 }, /stars|northern lights/, /sand|dunes/],
    [{ x: -250, z: 2150, yaw: 0.4, pitch: -0.25, time: 700 }, /meadow|butterfly/, /dunes|heath/],
    [{ x: 1575, z: 1700, yaw: 0.4, pitch: -1.3, time: 760 }, /^(salt|my shadow)/, /sand/],
  ]) {
    await page.evaluate((pose) => put(pose), pose);
    const { words: { line, more } } = await take();
    if (!wanted.test(line) || (unwanted.source !== '.' && unwanted.test(line)) || !more) says.push(`${line} at ${JSON.stringify(pose)}`);
    else says.named = [...says.named ?? [], line];
    await page.evaluate(async () => { cards.drop(); await frames(8); });
  }
  check('only what is there is named', !says.length, says.join('; ') || says.named.join(', '));

  // the rule
  await page.evaluate(() => put({ x: 46, z: 315, yaw: -2.2, pitch: -0.12, time: 1100 }));
  await take();
  await page.evaluate(() => frames(10));
  await page.keyboard.down('Digit0');
  await page.waitForFunction(() => shared.uPsi.value === 0, null, { timeout: 60000 });
  await page.evaluate(() => frames(2));
  const peak = await page.evaluate(async (png) => {
    const image = await createImageBitmap(new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))])), pen = new OffscreenCanvas(image.width, image.height).getContext('2d');
    pen.drawImage(image, 0, 0);
    return [pen.getImageData(0, 0, image.width, image.height).data.reduce((most, v, i) => (i % 4 === 3 ? most : Math.max(most, v)), 0), cards.shown];
  }, (await page.screenshot({ timeout: 150000 })).toString('base64'));
  check('without ψ a card is as black as all else', peak.join() === '0,true', `${peak}`);
  check('and there is nothing to take a picture of', await take() === null);
  await page.keyboard.up('Digit0');
  await page.close();
}

/** With a finger. */
async function phone(browser, url) {
  const page = await open(browser, url, { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true }, { time: 1090, at: { x: 46, z: 315, yaw: -2.2 } });
  await page.touchscreen.tap(195, 400);                // this one only starts the walk
  await page.evaluate(() => put({ x: 46, z: 315, yaw: -2.2, pitch: -0.12, time: 1090 }));
  // stand and look for a while
  const hint = await page.evaluate(async () => {
    said.length = 0;
    later += 76000;
    for (let n = 0; n < 400 && !said.some((line) => /postcard/.test(line)); n++) { await frames(1); hours.time = 1090; later += 100; }
    return said.filter((line) => /postcard/.test(line)).join(' | ') || `only ${said.join(' | ')}`;
  });
  check('whoever stands and looks at something is told, once', hint === 'worth a postcard    tap the little picture up there', hint);
  await page.touchscreen.tap(390 - 37, 88);
  await page.waitForFunction(() => cards.shown, null, { timeout: 60000 });
  check('tap the little picture, and there is a card, as high as your phone', (await page.evaluate(() => taken.size.join())) === '1088,1568');
  await page.evaluate(() => frames(12));
  check('and what you can do', (await page.evaluate(() => said.at(-1))) === 'tap it to keep it    or just walk on');
  await page.touchscreen.tap(195, 740);
  await page.waitForFunction(() => !cards.shown, null, { timeout: 60000 });
  const quiet = await page.evaluate(async () => { said.length = 0; later += 90000; for (let n = 0; n < 60; n++) { await frames(1); later += 100; } return !said.some((line) => /postcard/.test(line)); });
  check('and not told again', quiet);
  await page.close();
}

(async () => {
  const { serve } = await import('../tools/serve.mjs');
  const { server, url } = await serve(), browser = await chromium.launch();
  const some = [ways, desk, phone].filter(({ name }) => !process.argv[2] || process.argv.includes(name));
  await Promise.all(some.map((test) => test(browser, url)));
  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})();
