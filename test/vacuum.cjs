// The rule: everything detectable is the result of a wave function.
// So: set ψ = 0 (the app does while "0" is held) and nothing may be left. Not dim, not quiet:
// every pixel black and every audio sample silent. Then let go, and the world must return.
//
// Also checks that nothing but code was loaded, and that the page holds no text, images or media.
const { chromium } = require('playwright');
const { readdirSync, readFileSync } = require('node:fs');
const { join } = require('node:path');

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail && ` (${detail})`}`);
};

// Ways to smuggle in something that is not a wave.
const FOREIGN = /\b(TextureLoader|FileLoader|AudioLoader|ImageLoader|FontLoader|decodeAudioData|createMediaElementSource|new Image|new Audio\b|fillText|strokeText|fontFamily|innerHTML|textContent|Math\.random|new Color|\w*(Box|Sphere|Plane|Circle|Cylinder|Cone|Torus|Ring)Geometry|Mesh(Basic|Standard|Physical|Lambert|Phong|Normal|Toon)Material)\b|['"`]#[0-9a-f]{3,8}['"`]|https?:\/\//;

(async () => {
  const src = join(__dirname, '../src');
  const smuggled = readdirSync(src).flatMap((file) =>
    readFileSync(join(src, file), 'utf8').split('\n').flatMap((line, i) =>
      FOREIGN.test(line) ? [`${file}:${i + 1}`] : []));
  check('sources use no assets, fonts, dice, stock shapes, materials or colours', !smuggled.length, smuggled.join(', '));

  const { serve } = await import('../tools/serve.mjs');
  const { server, url } = await serve();
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const requests = [], errors = [];
  const NOON = 800, DUSK = 1385, MIDNIGHT = 1600; // hours.time, in seconds

  /** A page of the app. `pouch` is what an earlier visit would have left in the browser, and `sand` its castles. `tells`: a module that tells whoever asks what it knows. */
  async function open(pouch, tells = null, sand = null) {
    const page = await browser.newPage({ viewport: { width: 320, height: 200 } });
    if (tells) await page.route(`**/src/${tells}.js`, (route) => route.fulfill({ contentType: 'text/javascript', body: readFileSync(join(src, `${tells}.js`), 'utf8').replace(/\n {4}step\(walker, .*\{/, (all) => `${all} Object.assign(globalThis, { you: walker, ${tells} });`) }));
    if (pouch) await page.addInitScript((kept) => localStorage.setItem('standing-wave', kept), JSON.stringify(pouch));
    if (sand) await page.addInitScript((kept) => localStorage.setItem('standing-wave sand', kept), JSON.stringify(sand));
    page.on('request', (r) => requests.push(r.url()));
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.addInitScript(() => { // listen in on whatever reaches the loudspeakers
      const { connect } = AudioNode.prototype;
      AudioNode.prototype.connect = function tapped(to, ...rest) {
        if (to instanceof AudioDestinationNode) {
          window.ear = this.context.createAnalyser();
          window.ear.fftSize = 32768;
          connect.call(this, window.ear);
        }
        return connect.call(this, to, ...rest);
      };
      // A phone takes its time to make a shader program, and stands still if that is used too early.
      const card = WebGL2RenderingContext.prototype, { getExtension, linkProgram, getProgramParameter, useProgram } = card;
      const COMPLETION_STATUS_KHR = 0x91b1, begun = new WeakMap(), ready = new WeakSet();
      card.getExtension = function (name) { return name === 'KHR_parallel_shader_compile' ? { COMPLETION_STATUS_KHR } : getExtension.call(this, name); };
      card.linkProgram = function (program) { begun.set(program, performance.now()); return linkProgram.call(this, program); };
      card.getProgramParameter = function (program, what) {
        if (what !== COMPLETION_STATUS_KHR) return getProgramParameter.call(this, program, what);
        if (performance.now() - begun.get(program) < 150) return false;
        ready.add(program);
        return true;
      };
      card.useProgram = function (program) {
        if (program && !ready.has(program)) console.error('a shader program was used before it was ready');
        return useProgram.call(this, program);
      };
    });
    await page.goto(url);
    const loudest = () => page.evaluate(() => {
      const samples = new Float32Array(window.ear?.fftSize ?? 1);
      window.ear?.getFloatTimeDomainData(samples);
      return samples.reduce((most, v) => Math.max(most, Math.abs(v)), 0);
    });
    /** The brightest channel of any pixel in a PNG, given as a data: address. */
    const peak = (png) => page.evaluate(async (data) => {
      const bytes = Uint8Array.from(atob(data.split(',')[1]), (c) => c.charCodeAt(0));
      const image = await createImageBitmap(new Blob([bytes]));
      const pen = new OffscreenCanvas(image.width, image.height).getContext('2d');
      pen.drawImage(image, 0, 0);
      const { data: px } = pen.getImageData(0, 0, image.width, image.height);
      return px.reduce((most, v, i) => (i % 4 === 3 ? most : Math.max(most, v)), 0);
    }, png);
    const brightest = async () => peak(`data:,${(await page.screenshot({ timeout: 150000 })).toString('base64')}`);
    const until = async (probe, good, seconds = 280) => { // there are four pages at once
      let value;
      for (const end = Date.now() + seconds * 1000; Date.now() < end;) {
        if (good(value = await probe())) break;
        await page.waitForTimeout(150);
      }
      return value;
    };
    return { page, peak, loudest, brightest, until };
  }

  // Before the first step: words, pointer and thumb-stick are all on screen, and birds, grass and a wreck in sight.
  // Then you walk off, at night, when there are stars, a moon, a lamp and things that glow.
  async function greeting() {
    const { page, peak, loudest, brightest, until } = await open();
    await page.evaluate(async () => {
      const { hud } = await import('/src/hud.js');
      hud.point({ x: 60, y: 60 });
      hud.hold({ x0: 80, y0: 140, x: 100, y: 120 });
    });
    let light = await until(brightest, (v) => v > 200);
    check('greeting: with ψ there is light', light > 200, `brightest pixel ${light}/255`);
    check('the tab title is spelled by waves', await page.title() === 'standing wave', await page.title());
    const icon = await peak(await page.getAttribute('link[rel=icon]', 'href', { timeout: 150000 }));
    check('the tab icon is drawn by waves', icon > 200, `brightest pixel ${icon}/255`);
    await page.keyboard.down('Digit0');
    light = await until(brightest, (v) => v === 0);
    check('greeting: without ψ every pixel is black', light === 0, `brightest pixel ${light}/255`);
    const matter = await page.evaluate(() => [...document.body.querySelectorAll('*')]
      .filter((el) => !['CANVAS', 'SCRIPT'].includes(el.tagName)).map((el) => el.tagName)
      .concat([...document.body.childNodes].filter((n) => n.nodeType === 3 && n.data.trim()).map((n) => n.data)));
    check('the page is canvases and nothing else', !matter.length, matter.join(', '));

    await page.keyboard.up('Digit0');
    await page.evaluate(async (midnight) => {
      const { hud } = await import('/src/hud.js');
      hud.point(null);
      hud.hold(null);
      (await import('/src/hours.js')).hours.time = midnight;
    }, MIDNIGHT);
    await page.keyboard.down('KeyW');
    light = await until(brightest, (v) => v > 200);
    let sound = await until(loudest, (v) => v > 0.02);
    check('walking: with ψ there is light', light > 200, `brightest pixel ${light}/255`);
    check('walking: with ψ there is sound', sound > 0.02, `peak ${sound.toFixed(3)}`);
    await page.keyboard.down('Digit0');
    light = await until(brightest, (v) => v === 0);
    sound = await until(loudest, (v) => v < 1e-5);
    check('walking: without ψ every pixel is black', light === 0, `brightest pixel ${light}/255`);
    check('walking: without ψ every sample is silent', sound < 1e-5, `peak ${sound.toExponential(1)}`);
    await page.keyboard.up('Digit0');
    light = await until(brightest, (v) => v > 120); // it is night
    check('let go, and the world returns', light > 120, `brightest pixel ${light}/255`);
    await page.close();
  }

  // At noon, stand where the coil hangs over something, dig it up, hold it and rub off its crust. At dusk, unroll the
  // cloth with everything you kept, and pick something up from it.
  async function digging() {
    const { around, TRASH } = await import('../src/buried.js');
    const thing = around({ x: -16, z: 340 }, 90).filter((one) => one.lump && one.kind !== TRASH && around(one).length === 1).sort((a, b) => a.deep - b.deep)[1]; // (at the first a press is for something else that lies in sight)
    const kept = ['coin', 'gold ring', 'pocket watch', 'toy car', 'iron meteorite'].map((name, n) => [name, `${n},9`]);
    const before = Object.fromEntries(kept.map(([name]) => [name, 1]));
    const { page, loudest, brightest, until } = await open({ dug: kept.map(([, cell]) => cell), found: before, kept, at: { x: thing.x, z: thing.z + 2.1, yaw: 0 }, time: NOON });
    await until(brightest, (v) => v > 200);
    const state = () => page.evaluate(async () => ({ rubs: (await import('/src/hud.js')).hud.rubs, time: (await import('/src/hours.js')).hours.time }));
    /** Presses, and lets some seconds go by there, or fewer if there is something to rub. */
    const press = async (seconds) => {
      await page.keyboard.press('KeyE');
      const { time } = await state();
      return (await until(state, (now) => now.rubs || now.time > time + seconds)).rubs;
    };
    await press(0.7);              // this one only starts the walk
    const lump = await until(() => press(7), Boolean); // (it takes 3.2 s to come up, and another press in the meantime would knock the crust off)
    const words = (some) => until(() => page.evaluate(async () => (await import('/src/hud.js')).hud.quiet), (quiet) => quiet !== some);
    check('something comes up in a crust, and nobody says what it might be', Boolean(lump) && await words(false) === true);
    await page.keyboard.down('Digit0');
    let light = await until(brightest, (v) => v === 0), sound = await until(loudest, (v) => v < 1e-5);
    check('find in hand: without ψ every pixel is black', light === 0, `brightest pixel ${light}/255`);
    check('find in hand: without ψ every sample is silent', sound < 1e-5, `peak ${sound.toExponential(1)}`);

    await page.keyboard.up('Digit0');
    let strokes = 0;
    const up = await until(async () => {
      const { x, y, r } = lump, side = strokes % 2 ? 1 : -1, high = 0.6 * Math.sin(1.9 * strokes++);
      await page.mouse.move(x - 0.7 * side * r, y + high * r);
      await page.mouse.move(x + 0.7 * side * r, y + high * r, { steps: 5 });
      const { found } = await page.evaluate(() => JSON.parse(localStorage.getItem('standing-wave')));
      return Object.keys(found).find((name) => found[name] > (before[name] ?? 0));
    }, Boolean);
    check('rub it bare, and it is what the coil sang of', up === thing.name, `${up}, expected ${thing.name}`);
    await page.evaluate(async (dusk) => { (await import('/src/hours.js')).hours.time = dusk; }, DUSK);
    await page.keyboard.press('KeyF');
    check('the find is put away', await words(false) === true);
    check('the cloth is unrolled, and says what is on it', await words(true) === false);
    await page.keyboard.press('KeyE');
    await page.keyboard.down('Digit0');
    light = await until(brightest, (v) => v === 0);
    sound = await until(loudest, (v) => v < 1e-5);
    check('finds on the cloth: without ψ every pixel is black', light === 0, `brightest pixel ${light}/255`);
    check('finds on the cloth: without ψ every sample is silent', sound < 1e-5, `peak ${sound.toExponential(1)}`);
    await page.keyboard.up('Digit0');
    await page.keyboard.press('KeyF');
    check('and rolled up again', await words(false) === true);
    await page.close();
  }

  // At night, beside a fire, with a lighthouse or a buoy not far away, and a dog that comes when you whistle.
  async function visiting() {
    const { placesNear } = await import('../src/places.js');
    const fire = placesNear(-16.8, 348, 3000).find(({ kind, x, z }) => kind === 'fire' && placesNear(x, z, 320).some((other) => other.kind === 'lighthouse'));
    const { page, loudest, brightest, until } = await open({ at: { x: fire.x + 3, z: fire.z + 3, yaw: Math.PI / 4 }, time: MIDNIGHT, dug: ['0,0'], found: { whistle: 1 }, kept: [['whistle', '3,4']], dog: { trust: 1, met: 1, fetched: 0 } }, 'dog');
    await until(brightest, (v) => v > 200);
    await page.keyboard.press('KeyW');
    const been = await until(() => page.evaluate(async () => (await import('/src/buried.js')).pouch.places.map(([, kind]) => kind).join()), Boolean);
    check('whoever comes to a place is told what it is', been === 'fire', been);
    const sound = await until(loudest, (v) => v > 0.02);
    check('beside a fire: with ψ there is sound', sound > 0.02, `peak ${sound.toFixed(3)}`);
    await page.keyboard.press('KeyB');
    const far = await until(() => page.evaluate(() => (globalThis.dog?.here ? Math.hypot(dog.x - you.x, dog.z - you.z) : 99)), (v) => v < 2.6, 240); // it has a long way
    check('whistle, and there is a dog', far < 2.6, `${far.toFixed(1)} m from you`);
    await page.keyboard.down('Digit0');
    const light = await until(brightest, (v) => v === 0), hush = await until(loudest, (v) => v < 1e-5);
    check('beside a fire: without ψ every pixel is black', light === 0, `brightest pixel ${light}/255`);
    check('beside a fire: without ψ every sample is silent', hush < 1e-5, `peak ${hush.toExponential(1)}`);
    await page.close();
  }

  // In weather that is made to last.
  async function weathering(where, at, time, there, sand = null) {
    const { page, loudest, brightest, until } = await open({ dug: [], found: {}, kept: [], at, time }, 'seals', sand);
    const still = () => page.evaluate(async (time) => { const { hours } = await import('/src/hours.js'); hours.time = time; }, time); // so that it lasts
    const holding = setInterval(() => still().catch(() => {}), 500);
    await until(brightest, (v) => v > 200);
    await page.keyboard.press('KeyW');
    const here = await until(() => page.evaluate(there), Boolean), sound = await until(loudest, (v) => v > 0.02);
    check(`${where}: with ψ there is sound`, here && sound > 0.02, `peak ${sound.toFixed(3)}`);
    await page.keyboard.down('Digit0');
    const light = await until(brightest, (v) => v === 0), hush = await until(loudest, (v) => v < 1e-5);
    check(`${where}: without ψ every pixel is black`, light === 0, `brightest pixel ${light}/255`);
    check(`${where}: without ψ every sample is silent`, hush < 1e-5, `peak ${hush.toExponential(1)}`);
    clearInterval(holding);
    await page.close();
  }

  // Up to the knees in the sea, among fish, while the sun still shines and there is a rainbow already.
  async function shower() {
    const { forecast } = await import('../src/weather.js'), EVENING = 1083;
    const time = Array.from({ length: 400 }, (_, s) => EVENING + s).find((s) => { const { rain, gloom, beyond } = forecast(s); return beyond === 1 && gloom < 0.7 && rain > 0.4; });
    await weathering('in a shower', { x: 28, z: 293, yaw: 3.4 }, time, async () => (await import('/src/weather.js')).weather.rain > 0.3);
  }
  // By the water, where you sit and let wet sand drip on a castle that you began on another visit.
  async function building() {
    const { slide } = await import('../src/places.js'), { land } = await import('../src/world.js'), { pack, Towers } = await import('../src/towers.js');
    const { x, z } = slide([-16.8, 340], 0.33, [0.005, 0.5], 40), [, gx, gz] = land.survey(x, z), yaw = Math.atan2(gx, gz), towers = new Towers();
    for (let n = 0; n < 900; n++) towers.drop(0.2 * Math.cos(n % 3 * 2.1), 0.2 * Math.sin(n % 3 * 2.1), 0.013);
    await weathering('at a castle of wet sand', { x, z, yaw }, NOON, async () => {
      const [{ hud }, { shared }] = await Promise.all(['hud', 'world'].map((name) => import(`/src/${name}.js`))), now = shared.uTime.value;
      const finger = (...types) => { for (const type of types) dispatchEvent(new PointerEvent(type, { pointerType: 'touch', pointerId: 7, clientX: innerWidth / 2, clientY: 0.7 * innerHeight })); };
      if (!globalThis.you) return false;
      if (!hud.seated) { // (another press too soon, and you stand up again)
        globalThis.down = undefined;
        if (!(now < globalThis.sat + 3)) { globalThis.sat = now; for (const type of ['keydown', 'keyup']) dispatchEvent(new KeyboardEvent(type, { code: 'KeyC' })); }
      }
      else if (!hud.writes) { // once you sit
        you.pitch = -0.45; // and look at the sand before you
        if (now > (globalThis.down ??= now) + 2) { finger('pointerdown', 'pointerup'); globalThis.down = now; }
      }
      else if (hud.writes && !globalThis.drips) { finger('pointerdown'); globalThis.drips = performance.now(); }
      return globalThis.drips && performance.now() > drips + 4000;
    }, { all: [{ x: x - Math.sin(yaw), z: z - Math.cos(yaw), sand: pack(towers), late: 0 }], high: towers.most });
  }
  // On a dune over the first morning's mist, with the sun at your back.
  const morning = () => weathering('in the mist', { x: 4, z: 384, yaw: 0 }, 1900, async () => (await import('/src/hours.js')).hours.mist > 0.9);

  // On the open coast, while a great wave falls over before you.
  const breaking = () => weathering('among breakers', { x: 940, z: 129.5, yaw: -0.69 }, NOON, async () => {
    const { water } = await import('/src/water.js');
    return [6, 9, 12, 15].some((far) => water.at(0.64 * far, -0.77 * far)[2] > 0.6);
  });

  // On black sand, while the storm that left it draws off with a last lightning, over and over.
  async function storm() {
    const { lightnings, squalls } = await import('../src/squall.js'), { streaksOf } = await import('../src/dregs.js'), [passes] = squalls(1083, 2000);
    const last = lightnings(passes).at(-1), [{ points }] = streaksOf(passes.n, -16.8, 348, 150), [x, z] = points[points.length >> 1];
    await weathering('in a thunderstorm, on black sand', { x, z, yaw: -(Math.atan2(last.z, last.x) + Math.PI / 2) }, last.time - 0.2, async () => {
      const { squall } = await import('/src/squall.js'), { dark } = await import('/src/dregs.js'), { pouch: { at } } = await import('/src/buried.js');
      return squall.flash?.since < 1 && dark(at.x, at.z) > 0.5;
    });
  }

  // Seals, by night. They see you come, and are off.
  async function herd() {
    const { banksNear } = await import('../src/banks.js'), [bank] = banksNear(-16.8, 348, 300), up = bank.way + Math.PI;
    const at = { x: bank.x + 9 * Math.cos(up), z: bank.z + 9 * Math.sin(up), yaw: Math.atan2(Math.cos(up), Math.sin(up)) };
    await weathering('among seals', at, MIDNIGHT, () => globalThis.seals?.near?.away < 40);
  }

  // By night, up there where the kite is whose string you hold: you see yourself, with your lamp, and the ship under the sand.
  async function aloft() {
    const { kitesNear } = await import('../src/pegs.js'), [{ x, z }] = kitesNear(-16.8, 348, 100);
    await weathering('up at the kite', { x: x - 0.7, z: z - 0.6, yaw: Math.atan2(-0.7, -0.6) }, MIDNIGHT, async () => {
      const { hud } = await import('/src/hud.js'), { shared } = await import('/src/world.js'), { pouch } = await import('/src/buried.js');
      if (hud.flies < 2) for (const type of ['keydown', 'keyup']) dispatchEvent(new KeyboardEvent(type, { code: 'KeyK' })); // take it, then look down from it
      return shared.uEye.value[1] > 18 && pouch.marks.size > 0;
    });
  }

  // From one land to the next, at noon, first with ψ and then without. In the last of them you unfold the map, and open your notebook.
  async function travelling() {
    const { landOf } = await import('../src/isle.js'), { placesNear } = await import('../src/places.js');
    const { page, loudest, brightest, until } = await open({ dug: [], found: { 'old key': 1 }, kept: [['old key', '3,4']], at: { x: -85, z: 470, yaw: 0 }, time: NOON, notes: { gull: [1, 1, 'in the evening', 'shore', 3] } }, 'dog');
    const [door, mill, stones] = ['door', 'mill', 'stones'].map((kind) => placesNear(-85, 1200, 3000).find((one) => one.kind === kind)), beside = ({ x, z }) => [x - 7, z];
    const stops = { shore: [-85, 470], black: [-1000, 420], dunes: beside(door), heath: beside(stones), wood: [-60, 1330], salt: [987, 881], marsh: [-1610, 1953], shallows: [963, 1800], meadow: beside(mill) };
    for (const [land, [x, z]] of Object.entries(stops)) if (landOf(x, z) !== land) check(`${x} ${z} is in the land it should be`, false, `${landOf(x, z)}, not ${land}`);
    await until(brightest, (v) => v > 200);
    await page.keyboard.press('KeyW');
    await page.waitForFunction(() => globalThis.you, null, { timeout: 120000 });
    const go = ([x, z]) => page.evaluate(async ([x, z, time]) => {
      const { shared: { uTime } } = await import('/src/world.js');
      Object.assign(you, { x, z, yaw: Math.PI });
      (await import('/src/hours.js')).hours.time = time;
      for (const from = uTime.value; uTime.value < from + 1.5;) await new Promise((resolve) => setTimeout(resolve, 50));
    }, [x, z, NOON]);
    const dim = [], lit = [], loud = [];
    for (const [land, at] of Object.entries(stops)) { await go(at); if (await brightest() < 120) dim.push(land); }
    check('in each of the nine lands there is light', !dim.length, dim.join(', '));
    await page.keyboard.press('Tab');
    await page.waitForFunction(async () => (await import('/src/hud.js')).hud.charts, null, { timeout: 60000 });
    await page.waitForTimeout(6000);
    await page.keyboard.down('Digit0');
    let light = await until(brightest, (v) => v === 0);
    check('the map: without ψ every pixel is black', light === 0, `brightest pixel ${light}/255`);
    await page.keyboard.press('Tab');
    for (const [land, at] of Object.entries(stops)) { await go(at); if (await brightest()) lit.push(land); if (await loudest() > 1e-5) loud.push(land); }
    check('and without ψ all nine are black, and silent', !lit.length && !loud.length, `${lit.join(', ')} ${loud.join(', ')}`.trim());
    await page.keyboard.press('KeyJ');
    await page.waitForFunction(async () => (await import('/src/hud.js')).hud.reads, null, { timeout: 60000 });
    await page.waitForTimeout(3000);
    light = await until(brightest, (v) => v === 0);
    await page.keyboard.up('Digit0');
    const back = await until(brightest, (v) => v > 200);
    check('the notebook: without ψ every pixel is black, and with it there is light', light === 0 && back > 200, `${light}/255, ${back}/255`);
    await page.close();
  }

  const scenes = [travelling, digging, aloft, greeting, visiting, building, shower, storm, morning, breaking, herd].filter(({ name }) => !process.argv[2] || process.argv.includes(name)); // four at a time: all at once they keep each other waiting
  await Promise.all([0, 1, 2, 3].map(async () => { for (let scene; (scene = scenes.shift());) await scene(); }));
  const foreign = requests.filter((r) => !/^data:/.test(r) && !(r === url || /\/(src|vendor)\/[\w.]+\.js$/.test(r)));
  check('only code was loaded', !foreign.length, foreign.join(', ') || `${requests.length} requests`);
  check('no errors', !errors.length, errors.join(' | '));

  await browser.close();
  server.close();
  process.exit(results.every(Boolean) ? 0 : 1);
})();
