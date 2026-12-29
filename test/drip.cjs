// Castles of dripped sand: whether towers grow and stand, whether you can build with a finger and with a mouse, and what the
// tide, the rain, feet and another visit make of them.
const { chromium } = require('playwright');

let failed = 0;
const check = (name, ok, detail = '') => {
  failed += !ok;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail && ` (${detail})`}`);
};
const cm = (v) => `${(100 * v).toFixed(1)} cm`;

/** The sand alone. */
async function towers() {
  const { CELL, HIGHEST, N, pack, Towers, unpack } = await import('../src/towers.js'), { scatter } = await import('../src/psi.js');
  let count = 0;
  const pour = (sand, x, z, many) => { for (let n = 0; n < many; n++) { const a = 6.283 * scatter(++count * 1.31), r = 0.006 * scatter(count * 2.7); sand.drop(x + r * Math.cos(a), z + r * Math.sin(a), 0.0085 + 0.008 * scatter(count * 3.3)); } };
  const one = new Towers(), grown = [];
  for (const many of [60, 120, 420]) { pour(one, 0, 0, many); grown.push(one.most); }
  check('a tower grows, ever more slowly', grown[0] > 0.09 && grown[1] > grown[0] + 0.03 && grown[2] > 0.25 && grown[2] < HIGHEST, grown.map(cm).join(', '));
  // how wide it is half way up, and at its foot
  const wide = (sand, share) => { let r = 0; while (Array.from({ length: 16 }, (_, n) => sand.at(r * Math.cos(n * 0.393), r * Math.sin(n * 0.393))).some((h) => h > share * sand.most)) r += 0.002; return r; };
  check('and is slim, with a foot', one.most / wide(one, 0.02) > 2.2 && wide(one, 0.5) < 0.6 * wide(one, 0.02), `${cm(wide(one, 0.5))} from its middle half way up, ${cm(wide(one, 0.02))} at its foot`);
  const { high } = one, most = high.reduce((sum, v) => Math.max(sum, v), 0), [i0, i1, j0, j1] = one.box;
  let outside = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if ((i < i0 || i > i1 || j < j0 || j > j1) && high[i + N * j]) outside++;
  check('it knows how high it is, and how wide', Math.abs(most - one.most) < 1e-6 && !outside, `${outside} outside`);
  // knobbly: up along a flank it does not go evenly
  const flank = Array.from({ length: 24 }, (_, n) => one.at(0.012 + 0.0015 * n, 0)), steps = flank.slice(1).map((h, n) => flank[n] - h);
  check('it has warts', steps.filter((v, n) => n && v < steps[n - 1]).length > 4 && Math.max(...steps) > 2.5 * Math.min(...steps));

  const back = unpack(JSON.parse(JSON.stringify(pack(one)))), off = back.high.reduce((sum, v, n) => Math.max(sum, Math.abs(v - high[n])), 0);
  check('it can be kept in a few letters', off < 6e-6 && Math.abs(back.most - one.most) < 6e-6 && JSON.stringify(pack(one)).length < 5e4 && unpack(pack(new Towers())).box === null, `${(JSON.stringify(pack(one)).length / 1000).toFixed(0)} kB`);

  // water on one side only
  const two = new Towers();
  for (const side of [-1, 1]) pour(two, 0.2 * side, 0, 150);
  const [low, dry] = [-0.2, 0.2].map((x) => two.at(x, 0)), was = two.high.slice();
  for (let n = 0; n < 15; n++) two.soak([0, -5, 0]);
  const same = two.high.every((h, n) => n % N < N / 2 + 12 || h === was[n]);
  check('water takes what it reaches, and nothing else', two.at(-0.2, 0) < 0.7 * low && same, `${cm(low)} to ${cm(two.at(-0.2, 0))}; ${cm(dry)} to ${cm(two.at(0.2, 0))}`);
  const rough = (sand) => { let sum = 0; for (let x = -0.24; x < -0.16; x += CELL) sum += Math.abs(sand.at(x + CELL, 0) - 2 * sand.at(x, 0) + sand.at(x - CELL, 0)); return sum / sand.at(-0.2, 0); };
  check('the warts first', rough(two) < 0.5 * rough({ at: (x, z) => was[Math.round(x / CELL + (N - 1) / 2) + N * Math.round(z / CELL + (N - 1) / 2)] }));
  let left = 0;
  for (; left < 400 && two.box; left++) two.soak([1, 0, 0]);
  check('and in the end all of it', !two.box && two.most === 0 && left > 40, `after ${(left / 10).toFixed(0)} s under water`);
  const flat = new Towers();
  pour(flat, 0, 0, 100);
  for (let n = 0; n < 20; n++) flat.press(0, 0, 0.055, 0.3);
  check('a hand presses it flat', flat.most < 0.01 && flat.press(1, 1, 0.05, 1) === null, cm(flat.most));
}

const HUD = 'export const hud = { start() {} };';
const LOAD = (names) => `Promise.all(${JSON.stringify(['three', ...names.map((name) => `/src/${name}.js`)])}.map((path) => import(path)))`;

/** Building, without a picture. */
async function hands(browser, url) {
  const page = await browser.newPage({ viewport: { width: 800, height: 400 } });
  page.on('pageerror', (e) => check('no errors', false, e.message));
  await page.route('**/src/{main,hud}.js', (route) => route.fulfill({ contentType: 'text/javascript', body: HUD }));
  await page.goto(url);
  const seen = await page.evaluate(async (load) => {
    const [{ PerspectiveCamera, Vector3 }, { makeDrip }, { makeWalker }, { hours, EVENING }, { land }, { makeGround }, { GLYPHS }, { N, unpack }] = await eval(load);
    makeGround();                  // it knows of the light
    const said = [], heard = [], sound = new Proxy({}, { get: (_, name) => () => { heard.push(name); } }), filled = [];
    const hud = { touch: true, writes: false, quiet: true, say: (lines) => said.push(lines.map(({ text }) => text).join(' / ')), hush() {} };
    const camera = new PerspectiveCamera(60, innerWidth / innerHeight, 0.05, 900), DT = 1 / 30, RISING = EVENING + 640 + 400; // a minute before high water
    const make = () => makeDrip(camera, hud, () => sound, { level: (...where) => filled.push(where) });
    let drip = make(), t = 1000, rain = 0;
    const { you, step } = makeWalker({ x: -16.8, z: 340, yaw: 0 });
    /** To where the beach is so high, looking down at the sea. */
    function sit(high) {
      let { x, z } = you;
      for (let n = 0; n < 400; n++) { const [h, gx, gz] = land.survey(x, z), steep = Math.hypot(gx, gz) + 1e-3, by = Math.max(-0.3, Math.min(0.3, (high - h) / steep)); x += by * gx / steep; z += by * gz / steep; }
      const [, gx, gz] = land.survey(x, z);
      Object.assign(you, { x, z, vx: 0, vz: 0, yaw: Math.atan2(gx, gz), pitch: -0.5, sat: 1, kneel: 0.86, lean: -0.24 });
      live(0.1);
    }
    function live(seconds, nib, still = true) {
      for (const end = t + seconds; t < end - 1e-6; t += DT) {
        hours.step(DT, false);
        step({ turn: 0, tilt: 0, ahead: 0, aside: 0 }, DT, t, hours.tide, [], () => -Infinity);
        drip.step(you, { turn: 0, tilt: 0, nib: hud.writes ? nib ?? [] : null }, still, DT, rain);
        nib = null;
        camera.position.set(-you.lean * Math.sin(you.yaw), you.eye - you.kneel, -you.lean * Math.cos(you.yaw));
        camera.rotation.set(you.pitch, you.yaw, 0, 'YXZ');
        camera.updateMatrixWorld();
        drip.gather(you);
      }
    }
    const lift = () => live(1, [{ down: false }]), kept = () => { drip.keep(); return JSON.parse(localStorage.getItem('standing-wave sand')).all.map(({ sand, ...rest }) => ({ ...rest, sand: unpack(sand) })); };
    /** Where the highest place of the newest castle is, m to the right and ahead of you, and how high. */
    function top() {
      const [{ x, z, sand }] = kept(), n = sand.high.indexOf(sand.high.reduce((most, v) => Math.max(most, v), 0)), dx = x + 0.004 * (n % N - 127.5) - you.x, dz = z + 0.004 * (Math.floor(n / N) - 127.5) - you.z;
      return { right: dx * Math.cos(you.yaw) - dz * Math.sin(you.yaw), ahead: -dx * Math.sin(you.yaw) - dz * Math.cos(you.yaw), high: sand.most };
    }
    /** Where on the screen a finger must be for a place on the castle's ground, m to the right of its middle and further from you. */
    function finger(right, further) {
      const { x, z } = drip.at, [a, b] = [Math.cos(you.yaw), Math.sin(you.yaw)], [dx, dz] = [x - you.x + right * a - further * b, z - you.z - right * b - further * a];
      const { x: across, y: up } = new Vector3(dx, land.at(dx, dz)[0], dz).project(camera);
      return { x: across, y: up - (hud.touch ? 112 / innerHeight : 0) };
    }
    const out = {};
    hours.time = EVENING + 160;    // low water
    hours.step(0, false);

    // only where it is damp, and only within reach
    sit(0.7);
    out.dry = [drip.fits(you), drip.press(you, { x: 0, y: 0 })];
    sit(0.3);
    out.damp = [drip.fits(you), drip.press(you, { x: 0, y: 0.9 }), hud.writes];
    // while you still sink down it counts as soon as you sit, unless you get up again
    const early = (sits) => { you.sat = 0.9; const was = drip.press(you, { x: 0, y: -0.2 }); live(0.1, null, sits); const now = hud.writes; you.sat = 1; live(0.1); return [was, now, hud.writes]; };
    out.early = [early(false), early(true)];
    out.press = [drip.press(you, { x: 0, y: -0.2 }), hud.writes, drip.busy, filled.length];
    live(1);
    out.words = said.at(-1);
    // a finger stays where it is: a tower grows, above the finger
    live(0.1, [{ x: 0, y: -0.3, down: true }]);
    const middle = { ...drip.at };
    live(5);
    out.falling = [drip.hand !== null, heard.filter((what) => what === 'drip').length, heard.includes('dip')];
    lift();
    out.tower = top();
    out.high = said.at(-1);
    // a wall, from the left to the right
    for (let n = 0; n <= 60; n++) live(DT * 2, [{ ...finger(-0.27 + 0.009 * n, -0.2), down: true }]);
    lift();
    const [{ sand }] = kept(), along = (from, to) => { const [a, b] = [Math.cos(you.yaw), -Math.sin(you.yaw)], [c, d] = [-Math.sin(you.yaw), -Math.cos(you.yaw)]; let holes = 0; for (let r = from; r <= to; r += 0.01) { let most = 0; for (let s = -0.4; s < -0.05; s += 0.004) most = Math.max(most, sand.at(r * a + s * c, r * b + s * d)); holes += most < 0.004; } return holes; };
    out.wall = [along(-0.2, 0.2), (sand.box[1] - sand.box[0]) * 0.004, (sand.box[3] - sand.box[2]) * 0.004];
    // as far as it goes
    live(0.1, [{ ...finger(0.3, 0), down: true }]);
    live(2, [{ ...finger(1.5, 0), down: true }]);
    out.far = drip.hand && Math.hypot(drip.hand.x + you.x - middle.x, drip.hand.z + you.z - middle.z);
    lift();
    // flat again
    const [a0, b0] = [Math.cos(you.yaw), Math.sin(you.yaw)], on = finger(out.tower.right - (middle.x - you.x) * a0 + (middle.z - you.z) * b0, out.tower.ahead + (middle.x - you.x) * b0 + (middle.z - you.z) * a0);
    live(0.1, [{ ...on, down: true }, { ...on, down: false, wipes: true }]);
    live(3);
    lift();
    out.flat = [out.tower.high, kept()[0].sand.at(out.tower.right * Math.cos(you.yaw) - out.tower.ahead * Math.sin(you.yaw) + you.x - middle.x, -out.tower.right * Math.sin(you.yaw) - out.tower.ahead * Math.cos(you.yaw) + you.z - middle.z)];
    // beside it
    live(0.1, [{ x: 0, y: 0.95, down: true }]);
    out.done = [drip.busy, hud.writes, said.at(-1)];
    live(2);
    out.up = you.pitch;
    out.solid = drip.solid.map(({ dx, dz, girth }) => [Math.hypot(dx, dz), girth]);
    out.covers = [drip.covers(middle.x - you.x, middle.z - you.z), drip.covers(0, 0)];

    // once more, with a mouse that is locked
    hud.touch = false;
    out.again = [drip.press(you, { x: 0, y: -0.7 }), kept().length];
    live(1);
    out.hint = said.at(-1);
    live(0.1, [{ dx: -60, dy: 0, down: false }, { down: true }]);
    live(9);
    lift();
    out.mouse = top();
    live(0.1, [{ dx: 0, dy: -190, down: false }]);
    out.edge = drip.busy;
    live(0.1, [{ dx: 0, dy: -160, down: false }]);
    out.away = [drip.busy, said.at(-1)];

    // another visit
    const before = kept()[0].sand, second = make();
    drip = second;
    live(0.1);
    const after = kept()[0]?.sand ?? JSON.parse(localStorage.getItem('standing-wave sand')).all.map((one) => unpack(one.sand))[0];
    out.visit = [drip.solid.length, before.high.every((v, n) => Math.abs(v - after.high[n]) < 2e-5), drip.built];

    // somebody steps on it; it rains; the sea comes
    const share = () => { drip.tread(1e3, 1e3); drip.keep(); return JSON.parse(localStorage.getItem('standing-wave sand')).all.map((one) => unpack(one.sand).most); };
    const tower = top(), [a, b] = [you.x + tower.right * Math.cos(you.yaw) - tower.ahead * Math.sin(you.yaw), you.z - tower.right * Math.sin(you.yaw) - tower.ahead * Math.cos(you.yaw)];
    rain = 1;
    live(30);
    rain = 0;
    out.rain = [tower.high, share()[0]];
    const there = () => { const [{ x, z, sand }] = kept(); return sand.at(a - x, b - z); }, stood = there();
    drip.tread(a, b);
    out.trod = [stood, there()];

    // three more, and the oldest falls down
    for (const turn of [0.9, 1.8, 2.7]) {
      you.yaw += 0.9;
      you.pitch = -0.5;
      live(0.1);
      drip.press(you, { x: 0, y: -0.2 });
      live(1);
      live(0.1, [{ dx: 0, dy: 0, down: true }]);
      live(3);
      lift();
      live(0.1, null, false);
      out[`more${turn}`] = drip.busy;
    }
    live(6);
    out.many = kept().length;

    // the tide, first near you, then far away
    hours.time = RISING;
    sit(0.24);
    drip.press(you, { x: 0, y: -0.2 });
    live(1);
    live(0.1, [{ dx: 0, dy: 0, down: true }]);
    live(4);
    lift();
    const { at } = drip, lies = () => kept().find(({ x, z }) => x === at.x && z === at.z)?.sand.most ?? 0;
    said.length = 0;
    live(0.1, null, false);
    out.soon = said[0];
    out.tide = [lies()];
    live(60, null, false);
    out.tide.push(lies());
    live(130, null, false);
    out.tide.push(lies(), said.join(' | '));
    // one that nobody looks after
    hours.time = EVENING + 1440;
    sit(0.15);
    drip.press(you, { x: 0, y: -0.2 });
    live(1);
    live(0.1, [{ dx: 0, dy: 0, down: true }]);
    live(4);
    lift();
    live(0.1, null, false);
    out.left = drip.solid.length;
    you.x += 300;
    for (let n = 0; n < 40; n++) { hours.time += 12; live(DT, null, false); }
    you.x -= 300;
    live(12, null, false);
    out.gone = drip.solid.length;
    out.spelled = said.every((line) => [...line].every((letter) => letter === ' ' || letter === '~' || GLYPHS[letter]));
    return out;
  }, LOAD(['drip', 'walker', 'hours', 'world', 'ground', 'spectra', 'towers']));

  check('you can build where the sand is damp', !seen.dry[0] && !seen.dry[1] && seen.damp[0], `${seen.dry}; ${seen.damp}`);
  check('pressed before you have quite sat down, it begins when you have', String(seen.early) === 'true,false,false,true,false,true', String(seen.early));
  check('and where you reach it, not in the sky', !seen.damp[1] && !seen.damp[2] && seen.press.every(Boolean), String(seen.press));
  check('it tells how', /hold a finger on it.* \/ tap beside it/.test(seen.words), seen.words);
  check('drops fall, and you hear them', seen.falling[0] && seen.falling[1] > 60 && seen.falling[1] < 120 && seen.falling[2], `${seen.falling[1]} in 5 s`);
  check('a tower grows where you hold a finger', seen.tower.high > 0.1 && Math.abs(seen.tower.right) < 0.03 && seen.tower.ahead > 0.6, `${cm(seen.tower.high)}, ${seen.tower.ahead.toFixed(2)} m ahead`);
  check('and you are told how high', seen.high === `${Math.round(100 * seen.tower.high)} cm`, seen.high);
  check('a finger that moves makes a wall', seen.wall[0] < 6 && Math.max(seen.wall[1], seen.wall[2]) > 0.4, `${seen.wall[0]} cm open while the hand was empty, ${cm(Math.hypot(seen.wall[1], seen.wall[2]))} across`);
  check('it ends where there is no more room', seen.far > 0.35 && seen.far < 0.47, cm(seen.far));
  check('two fingers press a tower flat', seen.flat[1] < 0.2 * seen.flat[0], seen.flat.map(cm).join(' to '));
  check('a tap beside it, and you are done', !seen.done[0] && !seen.done[1] && /^the (sea|rain)/.test(seen.done[2]), seen.done[2]);
  check('and look up', Math.abs(seen.up + 0.34) < 0.02, `${seen.up.toFixed(2)} radians`);
  check('others go around it', seen.solid.length === 1 && seen.solid[0][1] > 0.1 && seen.covers[0] && !seen.covers[1]);
  check('a mouse builds on, on the same castle', seen.again[0] && seen.again[1] === 1 && seen.mouse.right < -0.03 && /the other button/.test(seen.hint), `${cm(seen.mouse.right)} aside; ${seen.hint}`);
  check('whoever looks away is done', seen.edge && !seen.away[0], String(seen.away));
  check('it is still there on another visit', seen.visit[0] === 1 && seen.visit[1] && seen.visit[2]);
  check('half a minute of rain rounds it', seen.rain[1] < 0.97 * seen.rain[0] && seen.rain[1] > 0.5 * seen.rain[0], seen.rain.map(cm).join(' to '));
  check('a foot flattens it', seen.trod[0] > 0.05 && seen.trod[1] < 0.3 * seen.trod[0], seen.trod.map(cm).join(' to '));
  check('there are three at most', seen.many === 3 && !seen['more2.7'], `${seen.many}`);
  check('it tells when the sea will come', /the sea (is on its way|will be here in about \d+ minutes?)/.test(seen.soon), seen.soon);
  check('and then the sea takes it', seen.tide[1] <= seen.tide[0] && seen.tide[2] < 0.2 * seen.tide[0] && /the sea has come for your castle/.test(seen.tide[3]), `${seen.tide.slice(0, 3).map(cm).join(' to ')}; ${seen.tide[3]}`);
  check('it takes one while you are away, too', seen.gone < seen.left && seen.gone > 0, `${seen.gone} of ${seen.left} left`);
  check('all of it can be spelled', seen.spelled);
  await page.close();
}

/** The app itself, on a phone: sit down, tap the sand, hold a finger on it, look at it, come back later. */
async function phone(browser, url) {
  const context = await browser.newContext({ viewport: { width: 300, height: 480 }, hasTouch: true, isMobile: true }), page = await context.newPage();
  page.on('pageerror', (e) => check('no errors', false, e.message));
  page.on('console', (message) => { if (message.type() === 'error') check('no errors', false, message.text().slice(0, 300)); });
  await page.route('**/src/pace.js', (route) => route.fulfill({ contentType: 'text/javascript', body: 'export const makePace = () => ({ quality: 0.6, restart() {}, look() {}, lap() {} });' }));
  const { slide } = await import('../src/places.js'), { land } = await import('../src/world.js');
  const { x, z } = slide([-16.8, 340], 0.31, [0.005, 0.5], 40), [, gx, gz] = land.survey(x, z), NOON = 800;
  await page.addInitScript((kept) => { if (!localStorage.getItem('standing-wave')) localStorage.setItem('standing-wave', kept); }, JSON.stringify({ dug: ['0,0'], found: { nail: 1 }, kept: [], at: { x, z, yaw: Math.atan2(gx, gz) }, time: NOON }));
  /** Opens it, and begins to walk. */
  async function enter() {
    await page.goto(url);
    await page.evaluate(async () => {
      globalThis.shared = (await import('/src/world.js')).shared;
      globalThis.hud = (await import('/src/hud.js')).hud;
      const { say } = hud;
      globalThis.said = [];
      hud.say = (lines, ...rest) => { said.push(...lines.map(({ text }) => text)); say.call(hud, lines, ...rest); };
    });
    await page.waitForFunction(() => shared.uTime.value > 0 && shared.uEye.value[1] !== 1.7, null, { timeout: 150000, polling: 100 });
    await wait(1.5);
    await page.touchscreen.tap(150, 240);
    await wait(3);
  }
  const until = (what, seconds) => page.waitForFunction(what, null, { timeout: 1000 * seconds, polling: 100 }).then(() => true, () => false);
  const wait = (seconds) => page.evaluate((seconds) => new Promise((done) => { let left = 10 * seconds; const end = performance.now() + 1000 * seconds, frame = () => (--left > 0 || performance.now() < end ? requestAnimationFrame(frame) : done()); frame(); }), seconds);
  const shot = async () => (await page.screenshot({ timeout: 150000 })).toString('base64'), kept = () => page.evaluate(() => JSON.parse(localStorage.getItem('standing-wave sand') ?? '{ "all": [] }').all.length);
  const cdp = await context.newCDPSession(page), finger = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await enter();
  const eye = await page.evaluate(() => shared.uEye.value[1]);
  await page.touchscreen.tap(34, 90);          // the sign for sitting
  await page.waitForFunction((eye) => shared.uEye.value[1] < eye - 0.8, eye, { timeout: 60000, polling: 100 });
  await wait(1.5);
  await page.touchscreen.tap(150, 405);
  const writes = await until(() => hud.writes, 20);
  await wait(1.5);
  await page.addStyleTag({ content: 'body > canvas ~ canvas { visibility: hidden !important }' }); // no words
  const before = await shot();
  await finger('touchStart', 150, 290);
  await wait(6);
  await finger('touchEnd');
  await wait(1);
  /** How much the picture's rows have changed, on average over the middle. */
  const change = await page.evaluate(async ([one, other]) => {
    const pixels = async (png) => { const image = await createImageBitmap(new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))])), pen = new OffscreenCanvas(image.width, image.height).getContext('2d'); pen.drawImage(image, 0, 0); return pen.getImageData(0, 0, image.width, image.height); };
    const [a, b] = [await pixels(one), await pixels(other)], scale = a.width / 300, grey = ({ data, width }, x, y) => { const i = 4 * (Math.round(y * scale) * width + Math.round(x * scale)); return (data[i] + data[i + 1] + data[i + 2]) / 3; };
    const row = (y, from, to) => { let sum = 0; for (let x = from; x < to; x++) sum += Math.abs(grey(b, x, y) - grey(a, x, y)); return sum / (to - from); };
    return Array.from({ length: 480 }, (_, y) => row(y, 135, 165));
  }, [before, await shot()]);
  const tower = Math.max(...change.slice(180, 260)), below = Math.max(...change.slice(330, 400));
  check('on a phone, a tap on the damp sand begins, and a finger builds', writes && tower > 20, `changed by ${tower.toFixed(0)} steps of 255`);
  check('over the finger, not under it', tower > 3 * below, `${below.toFixed(0)} below it`);
  await page.touchscreen.tap(150, 30);
  const done = await until(() => !hud.writes, 20);
  await wait(2);
  check('a tap at the sky, and you are done, but still sit there', done && await page.evaluate((eye) => shared.uEye.value[1] < eye - 0.8 && hud.seated, eye), await page.evaluate(() => said.at(-1)));
  check('it is kept', await kept() === 1);
  await enter();
  check('and there again when you come back', await kept() === 1 && await until(() => hud.seated === false, 20));
  await page.keyboard.press('KeyF');
  check('the cloth is not laid over it', await until(() => said.some((text) => text.includes('there stands a castle')), 20), await page.evaluate(() => said.at(-1)));
}

(async () => {
  await towers();
  const { serve } = await import('../tools/serve.mjs');
  const { server, url } = await serve(), browser = await chromium.launch();
  await Promise.all([hands(browser, url), phone(browser, url)]);
  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})();
