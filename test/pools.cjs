// Rock pools: whether ledges are where they can be and hold water, whether nothing lies hidden under them, whether everybody in
// a pool lives where they can live and does what they do, and whether you can kneel down there and meet them.
const { chromium } = require('playwright');

let failed = 0;
const check = (name, ok, detail = '') => {
  failed += !ok;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail && ` (${detail})`}`);
};
const cm = (v) => `${(100 * v).toFixed(1)} cm`;

/** The rock alone. */
async function ledges() {
  const { GRAIN, HALF, ledgesNear, MANY, NONE, rockAt, shape } = await import('../src/ledges.js'), { land } = await import('../src/world.js');
  const { placesNear } = await import('../src/places.js'), { banksNear } = await import('../src/banks.js'), { atOnce } = await import('../src/later.js'), { around } = await import('../src/buried.js');
  const all = ledgesNear(0, 300, 1500), apart = Math.min(...all.flatMap((one, n) => all.slice(n + 1).map((other) => Math.hypot(one.x - other.x, one.z - other.z))));
  check('there are ledges along the shore, one within a short walk', all.length > 12 && ledgesNear(-16.8, 340, 120).length > 0 && apart > 100, `${all.length} within 1.5 km, ${apart.toFixed(0)} m apart at least`);
  check('at the water, and clear of other places', all.every(({ x, z }) => Math.abs(land.survey(x, z)[0]) < 0.15 && !placesNear(x, z, 30).length && !banksNear(x, z, 45).length));

  const [na, nb] = MANY, near = ledgesNear(-16.8, 340, 400).slice(0, 3), made = near.map((ledge) => ({ ledge, ...atOnce(shape(ledge)) }));
  const shares = made.map(({ rock, sand }) => rock.filter((h, n) => h > sand[n]).length / rock.length), pools = made.map((one) => one.pools.filter(({ area }) => area > 0.35).length);
  check('of rock, and between that sand', shares.every((share) => share > 0.3 && share < 0.85), shares.map((share) => `${(100 * share).toFixed(0)} %`).join(', '));
  check('with pools large and small', pools.every((many) => many > 3) && made.every((one) => one.pools[0].area > 1 && one.pools[0].deep > 0.12), made.map((one) => `${one.pools.length}, the largest ${one.pools[0].area.toFixed(1)} m² and ${cm(one.pools[0].deep)} deep`).join('; '));
  let leaks = 0, dry = 0;
  for (const { rock, sand, pools: found } of made) for (const { cells, level } of found) {
    const mine = new Set(cells);
    for (const n of cells) {
      if (Math.max(rock[n], sand[n]) > level) dry++;
      for (const m of [n - 1, n + 1, n - na, n + na]) if (!mine.has(m) && Math.max(rock[m], sand[m]) < level - 0.0045) leaks++; // (water comes through sand, but not back up)
    }
  }
  check('that hold their water', !leaks && !dry, `${leaks} leaks, ${dry} dry`);
  const [one] = made, again = atOnce(shape(near[0]));
  check('always the same ones', one.rock.every((h, n) => h === again.rock[n]) && one.pools.length === again.pools.length);
  // and what is known of the rock from afar is what is there
  const { ledge: { x, z, way }, rock } = one, c = Math.cos(way), s = Math.sin(way);
  let off = 0, count = 0;
  for (let j = 5; j < nb; j += 23) for (let i = 5; i < na; i += 23) {
    const a = i * GRAIN - HALF[0], b = j * GRAIN - HALF[1], px = x + a * c - b * s, pz = z + a * s + b * c, known = rockAt(px, pz) + land.survey(px, pz)[0];
    if (known > rock[j * na + i] + 0.4 || known < rock[j * na + i] - 1e-6) off++;
    count++;
  }
  check('which others know of', !off && rockAt(x + 40, z) === null, `${off} of ${count} wrong`);

  const finds = near.flatMap((ledge) => around(ledge, 9)), under = finds.filter((thing) => { const high = rockAt(thing.x, thing.z); return high !== null && high > -0.02; });
  const heavy = finds.filter(({ name }) => /fish hook|weight|sinker|coin|ring|anchor|shackle|nail|bolt/.test(name)).length;
  check('metal lies between the rocks, never under them, and it is what is heavy', finds.length > 20 && !under.length && heavy > 0.5 * finds.length, `${finds.length} finds about three ledges, ${heavy} of them heavy`);
}

const HUD = 'export const hud = { start() {} };';
const LOAD = (names) => `Promise.all(${JSON.stringify(['three', ...names.map((name) => `/src/${name}.js`)])}.map((path) => import(path)))`;

/** Who lives there, and what you do, without a picture. */
async function folk(browser, url) {
  const page = await browser.newPage({ viewport: { width: 800, height: 500 } });
  page.on('pageerror', (e) => check('no errors', false, e.message));
  await page.route('**/src/{main,hud}.js', (route) => route.fulfill({ contentType: 'text/javascript', body: HUD }));
  await page.goto(url);
  const seen = await page.evaluate(async (load) => {
    const [{ PerspectiveCamera, Vector3 }, { LIVES, makePools, settle }, { makeRock }, { makeWalker }, { hours, EVENING }, { shared, land }, { water }, { makeGround }, { GLYPHS }, { ledgesNear, NONE }, { addUp, atOnce }, { pouch }, { sights }] = await eval(load);
    makeGround();                  // it knows of the light
    const said = [], ever = [], heard = [], sound = new Proxy({}, { get: (_, name) => () => { heard.push(name); } });
    let quiet = 0;
    const hud = { touch: true, get quiet() { return quiet <= 0; }, say: (lines, seconds) => { const line = lines.map(({ text }) => text).join(' / '); said.push(line); ever.push(line); quiet = seconds; }, hush() { quiet = 0; } };
    const camera = new PerspectiveCamera(66, innerWidth / innerHeight, 0.05, 900), DT = 1 / 30, LOW = EVENING - 480;
    const rock = makeRock(), pools = makePools(camera, hud, () => sound, rock), [ledge] = ledgesNear(-16.8, 340, 200), c = Math.cos(ledge.way), s = Math.sin(ledge.way);
    const put = (a, b) => ({ x: ledge.x + a * c - b * s, z: ledge.z + a * s + b * c }), { you, step } = makeWalker({ ...put(-6, 0), yaw: 0 });
    let t = 1000;
    function live(seconds, wish = {}, each = () => {}) {
      for (const end = t + seconds; t < end - 1e-6; t += DT) {
        hours.step(DT, false);
        quiet -= DT;
        shared.uTime.value = t;
        const all = { turn: 0, tilt: 0, ahead: 0, aside: 0, ...wish };
        pools.step(you, all, false, DT, t);
        if (pools.still) all.ahead = all.aside = 0;
        step(all, DT, t, hours.tide, [], () => -Infinity);
        rock.gather(you);
        addUp(0.02);
        camera.position.set(-you.lean * Math.sin(you.yaw), you.eye - you.kneel, -you.lean * Math.cos(you.yaw));
        camera.rotation.set(you.pitch, you.yaw, 0, 'YXZ');
        camera.updateMatrixWorld();
        shared.uEye.value = camera.position.toArray();
        pools.gather(you, t, DT);
        if (hud.quiet && !pools.busy) pools.tell(you);
        each();
      }
    }
    const out = {}, site = () => rock.near[0], all = () => site().lives, at = (one) => { const { x, z } = put(one.a, one.b), v = new Vector3(x - you.x, one.now ?? one.y + 0.25 * one.size, z - you.z).project(camera); return { x: v.x, y: v.y }; };
    /** Stands so far from a pool, and looks at it. */
    function stand(pool, far) {
      for (let k = 0, best = Infinity; k < 24; k++) { // where it is highest and driest
        const e = k * Math.PI / 12, a = pool.a + far * Math.cos(e), b = pool.b + far * Math.sin(e), { x, z } = put(a, b), ground = land.rock(x - you.x, z - you.z);
        if (ground && ground.level === NONE && Math.abs(ground.tread - pool.level - 0.1) < best) { best = Math.abs(ground.tread - pool.level - 0.1); out.from = [x, z]; }
      }
      const [x, z] = out.from, goal = put(pool.a, pool.b);
      Object.assign(you, { x, z, vx: 0, vz: 0, yaw: Math.atan2(x - goal.x, z - goal.z), pitch: -Math.atan2(1.6, far), kneel: 0, lean: 0 });
      live(0.4);
    }
    hours.time = LOW;
    hours.step(0, false);
    pouch.met = [];
    pouch.places = [];
    const from = performance.now();
    while (!site()?.lives && performance.now() - from < 20000) live(DT);
    out.count = {};
    for (const { kind } of all()) out.count[kind] = (out.count[kind] ?? 0) + 1;
    // everybody where they can be, nobody in anybody else, always the same ones
    out.wrong = all().filter(({ kind, pool, y, a, b, size }) => { const { deep, high } = LIVES[kind]; return pool ? pool.level - y < deep[0] - 1e-6 || pool.level - y > deep[1] : y < high[0] || y > high[1]; }).length;
    const [one, other] = [0, 1].map(() => { const { ledge: l, pools: p, rock: r, sand, level } = site(), copy = { ledge: l, pools: p, rock: r, sand, level }; atOnce(settle(copy)); return copy.lives; });
    out.same = one.length === other.length && one.every((life, n) => life.kind === other[n].kind && life.a === other[n].a) && one.length === all().length;
    out.crowded = one.filter((life, n) => life.r && one.some((next, m) => m > n && next.r && Math.hypot(life.a - next.a, life.b - next.b) < Math.max(life.r, next.r))).length;

    // you come to a pool
    const homes = site().homes, folk = (pool, kind) => all().filter((life) => life.pool === pool && (!kind || life.kind === kind));
    const pool = homes.toSorted((p, q) => folk(q, 'prawn').length * 3 + folk(q, 'beadlet').length + folk(q, 'hermit').length * 2 - folk(p, 'prawn').length * 3 - folk(p, 'beadlet').length - folk(p, 'hermit').length * 2)[0];
    stand(pool, 1.7);
    live(9);
    out.told = said.slice();
    out.places = pouch.places.map(([, kind]) => kind);
    // it is not for you while the detector sings, nor in the sky
    out.no = [pools.press(you, at(pool), true), pools.press(you, { x: 0, y: 0.95 })];
    out.aims = Boolean(pools.aim(you, at(pool), false));
    const { x: x0, z: z0 } = you;
    out.yes = [pools.press(you, at(pool))];
    live(5);
    out.knees = [pools.still, you.kneel, camera.position.y - pool.now, Math.hypot(you.x - x0, you.z - z0), at(pool), heard.filter((what) => what === 'kneel').length];
    out.hands = pools.hands.map(({ x, y, z }) => { const ground = land.at(x, z)[0]; return y - ground; });
    live(12);
    out.met = pouch.met.slice();
    out.words = said.slice(out.told.length);

    // where the water is free a finger, and the prawns come
    said.length = 0;
    const shrimps = folk(pool, 'prawn');
    const free = pool.cells.map((n) => { const [na] = [241], i = n % na; return { a: i * 0.06 - 7.2, b: (n - i) / na * 0.06 - 10.2, now: pool.now }; })
      .filter((spot) => folk(pool).every((life) => !life.r || Math.hypot(life.a - spot.a, life.b - spot.b) > 0.13))
      .map((spot) => [Math.min(...shrimps.map((life) => Math.hypot(life.a - spot.a, life.b - spot.b))) + 0.6 * Math.hypot(at(spot).x, at(spot).y), spot]).filter(([, spot]) => Math.abs(at(spot).x) < 0.7 && Math.abs(at(spot).y) < 0.7).sort(([p], [q]) => p - q)[0]?.[1];
    out.prawns = shrimps.length;
    pools.press(you, at(free));
    live(0.2);
    out.wait = pools.finger?.in;
    live(0.5);
    out.dipped = [pools.finger?.in, pools.finger?.on?.kind ?? null, pools.touches.length, heard.includes('plip')];
    const start = shrimps.filter((life) => life.away < 2).map((life) => Math.hypot(life.a - pools.finger.a, life.b - pools.finger.b));
    let soonest = null;
    live(26, {}, () => { if (soonest === null && shrimps.some((life) => life.picks)) soonest = t; });
    out.picks = [shrimps.filter((life) => life.picks).length, soonest !== null, start.length];
    out.tickles = said.find((line) => line.includes('tickles'));
    out.rings = pools.touches.length;
    // whoever moves the water frightens them
    pools.press(you, { x: at(free).x + 0.12, y: at(free).y });
    live(0.6);
    out.fled = shrimps.filter((life) => life.mode === 'flee' || life.shies > t).length;

    // an anemone shuts, and opens again
    const touch = (life) => { pools.press(you, at(life)); live(0.7); return pools.finger; }, visible = (life) => life.away < 1.5 && life.shown > 0.7 && Math.abs(at(life).x) < 0.95 && Math.abs(at(life).y) < 0.95;
    const flower = folk(pool, 'beadlet').filter(visible)[0] ?? folk(pool, 'snakelocks').filter(visible)[0];
    if (flower) { const was = flower.shut, finger = touch(flower); live(1.5); out.flower = [flower.kind, was, finger?.on === flower, flower.shut]; live(24); out.flower.push(flower.shut); }
    const card = sights({ camera, you, above: false, still: false, holds: null, finds: false, places: [], marks: [], seals: [], dog: null, gulls: [], flock: [], crabs: null, pools: pools.seen, castles: [], played: null, kites: [], lights: false });
    out.card = [card.line, card.more, card.worth];

    // a step, and you stand up
    const kneeling = you.kneel;
    live(0.3);
    live(0.2, { ahead: 1 });
    live(2);
    out.up = [kneeling, you.kneel, you.lean, pools.busy, pools.hands];
    live(3);
    // a hermit crab is not at home, and others are too quick for you
    for (const kind of ['hermit', 'goby', 'crab']) for (const life of folk(null).concat(...homes.map((home) => folk(home, kind)))) {
      if (out[kind] || life.kind !== kind) continue;
      const spot = { a: life.a, b: life.b, level: life.pool.level, now: life.pool.now };
      stand(spot, 1.2);
      pools.press(you, at(spot));
      live(4.5);
      for (let k = 0; k < 60 && (life.mode === 'in' || life.shut > 0.2) && kind === 'hermit'; k++) live(0.5); // it has seen you come
      if (pools.still && visible(life)) {
        const was = [life.a, life.b], { shut } = life;
        touch(life);
        out[kind] = kind === 'hermit' ? [life.mode, shut, life.shut] : [Math.hypot(life.a - was[0], life.b - was[1])];
        if (kind === 'hermit') { live(14); out[kind].push(life.mode); }
      }
      pools.rise();
      live(1.5);
    }
    // and nobody has left the water
    // (but a winkle, which breathes air and grazes along the edge, too)
    out.stranded = all().filter((life) => life.pool && life.y > life.pool.now + (life.kind === 'winkle' ? 0.06 : 0.01)).map(({ kind }) => kind);

    // on the way there, somebody changes their mind
    hours.time = LOW;              // (by now single waves may have come as far as here)
    for (let k = 0; k < 60 && pool.high > pool.level + 0.01; k++) live(0.5);
    stand(pool, 2.4);
    out.goes = [pools.press(you, at(pool))];
    live(0.1);
    live(0.3, { ahead: 0.4 });
    out.goes.push(pools.leads, pools.busy);
    live(4);
    out.goes.push(pools.busy);
    // the sign for sitting, too, lets you get up
    stand(pool, 1.5);
    pools.press(you, at(pool));
    live(5);
    out.sign = [pools.still];
    pools.rise();
    live(2);
    out.sign.push(pools.busy, you.kneel);

    // and then the sea comes for one that lies low
    const low = homes.filter(({ area }) => area > 0.8).toSorted((p, q) => p.level - q.level)[0];
    hours.time = LOW;
    live(8);
    stand(low, 1.5);
    pools.press(you, at(low));
    live(5);
    said.length = 0;
    out.flood = [pools.still];
    for (let k = 0; k < 500 && pools.busy; k++) { if (low.high < low.level + 0.02) hours.time += 4; live(0.5); } // and then the tide takes its time
    out.flood.push(pools.busy, low.high - low.level, ever.filter((line) => /the sea/.test(line)).join(' | '), you.kneel); // it says so once
    hours.time = EVENING - 160;    // high water
    live(20);
    out.high = [low.high > low.level + 0.05, pools.press(you, at(low)), Boolean(pools.aim(you, at(low), false))];

    const lines = Object.values(LIVES).flatMap(({ words, feels, card: [line] }) => [...words, feels, line]).concat(out.told, said, out.words);
    out.spelled = lines.filter((line) => ![...line].every((letter) => letter === ' ' || letter === '~' || GLYPHS[letter]));
    out.long = Object.values(LIVES).map(({ card: [line] }) => line).filter((line) => line.length > 44);
    return out;
  }, LOAD(['pools', 'rock', 'walker', 'hours', 'world', 'water', 'ground', 'spectra', 'ledges', 'later', 'buried', 'sights']));

  const kinds = Object.keys(seen.count).length;
  check('every ledge has its inhabitants', kinds > 9 && seen.count.beadlet > 10 && seen.count.limpet > 40 && seen.count.prawn > 5, Object.entries(seen.count).map(([kind, many]) => `${many} ${kind}`).join(', '));
  check('each where it can live, and with room about it, always the same ones', !seen.wrong && !seen.crowded && seen.same, `${seen.wrong} wrong, ${seen.crowded} crowded`);
  check('you hear what this is, and that there is somebody', /rock pools/.test(seen.told[0]) && seen.told.some((line) => /tap the water to kneel/.test(line)) && seen.places.join() === 'pools', seen.told.join(' | '));
  check('a tap on the water, and nowhere else', !seen.no[0] && !seen.no[1] && seen.aims && seen.yes[0], `${seen.no}; ${seen.yes}`);
  check('takes you there and down on your knees', seen.knees[0] && seen.knees[1] > 0.6 && seen.knees[2] > 0.27 && seen.knees[2] < 0.8 && seen.knees[5] === 1, `${cm(seen.knees[1])} down, eyes ${cm(seen.knees[2])} over the water, after ${cm(seen.knees[3])}`);
  check('with your hands on the rock', seen.hands.every((high) => high > -0.02 && high < 0.12), seen.hands.map(cm).join(', '));
  check('whoever you look at for a while, you get to know', seen.met.length > 0 && seen.words.some((line) => line.split(' / ').length === 2), `${seen.met.join(', ')}: ${seen.words.join(' | ')}`);
  check('your hand takes a moment, then there is a ripple', !seen.wait && seen.dipped[0] && !seen.dipped[1] && seen.dipped[2] > 0 && seen.dipped[3], String(seen.dipped));
  check('prawns come to a finger that keeps still', seen.prawns === 0 || (seen.picks[1] && seen.picks[0] > 0), `${seen.picks[0]} of ${seen.picks[2]} near it`);
  check('and it tickles', Boolean(seen.tickles), seen.tickles);
  check('until it moves', seen.fled > 0, `${seen.fled} fled`);
  check('an anemone shuts when you touch it, and opens again', seen.flower?.[1] < 0.2 && seen.flower[2] && seen.flower[3] > (seen.flower[0] === 'snakelocks' ? 0.4 : 0.85) && seen.flower[4] < 0.35, String(seen.flower));
  check('a hermit crab goes in, and comes out again', seen.hermit?.[0] === 'in' && seen.hermit[1] < 0.3 && seen.hermit[2] > 0.9 && seen.hermit[3] !== 'in', String(seen.hermit));
  check('others are too quick for you', [seen.goby, seen.crab].every((far) => far?.[0] > 0.03), [seen.goby, seen.crab].map((far) => (far ? cm(far[0]) : 'nobody there')).join(', '));
  check('nobody has left the water', !seen.stranded.length, seen.stranded.join());
  check('a postcard names whoever is there', seen.card[2] > 4 && Boolean(seen.card[0]) && !/rock pools/.test(seen.card[0]), seen.card.slice(0, 2).join(' / '));
  check('a step, and you stand again', seen.up[0] > 0.5 && seen.up[1] === 0 && seen.up[2] === 0 && !seen.up[3] && !seen.up[4], String(seen.up));
  check('and on your way there you may change your mind', seen.goes[0] && !seen.goes[1] && !seen.goes[2] && !seen.goes[3], String(seen.goes));
  check('the sign for sitting lets you get up, too', seen.sign[0] && !seen.sign[1] && seen.sign[2] === 0, String(seen.sign));
  check('it tells when the sea comes, and then you get up', seen.flood[0] && !seen.flood[1] && seen.flood[2] > 0.1 && /the sea is coming back/.test(seen.flood[3]) && seen.flood[4] === 0, `${cm(seen.flood[2])} of it; ${seen.flood[3]}`);
  check('at high water there is only the sea', seen.high[0] && !seen.high[1] && !seen.high[2], String(seen.high));
  check('all of it can be spelled, and fits', !seen.spelled.length && !seen.long.length, [...seen.spelled, ...seen.long].join(' | '));
  await page.close();
}

/** The app itself, on a phone: tap a pool, look, tap whoever is there, walk away, come back later. */
async function phone(browser, url) {
  const context = await browser.newContext({ viewport: { width: 300, height: 480 }, hasTouch: true, isMobile: true }), page = await context.newPage();
  page.on('pageerror', (e) => check('no errors', false, e.message));
  page.on('console', (message) => { if (message.type() === 'error') check('no errors', false, message.text().slice(0, 300)); });
  await page.route('**/src/pace.js', (route) => route.fulfill({ contentType: 'text/javascript', body: 'export const makePace = () => ({ quality: 0.6, restart() {}, look() {}, lap() {} });' }));
  const { ledgesNear, shape } = await import('../src/ledges.js'), { atOnce } = await import('../src/later.js');
  const [ledge] = ledgesNear(-16.8, 340, 200), { pools, rock } = atOnce(shape(ledge)), c = Math.cos(ledge.way), s = Math.sin(ledge.way);
  // from the landward side, so that you look out to sea
  const [pool] = pools.filter(({ area, deep }) => area > 0.6 && deep > 0.1), a = pool.a - 1.9, x = ledge.x + a * c - pool.b * s, z = ledge.z + a * s + pool.b * c;
  await page.addInitScript((kept) => {
    if (!localStorage.getItem('standing-wave')) localStorage.setItem('standing-wave', kept);
    const { linkProgram } = WebGL2RenderingContext.prototype, programs = globalThis.programs = [];
    WebGL2RenderingContext.prototype.linkProgram = function (program) { programs.push([this, program]); return linkProgram.call(this, program); };
  }, JSON.stringify({ dug: ['0,0'], found: { nail: 1 }, kept: [], at: { x, z, yaw: Math.atan2(-c, -s) }, time: 620 }));
  async function enter() {
    await page.goto(url);
    await page.evaluate(async () => {
      globalThis.shared = (await import('/src/world.js')).shared;
      globalThis.pouch = (await import('/src/buried.js')).pouch;
      globalThis.hud = (await import('/src/hud.js')).hud;
      const { say } = hud;
      globalThis.said = [];
      hud.say = (lines, ...rest) => { said.push(...lines.map(({ text }) => text)); say.call(hud, lines, ...rest); };
    });
    await page.waitForFunction(() => shared.uTime.value > 0 && shared.uEye.value[1] !== 1.7, null, { timeout: 150000, polling: 100 });
    await wait(1.5);
    await page.touchscreen.tap(150, 240);
  }
  const until = (what, seconds) => page.waitForFunction(what, null, { timeout: 1000 * seconds, polling: 100 }).then(() => true, () => false);
  const wait = (seconds) => page.evaluate((seconds) => new Promise((done) => { let left = 10 * seconds; const end = performance.now() + 1000 * seconds, frame = () => (--left > 0 || performance.now() < end ? requestAnimationFrame(frame) : done()); frame(); }), seconds);
  await enter();
  check('on a phone, you are told that there are rock pools', await until(() => said.includes('rock pools'), 180), await page.evaluate(() => said.join(' | ')));
  check('and that somebody lives in there', await until(() => said.some((text) => text.includes('tap the water to kneel down')), 180));
  await wait(1);
  const eye = await page.evaluate(() => shared.uEye.value[1]);
  let down = false;
  for (const y of [400, 380, 420, 360, 340]) {
    if (down) break;
    await page.touchscreen.tap(150, y);
    down = await until(`shared.uEye.value[1] < ${eye - 0.6}`, 14);
  }
  check('a tap on the water, and you kneel there', down, `${await page.evaluate((eye) => (eye - shared.uEye.value[1]).toFixed(2), eye)} m down`);
  await wait(3);
  const shot = async () => (await page.screenshot({ timeout: 150000 })).toString('base64');
  await shot();
  const known = await until(() => pouch.met.length > 0, 40);
  check('you get to know somebody by looking at them', known, await page.evaluate(() => pouch.met.join()));
  await page.touchscreen.tap(150, 240);
  await wait(4);
  const twice = await page.evaluate(() => {
    const all = globalThis.programs.filter(([gl, one]) => gl.isProgram(one)).map(([gl, one]) => gl.getAttachedShaders(one).map((shader) => gl.getShaderSource(shader).replace(/^#define .*$/gm, '')).sort().join());
    return all.filter((text, n) => all.indexOf(text) < n).map((text) => [...new Set(text.match(/\bu[A-Z]\w+/g))].join(' '));
  });
  check('nothing had to be compiled once more to show all this', !twice.length, twice.join(' | '));
  check('they are kept in mind', await page.evaluate(() => JSON.parse(localStorage.getItem('standing-wave')).met?.length > 0));
  // the thumb on the left walks
  const cdp = await context.newCDPSession(page), finger = (type, px, py) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: px, y: py }] });
  await finger('touchStart', 60, 400);
  for (let n = 1; n < 8; n++) { await finger('touchMove', 60, 400 + 8 * n); await wait(0.15); }
  const up = await until(`shared.uEye.value[1] > ${eye - 0.35}`, 30);
  await finger('touchEnd');
  check('a step, and you stand again', up);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await wait(1);
  await enter();
  await wait(8);
  check('another day nobody tells you again', await page.evaluate(() => pouch.met.length > 0 && !said.some((text) => /tap the water to kneel down|^rock pools$/.test(text))), await page.evaluate(() => said.join(' | ')));
  await context.close();
}

(async () => {
  await ledges();
  const { serve } = await import('../tools/serve.mjs');
  const { server, url } = await serve(), browser = await chromium.launch();
  await Promise.all(process.argv[2] === 'folk' ? [folk(browser, url)] : [folk(browser, url), phone(browser, url)]);
  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})();
