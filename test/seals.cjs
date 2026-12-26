// Seals: where they lie, what they make of you, and that they are off in time and come back.
const { chromium } = require('playwright');

let failed = 0;
const check = (name, ok, detail = '') => {
  failed += !ok;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail && ` (${detail})`}`);
};

(async () => {
  const { serve } = await import('../tools/serve.mjs');
  const { server, url } = await serve(), browser = await chromium.launch(), page = await browser.newPage();
  page.on('pageerror', (e) => check('no errors', false, e.message));
  await page.route('**/src/{main,hud}.js', (route) => route.fulfill({ contentType: 'text/javascript', body: 'export const hud = { start() {} };' }));
  await page.goto(url);

  const banks = await page.evaluate(async () => {
    const { banksNear } = await import('/src/banks.js'), { wooded } = await import('/src/forest.js'), { placesNear } = await import('/src/places.js'), { land } = await import('/src/world.js');
    const all = banksNear(-16.8, 348, 2400), far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), out = (b, d) => [b.x + d * Math.cos(b.way), b.z + d * Math.sin(b.way)];
    return {
      count: all.length, first: all[0].away,
      apart: Math.min(...all.flatMap((a, n) => all.slice(n + 1).map((b) => far(a, b)))),
      place: Math.min(...all.map(({ x, z }) => placesNear(x, z, 200)[0]?.away ?? 200)),
      low: Math.min(...all.flatMap(({ slots }) => slots.map(({ x, z }) => land.survey(x, z)[0]))),
      shallow: Math.max(...all.map((b) => land.survey(...out(b, b.far))[0])), way: Math.max(...all.map((b) => b.far)),
      trees: all.filter((b) => [0, 5, 10, 15, 20].some((d) => d < b.far && wooded(...out(b, d), 3))).length,
      gap: Math.min(...all.flatMap(({ slots }) => slots.slice(1).map((slot, n) => far(slot, slots[n])))),
    };
  });
  check('seals lie on banks apart from each other and from places', banks.count > 30 && banks.apart > 120 && banks.place > 45, `${banks.count} within 2.4 km, the first ${banks.first.toFixed(0)} m from where you start`);
  check('dry, side by side, with deep water close by and no tree on the way', banks.low > 0.28 && banks.gap > 1.8 && banks.shallow < -0.75 && banks.way <= 26 && !banks.trees, `at most ${banks.way} m`);

  const life = await page.evaluate(async () => {
    const { makeSeals } = await import('/src/seals.js'), { makeTrees } = await import('/src/trees.js'), { makeWalker } = await import('/src/walker.js');
    const { water } = await import('/src/water.js'), { land } = await import('/src/world.js'), { vacuum } = await import('/src/psi.js'), { banksNear } = await import('/src/banks.js');
    const { POINTS, STEP } = await import('/src/fur.js'), DT = 1 / 30, MIDDLE = 6, [bank] = banksNear(-16.8, 348, 300);
    const seals = makeSeals(), trees = makeTrees(), { you, step } = makeWalker({ x: 0, z: 0, yaw: 0 });
    let t = 1000, calls = {};
    const all = () => seals.groups.find((one) => one.bank?.key === bank.key).all;
    const away = ({ x, z }) => Math.hypot(x - you.x, z - you.z), from = (off, turn) => Object.assign(you, { x: bank.x + off * Math.cos(bank.way + turn), z: bank.z + off * Math.sin(bank.way + turn), vx: 0, vz: 0 });
    const turned = (a) => Math.abs(Math.atan2(Math.sin(a), Math.cos(a))), every = (mode) => all().every((seal) => seal.mode === mode);
    const worst = { stretch: 0, deep: 0, high: 0, seals: Infinity, tree: Infinity, fast: 0 };
    /** `seconds` of life. `ahead()`: how fast you walk towards the middle of the bank; `see()`: what to watch. */
    function live(seconds, ahead = () => 0, see = () => {}) {
      for (const end = t + seconds; t < end - 1e-6; t += DT) {
        const was = seals.near && all().map(({ x, z }) => [x, z]);
        you.yaw = Math.atan2(you.x - bank.x, you.z - bank.z);
        step({ ahead: ahead(), aside: 0, turn: 0, tilt: 0 }, DT, t, t, trees.near.concat(seals.solid), () => -Infinity);
        trees.gather(you.x, you.z, t);
        seals.step(you, trees.near, t, DT);
        for (const { kind } of seals.calls) calls[kind] = (calls[kind] ?? 0) + 1;
        all().forEach(({ spine, size, x, z, mode, deep }, n, herd) => {
          const at = (k) => spine.subarray(4 * k, 4 * k + 3), apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
          let long = 0;
          for (let k = 0; k < POINTS - 1; k++) long += apart(at(k), at(k + 1));
          worst.stretch = Math.max(worst.stretch, Math.abs(long / ((POINTS - 1) * STEP * size) - 1));
          for (let k = 1; k < POINTS - 1; k++) worst.deep = Math.max(worst.deep, land.at(at(k)[0], at(k)[2])[0] - at(k)[1]);
          if (mode === 'lies') worst.high = Math.max(worst.high, (at(MIDDLE)[1] - land.at(x - you.x, z - you.z)[0]) / size);
          if (was) worst.fast = Math.max(worst.fast, Math.hypot(x - was[n][0], z - was[n][1]) / DT);
          for (const tree of trees.near) worst.tree = Math.min(worst.tree, Math.hypot(x - you.x - tree.dx, z - you.z - tree.dz));
          if (deep < 0.5) for (const other of herd.slice(n + 1)) for (let a = 1; a < POINTS - 1; a++) for (let b = 1; b < POINTS - 1; b++) {
            worst.seals = Math.min(worst.seals, apart(at(a), other.spine.subarray(4 * b, 4 * b + 3)));
          }
        });
        see();
      }
    }
    const off = () => Math.hypot(bank.x - you.x, bank.z - you.z), told = {};

    from(60, Math.PI);
    live(150);
    told.alone = { calm: every('lies'), calls: { ...calls } };
    live(200, () => (off() > 13 ? 0.35 : 0)); // slowly, and then you keep still
    told.looked = { calm: every('lies'), near: Math.min(...all().map(away)), at: [] };
    live(20, () => 0, () => {
      told.looked.at.push(all().filter(({ spine, x, z }) => turned(Math.atan2(spine[2] - spine[10], spine[0] - spine[8]) - Math.atan2(you.z - z, you.x - x)) < 0.3).length);
    });
    told.looked.at = told.looked.at.reduce((sum, n) => sum + n) / told.looked.at.length;

    /** You walk up to them. When they were off, when the last was in the water, and how near one ever was. */
    function disturb() {
      const start = t, seen = { off: null, wet: null, near: Infinity };
      calls = {};
      live(40, () => (off() > 3 ? 1 : 0), () => {
        if (seen.off === null && all().some(({ mode }) => mode !== 'lies')) seen.off = Math.min(...all().map(away));
        if (seen.wet === null && all().every(({ deep }) => deep > 0.5)) seen.wet = t - start;
        seen.near = Math.min(seen.near, ...all().map(away));
      });
      return { ...seen, calls };
    }
    told.fled = disturb();
    const heads = [];
    told.watched = { near: Infinity };
    live(60, () => 0, () => {
      for (const seal of all()) if (seal.mode === 'looks' && seal.out > 0.95) {
        const [, , , , x, y, z] = seal.spine;
        heads.push(y - water.at(x, z, land.at(x, z)[0])[0]);
        told.watched.near = Math.min(told.watched.near, away(seal));
      }
    });
    heads.sort((a, b) => a - b);
    Object.assign(told.watched, { share: heads.length / (60 / DT * all().length), low: heads[Math.floor(0.02 * heads.length)], high: heads[Math.floor(0.98 * heads.length)] });

    from(60, Math.PI);
    let gone = t;
    told.home = null;
    live(220, () => 0, () => { if (told.home === null && every('lies')) told.home = t - gone; });
    told.lie = Math.max(...all().map(({ x, z, home }) => Math.hypot(x - home.x, z - home.z)));
    from(bank.far + 6, 0); // and out of the sea
    told.sea = disturb();
    told.worst = { ...worst };
    vacuum.amplitude = 0;
    live(DT);
    told.left = Math.max(...all().map(({ spine }) => { let far = 0; for (let k = 1; k < POINTS; k++) far = Math.max(far, Math.hypot(spine[4 * k] - spine[0], spine[4 * k + 1] - spine[1], spine[4 * k + 2] - spine[2])); return far; }));
    return told;
  });
  const { alone, looked, fled, watched, home, lie, sea, left, worst } = life, some = (calls) => Object.entries(calls).map(([kind, n]) => `${n} ${kind}`).join(', ');
  check('left alone they lie about, and sing', alone.calm && alone.calls.song > 0 && Object.keys(alone.calls).length === 1, some(alone.calls));
  check('come slowly and stand still, and they stay, and look at you', looked.calm && looked.near < 13 && looked.at > 3.8, `from ${looked.near.toFixed(1)} m, ${looked.at.toFixed(1)} of 5 at a time`);
  for (const [whence, { off, wet, near, calls }] of [['walk on', fled], ['come out of the sea', sea]]) {
    check(`${whence}, and they are off into the water`, off > 6 && wet !== null && wet < 35 && near > 1.2 && calls.thump > 20 && calls.splash > 2, `from ${off?.toFixed(1)} m, all of them after ${wet?.toFixed(0)} s, ${near.toFixed(1)} m from you at the nearest: ${some(calls)}`);
  }
  check('there they hold their heads out to look at you', watched.share > 0.2 && watched.low > 0.02 && watched.high < 0.2 && watched.near > 6, `${(100 * watched.low).toFixed(0)} to ${(100 * watched.high).toFixed(0)} cm, from ${watched.near.toFixed(0)} m, ${(100 * watched.share).toFixed(0)} % of the time`);
  check('once you are gone they come home', home !== null && lie < 0.5, `after ${home?.toFixed(0)} s`);
  check('they lie on the sand, neither in it nor over it', worst.deep < 0.02 && worst.high < 0.26, `${(100 * worst.deep).toFixed(1)} cm deep, the middle at most ${(100 * worst.high).toFixed(0)} cm up`);
  check('they never get longer, go through each other or a tree, or faster than they can', worst.stretch < 0.1 && worst.seals > 0.4 && worst.tree > 0.5 && worst.fast < 4, `${(100 * worst.stretch).toFixed(0)} %, ${worst.seals.toFixed(2)} m, ${worst.tree.toFixed(2)} m, ${worst.fast.toFixed(1)} m/s`);
  check('without ψ nothing is left of them', left < 1e-6);

  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})();
