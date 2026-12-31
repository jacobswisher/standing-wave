// Many a graphics card finishes a program no sooner than when it is first used, and anew for every kind of picture and of
// points. Then everything stands still, for a second or longer. So all of that has to be over before you set out: here somebody
// walks about, with whatever may come their way, and nothing of what the card is asked for may be new to it. See src/arrival.js.
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail && ` (${detail})`}`);
};

(async () => {
  const { serve } = await import('../tools/serve.mjs'), { server, url } = await serve(), browser = await chromium.launch(), errors = [];
  const page = await (await browser.newContext({ viewport: { width: 200, height: 430 }, hasTouch: true, isMobile: true })).newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const main = readFileSync(join(__dirname, '../src/main.js'), 'utf8').replace('const visit = { begun: undefined };', (line) => `${line} Object.assign(globalThis, { you, hours, hud, dog, digging, seals, rock, birth: () => arrival, everybody: () => parties });`);
  await page.route('**/src/main.js', (route) => route.fulfill({ contentType: 'text/javascript', body: main }));
  await page.route('**/src/pace.js', (route) => route.fulfill({ contentType: 'text/javascript', body: 'let n = 0; export const makePace = () => ({ get quality() { return globalThis.doing && ++n % 90 > 45 ? 0.2 : 0.16; }, restart() {}, look() {}, lap() {} });' })); // the picture itself does not matter here
  await page.addInitScript(() => {
    localStorage.setItem('standing-wave', JSON.stringify({ dug: ['0,0'], found: { nail: 1, whistle: 1 }, kept: [], dog: { trust: 1, met: 1, fetched: 3, called: 1 }, at: { x: -16.8, z: 348, yaw: 0.4 }, time: 700 }));
    const proto = WebGL2RenderingContext.prototype, shapes = new Map(), drawn = globalThis.drawn = new Map(); // of every program: what it has drawn, and when it did so first
    let using = null, aside = false, shape = null;
    globalThis.doing = null;
    const before = (name, act) => { const was = proto[name]; proto[name] = function (...all) { act.apply(this, all); return was.apply(this, all); }; };
    const points = () => shapes.get(shape) ?? shapes.set(shape, new Set()).get(shape);
    const draws = (mode, count, copies = 1) => {
      if (count < 3 || !copies) return; // that is nothing at all
      const what = `${aside ? 'aside' : 'on the screen'}, ${mode ? 'solid' : 'points'} of ${[...points()].sort()}`, all = drawn.get(using);
      if (!all.has(what)) all.set(what, globalThis.doing);
    };
    globalThis.asked = [];
    before('generateMipmap', () => { if (globalThis.doing) asked.push(globalThis.doing); });
    globalThis.waits = [];       // whatever the page has to wait for until the card has done all it was given before
    const waits = (what) => { if (globalThis.doing) globalThis.waits.push(`${what} ${globalThis.doing}`); };
    for (const name of ['checkFramebufferStatus', 'finish', 'getError', 'readPixels', 'clientWaitSync', 'getBufferSubData', 'getParameter', 'getProgramParameter', 'getProgramInfoLog', 'getShaderParameter', 'getShaderInfoLog', 'getActiveUniform', 'getActiveAttrib', 'getUniformLocation', 'getAttribLocation', 'getUniformBlockIndex', 'getActiveUniformBlockParameter', 'getFramebufferAttachmentParameter', 'getInternalformatParameter']) before(name, () => waits(name));
    for (const side of ['width', 'height']) {
      const { get, set } = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, side);
      Object.defineProperty(HTMLCanvasElement.prototype, side, { get, set(size) { if (this.getContext && this === globalThis.screenful) waits(`a new ${side}`); set.call(this, size); } });
    }
    const { getContext } = HTMLCanvasElement.prototype;
    HTMLCanvasElement.prototype.getContext = function (kind, ...all) { if (/webgl/.test(kind)) globalThis.screenful = this; return getContext.call(this, kind, ...all); };
    globalThis.odd = [];         // whatever it is given that is no number: what a card makes of that nobody knows
    const numbers = (name, list, from = 0, many = list.length - from) => {
      if (!globalThis.doing || !(Array.isArray(list) || list instanceof Float32Array)) return;
      for (let n = from; n < from + many; n++) if (typeof list[n] === 'number' && !Number.isFinite(list[n])) { odd.push(`${name}, the ${n - from}. of ${many}, ${globalThis.doing}`); return; }
    };
    before('bufferData', (where, list) => numbers('points', list));
    before('bufferSubData', (where, at, list, from, many) => numbers('points', list, from, many || undefined));
    for (const name of [1, 2, 3, 4].flatMap((n) => [`uniform${n}f`, `uniform${n}fv`]).concat([2, 3, 4].map((n) => `uniformMatrix${n}fv`)))
      before(name, (at, ...all) => numbers(name, /v$/.test(name) ? all.at(-1) : all));
    before('linkProgram', (program) => drawn.set(program, new Map()));
    before('useProgram', (program) => { using = program; });
    const smooth = new Set(), like = new Set(); // what is made like the screen itself, 8 bits for a colour and four samples for a pixel, is no news to the card either
    let buffer = null, picture = null;
    before('bindRenderbuffer', (where, to) => { buffer = to; });
    before('renderbufferStorageMultisample', function (where, samples, format) { if (samples && format === this.RGBA8) smooth.add(buffer); });
    before('framebufferRenderbuffer', function (where, at, kind, what) { if (at === this.COLOR_ATTACHMENT0 && smooth.has(what)) like.add(picture); });
    before('bindFramebuffer', function (where, to) { if (where !== this.READ_FRAMEBUFFER) { picture = to; aside = Boolean(to) && !like.has(to); } });
    before('bindVertexArray', (to) => { shape = to; });
    before('enableVertexAttribArray', (n) => points().add(n));
    before('disableVertexAttribArray', (n) => points().delete(n));
    before('drawBuffers', () => { aside = Boolean(picture) && !like.has(picture); }); // it is bound before it gets its colours
    before('drawArrays', (mode, first, count) => draws(mode, count));
    before('drawElements', (mode, count) => draws(mode, count));
    before('drawArraysInstanced', (mode, first, count, copies) => draws(mode, count, copies));
    before('drawElementsInstanced', (mode, count, type, from, copies) => draws(mode, count, copies));
  });
  await page.goto(url);
  await page.waitForFunction(() => globalThis.birth?.()?.here.size === everybody().length, null, { timeout: 110000 });
  /** What programs are there of which `which` is true: how long they are, and the first of their numbers. */
  const those = (which) => page.evaluate(([which]) => {
    const gl = document.querySelector('canvas').getContext('webgl2'), test = new Function('all', `return ${which}`);
    return [...globalThis.drawn].filter(([, all]) => test(all)).map(([program, all]) => {
      const texts = gl.getAttachedShaders(program).map((shader) => gl.getShaderSource(shader)), [, main] = texts.join().split('void main()');
      return `${texts.join().length} letters, ${[...new Set(main?.match(/\b[uv][A-Z]\w+/g))].slice(0, 5).join(' ')}: ${[...all].filter(([, when]) => when).map(([what, when]) => `${what} ${when}`).join('; ')}`;
    });
  }, [which]);
  const count = await page.evaluate(() => globalThis.drawn.size), idle = await those('!all.size');
  check('every program has drawn something before you set out', count > 50 && !idle.length, idle.join(' | ') || `${count} of them`);

  const near = await page.evaluate(async () => {
    const [ledges, banks, buried, { later }] = await Promise.all(['ledges', 'banks', 'buried', 'later'].map((name) => import(`/src/${name}.js`)));
    const frames = (n) => new Promise((done) => { (function next() { if (n-- > 0) requestAnimationFrame(next); else done(); })(); });
    const press = async (code, n) => { dispatchEvent(new KeyboardEvent('keydown', { code })); await frames(2); dispatchEvent(new KeyboardEvent('keyup', { code })); await frames(n); };
    const spy = async (n) => { dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyZ' })); await frames(n); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyZ' })); await frames(8); };
    const go = async (what, x, z, far, n, pitch = -0.25) => { globalThis.doing = what; Object.assign(you, { x: x + 0.6 * far, z: z + 0.8 * far, vx: 0, vz: 0, yaw: Math.atan2(0.6, 0.8), pitch }); await frames(n); };
    const until = async (what, most) => { while (!what() && most-- > 0) await frames(1); return Boolean(what()); }, near = {};
    const tap = async (n) => { for (const type of ['pointerdown', 'pointerup']) dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', clientX: 100, clientY: 220, bubbles: true })); await frames(n); };
    await tap(4);
    const [ledge] = ledges.ledgesNear(you.x, you.z, 300), [bank] = banks.banksNear(you.x, you.z, 900);
    if (ledge) { await go('at a ledge', ledge.x, ledge.z, 6, 4, -0.35); near.ledge = await until(() => rock.near[0]?.mesh?.visible && rock.near[0].away < 9, 80); await frames(4); }
    await go('at a seal bank', bank.x, bank.z, 22, 6); near.seals = await until(() => seals.near?.away < 40, 40); await frames(4);
    Object.assign(you, { x: -16.8, z: 338 });
    await press('KeyB', 4); globalThis.doing = 'with a dog'; near.dog = await until(() => dog.here && Math.hypot(dog.x - you.x, dog.z - you.z) < 6, 160); await frames(6);
    const crusted = buried.around({ x: -16.8, z: 348 }, 90).filter(({ lump, kind, deep }) => lump && kind !== buried.TRASH && deep < 0.1)[0];
    await go('digging', crusted.x, crusted.z, 1.15, 10, -1);
    for (let n = 0; n < 6 && !digging.held; n++) { await tap(4); await until(() => digging.held || !digging.busy, 90); }
    near.crusted = Boolean(digging.held?.geometry.attributes.crust);
    await until(() => hud.rubs, 60); await tap(10); await tap(12);
    for (const [what, time] of [['in a storm', 1303], ['under northern lights', 1650], ['in the mist', 1890]]) { globalThis.doing = what; hours.time = time; await frames(12); }
    hours.time = 760;
    await go('at a pond', 83, 2268, 9, 14); await go('in the wood', -60, 1330, 0, 12);
    globalThis.doing = 'through a spyglass, in the wood'; await spy(14); await go('through a spyglass, in a meadow', -22, 2229, 55, 10, -0.05); await spy(14);
    hours.time = 1560; await go('through a spyglass, by night', -16.8, 348, 0, 6, 0.6); await spy(14); hours.time = 760;
    globalThis.doing = 'with the map'; await press('Tab', 14); await press('Tab', 4);
    globalThis.doing = 'with a card'; await press('KeyP', 8);
    return near;
  });
  check('they came upon rock, seals, a dog, and something in a crust', near.ledge && near.seals && near.dog && near.crusted, JSON.stringify(near));
  const late = await those('[...all.values()].some(Boolean)');
  check('and nothing on their way was new to the graphics card', !late.length, late.join(' | '));
  const asked = await page.evaluate(() => [...new Set(globalThis.asked)]);
  check('nor was it asked to make smaller copies of a picture, by which some phones are stopped for good', !asked.length, asked.join(', '));
  const waited = await page.evaluate(() => {
    const all = new Map();
    for (const one of globalThis.waits) if (!/with (the map|a card)$/.test(one)) all.set(one, (all.get(one) ?? 0) + 1); // (those you have asked for)
    return [...all].map(([one, n]) => `${one}: ${n}`);
  });
  check('nor did the page have to wait for it, not even as the picture became finer and less fine', !waited.length, waited.slice(0, 12).join(', '));
  const odd = await page.evaluate(() => [...new Set(globalThis.odd)]);
  check('and whatever it is given is a number', !odd.length, odd.slice(0, 6).join(' | '));
  check('no errors', !errors.length, errors.join(' | '));
  await browser.close();
  server.close();
  process.exit(results.every(Boolean) ? 0 : 1);
})();
