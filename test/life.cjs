// What lives on the beach, and what the sea leaves there: the line of weed lies where the highest waves
// end, birds keep their feet dry and their distance, and nothing flies through sand or trees.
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

  const shore = await page.evaluate(async () => {
    const { slide } = await import('/src/places.js'), { land, landWaves, LINE, shared, wrack } = await import('/src/world.js');
    const { water } = await import('/src/water.js'), { makeStrewn } = await import('/src/strewn.js');
    const PERIOD = 640, reached = { line: 0, below: 0 }, spots = [];
    for (let n = 0; spots.length < 150 && n < 900; n++) {
      const spot = slide([-200 + 37 * (n % 29), 100 + 41 * (n % 31)], LINE, [0.03, 0.3], 30);
      if (spot) spots.push(spot);
    }
    for (const { x, z, height, slope } of spots) {
      const line = wrack.survey(x, z)[0], steep = Math.hypot(...slope);
      for (const [where, off] of [['line', 0], ['below', -0.05]]) {
        const by = (line + off - height) / steep, dx = slope[0] / steep * by, dz = slope[1] / steep * by;
        let wet = false;
        for (let k = 0; k < 90 && !wet; k++) { // for a while about high tide
          const t = 1000 + k * 0.5;
          landWaves.observe(x, z, t);
          water.observe(x, z, t, 0.75 * PERIOD);
          const ground = land.at(dx, dz)[0];
          wet = water.at(dx, dz, ground)[0] > ground;
        }
        reached[where] += wet;
      }
    }
    // what is drawn lies on the sand, and not in a hole
    shared.uFan = { value: [0, 2 * Math.PI] };
    const strewn = makeStrewn(), you = { x: -14, z: 341 };
    landWaves.observe(you.x, you.z, 0);
    const things = (packets, covered = () => false) => {
      strewn.gather(you, packets, covered, 0);
      return strewn.mesh.children.filter((_, n) => n % 2).flatMap(({ visible, geometry: { attributes: { place }, instanceCount } }) =>
        (visible ? Array.from({ length: instanceCount }, (_, n) => [place.getX(n), place.getY(n), place.getZ(n)]) : []));
    };
    const lying = things([]), near = lying.filter(([x, , z]) => Math.hypot(x, z) < 14), [x, , z] = near[0];
    return {
      line: reached.line / spots.length, below: reached.below / spots.length, near: near.length,
      off: Math.max(...lying.map(([x, y, z]) => Math.abs(y - land.at(x, z)[0]))),
      dug: near.length - things([[you.x + x, you.z + z, -0.1, 0.2]]).filter(([x, , z]) => Math.hypot(x, z) < 14).length,
      covered: things([], () => true).length,
    };
  });
  check('the line of weed and shells lies where the highest waves end', shore.line < 0.25 && shore.below > 0.6, `they reach ${(100 * shore.line).toFixed(0)} % of it, and ${(100 * shore.below).toFixed(0)} % of what is 5 cm lower`);
  check('what the sea leaves lies on the sand', shore.near > 25 && shore.off < 0.001, `${shore.near} things within 14 m`);
  check('and is gone where you dig, or spread your cloth', shore.dug > 0 && shore.covered === 0);

  // for each place where gulls like to sit: how far that is from the highest surface there, m
  const perches = await page.evaluate(async () => {
    const { PERCHES } = await import('/src/birds.js'), { stand } = await import('/src/metal.js'), off = {};
    for (const [kind, points] of Object.entries(PERCHES)) {
      let work = stand(kind), step;
      do step = work.next(); while (!step.done);
      const { position } = step.value.attributes, index = step.value.index.array, corner = (n) => [position.getX(index[n]), position.getY(index[n]), position.getZ(index[n])];
      points.forEach(([x, y, z], k) => {
        let top = -Infinity;
        for (let n = 0; n < index.length; n += 3) {
          const [a, b, c] = [corner(n), corner(n + 1), corner(n + 2)];
          if (Math.min(a[0], b[0], c[0]) > x + 0.03 || Math.max(a[0], b[0], c[0]) < x - 0.03 || Math.min(a[2], b[2], c[2]) > z + 0.03 || Math.max(a[2], b[2], c[2]) < z - 0.03) continue;
          const all = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]);
          const u = ((x - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (z - a[2])) / all, v = ((b[0] - a[0]) * (z - a[2]) - (x - a[0]) * (b[2] - a[2])) / all;
          top = Math.max(top, u >= 0 && v >= 0 && u + v <= 1 ? a[1] + u * (b[1] - a[1]) + v * (c[1] - a[1]) : -Infinity, ...[a, b, c].filter(([p, , q]) => Math.hypot(p - x, q - z) < 0.03).map(([, h]) => h));
        }
        off[`${kind} ${k + 1}`] = y - top;
      });
    }
    return Object.entries(off).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  });
  check('gulls sit on top of what stands about, not in it', perches.length > 14 && Math.abs(perches[0][1]) < 0.03, `${perches[0][0]} is the worst, ${(100 * perches[0][1]).toFixed(1)} cm off`);

  const seen = await page.evaluate(async () => {
    const { makeBirds } = await import('/src/birds.js'), { makeLandmarks } = await import('/src/landmarks.js'), { makeTrees } = await import('/src/trees.js');
    const { makeWalker } = await import('/src/walker.js'), { water } = await import('/src/water.js'), { hours } = await import('/src/hours.js'), { land } = await import('/src/world.js');
    const birds = makeBirds(), landmarks = makeLandmarks(), trees = makeTrees(), DT = 1 / 30;
    const { you, step } = makeWalker({ x: -16.8, z: 348, yaw: 0.4 }), { gulls, flock } = birds;
    const seen = { deepest: 0, sunk: 0, fastest: 0, lowest: Infinity, crowns: 0, near: Infinity, sat: Infinity, flights: 0, calls: {}, jolt: 0, landed: 0, stood: 0, dry: 0, night: null };
    const speeds = [];
    let t = 1000, was = flock.mode;
    /** `seconds` of life. `wish`: what you do, or a function that tells. */
    function live(seconds, wish) {
      for (const end = t + seconds; t < end; t += DT) {
        const before = [...gulls, ...flock.birds].map(({ x, y, z }) => [x, y, z]), away = flock.mode === 'away';
        step({ ahead: 0, aside: 0, turn: 0, tilt: 0, ...wish() }, DT, t, t, landmarks.solid, landmarks.floor);
        landmarks.gather(you, t);
        trees.gather(you.x, you.z, t);
        birds.step(you, landmarks.near, trees.near, t, DT);
        for (const { kind } of birds.calls) seen.calls[kind] = (seen.calls[kind] ?? 0) + 1;
        if (flock.mode === 'flying' && was !== 'flying') seen.flights++;
        [...gulls, ...flock.birds].forEach((one, n) => {
          if (!(before[n][0] || before[n][2]) || (n >= gulls.length && away)) { speeds[n] = null; return; }
          const speed = [one.x, one.y, one.z].map((v, k) => (v - before[n][k]) / DT), was = speeds[n];
          seen.fastest = Math.max(seen.fastest, Math.hypot(...speed));
          if (was) seen.jolt = Math.max(seen.jolt, Math.hypot(...speed.map((v, k) => v - was[k])) / DT / 9.81);
          speeds[n] = speed;
        });
        for (const gull of gulls) {
          const dx = gull.x - you.x, dz = gull.z - you.z;
          if (gull.mode === 'sat') { seen.landed++; seen.sat = Math.min(seen.sat, Math.hypot(dx, gull.y - you.eye, dz)); continue; }
          if (gull.mode === 'air') seen.lowest = Math.min(seen.lowest, gull.y - land.at(dx, dz)[0]);
          for (const tree of trees.near) seen.crowns += Math.hypot(tree.dx - dx, tree.height + tree.rise - gull.y, tree.dz - dz) < 0.8 * tree.radius;
        }
        if (flock.mode !== 'away') for (const one of flock.birds) if (!one.air) {
          const dx = one.x - you.x, dz = one.z - you.z, [level] = water.at(dx, dz), ground = land.at(dx, dz)[0];
          seen.stood++;
          seen.dry += level < ground + 0.02;
          seen.deepest = Math.max(seen.deepest, level - ground);
          seen.sunk = Math.max(seen.sunk, Math.abs(one.y - Math.max(ground, level - 0.03)));
          seen.near = Math.min(seen.near, Math.hypot(dx, dz));
        }
        was = flock.mode;
      }
    }
    const towards = () => {
      const [x, z] = flock.birds.reduce(([x, z], one) => [x + one.x / flock.birds.length, z + one.z / flock.birds.length], [0, 0]);
      you.yaw = Math.atan2(-(x - you.x), -(z - you.z));
    };
    live(60, () => ({}));
    live(45, () => { towards(); return { ahead: 1 }; });
    live(40, () => { towards(); return { ahead: 1, run: true }; });
    live(40, () => { const [gull] = gulls.filter(({ mode }) => mode === 'sat'); if (gull) you.yaw = Math.atan2(-(gull.x - you.x), -(gull.z - you.z)); return { ahead: 1 }; });
    hours.night = 1;
    live(75, () => ({}));
    seen.night = [flock.mode, gulls.filter(({ mode }) => mode === 'sat').length];
    return seen;
  });
  const { calls } = seen;
  check('sanderlings run ahead of the waves', seen.stood > 9000 && seen.dry / seen.stood > 0.85 && seen.deepest < 0.09, `dry feet ${(100 * seen.dry / seen.stood).toFixed(0)} % of the time, never deeper than ${(100 * seen.deepest).toFixed(1)} cm`);
  check('their feet are on the sand', seen.sunk < 0.03, `${(100 * seen.sunk).toFixed(1)} cm off at most`);
  check('they fly before you reach them', seen.flights > 2 && seen.near > 2, `${seen.flights} times, ${seen.near.toFixed(1)} m at the closest`);
  check('gulls come down to sit, and leave when you come', seen.landed > 0 && seen.sat > 4, `${seen.sat.toFixed(1)} m at the closest`);
  check('nothing flies through sand or trees', seen.lowest > 3 && !seen.crowns, `${seen.lowest.toFixed(1)} m above the sand`);
  check('birds fly, they do not jump', seen.fastest < 24 && seen.jolt < 6, `${seen.fastest.toFixed(1)} m/s and ${seen.jolt.toFixed(1)} g at most`);
  check('they are heard', calls.cry > 3 && calls.long && calls.alarm && calls.twitter && calls.peep, Object.entries(calls).map(([kind, n]) => `${n} × ${kind}`).join(', '));
  check('at night the flock is gone and the gulls sit still', seen.night[0] === 'away' && seen.night[1] > 4, seen.night.join(', '));

  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})();
