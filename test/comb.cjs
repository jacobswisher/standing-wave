// Beachcombing: whether the sea leaves things worth bending down for, seldom enough and others every day, and whether you
// can pick up what you see, and only that: gifts to keep, a shell to listen to, a starfish to throw back.
const { chromium } = require('playwright');

let failed = 0;
const check = (name, ok, detail = '') => {
  failed += !ok;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail && ` (${detail})`}`);
};

/** What the sea leaves, along kilometres of shore. */
async function gifts() {
  const { GIFTS, giftsNear, chances } = await import('../src/gifts.js'), { land, wrack } = await import('../src/world.js'), { GLYPHS } = await import('../src/spectra.js'), { placesNear } = await import('../src/places.js');
  const days = [0, 1].map((day) => {
    const found = new Map();
    for (let x = -600; x < 600; x += 25) for (let z = -400; z < 800; z += 25) for (const gift of giftsNear(x, z, 18, day)) found.set(gift.key, gift);
    return [...found.values()];
  });
  // how long the line is there: how much of the sand lies within a hand's breadth of it, by how steep it is
  let line = 0;
  for (let x = -600; x < 600; x += 2.1) for (let z = -400; z < 800; z += 2.1) {
    const [h, gx, gz] = land.survey(x, z), off = Math.abs(h - wrack.survey(x, z)[0]);
    if (off < 0.05) line += 2.1 * 2.1 * Math.hypot(gx, gz) / 0.1;
  }
  const [all, next] = days.map((day) => day.filter(({ dune }) => !dune)), up = days.map((day) => day.filter(({ dune }) => dune)), share = (which) => all.filter(which).length / all.length, off = ({ x, z, h }) => h - wrack.survey(x, z)[0];
  check('the sea leaves something every now and then', line / all.length > 15 && line / all.length < 40, `one every ${(line / all.length).toFixed(0)} m of the line, ${all.length} in all`);
  const glass = share(({ shapes }) => shapes.includes('shard')), great = share(({ great }) => great);
  check('most of it is glass, and very little is a treasure', glass > 0.65 && glass < 0.85 && great > 0.005 && great < 0.05, `${(100 * glass).toFixed(0)} %, ${(100 * great).toFixed(1)} %`);
  check('it lies where the highest waves end, or a little below', all.every((gift) => off(gift) < 0.035 && off(gift) > -0.24) && share((gift) => Math.abs(off(gift)) < 0.03) > 0.6);
  check('and in nobody\'s way', days.flat().every(({ x, z }) => !placesNear(x, z, 1.5).length));
  check('up on the dunes the wind now and then lays something free that the sea never saw', up.every((some) => some.length > 20 && some.length < 160) && up.flat().every(({ x, z, name }) => land.survey(x, z)[0] > 2.4 && name === 'petrified lightning'), `${up[0].length} there`);
  const spots = new Set(all.map(({ x, z }) => `${x},${z}`)), names = Object.keys(GIFTS);
  check('every night it brings others', next.length > 0.7 * all.length && !next.some(({ x, z }) => spots.has(`${x},${z}`)));
  check('and everything there is, sooner or later', names.every((name) => days.flat().some((gift) => gift.name === name)), `${names.length} kinds`);
  check('the same place has the same gift, if you ask again', all.slice(0, 40).every(({ name, key, x, z, draw }) => giftsNear(x, z, 0.1, 0)[0].name === name && chances(key)(7) === draw(7)));

  // the pouch: which days are over is forgotten, which stories were told is not
  let kept = null;
  globalThis.localStorage = { getItem: () => null, setItem: (_, text) => { kept = JSON.parse(text); } };
  const { collection, describe, keep, pouch, take, tally } = await import('../src/buried.js'), { DAY, hours } = await import('../src/hours.js');
  const mine = names.map((name) => days.flat().find((gift) => gift.name === name)), told = mine.map((gift) => { take(gift); return describe(gift, pouch.kept.slice(0, -1)); });
  hours.time = 5.5 * DAY;
  keep({ x: 0, z: 0, yaw: 0 });
  const stories = collection().filter(({ name }) => GIFTS[name]).map(({ stories }) => `${stories}`);
  check('the cloth tells what you heard when you picked it up', stories.length === names.length && stories.every((story, n) => story === told[n]) && told.every((text) => text && !/undefined|NaN/.test(text)));
  check('and gifts of days gone by take no room', kept.kept.length === names.length && !kept.dug.length);
  for (const { name } of mine) pouch.found[name] = 2;
  const lines = tally(2000);
  check('several are more than one', ['14 pieces of sea glass', '2 stones with a hole', "2 shark's teeth", '2 pieces of amber', '2 rubber ducks'].every((words) => lines.includes(words)), lines.slice(0, 90));
  return { GLYPHS, texts: Object.entries(GIFTS).flatMap(([name, { notes }]) => [name, ...notes]) };
}

/** Picking things up, without a picture. */
async function hands(browser, url, { GLYPHS, texts }) {
  const page = await browser.newPage();
  page.on('pageerror', (e) => check('no errors', false, e.message));
  await page.route('**/src/{main,hud}.js', (route) => route.fulfill({ contentType: 'text/javascript', body: 'export const hud = { start() {} };' }));
  await page.goto(url);
  const seen = await page.evaluate(async () => {
    const [{ PerspectiveCamera, Scene, Vector3 }, { makeCombing }, { makeStrewn, KINDS }, { makeWalker }, { DAY, hours }, { pouch }, { giftsNear }, { land }, { water }, { makeRings }, { makeSkimming }] =
      await Promise.all(['three', ...['comb', 'strewn', 'walker', 'hours', 'buried', 'gifts', 'world', 'water', 'rings', 'skim'].map((name) => `/src/${name}.js`)].map((path) => import(path)));
    const said = [], heard = [], sound = new Proxy({}, { get: (_, name) => (...what) => { heard.push([name, what[0]]); } });
    const hud = { touch: true, say: ({ name = '', text = '' }) => said.push(name, text), hush() {} };
    const camera = new PerspectiveCamera(60, innerWidth / innerHeight, 0.05, 900), strewn = makeStrewn(), rings = makeRings();
    const combing = makeCombing(camera, hud, () => sound, strewn, rings, makeSkimming(camera, hud, () => sound, strewn, rings, () => []));
    const { you, step } = makeWalker({ x: -16, z: 340, yaw: 0 }), DT = 1 / 30;
    new Scene().add(camera);
    hours.time = 1000;
    hours.step(0, false);
    let t = 1000;
    function live(seconds, { ahead = 0, otherwise = false } = {}) {
      for (const end = t + seconds; t < end; t += DT) {
        const wish = { turn: 0, tilt: 0, ahead, aside: 0 };
        combing.step(you, wish, otherwise, DT, t);
        if (combing.still) wish.ahead = 0;
        step(wish, DT, t, hours.tide, [], () => -Infinity);
        camera.position.set(-you.lean * Math.sin(you.yaw), you.eye - you.kneel, -you.lean * Math.cos(you.yaw));
        camera.rotation.set(you.pitch, you.yaw, 0, 'YXZ');
        strewn.gather(you, [], () => false, t);
        camera.updateMatrixWorld();
      }
    }
    /** Where on the screen something lies. */
    const at = ({ x, z, h }) => { const { x: right, y: up } = new Vector3(x - you.x, h + 0.01, z - you.z).project(camera); return { x: right, y: up }; };
    const before = (thing, r, aside = 0) => { Object.assign(you, { x: thing.x + aside, z: thing.z + r, vx: 0, vz: 0, yaw: 0, pitch: -0.45 }); live(0.2); };
    const far = ({ x, z }) => Math.hypot(x - you.x, z - you.z), holds = () => camera.children.length;
    /** The nearest thing of a shape that has room about it. */
    const nearest = (shape) => {
      for (let n = 0; n < 60; n++) {
        const [x, z] = [-16 - 9 * n, 340]; // to where the line crosses this column
        for (let k = 0, by = 0; k < 40; k++) { by = land.survey(x, z + by)[0] > 0.27 ? by - 0.5 : by + 0.5; Object.assign(you, { x, z: z + by }); }
        live(0.1);
        const all = strewn.about(you, 14), one = all.find((thing) => thing.shape === shape && all.every((other) => other === thing || Math.hypot(other.x - thing.x, other.z - thing.z) > 0.25));
        if (one) return one;
      }
      return null;
    };
    const seen = {};

    // a gift, from five metres off
    const [gift] = giftsNear(-16, 340, 14).sort((a, b) => far(a) - far(b));
    before(gift, 5, 0.6);
    seen.press = combing.press(you, at(gift), true);
    live(1);
    seen.leads = [combing.leads, combing.still, far(gift)];
    live(5);
    seen.gift = { name: gift.name, says: gift.notes, said: said.splice(0), away: far(gift), up: you.kneel, holds: holds(), still: combing.still, found: { ...pouch.found }, kept: [...pouch.kept], dug: pouch.dug.has(gift.key) };
    combing.press(you, { x: 0, y: 0 });
    live(1.2);
    seen.after = [combing.busy, combing.still, holds(), strewn.about(you, 6).includes(gift), Object.values(pouch.found).join()];
    Object.assign(you, { x: you.x + 2 });
    live(0.2);
    seen.gone = strewn.about(you, 6).some(({ key }) => key === gift.key);

    // on second thoughts
    const other = giftsNear(-16, 340, 60).filter(({ key }) => key !== gift.key).sort((a, b) => far(a) - far(b))[0], change = [];
    for (const what of [() => live(0.4, { ahead: 1 }), () => combing.press(you, { x: 0.9, y: 0.9 }), () => live(0.1, { otherwise: true })]) {
      before(other, 4);
      combing.press(you, at(other));
      live(0.3);
      const went = combing.leads;
      what();
      live(3);
      change.push(went && !combing.leads && !combing.busy && !pouch.dug.has(other.key));
    }
    before(other, 14);
    change.push(!combing.press(you, at(other)));
    before(other, 3);
    you.aloft = true;
    change.push(!combing.press(you, at(other)));
    you.aloft = false;
    seen.change = change.join();

    // something ordinary goes back
    const shell = nearest('cockle');
    before(shell, 1.8);
    seen.sings = combing.press(you, at(shell), true);
    seen.far = [];
    seen.shell = [combing.press(you, at(shell), false)];
    live(3);
    seen.shell.push(holds(), shell.gone, said.splice(0).join());
    combing.press(you, { x: 0, y: 0 });
    live(1);
    seen.shell.push(holds(), shell.gone, combing.busy, pouch.kept.length);
    before(shell, 1.8);
    combing.press(you, at(shell), false);
    live(3);
    seen.again = said.splice(0);
    combing.press(you, { x: 0, y: 0 });
    live(1);

    // a snail's shell goes to your ear first
    const snail = nearest('whelk');
    before(snail, 1.8);
    combing.press(you, at(snail), false);
    live(3);
    combing.press(you, { x: 0, y: 0 });
    heard.length = 0;
    live(2);
    seen.ear = [said.splice(0).join(), Math.max(...heard.filter(([name]) => name === 'hark').map(([, share]) => share))];
    combing.press(you, { x: 0, y: 0 });
    live(2);
    seen.ear.push(heard.filter(([name]) => name === 'hark').at(-1)[1], snail.gone, combing.busy);

    // and a starfish into the sea
    const star = nearest('starfish');
    before(star, 1.8);
    combing.press(you, at(star), false);
    live(3);
    heard.length = 0;
    combing.press(you, { x: 0, y: 0 });
    live(6);
    const [ring] = rings.all, ground = ring && land.at(ring.x - you.x, ring.z - you.z)[0];
    seen.star = { gone: star.gone, busy: combing.busy, ring: Boolean(ring), depth: ring && water.at(ring.x - you.x, ring.z - you.z, ground)[0] - ground, heard: heard.map(([name]) => name).filter((name) => name !== 'pick').join() };

    // a night goes by: what lies near you stays, and as you walk on along the shore you come to what is new
    before(other, 4);
    hours.time = DAY + 5;
    const days = [];
    for (let n = 0; n < 120; n++) {
      you.x += 1.1;
      live(1 / 30);
      days.push(strewn.about(you, 24).filter(({ gift }) => gift).map(({ key }) => +key.split(',')[2]));
      if (n === 3) seen.night = [strewn.about(you, 12).includes(other)];
    }
    seen.night.push(days[0].every((day) => day === 0), days.at(-1).concat(days.at(-20), days.at(-40)).every((day) => day === 1), days.slice(-60).flat().length > 5);
    before(other, 4);
    seen.night.push(strewn.about(you, 40).some(({ key }) => key === other.key));

    // whatever there is, one of each, from under your nose to where it is too far off to be seen
    const { GIFTS, typical } = await import('/src/gifts.js'), drawn = () => [...new Set(strewn.mesh.children.map(({ geometry }) => geometry))].reduce((sum, { instanceCount }) => sum + instanceCount, 0);
    const all = [
      ...Object.entries(KINDS).map(([shape, { large, tones }]) => ({ shape, large, tone: tones[0], clear: 0, gloss: 0, own: 1, back: false, reach: large ? 42 : 15 })),
      ...Object.entries(GIFTS).flatMap(([name, { shapes, large }]) => shapes.map((shape) => ({ ...typical(name), shape, large, gift: true, reach: large ? 42 : 24 }))),
    ];
    seen.farOff = [];
    before(other, 4);
    for (const { reach, ...thing } of all) for (const away of [0.5, 2, 4.4, 4.6, 9, 11.9, 12.1, 14, 23, 41, 43]) {
      strewn.gather(you, [], () => false, t);
      const none = drawn(), own = { ...thing, size: 1, pose: [1, 0, 0, 0], here: `${thing.shape} at ${away} m` };
      strewn.put(own, you.x, you.z - away);
      try {
        strewn.gather(you, [], () => false, t);
        if (drawn() - none !== (away < reach ? 1 : 0)) seen.farOff.push(own.here);
      } catch (error) { seen.farOff.push(`${own.here}: ${error.message}`); }
      strewn.about(you, 60).find(({ here }) => here === own.here).gone = true;
    }
    seen.many = all.length;
    return { ...seen, words: Object.entries(KINDS).flatMap(([name, { says = [], flies = [] }]) => [name, ...says, ...flies.slice(1)]) };
  });
  const { gift, shell, ear, star, change } = seen;
  check('a tap on something you see leads you there', seen.press && seen.leads[0] && !seen.leads[1] && seen.leads[2] < 4.6 && gift.away < 1);
  check('you hold it up, and hear what it is', gift.still && gift.holds === 1 && gift.up < 0.01 && gift.said[0] === gift.name && gift.said[1].length > 5, gift.said.join(': '));
  check('and keep it, once', `${gift.kept}` === `${gift.kept[0]}` && gift.found[gift.name] === 1 && gift.dug && seen.after.join() === 'false,false,0,false,1' && !seen.gone);
  check('you may change your mind on the way, and nobody walks off for what is too far, or from a jetty', change === 'true,true,true,true,true', change);
  check('while the coil sings, a press by a shell means dig', seen.sings === false && shell[0] === true);
  check('what is common you look at, and put back where it was', shell[1] === 1 && shell[2] === true && shell[3].startsWith('cockle') && shell.slice(4).join() === '0,false,false,1', shell[3]);
  check('of the second of a kind you hear no more than its name', seen.again.join() === 'cockle,', seen.again.join());
  check('a snail\'s shell you can hold to your ear', ear[0].startsWith('whelk') && ear[1] === 1 && ear[2] === 0 && ear[3] === false && ear[4] === false);
  check('a starfish goes back into the sea', star.gone && !star.busy && star.ring && star.depth > 0.05 && star.heard === 'whoosh,plop', `into ${(100 * star.depth).toFixed(0)} cm of water`);
  check('what the sea takes back at night it does not take from under your eyes', seen.night.join() === 'true,true,true,true,false', seen.night.join());
  check('whatever lies there is drawn from under your nose to as far as you see it', !seen.farOff.length, seen.farOff.length ? seen.farOff.slice(0, 4).join(', ') : `${seen.many} shapes`);
  const strange = new Set([...texts, ...seen.words].flatMap((text) => [...text]).filter((letter) => letter !== ' ' && !GLYPHS[letter]));
  check('there is a letter for all that is said', !strange.size, [...strange].join(' '));
}

/** The app itself, on a phone. */
async function phone(browser, url) {
  const page = await (await browser.newContext({ viewport: { width: 300, height: 480 }, hasTouch: true, isMobile: true })).newPage();
  page.on('pageerror', (e) => check('no errors', false, e.message));
  await page.route('**/src/pace.js', (route) => route.fulfill({ contentType: 'text/javascript', body: 'export const makePace = () => ({ quality: 0.3, restart() {}, look() {}, lap() {} });' }));
  const { giftsNear } = await import('../src/gifts.js'), { land } = await import('../src/world.js');
  const [gift] = giftsNear(-15.5, 336.6, 3, 0), below = Math.atan2(land.survey(gift.x, gift.z + 3)[0] + 1.68 - gift.h, 3); // the horizon
  await page.addInitScript((kept) => { if (!localStorage.getItem('standing-wave')) localStorage.setItem('standing-wave', kept); }, JSON.stringify({ dug: ['0,0'], found: {}, kept: [], at: { x: gift.x, z: gift.z + 3, yaw: 0 }, time: 1100 }));
  await page.goto(url);
  await page.evaluate(async () => { globalThis.shared = (await import('/src/world.js')).shared; });
  await page.waitForFunction(() => shared.uTime.value > 0 && shared.uEye.value[1] !== 1.7, null, { timeout: 150000, polling: 100 });
  /** Lets time go by: so many seconds, and frames, for on a busy machine those are few. */
  const wait = (seconds) => page.evaluate((seconds) => new Promise((done) => { let left = 10 * seconds; const end = performance.now() + 1000 * seconds, frame = () => (--left > 0 || performance.now() < end ? requestAnimationFrame(frame) : done()); frame(); }), seconds);
  await wait(1.5);
  await page.touchscreen.tap(150, 240); // to begin, and to look down at the sand
  await wait(3.5);
  await page.touchscreen.tap(150, 240 + 300 * Math.tan(below - 0.35)); // you look down by 0.35, and your eye sees 1 wide where it is 1 away
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('standing-wave')).kept.length, null, { timeout: 90000, polling: 100 }).catch(() => {});
  const mine = await page.evaluate(() => JSON.parse(localStorage.getItem('standing-wave')));
  check('on a phone, a tap picks up what lies before you', mine.kept.length === 1 && mine.kept[0][0] === gift.name && mine.kept[0][1] === gift.key, mine.kept.join());
}

(async () => {
  const words = await gifts(), { serve } = await import('../tools/serve.mjs');
  const { server, url } = await serve(), browser = await chromium.launch();
  await Promise.all([hands(browser, url, words), phone(browser, url)]);
  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})();
