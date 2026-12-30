// How the world begins: all files are asked for at once, and nobody waits for more than what they see first. And how it
// begins again, when a phone has taken the graphics card away and given it back.
const { chromium } = require('playwright');
const { readdirSync, readFileSync } = require('node:fs');
const { join } = require('node:path');

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail && ` (${detail})`}`);
};

(async () => {
  const root = join(__dirname, '..'), read = (path) => readFileSync(join(root, path), 'utf8'), html = read('index.html');
  const asked = [...html.matchAll(/<link rel="modulepreload" href="\.\/([^"]+)">/g)].map(([, path]) => path);
  const needed = new Set([...html.matchAll(/from '\.\/([^']+)'|<script type="module" src="\.\/([^"]+)"/g)].map(([, a, b]) => a ?? b));
  for (const path of needed) {
    if (path.startsWith('vendor/')) { if (path.includes('module')) needed.add('vendor/three.core.min.js'); continue; }
    for (const [, from] of read(path).matchAll(/from '([^']+)'/g)) needed.add(from === 'three' ? 'vendor/three.module.min.js' : `src/${from.slice(2)}`);
  }
  const apart = [...needed].filter((path) => path.startsWith('src/')).flatMap((path) => [...read(path).matchAll(/new Worker\(new URL\('\.\/([^']+)'/g)].map(([, from]) => `src/${from}`)); // they have a thread of their own
  const forgotten = [...needed].filter((path) => !asked.includes(path)), idle = asked.filter((path) => !needed.has(path));
  check('the page asks for every module at once, and for no other', !forgotten.length && !idle.length && new Set(asked).size === asked.length, [...forgotten, ...idle].join(', ') || `${asked.length} of them`);
  const unused = readdirSync(join(root, 'src')).filter((file) => !needed.has(`src/${file}`) && !apart.includes(`src/${file}`));
  check('and there is none that nobody needs', !unused.length, unused.join(', '));

  const { serve } = await import('../tools/serve.mjs'), { server, url } = await serve(), browser = await chromium.launch(), errors = [];
  const page = await browser.newPage({ viewport: { width: 480, height: 300 } });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.addInitScript(() => {
    localStorage.setItem('standing-wave', JSON.stringify({ dug: [], found: {}, kept: [], at: { x: 47, z: 328, yaw: 2.54 }, time: 1095 })); // ripples in the evening light
    const now = performance.now.bind(performance);
    performance.now = () => globalThis.stopped ?? now();
    const { linkProgram } = WebGL2RenderingContext.prototype, programs = globalThis.programs = [];
    WebGL2RenderingContext.prototype.linkProgram = function (program) { programs.push([this, program]); return linkProgram.call(this, program); };
    const { get, set } = Object.getOwnPropertyDescriptor(ConvolverNode.prototype, 'buffer');
    Object.defineProperty(ConvolverNode.prototype, 'buffer', { get, set(echo) { globalThis.echo = echo.duration; set.call(this, echo); } });
  });
  await page.route('**/src/pace.js', (route) => route.fulfill({ contentType: 'text/javascript', body: 'export const makePace = () => ({ quality: 1, restart() {}, look() {}, lap() {} });' })); // always the same resolution
  await page.route('**/src/strewn.js', (route) => { // which can be made to fail
    const text = read('src/strewn.js'), spoilt = text.replace('gather(you, packets, covered, t) {', "$& if (globalThis.spoil) throw new Error('spoilt');");
    if (spoilt === text) throw new Error('strewn.js has changed');
    route.fulfill({ contentType: 'text/javascript', body: spoilt });
  });
  await page.goto(url);
  await page.addStyleTag({ content: 'body > canvas ~ canvas { visibility: hidden !important }' }); // no words
  await page.evaluate(async () => { // counts the frames, and has the sun and the clouds stand still
    Object.defineProperty((await import('/src/hours.js')).hours, 'time', { get: () => 1095, set() {} });
    const { uTime, uPsi, uReflection } = (await import('/src/world.js')).shared;
    let { value } = uTime, picture = uReflection.value;
    Object.assign(globalThis, { frames: 0, drawn: 0, uPsi });
    Object.defineProperty(uReflection, 'value', { get: () => picture, set: (to) => { picture = to; globalThis.drawn += to ? 1 : 0; } }); // the last there is before a picture
    Object.defineProperty(uTime, 'value', { get: () => value, set: (to) => { value = to; globalThis.frames++; } });
    document.querySelector('canvas').addEventListener('webglcontextrestored', () => { globalThis.frames = 0; });
  });
  /** What there is to see at one and the same moment, once everything is there and you look down. */
  const look = async () => {
    await page.waitForFunction(() => globalThis.frames > 45 && globalThis.uPsi.value > 0.999, null, { timeout: 90000 });
    await page.evaluate(() => { globalThis.stopped = 100000; });
    await page.waitForTimeout(1500);
    const png = (await page.screenshot({ timeout: 150000 })).toString('base64');
    await page.evaluate(() => { globalThis.stopped = undefined; });
    return png;
  };
  await page.evaluate(async () => { globalThis.addUp = (await import('/src/later.js')).addUp; });
  await page.waitForFunction(() => globalThis.frames > 15 && !globalThis.addUp(0), null, { timeout: 90000 }); // all is there, and every sum done
  await page.keyboard.press('Enter'); // you look down, and the sound begins
  await page.evaluate(() => { globalThis.frames = 0; });
  const echo = await page.waitForFunction(() => globalThis.echo, null, { timeout: 20000 }).then((it) => it.jsonValue(), () => 0);
  check('whoever begins late has an echo, too', echo > 1, `${echo.toFixed(1)} s`);
  const before = await look();
  const [made, twice] = await page.evaluate(() => {
    const all = globalThis.programs.filter(([gl, one]) => gl.isProgram(one)).map(([gl, one]) => gl.getAttachedShaders(one).map((shader) => gl.getShaderSource(shader).replace(/^#define .*$/gm, '')).sort().join());
    return [all.length, all.filter((text, n) => all.indexOf(text) < n).map((text) => [...new Set(text.match(/\bu[A-Z]\w+/g))].join(' '))];
  });
  check('nothing is compiled twice, before you see it and when you do', made > 40 && !twice.length, twice.join(' | ') || `${made} programs`);
  // the map: what you see goes onto it, and a key unfolds it
  await page.evaluate(async () => { const [{ pouch }, { hud }] = await Promise.all([import('/src/buried.js'), import('/src/hud.js')]); pouch.lands = []; pouch.seen.fill(0); Object.assign(globalThis, { pouch, hud }); });
  const known = await page.waitForFunction(() => pouch.lands.includes('shore') && pouch.seen.filter(Boolean).length > 20, null, { timeout: 60000 }).then(() => true, () => false);
  check('you are told where you are, and it is remembered', known);
  await page.evaluate(() => pouch.seen.fill(1));
  await page.keyboard.press('Tab');
  /** How much of the largest sheet over the world is neither paper nor empty, 0..1. */
  const inked = () => page.evaluate(() => {
    const [sheet] = [...document.querySelectorAll('canvas ~ canvas')].filter(({ style }) => style.display !== 'none').sort((a, b) => b.width * b.height - a.width * a.height), { width, height } = sheet, { data } = sheet.getContext('2d').getImageData(0, 0, width, height);
    let blue = 0;
    for (let n = 0; n < data.length; n += 4) blue += data[n + 3] > 250 && data[n + 2] > data[n] + 25;
    return hud.charts ? blue / (width * height) : -1;
  });
  let water = 0;
  for (let n = 0; n < 120 && water < 0.1; n++) { await page.waitForTimeout(500); water = await inked(); }
  check('a key unfolds the map, and there is water about the island', water > 0.1 && water < 0.6, `${(100 * water).toFixed(0)} % of the sheet`);
  await page.keyboard.press('Tab');
  await page.waitForTimeout(300);
  check('and folds it again', await page.evaluate(() => !hud.charts));
  await page.evaluate(() => {
    globalThis.card = document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context');
    globalThis.card.loseContext();
  });
  await page.waitForTimeout(500);
  const gone = (await page.screenshot({ timeout: 150000 })).toString('base64');
  await page.evaluate(() => { globalThis.frames = 0; globalThis.card.restoreContext(); });
  const after = await look();
  const [bright, dark, off] = await page.evaluate(async (pictures) => {
    const [a, b, c] = await Promise.all(pictures.map(async (png) => {
      const image = await createImageBitmap(new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))])), pen = new OffscreenCanvas(image.width, image.height).getContext('2d');
      pen.drawImage(image, 0, 0);
      return pen.getImageData(0, 0, image.width, image.height).data.filter((_, i) => i % 4 < 3);
    }));
    const mean = (data, value) => data.reduce((sum, v, i) => sum + value(v, i), 0) / data.length;
    return [mean(a, (v) => v), mean(b, (v) => v), mean(c, (v, i) => Math.abs(v - a[i]))];
  }, [before, gone, after]);
  check('without a graphics card there is nothing', dark === 0 && bright > 40, `${bright.toFixed(0)} before, then ${dark.toFixed(0)}`);
  check('and once it is back the world is as it was', off < 0.5, `${off.toFixed(2)} steps of 255 off on average`);
  check('no errors', !errors.length, errors.join(' | '));

  await page.evaluate(() => { globalThis.spoil = true; globalThis.drawn = 0; });
  const goesOn = await page.waitForFunction(() => globalThis.drawn > 6, null, { timeout: 20000 }).then(() => true, () => false);
  check('should one part of the world fail, the rest goes on without it', goesOn && errors.length === 1 && errors[0].includes('spoilt'), errors.join(' | '));

  await browser.close();
  server.close();
  process.exit(results.every(Boolean) ? 0 : 1);
})();
