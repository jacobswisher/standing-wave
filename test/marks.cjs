// Marks: what lies under the beach and shows only from above. Where it is, what is left of it, whether a labyrinth has one way
// and no other, what you see from where your eyes are, and what you are told.
const { chromium } = require('playwright');

let failed = 0;
const check = (name, ok, detail = '') => {
  failed += !ok;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail && ` (${detail})`}`);
};
const median = (values) => [...values].sort((a, b) => a - b)[values.length >> 1];

/** Where they are, and what is left of them. */
async function ground() {
  const { MARKS, marksNear, placed, settled, within } = await import('../src/marks.js'), { land, WIND } = await import('../src/world.js'), { kitesNear } = await import('../src/pegs.js');
  const { placesNear } = await import('../src/places.js'), { banksNear } = await import('../src/banks.js'), { wooded } = await import('../src/forest.js');

  const all = marksNear(-104, 1256, 2700), count = Object.fromEntries(Object.keys(MARKS).map((kind) => [kind, all.filter((one) => one.kind === kind).length]));
  check('a few dozen of them on the island, of every kind', all.length > 30 && all.length < 60 && Object.values(count).every(Boolean), Object.entries(count).map(([kind, n]) => `${n} ${kind}`).join(', '));
  const { shareOf } = await import('../src/isle.js'), high = all.filter(({ x, z }) => shareOf('meadow', x, z) < 0.6), under = (some) => some.flatMap((one) => MARKS[one.kind].drawn(one).flatMap(([points]) => points.map((at) => land.survey(...placed(one, at))))), lines = under(all);
  check('on dry and level ground, and only in the meadows high up', lines.every(([h, gx, gz]) => h > 0.1 && h < 8 && Math.hypot(gx, gz) < 0.32) && under(high).every(([h]) => h < 3.1), `${Math.min(...lines.map(([h]) => h)).toFixed(2)} to ${Math.max(...lines.map(([h]) => h)).toFixed(2)} m up`);
  const least = Math.min(...all.map(({ key, x, z }) => marksNear(x, z, 60).find((one) => one.key !== key)?.away ?? 60));
  check('under nothing that stands or lies there, and not under each other', least > 24 && all.every(({ x, z, reach }) => !placesNear(x, z, reach + 10).length && !banksNear(x, z, reach + 20).length && !wooded(x, z, 5)), `${least.toFixed(0)} m apart`);
  const kites = kitesNear(-104, 1256, 2700), seen = kites.map(({ x, z }) => marksNear(x, z, 48).filter((one) => (one.x - x) * Math.cos(WIND) + (one.z - z) * Math.sin(WIND) < 0));
  const [first, second] = kitesNear(-16.8, 348, 300).map(({ x, z }) => marksNear(x, z, 45)[0]);
  check('most kites have one before them, where you see it from up there', seen.filter((some) => some.length).length > 0.6 * kites.length, `${seen.filter((some) => some.length).length} of ${kites.length}`);
  check('by the first there is a ship, by the second a labyrinth', first?.kind === 'ship' && second?.kind === 'labyrinth', `${first?.away.toFixed(0)} and ${second?.away.toFixed(0)} m off`);

  let steps = 0;
  while (!settled(9000, 9000, 200)) steps++;
  const begun = performance.now();
  marksNear(9000, 9000, 150);
  check('they find their places one at a time, before you come there', steps > 15 && performance.now() - begun < 2, `${steps} of them`);
  const far = { x: 3, z: -8, way: 0.7 };
  check('a place in one of them is a place in the world', Math.hypot(...within(far, placed(far, [1.5, -2.5])).map((v, n) => v - [1.5, -2.5][n])) < 1e-9);

  // what a detector finds there
  const { around, KEEPER, listen, TREASURE } = await import('../src/buried.js'), left = (one) => around(one, one.reach + 2).filter(({ key }) => Number(key.split(',')[2]) >= 1000);
  const ships = all.filter(({ kind }) => kind === 'ship'), nails = ships.map((ship) => left(ship).filter(({ name }) => name === 'clench nail')), rows = nails.flatMap((some, n) => some.map((nail) => within(ships[n], [nail.x, nail.z])));
  const row = ([along, across]) => Math.min(...[1, 0.68, 0.36].map((share) => Math.abs(Math.abs(across) - share * 2.6 * Math.cos(Math.PI / 2 * along / 11) ** 0.8)));
  check('of a ship there are the nails, in rows', nails.every(({ length }) => length > 25 && length < 70) && rows.every((at) => row(at) < 0.01) && nails.flat().every(({ kind, id }) => kind === KEEPER && id < 0), `${median(nails.map(({ length }) => length))} of them`);
  const buckles = ships.map((ship) => [ship, left(ship).filter(({ kind }) => kind === TREASURE)]);
  check('and amidships something of gold', buckles.every(([ship, some]) => some.length === 1 && some[0].name === 'gold buckle' && Math.hypot(some[0].x - ship.x, some[0].z - ship.z) < 1.2 && listen(some[0], 0).level > 0.25), `${median(buckles.map(([, [{ deep }]]) => 100 * deep)).toFixed(0)} cm down`);
  const has = (kind, name) => all.filter((one) => one.kind === kind).filter((one) => left(one).some((thing) => thing.name === name)).length / count[kind];
  check('in every house somebody span, and in every chapel somebody had walked far', has('house', 'spindle whorl') === 1 && has('chapel', 'pilgrim badge') === 1);
  const middles = all.filter(({ kind }) => kind === 'labyrinth').map((one) => left(one));
  check('and in the middle of a labyrinth is a silver ring', middles.every((some) => some.length === 1 && some[0].name === 'silver ring'));
  const keys = all.flatMap((one) => left(one).map(({ key }) => key));
  check('every one of them is a thing of its own', new Set(keys).size === keys.length && keys.every((key) => /^-?\d+,-?\d+,\d{4}$/.test(key)), `${keys.length} things`);
  return { first, second };
}

/** One way in, and no choice. */
async function maze() {
  const { follow, lines, LONG, REACH, ringAt, way, WIDE } = await import('../src/maze.js');
  const near = Math.min(...way.map(([x, z]) => Math.min(...lines.flat().map(([a, b]) => Math.hypot(a - x, b - z)))));
  check('the way through a labyrinth crosses no line of stones', near > 0.45 * WIDE && LONG > 150 && LONG < 180, `${LONG.toFixed(0)} m within ${REACH.toFixed(1)} m of the middle`);
  /** Somebody who goes along some points, `off` metres beside them. */
  const walk = (points, off = () => 0) => {
    let at = 0, order = [];
    points.forEach(([x, z], n) => {
      const [ax, az] = points[Math.max(0, n - 1)], [bx, bz] = points[Math.min(points.length - 1, n + 1)], long = Math.hypot(bx - ax, bz - az) || 1;
      at = follow(at, x - off(n) * (bz - az) / long, z + off(n) * (bx - ax) / long);
      if (ringAt(at) !== (order.at(-1) ?? 0)) order.push(ringAt(at));
    });
    return { at, tune: order.join(' ') };
  };
  const sways = walk(way, (n) => 0.34 * Math.sin(n / 7)), runs = walk(way.filter((_, n) => n % 3 === 0 || n === way.length - 1)), back = walk([...way, ...[...way].reverse()]);
  check('it goes through its rings in an order of its own', [sways, runs].every(({ at, tune }) => at > way.length - 6 && tune === '3 2 1 4 7 6 5 8'), sways.tune);
  check('and out again the same way', back.at < 3 && back.tune.endsWith('8 5 6 7 4 1 2 3 0'));
  const straight = (x, z) => Array.from({ length: 80 }, (_, n) => [x * (1 - n / 79), z * (1 - n / 79) + 0.78 * n / 79]);
  const over = Array.from({ length: 16 }, (_, n) => walk(straight(9 * Math.cos(n * Math.PI / 8), 9 * Math.sin(n * Math.PI / 8))));
  check('who steps over the stones does not come to its middle', over.every(({ at }) => ringAt(at) < 8), `at most ${Math.max(...over.map(({ at }) => at))} of ${way.length} steps`);
}

/** What you see of them, and what is said. Without the rest of the world, a tenth of a second at a time. */
async function eyes(browser, url, { first, second }) {
  const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
  page.on('pageerror', (e) => check('no errors', false, e.message));
  page.on('console', (m) => { if (m.type() === 'error') check('no errors', false, m.text().slice(0, 300)); });
  await page.route('**/src/main.js', (route) => route.fulfill({ contentType: 'text/javascript', body: '' }));
  await page.addInitScript(() => localStorage.setItem('standing-wave', JSON.stringify({ dug: [], found: {}, kept: [], places: [], time: 730 })));
  await page.goto(url);
  const seen = await page.evaluate(async ([ship, maze]) => {
    const [{ Color, PerspectiveCamera, Scene, WebGLRenderer }, { makeStains }, { makeWonder }, { hours }, { weather }, { pouch, keep, tally }, { land, shared }, { placed }, { way }, { gusts }] =
      await Promise.all(['three', ...['stains', 'wonder', 'hours', 'weather', 'buried', 'world', 'marks', 'maze', 'world'].map((name) => `/src/${name}.js`)].map((path) => import(path)));
    const said = [], heard = [], sound = new Proxy({}, { get: (_, name) => (...with_) => { heard.push([name, ...with_].join(' ')); } });
    const hud = { touch: false, quiet: true, say: (lines) => said.push(lines.map(({ text }) => text).join('    ')), hush() {} };
    const camera = new PerspectiveCamera(60, 1.6, 0.05, 900), stains = makeStains(), wonder = makeWonder(camera, hud, () => sound, stains), you = { x: ship.x + 20, z: ship.z, yaw: 0 };
    shared.uPsi.value = 1;
    /** Some seconds in which your eyes are at a place, as metres from where you stand, and look at another. */
    function live(seconds, [x, y, z] = [0, 1.7, 0], look = [ship.x - you.x, 0, ship.z - you.z]) {
      const ground = land.survey(you.x, you.z)[0];
      camera.position.set(x, ground + y, z);
      camera.lookAt(look[0], ground + look[1], look[2]);
      camera.updateMatrixWorld();
      shared.uEye.value = camera.position.toArray();
      for (let t = 0; t < seconds; t += 0.1) {
        hours.step(0, false);
        land.observe?.(you.x, you.z, 0);
        stains.gather(you, shared.uEye.value, pouch.marks);
        wonder.step(you, true, 0.1);
      }
    }
    const out = {}, mark = (key) => stains.near.find((one) => one.key === key), mesh = (key) => stains.mesh.children.filter(({ visible }) => visible).length && mark(key);
    live(8);
    out.there = [stains.near.length > 0, Boolean(mesh(ship.key)), said.splice(0).join(), pouch.marks.size];
    live(5, [0, 24, 0], [60, 0, 20]);            // up there, but looking away
    out.away = [said.splice(0).join(), pouch.marks.size];
    hours.time = 290;                            // a misty morning
    live(5, [0, 24, 0]);
    out.mist = [hours.mist, said.splice(0).join(), pouch.marks.size];
    hours.time = 730;
    live(0.5, [0, 24, 0]);
    out.glance = said.splice(0).join();
    live(1, [0, 24, 0]);
    out.seen = [said.splice(0).join(), pouch.marks.has(ship.key), Boolean(mesh(ship.key))];
    live(3);
    out.down = [said.splice(0).join(), Boolean(mesh(ship.key))];
    Object.assign(you, { x: ship.x + 0.5, z: ship.z });
    heard.length = 0;
    live(1);
    out.inside = [said.splice(0).join(), heard.splice(0).join(), pouch.places.map(([key, kind]) => `${key} ${kind}`).join()];
    live(3);
    out.again = [said.splice(0).join(), heard.length];
    keep({ ...you });
    out.kept = JSON.parse(localStorage.getItem('standing-wave')).marks.join();

    // a hint for whoever has found what it left, and wonders
    pouch.marks.clear();
    pouch.places.length = 0;
    pouch.found['clench nail'] = 2;
    live(1);
    out.few = said.splice(0).join();
    pouch.found['clench nail'] = 3;
    live(1);
    out.nails = [said.splice(0).join(), pouch.places.length];
    live(5);
    out.nails.push(said.splice(0).join());

    // through the labyrinth
    const go = (n, back = 0) => { const [x, z] = placed(maze, [way[n][1] + back, way[n][0]]); Object.assign(you, { x, z }); };
    go(0, 4);
    pouch.marks.add(maze.key);
    live(6);
    heard.length = said.length = 0;
    out.before = weather.fair;
    for (let n = 0; n < way.length; n += 4) { go(n); live(0.1); }
    go(way.length - 1);
    live(0.3);
    out.walk = { notes: heard.splice(0).filter((name) => name !== 'arrive').join(', '), said: said.splice(0).join(' / '), at: wonder.walk.ring };
    const wind = [];
    for (let s = 0; s < 170; s += 10) { wind.push(weather.fair); live(10); }
    out.wind = [...wind, weather.fair];
    hours.time = 290;
    out.still = [];
    for (const ring of [0, 1]) { go(0, 4); live(0.3); if (ring) for (let n = 0; n < way.length; n += 4) { go(n); live(0.1); } live(11); out.still.push(hours.mist); }
    hours.time = 730;
    out.been = tally(70).at(-1);

    // and how much of it there is: over sand that is all the same grey
    const renderer = new WebGLRenderer({ antialias: false, preserveDrawingBuffer: true }), scene = new Scene().add(stains.mesh), gl = renderer.getContext(), GREY = 0.62;
    renderer.setSize(640, 400, false);
    renderer.setClearColor(new Color().setRGB(GREY, GREY, GREY), 1);
    document.body.append(renderer.domElement);
    const picture = () => {
      renderer.render(scene, camera);
      const all = new Uint8Array(640 * 400 * 4), found = [];
      gl.readPixels(0, 0, 640, 400, gl.RGBA, gl.UNSIGNED_BYTE, all);
      const base = all[0] || 1;
      for (let k = 1; k < all.length; k += 4) found.push(all[k] / base);
      found.sort((a, b) => a - b);
      return { darkest: found[Math.floor(0.001 * found.length)], brightest: found[Math.floor(0.9995 * found.length)], some: found.filter((v) => Math.abs(v - 1) > 0.02).length / found.length };
    };
    pouch.marks.clear();
    Object.assign(you, { x: ship.x + 14, z: ship.z });
    live(2, [0, 22, 0]);
    out.high = picture();
    pouch.marks.clear();
    live(2);
    out.low = picture();
    pouch.marks.add(ship.key);
    live(0.2, [0, 1.7, 0]);
    out.known = picture();
    live(0.2, [0, 22, 0]);
    shared.uPsi.value = 0;
    out.vacuum = picture();
    shared.uPsi.value = 1;
    Object.assign(you, { x: maze.x + 12, z: maze.z });
    pouch.marks.clear();
    live(4, [0, 20, 0], [maze.x - you.x, 0, maze.z - you.z]);
    out.stones = picture();
    return out;
  }, [first, second]);

  const { there, away, mist, glance, seen: up, down, inside, again, kept, few, nails, before, walk, wind, still, been, high, low, known, vacuum, stones } = seen;
  check('from where you stand there is nothing to see', there[0] && !there[1] && !there[2] && !there[3]);
  check('nor from up high, if you look somewhere else, or in the mist', !away[0] && !away[1] && mist[0] > 0.8 && !mist[1] && !mist[2]);
  check('from up high you see that something lies there', !glance && /something lies under the sand/.test(up[0]) && up[1] && up[2], up[0]);
  check('and once you know, a little of it from the ground, too', !down[0] && down[1]);
  check('when you come to it you are told what it was, once', /^a buried ship/.test(inside[0]) && inside[1] === 'arrive' && inside[2] === `${first.key} ship` && !again[0] && !again[1], inside[0]);
  check('and it is remembered', kept === first.key);
  check('whoever finds nail after nail there is told where to look from', !few && /so many nails/.test(nails[0]) && nails[1] === 0 && !nails[2], nails[0]);
  check('each ring of the labyrinth has its note, and the middle a chord', walk.notes === 'tread 3 false, tread 2 false, tread 1 false, tread 4 false, tread 7 false, tread 6 false, tread 5 false, tread 8 true', walk.said);
  check('and then a good wind blows for a while', before === 0 && /a good wind/.test(walk.said) && Math.max(...wind) === 1 && wind.filter((v) => v > 0.95).length > 5 && wind.at(-1) < 0.01, wind.map((v) => v.toFixed(1)).join(' '));
  check('which takes the mist with it', still[0] > 0.8 && still[1] < 0.2, still.map((v) => v.toFixed(2)).join(', then '));
  check('and you have been to a labyrinth', been === 'been to a labyrinth', been);
  check('from above its lines are a little darker than the sand', high.darkest > 0.6 && high.darkest < 0.93 && high.some > 0.004, `down to ${(100 * high.darkest).toFixed(0)} %, on ${(100 * high.some).toFixed(1)} % of the picture`);
  check('and stones a little paler', stones.brightest > 1.05 && stones.brightest < 1.5, `up to ${(100 * stones.brightest).toFixed(0)} %`);
  check('from the ground there is nothing at all until you know', low.some === 0 && known.some > 0.001, `then on ${(100 * known.some).toFixed(1)} %`);
  check('and nothing in the vacuum', vacuum.some === 0);
  await page.close();
}

(async () => {
  const both = await ground();
  await maze();
  const { serve } = await import('../tools/serve.mjs'), { server, url } = await serve(), browser = await chromium.launch();
  await eyes(browser, url, both);
  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})();
