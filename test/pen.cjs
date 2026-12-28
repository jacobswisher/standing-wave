// Writing in the sand: whether the strokes make an even line where your finger goes, what becomes of it, and whether you can
// take a stick along, drag it, write with it and lay it down.
const { chromium } = require('playwright');

let failed = 0;
const check = (name, ok, detail = '') => {
  failed += !ok;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail && ` (${detail})`}`);
};

/** The strokes alone. */
async function strokes() {
  const { FURROW, makeNib, pack, POKE, unpack } = await import('../src/strokes.js'), { STROKE } = await import('../src/trails.js');
  const nib = makeNib(STROKE, 0.03, 0.0125), ring = [];
  for (let n = 0; n <= 12; n++) ring.push(...nib.to(0.2 * Math.cos(Math.PI * n / 6), 0.2 * Math.sin(Math.PI * n / 6))); // a finger that was seen at 13 places
  ring.push(...nib.up());
  const far = ring.map(({ x, z }) => Math.hypot(x, z)), gaps = ring.slice(1, -1).map(({ x, z }, n) => Math.hypot(x - ring[n].x, z - ring[n].z));
  const turns = ring.slice(1, -1).map(({ way: [a, b] }, n) => Math.asin(ring[n].way[0] * b - ring[n].way[1] * a));
  check('a dozen places on a circle make a round one', Math.min(...far) > 0.18 && Math.max(...far) < 0.201 && Math.max(...turns) < 0.35, `${ring.length} strokes, ${(1000 * Math.min(...far)).toFixed(0)} to ${(1000 * Math.max(...far)).toFixed(0)} mm from its middle`);
  check('its strokes are evenly apart', Math.min(...gaps) > 0.028 && Math.max(...gaps) < 0.0301);
  const along = (x, wide) => { let sum = 0; for (let n = -9; n <= 9; n++) sum += Math.exp(-(((x - 0.03 * n) / wide) ** 2)); return sum; };
  const line = Array.from({ length: 30 }, (_, n) => along(0.001 * n, 0.032));
  check('and add up to a line without beads', (Math.max(...line) - Math.min(...line)) / line[0] < 0.001);
  nib.to(1, 1);
  const dot = nib.up();
  nib.to(1, 1);
  nib.to(1.02, 1);
  const dash = nib.up(), drag = makeNib(FURROW, 0.08, 0.009);
  drag.to(0, 0);
  check('a touch makes a dot, and a little more a dash', dot.length === 1 && dot[0].kind === POKE && dash.length === 1 && dash[0].kind === STROKE && !drag.up().length);
  const many = Array.from({ length: 1200 }, (_, n) => ({ ...ring[n % ring.length], x: -400 + n, z: 380.123 })), kept = JSON.stringify(pack(many)), back = unpack(JSON.parse(kept));
  const off = Math.max(...back.map((one, n) => Math.hypot(one.x - many[n].x, one.z - many[n].z, 0.03 * (one.way[0] - many[n].way[0]), one.deep - many[n].deep)));
  check('they are kept to the millimetre, and take little room', off < 0.0016 && kept.length < 4e4, `${(kept.length / 1000).toFixed(0)} kB at most`);
}

const HUD = 'export const hud = { start() {} };';
const LOAD = (names) => `Promise.all(${JSON.stringify(['three', ...names.map((name) => `/src/${name}.js`)])}.map((path) => import(path)))`;

/** What becomes of it: in a picture that nobody sees. */
async function sand(browser, url) {
  const page = await browser.newPage();
  page.on('pageerror', (e) => check('no errors', false, e.message));
  await page.route('**/src/{main,hud}.js', (route) => route.fulfill({ contentType: 'text/javascript', body: HUD }));
  await page.goto(url);
  const seen = await page.evaluate(async (load) => {
    const [{ WebGLRenderer }, { makeTraces }, { pouch, keep }, { makeNib }, { STROKE }, { land, landWaves, shared }, { water }] = await eval(load);
    const renderer = new WebGLRenderer(), traces = makeTraces(renderer), you = { x: -30, z: 330, yaw: 0 }, nobody = { near: [], left: 0 };
    let t = 0;
    /** Lets time go by, `calm`: without waves. */
    function live(seconds, { wind = 1, tide = 0 } = {}) {
      for (const end = t + seconds; t < end; t += 1 / 30) {
        landWaves.observe(you.x, you.z, t);
        water.observe(you.x, you.z, t, tide);
        traces.step(you, wind / 30, nobody, () => []);
      }
    }
    /** To where the land is so high, on from (x, z). */
    function level(high, x, z) {
      for (let n = 0; n < 60; n++) { const [h, gx, gz] = land.survey(x, z), steep = Math.hypot(gx, gz) + 1e-3, by = Math.max(-3, Math.min(3, (high - h) / steep)); x += by * gx / steep; z += by * gz / steep; }
      return [x, z];
    }
    const nib = makeNib(STROKE, 0.03, 0.0125), out = {};
    function write([x, z]) { const all = [...nib.to(x, z), ...nib.to(x + 0.3, z), ...nib.up()]; traces.scratch(all); return all; }
    const low = level(0.05, -30, 330), dry = level(0.6, -30, 330);
    [you.x, you.z] = low;
    live(0.1);
    const [wet, high] = [write(low), write(dry)], deep = (all) => all.reduce((sum, one) => sum + one.deep, 0) / all.length, was = [deep(wet), deep(high)];
    out.asked = traces.washed;
    live(0.03);
    live(20);
    out.waves = [deep(wet) / was[0], deep(high) / was[1], traces.washed, traces.washed, pouch.written.length === high.length];
    // half an hour later, and in the rain
    const before = deep(high);
    live(60, { wind: 13 });
    out.rain = deep(high) / before;
    // a foot, and a hand
    [you.x, you.z] = dry;
    const [first, last] = [write([dry[0], dry[1] + 1]), write([dry[0], dry[1] + 2])], fresh = [first[4].deep, deep(last)];
    live(0.1);
    traces.print({ x: first[4].x, z: first[4].z, force: 1 }, you);
    out.foot = [first[4].deep / fresh[0], deep(last) / fresh[1]];
    for (let n = 0; n < 8; n++) traces.smooth(last[4].x, last[4].z, 0.3);
    live(1);
    out.hand = [last.some((one) => pouch.written.includes(one)), traces.writtenNear(last[4].x, last[4].z, 0.2), traces.writtenNear(first[4].x, first[4].z, 0.2)];
    // no more of it than a phone can draw, and all of it is still there when you come back
    for (let n = 0; n < 200; n++) write([dry[0], dry[1] + 3 + 0.01 * n]);
    out.most = pouch.written.length;
    keep(you);
    out.kept = JSON.parse(localStorage.getItem('standing-wave')).written.length / 5;
    out.newest = Math.abs(pouch.written[0].z - dry[1] - 4.99);
    return out;
  }, LOAD(['traces', 'buried', 'strokes', 'trails', 'world', 'water']));
  check('waves take what is written where they come, and nothing else', !seen.asked && seen.waves[0] < 0.05 && seen.waves[1] > 0.97 && seen.waves[2] && !seen.waves[3] && seen.waves[4], `${(100 * seen.waves[0]).toFixed(0)} % and ${(100 * seen.waves[1]).toFixed(0)} % are left after 20 s`);
  check('a minute of rain takes more than half of it', seen.rain < 0.5 && seen.rain > 0.2, `${(100 * seen.rain).toFixed(0)} % left`);
  check('so does a foot, but only where it treads', seen.foot[0] < 0.4 && seen.foot[1] > 0.95);
  check('and a hand smooths it away', !seen.hand[0] && !seen.hand[1] && seen.hand[2]);
  check('the latest of it is kept', seen.most === 1200 && seen.kept === 1200 && seen.newest < 0.02);

  // and it can be read again another day
  await page.reload();
  const again = await page.evaluate(async () => (await import('/src/buried.js')).pouch.written.length);
  check('and there when you come back', again === 1200);
}

/** Taking a stick along, without a picture. */
async function hands(browser, url) {
  const page = await browser.newPage({ viewport: { width: 400, height: 640 } });
  page.on('pageerror', (e) => check('no errors', false, e.message));
  await page.route('**/src/{main,hud}.js', (route) => route.fulfill({ contentType: 'text/javascript', body: HUD }));
  await page.goto(url);
  const seen = await page.evaluate(async (load) => {
    const [{ Group, PerspectiveCamera, Scene, Vector3 }, { makeCombing }, { makePen }, { makeStrewn, KINDS }, { makeWalker }, { hours }, { land }, { water }, { GLYPHS }, { FURROW }, { makeGround }, { pouch }] = await eval(load);
    makeGround();                  // it knows of the shadow
    const all = [], said = { get last() { return all.at(-1) ?? ''; } }, heard = [], sound = new Proxy({}, { get: (_, name) => (...what) => { heard.push([name, what[0]]); } });
    const hud = { touch: true, holds: false, writes: false, say: (lines) => all.push(lines.map(({ text }) => text).join(' / ')), hush() {} };
    const drawn = [], dragged = [], smoothed = [], traces = { scratch: (strokes, along) => (along ? dragged : drawn).push(...strokes), smooth: (...where) => smoothed.push(where), writtenNear: () => false, washed: false };
    const camera = new PerspectiveCamera(80, innerWidth / innerHeight, 0.05, 900), strewn = makeStrewn(), pen = makePen(camera, hud, () => sound, strewn, traces);
    const combing = makeCombing(camera, hud, () => sound, strewn, null, null, pen), { you, step } = makeWalker({ x: -20, z: 340, yaw: 2 }), DT = 1 / 30;
    new Scene().add(new Group().add(camera));
    let t = 1000;
    function live(seconds, { ahead = 0, run = false, nib = null } = {}) {
      for (const end = t + seconds; t < end - 1e-6; t += DT) {
        const wish = { turn: 0, tilt: 0, ahead, aside: 0, run, nib: hud.writes ? nib ?? [] : null };
        nib = null;
        combing.step(you, wish, false, DT, t);
        if (combing.still) wish.ahead = 0;
        step(wish, DT, t, 0, [], () => -Infinity);
        pen.step(you, DT);
        camera.position.set(-you.lean * Math.sin(you.yaw), you.eye - you.kneel, -you.lean * Math.cos(you.yaw));
        camera.rotation.set(you.pitch, you.yaw, 0, 'YXZ');
        strewn.gather(you, [], () => false, t);
        camera.updateMatrixWorld();
      }
    }
    const on = ({ x, z }) => { const { x: right, y: up } = new Vector3(x - you.x, land.at(x - you.x, z - you.z)[0], z - you.z).project(camera); return { x: right, y: up }; };
    // high enough for a quiet walk
    let x = -30, z = 330;
    for (let n = 0; n < 60; n++) { const [h, gx, gz] = land.survey(x, z), steep = Math.hypot(gx, gz) + 1e-3, by = Math.max(-3, Math.min(3, (0.7 - h) / steep)); x += by * gx / steep; z += by * gz / steep; }
    const [, gx, gz] = land.survey(x, z), yaw = Math.atan2(gx, gz) + Math.PI / 2;
    Object.assign(you, { x, z, yaw, pitch: -0.8 });
    live(0.2);
    strewn.put({ shape: 'branch', name: 'long stick', large: true, back: false, own: 0.5, tone: KINDS.branch.tones[0], clear: 0, gloss: 0, size: 1.1, thick: 1, pose: [Math.cos(yaw), Math.sin(yaw), 0, 0] }, x - 1.5 * Math.sin(yaw), z - 1.5 * Math.cos(yaw));
    live(0.1);
    const lies = () => strewn.about(you, 8).filter(({ own }) => own === 0.5), out = {}, [stick] = lies();

    // anywhere along it will do
    const end = { x: stick.x + 0.5 * Math.cos(yaw), z: stick.z - 0.5 * Math.sin(yaw) }, beside = { x: stick.x - 0.35 * Math.sin(yaw), z: stick.z - 0.35 * Math.cos(yaw) };
    out.beside = combing.press(you, on(beside));
    out.took = combing.press(you, on(end));
    live(3);
    out.held = { holds: pen.holds && hud.holds, words: said.last, gone: stick.gone, kneel: you.kneel, pitch: you.pitch };

    // along the beach, and then in haste
    const from = { ...you };
    live(3, { ahead: 1 });
    const beam = (one) => (one.x - from.x) * Math.cos(yaw) - (one.z - from.z) * Math.sin(yaw), gaps = dragged.slice(1).map((one, n) => Math.hypot(one.x - dragged[n].x, one.z - dragged[n].z));
    out.line = { length: dragged.length * 0.08, went: Math.hypot(you.x - from.x, you.z - from.z), kinds: dragged.every(({ kind }) => kind === FURROW), aside: [Math.min(...dragged.map(beam)), Math.max(...dragged.map(beam))], gap: [Math.min(...gaps.slice(0, -1)), Math.max(...gaps)] };
    live(1, { ahead: 1, run: true });
    const count = dragged.length;
    live(2, { ahead: 1, run: true });
    out.haste = dragged.length - count;
    live(1);

    // a stroke, where a finger goes
    you.pitch = -0.5;
    live(0.1);
    combing.press(you, { x: 0.1, y: -0.3 });
    live(1);
    out.stands = { writes: pen.writes && hud.writes, words: said.last, pitch: you.pitch, kneel: you.kneel, lamp: Boolean(pen.lamp) };
    const path = Array.from({ length: 31 }, (_, n) => ({ x: -0.6 + n / 30, y: 0.2 * Math.cos(n / 5), down: true })), here = { x: you.x, z: you.z };
    for (const place of path) live(DT, { nib: [place] });
    live(DT, { nib: [{ down: false }] });
    const off = drawn.map((one) => { const { x: right, y: up } = on(one); return Math.abs(up - 0.2 * Math.cos((right + 0.6) * 6)); });
    out.stroke = { strokes: drawn.length, off: Math.max(...off), ends: [on(drawn[0]).x, on(drawn.at(-1)).x], still: Math.hypot(you.x - here.x, you.z - here.z), sounds: heard.filter(([name, speed]) => name === 'scratch' && speed > 0.05).length };

    // a dot; then smoothed with two fingers
    const before = drawn.length;
    live(DT, { nib: [{ x: 0.3, y: 0.4, down: true }] });
    live(DT, { nib: [{ down: false }] });
    out.dot = drawn.length - before;
    live(DT, { nib: [{ x: 0.3, y: 0.4, down: false, wipes: true }] });
    live(DT, { nib: [{ down: false }] });
    out.smooth = [smoothed.length, drawn.length - before, Math.hypot(smoothed[0]?.[0] - drawn.at(-1).x, smoothed[0]?.[1] - drawn.at(-1).z)];

    // whoever pauses at the right edge moves on, and what is written stays where it is
    const edge = drawn.length;
    for (const y of [0, 0.03, 0.06, 0.09, 0.12]) live(DT, { nib: [{ x: 0.8, y, down: true }] });
    live(DT, { nib: [{ down: false }] });
    live(0.4);
    out.waits = Math.hypot(you.x - here.x, you.z - here.z);
    live(2);
    out.moved = [on(drawn[edge]).x, Math.hypot(you.x - here.x, you.z - here.z), pen.writes];

    // then on
    live(0.2, { ahead: 1 });
    live(1);
    out.on = { writes: pen.writes || hud.writes, holds: pen.holds, words: said.last, pitch: you.pitch, kneel: you.kneel };

    // with a mouse that is locked in place: it moves the tip, and the view follows
    hud.touch = false;
    combing.press(you, { x: 0, y: 0 });
    live(1);
    const start = pen.tipOn(you), mouse = drawn.length;
    live(DT, { nib: [{ dx: 40, dy: 0, down: false }, { down: true }, { dx: 0, dy: 30, down: true }, { down: false }] });
    const then = pen.tipOn(you), spot = { x: you.x, z: you.z };
    out.mouse = [(then.x - start.x) * innerWidth / 2, (start.y - then.y) * innerHeight / 2, drawn.length > mouse];
    for (let n = 0; n < 40; n++) live(DT, { nib: [{ dx: 12, dy: 0, down: false }] });
    live(1);
    out.follows = [pen.tipOn(you).x, Math.hypot(you.x - spot.x, you.z - spot.z)];

    // the first press of the key only gets you out of it; the second lays the stick down, and there it lies
    pen.back();
    live(0.8);
    out.back = [pen.writes, pen.holds];
    pen.back();
    live(1.5);
    const [now] = lies().filter(({ gone }) => !gone);
    out.laid = { holds: pen.holds || hud.holds || combing.busy, away: now && Math.hypot(now.x - you.x, now.z - you.z), hand: pen.hand };
    you.pitch = -0.8;
    live(0.1);
    out.again = Boolean(now) && combing.press(you, on(now));
    live(4);
    out.again &&= pen.holds;
    // for something better you lay it down by yourself
    const bay = { x: you.x - 2.2 * Math.sin(you.yaw), z: you.z - 2.2 * Math.cos(you.yaw) };
    strewn.put({ shape: 'shard', name: 'green glass', gift: true, own: 0.6, tone: [430, 0.7, 0.8, 0, 1], clear: 0.9, gloss: 0.2, size: 1, thick: 1, pose: [1, 0, 0, 0], key: '7,7', notes: ['somebody had a good summer'], draw: () => 0 }, bay.x, bay.z);
    live(0.1);
    out.gift = [combing.press(you, on(bay)), pen.holds];
    live(5);
    out.gift.push(pen.holds, combing.busy, pouch.kept.length, said.last);
    combing.press(you);
    live(2);
    // or put it away with everything else
    const [there] = lies().filter(({ gone }) => !gone);
    you.yaw = Math.atan2(you.x - there.x, you.z - there.z);
    you.pitch = -0.8;
    live(0.1);
    combing.press(you, on(there));
    live(3);
    out.gift.push(pen.holds);
    combing.press(you);
    live(1.5);
    out.away = !pen.holds && !combing.busy;
    out.strange = [...new Set(all.join(''))].filter((letter) => letter !== ' ' && letter !== '/' && !GLYPHS[letter]).join(' ');
    return out;
  }, LOAD(['comb', 'pen', 'strewn', 'walker', 'hours', 'world', 'water', 'spectra', 'strokes', 'ground', 'buried']));
  const { held, line, stands, stroke } = seen;
  check('you pick up a long stick by either end', !seen.beside && seen.took && held.holds && held.gone && held.words.includes('good for writing in the sand') && held.kneel < 0.01 && Math.abs(held.pitch + 0.35) < 0.02, held.words);
  check('it draws a line beside you as you walk', line.kinds && line.length > 0.85 * line.went && line.aside[0] > 0.2 && line.aside[1] < 0.5 && line.gap[0] > 0.07 && line.gap[1] < 0.09, `${line.length.toFixed(1)} m in ${line.went.toFixed(1)}`);
  check('unless you run', seen.haste === 0);
  check('press, and you stand still and look at the sand', stands.writes && stands.lamp && stands.pitch < -0.9 && stands.kneel > 0.2, stands.words);
  check('it writes where your finger goes', stroke.strokes > 25 && stroke.off < 0.02 && Math.abs(stroke.ends[0] + 0.6) < 0.05 && Math.abs(stroke.ends[1] - 0.4) < 0.05 && stroke.still < 0.01 && stroke.sounds > 15, `${stroke.strokes} strokes, ${(1000 * stroke.off).toFixed(0)} ‰ of the picture off`);
  check('a tap makes a dot, two fingers smooth it', seen.dot === 1 && seen.smooth[0] === 1 && seen.smooth[1] === 1 && seen.smooth[2] < 0.02);
  check('at the edge you take a step aside, but not before you pause', seen.waits < 0.01 && seen.moved[0] < -0.1 && seen.moved[0] > -0.4 && seen.moved[1] > 0.3 && seen.moved[2], `${seen.moved[1].toFixed(2)} m`);
  check('who walks on takes the stick along', !seen.on.writes && seen.on.holds && seen.on.pitch > -0.6 && seen.on.kneel < 0.01, seen.on.words);
  check('a locked mouse moves its tip as far as you move it, and the view goes with it', Math.abs(seen.mouse[0] - 40) < 2 && Math.abs(seen.mouse[1] - 30) < 2 && seen.mouse[2] && seen.follows[0] < 0.8 && seen.follows[1] > 0.3, seen.mouse.slice(0, 2).map((v) => v.toFixed(1)).join(' and '));
  check('you can stop, lay it down, and pick it up again', !seen.back[0] && seen.back[1] && !seen.laid.holds && seen.laid.away < 2.5 && !seen.laid.hand && seen.again && seen.away);
  check('for a gift you lay it down by yourself', seen.gift[0] && seen.gift[1] && !seen.gift[2] && seen.gift[3] && seen.gift[4] === 1 && seen.gift[5].startsWith('green glass') && seen.gift[6], seen.gift[5]);
  check('there is a letter for all that is said', !seen.strange, seen.strange);
}

/** The app itself, on a phone: a tap to take a stick, one to begin, and then a finger. */
async function phone(browser, url) {
  const SIZE = { width: 300, height: 480 }, context = await browser.newContext({ viewport: SIZE, hasTouch: true, isMobile: true }), page = await context.newPage();
  page.on('pageerror', (e) => check('no errors', false, e.message));
  page.on('console', (message) => { if (message.type() === 'error') check('no errors', false, message.text().slice(0, 300)); });
  await page.route('**/src/pace.js', (route) => route.fulfill({ contentType: 'text/javascript', body: 'export const makePace = () => ({ quality: 0.6, restart() {}, look() {}, lap() {} });' }));

  // where a long stick lies in the open
  const blank = await context.newPage();
  await blank.route('**/src/{main,hud}.js', (route) => route.fulfill({ contentType: 'text/javascript', body: HUD }));
  await blank.goto(url);
  const { place, common } = await blank.evaluate(async () => {
    const { makeStrewn } = await import('/src/strewn.js'), { land, landWaves } = await import('/src/world.js'), strewn = makeStrewn(), sticks = new Map();
    let all = 0, place = null;
    for (let k = 0; k < 60; k++) {
      const you = { x: -30 + 6 * k * Math.cos(2.4 * k), z: 330 + 6 * k * Math.sin(2.4 * k) };
      if (land.survey(you.x, you.z)[0] < 0.3) continue;
      landWaves.observe(you.x, you.z, 0);
      strewn.gather(you, [], () => false, 0);
      all++;
      for (const stick of strewn.about(you, 20)) if (stick.shape === 'branch') {
        sticks.set(k, true);
        const [h, gx, gz] = land.survey(stick.x, stick.z), yaw = Math.atan2(gx, gz) + Math.PI;
        const from = { x: stick.x + 1.8 * Math.sin(yaw), z: stick.z + 1.8 * Math.cos(yaw) }, ground = land.survey(from.x, from.z)[0];
        if (!place && h > 0.45 && h < 1.2 && Math.hypot(gx, gz) < 0.15) place = { ...from, yaw, down: Math.atan2(ground + 1.68 - h, 1.8) };
      }
    }
    return { place, common: sticks.size / all };
  });
  await blank.close();
  check('there is a long stick within 20 m of most places', common > 0.5 && place, `${(100 * common).toFixed(0)} %`);
  if (!place) return;
  await page.addInitScript((kept) => { if (!localStorage.getItem('standing-wave')) localStorage.setItem('standing-wave', kept); }, JSON.stringify({ dug: ['0,0'], found: {}, kept: [], at: place, time: 900 }));
  await page.goto(url);
  await page.evaluate(async () => {
    globalThis.shared = (await import('/src/world.js')).shared;
    globalThis.hud = (await import('/src/hud.js')).hud;
    globalThis.pouch = (await import('/src/buried.js')).pouch;
    const { say } = hud;
    globalThis.said = [];
    hud.say = (lines, ...rest) => { said.push(...lines.map(({ text }) => text)); say.call(hud, lines, ...rest); };
  });
  const until = (what, seconds) => page.waitForFunction(what, null, { timeout: 1000 * seconds, polling: 100 }).then(() => true, () => false);
  await page.waitForFunction(() => shared.uTime.value > 0 && shared.uEye.value[1] !== 1.7, null, { timeout: 150000, polling: 100 });
  const wait = (seconds) => page.evaluate((seconds) => new Promise((done) => { let left = 10 * seconds; const end = performance.now() + 1000 * seconds, frame = () => (--left > 0 || performance.now() < end ? requestAnimationFrame(frame) : done()); frame(); }), seconds);
  await wait(1.5);
  await page.touchscreen.tap(150, 240);
  await wait(3.5);
  await page.touchscreen.tap(150, 240 + 240 * Math.tan(place.down - 0.35) / Math.tan(40 * Math.PI / 180));
  const took = await until(() => hud.holds, 20);
  await wait(1.5);
  await page.touchscreen.tap(150, 330);
  const writes = await until(() => hud.writes, 20);
  await wait(2);
  await page.addStyleTag({ content: 'body > canvas ~ canvas { visibility: hidden !important }' }); // no words
  const shot = async () => (await page.screenshot({ timeout: 150000 })).toString('base64'), before = await shot();
  const cdp = await context.newCDPSession(page), finger = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await finger('touchStart', 70, 260);
  for (let n = 1; n <= 12; n++) { await finger('touchMove', 70 + 11 * n, 260); await wait(0.1); }
  await finger('touchEnd');
  await wait(1.6);                 // the stick moves out of the way
  const after = await shot(), count = await page.evaluate(() => pouch.written.length);
  /** How much each row of the picture has changed, on average over some columns. */
  const change = await page.evaluate(async ([one, other]) => {
    const pixels = async (png) => { const image = await createImageBitmap(new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))])), pen = new OffscreenCanvas(image.width, image.height).getContext('2d'); pen.drawImage(image, 0, 0); return pen.getImageData(0, 0, image.width, image.height); };
    const [a, b] = [await pixels(one), await pixels(other)], scale = a.width / 300;
    return Array.from({ length: 480 }, (_, y) => { let sum = 0, n = 0; for (let x = 85; x < 190; x++) for (let c = 0; c < 3; c++, n++) { const i = 4 * (Math.round(y * scale) * a.width + Math.round(x * scale)) + c; sum += Math.abs(a.data[i] - b.data[i]); } return sum / n; });
  }, [before, after]);
  const near = Math.max(...change.slice(252, 269)), beyond = change.slice(180, 235).concat(change.slice(285, 300)).reduce((a, b) => a + b) / 70;
  check('on a phone, a tap takes a stick, another begins, and a finger writes', took && writes && count > 12, `${count} strokes`);
  check('and what it wrote is seen, there and nowhere else', near > 6 && near > 5 * beyond, `${near.toFixed(1)} steps of 255 against ${beyond.toFixed(1)}`);
  await page.touchscreen.tap(27, 88);
  const left = await until(() => !hud.writes && hud.holds, 20);
  await wait(1);
  await page.touchscreen.tap(27, 88);
  const laid = await until(() => !hud.holds, 20), kept = await page.evaluate(() => JSON.parse(localStorage.getItem('standing-wave')).written?.length / 5);
  check('the sign in the corner ends it, and lays the stick down', left && laid && kept === count, await page.evaluate(() => said.slice(-3).join(' / ')));
}

(async () => {
  const { serve } = await import('../tools/serve.mjs');
  const { server, url } = await serve(), browser = await chromium.launch();
  await Promise.all([strokes(), sand(browser, url), hands(browser, url), phone(browser, url)]);
  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})();
