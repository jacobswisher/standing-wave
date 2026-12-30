// Storms: how often one passes and how near, whether a lightning is as crooked as real ones are, how late its thunder comes,
// what the waves of a storm leave on the beach, and how all that is in the app itself.
// Runs all of its parts, or those that are named: node test/storm.cjs sky sand
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

let failed = 0;
const check = (name, ok, detail = '') => {
  failed += !ok;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail && ` (${detail})`}`);
};
const EVENING = 1083, LONG = 24 * 3600, DEGREE = Math.PI / 180;
const mean = (values) => values.reduce((sum, v) => sum + v, 0) / values.length, km = (m) => (m / 1000).toFixed(1);

/** Storms, their lightnings, and what is heard of them. */
async function sky() {
  const { lightnings, squall, squalls, trace } = await import('../src/squall.js'), { forecast } = await import('../src/weather.js');
  const all = squalls(EVENING, EVENING + LONG), flashes = all.flatMap(lightnings), far = flashes.map(({ x, z }) => Math.hypot(x, z));
  check('a storm passes now and then, the first of them on the first evening', all.length > 24 && all.length < 72 && all[0].time < EVENING + 200, `${all.length} in a day`);
  check('always with rain, and never over you', all.every(({ time }) => forecast(time).rain > 0.6) && Math.min(...far) > 2200 && Math.max(...far) < 9000, `${km(Math.min(...far))} to ${km(Math.max(...far))} km away`);
  const south = all.filter(({ side }) => side > 0).length / all.length;
  check('now on one side of you, now on the other', south > 0.25 && south < 0.75 && new Set(all.slice(0, 3).map(({ side }) => side)).size === 2);

  // whoever hurries the hours on is not flashed at
  let least = 99, many = 0;
  for (const rate of [1, 4, 12, 45]) {
    Object.assign(squall, { last: null, rests: 9 });
    for (let t = 0, last = -9, time = EVENING; time < 3600; t += 1 / 30) {
      squall.step(time += rate / 30, 1 / 30);
      if (!squall.begins) continue;
      least = Math.min(least, t - last);
      last = t;
      many++;
    }
  }
  check('however fast the hours go by, one flash is seconds after the other', least > 4.4 && least < 6 && many > 50, `${many} of them, ${least.toFixed(1)} s`);
  const pulses = flashes.filter(({ again }) => again);
  check('which flares up twice at most, and does not flicker', pulses.every(({ again }) => again > 0.2 && again < 0.5) && pulses.length < flashes.length, `${pulses.length} of ${flashes.length} do`);

  const some = flashes.filter(({ strikes }) => strikes).slice(0, 60).map((one) => ({ one, ...trace(one) }));
  check('a lightning runs from the cloud to the ground', some.every(({ ways: [{ points }] }) => points[0][1] > 1300 && points.at(-1)[1] < 0) && some.every(({ ways }) => ways.length > 3));
  /** By how much it changes its direction from one piece to the next, as you would measure it on a photograph. */
  const turns = (every) => mean(some.flatMap(({ one: { x, z }, ways: [{ points }] }) => {
    const away = Math.hypot(x, z), seen = points.filter((_, n) => n % every === 0).map(([px, y, pz]) => [(pz * x - px * z) / away, y]);
    const pieces = seen.slice(1).map((p, n) => [p[0] - seen[n][0], p[1] - seen[n][1]]);
    return pieces.slice(1).map(([bx, by], n) => { const [ax, ay] = pieces[n]; return Math.abs(Math.atan2(ax * by - ay * bx, ax * bx + ay * by)) / DEGREE; });
  }));
  const [fine, coarse] = [1, 4].map(turns);
  check('and is as crooked as real ones on photographs, near and far', fine > 12 && fine < 22 && coarse > 14 && coarse < 26, `it turns by ${fine.toFixed(0)}° every 15 m, and by ${coarse.toFixed(0)}° every 60 m`); // those measured by 16°, whatever the length

  const nearest = ({ ways }) => Math.min(...ways.flatMap(({ points }) => points.map((p) => Math.hypot(...p)))), off = some.map((one) => Math.abs(one.far / nearest(one) - 1));
  check('its thunder comes three seconds late for every kilometre', Math.max(...off) < 0.035 && some.every(({ pieces }) => Math.min(...pieces.map(([after]) => after)) === 0), `${(100 * Math.max(...off)).toFixed(1)} % off at most`);
  const rolls = some.map(({ pieces }) => { const last = Math.max(...pieces.map(([after]) => after)); return last; }), low = some.map(({ pieces }) => mean(pieces.filter(([, , hertz]) => hertz < 190).map(([, , hertz]) => hertz)));
  check('and rolls on for as long as there is more of it farther off', Math.min(...rolls) > 4 && Math.max(...rolls) < 25 && Math.min(...low) > 40 && Math.max(...low) < 120, `${Math.min(...rolls).toFixed(0)} to ${Math.max(...rolls).toFixed(0)} s, about ${mean(low).toFixed(0)} Hz`);
  const high = ({ pieces }) => { const loud = (test) => pieces.filter(([, , hertz]) => test(hertz)).reduce((sum, [, level]) => sum + level * level, 0); return loud((v) => v > 190) / loud((v) => v < 190); }, sorted = [...some].sort((a, b) => a.far - b.far);
  check('the farther off, the deeper', mean(sorted.slice(0, 15).map(high)) > 1.3 * mean(sorted.slice(-15).map(high)));
}

/** Black sand: when and where it lies, and what in it. */
async function sand() {
  const { buriedAgain, dark, dregsAt, HEAVY, holds, inside, out, streaksOf } = await import('../src/dregs.js'), { squalls } = await import('../src/squall.js'), { hours } = await import('../src/hours.js'), { land, wrack } = await import('../src/world.js');
  const { PLACES, placesNear } = await import('../src/places.js'), { around, listen, pouch, KEEPER, TRASH, TREASURE } = await import('../src/buried.js');
  const [storm, next] = squalls(EVENING, EVENING + LONG), at = (time) => { hours.time = time; return out(); };
  check('it lies there after a storm, and in less than a day the wind has covered it again',
    [EVENING, 1130, storm.time].every((time) => at(time)[1] === 0) && [100, 400, 950].every((s) => at(storm.time + s)[1] === 1 && out()[0] === storm.n) && at(storm.time + 1260)[1] === 0);
  check('and after the next it lies elsewhere', at(next.time + 120)[1] === 1 && out()[0] === next.n);

  const START = [-16.8, 348], ALL = [storm, next].map(({ n }) => streaksOf(n, ...START, 700)), points = ALL.flat().flatMap((one) => one.points), levels = points.map(([x, z]) => land.survey(x, z)[0]);
  const scallop = Math.max(...points.map(([x, z]) => wrack.survey(x, z)[0]));
  check('where the highest waves of the storm ended, over the line of weed', Math.min(...levels) > 0.29 && Math.max(...levels) < 0.52 && mean(levels) > scallop, `${Math.min(...levels).toFixed(2)} to ${Math.max(...levels).toFixed(2)} m up`);
  const longs = ALL.flat().map(({ points }) => points.length - 1), hits = ALL.map((all) => all.filter(({ x, z }) => Math.hypot(x - START[0], z - START[1]) < 100).length);
  check('in streaks along the shore', Math.min(...longs) >= 10 && Math.max(...longs) < 36 && hits.every((n) => n > 3 && n < 14), `${Math.min(...longs)} to ${Math.max(...longs)} m long, ${hits.join(' and ')} of them within 100 m of where you begin`);
  const clear = ALL.flat().every(({ x, z, reach }) => placesNear(x, z, reach + 30).every(({ kind, away }) => away > reach + (PLACES[kind].core ?? 0)));
  const apart = ALL.map((all) => Math.min(...all.flatMap((one, n) => all.slice(n + 1).filter((other) => Math.hypot(one.x - other.x, one.z - other.z) < one.reach + other.reach + 9).map((other) => Math.min(...one.points.flatMap(([x, z]) => other.points.map(([a, b]) => Math.hypot(a - x, b - z)))))), 99));
  check('not under anything that stands there, and not over each other', clear && Math.min(...apart) > 5, `${Math.min(...apart).toFixed(0)} m apart at least`);
  const same = holds(ALL[0][0]).every((one, n) => `${one}` === `${holds(streaksOf(storm.n, ...START, 700)[0])[n]}`), nowhere = ALL[1].filter((one) => ALL[0].some((other) => Math.hypot(one.x - other.x, one.z - other.z) < 5)).length;
  check('those of one storm are always the same, those of two are not', same && nowhere < 0.35 * ALL[1].length, `${nowhere} of ${ALL[1].length} lie where one lay before`);

  // what lies in it
  at(storm.time + 300);
  const things = ALL[0].flatMap((one) => around(one, one.reach + 3).filter(({ key }) => key.startsWith(`${one.i},${one.j},1`) && Number(key.split(',')[2]) >= 1e6).map((thing) => [one, thing]));
  const share = (kind) => things.filter(([, thing]) => thing.kind === kind).length / things.length, [trash, kept, treasure] = [TRASH, KEEPER, TREASURE].map(share);
  check('most of what it holds is trash, but not as much as elsewhere', things.length > 150 && trash > 0.5 && trash < 0.75 && treasure > 0.015 && treasure < 0.08 && kept > 0.2, `${[trash, kept, treasure].map((v) => (100 * v).toFixed(0)).join(', ')} % of ${things.length}`);
  check('all of it heavy, and in the black sand', things.every(([one, { name, x, z }]) => name in HEAVY && inside(one, x, z) > 0));
  const heard = things.filter(([, thing]) => listen(thing, 0).level > 0.2).length / things.length, deeps = things.map(([, { deep }]) => deep).sort((a, b) => a - b);
  check('not deep, and the coil hears it', heard > 0.9 && deeps[0] > 0.02 && deeps[deeps.length >> 1] < 0.12, `${(100 * heard).toFixed(0)} %, ${(100 * deeps[deeps.length >> 1]).toFixed(0)} cm`);
  const lone = ALL[0].flatMap((one) => one.points.filter(([x, z]) => dark(x, z) > 0.8 && !around({ x, z }, 1.4).length)), mutters = lone.map(([x, z]) => listen({ x, z }, 0));
  check('where there is nothing, the coil hears iron, faintly', lone.length > 100 && mutters.every(({ level, id }) => level < 0.12 && (!level || id < 3)) && mutters.some(({ level }) => level > 0.03), `${Math.max(...mutters.map(({ level }) => level)).toFixed(2)} at most, in ${lone.length} places`);
  // tin that lay there before is gone, and there again when the wind has covered it all
  const light = () => ALL[0].flatMap((one) => around(one, one.reach + 1).filter(({ name, x, z }) => /ring pull|can tab|crown cap|foil|crushed can/.test(name) && inside(one, x, z) > 0).map(({ key }) => key));
  const [then, before] = [light(), (at(storm.time - 60), light())];
  check('what is light has gone with the light sand', !then.length && before.length > 2, `${before.length} pieces of tin`);
  const [, first] = things.find(([, { kind }]) => kind !== TRASH);
  check('and all that was in it is gone with it', !around(first, 0.3).some(({ key }) => key === first.key) && !dregsAt(first.x, first.z).length);
  pouch.dug.add(first.key);
  at(storm.time + 300);
  const dug = !around(first, 0.3).some(({ key }) => key === first.key) && !buriedAgain(first.key);
  hours.time = storm.time + 3000;
  check('what you have dug up there is remembered as long as it matters', dug && buriedAgain(first.key) && !buriedAgain('3,4') && !buriedAgain('3,4,1002'));
  hours.time = EVENING;
}

/** The app itself, small and coarse. `pouch`: what an earlier visit left. */
async function open(browser, url, pouch) {
  const page = await browser.newPage({ viewport: { width: 480, height: 300 } });
  page.on('pageerror', (e) => check('no errors', false, e.message));
  page.on('console', (message) => { if (message.type() === 'error') check('no errors', false, message.text().slice(0, 300)); });
  await page.route('**/src/pace.js', (route) => route.fulfill({ contentType: 'text/javascript', body: 'export const makePace = () => ({ quality: 0.5, restart() {}, look() {}, lap() {} });' }));
  const main = readFileSync(join(__dirname, '../src/main.js'), 'utf8').replace('const hint = makeHint();', (line) => `${line} Object.assign(globalThis, { you, camera, hours, shared, digging, detector, streaks, arrived: () => arrival.here.has(lightning) });`);
  await page.route('**/src/main.js', (route) => route.fulfill({ contentType: 'text/javascript', body: main }));
  await page.addInitScript((kept) => {
    localStorage.setItem('standing-wave', kept);
    const { start } = AudioBufferSourceNode.prototype, now = performance.now.bind(performance);
    globalThis.thunders = [];
    AudioBufferSourceNode.prototype.start = function (when = 0, ...rest) { // thunder is coarser than all other sounds
      if (this.buffer?.sampleRate === 11025) thunders.push({ when, long: this.buffer.duration });
      return start.call(this, when, ...rest);
    };
    globalThis.AudioContext = class extends AudioContext { constructor(...all) { super(...all); globalThis.ear = this; } };
    performance.now = () => globalThis.stopped ?? now();
  }, JSON.stringify({ dug: ['0,0'], found: { nail: 1 }, kept: [], ...pouch }));
  await page.goto(url);
  await page.waitForFunction(() => globalThis.you && globalThis.shared?.uPsi.value > 0.99 && arrived(), null, { timeout: 150000 }); // and the last of the world has come
  await page.evaluate(async () => {
    Object.assign(globalThis, await import('/src/squall.js'), { pouch: (await import('/src/buried.js')).pouch });
    const { hud } = await import('/src/hud.js'), { say } = hud;
    globalThis.said = [];
    hud.say = (lines, ...rest) => { said.push(lines.map(({ text }) => text).join(' / ')); return say.call(hud, lines, ...rest); };
    globalThis.frames = (n) => new Promise((done) => { (function next() { if (n--) requestAnimationFrame(next); else done(); })(); });
    /** How light the window is, from 0 to 1, about each of some points of it, or as a whole. No words count. */
    globalThis.light = async (png, points) => {
      const image = await createImageBitmap(new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))])), pen = new OffscreenCanvas(image.width, image.height).getContext('2d');
      pen.drawImage(image, 0, 0);
      const linear = (v) => ((v / 255 + 0.055) / 1.055) ** 2.4;
      return (points ?? [null]).map((at) => {
        const { data } = at ? pen.getImageData(Math.round(at[0]) - 3, Math.round(at[1]) - 3, 7, 7) : pen.getImageData(0, 0, image.width, image.height);
        let sum = 0;
        for (let n = 0; n < data.length; n += 4) sum += 0.2126 * linear(data[n]) + 0.7152 * linear(data[n + 1]) + 0.0722 * linear(data[n + 2]);
        return sum / (data.length / 4);
      });
    };
  });
  await page.keyboard.press('KeyW');  // sound may begin
  await page.addStyleTag({ content: 'body > canvas ~ canvas { visibility: hidden !important }' }); // no words in the picture
  const picture = async (points) => page.evaluate(([png, points]) => light(png, points), [(await page.screenshot({ timeout: 150000 })).toString('base64'), points]);
  const until = (what, seconds = 100) => page.waitForFunction(what, null, { timeout: 1000 * seconds, polling: 50 }).then(() => true, () => false);
  return { page, picture, until };
}

/** A lightning: how bright, when you are told what, and when its thunder comes. */
async function flash(browser, url) {
  const { lightnings, squalls } = await import('../src/squall.js'), [storm] = squalls(EVENING, 2000), all = lightnings(storm), one = all.filter(({ strikes }) => strikes).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0]; // the nearest
  const yaw = -(Math.atan2(one.z, one.x) + Math.PI / 2), { page, picture, until } = await open(browser, url, { at: { x: -86, z: 378, yaw }, time: Math.round(one.time - 60) });
  await page.evaluate((time) => {
    const { step } = squall;
    globalThis.began = null;
    squall.step = (...now) => { step(...now); if (squall.begins) globalThis.began = ear?.currentTime; };
    hours.time = squall.last = time;  // none of those before it
    squall.rests = 99;
  }, one.time - 1.5);
  const seen = await until(() => globalThis.began !== null && Boolean(squall.flash));
  // hold it at its brightest, by the light of this evening and by that of midnight
  const told = await page.evaluate(async () => {
    const { flash } = squall;
    Object.defineProperty(flash, 'since', { get: () => globalThis.since, set() {} });
    globalThis.since = 0.05;
    squall.step = () => {}; // no other
    you.pitch = 0.12;
    const told = () => said.filter((text) => text.startsWith('lightning'));
    for (let n = 0; n < 600 && !(thunders.length && told().length); n++) await frames(1);
    return { said: told(), thunder: thunders[0], far: flash.far, began };
  });
  const rises = [];
  for (const time of [one.time, 1600]) {
    await page.evaluate(async (time) => { globalThis.stopped = undefined; hours.time = time; globalThis.since = 9; await frames(6); globalThis.stopped = 1e5; hours.time = time; await frames(3); }, time);
    const [without] = await picture();
    await page.evaluate(async () => { globalThis.since = 0.05; await frames(3); });
    const [with_] = await picture();
    rises.push([without, with_]);
  }
  check('a lightning is seen, and you are told to count', seen && told.said.length === 1, told.said[0]);
  const late = told.thunder && told.thunder.when - told.began;
  check('its thunder is on its way, and will come when it should', Math.abs(late - told.far / 340) < 0.5 && told.thunder.long > 4, `${late?.toFixed(1)} s after it, from ${km(told.far)} km; it rolls for ${told.thunder?.long.toFixed(0)} s`);
  check('it lights up the land and the sky, but does not dazzle', rises.every(([a, b]) => b - a > 0.02 && b - a < 0.12), rises.map(([a, b]) => `${(100 * a).toFixed(1)} to ${(100 * b).toFixed(1)}`).join(', at night ') + ' % of white');
  await page.close();
}

/** Black sand: how dark, what you are told, and a hole in it. */
async function streak(browser, url) {
  const { holds, inside, streaksOf } = await import('../src/dregs.js'), { squalls } = await import('../src/squall.js'), { land } = await import('../src/world.js'), { hours } = await import('../src/hours.js'), { around, TRASH } = await import('../src/buried.js');
  const [storm] = squalls(EVENING, 2000);
  hours.time = 1950;
  // something good that lies by itself, deep enough for a proper hole, well inside a streak, and comes up without a crust
  const all = streaksOf(storm.n, -16.8, 348, 260), good = all.flatMap((one) => holds(one).map(([, x, z, key]) => ({ one, thing: around({ x, z }, 0.05).find((lies) => lies.key === key), in: inside(one, x, z) })))
    .filter(({ thing, in: deep }) => thing && deep > 0.75 && thing.kind !== TRASH && !thing.lump && thing.deep > 0.05 && thing.deep < 0.1 && around(thing, 0.7).length === 1);
  const [{ one, thing }] = good, [, gx, gz] = land.survey(thing.x, thing.z), steep = Math.hypot(gx, gz), up = [gx / steep, gz / steep]; // you stand on its upper side, and look down the beach
  const at = { x: thing.x + 2.1 * up[0], z: thing.z + 2.1 * up[1], yaw: Math.atan2(up[0], up[1]) };
  const { page, picture, until } = await open(browser, url, { at: { ...at, x: thing.x, z: thing.z }, time: 1950 });
  await page.evaluate(() => { globalThis.holding = setInterval(() => { hours.time = 2200; }, 200); }); // by day, when the mist is gone
  const there = await until(() => said.some((text) => text.startsWith('black sand')) && streaks.near.length && streaks.mesh.children.length > streaks.near.length, 60);
  /** Where a place in the world is in the window, in pixels. */
  const project = (places) => page.evaluate(async (places) => {
    const { Vector3 } = await import('three'), { land } = await import('/src/world.js');
    camera.updateMatrixWorld();
    return places.map(([x, z]) => { const p = new Vector3(x - you.x, land.at(x - you.x, z - you.z)[0], z - you.z).project(camera); return [(p.x + 1) * innerWidth / 2, (1 - p.y) * innerHeight / 2]; });
  }, places);
  await page.evaluate(async (at) => { Object.assign(you, at, { pitch: -0.75 }); await frames(12); }, at);
  // the coil is out of the way: to either side of it, on black sand and on light
  const side = [-up[1], up[0]], nearby = [];
  for (let a = -1.6; a <= 1.6; a += 0.2) for (let b = -1; b <= 2.6; b += 0.2) if (Math.abs(a) > 0.5) nearby.push([thing.x + a * side[0] - b * up[0], thing.z + a * side[1] - b * up[1]]);
  const inWindow = async (places) => { const all = await project(places); return places.map((place, n) => [place, all[n]]).filter(([, [x, y]]) => x > 5 && x < 475 && y > 5 && y < 295); };
  const places = await inWindow(nearby);
  const lights = await picture(places.map(([, at]) => at)), value = (test) => mean(places.map(([place], n) => [inside(one, ...place), lights[n]]).filter(([deep]) => test(deep)).map(([, light]) => light));
  const [black, white] = [value((deep) => deep > 0.5), value((deep) => deep < -0.9)];
  check('it is dark in the light sand', there && black < 0.62 * white && black > 0.1 * white, `${(100 * black).toFixed(0)} % of white, beside it ${(100 * white).toFixed(0)} %`);
  check('and you are told what it is', there, (await page.evaluate(() => said)).find((text) => text.startsWith('black sand')));

  await page.evaluate(() => { you.pitch = -0.35; });
  await page.evaluate(() => frames(12));
  const heard = await page.evaluate(() => ({ level: detector.reading.level, at: detector.at }));
  await page.keyboard.press('KeyE');
  const got = await until(() => pouch.kept.length > 0, 30);
  const words = await page.evaluate(() => said.at(-1));
  check('what you dig up there the storm laid free', got && words.startsWith(thing.name) && words.endsWith('the storm laid it free'), words);
  await page.evaluate(async (at) => { Object.assign(you, { x: at.x - 0.8 * Math.cos(at.yaw), z: at.z + 0.8 * Math.sin(at.yaw), yaw: at.yaw, pitch: -0.75 }); await frames(8); }, at); // from one step to the left, before it is filled again
  const spots = [0, 1, 2, 3, 4, 5, 6, 7].map((n) => [thing.x + 0.09 * Math.cos(n * Math.PI / 4), thing.z + 0.09 * Math.sin(n * Math.PI / 4)]), hole = Math.max(...await picture((await project(spots)))); // half of it is in the shade
  check('and the hole in it shows light sand', hole > 1.25 * black, `${(100 * hole).toFixed(0)} % of white, heard at ${heard.level.toFixed(2)}`);
  const strange = await page.evaluate(async () => { const { GLYPHS } = await import('/src/spectra.js'); return [...new Set(said.join(''))].filter((letter) => !/[ /]/.test(letter) && !GLYPHS[letter]).join(' '); });
  check('there is a letter for all that is said', !strange, strange);
  await page.close();
}

(async () => {
  const wanted = (part) => !process.argv[2] || process.argv.includes(part.name);
  for (const part of [sky, sand]) if (wanted(part)) await part();
  const live = [flash, streak].filter(wanted);
  if (live.length) {
    const { serve } = await import('../tools/serve.mjs'), { server, url } = await serve(), browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
    await Promise.all(live.map((part) => part(browser, url)));
    await browser.close();
    server.close();
  }
  process.exit(failed ? 1 : 0);
})();
