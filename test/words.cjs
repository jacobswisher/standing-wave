// The words: whether every line can be read on windows of any shape, clear of the next one, of the signs and of the edges;
// whether letters stand equally far apart; and whether nobody is told more than they want to hear.
const { chromium } = require('playwright');
const { readdirSync, readFileSync } = require('node:fs');
const { join } = require('node:path');

let failed = 0;
const check = (name, ok, detail = '') => {
  failed += !ok;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail && ` (${detail})`}`);
};
const read = (file) => readFileSync(join(__dirname, '../src', file), 'utf8');

const MESSAGES = {
  name: { name: 'a gold ring' },
  text: { text: 'the peg needs dry sand' },
  both: { name: 'gold ring with a stone', text: 'the stone has a chip that only its owner would know about, and you' },
  card: { text: "it can't be saved in here, but you can take a screenshot", y: 290 }, // (below a postcard)
  low: { name: 'bottle with a letter', text: 'if you read this, write to me, i have been waiting for so long that i have forgotten what i wanted to say', y: 5000 },
};

(async () => {
  const { serve } = await import('../tools/serve.mjs');
  const { server, url } = await serve(), browser = await chromium.launch(), wrong = [], left = [], small = [];
  let lines = 0;
  /** Nothing but words: a page on which they can be shown, that remembers what was written where. */
  async function open(width, height, touch) {
    const page = await (await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch })).newPage();
    page.on('pageerror', (e) => check('no errors', false, e.message));
    await page.route('**/src/main.js', (route) => route.fulfill({ contentType: 'text/javascript', body: "import { hud } from './hud.js'; globalThis.hud = hud; hud.start();" }));
    await page.route('**/src/letters.js', (route) => route.fulfill({ contentType: 'text/javascript', body: read('letters.js').replace(/export function trace\(pen, text, x, y, size.*\{/, '$& (globalThis.traced ??= []).push({ pen, text, x, y, size, wide: width(text) * size });') }));
    await page.addInitScript((kept) => localStorage.setItem('standing-wave', kept), JSON.stringify({
      dug: [], kept: [['whistle', '3,4'], ['coin', '1,1'], ['gold ring', '2,2']], at: null, places: [['a', 'wreck'], ['b', 'jetty'], ['c', 'fire']], notes: { gull: [1, 1, 'in the evening', 'shore', 3] },
      found: { 'ring pull': 12, whistle: 1, coin: 3, 'gold ring': 1, 'pocket watch': 1, 'iron meteorite': 1, 'gold ring with a stone': 1 },
    }));
    await page.goto(url);
    await page.waitForFunction(() => globalThis.hud);
    return page;
  }

  await Promise.all([[320, 480, true], [360, 640, true], [412, 915, true], [640, 360, true], [757, 411, true], [640, 440, false], [1280, 720, false]].map(async ([width, height, touch]) => {
    const page = await open(width, height, touch);
    for (const [name, message] of [['greeting', null], ...Object.entries(MESSAGES)]) {
      if (message) await page.evaluate((message) => { globalThis.traced = []; hud.say(message); }, message);
      await page.waitForTimeout(2600);
      // where every line is, px, by what the pen was told; where the ink of the signs is; and whether there is any of the words
      const { all, signs, inked } = await page.evaluate(() => {
        const sheets = [...document.querySelectorAll('canvas')].filter((one) => getComputedStyle(one).display !== 'none' && one.width > 1), sheet = sheets.find((one) => one.getBoundingClientRect().width >= innerWidth);
        const pen = sheet.getContext('2d'), { top } = sheet.getBoundingClientRect(), last = new Map();
        for (const { pen: on, text, x, y, size, wide } of traced) if (on === pen) last.set(`${text} ${Math.round(x)} ${Math.round(y)}`, { text, size, box: [x, top + y - 1.6 * size, x + wide, top + y + 0.62 * size] });
        const ink = (one) => { // the box about what has been drawn on it
          const { data } = one.getContext('2d').getImageData(0, 0, one.width, one.height), box = [Infinity, Infinity, -Infinity, -Infinity], { left, top, width } = one.getBoundingClientRect(), by = width / one.width;
          for (let y = 0; y < one.height; y++) for (let x = 0; x < one.width; x++) if (data[4 * (y * one.width + x) + 3] > 150) { box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], y); }
          return [left + box[0] * by, top + box[1] * by, left + box[2] * by, top + box[3] * by];
        };
        return { all: [...last.values()], signs: sheets.filter((one) => one !== sheet).map(ink).filter((box) => box.every(Number.isFinite)), inked: ink(sheet).every(Number.isFinite) };
      });
      const boxes = [...all.map(({ text, box }) => [text, box]), ...signs.map((box) => ['a sign', box])], hit = [];
      boxes.forEach(([one, a], n) => boxes.slice(n + 1).forEach(([other, b]) => { if (!(one === 'a sign' && other === 'a sign') && a[0] < b[2] + 3 && b[0] < a[2] + 3 && a[1] < b[3] && b[1] < a[3]) hit.push(`${one} on ${other}`); }));
      const out = all.filter(({ box: [x0, y0, x1, y1] }) => x0 < 6 || x1 > width - 6 || y0 < 2 || y1 > height - 2).map(({ text }) => `${text} beside the window`);
      const want = message ? [message.name, message.text].filter(Boolean).join(' ') : 'standing wave';
      if (hit.length || out.length || !all.map(({ text }) => text).join(' ').includes(want) || !inked) wrong.push(`${name} at ${width}×${height}: ${[...hit, ...out].join(', ') || `only ${all.map(({ text }) => text).join(' ')}`}`);
      if (all.some(({ size }) => size < 9.9)) small.push(`${name} at ${width}×${height}`);
      lines += all.length;
    }
    if (touch) { // while something lies before you there is no sign on it, but the one that puts it away
      left.push(...await page.evaluate(async () => {
        const count = () => [...document.querySelectorAll('canvas')].filter((one) => getComputedStyle(one).display !== 'none' && one.width > 1).length, soon = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))), out = [];
        hud.hush();
        for (const before of ['', 'a map', 'chart', 'a notebook', 'notes', 'pouch', 'a postcard', '']) {
          hud.before = before;
          await new Promise((done) => setTimeout(done, before ? 0 : 1500)); // (the words fade)
          await soon();
          out.push(count());
        }
        return [out.join()];
      }));
    }
    await page.context().close();
  }));
  check('lines of words touch neither each other, nor a sign, nor the edge of the window', !wrong.length, wrong.join('; ') || `${lines} lines in 7 windows`);
  check('and are large enough to read', !small.length, small.join('; '));
  check('there is no sign on a map, a notebook, a postcard or your cloth, but one that puts it away', left.length === 5 && left.every((signs) => signs === '6,0,1,0,1,1,0,6'), left.join(' / '));

  // whatever is not in the usual place for words is a sign; the words themselves have two sizes, and lines of them stand equally far apart
  const page = await open(411, 757, true);
  const seen = await page.evaluate(async (messages) => {
    const { strokes, width } = await import('/src/letters.js'), { GLYPHS } = await import('/src/spectra.js'), { STORIES } = await import('/src/trails.js'), { LIVES } = await import('/src/pools.js'), { NAMES } = await import('/src/known.js'), { KINDS } = await import('/src/strewn.js'), { PLACES } = await import('/src/places.js'), { NOTES, PAGES } = await import('/src/notes.js');
    const next = (n) => new Promise((done) => { const go = () => (n-- ? requestAnimationFrame(go) : done()); go(); }), sizes = new Set(), leaps = new Set();
    for (const message of Object.values(messages)) {
      hud.hush();
      globalThis.traced = [];
      hud.say(message);
      await next(5);
      const rows = [...new Map(traced.filter(({ text }) => `${message.name} ${message.text}`.includes(text)).map((one) => [one.text, one])).values()].sort((a, b) => a.y - b.y);
      rows.forEach(({ size, y }, n) => { sizes.add(size); if (n) leaps.add((2 * (y - rows[n - 1].y) / (size + rows[n - 1].size)).toFixed(2)); });
    }

    // How much is empty between two letters that stand beside each other: on average over the height of a small one, what is farther open than half of that counts no more.
    const said = [...Object.values(STORIES).flatMap(({ says: [text] = [''] }) => text), ...Object.values(LIVES).flatMap(({ name, feels, card: [line] }) => [name, feels, line]), ...Object.values(NAMES), ...Object.values(KINDS).flatMap(({ says = [] }) => says), ...Object.values(PLACES).flatMap(({ words }) => words), ...Object.values(NOTES).flat().filter(Boolean), ...PAGES.flatMap(([title, , how = '']) => [title, how]), ...Object.values(messages).flatMap(({ name = '', text = '' }) => [name, text])].filter((text) => typeof text === 'string');
    const pairs = new Map(), ROWS = 16, letter = (one) => /[a-z]/.test(one);
    for (const text of said) for (let n = 1; n < text.length; n++) {
      const [one, other] = [text[n - 1], text[n]], pair = other === ' ' && text[n + 1] ? text.slice(n - 1, n + 2) : one === ' ' ? '' : one + other;
      if (pair && letter(pair[0]) && letter(pair.at(-1))) pairs.set(pair, (pairs.get(pair) ?? 0) + 1);
    }
    const empty = (pair) => {
      const count = GLYPHS[pair[0]].length - 1, all = strokes(pair, 0, 1), sides = [all.slice(0, count), all.slice(count)], dense = (lines) => lines.flatMap((line) => line.slice(1).flatMap(([x, y], n) => [0, 0.25, 0.5, 0.75].map((s) => [x + s * (line[n][0] - x), y + s * (line[n][1] - y)])));
      const [left, right] = sides.map(dense), far = [Math.max(...left.map(([x]) => x)), Math.min(...right.map(([x]) => x))];
      let sum = 0;
      for (let k = 0; k < ROWS; k++) {
        const [low, high] = [k / ROWS, (k + 1) / ROWS], on = (points) => points.filter(([, y]) => y >= low && y <= high).map(([x]) => x);
        sum += Math.min(0.3, far[0] - Math.max(...on(left), -Infinity)) + Math.min(0.3, Math.min(...on(right), Infinity) - far[1]) + far[1] - far[0];
      }
      return { pair, empty: sum / ROWS, gap: far[1] - far[0] };
    };
    const spread = (values) => { const mean = values.reduce((a, b) => a + b, 0) / values.length; return [mean, Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length) / mean, Math.min(...values), Math.max(...values)]; };
    const within = [...pairs.keys()].filter((pair) => pair.length === 2).map(empty), between = [...pairs.keys()].filter((pair) => pair.length === 3).map(empty);
    const strange = [...new Set(said.join(''))].filter((one) => one !== ' ' && !GLYPHS[one]).join(' '), wide = said.filter((text) => / {2}|^ | $/.test(text));

    // nothing that you have not asked for, unless there has been nothing to read for a good while
    const { now } = performance;
    let later = 0;
    performance.now = () => now.call(performance) + later;
    hud.hush();
    const told = [hud.tell({ name: 'too soon' })];
    later += 59e3;
    told.push(hud.tell({ name: 'still too soon' }));
    later += 3e3;
    told.push(hud.tell({ name: 'now' }, 5), hud.quiet, hud.tell({ name: 'one at a time' }));
    hud.say({ text: 'what you did asks for this' }, 0.1);
    later += 100e3;
    told.push(hud.tell({ name: 'while you read' }));
    await new Promise((done) => setTimeout(done, 300));
    told.push(hud.quiet, hud.tell({ name: 'right after it' }));
    later += 61e3;
    told.push(hud.tell({ name: 'a good while after it' }));
    return { sizes: [...sizes].sort((a, b) => a - b), leaps: [...leaps], within: [within.length, ...spread(within.map((one) => one.empty))], outer: spread(within.map(({ gap }) => gap)), between: [between.length, ...spread(between.map((one) => one.empty))], worst: within.sort((a, b) => a.empty - b.empty).filter((_, n, all) => n < 3 || n > all.length - 4).map(({ pair, empty: v }) => `${pair} ${v.toFixed(2)}`), strange, wide, told };
  }, MESSAGES);
  const per = (v) => `${(100 * v).toFixed(0)} %`;
  check('a name is larger than all else, and there are no other sizes', seen.sizes.length === 2, seen.sizes.join(' and ') + ' px');
  check('from line to line it is always as far', seen.leaps.length === 1, `${seen.leaps.join(', ')} times as high as a letter`);
  check('from letter to letter, too', seen.within[2] < 0.09 && seen.within[4] - seen.within[3] < 0.5 * seen.within[1] && seen.within[0] > 200, `${seen.within[0]} pairs: ${seen.within[1].toFixed(2)} of its height, give or take ${per(seen.within[2])}; ${seen.worst.join(', ')}`);
  check('and from word to word', seen.between[2] < 0.09 && seen.between[1] > 1.7 * seen.within[1], `${seen.between[0]} pairs: ${seen.between[1].toFixed(2)}, give or take ${per(seen.between[2])}`);
  check('there is a letter for all of it', !seen.strange, seen.strange);
  check('you are told nothing that you have not asked for within a minute of the last words', seen.told.join() === 'false,false,true,false,false,false,true,false,true', seen.told.join());

  // all that is ever said, by whom, and whether it was asked for: whoever adds to that has to think about it here
  const calls = readdirSync(join(__dirname, '../src')).filter((file) => file.endsWith('.js') && file !== 'hud.js').flatMap((file) => [...read(file).matchAll(/hud\.(say|tell)\(/g)].map(([, how]) => `${how} ${file}`)), often = Object.entries(Object.groupBy(calls, (one) => one)).map(([one, all]) => `${one} ${all.length}`);
  check('only the name of a land, that of an animal in a pool, and deep water speak to you by themselves', often.filter((one) => one.startsWith('tell')).sort().join() === 'tell main.js 2,tell pools.js 1', often.filter((one) => one.startsWith('tell')).join(', '));
  const gaps = readdirSync(join(__dirname, '../src')).filter((file) => !/^(spectra|forms)\.js$/.test(file)).flatMap((file) => [...read(file).matchAll(/(['"`])[a-z][a-z ,.']*[a-z,.'] {2,}[a-z][^'"`\n]*\1/g)].map(([text]) => `${file}: ${text}`));
  check('and no line has a hole in it', !seen.wide.length && !gaps.length, [...seen.wide, ...gaps].join('; '));
  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})();
