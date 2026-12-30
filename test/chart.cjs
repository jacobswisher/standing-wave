// The map: whether it shows what you have seen and nothing else, goes where fingers take it, and leads you where you want to go.
const { chromium } = require('playwright');

let failed = 0;
const check = (name, ok, detail = '') => {
  failed += !ok;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail && ` (${detail})`}`);
};

(async () => {
  const { serve } = await import('../tools/serve.mjs');
  const { server, url } = await serve();
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
  const page = await context.newPage(), touch = await context.newCDPSession(page);
  page.on('pageerror', (e) => check('no errors', false, e.message));
  page.on('console', (m) => { if (m.type() === 'error') check('nothing to complain about', false, m.text().slice(0, 300)); });
  await page.route('**/src/main.js', (route) => route.fulfill({ contentType: 'text/javascript', body: 'export {};' }));
  await page.goto(url);

  const facts = await page.evaluate(async () => {
    const names = ['chart', 'hud', 'input', 'known', 'buried', 'psi', 'world', 'places', 'isle', 'later', 'hours'];
    const [{ makeChart, wayTo }, { hud }, { makeInput }, known, { keep, pouch }, { vacuum }, { land, shared }, { placesNear }, { LANDS, landOf }, { addUp }, { hours }] = await Promise.all(names.map((name) => import(`/src/${name}.js`)));
    const { WebGLRenderer } = await import('three');
    Object.assign(globalThis, { hud, pouch, known, land, vacuum, landOf, LANDS, placesNear, hours, keep });
    vacuum.amplitude = shared.uPsi.value = 1;
    const heard = globalThis.heard = [], renderer = new WebGLRenderer(), chart = globalThis.chart = makeChart(hud, () => ({ leaf: (what) => heard.push(what) }));
    const you = globalThis.you = { x: -16.8, z: 348, yaw: 0.4 }, input = makeInput(hud, () => hud.hush());
    hud.start();
    document.body.append(...chart.canvases);
    shared.uPlace.value[0] = you.x; shared.uPlace.value[1] = you.z;
    const { soils } = await import('/src/soil.js');
    const waves = await import('/src/world.js');
    let last = performance.now();
    globalThis.walks = false;
    (function frame() { // as main.js does it
      const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000), wish = input(dt);
      last = now;
      shared.uPsi.value = vacuum.amplitude;
      if (wish.chart) chart.toggle(you);
      if (chart.open && wish.dig) chart.press(you, wish.dig);
      chart.step(you, wish.leaf, walks, dt);
      waves.landWaves.observe(you.x, you.z, 0);
      soils.observe(you.x, you.z, 0);
      addUp(0.01);
      hud.faces = you.yaw;
      hud.goal = pouch.goal && { turn: 0, far: 100 };
      chart.paint(renderer);
      requestAnimationFrame(frame);
    }());

    const seen = known.unfold(''), eye = land.survey(you.x, you.z)[0] + 1.7, out = {};
    out.sight = [[you.x, you.z, eye], [1073, 310, land.survey(1073, 310)[0] + 1.7], [you.x, you.z, eye + 40]].map((at) => known.sight(...at));
    out.fresh = [known.look(seen, you.x, you.z, out.sight[0]), known.look(seen, you.x, you.z, out.sight[0])];
    out.round = known.unfold(known.fold(seen)).every((v, n) => v === seen[n]) && !known.unfold('').some(Boolean);
    for (const _ of known.count());
    out.small = known.share(seen);
    // all that can be walked to is on the sheet, and somebody who has been everywhere has seen all of it
    const { south, west, cell, rows, columns } = known.SHEET;
    let rim = 0;
    for (let i = 0; i < rows; i++) for (let j = 0; j < columns; j++) if ((!i || !j || i === rows - 1 || j === columns - 1) && land.survey(south + cell * (i + 0.5), west + cell * (j + 0.5))[0] > -1.4) rim++;
    out.rim = rim;
    out.all = known.share(new Uint8Array(rows * columns).fill(1));
    out.hearts = LANDS.filter((name) => name !== 'shore' && landOf(...known.heart(name)) !== name);
    out.ways = [[0, 1000], [1000, 0], [-40, 40], [0, -7]].map(([dx, dz]) => wayTo(dx, dz));
    known.look(pouch.seen, you.x, you.z, 300);
    const [one] = placesNear(you.x, you.z, 250);
    pouch.places.push([one.key, one.kind]);
    out.place = [one.x, one.z];
    return out;
  });
  check('you see farther from a dune, and farthest from a kite', facts.sight[0] > 80 && facts.sight[1] > 1.8 * facts.sight[0] && facts.sight[2] > facts.sight[1], facts.sight.map((m) => `${m.toFixed(0)} m`).join(', '));
  check('what you have seen is remembered, once', facts.fresh[0] > 20 && facts.fresh[1] === 0 && facts.round);
  check('that is little of the island at first, and all of it in the end', facts.small > 0 && facts.small < 0.02 && facts.all === 1, `${(100 * facts.small).toFixed(2)} of 100 parts`);
  check('nothing that you can walk to is beside the sheet', facts.rim === 0);
  check('the name of each land stands on it', !facts.hearts.length, facts.hearts.join());
  check('ways are told in words', facts.ways.join() === '1000 m to the east,1000 m to the north,60 m to the south east,10 m to the west', facts.ways.join(', '));

  const wait = (ms) => page.waitForTimeout(ms), tap = async (x, y) => { await page.touchscreen.tap(x, y); await wait(120); };
  const fingers = (type, ...at) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: at.map(([x, y], id) => ({ x, y, id })) });
  /** What is on the sheet at some places of the screen, 0..255 each. */
  const colours = (...at) => page.evaluate((at) => {
    const [sheet] = chart.canvases, { left, top, width } = sheet.getBoundingClientRect(), by = sheet.width / width;
    return at.map(([x, y]) => [...sheet.getContext('2d').getImageData(Math.round((x - left) * by), Math.round((y - top) * by), 1, 1).data]);
  }, at);
  const drawn = () => page.waitForFunction(() => { const one = chart.canvases[0]; return one.width > 50 && chart.settled; }, null, { timeout: 40000 });
  /** Where something on the island is on the screen. */
  const spot = (x, z) => page.evaluate(([x, z]) => chart.where(x, z), [x, z]);

  await tap(195, 700);                                                    // begins
  const [signX, signY] = [390 - 37, 137];
  await tap(signX, signY);
  await drawn();
  const home = await spot(-16.8, 348), far = await spot(1500, 2300), sea = await spot(-1950, 0), [near, blank, out] = await colours([home[0] + 14, home[1] - 9], far, sea);
  const paper = (rgb) => Math.abs(rgb[0] - 244) < 12 && Math.abs(rgb[1] - 236) < 12 && Math.abs(rgb[2] - 216) < 14;
  check('a tap on the needle unfolds it', await page.evaluate(() => chart.open && hud.charts && heard.at(-1) === true));
  check('it is blank where you have not been', paper(blank) && paper(out) && !paper(near), `${near.slice(0, 3)} at home, ${blank.slice(0, 3)} far away`);

  // the picture is computed by the graphics card, and what you walk on is not: they have to agree
  await page.evaluate(() => { globalThis.mine = pouch.seen.slice(); pouch.seen.fill(1); chart.grow(); });
  await drawn();
  await wait(600);
  const where = await page.evaluate(async ([px, pz]) => {
    const { rests, lands } = await import('/src/isle.js'), out = [];
    for (let n = 0; out.length < 260 && n < 9000; n++) {
      const [x, z] = [-1900 + 3600 * ((n * 0.7548) % 1), -250 + 3000 * ((n * 0.5698) % 1)], shares = lands(x, z), all = [[0, 0], [22, 0], [-22, 0], [0, 22], [0, -22]].map(([a, b]) => land.survey(x + a, z + b)[0] - Math.max(0, rests(x, z)[0]));
      if (Math.max(shares[5], shares[8], shares[6]) > 0.02 || !(all.every((h) => h > 0.5) || all.every((h) => h < -0.5))) continue; // salt and shallow water are both pale
      const [sx, sy] = chart.where(x, z);
      if (Math.hypot(px - x, pz - z) > 200 && Math.hypot(x + 16.8, z - 348) > 220 && Math.hypot(x - 1700, z - 2700) > 260) out.push([sx, sy, all[0] < 0]);
    }
    return out;
  }, facts.place);
  const wet = (await colours(...where)).map(([r, , b]) => b > r + 10), wrong = where.filter(([, , under], n) => under !== wet[n]).length;
  check('where it shows water there is water, and land where there is land', wrong <= 0.03 * where.length && where.some(([, , under]) => under) && where.length > 200, `${wrong} of ${where.length} are not`);
  await page.evaluate(() => { pouch.seen.set(mine); chart.grow(); });

  // two fingers make it larger, about where they are
  const [x, y] = home;
  await fingers('touchStart', [x - 20, y], [x + 20, y]);
  for (let n = 1; n <= 8; n++) { await fingers('touchMove', [x - 20 - 6 * n, y], [x + 20 + 6 * n, y]); await wait(30); }
  await fingers('touchEnd');
  await wait(200);
  const after = await spot(-16.8, 348), [ax] = await spot(-16.8, 448), [bx] = await spot(-16.8, 348);
  const grown = (ax - bx) / ((await page.evaluate(() => chart.scale(1))) * 100);
  check('two fingers make it larger, about where they are', grown > 2.4 && grown < 4.4 && Math.hypot(after[0] - x, after[1] - y) < 25, `${grown.toFixed(2)} times`);
  await fingers('touchStart', [200, 420]);
  for (let n = 1; n <= 8; n++) { await fingers('touchMove', [200 - 8 * n, 420 - 5 * n]); await wait(30); }
  await fingers('touchEnd');
  await wait(200);
  const moved = await spot(-16.8, 348);
  check('one finger moves it', Math.abs(moved[0] - after[0] + 64) < 6 && Math.abs(moved[1] - after[1] + 40) < 6, `${(moved[0] - after[0]).toFixed(0)}, ${(moved[1] - after[1]).toFixed(0)} px`);
  check('and neither is a tap', await page.evaluate(() => pouch.goal === null && chart.open));

  // a goal
  const place = await spot(...facts.place);
  await tap(place[0] + 6, place[1] - 6);
  const goal = await page.evaluate(() => pouch.goal);
  check('a tap on a place is where you want to go', goal && Math.hypot(goal[0] - facts.place[0], goal[1] - facts.place[1]) < 1 && /[a-z]/.test(goal[2]), `${goal}`);
  await wait(300);
  await tap(place[0], place[1] - 4);
  check('another tap, and you do not any more', await page.evaluate(() => pouch.goal === null));
  const [px, py] = [230, 330];
  await tap(px, py);
  const free = await page.evaluate(() => pouch.goal), back = free && await spot(free[0], free[1]);
  check('or you go anywhere else', free?.length === 2 && Math.hypot(back[0] - px, back[1] - py) < 2, `${free}`);
  await page.evaluate(() => { [you.x, you.z] = pouch.goal; });
  await wait(200);
  check('once you are there, you are there', await page.evaluate(() => pouch.goal === null));

  // it goes away
  await tap(195, 40);
  await wait(700);
  check('a tap beside it folds it up', await page.evaluate(() => !chart.open && !chart.busy && !hud.charts && chart.canvases.every(({ style }) => style.display === 'none')));
  await tap(signX, signY);
  await wait(300);
  await page.evaluate(() => { walks = true; });
  await wait(700);
  check('and so does whoever walks on', await page.evaluate(() => { walks = false; return !chart.open && !chart.busy; }));

  // nothing of it is left in the vacuum, and little of it at night
  await tap(signX, signY);
  await drawn();
  await wait(700);
  const light = (list) => list.reduce((sum, [r, g, b, a]) => sum + (r + g + b) * a / 255, 0), spots = Array.from({ length: 40 }, (_, n) => [60 + 7 * n, 200 + 9 * n]);
  const day = light(await colours(...spots));
  await page.evaluate(() => { hours.time = 1600; hours.step(0.001, false); });
  await wait(300);
  const night = light(await colours(...spots));
  await page.evaluate(() => { vacuum.amplitude = 0; });
  await wait(300);
  const none = light(await colours(...spots));
  check('at night there is less light on it, and in the vacuum none', night < 0.75 * day && night > 0.2 * day && none === 0, `${(night / day).toFixed(2)}, ${none}`);

  // what another visit finds
  await page.evaluate(() => { vacuum.amplitude = 1; pouch.goal = [10, 20, 'a door']; pouch.lands.push('salt'); keep({ x: 1, z: 2, yaw: 0 }); });
  await page.reload();
  const again = await page.evaluate(async () => { const { pouch } = await import('/src/buried.js'); return { seen: pouch.seen.reduce((sum, v) => sum + v, 0), goal: pouch.goal, lands: pouch.lands }; });
  check('it is all there the next time', again.seen > 250 && again.goal.join() === '10,20,a door' && again.lands.join() === 'shore,salt', `${again.seen} squares`);
  await page.evaluate(() => { localStorage.setItem('standing-wave', JSON.stringify({ dug: ['1,2'], found: { nail: 2 }, places: [['0,1', 'jetty']] })); });
  await page.reload();
  check('and who comes with an old pouch begins with a blank one', await page.evaluate(async () => { const { pouch } = await import('/src/buried.js'); return !pouch.seen.some(Boolean) && pouch.seen.length > 1e4 && pouch.lands.join() === 'shore' && pouch.goal === null; }));

  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})();
