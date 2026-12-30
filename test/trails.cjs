// Who walked here before you: whether they took the ways that light would take, keep out of the sea and leave the same
// prints from wherever you come, whether what they dropped can be found, and whether all of it can be seen.
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

let failed = 0;
const check = (name, ok, detail = '') => {
  failed += !ok;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail && ` (${detail})`}`);
};
const START = { x: -16.8, z: 348 }, EVENING = 1083, SIZE = [320, 240];

(async () => {
  const { around, listen } = await import('../src/buried.js'), { DAY, hours } = await import('../src/hours.js');
  const { beside, placesNear } = await import('../src/places.js'), { GLYPHS } = await import('../src/spectra.js');
  const { quickest, STORIES, toil, trails } = await import('../src/trails.js'), { land, landWaves, wrack } = await import('../src/world.js');
  const PATIENT = 1e6; // s, for all of it to be found out in one step
  /** All that was left on some day where you walk past these places, by the key of the way. */
  const day = (n, walk = [START]) => {
    hours.time = n * DAY + EVENING;
    trails.today = null;
    for (const at of walk) trails.step(at, PATIENT);
    return trails.known;
  };
  const about = [-300, -150, 0, 150, 300].flatMap((x) => [-300, -150, 0, 150, 300].map((z) => ({ x: START.x + x, z: START.z + z })));

  // somewhere there is a castle: go there in the app, which takes a moment to rise
  let castle;
  for (let n = 0; !castle; n++) castle = [...day(n, about).values()].find(({ spot }) => spot?.kind === 'castle' && trails.left > 0.9)?.spot;
  const { x, z } = castle, { time } = hours;
  const { serve } = await import('../tools/serve.mjs');
  const { server, url } = await serve(), browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: SIZE[0], height: SIZE[1] } });
  page.on('pageerror', (e) => check('no errors', false, e.message));
  page.on('console', (m) => m.type() === 'error' && check('no errors', false, m.text().slice(0, 400)));
  await page.route('**/src/arrival.js', (route) => route.fulfill({ contentType: 'text/javascript', body: readFileSync(join(__dirname, '../src/arrival.js'), 'utf8').replace('return over && !before;', 'globalThis.all = over; $&') })); // whether everybody is there
  await page.addInitScript((kept) => localStorage.setItem('standing-wave', kept), JSON.stringify({ dug: ['0,0'], found: {}, kept: [], at: { x, z: z + 2.6, yaw: 0 }, time }));
  await page.goto(url);
  await page.addStyleTag({ content: 'body > canvas ~ canvas { visibility: hidden !important }' }); // without the words
  await page.evaluate(async () => {
    const { hud } = await import('/src/hud.js'), { say } = hud;
    globalThis.said = [];
    hud.say = (lines, seconds) => { said.push(...lines.map(({ text }) => text)); say.call(hud, lines, seconds); };
  });
  await page.keyboard.press('KeyQ');      // the first key starts the walk
  await page.keyboard.press('KeyQ');      // and this one puts the detector away

  // the quickest way: bend it to either side by some metres, and it takes longer
  const between = placesNear(START.x, START.z, 500).flatMap((a) => beside(a).map((b) => [a, b]));
  const takes = (way) => way.slice(1).reduce((sum, [x, z], n) => {
    const [px, pz] = way[n], dx = x - px, dz = z - pz, far = Math.hypot(dx, dz), parts = Math.ceil(far);
    for (let k = 0.5; k < parts; k++) {
      const [h, gx, gz] = land.survey(px + dx * k / parts, pz + dz * k / parts);
      sum += far / parts * toil(h, Math.abs(gx * dx + gz * dz) / far);
    }
    return sum;
  }, 0);
  const saved = [], gained = [];
  for (const [a, b] of between) {
    const search = quickest(a, b);
    let step = search.next();
    while (!step.done) step = search.next();
    const way = step.value;
    if (!way) continue;
    saved.push(1 - takes(way) / takes([way[0], way.at(-1)]));
    for (const by of [-10, -5, 5, 10]) for (const waves of [1, 2, 3]) {
      const bent = way.map(([x, z], n) => {
        const [px, pz] = way[Math.max(0, n - 1)], [qx, qz] = way[Math.min(way.length - 1, n + 1)], far = Math.hypot(qx - px, qz - pz), off = by * Math.sin(Math.PI * waves * n / (way.length - 1));
        return [x - (qz - pz) / far * off, z + (qx - px) / far * off];
      });
      gained.push(1 - takes(bent) / takes(way));
    }
  }
  const mean = (all) => all.reduce((sum, v) => sum + v, 0) / all.length;
  check('people take the ways that light would take: none beside them is quicker', saved.length > 15 && Math.max(...gained) < 0.05 && mean(gained) < -0.2,
    `${saved.length} ways, on average ${(100 * mean(saved)).toFixed(0)} % quicker than straight on, and ${(-100 * mean(gained)).toFixed(0)} % than those beside`);

  // a few days of prints
  const stops = {}, silent = [], letters = new Set(), over = [], gaps = [];
  let ways = 0, spots = 0, things = 0;
  for (let n = 0; n < 7; n++) for (const { prints, spot } of [...day(n, about).values()]) {
    if (!prints.length) continue;
    ways++;
    for (const { x, z, deep } of prints) if (deep) over.push(land.survey(x, z)[0] - wrack.survey(x, z)[0]);
    for (let k = 1; k < prints.length; k++) if (prints[k].kind !== 5 && prints[k - 1].kind !== 5) gaps.push(Math.hypot(prints[k].x - prints[k - 1].x, prints[k].z - prints[k - 1].z));
    if (!spot) continue;
    spots++;
    stops[spot.kind] = (stops[spot.kind] ?? 0) + 1;
    if (!STORIES[spot.kind].things) continue;
    things++;
    trails.step(spot, PATIENT);
    const thing = around(spot, 2).find(({ key }) => key === spot.key);
    if (!thing || listen(thing, 0).level < 0.35 || !(thing.name in STORIES[spot.kind].things)) silent.push(`${spot.kind}: ${thing?.name}`);
  }
  gaps.sort((a, b) => a - b);
  check('no print lies where the waves reach', over.length > 9000 && over.reduce((least, h) => Math.min(least, h), 1) > 0.01, `${over.length} prints`);
  check('they are a step apart', gaps[gaps.length >> 1] > 0.3 && gaps[gaps.length >> 1] < 0.8 && gaps[Math.floor(0.98 * gaps.length)] < 2, `${gaps[gaps.length >> 1].toFixed(2)} m, ${gaps[Math.floor(0.98 * gaps.length)].toFixed(2)} m`);
  check('many stopped on their way, for all kinds of reasons', spots > 0.5 * ways && spots < 0.85 * ways && Object.keys(stops).length > 5,
    `${ways} ways, ${Object.entries(stops).sort(([, a], [, b]) => b - a).map(([kind, n]) => `${n} × ${kind}`).join(', ')}`);
  check('and the detector hears what they dropped there', things > 20 && !silent.length, silent.join(', ') || `${things} things`);
  for (const { words = '', found = '', says: [text] = [''] } of Object.values(STORIES)) for (const letter of words + found + text) if (letter !== ' ' && !GLYPHS[letter]) letters.add(letter);
  check('there is a letter for everything that is written and said', !letters.size, [...letters].join(' '));

  const from = (walk) => new Map([...day(3, walk)].map(([key, { prints }]) => [key, JSON.stringify(prints)]));
  const here = from(about), there = from(about.toReversed()), next = new Set(day(4, about).keys());
  const both = [...here].filter(([key]) => there.has(key));
  check('they left the same prints from wherever you come', both.length > 8 && both.every(([key, prints]) => there.get(key) === prints), `${both.length} ways`);
  check('and others the next day', [...here.keys()].every((key) => !next.has(key)));
  const left = [0, 300, EVENING, DAY - 1].map((time) => { hours.time = 5 * DAY + time; return trails.left; });
  check('by night the wind takes them', left[0] === 0 && left[1] > 0.35 && left[2] > 0.35 && left[3] === 0, left.map((v) => v.toFixed(1)).join(', '));

  // meanwhile, beside a castle
  const until = async (probe, good, seconds = 40) => {
    let value;
    for (const end = Date.now() + seconds * 1000; Date.now() < end;) {
      if (good(value = await probe())) break;
      await page.waitForTimeout(150);
    }
    return value;
  };
  /** The brightness of every pixel. */
  const look = async () => page.evaluate(async (png) => {
    const image = await createImageBitmap(new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))]));
    const pen = new OffscreenCanvas(image.width, image.height).getContext('2d');
    pen.drawImage(image, 0, 0);
    const { data } = pen.getImageData(0, 0, image.width, image.height);
    return Array.from({ length: data.length / 4 }, (_, i) => (data[4 * i] + data[4 * i + 1] + data[4 * i + 2]) / 3);
  }, (await page.screenshot({ timeout: 150000 })).toString('base64'));
  const peak = async () => (await look()).reduce((most, v) => Math.max(most, v), 0);
  await until(peak, (v) => v > 150);
  const words = await until(() => page.evaluate(() => said.join(' | ')), (all) => all.includes(STORIES.castle.words));
  check('whoever comes there is told what there is to read', words.includes(STORIES.castle.words), words);
  await until(() => page.evaluate(() => globalThis.all), Boolean, 90);
  const without = (gone) => page.evaluate(async (gone) => {
    const { trails } = await import('/src/trails.js');
    globalThis.near ??= trails.near;
    trails.near = gone ? [] : globalThis.near;
    // a tenth of a second passes per picture, however long it takes to draw it
    if (!globalThis.clock) { globalThis.clock = performance.now(); performance.now = () => globalThis.clock; }
    await new Promise((done) => { let n = 5; const next = () => { globalThis.clock += 100; if (n--) requestAnimationFrame(next); else done(); }; next(); });
  }, gone);
  const views = [];
  for (const gone of [false, true, false]) { await without(gone); views.push(await look()); }
  await page.evaluate(() => { delete performance.now; });
  const half = SIZE[0] * SIZE[1] / 2, bright = views[1].slice(half).reduce((sum, v) => sum + v, 0) / half; // of the lower half; a cloud may be before the sun
  const differs = (a, b) => a.slice(half).filter((v, i) => Math.abs(v - b[half + i]) > 0.15 * bright).length / half;
  const [seen, still] = [differs(views[0], views[1]), differs(views[0], views[2])];
  check('prints and castle can be seen', seen > 0.06 && still < 0.25 * seen, `${(100 * seen).toFixed(0)} % of the sand looks different without them, ${(100 * still).toFixed(1)} % by itself; it is ${bright.toFixed(0)} bright`);
  await page.keyboard.down('Digit0');
  const light = await until(peak, (v) => v === 0);
  check('and without ψ there are none', light === 0, `brightest pixel ${light}/255`);
  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})();
