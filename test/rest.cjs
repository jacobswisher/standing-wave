// Sitting in the sand: whether you get down and up again, and whether all that lives here gets used to you, but only as
// long as you keep still. And whether whoever stays until the sun is gone sees its last light.
const { chromium } = require('playwright');

let failed = 0;
const check = (name, ok, detail = '') => {
  failed += !ok;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail && ` (${detail})`}`);
};
const PLACE = { x: -14.4, z: 343 };      // on a beach with crabs in it, and the sea to the west

/** Some minutes among the animals, without a picture. */
async function company(browser, url) {
  const page = await browser.newPage();
  page.on('pageerror', (e) => check('no errors', false, e.message));
  await page.route('**/src/{main,hud}.js', (route) => route.fulfill({ contentType: 'text/javascript', body: 'export const hud = { start() {} };' }));
  await page.goto(url);
  const seen = await page.evaluate(async (place) => {
    const [{ makeRest }, { makeBirds }, { makeCrabs }, { makeLandmarks }, { makeTrees }, { makeWalker }, { water }, { hours }, { weather }, { land }, { slide }] =
      await Promise.all(['rest', 'birds', 'crabs', 'landmarks', 'trees', 'walker', 'water', 'hours', 'weather', 'world', 'places'].map((name) => import(`/src/${name}.js`)));
    const said = [], seats = [], digging = { level() {} }, DT = 1 / 30;
    const rest = makeRest({ say: ({ text }) => said.push(text) }, () => null, { seat: (...where) => seats.push(where) });
    const { you, step } = makeWalker({ ...place, yaw: 0.9 }), birds = makeBirds(), crabs = makeCrabs(), landmarks = makeLandmarks(), trees = makeTrees();
    hours.time = 700;                    // a dry morning
    hours.step(0, false);
    const seen = { rain: weather.rain, wet: 0, fastest: 0, steps: 0, sideways: 0, ran: 0 }, far = ({ x, z }) => Math.hypot(x - you.x, z - you.z), about = () => crabs.holes.filter(({ crab }) => crab.mode === 'out').map(({ crab }) => crab);
    let t = 1000;
    /** `seconds` of life; tells how near the bravest of each kind came. */
    function live(seconds, wish = () => ({})) {
      const near = { crab: Infinity, gull: Infinity, sanderling: Infinity }, begun = t;
      for (const end = t + seconds; t < end; t += DT) {
        const { ahead = 0, aside = 0 } = wish(), were = new Map(crabs.holes.map(({ crab }) => [crab, [crab.x, crab.z]]));
        step({ turn: 0, tilt: 0, ahead: rest.still ? 0 : ahead, aside: rest.still ? 0 : aside }, DT, t, t, landmarks.solid, landmarks.floor);
        rest.step(you, { ahead, aside }, false, DT, t);
        landmarks.gather(you, t);
        trees.gather(you.x, you.z, t);
        birds.step(you, landmarks.near, trees.near, t, DT);
        crabs.step(you, t, DT);
        for (const { crab } of crabs.holes) {
          const [x, z] = were.get(crab) ?? [crab.x, crab.z], dx = crab.x - x, dz = crab.z - z, went = Math.hypot(dx, dz) / DT;
          seen.fastest = Math.max(seen.fastest, went);
          if (went > 0.3) { seen.ran++; seen.sideways += Math.abs(dx * Math.cos(crab.way) + dz * Math.sin(crab.way)) / DT < 0.5 * went; }
          if (crab.up < 0.5) continue;
          const ground = land.at(crab.x - you.x, crab.z - you.z)[0];
          seen.steps++;
          seen.wet += water.at(crab.x - you.x, crab.z - you.z, ground)[0] > ground + 0.005;
        }
        if (t < begun + 3) continue;     // whoever was here before has had time to leave
        for (const crab of about()) near.crab = Math.min(near.crab, far(crab));
        for (const gull of birds.gulls) if (gull.mode === 'sat') near.gull = Math.min(near.gull, far(gull));
        if (birds.flock.mode === 'feeding') for (const one of birds.flock.birds) near.sanderling = Math.min(near.sanderling, far(one));
      }
      return near;
    }

    live(1);
    // after the nearest crab, wherever it runs
    seen.chase = live(45, () => { const [crab] = about().sort((a, b) => far(a) - far(b)); if (crab) you.yaw = Math.atan2(you.x - crab.x, you.z - crab.z); return { ahead: 1 }; });

    Object.assign(you, place, { vx: 0, vz: 0, yaw: 0.9 });
    live(1);
    rest.toggle(you, digging);
    live(2);
    seen.down = { sat: you.sat, kneel: you.kneel, lean: you.lean, pace: you.pace, still: rest.still, at: far(place) };
    seen.sitting = live(130);
    seen.quiet = you.quiet;
    seen.seats = [seats.length];
    seen.leaving = live(8, () => ({ ahead: 1 }));
    seen.seats.push(seats.length);
    seen.gone = { sat: you.sat, kneel: you.kneel, lean: you.lean, busy: rest.busy, pace: you.pace, quiet: you.quiet };

    // in the water, and where the waves only get now and then
    const wade = slide([place.x, place.z], -0.25, [0.005, 0.5], 40), edge = slide([place.x, place.z], 0.075, [0.005, 0.5], 40);
    Object.assign(you, { x: wade.x, z: wade.z, vx: 0, vz: 0 });
    live(1);
    rest.toggle(you, digging);
    seen.wading = [rest.busy, said.splice(0).join()];
    Object.assign(you, { x: edge.x, z: edge.z });
    for (let k = 0; k < 400 && !rest.busy; k++) { live(0.1); if (you.depth < 0.01) rest.toggle(you, digging); }
    said.length = 0;
    const from = t;
    while (rest.still && t < from + 60) live(0.1);
    seen.found = [t - from, said.length];
    return seen;
  }, PLACE);
  const { chase, down, sitting, leaving, gone } = seen, m = (x) => `${x.toFixed(1)} m`;
  check('you sit down where you stand, and cannot walk away sitting', down.sat === 1 && down.still && down.kneel > 0.8 && down.lean < -0.2 && down.at < 0.05 && down.pace < 0.01, `${(100 * down.kneel).toFixed(0)} cm lower`);
  check('whoever wants to walk gets up', gone.sat === 0 && !gone.busy && Math.abs(gone.kneel) < 1e-6 && Math.abs(gone.lean) < 1e-6 && gone.pace > 1.2, `${gone.pace.toFixed(1)} m/s`);
  check('and leaves a mark in the sand', seen.seats.join() === '0,1');
  check('nobody sits down in the water', !seen.wading[0] && seen.wading[1] === 'too wet to sit here');
  check('and a wave that finds you gets you up', seen.found[0] < 60 && !seen.found[1], `after ${seen.found[0].toFixed(0)} s`);
  check('crabs are gone before you are there', chase.crab > 4 && leaving.crab > 4, m(Math.min(chase.crab, leaving.crab)));
  check('but come out if you keep still', sitting.crab < 3.6 && sitting.crab > 0.8 && seen.quiet > 0.95, m(sitting.crab));
  check('gulls come to have a look, and sanderlings pass closer', sitting.gull < 5 && sitting.gull > 1.6 && sitting.sanderling < 9 && sitting.sanderling > 0.8 && !seen.rain, `${m(sitting.gull)}, ${m(sitting.sanderling)}`);
  check('until you move', leaving.gull > 5 && gone.quiet < 0.1, m(leaving.gull));
  check('crabs run sideways, and not into the sea', seen.sideways / seen.ran > 0.97 && seen.fastest < 2.6 && seen.wet / seen.steps < 0.001, `${(100 * seen.sideways / seen.ran).toFixed(0)} % of ${seen.ran} steps, ${seen.fastest.toFixed(1)} m/s at most`);
}

/** The app itself, on a phone: a tap on the little figure, and the last of the sun. */
async function sunset(browser, url) {
  const SIZE = 300, page = await (await browser.newContext({ viewport: { width: SIZE, height: SIZE }, hasTouch: true, isMobile: true })).newPage();
  page.on('pageerror', (e) => check('no errors', false, e.message));
  const time = 1330, { hours } = await import('../src/hours.js'), { shared } = await import('../src/world.js');
  hours.time = 1341.6;
  hours.step(0, false);
  const [x, , z] = shared.uSun.value, at = { ...PLACE, yaw: Math.atan2(-x, -z) }; // facing it
  await page.addInitScript((kept) => localStorage.setItem('standing-wave', kept), JSON.stringify({ dug: ['0,0'], found: {}, kept: [], at, time }));
  await page.route('**/src/pace.js', (route) => route.fulfill({ contentType: 'text/javascript', body: 'export const makePace = () => ({ quality: 0.6, restart() {}, look() {}, lap() {} });' }));
  await page.goto(url);
  // where your eyes are, how the sun stands, and what the app has made of a tap
  const until = (what) => page.waitForFunction(what, null, { timeout: 150000, polling: 100 });
  await page.evaluate(async () => { [globalThis.shared, globalThis.hours] = [(await import('/src/world.js')).shared, (await import('/src/hours.js')).hours]; });
  await until(() => shared.uTime.value > 0 && shared.uEye.value[1] !== 1.7);
  await page.waitForTimeout(1500);
  await page.touchscreen.tap(150, 150); // to begin
  await page.waitForTimeout(500); // (your eyes are on their way down to the sand still)
  const high = await page.evaluate(() => (globalThis.eye = shared.uEye.value[1]));
  await page.touchscreen.tap(34, 90);
  const down = await until(() => shared.uEye.value[1] < eye - 0.8).then(() => page.evaluate(() => shared.uEye.value[1]), () => high);
  check('on a phone, a tap on the little figure sits you down', down < high - 0.8, `${(100 * (high - down)).toFixed(0)} cm`);

  await page.addStyleTag({ content: 'body > canvas ~ canvas { visibility: hidden !important }' }); // without the words
  /** The picture at a time that stands still: how green it gets just over the horizon. */
  const greenest = async (time) => {
    await page.evaluate((time) => Object.defineProperty(hours, 'time', { configurable: true, get: () => time, set() {} }), time);
    await page.evaluate(() => new Promise((done) => { let n = 0; const f = () => (++n > 3 ? done() : requestAnimationFrame(f)); f(); }));
    const png = (await page.screenshot({ timeout: 150000 })).toString('base64');
    return page.evaluate(async ({ png, SIZE }) => {
      const pen = new OffscreenCanvas(SIZE, SIZE).getContext('2d');
      pen.drawImage(await createImageBitmap(new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))])), 0, 0);
      const { data } = pen.getImageData(0.4 * SIZE, 0.35 * SIZE, 0.2 * SIZE, 0.3 * SIZE);
      let most = -255;
      for (let i = 0; i < data.length; i += 4) most = Math.max(most, data[i + 1] - Math.max(data[i], data[i + 2]));
      return most;
    }, { png, SIZE });
  };
  const [before, flash, after] = [await greenest(1336), await greenest(1341.6), await greenest(1350)];
  check('the last light of the sun is green', flash > 15 && flash > 2.5 * Math.max(before, after), `${before}, ${flash}, ${after}`);
  await page.evaluate(() => { delete hours.time; hours.time = 1351; });
  await page.touchscreen.tap(150, 150);
  await until(() => shared.uEye.value[1] > eye - 0.05).then(() => check('and any tap gets you up again', true), () => check('and any tap gets you up again', false));
}

(async () => {
  // the colours of the sun, over four days
  const { hours, DAY } = await import('../src/hours.js'), { shared } = await import('../src/world.js'), { weather } = await import('../src/weather.js');
  const flashes = [];
  let wrong = 0, last = 0, noon = 1000, dusk = 0;
  for (let time = 700; time < 700 + 4 * DAY; time += 0.25) {
    hours.time = time;
    hours.step(0, false);
    const [, bright, nm, flash] = shared.uEmber.value, high = shared.uSun.value[1];
    if (high > 0.13 && weather.gloom < 0.01) noon = Math.min(noon, bright - (nm - 300));
    if (Math.abs(high) < 0.005 && weather.gloom < 0.01) dusk = Math.max(dusk, bright);
    if (high < 0.01) wrong += nm < 420;
    if (flash > 1) { if (time > last + 1) flashes.push([time, 0]); flashes.at(-1)[1] += 0.25; last = time; wrong += weather.gloom > 0.87 || hours.mist > 0.82; }
  }
  check('a high sun is white, a low one red and dim enough to look at', noon > 23 && dusk < 4 && !wrong);
  check('it ends in green, for a few seconds of a clear evening or morning', flashes.length >= 4 && flashes.every(([, long]) => long > 1.5 && long < 7), `${flashes.length} times in four days, ${Math.max(...flashes.map(([, long]) => long)).toFixed(0)} s`);

  const { serve } = await import('../tools/serve.mjs');
  const { server, url } = await serve(), browser = await chromium.launch();
  await Promise.all([company(browser, url), sunset(browser, url)]);
  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})();
