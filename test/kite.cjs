// Kites: where somebody has tied them down, whether they fly as the wind has it, and what you can do with one: take its string
// and walk on, lead it, see what it sees, yourself among it, and tie it down somewhere else.
const { chromium } = require('playwright');

let failed = 0;
const check = (name, ok, detail = '') => {
  failed += !ok;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail && ` (${detail})`}`);
};

/** Where they are, and how they fly. */
async function wind() {
  const { kitesNear } = await import('../src/pegs.js'), { fly, KNOTS, launch, LINE, windAt } = await import('../src/flight.js');
  const { land, WIND } = await import('../src/world.js'), { placesNear } = await import('../src/places.js'), { banksNear } = await import('../src/banks.js'), { wooded } = await import('../src/forest.js');

  const all = kitesNear(-104, 1256, 2700), ground = all.map(({ x, z }) => land.survey(x, z)); // all of the island's
  check('here and there a kite is tied down', all.length > 12 && all.length < 25, `${all.length} on the island`);
  check('on dry and level sand, and in the way of nothing else', ground.every(([h, gx, gz]) => h > 0.55 && h < 2.1 && Math.hypot(gx, gz) < 0.12)
    && all.every(({ x, z }) => !placesNear(x, z, 33).length && !banksNear(x, z, 59).length && !wooded(x, z, 11) && !wooded(x + 7 * Math.cos(WIND), z + 7 * Math.sin(WIND), 9)));
  const start = { x: -16.8, z: 348, yaw: 0.4 }, up = 0.98, first = kitesNear(start.x, start.z, 200).map(({ x, z }) => {
    const dx = x + LINE * Math.cos(up) * Math.cos(WIND) - start.x, dz = z + LINE * Math.cos(up) * Math.sin(WIND) - start.z, off = Math.atan2(-dx, -dz) - start.yaw;
    return { far: Math.hypot(dx, dz), off: 360 / (2 * Math.PI) * Math.atan2(Math.sin(off), Math.cos(off)) };
  });
  check('you see one from where you begin, and another when you turn around', first.some(({ far, off }) => far < 140 && Math.abs(off) < 40) && first.some(({ far, off }) => far < 80 && Math.abs(off) > 90),
    first.map(({ far, off }) => `${far.toFixed(0)} m, ${off.toFixed(0)}°`).join('; '));

  const level = () => 0, still = { x: 0, y: 1, z: 0 };
  /** Lets one fly for some seconds. `hand(t)`: where its string is held, `air(t)`: mist and cloud, `goal(t)`: where it is led. */
  function flight(seconds, { hand = () => still, air = () => ({}), goal = () => null, dt = 1 / 60 } = {}) {
    let before = hand(0), longest = 0, fastest = 0;
    const kite = launch(before, 1.3), heights = [], sides = [];
    for (let t = dt; t < seconds; t += dt) {
      const now = hand(t), gust = 0.6 * Math.sin(0.9 * t) + 0.4 * Math.sin(2.3 * t);
      fly(kite, now, before, (high) => windAt(high, gust, air(t)), level, goal(t), dt, t);
      before = now;
      longest = Math.max(longest, Math.hypot(kite.x - now.x, kite.y - now.y, kite.z - now.z));
      fastest = Math.max(fastest, Math.hypot(kite.vx, kite.vy, kite.vz));
      heights.push(kite.y);
      sides.push((kite.z - now.z) * Math.cos(WIND) - (kite.x - now.x) * Math.sin(WIND));
    }
    return { kite, longest, fastest, heights, sides, low: Math.min(...heights), last: heights.at(-1) };
  }
  const alone = flight(60), slow = flight(60, { dt: 0.1 });
  check('left alone it stays up, and sways', [alone, slow].every(({ low, longest, sides }) => low > 20 && longest < 1.015 * LINE && Math.max(...sides) > 0.8 && Math.min(...sides) < -0.8),
    `${alone.low.toFixed(0)} to ${Math.max(...alone.heights).toFixed(0)} m up, ${Math.min(...alone.sides).toFixed(1)} to ${Math.max(...alone.sides).toFixed(1)} m aside`);
  const calm = flight(170, { air: (t) => ({ mist: Math.min(1, t / 30, Math.max(0, (130 - t) / 25)) }) });
  check('mist takes the wind away: it comes down on the sand, and rises again with the wind', calm.heights[60 * 95] < 0.3 && calm.last > 20, `${calm.heights[60 * 95].toFixed(2)} m, then ${calm.last.toFixed(0)} m`);
  const c = Math.cos(WIND), s = Math.sin(WIND), run = (v) => flight(12, { hand: (t) => ({ x: v * t * c, y: 1, z: v * t * s }) });
  const against = run(-6), along = run(6), rise = ({ kite: { x, y, z } }, v) => Math.atan2(y - 1, Math.hypot(x - v * 12 * c, z - v * 12 * s));
  check('it climbs if you run against the wind, and sinks if you run with it', rise(against, -6) > rise(alone, 0) + 0.03 && along.last < alone.last - 8 && against.kite.pull > 3 * along.kite.pull,
    `${along.last.toFixed(0)}, ${alone.last.toFixed(0)}, ${against.last.toFixed(0)} m up`);
  const there = (aside, high) => ({ x: LINE * Math.cos(high) * Math.cos(WIND + aside), y: 1 + LINE * Math.sin(high), z: LINE * Math.cos(high) * Math.sin(WIND + aside) });
  const led = [[0.7, 0.6], [-0.7, 0.6], [0, 0.25], [0, 1.2]].map(([aside, high]) => { const { kite: { x, y, z }, fastest } = flight(9, { goal: () => there(aside, high) }), to = there(aside, high); return { off: Math.hypot(x - to.x, y - to.y, z - to.z), fastest }; });
  check('it goes where you lead it, and no faster than a kite does', led.every(({ off, fastest }) => off < 5 && fastest < 16), led.map(({ off, fastest }) => `${off.toFixed(1)} m off, ${fastest.toFixed(0)} m/s`).join('; '));
  check('its tail follows it', alone.kite.tail.length === KNOTS && alone.kite.tail.every(([x, y, z], n) => !n || Math.hypot(x - alone.kite.tail[n - 1][0], y - alone.kite.tail[n - 1][1], z - alone.kite.tail[n - 1][2]) < 0.5));
}

/** What you can do with one, a second at a time and without a picture. */
async function yours(browser, url) {
  const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
  page.on('pageerror', (e) => check('no errors', false, e.message));
  await page.route('**/src/main.js', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }));
  await page.addInitScript(() => localStorage.setItem('standing-wave', JSON.stringify({ dug: [], found: {}, kept: [], places: [], kites: {}, time: 730 })));
  await page.goto(url);
  const seen = await page.evaluate(async () => {
    const [{ PerspectiveCamera, Vector3, WebGLRenderer, Scene, ShaderMaterial }, { makeKites }, { makeWalker, EYE }, { hours }, { pouch, keep }, { gusts, land, shared }, { kitesNear }, { LINE }, { makeBody }, { pastGLSL }, { water }] =
      await Promise.all(['three', ...['kites', 'walker', 'hours', 'buried', 'world', 'pegs', 'flight', 'body', 'trees', 'water'].map((name) => `/src/${name}.js`)].map((path) => import(path)));
    const said = [], heard = [], sound = new Proxy({}, { get: (_, name) => () => { heard.push(name); } });
    const hud = { touch: false, say: (lines) => said.push(...lines.map(({ text }) => text)), hush() {}, leads: null, flies: 0 };
    const camera = new PerspectiveCamera(60, innerWidth / innerHeight, 0.05, 900), kites = makeKites(camera, hud, () => sound);
    const [peg] = kitesNear(-16.8, 348, 200), { you, step } = makeWalker({ x: peg.x + 3, z: peg.z + 2, yaw: 0 }), DT = 1 / 30;
    let t = 700;
    hours.time = 730;
    hours.step(0, false);
    function live(seconds, { ahead = 0, aside = 0, turn = 0, kite = false, nib = [], sits = false, otherwise = false, run = false } = {}) {
      for (const end = t + seconds; t < end; t += DT) {
        const wish = { turn: turn * DT, tilt: 0, ahead, aside, run, kite, nib: nib.splice(0), stroll: false };
        kites.wish(you, wish, otherwise, sits, DT);
        if (kites.still || sits) wish.ahead = wish.aside = 0;
        step(wish, DT, t, hours.tide, [], () => -Infinity);
        gusts.observe(you.x, you.z, t);
        kites.step(you, DT, t);
        camera.position.set(-you.lean * Math.sin(you.yaw), you.eye - you.kneel, -you.lean * Math.cos(you.yaw));
        camera.rotation.set(you.pitch, you.yaw, 0, 'YXZ');
        kites.rise(you, DT);
        camera.updateMatrixWorld();
        kites.show(you, t);
        kites.tell(you);
      }
    }
    const project = (x, y, z) => { const at = new Vector3(x - you.x, y, z - you.z).project(camera); return { x: at.x, y: at.y, front: at.z < 1 }; };
    const face = ({ x, z }, pitch) => { you.yaw = Math.atan2(you.x - x, you.z - z); you.pitch = pitch; };
    const own = () => kites.all().find(({ key }) => key === peg.key), pegAt = () => project(peg.x, land.survey(peg.x, peg.z)[0] + 0.14, peg.z);
    const where = () => (pouch.kites[peg.key] ?? []).map((v) => +v.toFixed(2)), px = ({ x, y }, to) => Math.hypot((x - to.x) * innerWidth, (y - to.y) * innerHeight) / 2;
    const out = {};
    live(0.5);
    face(peg, -0.4);
    live(0.1);

    // from some metres away
    out.told = said.splice(0).join();
    const beside = { x: pegAt().x + 80 / innerWidth, y: pegAt().y };
    out.press = [kites.press(you, { x: 0.8, y: 0.8 }), kites.press(you, beside, true), Boolean(kites.aim(you, beside)), Boolean(kites.aim(you, pegAt(), true))];
    you.aloft = true;
    out.press.push(kites.press(you, pegAt()));
    you.aloft = false;
    out.press.push(kites.press(you, pegAt()), kites.leads);
    live(0.6, { ahead: 1 });             // on second thoughts
    live(0.2);
    live(0.6, { ahead: -1 });
    out.press.push(kites.leads, kites.busy, hud.flies);
    Object.assign(you, { x: peg.x + 3, z: peg.z + 2 });
    face(peg, -0.4);
    live(0.2);
    kites.press(you, pegAt());
    live(6);
    out.taken = { flies: hud.flies, busy: kites.busy, up: you.kneel, taken: own().taken, words: said.splice(0), at: where(), far: Math.hypot(where()[0] - you.x, where()[1] - you.z), away: Math.hypot(you.x - peg.x, you.z - peg.z), circle: hud.leads };

    // and off with it, some way against the wind
    you.yaw = Math.atan2(Math.cos(1.2), Math.sin(1.2));
    live(9, { ahead: 1 });
    const [x, z] = where();
    out.walked = { by: Math.hypot(you.x - peg.x, you.z - peg.z), kept: Math.hypot(x - you.x, z - you.z), high: own().y - you.eye, tight: own().tight };

    // led by the finger that is on it
    live(3);
    you.yaw = Math.atan2(-Math.cos(1.2), -Math.sin(1.2));
    you.pitch = 0.8;
    live(1);
    const on = { x: 2 * hud.leads.x / innerWidth - 1, y: 1 - 2 * hud.leads.y / innerHeight }, to = { x: 0.62, y: -0.35 };
    live(0.3, { nib: [{ ...on, down: true }] });
    for (let n = 1; n <= 10; n++) live(0.1, { nib: [{ x: on.x + (to.x - on.x) * n / 10, y: on.y + (to.y - on.y) * n / 10, down: true }] });
    live(3.5);
    const led = { x: 2 * hud.leads?.x / innerWidth - 1, y: 1 - 2 * hud.leads?.y / innerHeight };
    out.led = { was: px(on, to), off: px(led, to), hand: Boolean(kites.hand), turned: 0 };
    const { yaw } = you;
    live(3, { nib: [{ x: 0.97, y: 0, down: true }] });
    out.led.turned = yaw - you.yaw;
    live(3, { nib: [{ down: false }] });
    out.led.after = Boolean(kites.hand);

    // what it sees
    live(3);
    live(0.1, { kite: true });
    live(3.4);
    const me = project(you.x, you.eye - 0.8, you.z), before = [you.x, you.z];
    out.above = { above: kites.above, flies: hud.flies, eye: camera.position.y - you.eye, me, said: said.splice(0).join() };
    live(3, { ahead: 1 });
    const after = project(you.x, you.eye - 0.8, you.z), [dx, dz] = [you.x - before[0], you.z - before[1]], { y: looks } = camera.rotation;
    out.above.went = [Math.hypot(dx, dz), (-Math.sin(looks) * dx - Math.cos(looks) * dz) / Math.hypot(dx, dz), after.y, me.y];
    out.above.down = [kites.press(you, { x: 0, y: 0 }), kites.press(you, { x: 0, y: 0 })];
    live(2.4);
    out.above.back = [kites.above, camera.position.y - you.eye, kites.press(you, { x: 0, y: -0.9 })];

    // tied down again: not in the water, and not before you get up
    let sea = null;
    for (let r = 4; !sea && r < 120; r += 2) for (let k = 0; !sea && k < 48; k++) {
      const [a, b] = [you.x + r * Math.cos(k * Math.PI / 24), you.z + r * Math.sin(k * Math.PI / 24)];
      if (land.survey(a, b)[0] < -0.4) sea = { x: a, z: b };
    }
    let dry = null;
    for (let n = 0; n < 60 && Math.hypot(sea.x - you.x, sea.z - you.z) > 1.5; n++) { face(sea, -0.35); live(0.5, { ahead: 1, run: true }); if (you.depth < 0.03) dry = [you.x, you.z]; }
    live(0.5);
    said.length = 0;
    live(0.6, { kite: true });
    live(1);
    out.wet = [hud.flies, said.splice(0).join(), you.depth, Math.hypot(where()[0] - dry[0], where()[1] - dry[1]), land.survey(...where())[0]];
    for (let n = 0; n < 40 && land.survey(you.x, you.z)[0] < 0.7; n++) { face({ x: 2 * dry[0] - sea.x, z: 2 * dry[1] - sea.z }, -0.35); live(0.5, { ahead: 1, run: true }); }
    live(1);
    live(0.6, { kite: true, sits: true });
    out.sits = [kites.ties, kites.busy, hud.flies];
    live(3);
    const [tx, tz] = where();
    out.tied = { flies: hud.flies, busy: kites.busy, up: you.kneel, far: Math.hypot(tx - you.x, tz - you.z), taken: own().taken, ahead: -Math.sin(you.yaw) * (tx - you.x) - Math.cos(you.yaw) * (tz - you.z), stored: JSON.parse(localStorage.getItem('standing-wave')).kites[peg.key], said: said.splice(0).join() };
    live(8, { ahead: -1 });
    out.tied.stays = [where().join() === [tx, tz].map((v) => +v.toFixed(2)).join(), own().y - you.eye, kitesNear(you.x, you.z, 60, pouch.kites).some(({ key }) => key === peg.key), kitesNear(peg.x, peg.z, 5, pouch.kites).length];

    // and without wind there is nothing to see up there
    Object.assign(you, { x: tx + 0.7, z: tz + 0.5 });
    live(0.2);
    live(0.1, { kite: true });
    live(4);
    hours.time = 290; // a misty morning
    hours.step(0, false);
    out.calm = [hours.mist];
    live(75);
    said.length = 0;
    live(0.1, { kite: true });
    live(0.2);
    out.calm.push(own().lies, kites.above, said.join());
    hours.time = 730;
    hours.step(0, false);
    live(45);                           // first it hops along the sand, until its string is tight
    out.calm.push(own().lies, own().y - you.eye);

    // and you, for whoever sees you from up there
    const renderer = new WebGLRenderer(), scene = new Scene(), body = makeBody(pastGLSL), target = { x: 0, y: 0 };
    renderer.setSize(160, 160, false);
    camera.aspect = 1;
    camera.updateProjectionMatrix();
    scene.add(body.mesh);
    /** How much there is to be seen of it from up there; or how many of its parts from there or from inside your head, if your hands `hold` your detector or not. */
    const count = (pose, hold) => {
      const you_ = { ...you, eye: land.at(0, 0)[0] + EYE, bob: [0, 0], kneel: 0, lean: 0, sat: 0, pace: 0, stride: 0, ...pose };
      body.step(you_, [], 5);
      if (hold !== undefined) {
        body.show(you_, [-you_.lean * Math.sin(you_.yaw), you_.eye - you_.kneel, -you_.lean * Math.cos(you_.yaw)], hold);
        return body.mesh.visible ? body.mesh.geometry.instanceCount : 0;
      }
      renderer.setClearColor(0, 0);
      camera.position.set(3, land.at(0, 0)[0] + 5, 3);
      camera.lookAt(0, land.at(0, 0)[0] + 0.8, 0);
      camera.updateMatrixWorld();
      shared.uEye.value = camera.position.toArray();
      body.show(you_, shared.uEye.value, false);
      renderer.render(scene, camera);
      const gl = renderer.getContext(), data = new Uint8Array(4 * 160 * 160);
      gl.readPixels(0, 0, 160, 160, gl.RGBA, gl.UNSIGNED_BYTE, data);
      let some = 0;
      for (let i = 0; i < data.length; i += 4) some += data[i] + data[i + 1] + data[i + 2] > 60;
      return some;
    };
    shared.uTime.value = t;
    const sat = { kneel: 0.86, lean: -0.24, sat: 1 };
    out.body = [count({}), count(sat)];
    out.own = [count({}, false), count({}, true), count(sat, false), (count({}), body.mesh.geometry.instanceCount)];
    shared.uPsi.value = 0;
    out.body[4] = count({});
    return { ...out, line: LINE, heard, me: [target.x, water.at(0, 0, 0)[0]] };
  });
  const { press, taken, walked, led, above, wet, sits, tied, calm, body, own } = seen;
  check('you are told what it is', seen.told.startsWith('a kite,'), seen.told);
  check('a press on its peg is for its string; elsewhere, on boards, or beside it while the coil sings, it is not', press.slice(0, 7).join() === 'false,false,true,true,false,true,true', press.join());
  check('and on the way there you may change your mind', press.slice(7).join() === 'false,false,0');
  check('then you have it at your belt, and your hands free', taken.flies === 1 && !taken.busy && taken.up < 0.01 && taken.taken === 1 && taken.away < 1.1 && Boolean(taken.circle), taken.words[0]);
  check('it comes along, and if you leave it stays with you', walked.by > 20 && walked.kept < 0.05 && walked.high > 15, `${walked.by.toFixed(0)} m on, ${walked.high.toFixed(0)} m up`);
  check('it goes where your finger is', led.was > 120 && led.off < 45 && led.hand && !led.after, `${led.was.toFixed(0)} px, ${led.off.toFixed(0)} px off`);
  check('and you turn when it would leave the picture', led.turned > 0.12, `by ${led.turned.toFixed(2)}`);
  check('you see what it sees: yourself, from high up', above.above && above.flies === 2 && above.eye > 14 && above.me.front && Math.abs(above.me.x) < 0.3 && Math.abs(above.me.y) < 0.6, `${above.eye.toFixed(0)} m; ${above.said}`);
  check('from there you walk away from it, up the picture', above.went[0] > 6 && above.went[1] > 0.9, `${above.went[0].toFixed(0)} m, ${above.went.slice(2).map((v) => v.toFixed(2)).join(' from ')}`);
  check('a press brings you down, and does nothing else until you are', above.down.join() === 'true,true' && above.back[0] === false && Math.abs(above.back[1]) < 0.1 && above.back[2] === false);
  check('it cannot be tied down in the water, and if you leave now it will be where the sand was last dry', wet[0] === 1 && wet[1].startsWith('not here') && wet[2] > 0.2 && wet[3] < 4 && wet[4] > -0.1, `${wet[1]}, ${wet[2].toFixed(2)} m deep, ${wet[3].toFixed(1)} m`);
  check('nor before you get up', sits.join() === 'true,false,1', sits.join());
  check('but on dry sand it can, right before you', tied.flies === 0 && !tied.busy && tied.up < 0.01 && tied.taken === 0 && Math.abs(tied.far - 0.72) < 0.1 && tied.ahead > 0.6 && Array.isArray(tied.stored), tied.said);
  check('there it stays, and is nowhere else', tied.stays[0] && tied.stays[1] > 14 && tied.stays[2] && tied.stays[3] === 0, tied.stays.join());
  check('without wind it lies in the sand, and you stay below', calm[0] > 0.7 && calm[1] > 0.8 && !calm[2] && calm[3].includes('not enough wind') && calm[4] < 0.05 && calm[5] > 14, calm.map((v) => v.toFixed?.(2) ?? v).join('; '));
  check('you have a body, standing or sitting', body[0] > 200 && body[1] > 110 && body[1] < body[0], `${body[0]} and ${body[1]} pixels`);
  check('which is not in the way of your eyes: you see your arms while they hold your detector, and your legs, too, while you sit', own[0] === 0 && own[1] === 6 && own[2] === 13 && own[3] > 20, `${own.join(', ')} parts`);
  check('and it is gone without ψ', body[4] === 0);
  await page.close();
}

/** Which finger, mouse or button is for it, and which looks about. */
async function fingers(browser, url) {
  const page = await browser.newPage({ viewport: { width: 400, height: 800 } });
  page.on('pageerror', (e) => check('no errors', false, e.message));
  await page.route('**/src/{main,hud}.js', (route) => route.fulfill({ contentType: 'text/javascript', body: 'export const hud = { start() {} };' }));
  await page.goto(url);
  const seen = await page.evaluate(async () => {
    const { makeInput } = await import('/src/input.js');
    let locked = null, pad = null;
    Object.defineProperty(document, 'pointerLockElement', { get: () => locked });
    navigator.getGamepads = () => [pad];
    const no = () => false, hud = { touch: true, rubs: null, writes: false, leads: null, flies: 0, onSun: no, onSeat: no, onPouch: no, onKite: (x, y) => hud.touch && hud.flies > 0 && x < 72 && y < 184, onWhistle: no, onCard: no, onChart: no, point() {}, hold() {}, say() {}, greet() {} };
    const read = makeInput(hud, () => {}), begun = performance.now();
    const send = (type, x, y, ms = 0, id = 1, pointerType = 'touch') => { const e = new PointerEvent(type, { pointerId: id, pointerType, clientX: x, clientY: y, bubbles: true }); Object.defineProperty(e, 'timeStamp', { value: begun + ms }); dispatchEvent(e); };
    const look = () => { const { nib, turn, tilt, ahead, aside, dig, kite } = read(1 / 30), went = nib ?? []; return { leads: went.some(({ down }) => down), ends: went.some(({ down }) => down === false), turn: Math.abs(turn) + Math.abs(tilt), walks: Math.abs(ahead) + Math.abs(aside), digs: Boolean(dig), kite }; };
    const drag = (x, y) => { send('pointerdown', x, y); for (let n = 1; n <= 5; n++) send('pointermove', x + 6 * n, y + 4 * n, 20 * n); const during = look(); send('pointerup', x + 30, y + 20, 600); return { ...during, ends: look().ends }; };
    const tap = (x, y, ms) => { send('pointerdown', x, y); const during = look(); send('pointerup', x + 1, y, ms); return { ...look(), during }; };
    tap(300, 700, 80);            // the first tap only starts the walk
    Object.assign(hud, { leads: { x: 240, y: 300, r: 60 }, flies: 1 });
    const out = { on: drag(230, 310), left: drag(40, 700), right: drag(360, 700), tap: tap(250, 300, 90), long: tap(250, 300, 900), sign: tap(34, 144, 90) };
    send('pointerdown', 34, 144);
    look();
    out.held = [look().kite, look().kite];
    send('pointerup', 34, 144, 900);
    out.held.push(look().kite);
    // a locked mouse, with the middle of the picture on it
    hud.touch = false;
    hud.leads = { x: 200, y: 400, r: 60 };
    locked = document.body;
    const swing = () => { for (let n = 0; n < 5; n++) dispatchEvent(new MouseEvent('mousemove', { movementX: 12, movementY: 3 })); return look(); }, click = (ms) => { const e = new PointerEvent('click', { pointerType: 'mouse', bubbles: true }); Object.defineProperty(e, 'timeStamp', { value: begun + ms }); dispatchEvent(e); return look().digs; };
    out.free = swing();
    send('pointerdown', 0, 0, 0, 9, 'mouse');
    out.locked = swing();
    send('pointerup', 0, 0, 900, 9, 'mouse');
    out.locked.digs = click(900);
    out.after = swing();
    send('pointerdown', 0, 0, 0, 9, 'mouse');
    send('pointerup', 0, 0, 90, 9, 'mouse');
    out.click = click(90);
    look();
    locked = null;
    const press = (axes, ...down) => { pad = { mapping: 'standard', axes, buttons: Array.from({ length: 17 }, (_, n) => ({ pressed: down.includes(n) })) }; return look(); };
    out.pad = [press([0, 0, 1, 0]), press([0, 0, 0, 0], 12), press([0, 0, 1, 0], 12), press([0, 0, 0, 0], 12), press([0, 0, 0, 0]), press([0, 0, 1, 0])];
    return out;
  });
  const leads = ({ leads, turn, walks }) => leads && !turn && !walks, { on, left, right, tap, long, sign, held, free, locked, after, click, pad } = seen;
  check('a finger that begins on your kite leads it, one beside it looks about, or walks', leads(on) && on.ends && !on.digs && right.turn > 0 && !right.leads && left.walks > 0 && !left.leads);
  check('a tap on it is still a tap, a long one is not', tap.digs && !long.digs);
  check('so does a mouse that is held on it, and then it has not clicked', free.turn > 0 && leads(locked) && !locked.digs && after.turn > 0 && !after.leads && click);
  check('the sign in the corner is for it, not for your eyes', sign.during.kite && !sign.kite && !sign.digs && held.join() === 'true,true,false');
  check('and so is a gamepad: up on its cross, and with it the right stick', pad[0].turn > 0 && !pad[0].kite && pad[1].kite && !pad[1].leads && leads(pad[2]) && pad[2].kite && pad[4].ends && !pad[4].kite && pad[5].turn > 0 && !pad[5].leads, pad.map(({ kite, leads, ends }) => [kite, leads, ends].map(Number).join('')).join(' '));
  await page.close();
}

/** The app itself, on a phone. */
async function phone(browser, url) {
  const page = await (await browser.newContext({ viewport: { width: 300, height: 480 }, hasTouch: true, isMobile: true })).newPage();
  page.on('pageerror', (e) => check('no errors', false, e.message));
  page.on('console', (m) => m.type() === 'error' && check('no errors', false, m.text()));
  await page.route('**/src/pace.js', (route) => route.fulfill({ contentType: 'text/javascript', body: 'export const makePace = () => ({ quality: 0.3, restart() {}, look() {}, lap() {} });' }));
  const peg = { x: 44, z: 354 }, { land } = await import('../src/world.js'), from = { x: 42.6, z: 352.2 }, away = Math.hypot(from.x - peg.x, from.z - peg.z);
  const below = Math.atan2(land.survey(from.x, from.z)[0] + 1.68 - land.survey(peg.x, peg.z)[0] - 0.14, away);
  await page.addInitScript((kept) => { if (!localStorage.getItem('standing-wave')) localStorage.setItem('standing-wave', kept); },
    JSON.stringify({ dug: ['0,0'], found: {}, kept: [], kites: { '0,0': [peg.x, peg.z] }, at: { ...from, yaw: Math.atan2(from.x - peg.x, from.z - peg.z) }, time: 740 }));
  await page.goto(url);
  await page.evaluate(async () => { globalThis.shared = (await import('/src/world.js')).shared; globalThis.hud = (await import('/src/hud.js')).hud; });
  await page.waitForFunction(() => shared.uTime.value > 0 && shared.uEye.value[1] !== 1.7, null, { timeout: 150000, polling: 100 });
  const wait = (seconds) => page.evaluate((seconds) => new Promise((done) => { let left = 10 * seconds; const end = performance.now() + 1000 * seconds, frame = () => (--left > 0 || performance.now() < end ? requestAnimationFrame(frame) : done()); frame(); }), seconds);
  await wait(2);
  await page.touchscreen.tap(150, 240); // to begin, and to look down at the sand
  await wait(3.5);
  await page.waitForFunction(() => shared.uEye.value[1] !== 1.7, null, { polling: 100 });
  await page.touchscreen.tap(150, 240 + 286 * Math.tan(below - 0.35));
  const got = await page.waitForFunction(() => hud.flies === 1, null, { timeout: 90000, polling: 100 }).then(() => true, () => false);
  check('on a phone a tap on the peg takes it', got);
  await wait(3);
  await page.touchscreen.tap(34, 144);
  const up = await page.waitForFunction(() => shared.uEye.value[1] > 18, null, { timeout: 90000, polling: 100 }).then(() => true, () => false);
  check('and one on the little kite in the corner shows what it sees', up && await page.evaluate(() => hud.flies === 2));
  await page.touchscreen.tap(150, 300);
  const down = await page.waitForFunction(() => shared.uEye.value[1] < 6 && hud.flies === 1, null, { timeout: 90000, polling: 100 }).then(() => true, () => false);
  await wait(1.5);
  const touch = await page.context().newCDPSession(page), finger = (type, x, y) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y, id: 1 }] });
  await finger('touchStart', 34, 144);
  const tied = await page.waitForFunction(() => hud.flies === 0, null, { timeout: 90000, polling: 100 }).then(() => true, () => false);
  await finger('touchEnd');
  check('a tap brings you down, and who holds it ties it down', down && tied);
  await wait(2);
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('standing-wave')).kites['0,0']);
  check('where it is when you come back', Math.hypot(kept[0] - peg.x, kept[1] - peg.z) < 4 && kept.join() !== `${peg.x},${peg.z}`, kept.join());
  await page.close();
}

(async () => {
  await wind();
  const { serve } = await import('../tools/serve.mjs'), { server, url } = await serve(), browser = await chromium.launch();
  await Promise.all([yours(browser, url), fingers(browser, url), phone(browser, url)]);
  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})();
