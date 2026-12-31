// Skipping stones: whether a flat one leaps over the water and a round one does not, and whether you can take one along,
// throw it where you like, and hear how often it came up again.
const { readFileSync } = require('node:fs'), { join } = require('node:path');
const { chromium } = require('playwright');

let failed = 0;
const check = (name, ok, detail = '') => {
  failed += !ok;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail && ` (${detail})`}`);
};
const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];

/** From the edge of the water, all along the shore. */
async function flights() {
  const { land, landWaves } = await import('../src/world.js'), { water } = await import('../src/water.js'), { scatter } = await import('../src/psi.js');
  const { flatness, fling, loft } = await import('../src/stone.js'), EYE = 1.68;
  const places = [];
  for (let k = 0; places.length < 40; k++) {
    let x = -900 + 1800 * scatter(1.7 * k), z = -900 + 1800 * scatter(2.9 * k + 5), h, gx, gz;
    for (let n = 0; n < 30; n++) { [h, gx, gz] = land.survey(x, z); const steep = Math.hypot(gx, gz) + 1e-3, by = Math.max(-6, Math.min(6, (0.1 - h) / steep)); x += by * gx / steep; z += by * gz / steep; }
    if (Math.abs(h - 0.1) < 0.01) places.push({ x, z, sea: Math.atan2(gx, gz) });
  }
  function fly({ x, z, sea }, thick, { turn = 0, solid = [], up } = {}) {
    landWaves.observe(x, z, 0);
    water.observe(x, z, 0);
    const way = sea + turn, eye = land.at(0, 0)[0] + EYE, y = eye - 0.6, hits = [];
    const stone = fling({ x, y, z, way, up: up ?? loft(way, 15, y), speed: 15, flat: flatness(thick), seed: 7 * x });
    let t = 0;
    for (; !stone.over && t < 20; t += 1 / 60) { water.observe(x, z, t); hits.push(...stone.step(1 / 60, { x, z, eye }, solid)); }
    return { stone, t, hits, away: hits.map((hit) => Math.hypot(hit.x - x, hit.z - z)) };
  }
  const [flat, usual, round] = [0.45, 0.9, 1.35].map((thick) => places.map((place) => fly(place, thick))), times = (all) => all.map(({ stone }) => stone.touches);
  check('a flat stone skips, a round one sinks', middle(times(flat)) >= 5 && Math.max(...times(flat)) > 9 && middle(times(round)) === 0 && middle(times(usual)) < middle(times(flat)),
    `${[flat, usual, round].map((all) => middle(times(all))).join(', ')} times, at most ${Math.max(...times(flat))}`);
  const hops = flat.flatMap(({ away }) => away.slice(1).map((at, n) => at - away[n])), shorter = flat.flatMap(({ away }) => away.slice(2).map((at, n) => at - away[n + 1] < away[n + 1] - away[n]));
  check('in leaps that grow shorter and shorter', shorter.filter(Boolean).length > 0.85 * shorter.length && Math.max(...hops) > 5 && Math.min(...hops) < 0.6, `${Math.max(...hops).toFixed(1)} m to ${(100 * Math.min(...hops)).toFixed(0)} cm`);
  const far = flat.map(({ away }) => away.at(-1));
  check('as far as one that is thrown well', middle(far) > 15 && Math.max(...far) < 60, `${middle(far).toFixed(0)} m, at most ${Math.max(...far).toFixed(0)} m`);
  check('and each comes to rest', [flat, usual, round].flat().every(({ stone, t }) => stone.over && t < 6), `after ${Math.max(...[flat, usual, round].flat().map(({ t }) => t)).toFixed(1)} s at most`);
  const inland = places.map((place) => fly(place, 0.45, { turn: Math.PI }));
  check('thrown inland it lies in the sand', inland.filter(({ stone, hits }) => stone.lies && !stone.touches && hits.length).length > 0.8 * inland.length);
  const barred = places.map((place) => fly(place, 0.45, { up: 0.1, solid: [{ dx: -6 * Math.sin(place.sea), dz: -6 * Math.cos(place.sea), girth: 3 }] }));
  check('from a tree it bounces back', barred.every(({ hits, away }) => hits.filter(({ kind }) => kind === 'knock').length === 1 && away.every((at) => at < 6)));
}

/** Everything your hands do with it, without a picture. */
async function hands(browser, url) {
  const page = await browser.newPage();
  page.on('pageerror', (e) => check('no errors', false, e.message));
  await page.route('**/src/{main,hud}.js', (route) => route.fulfill({ contentType: 'text/javascript', body: 'export const hud = { start() {} };' }));
  await page.goto(url);
  const seen = await page.evaluate(async () => {
    const [{ PerspectiveCamera, Scene, Vector3 }, { makeCombing }, { makeStrewn, KINDS }, { makeWalker }, { hours }, { pouch }, { land, landWaves }, { water }, { makeRings }, { makeSkimming }, { GLYPHS }] =
      await Promise.all(['three', ...['comb', 'strewn', 'walker', 'hours', 'buried', 'world', 'water', 'rings', 'skim', 'spectra'].map((name) => `/src/${name}.js`)].map((path) => import(path)));
    const said = [], heard = [], all = [], sound = new Proxy({}, { get: (_, name) => () => { heard.push(name); } });
    const hud = { touch: true, quiet: true, say: ({ name, text }) => { const line = [name, text].filter(Boolean).join(' / '); said.push(line); all.push(line); }, hush() {} };
    const camera = new PerspectiveCamera(60, innerWidth / innerHeight, 0.05, 900), strewn = makeStrewn(), rings = makeRings(), alive = [], noises = [];
    const skim = makeSkimming(camera, hud, () => sound, strewn, rings, () => alive), combing = makeCombing(camera, hud, () => sound, strewn, rings, skim);
    const { you, step } = makeWalker({ x: -16, z: 340, yaw: 0 }), DT = 1 / 30;
    new Scene().add(camera);
    hours.time = 1000;
    hours.step(0, false);
    let t = 1000;
    function live(seconds, { ahead = 0 } = {}) {
      for (const end = t + seconds; t < end; t += DT) {
        const wish = { turn: 0, tilt: 0, ahead, aside: 0 };
        combing.step(you, wish, false, DT, t);
        if (combing.still || skim.throws) wish.ahead = 0;
        step(wish, DT, t, hours.tide, [], () => -Infinity);
        skim.step(you, [], DT, t);
        noises.push(...skim.noises);
        camera.position.set(-you.lean * Math.sin(you.yaw), you.eye - you.kneel, -you.lean * Math.cos(you.yaw));
        camera.rotation.set(you.pitch, you.yaw, 0, 'YXZ');
        strewn.gather(you, [], () => false, t);
        camera.updateMatrixWorld();
      }
    }
    // to the edge of the water, and which way it is
    let x = -30, z = 330, gx, gz;
    for (let n = 0; n < 60; n++) { const [h, ...slope] = land.survey(x, z); [gx, gz] = slope; const steep = Math.hypot(gx, gz) + 1e-3, by = Math.max(-3, Math.min(3, (0.16 - h) / steep)); x += by * gx / steep; z += by * gz / steep; }
    const sea = Math.atan2(gx, gz);
    const at = (thing) => { const { x: right, y: up } = new Vector3(thing.x - you.x, thing.h + 0.01, thing.z - you.z).project(camera); return { x: right, y: up }; };
    /** A stone at your feet, picked up. */
    function pick(thick, shape = 'pebble', own = 0.5) {
      Object.assign(you, { x, z, vx: 0, vz: 0, yaw: sea, pitch: -0.7 });
      live(0.2);
      strewn.put({ shape, name: shape, back: false, own, tone: KINDS[shape].tones[0], clear: 0, gloss: 0, size: 1, thick, pose: [1, 0, 0, 0] }, x - 1.2 * Math.sin(sea), z - 1.2 * Math.cos(sea));
      live(0.1);
      said.length = heard.length = noises.length = rings.all.length = 0;
      const stone = strewn.about(you, 1.5).find((thing) => thing.own === own && thing.thick === thick);
      const took = combing.press(you, at(stone));
      live(3);
      return took && stone.gone;
    }
    const count = (thick) => rings.all.filter(({ x: rx, z: rz }) => { const ground = land.at(rx - you.x, rz - you.z)[0]; return water.at(rx - you.x, rz - you.z, ground)[0] - ground > 0; }).length === rings.all.length;
    const lies = () => strewn.about(you, 60).filter(({ own }) => own === 0.5);
    const bearing = ({ x: rx, z: rz }) => { const a = Math.atan2(you.x - rx, you.z - rz) - you.yaw; return Math.atan2(Math.sin(a), Math.cos(a)); };
    const seen = {};

    // a flat one: along the beach in your hand, and then over the water
    seen.took = [pick(0.45), said.join(' / '), camera.children.length];
    you.yaw = sea + Math.PI;
    live(0.1);
    combing.press(you, { x: 0, y: 0 });
    live(1);
    const from = you.x + you.z;
    live(1, { ahead: 1 });
    seen.along = { holds: skim.holds, free: !combing.still, walked: Math.abs(you.x + you.z - from) > 0.5, right: camera.children[0]?.position.x, small: camera.children[0]?.scale.x, hand: skim.hand && skim.hand.y < you.eye - 0.1 };
    Object.assign(you, { x, z, vx: 0, vz: 0, yaw: sea });
    live(0.2);
    const to = { x: 0.4, y: 0.1 };
    combing.press(you, to);
    live(0.3);
    seen.still = skim.throws;
    live(8);
    const spots = [...rings.all].reverse();
    seen.flight = { best: pouch.best, spots: spots.length, wet: count(), turn: bearing(spots[0]) / -Math.atan(0.4 * camera.aspect * Math.tan(Math.PI / 6)), heard: heard.join(), said: said.slice(1).join(' | '), noises: noises.length, empty: !camera.children.length && !combing.busy && !skim.holds && !skim.flies };

    // one that you threw no farther than before
    pouch.best = 99;
    pick(0.45);
    combing.press(you, { x: 0, y: 0 });
    live(8);
    seen.second = [said.join(' | '), pouch.best];

    // a round one
    pick(1.4);
    combing.press(you, { x: 0, y: 0 });
    live(6);
    seen.round = [rings.all.length, said.slice(1).join(), heard.includes('plop')];

    // nothing is thrown at whoever lives there
    pick(0.45);
    alive.push({ x: x - 14 * Math.sin(sea), z: z - 14 * Math.cos(sea) });
    combing.press(you, { x: 0, y: 0 });
    live(1.5);
    seen.spared = [said.at(-1), skim.holds, rings.all.length, heard.includes('whoosh')];
    combing.press(you, { x: 0.8, y: 0 });
    live(1.2);
    seen.spared.push(skim.holds, heard.includes('whoosh'));
    alive.length = 0;
    live(6);

    // and you can just let go of it
    pick(1);
    you.yaw = sea + Math.PI;
    live(0.1, { ahead: 0 });
    combing.press(you, { x: 0, y: 0 });
    live(1);
    said.length = 0;
    combing.press(you);
    live(2);
    const [dropped] = lies().sort((a, b) => Math.hypot(a.x - you.x, a.z - you.z) - Math.hypot(b.x - you.x, b.z - you.z));
    seen.fell = { near: dropped && Math.hypot(dropped.x - you.x, dropped.z - you.z) < 1.2, said: said.length, busy: combing.busy, holds: skim.holds };
    you.pitch = -1.1;
    you.yaw = Math.atan2(you.x - dropped.x, you.z - dropped.z);
    live(0.1);
    seen.again = combing.press(you, at(dropped));
    live(3);
    seen.again &&= camera.children.length === 1;
    seen.strange = [...new Set(all.join(''))].filter((letter) => !/[ /|]/.test(letter) && !GLYPHS[letter]).join(' ');
    return seen;
  });
  const { took, along, flight, second, round, spared, fell } = seen, often = /^(twice|\w+ times)(, your best)?$/;
  check('you pick one up, and hear that it is a good one', took[0] && took[2] === 1 && /^pebble \/ (flat and round|.*made for skipping)/.test(took[1]), took[1]);
  check('and take it along in your right hand', along.holds && along.free && along.walked && along.right > 0 && along.small < 1.3 && along.hand);
  check('you stand still while you throw', seen.still);
  check('it skips to where you pointed, and rings run out from every place', flight.spots > 2 && flight.wet && flight.turn > 0.8 && flight.turn < 1.2, `${flight.spots} rings`);
  check('each touch sounds, and the last one is a splash', /^pick,whoosh,(skip,)+plop$/.test(flight.heard) && flight.noises === flight.spots, flight.heard.replaceAll('skip,', '·'));
  check('then you are told how often', flight.empty && flight.best === flight.spots - 1 && often.test(flight.said) && flight.said.endsWith('your best'), flight.said);
  check('your best throw is kept, and of the next stone you hear no more than its name', second[1] === 99 && /^pebble \| (twice|\w+ times)$/.test(second[0]), second[0]);
  check('a round one goes straight down', round[0] === 1 && !round[1] && round[2], round[1]);
  check('you throw nothing at an animal', spared[0] === 'somebody lives there' && spared[1] && !spared[2] && !spared[3] && !spared[4] && spared[5], spared[0]);
  check('and may let go of it, and pick it up again', fell.near && !fell.said && !fell.busy && !fell.holds && seen.again);
  check('there is a letter for all that is said', !seen.strange, seen.strange);
}

/** The app itself, on a phone: one tap to pick it up, one to throw it. */
async function phone(browser, url) {
  const context = await browser.newContext({ viewport: { width: 300, height: 480 }, hasTouch: true, isMobile: true }), page = await context.newPage();
  page.on('pageerror', (e) => check('no errors', false, e.message));
  page.on('console', (message) => { if (message.type() === 'error') check('no errors', false, message.text().slice(0, 300)); });
  await page.route('**/src/pace.js', (route) => route.fulfill({ contentType: 'text/javascript', body: 'export const makePace = () => ({ quality: 0.3, restart() {}, look() {}, lap() {} });' }));

  // where a flat stone lies with water beyond it
  const place = await page.context().newPage().then(async (blank) => {
    await blank.route('**/src/{main,hud}.js', (route) => route.fulfill({ contentType: 'text/javascript', body: 'export const hud = { start() {} };' }));
    await blank.goto(url);
    const found = await blank.evaluate(async () => {
      const { makeStrewn, isFlat } = await import('/src/strewn.js'), { land, landWaves, shared } = await import('/src/world.js'), { water } = await import('/src/water.js'), { shore } = await import('/src/stone.js'), strewn = makeStrewn();
      for (let k = 0; k < 400; k++) {
        let x = -30 + 0.4 * k * Math.cos(2.4 * k), z = 330 + 0.4 * k * Math.sin(2.4 * k);
        for (let n = 0; n < 40; n++) { const [h, gx, gz] = land.survey(x, z), steep = Math.hypot(gx, gz) + 1e-3, by = Math.max(-3, Math.min(3, (0.24 - h) / steep)); x += by * gx / steep; z += by * gz / steep; }
        landWaves.observe(x, z, 0); water.observe(x, z, 0);
        strewn.gather({ x, z }, [], () => false, 0);
        const [, gx, gz] = land.survey(x, z), yaw = Math.atan2(gx, gz), near = strewn.about({ x, z }, 4);
        const [stone] = near.filter((thing) => isFlat(thing) && thing.size > 0.9 && near.every((other) => other === thing || Math.hypot(other.x - thing.x, other.z - thing.z) > 0.5));
        if (!stone) continue;
        const you = { x: stone.x + 1.7 * Math.sin(yaw), z: stone.z + 1.7 * Math.cos(yaw) };
        landWaves.observe(you.x, you.z, 0);
        if (shore(yaw) > 14 || land.at(0, 0)[0] < 0.2) continue;
        return { ...you, yaw, down: Math.atan2(land.at(0, 0)[0] + 1.68 - stone.h, 1.7) };
      }
      return null;
    });
    await blank.close();
    return found;
  });
  if (!place) return check('there is a flat stone near the water', false);
  const main = readFileSync(join(__dirname, '../src/main.js'), 'utf8').replace('const visit = { begun: undefined };', (line) => `${line} Object.assign(globalThis, { skim, combing, hud });`);
  await page.route('**/src/main.js', (route) => route.fulfill({ contentType: 'text/javascript', body: main }));
  await page.addInitScript((kept) => { if (!localStorage.getItem('standing-wave')) localStorage.setItem('standing-wave', kept); }, JSON.stringify({ dug: ['0,0'], found: {}, kept: [], at: place, time: 1000 }));
  await page.goto(url);
  await page.evaluate(async () => {
    globalThis.shared = (await import('/src/world.js')).shared;
    globalThis.pouch = (await import('/src/buried.js')).pouch;
  });
  const until = (what, seconds) => page.waitForFunction(what, null, { timeout: 1000 * seconds, polling: 100 }).then(() => true, () => false);
  await page.waitForFunction(() => shared.uTime.value > 0 && shared.uEye.value[1] !== 1.7, null, { timeout: 150000, polling: 100 });
  /** Lets time go by: so many seconds, and frames, for on a busy machine those are few. */
  const wait = (seconds) => page.evaluate((seconds) => new Promise((done) => { let left = 10 * seconds; const end = performance.now() + 1000 * seconds, frame = () => (--left > 0 || performance.now() < end ? requestAnimationFrame(frame) : done()); frame(); }), seconds);
  await wait(1.5);
  await page.touchscreen.tap(150, 240);
  await wait(3.5);
  await page.touchscreen.tap(150, 240 + 300 * Math.tan(place.down - 0.35)); // see comb.cjs
  const picked = await until(() => combing.still && !hud.quiet, 30);
  await wait(1.2);
  await page.touchscreen.tap(150, 200);
  const thrown = await until(() => skim.flies, 30) && await until(() => pouch.best > 0, 60);
  check('on a phone, a tap picks up a stone and another one throws it', picked && thrown, `${await page.evaluate(() => pouch.best)} skips`);
}

(async () => {
  const { serve } = await import('../tools/serve.mjs');
  const { server, url } = await serve(), browser = await chromium.launch();
  await Promise.all([flights(), hands(browser, url), phone(browser, url)]);
  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})();
