// The notebook: whether it is drawn in what you see and hear, and only in that; whether all of it can be read in windows of any shape; and whether
// fingers, wheel and keys turn its pages.
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

let failed = 0;
const check = (name, ok, detail = '') => {
  failed += !ok;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail && ` (${detail})`}`);
};
const read = (file) => readFileSync(join(__dirname, '../src', file), 'utf8');
const PAGE = '<meta name="viewport" content="width=device-width, initial-scale=1"><style>html, body { margin: 0; height: 100%; background: #000; overflow: hidden } canvas { position: fixed; left: 0; top: 0 }</style><script type="importmap">{ "imports": { "three": "./vendor/three.module.min.js" } }</script><body>';

(async () => {
  const { serve } = await import('../tools/serve.mjs');
  const { server, url } = await serve(), browser = await chromium.launch(), errors = [];
  /** An empty page beside the game, on which its modules can be tried; it remembers what was written where. */
  async function open(width = 400, height = 300, touch = false) {
    const page = await (await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch })).newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/notes.html', (route) => route.fulfill({ contentType: 'text/html', body: PAGE }));
    await page.route('**/src/letters.js', (route) => route.fulfill({ contentType: 'text/javascript', body: read('letters.js').replace(/export function trace\(pen, text, x, y, size.*\{/, '$& (globalThis.traced ??= []).push({ pen, text, x, y, size, wide: width(text) * size, room: [pen.canvas.width, pen.canvas.height].map((v) => v / pen.getTransform().a) });') }));
    await page.goto(`${url}notes.html`);
    return page;
  }

  /** What is in it. */
  async function contents() {
    const page = await open();
    const { lost, twice, alone, foreign, long, kinds, songs, without } = await page.evaluate(async () => {
      const { NOTES, PAGES } = await import('/src/notes.js'), { GLYPHS } = await import('/src/spectra.js'), { drawing, tune } = await import('/src/sketch.js'), { LIVES } = await import('/src/pools.js'), { SONGS } = await import('/src/songs.js'), { KINDS: BUTTERFLIES } = await import('/src/insects.js'), all = PAGES.flatMap(([, some]) => some);
      const texts = [...Object.values(NOTES).flat(), ...PAGES.flatMap(([title, , how]) => [title, how ?? ''])], alone = [];
      for (const who of all) { const { parts, long } = drawing(who); if (!parts.length || !(long > 0.05 && long < 60)) alone.push(who); }
      return {
        lost: Object.keys(NOTES).filter((who) => !all.includes(who)).concat(all.filter((who) => !NOTES[who])), twice: all.filter((who, n) => all.indexOf(who) !== n), alone, kinds: all.length,
        foreign: texts.filter((text) => [...text].some((letter) => letter !== ' ' && !GLYPHS[letter])), long: PAGES.filter(([, some]) => some.length > 6).length, songs: all.filter((who) => tune(who)).length,
        without: [...Object.keys(LIVES), ...BUTTERFLIES.map(({ name }) => name.replace(/^an? /, '')), ...Object.keys(SONGS).filter((who) => !['gaggle', 'wings', 'roe', 'hooves', 'thump'].includes(who))].filter((who) => !NOTES[who]), // (what deer, rabbits and a flock do is no song)
      };
    });
    check('everybody has a place on one page, and a drawing', !lost.length && !twice.length && !alone.length && !long && kinds > 60, [...lost, ...twice, ...alone].join() || `${kinds} of them, ${songs} only to be heard`);
    check('so has everybody who lives in a pool, flies in a meadow or sings', !without.length, without.join());
    check('and there are waves for every letter', !foreign.length, foreign.join(', '));
  }

  /** Whom you notice, and how well you know them then. `scene`: whoever is there; places are offsets from you, on a floor that is flat but for a dune. */
  async function eyes() {
    const page = await open();
    await page.route('**/src/world.js', (route) => route.fulfill({ contentType: 'text/javascript', body: `${read('world.js')}\nconst real = land.at; land.at = (x, z) => (globalThis.dune && Math.abs(z + 6) < 1 ? [9, 0, 0] : [0, 0, 0]);` }));
    await page.route('**/src/glance.js', (route) => route.fulfill({ contentType: 'text/javascript', body: `${read('glance.js').replace('export function heavens', 'function sky')}\nexport const heavens = (...all) => ({ ...sky(...all), ...globalThis.above });` }));
    const known = await page.evaluate(async () => {
      const { PerspectiveCamera } = await import('three'), { pouch } = await import('/src/buried.js'), { makeNotice } = await import('/src/notice.js'), { shared } = await import('/src/world.js'), { hours } = await import('/src/hours.js'), { score } = await import('/src/songs.js');
      const camera = new PerspectiveCamera(70, 1.6, 0.05, 2000), you = { x: -16.8, z: 348, yaw: 0, pitch: 0, eye: 1.7, awash: 0, pace: 0 };
      camera.position.set(0, 1.7, 0);
      camera.updateMatrixWorld(true);
      const none = { you, camera, gulls: [], flock: [], crabs: null, seals: [], fish: null, dog: null, pools: { folk: [] }, waders: [], grazers: [], insects: [], blooms: [], doors: [], glows: [], lights: false }, out = {};
      Object.defineProperty(hours, 'night', { get: () => 0 });
      let t = 10;
      /** Looks about for some seconds, and tells how well you know somebody, and whom you have drawn on the way. */
      const watch = (name, some, seconds, { calls = () => [], may = true, fresh = true } = {}) => {
        if (fresh) pouch.notes = {};
        const notice = globalThis.eyes_ = fresh || !globalThis.eyes_ ? makeNotice(camera) : globalThis.eyes_, drawn = [];
        for (let n = 0; n < seconds * 30; n++) { t += 1 / 30; notice.step(you, { ...none, ...some }, calls(n), may, t, 1 / 30); const { now } = notice; if (now && drawn.at(-1) !== now.who) drawn.push(now.who); }
        out[name] = { known: Object.fromEntries(Object.entries(pouch.notes).map(([who, [much, , , , near]]) => [who, [much, near]])), drawn, notes: pouch.notes };
      };
      const gull = (z) => ({ gulls: [{ x: 0.3, y: 1.5, z }] });
      watch('close', gull(-3), 14);
      watch('briefly', gull(-3), 3);
      watch('far', gull(-25), 14);
      watch('very far', gull(-90), 14);
      watch('behind you', gull(3), 14);
      globalThis.dune = true;
      watch('behind a dune', gull(-12), 14);
      globalThis.dune = false;
      watch('busy', gull(-3), 14, { may: false });
      watch('two of them', { ...gull(-3.5), dog: { x: -1.4, y: 1.3, z: -3 } }, 30);
      watch('flowers first', { blooms: [{ kind: 'sweet', x: you.x + 0.4, z: you.z - 1.6, h: 0.9, has: 0.7 }] }, 3);
      watch('then somebody comes', { blooms: [{ kind: 'sweet', x: you.x + 0.4, z: you.z - 1.6, h: 0.9, has: 0.7 }], grazers: [{ kind: 'deer', dx: 1, y: 1.2, dz: -40, size: 1, horns: 0, spots: 0 }] }, 6, { fresh: false });
      watch('begun', gull(-3), 2);
      globalThis.above = { 'green flash': 1 };
      watch('then a flash', gull(-3), 2.2, { fresh: false });
      globalThis.above = null;
      watch('and it is over', gull(-3), 14, { fresh: false });
      watch('first from afar', gull(-14), 12);
      watch('and then closer', gull(-3), 12, { fresh: false });
      const song = score('cuckoo', 0.37), sings = (away, every = 1e9) => (n) => (n % every === 0 ? [{ kind: 'cuckoo', away, song }] : []);
      watch('one song', {}, song.lasts + 1, { calls: sings(30) });
      watch('four songs', {}, 4 * song.lasts + 4, { calls: sings(30, Math.ceil((song.lasts + 0.9) * 30)) });
      watch('a song from afar', {}, 6 * song.lasts + 4, { calls: sings(700, Math.ceil((song.lasts + 0.9) * 30)) });
      watch('somebody unknown sings', {}, 5, { calls: () => [{ kind: 'gaggle', away: 5, song }] });
      watch('a heron calls', {}, 5, { calls: () => [{ kind: 'heron', away: 5, song }] });
      return out;
    });
    const much = (name, who = 'gull') => known[name].known[who]?.[0] ?? 0, tell = (...names) => names.map((name) => `${name} ${much(name).toFixed(2)}`).join(', ');
    check('whoever stands before you for a while you know all about', much('close') > 0.999 && known.close.known.gull[1] < 3.2, tell('close'));
    check('and after a short look not yet', much('briefly') > 0.2 && much('briefly') < 0.35, tell('briefly'));
    check('from afar you see less of them, and from very far nothing', much('far') > 0.15 && much('far') < 0.6 && !much('very far'), tell('far', 'very far'));
    check('nobody is seen behind you, behind a dune, or while you are busy', !much('behind you') && !much('behind a dune') && !much('busy'));
    check('of two you draw one after the other', known['two of them'].drawn.length === 2 && much('two of them') > 0.9 && much('two of them', 'dog') > 0.9, `${known['two of them'].drawn.join()}: ${much('two of them').toFixed(2)}, ${much('two of them', 'dog').toFixed(2)}`);
    check('flowers can wait', known['flowers first'].drawn.join() === 'poppy' && known['then somebody comes'].drawn.includes('deer') && much('then somebody comes', 'deer') > 0.2 && much('then somebody comes', 'poppy') < 0.99, `${known['then somebody comes'].drawn.join()}: ${much('then somebody comes', 'deer').toFixed(2)}`);
    check('what is over in a moment comes first', known['then a flash'].drawn.indexOf('green flash') < 2 && known['then a flash'].drawn.length < 4 && much('then a flash', 'green flash') === 1 && much('and it is over') > 0.999, `${known['then a flash'].drawn.join()}: ${much('then a flash', 'green flash').toFixed(2)}`);
    check('whoever comes closer learns more', much('first from afar') < 0.8 && much('and then closer') > 0.999, tell('first from afar', 'and then closer'));
    const [one, four, afar] = ['one song', 'four songs', 'a song from afar'].map((name) => much(name, 'cuckoo'));
    check('a song you know better each time that you hear it', one > 0.15 && one < 0.5 && four > 0.85 && afar < 0.35, `once ${one.toFixed(2)}, four times ${four.toFixed(2)}, from afar ${afar.toFixed(2)}`);
    check('and nobody is in it who has no page, nor a bird that you have heard but not seen', !Object.keys(known['somebody unknown sings'].known).length && !Object.keys(known['a heron calls'].known).length);
    const [, day, when, land] = known.close.notes.gull;
    check('it is written down when that was, and where', day >= 1 && /^(in|at|by|under) /.test(when) && land === 'shore', `day ${day}, ${when}, ${land}`);
  }

  /** The book by itself, with somebody drawn in it, or everybody. */
  async function lay(page, much) {
    await page.evaluate(async (much) => {
      const { pouch } = await import('/src/buried.js'), { NOTES } = await import('/src/notes.js'), { hours } = await import('/src/hours.js'), { hud } = await import('/src/hud.js'), { makeBook } = await import('/src/book.js');
      Object.keys(NOTES).forEach((who, n) => { if (much === 1 || n % 3 === 0) pouch.notes[who] = [much, 12, 'in a thunderstorm', ['shore', 'meadow', 'wood', 'black'][n % 4], 123]; });
      pouch.opened = 1;
      Object.defineProperty(hours, 'night', { get: () => 0 });
      const { createElement } = document, made = globalThis.made = [];
      document.createElement = (...all) => { const one = createElement.apply(document, all); if (all[0] === 'canvas') made.push(one); return one; };
      const heard = [], sound = { leaf() {}, sing: (song) => heard.push(song) }, notice = { now: null, last: null }, book = makeBook(hud, () => sound, notice), still = { dx: 0, dy: 0, by: 1, x: 0, y: 0, locked: false, down: false };
      document.body.append(...book.canvases);
      /** So many seconds go by, in steps of 1/60, while fingers do that. */
      const pass = (seconds, leaf = {}, { page = 0, walks = false } = {}) => { for (let n = 0; n < Math.max(1, Math.round(60 * seconds)); n++) book.step({ x: 0, z: 0 }, { ...still, ...leaf }, n ? 0 : page, walks, 1 / 60); };
      const at = (x, y) => ({ x: 2 * x / innerWidth - 1, y: 1 - 2 * y / innerHeight }), pages = () => book.shows.pages.join();
      Object.assign(globalThis, { book, pass, at, pages, heard, hud, pouch, NOTES, notice, ring: null });
      const { point } = hud;
      hud.point = (where) => { globalThis.ring = where; point(where); };
      book.toggle({ x: 0, z: 0 });
      pass(1.5);
    }, much);
  }

  /** Whether everything on its pages can be read. */
  async function pages() {
    const wrong = [], sizes = [];
    let lines = 0;
    await Promise.all([[320, 480, true], [360, 640, true], [411, 757, true], [412, 915, true], [640, 360, true], [757, 411, true], [820, 1180, true], [640, 440, false], [1280, 720, false], [1920, 1080, false]].map(async ([width, height, touch]) => {
      for (const much of [1, 0.55]) {
        const page = await open(width, height, touch);
        await lay(page, much);
        const { bad, many, size } = await page.evaluate(async () => {
          const bad = [], size = new Set();
          let many = 0;
          /** What was written on the sheets since the last time: every line in its sheet, and none on another. */
          const read = (where) => {
            const sheets = new Map();
            for (const { pen, ...line } of traced.splice(0)) { const lines = sheets.get(pen) ?? []; if (!lines.some(({ text, x, y }) => text === line.text && Math.abs(x - line.x) + Math.abs(y - line.y) < 3)) lines.push(line); sheets.set(pen, lines); }
            for (const [{ canvas }, lines] of sheets) {
              if (canvas.isConnected) continue; // (it is written there again and again)
              const [w, h] = lines[0].room, box = ({ x, y, size, wide }) => [x, y - 1.55 * size, x + wide, y + 0.6 * size];
              lines.forEach((one, n) => {
                const [x0, y0, x1, y1] = box(one);
                many++;
                size.add(one.size.toFixed(1));
                if (x0 < 3 || x1 > w - 2 || y0 < 3 || y1 > h - 1) bad.push(`${where}: "${one.text}" over the edge`);
                for (const other of lines.slice(n + 1)) { const [a0, b0, a1, b1] = box(other); if (x0 < a1 + 2 && a0 < x1 + 2 && y0 < b1 && b0 < y1) bad.push(`${where}: "${one.text}" on "${other.text}"`); }
              });
            }
          };
          const { end, box: [left, top, wide, high] } = book.shows;
          if (left < 0 || top < 0 || left + wide > innerWidth || top + high > innerHeight) bad.push('it does not fit');
          for (let n = 0; n < end; n++) pass(1.2, {}, { page: 1 });
          if (!book.settled) bad.push('it does not come to rest');
          read('its pages');
          for (const who of Object.keys(pouch.notes).slice(0, 80)) { // and everybody alone
            const { knots: [x, y, w], pages: [now], pages: both } = book.shows, all = Object.keys(NOTES);
            for (let n = 0; n <= end && !book.shows.all.some((one) => one.who === who); n++) { book.press(at(x + w * n / end, y)); pass(1.6); }
            const one = book.shows.all.find((some) => some.who === who);
            book.press(at(one.x, one.y));
            pass(0.05);
            if (book.shows.large?.who !== who) bad.push(`a tap does not show ${who}`);
            read(who);
            book.press(at(one.x, one.y));
            pass(0.05);
          }
          return { bad: [...new Set(bad)], many, size: [...size] };
        });
        wrong.push(...bad.map((what) => `${width}×${height}: ${what}`));
        sizes.push(...size.map((one) => +one));
        if (size.length !== 2) wrong.push(`${width}×${height}: letters of ${size.length} sizes`);
        lines += many;
        await page.context().close();
      }
    }));
    check('every line can be read in windows of any shape, in letters of two sizes', !wrong.length && Math.min(...sizes) >= 6.5, wrong.slice(0, 6).join(' | ') || `${lines} lines, the smallest letters ${Math.min(...sizes)} px`);
  }

  /** Whether it does what fingers want. */
  async function fingers() {
    const page = await open(411, 757, true);
    await lay(page, 1);
    const is = await page.evaluate(() => {
      const is = {}, { box: [left, top, wide, high], knots: [kx, ky, kw], end } = book.shows, tap = (x, y, after = 1.5) => { pass(0.1, { down: true }); book.press(at(x, y)); pass(after); }; // (a finger is there for a tenth of a second)
      is.first = pages();
      pass(0.3, { down: true, dx: -0.6 * wide / 18 });
      const between = book.settled;
      pass(1.5);
      is.dragged = [between, pages()];
      pass(0.2, { down: true, dx: -0.15 * wide / 12 }); pass(0.4, { down: true }); pass(1.5);
      is.back = pages();
      pass(0.05, { down: true, dx: -0.13 * wide / 3 }); pass(1.5);
      is.flicked = pages();
      pass(0.02, { by: 0.8 }); pass(1.5);
      is.wheel = pages();
      pass(0.02, {}, { page: -1 }); pass(1.5);
      is.key = pages();
      tap(kx + kw * 9 / end, ky, 2.5);
      is.string = pages();
      tap(left + wide - 8, top + high / 2);
      is.edge = pages();
      pass(2, { down: true, dx: 40 }); pass(1);
      is.start = pages();
      // a mouse that is caught, or a stick: a ring goes where they push it, a press counts there, and with their button held down they drag
      const push = (x, y) => { const ring = globalThis.ring ?? { x: innerWidth / 2, y: innerHeight / 2 }; pass(0.01, { locked: true, dx: x - ring.x, dy: y - ring.y }); }, click = () => { pass(0.1, { down: true }); book.press({ x: 0, y: 0 }); pass(1.5); };
      push(kx + kw / end, ky); click();
      const there = pages(), seal = book.shows.all.find(({ who }) => who === 'seal');
      push(seal.x, seal.y); click(); pass(2);
      const { who, much } = book.shows.large;
      pass(0.5, { locked: true, down: true, dx: -0.4 * wide / 30 });
      is.caught = [there, who, much, book.shows.large.much, Math.hypot(ring.x - seal.x, ring.y - seal.y) < 1];
      click();
      pass(0.3, { locked: true, down: true, dx: -0.6 * wide / 18 }); pass(1.5, { locked: true, dx: 0.1 });  // (it goes on after it has let go)
      is.caught.push(pages(), book.settled);
      book.toggle(); pass(1); book.toggle(); pass(1.5); // (now there is no ring any more)
      pass(2, { down: true, dx: 40 }); pass(1);
      tap(kx + kw / end, ky);

      const dog = book.shows.all.find(({ who }) => who === 'dog');
      tap(dog.x, dog.y, 0.4);
      const grows = [book.shows.large?.much];
      pass(1); grows.push(book.shows.large.much);
      pass(3); grows.push(book.shows.large.much);
      is.alone = [book.shows.large.who, grows];
      pass(0.5, { down: true, dx: -0.4 * wide / 30 });
      is.less = book.shows.large.much;
      pass(0.02, {}, { page: 1 }); pass(1);
      is.next = book.shows.large.who;
      tap(dog.x, dog.y);
      is.again = [book.shows.large, pages()];
      tap(kx + kw * 7 / end, ky, 2.5);
      const owl = book.shows.all.find(({ who }) => who === 'owl');
      tap(owl.x, owl.y);
      is.heard = heard.map(({ kind, song: { lasts, pitch, level } }) => [kind, lasts, pitch.length === level.length, level[0], level.at(-1)]);
      tap(owl.x, owl.y);

      pass(0.02, {}, { walks: true }); pass(1);
      is.walked = [book.open, book.busy, hud.reads];
      book.toggle(); pass(1);
      is.reopened = [book.open, pages()];
      tap(left + wide / 2, Math.max(4, top - 25));
      is.beside = book.open;

      notice.last = 'heron';      // somebody new, in the meantime
      pass(0.1); book.toggle(); pass(1.5);
      is.newest = book.shows.all.some(({ who }) => who === 'heron');
      book.toggle(); pass(1);
      is.gone = book.canvases.filter((one) => getComputedStyle(one).display !== 'none').length;
      is.kept = made.reduce((sum, one) => sum + one.width * one.height, 0);
      return is;
    });
    check('a finger turns a page', is.first === '0' && !is.dragged[0] && is.dragged[1] === '1', `${is.first} → ${is.dragged[1]}`);
    check('that falls back if it is let go too soon, and turns if it is thrown', is.back === '1' && is.flicked === '2', `${is.back}, ${is.flicked}`);
    check('a mouse that is caught pushes a ring about, presses there and drags', is.caught[0] === '1' && is.caught[1] === 'seal' && is.caught[2] === 1 && is.caught[3] > 0.3 && is.caught[3] < 0.7 && is.caught[4] && is.caught[5] === '2' && is.caught[6], is.caught.join());
    check('a wheel and keys turn it, too', is.wheel === '3' && is.key === '2', `${is.wheel}, ${is.key}`);
    check('a tap on the string goes there, and one on the edge to the next', is.string === '9' && is.edge === '10' && is.start === '0', `${is.string}, ${is.edge}, ${is.start}`);
    const [who, [a, b, c]] = is.alone;
    check('a tap on a drawing shows it alone, from its first wave to the last', who === 'dog' && a < 0.4 && b > a + 0.1 && c === 1, `${a?.toFixed(2)}, ${b?.toFixed(2)}, ${c}`);
    check('a finger takes some of them away', is.less > 0.3 && is.less < 0.7, is.less?.toFixed(2));
    check('a key goes on to the next, and a tap back to the page', is.next === 'urchin' && !is.again[0] && is.again[1] === '2', `${is.next}, ${is.again[1]}`);
    check('whom you only hear sings once more', is.heard.length === 1 && is.heard[0][0] === 'owl' && is.heard[0][1] > 1 && is.heard[0][2] && is.heard[0][3] === 0 && is.heard[0][4] === 0, is.heard.join());
    check('whoever walks on puts it away, and so does a tap beside it', !is.walked.some(Boolean) && is.reopened[0] && is.reopened[1] === '7' && !is.beside, `${is.walked}, ${is.reopened}, ${is.beside}`);
    check('it opens where somebody new has been drawn', is.newest);
    check('and leaves nothing behind, not even its memory', is.gone === 0 && is.kept < 1e5, `${is.gone} canvases, ${is.kept} pixels`);

    const bright = await page.evaluate(async () => {
      const { vacuum } = await import('/src/psi.js'), sum = () => book.canvases.filter((one) => getComputedStyle(one).display !== 'none').reduce((most, one) => one.getContext('2d').getImageData(0, 0, one.width, one.height).data.reduce((a, b) => Math.max(a, b), most), 0);
      book.toggle(); pass(1.5);
      const lit = sum();
      vacuum.amplitude = 0;
      pass(0.1);
      return [lit, sum()];
    });
    check('without ψ nothing is left of it', bright[0] === 255 && bright[1] === 0, bright.join(' → '));
  }

  /** Fingers as the browser tells of them, slow and quick ones, also such that come and go between two frames. */
  async function taps() {
    const page = await open(411, 757, true);
    await lay(page, 1);
    const is = await page.evaluate(async () => {
      const { makeInput } = await import('/src/input.js'), input = makeInput(hud, () => hud.hush()), you = { x: 0, z: 0, yaw: 0 }, { box: [left, top, wide, high], knots: [kx, ky, kw], end } = book.shows, is = {}, y = top + high / 2;
      const tell = (type, x, to) => dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: 'touch', clientX: x, clientY: to, bubbles: true }));
      /** So many frames, in the same order as in main.js. */
      const frames = (many) => { for (let n = 0; n < many; n++) { const wish = input(1 / 30); if (book.open && wish.dig) { book.press(wish.dig); wish.dig = undefined; } book.step(you, wish.leaf, wish.page, Boolean(wish.ahead || wish.aside), 1 / 30); } };
      /** One finger from here to there, by so many steps with so many frames after each. */
      const finger = (x0, y0, x1, y1, steps, each, rest = 45) => { tell('pointerdown', x0, y0); frames(each); for (let n = 1; n <= steps; n++) { tell('pointermove', x0 + (x1 - x0) * n / steps, y0 + (y1 - y0) * n / steps); frames(each); } tell('pointerup', x1, y1); frames(rest); };
      input(1 / 30); finger(5, 5, 5, 5, 0, 0, 1); // (the first press only starts the walk)
      if (!book.open) book.toggle(you);
      frames(45);
      is.start = pages();
      finger(left + 0.8 * wide, y, left + 0.2 * wide, y, 6, 1); is.swipe = pages();
      finger(left + 0.8 * wide, y, left + 0.5 * wide, y, 3, 0); is.flick = pages();     // all of it between two frames
      finger(left + 0.2 * wide, y, left + 0.8 * wide, y, 6, 0); is.back = pages();
      finger(kx + kw * 5 / end, ky, kx + kw * 5 / end, ky, 0, 3, 70); is.slow = pages(); // a tap is there for some frames
      finger(kx + kw * 2 / end, ky, kx + kw * 2 / end + 3, ky + 1, 2, 0, 70); is.shaky = pages();
      finger(left + wide - 8, y, left + wide - 10, y + 2, 2, 1); is.edge = pages();
      const one = book.shows.all[0];
      finger(one.x, one.y, one.x + 2, one.y, 1, 1, 150); is.shown = [book.shows.large?.who === one.who, book.shows.large?.much];
      finger(left + 0.7 * wide, y, left + 0.3 * wide, y, 2, 0, 5); is.less = book.shows.large?.much;
      finger(one.x, one.y, one.x + 2, one.y, 1, 0); is.shut = [book.shows.large, pages()];
      return is;
    });
    check('a finger that swipes turns a page', is.start === '0' && is.swipe === '1', `${is.start} → ${is.swipe}`);
    check('so does one that has come and gone between two frames', is.flick === '2' && is.back === '1', `${is.flick}, ${is.back}`);
    check('and no tap is undone by letting go, or by a hand that shakes', is.slow === '5' && is.shaky === '2' && is.edge === '3', `${is.slow}, ${is.shaky}, ${is.edge}`);
    check('nor one on a drawing', is.shown[0] && is.shown[1] === 1 && is.less > 0.3 && is.less < 0.7 && !is.shut[0] && is.shut[1] === '3', `${is.shown}, ${is.less?.toFixed(2)}, ${is.shut}`);
  }

  /** What you have never drawn before is drawn in the corner, in light, and nothing is said. */
  async function corner() {
    const page = await open(411, 757, true);
    await lay(page, 1);
    const [before, during, large, after] = await page.evaluate(() => {
      const [little] = book.canvases, shown = () => getComputedStyle(little).display !== 'none' && little.getContext('2d').getImageData(0, 0, little.width, little.height).data.some((v) => v > 100), out = [];
      book.toggle(); pass(1);
      out.push(shown());
      for (let n = 0; n < 60; n++) { notice.now = { who: 'heron', waves: 1.2 + n / 4, fresh: true }; pass(1 / 60); }
      const { left, top, width, height } = little.getBoundingClientRect();
      out.push(shown() && hud.jots === 1, [left, top, left + width, top + height]);
      notice.now = null;
      pass(5);
      out.push(shown() || hud.jots > 0);
      return out;
    });
    check('somebody new is drawn in the corner while you look', !before && during && !after && large[0] > 200 && large[2] <= 411 && large[3] < 320, large.map(Math.round).join());
  }

  await Promise.all([contents, eyes, pages, fingers, taps, corner].filter(({ name }) => !process.argv[2] || process.argv.includes(name)).map((part) => part()));
  check('no errors', !errors.length, [...new Set(errors)].join(' | '));
  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})();
