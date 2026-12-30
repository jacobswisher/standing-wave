// The spyglass: which fingers, buttons and wheels bring things closer, and which do not; what puts it away; that everything is as it was afterwards; what there is to
// look at by night, and that Jupiter's moons keep time; what is said of it; and that a pinch on a phone does all that in a real walk.
const { chromium } = require('playwright');

let failed = 0;
const check = (name, ok, detail = '') => {
  failed += !ok;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail && ` (${detail})`}`);
};
const round = (v, digits = 2) => (typeof v === 'number' ? Number(v.toFixed(digits)) : v);

(async () => {
  const { serve } = await import('../tools/serve.mjs'), { server, url } = await serve(), browser = await chromium.launch();
  /** A page with the modules of the app in it, and nothing else. */
  async function open(size) {
    const page = await browser.newPage({ viewport: size });
    page.on('pageerror', (e) => check('no errors', false, e.message));
    page.on('console', (m) => m.type() === 'error' && check('no errors', false, m.text().slice(0, 600)));
    await page.route('**/src/{main,hud}.js', (route) => route.fulfill({ contentType: 'text/javascript', body: 'export const hud = { start() {} };' }));
    await page.goto(url);
    return page;
  }

  /** What hands do. */
  async function hands() {
    const page = await open({ width: 400, height: 800 });
    const seen = await page.evaluate(async () => {
      const { makeInput } = await import('/src/input.js'), no = () => false;
      let clock = performance.now(), held = null, pad = null;
      navigator.getGamepads = () => [pad];
      const hud = { touch: true, glass: false, rubs: null, writes: false, leads: null, flies: 0, onSun: no, onSeat: no, onPouch: no, onKite: no, onWhistle: no, onCard: no, onChart: no, point() {}, hold(stick) { held = stick; }, say() {}, greet() {} };
      const read = makeInput(hud, () => {});
      const send = (type, id, x, y, after = 8, pointerType = 'touch') => { clock += after; const e = new PointerEvent(type, { pointerId: id, pointerType, clientX: x, clientY: y, bubbles: true }); Object.defineProperty(e, 'timeStamp', { value: clock }); dispatchEvent(e); };
      /** Fingers that go from somewhere to somewhere else: { id: [[x, y], [x, y]] }. Tells what that did in all. */
      const go = (ways, steps = 12) => {
        const sum = { closer: 1, turn: 0, tilt: 0, walks: 0, pinches: false, about: null };
        for (let n = 1; n <= steps; n++) {
          for (const [id, [[x0, y0], [x1, y1]]] of Object.entries(ways)) send('pointermove', Number(id), x0 + (x1 - x0) * n / steps, y0 + (y1 - y0) * n / steps);
          const wish = read(1 / 60);
          Object.assign(sum, { closer: sum.closer * wish.closer, turn: sum.turn + wish.turn, tilt: sum.tilt + wish.tilt, walks: Math.max(sum.walks, Math.hypot(wish.ahead, wish.aside)), pinches: wish.pinches || sum.pinches, about: wish.about });
        }
        return sum;
      };
      const down = (id, x, y, after) => send('pointerdown', id, x, y, after), up = (id, x, y, after) => send('pointerup', id, x, y, after), rest = () => { const wish = read(1 / 60); return { dig: Boolean(wish.dig), closer: wish.closer, walks: Math.hypot(wish.ahead, wish.aside), turn: Math.abs(wish.turn) }; };
      down(9, 300, 700); up(9, 300, 700, 60); // the first tap only begins the walk
      rest();
      const out = {};
      // two fingers near each other that spread, and those that close again
      down(1, 180, 420); down(2, 230, 380, 30);
      out.spread = go({ 1: [[180, 420], [120, 480]], 2: [[230, 380], [290, 320]] });
      out.closes = go({ 1: [[120, 480], [180, 420]], 2: [[290, 320], [230, 380]] });
      out.left = (up(1, 180, 420, 200), go({ 2: [[230, 380], [270, 380]] })); // the one that is left looks about
      up(2, 270, 380);
      out.after = rest();
      // both of them on the left half, one after the other: not a step is made
      down(1, 90, 400); down(2, 140, 360, 60);
      out.leftHalf = go({ 1: [[90, 400], [60, 430]], 2: [[140, 360], [190, 310]] });
      up(1, 60, 430, 200); up(2, 190, 310);
      rest();
      // a thumb that looks around for a while, and then one that begins to walk not far from it
      down(1, 250, 520); go({ 1: [[250, 520], [260, 520]] });
      down(2, 120, 560, 400);
      out.walks = go({ 1: [[260, 520], [262, 521]], 2: [[120, 560], [118, 490]] });
      out.walksOn = go({ 1: [[262, 521], [292, 521]] });
      up(1, 292, 521); up(2, 118, 490);
      out.stops = rest();
      // one that walks already, and one that comes down near it to look about
      down(1, 110, 600); go({ 1: [[110, 600], [110, 540]] });
      down(2, 230, 560, 400);
      out.looks = go({ 2: [[230, 560], [290, 560]] });
      up(1, 110, 540); up(2, 290, 560);
      rest();
      // two that keep their distance do not pinch
      down(1, 200, 300); down(2, 260, 300, 30);
      out.slide = go({ 1: [[200, 300], [260, 330]], 2: [[260, 300], [320, 330]] });
      up(1, 260, 330); up(2, 320, 330);
      rest();
      // while you look through it, only a corner is left to walk with
      hud.glass = true;
      down(1, 100, 200); out.upper = go({ 1: [[100, 200], [100, 140]] }); up(1, 100, 140);
      down(1, 100, 700); out.lower = go({ 1: [[100, 700], [100, 640]] }); up(1, 100, 640);
      rest();
      down(1, 40, 200); down(2, 360, 640, 40);      // from however far apart
      out.far = go({ 1: [[40, 200], [150, 360]], 2: [[360, 640], [240, 480]] });
      up(1, 150, 360); up(2, 240, 480);
      hud.glass = false;
      rest();
      // a tap is still a tap
      down(1, 200, 500); up(1, 201, 500, 90);
      out.tap = rest();
      // a wheel, one on a trackpad, a key, the other button of a mouse, and a trigger
      hud.touch = false;
      const wheel = (deltaY, more = {}) => { const e = new WheelEvent('wheel', { deltaY, cancelable: true, bubbles: true, ...more }); dispatchEvent(e); return [rest().closer, e.defaultPrevented]; };
      out.wheel = [wheel(-100), wheel(100), wheel(-1000), wheel(-20, { ctrlKey: true })];
      const key = (type, code) => { dispatchEvent(new KeyboardEvent(type, { code })); return read(1 / 60).glass; };
      out.key = [key('keydown', 'KeyZ'), read(1 / 60).glass, key('keyup', 'KeyZ')];
      const button = (type) => { dispatchEvent(new MouseEvent(type, { button: 2 })); return read(1 / 60).glass; };
      out.button = [button('mousedown'), read(1 / 60).glass, button('mouseup')];
      const press = (...on) => { pad = { mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, n) => ({ pressed: on.includes(n) })) }; const { glass, run } = read(1 / 60); return [glass, run]; };
      out.pad = [press(6), press(), press(1)].flat();
      // over the map it is the map that comes closer
      hud.charts = true;
      out.map = [wheel(-100)[0], key('keydown', 'KeyZ')];
      key('keyup', 'KeyZ');
      return out;
    });
    await page.close();
    const { spread, closes, left, after, leftHalf, walks, walksOn, stops, looks, slide, upper, lower, far, tap, wheel, key, button, pad, map } = seen, near = (a, b, by) => Math.abs(a / b - 1) < by, still = ({ closer, pinches }) => closer === 1 && !pinches;
    const wide = (Math.hypot(170, 160) / Math.hypot(50, 40)) ** 1.5;
    check('two fingers that spread bring it closer, and closing they take it away again', near(spread.closer, wide, 0.02) && near(closes.closer, 1 / wide, 0.02) && spread.walks === 0, `${round(spread.closer)} times`);
    check('and tell what is between them, but do not turn your head', Math.abs(spread.turn) + Math.abs(spread.tilt) < 0.03 && near(spread.about.x, 0.025, 0.01) && Math.abs(spread.about.y) < 1e-6 && !left.about, `${round(spread.turn, 3)}, ${round(spread.tilt, 3)}`);
    check('the one that is left looks about, and neither of them digs', left.turn < -0.12 && still(left) && !after.dig && after.closer === 1);
    check('on the left half they do it, too, and nobody takes a step', leftHalf.closer > 1.8 && leftHalf.walks === 0, `${round(leftHalf.closer)} times`);
    check('a thumb that walks beside one that looks is no pinch', still(walks) && walks.walks > 0.9 && still(walksOn) && walksOn.walks > 0.9 && walksOn.turn < -0.1 && stops.walks === 0, `walks ${round(walks.walks)}`);
    check('nor is one that looks beside one that walks', still(looks) && looks.walks > 0.9 && looks.turn < -0.2);
    check('two fingers that keep their distance are none either', still(slide) && Math.abs(slide.turn) > 0.1);
    check('through the glass you walk with a corner only, and may pinch from wherever you like', upper.walks === 0 && Math.abs(upper.tilt) > 0.2 && lower.walks > 0.9 && far.closer < 0.3 && far.walks === 0, `${round(far.closer)} times`);
    check('a tap is still a tap', tap.dig);
    check('a wheel does it, and so do two fingers on a trackpad, without making the page larger', near(wheel[0][0], 1 / wheel[1][0], 1e-6) && wheel[0][0] > 1.2 && wheel[0][0] < 1.5 && wheel[2][0] < 2.1 && wheel[3][0] > 1.2 && wheel[3][1] && !wheel[0][1], wheel.map(([by]) => round(by)).join(', '));
    check('and a key, the other button of a mouse, or a trigger, for as long as you hold it', String([key, button]) === 'true,true,false,true,true,false' && String(pad) === 'true,false,false,false,false,true', `${key} ${button} ${pad}`);
    check('over the map it is the map that comes closer', map[0] === 1 && map[1] === false);
  }

  /** What it does, what there is to see, and what is said. */
  async function glass() {
    const page = await open({ width: 300, height: 300 });
    const seen = await page.evaluate(async () => {
      const { makeSpyglass, MOST } = await import('/src/spyglass.js'), { lens, shared, land, landWaves } = await import('/src/world.js'), { hours, DAY } = await import('/src/hours.js'), { moonsAt } = await import('/src/wanderers.js'), { weather } = await import('/src/weather.js');
      const { GLYPHS } = await import('/src/hud.js').catch(() => ({})), { PerspectiveCamera, Vector3 } = await import('three'), { sights } = await import('/src/sights.js');
      const glass = makeSpyglass(), none = { closer: 1, glass: false, pinches: false, about: null, ahead: 0, aside: 0, turn: 0, tilt: 0 }, HALF = [0.5 * Math.tan(0.7), Math.tan(0.7)], NOBODY = { yaw: 0, pitch: 0 }, DT = 1 / 60, out = {};
      const steps = (wish, n, may = true) => { const went = []; let changes = 0; for (let k = 0; k < n; k++) { changes += glass.step({ ...none, ...wish, closer: k ? 1 : wish.closer ?? 1 }, may, DT, NOBODY, HALF); went.push(lens.power); } return { went, changes, power: lens.power, up: glass.up, shows: glass.mesh.visible }; };
      out.idle = steps({}, 30);
      out.little = [steps({ closer: 1.15, pinches: true }, 40), steps({}, 40)];
      out.rises = steps({ closer: 3 }, 60);
      out.rests = steps({}, 60);
      out.most = steps({ closer: 9 }, 80);
      out.walks = steps({ ahead: 1 }, 200);
      out.again = steps({ glass: true }, 80);     // as strong as it was the last time
      out.lets = steps({}, 200);
      out.busy = [steps({ glass: true }, 60), steps({ glass: true }, 200, false), steps({ glass: true }, 60)];
      steps({}, 200);
      out.usual = (() => { const other = makeSpyglass(); for (let k = 0; k < 200; k++) other.step({ ...none, glass: true }, true, DT, NOBODY, HALF); const { power } = lens; for (let k = 0; k < 200; k++) other.step({ ...none }, true, DT, NOBODY, HALF); return power; })();
      out.MOST = MOST;

      // what is between your fingers stays there: which way that is, is worked out by a camera
      const eye = new PerspectiveCamera(1.4 * 360 / (2 * Math.PI), 0.5, 0.1, 1000);
      eye.rotation.order = 'YXZ';
      out.stays = [[0.3, -0.2, [0.6, -0.5], [0.6, -0.5]], [2, 0.9, [-0.7, 0.4], [-0.2, 0.1]], [-1, -0.7, [0.9, 0.8], [0.3, 0.6]], [0, 0, [0, 0], [0, 0]]].map(([yaw, pitch, from, to]) => {
        const you = { yaw, pitch }, way = ([x, y]) => { eye.rotation.set(you.pitch, you.yaw, 0); eye.zoom = lens.power; eye.updateProjectionMatrix(); eye.updateMatrixWorld(); return new Vector3(x, y, 0.5).unproject(eye).normalize(); }, first = way(from);
        let off = 0;
        const go = (wish, x, y) => { const now = { ...none, ...wish }; glass.step(now, true, DT, you, HALF); you.yaw += now.turn; you.pitch += now.tilt; off = Math.max(off, way([x, y]).angleTo(first)); };
        for (let k = 0; k <= 40; k++) { const [x, y] = from.map((v, n) => v + (to[n] - v) * k / 40); go({ closer: k ? 1.05 : 1, pinches: true, about: { x, y } }, x, y); }
        const high = lens.power;
        for (let k = 0; k < 60; k++) go({}, ...to);  // it still gets there when your fingers are gone
        const there = [you.yaw - yaw, you.pitch - pitch], after = lens.power;
        const last = { ...none, turn: 0.4 };
        glass.step(last, true, DT, you, HALF);
        const turned = last.turn;
        steps({ ahead: 1 }, 200);
        return { off, high, after, there, turned };
      });

      // Jupiter's moons, seen from the side: how long each takes to come back, and where the three that keep time are to each other
      const turns = [0, 1, 2, 3].map((k) => { const back = []; let last = moonsAt(0)[k]; for (let t = 1; t < 9000 && back.length < 2; t++) { const at = moonsAt(t)[k]; if (last < 0 && at >= 0) back.push(t); last = at; } return back[1] - back[0]; });
      out.turns = turns;
      const far = [0, 1, 2, 3].map((k) => { let most = 0; for (let t = 0; t < 4000; t += 2) most = Math.max(most, Math.abs(moonsAt(t)[k])); return most; });
      let meets = 0;
      for (let t = 0; t < 6000; t++) { const now = moonsAt(t), next = moonsAt(t + 1); if ([0, 1, 2].every((k) => Math.abs(now[k] / far[k]) < 0.25) && new Set([0, 1, 2].map((k) => now[k] < next[k])).size === 1) meets++; }
      Object.assign(out, { far, meets });

      // by night: each of them is told of once, if you look there, closely enough
      landWaves.observe(0, 0, 0);
      const you = { yaw: 0, pitch: 0 }, heard = [], at = (hour) => { hours.time = hour; hours.step(0); }, towards = ([x, y, z], aside = 0) => Object.assign(you, { yaw: Math.atan2(-x, -z) + aside, pitch: Math.asin(y) });
      weather.gloom = 0;
      const sky = { moon: () => shared.uMoon.value, venus: () => shared.uWander.value.slice(0, 3), jupiter: () => shared.uWander.value.slice(3, 6), saturn: () => shared.uWander.value.slice(6, 9) }, told = {};
      for (const [name, where] of Object.entries(sky)) {
        let best = null;
        for (let hour = 1350; hour < 1350 + DAY / 2; hour += 10) { at(hour); const [, high] = where(); if (shared.uSun.value[1] < -0.06 && (!best || high > best[1])) best = [hour, high]; }
        at(best[0]);
        const tell = () => { const met = glass.meets((what) => heard.includes(what), you); return met && met[0] === name ? met[1] : null; };
        towards(where());
        const bare = tell();
        steps({ closer: 9 }, 100);
        const there = tell(), aside = (towards(where(), 0.4), tell());
        towards(where());
        heard.push(name);
        told[name] = { words: there, bare, aside, again: tell(), high: best[1], long: Math.hypot(...where()) };
        weather.gloom = 1;
        heard.pop();
        told[name].clouds = tell();
        weather.gloom = 0;
        steps({ ahead: 1 }, 200);
      }
      out.told = told;
      // and the Milky Way, whose pole is among the stars in sky.js
      at(1500);
      const pole = [-0.817, 0.077, -0.572], { value: m } = shared.uStars, off = (d) => Math.abs([0, 1, 2].reduce((sum, i) => sum + pole[i] * (m[i] * d[0] + m[3 + i] * d[1] + m[6 + i] * d[2]), 0));
      const ways = Array.from({ length: 4000 }, (_, k) => { const y = 0.5 + 0.4 * (k % 97) / 97, r = Math.sqrt(1 - y * y); return [r * Math.cos(2.39996 * k), y, r * Math.sin(2.39996 * k)]; }).sort((a, b) => off(a) - off(b));
      steps({ closer: 9 }, 100);
      const band = [ways[0], ways.at(-1)].map((way) => { towards(way); return glass.meets((what) => what !== 'milky way', you); });
      out.band = [band[0]?.[1], band[1], off(ways[0]) < 0.02 && off(ways.at(-1)) > 0.5];
      steps({ ahead: 1 }, 200);

      // the sun: whoever looks at it through this is told not to
      const sunny = (hour, aside, power) => { at(hour); towards(shared.uSun.value, aside); steps({ closer: power }, 100); const is = glass.dazzled(you, 80); steps({ ahead: 1 }, 200); return is; };
      out.sun = { into: sunny(1000, 0, 4), aside: sunny(1000, 0.5, 4), bare: sunny(1000, 0, 1), night: (at(1500), towards(shared.uSun.value), steps({ closer: 4 }, 100), glass.dazzled(you, 80)) };
      steps({ ahead: 1 }, 200);
      // your pupils close for the moon, and only for that
      at(1560);
      towards(shared.uMoon.value);
      const bare = glass.opens(you);
      steps({ closer: 9 }, 100);
      out.pupils = [bare, glass.opens(you), (towards(shared.uMoon.value, 0.5), glass.opens(you))];

      // what a postcard says
      const camera = new PerspectiveCamera(80, 0.6, 0.1, 2000), show = ([x, y, z], power, hour) => {
        at(hour);
        camera.zoom = shared.uPower.value = power;
        camera.position.set(0, land.at(0, 0)[0] + 1.68, 0);
        camera.lookAt(x * 100, camera.position.y + y * 100, z * 100);
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
        const { line, more } = sights({ camera, you: { x: 0, z: 0, eye: 1.68, kneel: 0, yaw: 0, pitch: 1 }, above: false, still: false, holds: null, finds: false, places: [], marks: [], seals: [], dog: null, gulls: [], flock: [], crabs: null, pools: { homes: [], folk: [] }, castles: [], played: null, kites: [], lights: false });
        return `${line} / ${more}`;
      };
      out.cards = [['moon', 1560], ['venus', 1385], ['jupiter', 1560], ['saturn', 1440]].map(([name, hour]) => { at(hour); const way = [...sky[name]()]; return [show(way, 8, hour), show(way, 1, hour)]; });
      shared.uPower.value = 1;
      out.words = [...Object.values(told).map(({ words }) => words), out.band[0], ...out.cards.flat()].filter(Boolean);
      out.good = /^[0-9a-z.:,'\-@_/ ~]*$/.test(out.words.join(''));
      return out;
    });
    await page.close();
    const { stays: stays2, idle, little, rises, rests, most, walks, again, lets, busy, usual, MOST, turns, far, meets, told, band, sun, pupils, cards, good } = seen, grows = (went) => went.every((v, n) => !n || v >= went[n - 1] - 1e-9), one = ({ power, up, shows }) => power === 1 && !up && !shows;
    check('nothing happens while you do not use it', one(idle) && !idle.changes);
    check('who has not spread their fingers far has it back in the pocket', little[0].power > 1.1 && one(little[1]));
    check('it draws closer at once, and smoothly, and stays there', grows(rises.went) && Math.abs(rises.power - 3) < 0.01 && rises.went[5] > 1.5 && rises.went[0] < 1.4 && rises.up && rises.shows && rests.power === 3 && rests.changes < 5, rises.went.filter((_, n) => n % 6 === 0).slice(0, 6).map((v) => round(v)).join(' '));
    check(`up to ${MOST} times`, most.power === MOST);
    check('whoever walks on puts it away, and then all is exactly as it was', one(walks) && one(lets) && walks.changes < 120, `after ${walks.changes} frames`);
    check('held up again it is as strong as it was, and four times for the first time', again.power === MOST && Math.abs(usual - 4) < 0.01);
    check('what is between your fingers stays between them, while it comes closer', stays2.every(({ off, high, after }) => off < 2e-3 && high > 5 && after > high) && Math.abs(stays2[3].there[0]) + Math.abs(stays2[3].there[1]) < 1e-6, stays2.map(({ off, there: [turn, tilt] }) => `${off.toExponential(1)} off, turned ${round(turn)} and ${round(tilt)}`).join('; '));
    check('you turn as much slower as it is closer', stays2.every(({ after, turned }) => Math.abs(turned * after / 0.4 - 1) < 1e-6));
    check('it needs a free hand', busy[0].power > 7 && one(busy[1]) && one(busy[2]));
    check("three of jupiter's moons keep time, one to two to four, and the fourth does not", Math.abs(turns[2] / turns[1] - 2) < 0.01 && Math.abs(turns[2] / turns[0] - 4) < 0.02 && Math.abs(turns[3] / turns[2] - 2.33) < 0.02, turns.join(', '));
    check('never do these three meet, and each stays on its own path', meets === 0 && far.every((v, k) => Math.abs(v - [5.9, 9.4, 15, 26.3][k]) < 0.1), far.map((v) => round(v, 1)).join(', '));
    for (const [name, { words, bare, aside, again: twice, clouds, high, long }] of Object.entries(told)) check(`${name}: you are told once, if you look there closely`, words && !bare && !aside && !twice && !clouds && high > 0.15 && Math.abs(long - 1) < 1e-3, `${words}; ${round(high)} high`);
    check('and so you are of the milky way, but not beside it', band[0] && !band[1] && band[2], band[0]);
    check('nobody looks into the sun through it', sun.into && !sun.aside && !sun.bare && !sun.night);
    check('your pupils close for the moon, and for nothing beside it', pupils[0] === 1 && pupils[1] < 0.4 && pupils[2] > 0.95, pupils.map((v) => round(v)).join(', '));
    check('a postcard tells what you saw through it, and only then', cards.every(([close, bare], n) => close.includes(['the moon', 'the evening star', 'jupiter', 'saturn'][n]) && !bare.includes(['the moon', 'the evening star', 'jupiter', 'saturn'][n])), cards.map(([close]) => close).join('; '));
    check('there is a letter for all of it', good);
  }

  /** A real walk on a phone: two fingers, a step, a sentence. */
  async function walk() {
    const context = await browser.newContext({ viewport: { width: 280, height: 480 }, deviceScaleFactor: 0.5, hasTouch: true, isMobile: true }), page = await context.newPage(), errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.route('**/src/pace.js', (route) => route.fulfill({ contentType: 'text/javascript', body: 'export const makePace = () => ({ quality: 1, restart() {}, look() {}, lap() {} });' }));
    await page.addInitScript(() => localStorage.setItem('standing-wave', JSON.stringify({ dug: [], found: {}, kept: [], heard: [], lands: ['shore'], at: { x: -16.8, z: 348, yaw: 0.18 }, time: 1500 })));
    await page.goto(url);
    await page.evaluate(async () => {
      const { lens, shared } = await import('/src/world.js'), { hud } = await import('/src/hud.js'), { pouch } = await import('/src/buried.js'), { say } = hud, said = [];
      hud.say = (lines, ...more) => { said.push(lines.map(({ text }) => text).join(' / ')); return say.call(hud, lines, ...more); };
      const { uTime } = shared;
      let { value } = uTime;
      Object.assign(globalThis, { lens, shared, pouch, said, hud, frames: 0 });
      Object.defineProperty(uTime, 'value', { get: () => value, set: (to) => { value = to; globalThis.frames++; } });
    });
    const after = (n) => page.evaluate((n) => { globalThis.until = globalThis.frames + n; }, n).then(() => page.waitForFunction(() => globalThis.frames >= globalThis.until, null, { timeout: 60000 }));
    const touch = await context.newCDPSession(page), fingers = (type, ...at) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: at.map(([x, y], id) => ({ x, y, id })) });
    const look = () => page.evaluate(() => ({ power: lens.power, shares: shared.uPower.value, pixel: shared.uPixel.value, yaw: -shared.uFan.value[0], at: [...shared.uPlace.value], glass: hud.glass, said: [...said] }));
    await page.waitForFunction(() => globalThis.frames > 8 && shared.uPsi.value > 0.99, null, { timeout: 90000 });
    await page.touchscreen.tap(140, 300);
    await after(6);
    const before = await look(), shown = before.pixel * 480 * 360 / (2 * Math.PI) * 0.5; // degrees that you see from top to bottom
    const drag = async (dx) => { const { yaw } = await look(); await fingers('touchStart', [200, 200]); for (let n = 1; n <= 4; n++) await fingers('touchMove', [200 + n * dx / 4, 200]); await fingers('touchEnd'); await after(3); return Math.abs((await look()).yaw - yaw); };
    const wide = await drag(40);
    const { yaw: ahead } = await look();
    await fingers('touchStart', [175, 200], [205, 200]); // about something to the right of the middle
    for (let n = 1; n <= 6; n++) { await fingers('touchMove', [175 - 8 * n, 200], [205 + 8 * n, 200]); await after(1); }
    await fingers('touchEnd');
    await after(12);
    const close = await look(), aim = Math.atan(50 / 140 * 280 / 480 * Math.tan(shown * Math.PI / 360)) - Math.atan(50 / 140 * 280 / 480 * Math.tan(shown * Math.PI / 360) / close.power), narrow = await drag(-40);
    await fingers('touchStart', [60, 420]);     // a step, with the corner that is left for that
    await fingers('touchMove', [60, 380]);
    await fingers('touchMove', [60, 350]);
    await after(10);
    await fingers('touchEnd');
    await after(14);
    const stepped = await look();
    await context.close();
    const gone = Math.hypot(stepped.at[0] - close.at[0], stepped.at[1] - close.at[1]);
    check('on a phone two fingers bring the far shore closer', before.power === 1 && close.power > 4 && close.shares === close.power && close.glass && Math.abs(close.pixel * close.power / before.pixel - 1) < 1e-6, `${round(close.power)} times`);
    check('and you look at what was between them', Math.abs(ahead - close.yaw - aim) < 0.03, `${round(ahead - close.yaw, 3)} for ${round(aim, 3)}`);
    check('nobody takes a step by that', Math.hypot(close.at[0] - before.at[0], close.at[1] - before.at[1]) < 0.01);
    check('through it your head turns so much slower', Math.abs(wide / narrow / close.power - 1) < 0.05, `${round(wide, 3)} and ${round(narrow, 3)}`);
    check('and with a step you put it away', gone > 0.3 && stepped.power === 1 && stepped.shares === 1 && stepped.pixel === before.pixel && !stepped.glass, `${round(gone)} m`);
    check('no errors in a walk', !errors.length, errors.join(' | ').slice(0, 600));
  }

  await Promise.all([hands(), glass(), walk()]);
  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})();
