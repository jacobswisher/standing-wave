// A dog: whether its feet stay where they stand and its bones as long as they are, and what it does, with somebody it does
// not know, with a friend, with a stick, and where it must not go. And whether it can be called and stroked with a finger.
// Runs all of its parts, or those that are named: node test/dog.cjs body phone
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

let failed = 0;
const check = (name, ok, detail = '') => {
  failed += !ok;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail && ` (${detail})`}`);
};

const blank = async (browser, url, kept) => {
  const page = await browser.newPage();
  page.on('pageerror', (e) => check('no errors', false, e.message));
  await page.route('**/src/{main,hud}.js', (route) => route.fulfill({ contentType: 'text/javascript', body: 'export const hud = { start() {} };' }));
  if (kept) await page.addInitScript((kept) => localStorage.setItem('standing-wave', kept), JSON.stringify(kept));
  await page.goto(url);
  return page;
};
const cm = (v) => `${(100 * v).toFixed(1)} cm`, some = (numbers) => numbers.map((v) => v.toFixed(1)).join(', ');

/** How it walks, trots, runs, and gets down and up again, over the dunes. */
async function body(browser, url) {
  const page = await blank(browser, url), seen = await page.evaluate(async () => {
    const [{ makeGait, BONES, LEG, TAIL, TRUNK, STEP, beat }, { land }] = await Promise.all(['gait', 'world'].map((name) => import(`/src/${name}.js`)));
    const DT = 1 / 60, out = {}, far = (a, b) => Math.hypot(...a.map((v, n) => v - b[n])), you = { x: 0, z: 0 };
    /** So many seconds of it, `does(t)`: what it does then. Going in a wide circle over the beach from (4, 356). */
    function live(seconds, speed, does = () => ({})) {
      const gait = makeGait(), dog = { x: 4, z: 356, way: 0.3, speed, turn: 0.12 * Math.min(1, speed), phase: 0, level: -9, tail: { up: 0, wags: 0.3 } };
      const worst = { slides: 0, bones: 0, trunk: 0, under: 0, over: 0, fast: 0 }, stood = [null, null, null, null];
      let was = null;
      for (let t = 0; t < seconds; t += DT) {
        Object.assign(dog, does(t));
        dog.x += speed * Math.cos(dog.way) * DT;
        dog.z += speed * Math.sin(dog.way) * DT;
        dog.way += dog.turn * DT;
        dog.phase += speed ? beat(speed) * DT : 0;
        gait.step(dog, you, DT, t);
        const at = (k) => [...gait.lines.slice(4 * k, 4 * k + 3)], ground = ([x, , z]) => land.at(x, z)[0], most = (key, v) => { worst[key] = Math.max(worst[key], v); };
        for (let k = 0; k < TRUNK - 1; k++) most('trunk', Math.abs(far(at(k), at(k + 1)) / STEP - 1));
        gait.feet.forEach((foot, n) => {
          const first = TRUNK + TAIL + n * LEG, [hip, , knee, , ankle, ball, toe] = Array.from({ length: LEG }, (_, k) => at(first + k)), bones = n > 1 ? BONES.hind : BONES.fore;
          [[hip, knee], [knee, ankle], [ankle, ball], [ball, toe]].forEach(([a, b], k) => most('bones', Math.abs(far(a, b) - bones[k])));
          most('under', ground(ball) - ball[1]);
          if (foot.air || (dog.digs && n < 2)) { stood[n] = null; return; }
          most('over', ball[1] - ground(ball));
          stood[n] ??= ball;
          most('slides', Math.hypot(ball[0] - stood[n][0], ball[2] - stood[n][2]));
        });
        const lines = Array.from({ length: gait.lines.length / 4 }, (_, k) => at(k));
        if (was) lines.forEach((point, k) => most('fast', far(point, was[k]) / DT));
        was = lines;
      }
      return worst;
    }
    for (const [name, speed] of Object.entries({ strolls: 0.6, walks: 1.1, trots: 2.5, lopes: 4.6, runs: 7.6 })) out[name] = live(8, speed);
    for (const pose of ['sit', 'lie', 'bow', 'digs']) out[pose] = live(6, 0, (t) => { const s = Math.min(1, Math.max(0, Math.min(t - 1, 5 - t) / 0.6)); return { turn: 0, [pose]: s * s * (3 - 2 * s) }; });
    return out;
  });
  const worst = (key, names = Object.keys(seen)) => Math.max(...names.map((name) => seen[name][key])), still = ['sit', 'lie', 'bow', 'digs'];
  check('its feet stay where they stand, whether it strolls or runs', worst('slides') < 0.03, `at most ${cm(worst('slides'))}`);
  check('on the sand, and not in it', worst('under') < 0.001 && worst('over') < 0.06, `at most ${cm(worst('over'))} from it to the middle of a foot`);
  check('no bone gets any longer', worst('bones') < 0.05 && worst('trunk') < 0.001, `at most ${cm(worst('bones'))}`);
  check('and nothing of it jumps', worst('fast', still) < 14 && worst('fast') < 24, `at most ${worst('fast').toFixed(0)} m/s as it runs, ${worst('fast', still).toFixed(0)} as it lies down`);
  await page.close();
}

/** A beach at noon without a picture, you on it, and the dog. What it shares with `play` is in `it`. */
async function beach(browser, url, kept) {
  const page = await blank(browser, url, { dug: [], found: {}, kept: [], time: 720, at: { x: -16.8, z: 348, yaw: 0.4 }, ...kept });
  await page.evaluate(async () => {
    const names = ['dog', 'birds', 'landmarks', 'trees', 'walker', 'water', 'hours', 'world', 'buried', 'strewn', 'toy', 'places', 'banks'];
    const it = globalThis.it = Object.assign({}, ...await Promise.all(names.map((name) => import(`/src/${name}.js`)))), { Group } = await import('three');
    const { land, water, pouch, hours } = it, DT = 1 / 30, said = [], hud = { say: (lines) => said.push(lines.map(({ text }) => text).join(' / ')), touch: true };
    hours.step(0, false);
    const dog = it.makeDog(hud), birds = it.makeBirds(), landmarks = it.makeLandmarks(), trees = it.makeTrees(), strewn = it.makeStrewn(), { you, step } = it.makeWalker(pouch.at);
    let toy = null, bank = null, fly = () => {};
    Object.assign(it, {
      dog, you, landmarks, said, t: 1000, calls: {}, DT,
      wish: () => ({}),            // where you mean to go
      situation: {},               // what you are doing besides
      worst: { inside: -9, near: 9, fast: 0, seals: 99 },
      far: ({ x, z } = dog) => Math.hypot(x - you.x, z - you.z),
      stick: null,
      put(x, z, yaw = you.yaw) { Object.assign(you, { x, z, yaw, vx: 0, vz: 0 }); bank = it.banksNear(x, z, 90)[0]; },
      /** On along that way, or to a place. */
      along: (yaw, ahead = 0.5, run = false) => () => ({ ahead, run, turn: Math.max(-0.1, Math.min(0.1, Math.atan2(Math.sin(yaw - you.yaw), Math.cos(yaw - you.yaw)))) }),
      to: ({ x, z }, ahead = 0.5) => (Math.hypot(x - you.x, z - you.z) < 0.4 ? {} : it.along(Math.atan2(you.x - x, you.z - z), ahead)()),
      /** Along the beach, where it is so high. */
      shore: (high, ahead = 0.5, run = false) => () => {
        const [h, gx, gz] = land.at(0, 0), steep = Math.hypot(gx, gz) + 1e-3, side = Math.sign(gz * Math.sin(you.yaw) - gx * Math.cos(you.yaw)) || 1, up = Math.max(-0.6, Math.min(0.6, 0.9 * (high - h)));
        return it.along(Math.atan2((side * gz - up * gx) / steep, (-side * gx - up * gz) / steep), ahead, run)();
      },
      /** Goes on for so many seconds, or until `ends`. Returns how many it were. */
      live(seconds, ends = () => false) {
        const begun = it.t;
        while (it.t < begun + seconds) {
          it.t += DT;
          const { t } = it, { ahead = 0, aside = 0, run = false, turn = 0 } = it.wish(t);
          step({ turn, tilt: 0, ahead, aside, run }, DT, t, t, trees.near.concat(landmarks.solid, dog.solid), landmarks.floor);
          landmarks.gather(you, t);
          trees.gather(you.x, you.z, t);
          birds.step(you, landmarks.near, trees.near, t, DT);
          fly();
          toy?.step(you, DT, t);
          const was = { ...dog };
          dog.step(you, {
            solid: trees.near.concat(landmarks.solid, landmarks.low(0.9)), gulls: birds.gulls.filter(({ mode, perch }) => mode === 'sat' && !perch?.key), shy: bank ?? null, toy, holds: false, stone: false,
            hand: null, flying: null, pit: null, held: null, busy: false, aloft: you.aloft, seeks: false, begun: 1000, fine: 1, ...it.situation,
          }, t, DT);
          dog.tell();
          for (const { kind } of dog.calls) it.calls[kind] = (it.calls[kind] ?? 0) + 1;
          if (dog.here) {
            if (was.here) it.worst.fast = Math.max(it.worst.fast, Math.hypot(dog.x - was.x, dog.z - was.z) / DT);
            for (const { dx, dz, girth = 0.45 } of trees.near.concat(landmarks.solid)) it.worst.inside = Math.max(it.worst.inside, girth - Math.hypot(you.x + dx - dog.x, you.z + dz - dog.z));
            it.worst.near = Math.min(it.worst.near, it.far());
            if (bank) it.worst.seals = Math.min(it.worst.seals, Math.hypot(bank.x - dog.x, bank.z - dog.z));
          }
          if (ends()) break;
        }
        return it.t - begun;
      },
      /** You throw a stick so far. */
      cast(ahead, aside = 0) {
        const s = Math.sin(you.yaw), c = Math.cos(you.yaw), from = { ...you }, falls = { x: you.x - ahead * s + aside * c, z: you.z - ahead * c - aside * s }, mesh = it.lift(it.stick);
        new Group().add(mesh);
        toy = it.toy = Object.assign(it.makeToy(mesh, { ...it.stick }, you.yaw, strewn), { falls, x: you.x, y: 1.5, z: you.z });
        let f = 0;
        it.lying = () => { const [one] = strewn.about(toy, 0.3).filter(({ tossed }) => tossed); if (one) one.gone = true; else if (toy.adrift) toy.adrift.gone = true; return { ...it.stick }; };
        fly = () => {
          if (toy.state !== 'flies') return;
          f += DT / 1.3;
          toy.fly(DT, from.x + (falls.x - from.x) * f, 1.5, from.z + (falls.z - from.z) * f, you);
          if (f < 1) return;
          const dx = falls.x - you.x, dz = falls.z - you.z, h = land.at(dx, dz)[0];
          toy.land(water.at(dx, dz, h)[0] <= h + 0.02);
        };
      },
      /** The way in which the land is so high that far off. */
      facing(high, off) {
        let best = null;
        for (let k = 0; k < 48; k++) { const a = Math.PI * k / 24, miss = Math.abs(land.survey(you.x - off * Math.sin(a), you.z - off * Math.cos(a))[0] - high); if (!best || miss < best.miss) best = { a, miss }; }
        return best.a;
      },
    });
    for (const [x, z] of [[-0.87, 354.5], [-16.8, 348], [-8, 352]]) {
      land.at(0, 0);
      it.put(x, z);
      strewn.gather(you, [], () => false, it.t);
      it.stick ??= strewn.about(you, 12).find(({ shape }) => shape === 'stick') ?? null;
    }
    it.put(-16.8, 348, 0.4);
  });
  return page;
}

/** It comes by itself, takes its time to trust you, and shows you where the whistle lies that it was called with. */
async function stranger(browser, url) {
  const page = await beach(browser, url), seen = await page.evaluate(() => {
    const { you, dog, pouch, land, around } = it, out = {};
    it.put(8, 352, 3.4);
    out.comes = it.live(300, () => dog.here);
    it.live(20);
    out.shy = [it.worst.near, pouch.dog.trust];
    it.live(90, () => dog.depth < -0.1 && dog.speed < 0.1);
    const [, gx, gz] = land.survey(dog.x, dog.z), steep = Math.hypot(gx, gz);
    it.put(dog.x - 6.5 * gx / steep, dog.z - 6.5 * gz / steep); // from below, so that it can run
    it.wish = () => it.to(dog, 1);                          // you go for it
    out.flees = it.live(20, () => dog.does === 'flees') < 20;
    it.live(3);
    it.wish = () => ({});
    out.off = it.far();
    you.sat = 1;                                            // and then you sit down
    it.situation = { busy: true };
    out.trusts = it.live(200, () => pouch.dog.trust === 1);
    you.sat = 0;
    it.situation = { seeks: true };
    out.met = [...it.said];
    out.kept = JSON.parse(localStorage.getItem('standing-wave')).dog;
    it.wish = (t) => (t % 60 < 40 ? it.along(3.4 + 0.35 * Math.sin(t / 9), 0.5)() : {}); // you walk about with your detector
    out.shows = it.live(300, () => pouch.dog.shows && dog.sit > 0.9 && dog.holes[0]?.key === pouch.dog.shows[2]);
    const [x, z, key] = pouch.dog.shows ?? [], lies = around({ x, z }, 0.3).find((one) => one.key === key);
    out.lies = lies && [lies.name, lies.deep, Math.hypot(dog.x - x, dog.z - z), it.far({ x, z }), it.land.survey(x, z)[0]];
    out.dug = dog.dug.length;
    it.wish = () => it.to({ x: x + 1, z }, 0.5);
    it.live(70);
    out.waits = [Math.hypot(dog.x - x, dog.z - z), dog.sit, it.far({ x, z })];
    if (lies) it.take(lies);
    it.live(3);
    out.over = [Math.hypot(dog.x - x, dog.z - z) > 1.2 || dog.sit < 0.5, around({ x, z }, 0.3).some((one) => one.key === key), dog.holes[0]?.deep];
    return { ...out, worst: it.worst, calls: it.calls, said: it.said };
  });
  const { comes, shy, flees, off, trusts, met, kept, shows, lies, dug, waits, over, worst } = seen;
  check('after a while a dog comes, and keeps its distance', comes > 120 && comes < 250 && shy[0] > 4 && shy[1] < 0.5, `after ${comes.toFixed(0)} s, no nearer than ${shy[0].toFixed(1)} m`);
  check('it runs if you go for it, and comes to you if you sit still', flees && off > 2.5 && trusts > 8 && trusts < 60 && worst.near > 0.5, `after ${trusts.toFixed(0)} s`);
  check('you are told so, and it is remembered', met.join(' ') === 'a dog    all by itself it is shy    keep still for a while, or throw it a stick it has made up its mind    it comes along' && kept.trust === 1, met.at(-1));
  check('it shows you where the whistle lies that somebody called it with', shows < 200 && lies?.[0] === 'whistle' && lies[1] < 0.12 && lies[2] < 1.4 && lies[4] > 0.25 && dug === 2, lies && `after ${shows.toFixed(0)} s, ${cm(lies[1])} deep, ${lies[3].toFixed(1)} m from you`);
  check('and sits there until you have dug it up', waits[0] < 2 && waits[1] > 0.9 && waits[2] < 1.6 && over[0] && !over[1] && over[2] < 0.04);
  await page.close();

  const other = await beach(browser, url), late = await other.evaluate(() => {
    const { you, dog, pouch } = it, out = [], ahead = () => ((you.x - dog.x) * Math.sin(you.yaw) + (you.z - dog.z) * Math.cos(you.yaw)) / it.far(); // 1: right before your eyes
    for (const [x, z, yaw] of [[-16.8, 348, 0.4], [-16.8, 348, -2.4], [8, 352, 3.4]]) {
      it.put(x, z, yaw);
      it.wish = it.shore(1.3, 0.5);                         // you stroll along the beach, and never look round
      it.live(300, () => dog.here);
      const from = ahead(), barks = it.calls.bark ?? 0;
      let seen = 0;
      out.push([it.live(120, () => { seen += ahead() > 0.7 && it.far() < 25 ? it.DT : 0; return seen > 1; }), from, pouch.dog.trust, (it.calls.bark ?? 0) - barks]);
      Object.assign(pouch.dog, { met: 0, trust: 0 });
      it.put(x + 300, z);                                   // and leave it behind
      it.live(1);
    }
    return out;
  });
  check('whoever never looks round gets to know it, too', late.every(([met, , trust]) => met < 60 && trust < 0.45) && late.some(([, from]) => from < 0), late.map(([met, , , barks]) => `after ${met.toFixed(0)} s${barks ? ' and a bark' : ''}`).join(', '));
  await other.close();
}

/** A friend: it comes when you whistle, keeps you company, and goes home for supper. */
async function friend(browser, url) {
  const page = await beach(browser, url, { found: { whistle: 1 }, kept: [['whistle', '3,4']], dog: { trust: 1, met: 1, fetched: 0 } }), seen = await page.evaluate(() => {
    const { you, dog, landmarks } = it, out = {};
    dog.hear(it.t);
    out.comes = [it.live(2, () => dog.here), it.far(), it.live(30, () => it.far() < 2.3)];
    it.live(6);
    /** How far from you it is, each half second, while you do something. */
    const watch = (seconds) => { const all = []; let next = it.t; it.live(seconds, () => { if (it.t > next) { all.push(it.far()); next += 0.5; } }); return all.sort((a, b) => a - b); };
    it.wish = it.shore(1.3);
    out.along = watch(120);
    it.wish = it.shore(1.3, 1, true);
    out.runs = watch(12);
    out.at = [you.x, you.z, it.land.survey(you.x, you.z)[0]];
    it.wish = () => ({});
    out.stays = watch(12);
    const pit = { x: you.x - 0.9 * Math.sin(you.yaw), z: you.z - 0.9 * Math.cos(you.yaw), deep: 0.1 };
    it.situation = { pit };
    it.live(14);
    out.watches = [it.dog.does, Math.hypot(dog.x - pit.x, dog.z - pit.z), it.far(), Math.abs(Math.atan2(Math.sin(Math.atan2(pit.z - dog.z, pit.x - dog.x) - dog.way), Math.cos(Math.atan2(pit.z - dog.z, pit.x - dog.x) - dog.way)))];
    it.situation = { stone: true, hand: { x: you.x + 0.2, y: you.eye - 0.3, z: you.z } };
    it.live(8);
    out.stone = [dog.does, dog.sit, it.far()];
    it.situation = { stone: true, flying: { x: you.x + 9, y: 1, z: you.z } };
    it.live(2);
    out.flying = it.far();
    it.situation = { busy: true };
    you.sat = 1;
    it.live(30);
    out.lies = [dog.does, dog.lie, it.far(), dog.solid.length];
    it.live(60);
    out.naps = dog.neck;
    you.sat = 0;
    it.situation = {};
    out.words = [...it.said];
    it.wish = it.shore(1.3, 0.3);
    out.leaves = it.live(500, () => !dog.here);
    out.said = it.said.at(-1);
    out.back = it.live(500, () => dog.here);
    return { ...out, worst: it.worst, calls: it.calls, places: landmarks.near.length };
  });
  const { comes, along, runs, watches, stone, flying, lies, naps, leaves, said, back, worst } = seen, middle = (all) => all[Math.floor(all.length / 2)];
  check('whistle, and it comes running', comes[0] < 1 && comes[1] > 30 && comes[2] < 12, `from ${comes[1].toFixed(0)} m, within ${comes[2].toFixed(0)} s`);
  check('it stays with you as you walk, and as you run', middle(along) > 2 && middle(along) < 9 && along.at(-1) < 22 && runs.at(-1) < 25, `${middle(along).toFixed(1)} m off, at most ${along.at(-1).toFixed(0)}, and ${runs.at(-1).toFixed(0)} when you run`);
  check('it watches you dig', watches[0] === 'watches' && watches[1] < 1.3 && watches[3] < 0.2, `${watches[1].toFixed(1)} m from the hole`);
  check('a stone is no stick: it sits by you as it flies', stone[0] === 'heels' && stone[1] > 0.9 && stone[2] < 2.2 && flying < 2.2);
  check('sit down, and it lies down beside you, and naps', lies[0] === 'lies' && lies[1] > 0.9 && lies[2] < 1.8 && lies[3] === 2 && naps < -1.2, `${lies[2].toFixed(1)} m off`);
  check('in the end it goes home for supper, and comes back some other time', leaves > 100 && leaves < 500 && said.startsWith('it goes home') && back > 150, `after ${(back / 60).toFixed(0)} minutes`);
  check('it goes through nothing, nor through you', worst.inside < 0 && worst.near > 0.4 && worst.fast < 10.1, `${cm(-worst.inside)} from a tree, ${cm(worst.near)} from your middle`);
  await page.close();
}

/** It brings back what you throw, on land and out of the sea, where it swims for it. */
async function sticks(browser, url) {
  const page = await beach(browser, url, { found: { whistle: 1 }, kept: [['whistle', '3,4']], dog: { trust: 1, met: 1, fetched: 0 } }), seen = await page.evaluate(async () => {
    const { you, dog, pouch, land, slide } = it, out = { throws: [] };
    dog.hear(it.t);
    it.live(18);
    function game(ahead, aside, seconds = 60) {
      it.situation = { holds: true, hand: { x: you.x + 0.2, y: you.eye - 0.3, z: you.z } };
      it.live(6);
      const begs = [dog.does, it.far(), dog.speed];
      it.situation = {};
      it.cast(ahead, aside);
      const { toy } = it, falls = toy.falls, off = Math.hypot(falls.x - you.x, falls.z - you.z);
      let swam = 0, astray = 0;
      const down = it.live(5, () => toy.state !== 'flies'), landed = toy.state, taken = it.live(seconds, () => { swam = Math.max(swam, dog.swims); return toy.state === 'held'; });
      const back = it.live(seconds, () => { swam = Math.max(swam, dog.swims); const [x, y, z] = [toy.x - dog.x, toy.y - land.at(dog.x - you.x, dog.z - you.z)[0], toy.z - dog.z]; if (toy.state === 'held') astray = Math.max(astray, Math.hypot(x, z)); return toy.state !== 'held'; });
      const lies = [toy.state, it.far(toy)];
      it.live(4);
      it.stick = it.lying();
      return { begs, off, landed, taken: down + taken, back, lies, swam, astray, far: it.far(), wet: dog.wet };
    }
    for (const [ahead, aside] of [[12, 0], [9, 6], [16, -5]]) { it.wish = () => ({}); out.throws.push(game(ahead, aside)); }
    // at the edge of the water, and far enough out for it to swim
    const shore = slide([you.x, you.z], 0.06, [0.005, 0.5], 60) ?? slide([-16.8, 348], 0.06, [0.005, 0.5], 60);
    it.put(shore.x, shore.z);
    you.yaw = it.facing(-0.95, 12);
    dog.hear(it.t);
    it.live(25);
    out.sea = game(12, 0);
    out.calls = it.calls;
    out.fetched = pouch.dog.fetched;
    out.words = it.said;
    out.kept = JSON.parse(localStorage.getItem('standing-wave')).dog;
    return { ...out, worst: it.worst };
  });
  const { throws, sea, calls, fetched, words, kept, worst } = seen, all = [...throws, sea];
  check('it waits for you to throw the stick', all.every(({ begs }) => begs[0] === 'begs' && begs[1] < 4.5));
  check('it runs for it and lays it at your feet, each time', throws.every(({ landed, lies }) => landed === 'lies' && lies[0] === 'lies' && lies[1] < 2.2), throws.map(({ off, taken, back }) => `${off.toFixed(0)} m in ${(taken + back).toFixed(0)} s`).join(', '));
  check('it swims for one that floats', sea.landed === 'floats' && sea.swam > 0.95 && sea.lies[0] !== 'held' && sea.lies[1] < 2.6 && calls.splash > 0, `${sea.off.toFixed(0)} m out, ${(sea.taken + sea.back).toFixed(0)} s, back ${sea.wet > 0.5 ? 'dripping' : 'dry'}`);
  check('the stick is where its mouth is, on its way back', all.every(({ astray }) => astray > 0.3 && astray < 0.75), `${cm(Math.max(...all.map(({ astray }) => astray)))} ahead of its middle`);
  check('you hear once that it would like to go on, and it is counted', words.join().startsWith('it wants you to throw it again') && words.length < 3 && fetched === 4 && kept.fetched === 4 && worst.inside < 0, words.join(', '));
  await page.close();
}

/** It thunders. */
async function thunder(browser, url) {
  const page = await beach(browser, url, { found: { whistle: 1 }, kept: [['whistle', '3,4']], dog: { trust: 1, met: 1, fetched: 0 } }), seen = await page.evaluate(() => {
    const { you, dog } = it, out = {}, loud = { thunder: { toward: 2, far: 3000 } };
    dog.hear(it.t);
    it.live(20);
    it.situation = { thunder: { toward: 2, far: 6000 } };
    it.live(5);
    out.distant = dog.does;
    it.situation = loud;
    out.comes = it.live(15, () => dog.does === 'shelters' && it.far() < 0.95);
    it.live(5);
    out.sits = [dog.sit, it.far(), dog.tail.up];
    const at = { x: dog.x, z: dog.z };
    it.wish = () => ({ turn: 0.02 });                       // you look all round
    it.live(5);
    out.turned = Math.hypot(dog.x - at.x, dog.z - at.z);
    it.wish = it.shore(1.3, 0.5);
    it.live(3);
    out.beside = 0;
    it.live(20, () => { out.beside = Math.max(out.beside, it.far()); });
    it.situation = { ...loud, holds: true, hand: { x: you.x + 0.2, y: you.eye - 0.3, z: you.z } };
    it.live(3);
    out.plays = dog.does;
    it.situation = {};
    it.live(12);
    out.over = dog.does;
    return { ...out, worst: it.worst, calls: it.calls, said: it.said };
  });
  const { distant, comes, sits, turned, beside, plays, over, worst, calls, said } = seen;
  check('when it thunders nearby, it comes to your side and sits down there', distant !== 'shelters' && comes < 10 && sits[0] > 0.9 && sits[1] < 1 && sits[2] < 0 && calls.whine > 0 && said.at(-1).startsWith('it does not care for thunder'), `after ${comes.toFixed(1)} s, ${cm(sits[1])} from you`);
  check('stays there as you turn round, and goes with you as you walk', turned < 0.3 && beside < 1.8 && worst.near > 0.4, `${cm(turned)}, ${beside.toFixed(1)} m off at most, ${cm(worst.near)} at least`);
  check('but a stick helps, and afterwards all is well', plays === 'begs' && over === 'along');
  await page.close();
}

/** Where it does not go: out on a jetty, and among seals. */
async function limits(browser, url) {
  const page = await beach(browser, url, { found: { whistle: 1 }, kept: [['whistle', '3,4']], dog: { trust: 1, met: 1, fetched: 0 } }), seen = await page.evaluate(() => {
    const { you, dog, landmarks, land, placesNear, banksNear } = it, out = {};
    const [jetty] = placesNear(-16.8, 348, 1500).filter(({ kind }) => kind === 'jetty');
    it.put(jetty.x, jetty.z);
    it.live(0.1);
    const { c, s } = landmarks.near.find(({ kind }) => kind === 'jetty'), on = (far) => ({ x: jetty.x + far * c, z: jetty.z + far * s });
    Object.assign(you, on(-5));
    dog.hear(it.t);
    it.live(18);
    const under = () => { const deck = landmarks.floor(dog.x - you.x, dog.z - you.z); return deck > -99 && deck - Math.max(land.at(dog.x - you.x, dog.z - you.z)[0], dog.level - 0.4) < 0.7; };
    let through = 0;
    const live = (goal, seconds) => { it.wish = () => it.to(goal); it.live(seconds, () => { through += under() ? it.DT : 0; }); };
    live(on(1), 8);
    live(on(12), 25);
    const heard = it.calls.bark ?? 0;
    dog.hear(it.t);
    it.live(3);
    out.jetty = [you.aloft, dog.does, dog.depth, it.far(), through, (it.calls.bark ?? 0) - heard];
    live(on(1), 10);
    live(on(-9), 14);
    out.after = [you.aloft, dog.does, it.far(), through];
    const [bank] = banksNear(-16.8, 348, 600), from = (off) => ({ x: bank.x - off * Math.cos(bank.way), z: bank.z - off * Math.sin(bank.way) });
    Object.assign(it.worst, { seals: 99 });
    const at = from(48);
    it.put(at.x, at.z);
    dog.hear(it.t);
    it.live(20);
    live(from(9), 40);
    out.seals = [Math.hypot(bank.x - you.x, bank.z - you.z), dog.does, it.worst.seals, it.far()];
    live(from(40), 40);
    out.gone = [dog.does, it.far(), it.worst.seals];
    return { ...out, worst: it.worst };
  });
  const { jetty, after, seals, gone } = seen;
  check('out on a jetty you are alone: it waits ashore, and answers', jetty[0] && jetty[1] === 'waits' && jetty[2] < 0.3 && jetty[4] === 0 && jetty[5] === 2, `${jetty[3].toFixed(0)} m from you`);
  check('and is with you again when you come back', !after[0] && after[1] !== 'waits' && after[2] < 9 && after[3] === 0);
  check('it goes nowhere near seals', seals[0] < 12 && seals[1] === 'waits' && gone[2] > 21 && gone[0] !== 'waits' && gone[1] < 9, `${gone[2].toFixed(0)} m from them at the nearest`);
  await page.close();
}

/** The app itself, on a phone: a tap on the whistle, one on the dog, one on a stick, and one to throw it. */
async function phone(browser, url) {
  const context = await browser.newContext({ viewport: { width: 300, height: 480 }, hasTouch: true, isMobile: true }), page = await context.newPage(), begun = Date.now();
  page.on('pageerror', (e) => check('no errors', false, e.message));
  page.on('console', (message) => { if (message.type() === 'error') check('no errors', false, message.text().slice(0, 300)); });
  await page.route('**/src/pace.js', (route) => route.fulfill({ contentType: 'text/javascript', body: 'export const makePace = () => ({ quality: 0.2, restart() {}, look() {}, lap() {} });' }));
  const source = readFileSync(join(__dirname, '../src/dog.js'), 'utf8'), open = source.replace(/\n {4}step\(walker, situation, t, dt\) \{/, (all) => `${all} Object.assign(globalThis, { you: walker, dog, situation });`);
  await page.route('**/src/dog.js', (route) => route.fulfill({ contentType: 'text/javascript', body: open }));
  const [place, stick] = await beach(browser, url).then(async (blank) => {
    const found = await blank.evaluate(() => { const { x, z, h } = it.stick, yaw = 0.4; return [{ x: x + 1.5 * Math.sin(yaw), z: z + 1.5 * Math.cos(yaw), yaw }, { x, z, h }]; });
    await blank.close();
    return found;
  });
  await page.addInitScript((kept) => localStorage.setItem('standing-wave', kept), JSON.stringify({ dug: ['0,0'], found: { whistle: 1 }, kept: [['whistle', '3,4']], dog: { trust: 1, met: 1, fetched: 0 }, at: place, time: 720 }));
  await page.goto(url);
  await page.evaluate(async (stick) => {
    globalThis.stick = stick;
    globalThis.hud = (await import('/src/hud.js')).hud;
    globalThis.pouch = (await import('/src/buried.js')).pouch;
    const { say } = hud;
    globalThis.said = [];
    hud.say = (lines, ...rest) => { said.push(...lines.map(({ text }) => text)); say.call(hud, lines, ...rest); };
    globalThis.off = () => Math.hypot(dog.x - you.x, dog.z - you.z);
  }, stick);
  const until = (what, seconds = 90) => page.waitForFunction(what, null, { timeout: 1000 * seconds, polling: 50 }).then(() => true, () => false), seen = {};
  const tap = (x, y) => page.touchscreen.tap(x, y);
  await until(() => globalThis.dog && globalThis.situation, 150);
  await tap(150, 100);
  seen.sign = await until(() => hud.whistles && hud.onWhistle(26, 152));
  await tap(26, 152);
  seen.came = await until(() => dog.here && dog.does === 'comes') && await until(() => off() < 2.6 && dog.does !== 'comes');
  const clock = () => `${((Date.now() - begun) / 1000).toFixed(0)} s`, times = [`came ${clock()}`];
  /** Looks at something, and taps on it. */
  const press = async (what) => {
    await page.evaluate((what) => new Promise((done) => {
      const [dx, y, dz] = what === 'dog' ? ((box) => box.min.clone().add(box.max).multiplyScalar(0.5).toArray())(dog.shaded.box) : [stick.x - you.x, stick.h, stick.z - you.z];
      you.yaw = Math.atan2(-dx, -dz);
      you.pitch = Math.atan2(y - you.eye, Math.hypot(dx, dz));
      requestAnimationFrame(() => requestAnimationFrame(done));
    }), what);
    await tap(150, 240);
  };
  await until(() => dog.sit > 0.9 && !dog.speed, 40);
  await press('dog');
  seen.stroked = await until(() => dog.hand, 10);
  seen.good = await until(() => said.includes('good dog'), 10);
  times.push(`stroked ${clock()}`);
  await until(() => !dog.hand, 10);
  // and now the stick
  await press('stick');
  seen.held = await until(() => situation.holds, 15);
  seen.begs = await until(() => dog.does === 'begs', 10);
  times.push(`held ${clock()}`);
  await page.evaluate(() => { you.pitch = 0.1; });
  await tap(150, 200);
  seen.thrown = await until(() => situation.toy && situation.toy.state !== 'yours', 15);
  seen.fetches = await until(() => situation.toy.state === 'held', 30);
  seen.back = await until(() => situation.toy.state === 'lies', 30);
  times.push(`fetched ${clock()}`);
  const [said, far, fetched] = await page.evaluate(() => [globalThis.said, situation.toy && Math.hypot(situation.toy.x - you.x, situation.toy.z - you.z), pouch.dog.fetched]);
  check('on a phone, a tap on the whistle calls it', seen.sign && seen.came && said[0] === 'to blow the whistle    tap the little one up there', said[0]);
  check('one on the dog strokes it', seen.stroked && seen.good, said[1]);
  check('and one on a stick and one into the air have it running', seen.held && seen.begs && seen.thrown && seen.fetches && seen.back && far < 2.5 && fetched === 1, times.join(', '));
  await context.close();
}

(async () => {
  const { serve } = await import('../tools/serve.mjs');
  const { server, url } = await serve(), browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  await Promise.all([body, stranger, friend, sticks, thunder, limits, phone].filter(({ name }) => !process.argv[2] || process.argv.includes(name)).map((part) => part(browser, url)));
  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})();
