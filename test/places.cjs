// The places worth walking to: they stand where they should, more is lost around them, you can walk
// out on a jetty and in among the ribs of a whale, and not through anything. The waves play the organ.
const { chromium } = require('playwright');

let failed = 0;
const check = (name, ok, detail = '') => {
  failed += !ok;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail && ` (${detail})`}`);
};

(async () => {
  const { PLACES, placesNear } = await import('../src/places.js');
  const { land, landWaves } = await import('../src/world.js');
  const { around, missing, TRASH, TREASURE } = await import('../src/buried.js');
  const kinds = Object.keys(PLACES), all = placesNear(0, 300, 2500), many = kinds.map((kind) => all.filter((place) => place.kind === kind).length);
  check('there are places of every kind', many.every((n) => n > 5), kinds.map((kind, n) => `${many[n]} × ${kind}`).join(', '));
  check('each stands at its height', all.every(({ kind, x, z }) => Math.abs(land.survey(x, z)[0] - PLACES[kind].height) < 0.02));
  const apart = Math.min(...all.map(({ key, x, z }) => placesNear(x, z, 400).filter((other) => other.key !== key)[0]?.away ?? 400));
  check('no two are close together', apart > 50, `${apart.toFixed(0)} m at least`);
  check('a first visit begins in sight of some', placesNear(-16.8, 348, 120).length > 1);

  const lost = [];
  for (const { kind, x, z } of all) {
    landWaves.observe(x, z, 0);
    for (const thing of around({ x, z }, { x, z }, PLACES[kind].reach)) lost.push([kind, thing]);
  }
  const share = (test) => 100 * lost.filter(test).length / lost.length;
  const trash = share(([, thing]) => thing.kind === TRASH), treasure = share(([, thing]) => thing.kind === TREASURE);
  check('around them, too, most of it is trash', trash > 65 && trash < 85 && treasure < 9, `${trash.toFixed(0)} % trash, ${treasure.toFixed(1)} % treasure, of ${lost.length}`);
  const often = (name, where) => { const there = lost.filter(([kind]) => kind === where); return there.filter(([, thing]) => thing.name === name).length / there.length; };
  check('what is lost there tells what they were', often('lead ball', 'wreck') > 4 * often('lead ball', 'fire') && often('old key', 'lighthouse') > 2 * often('old key', 'boat'));

  // follow what you are told, by counting steps and looking for the sea
  const told = all.map((place) => { landWaves.observe(place.x, place.z, 0); return [place, missing(place, place)]; }).filter(([, thing]) => thing);
  const tide = (x, z, ux, uz) => [6, 12, 18, 24, 30].reduce((sum, r) => sum + Math.min(3, Math.max(-1, land.survey(x + r * ux, z + r * uz)[0])), 0);
  const right = told.filter(([place, { x, z, words: [, way] }]) => {
    const far = Math.hypot(x - place.x, z - place.z), ux = (x - place.x) / far, uz = (z - place.z) / far;
    const sea = { right: [-uz, ux], left: [uz, -ux] }[/right|left/.exec(way)?.[0]] ?? (/to\S+ the sea/.test(way) ? [ux, uz] : [-ux, -uz]);
    return Math.abs(1.05 * /\d+/.exec(way) - far) < 3 && tide(x, z, ...sea) < tide(x, z, -sea[0], -sea[1]);
  });
  check('at most places somebody misses something', told.length > 0.5 * all.length && told.every(([, { kind }]) => kind === TREASURE), `${told.length} of ${all.length}`);
  check('and it lies where they say', right.length > 0.93 * told.length, `${right.length} of ${told.length} beyond doubt`);

  // an organ, over a minute and a half: when does each of its pipes sound?
  const { breathe, PIPES } = await import('../src/organ.js'), { water } = await import('../src/water.js'), { vacuum } = await import('../src/psi.js');
  const { STANDING: { organ: [tubes] } } = await import('../src/forms.js'), DT = 1 / 20;
  const played = all.filter(({ kind }) => kind === 'organ').slice(0, 12).map(({ x, z, way }) => {
    const breaths = PIPES.map(() => []), c = Math.cos(way), s = Math.sin(way);
    let pipes = null;
    for (let t = 0; t < 90; t += DT) {
      landWaves.observe(x, z, t);
      water.observe(x, z, t, 160);
      pipes = breathe(pipes, { dx: 0, dz: 0, c, s }, DT);
      pipes.forEach(({ breath }, n) => breaths[n].push(breath));
    }
    return breaths;
  });
  const sounding = played.flat().map((breaths) => breaths.filter((breath) => breath > 0.1).length / breaths.length);
  const notes = played.flat().map((breaths) => breaths.filter((breath, n) => breath > 0.1 && !(breaths[n - 1] > 0.1)).length / 1.5);
  check('the waves play every pipe of an organ, and none all the time', Math.min(...sounding) > 0.1 && Math.max(...sounding) < 0.7 && Math.min(...notes) > 5 && Math.max(...notes) < 40,
    `each sounds ${(100 * Math.min(...sounding)).toFixed(0)} to ${(100 * Math.max(...sounding)).toFixed(0)} % of the time, in ${Math.min(...notes).toFixed(0)} to ${Math.max(...notes).toFixed(0)} notes a minute`);
  const unit = Math.max(...PIPES.map(({ long }) => long)), off = PIPES.map(({ ratio, long }, n) => Math.max(Math.abs(long * 2 * 55 * ratio / 343 - 1), Math.abs(tubes.at(-1)[n][5] * unit / long - 1)));
  check('and each is half as long as the wave of its note', Math.max(...off) < 0.005, PIPES.map(({ long }) => long.toFixed(2)).join(', ') + ' m');
  vacuum.amplitude = 0;
  water.observe(0, 0, 1);
  const still = breathe(breathe(null, { dx: 0, dz: 0, c: 1, s: 0 }, DT), { dx: 0, dz: 0, c: 1, s: 0 }, DT);
  vacuum.amplitude = 1;
  check('without ψ nothing blows them', still.every(({ breath }) => breath === 0));

  // walk, without drawing anything
  const { serve } = await import('../tools/serve.mjs');
  const { server, url } = await serve(), browser = await chromium.launch(), page = await browser.newPage();
  page.on('pageerror', (e) => check('no errors', false, e.message));
  await page.route('**/src/{main,hud}.js', (route) => route.fulfill({ contentType: 'text/javascript', body: 'export const hud = { start() {} };' }));
  await page.goto(url);
  const walks = await page.evaluate(async () => {
    const { PLACES, placesNear } = await import('/src/places.js');
    const { EYE, makeWalker } = await import('/src/walker.js');
    const { makeLandmarks } = await import('/src/landmarks.js');
    const landmarks = makeLandmarks({ extensions: { has: () => false }, domElement: new EventTarget() }), DT = 1 / 40;
    /** Walks ahead from a place for some seconds, and tells how close it came to something solid. */
    function walk(from, yaw, seconds, wish = {}) {
      const { you, step } = makeWalker({ ...from, yaw });
      let close = Infinity, highest = 0;
      for (let t = 0; t < seconds; t += DT) {
        step({ ahead: 1, aside: 0, turn: 0, tilt: 0, ...wish }, DT, t, 0, landmarks.solid, landmarks.floor);
        landmarks.gather(you, t);
        for (const { dx, dz, girth } of landmarks.solid) close = Math.min(close, Math.hypot(dx, dz) - girth);
        if (you.aloft) highest = Math.max(highest, you.eye - EYE);
      }
      return { you, close, highest };
    }
    const found = placesNear(0, 300, 2500), close = {};
    for (const kind of Object.keys(PLACES)) {
      const place = found.find((one) => one.kind === kind);
      close[kind] = Math.min(...[0, 1, 2, 3, 4, 5].map((n) => {
        const a = n * Math.PI / 3 + 0.2, from = { x: place.x + 9 * Math.cos(a), z: place.z + 9 * Math.sin(a) };
        return walk(from, Math.atan2(Math.cos(a), Math.sin(a)), 7, { run: n % 2 === 1 }).close;
      }));
    }
    const jetty = found.find(({ kind }) => kind === 'jetty'), c = Math.cos(jetty.way), s = Math.sin(jetty.way);
    const beside = (a, b) => ({ x: jetty.x + a * c - b * s, z: jetty.z + a * s + b * c });
    const where = ({ x, z }) => [(x - jetty.x) * c + (z - jetty.z) * s, (z - jetty.z) * c - (x - jetty.x) * s];
    const out = walk(beside(-4, 0), Math.atan2(-c, -s), 6), under = walk(beside(14, 6), Math.atan2(-s, c), 6);
    const whale = found.find(({ kind }) => kind === 'bones'), along = [Math.cos(whale.way), Math.sin(whale.way)];
    const heart = Math.min(...[2, 2.5, 3, 3.5, 4].map((seconds) => {
      const { you } = walk({ x: whale.x - 7 * along[0], z: whale.z - 7 * along[1] }, Math.atan2(-along[0], -along[1]), seconds);
      return Math.hypot(you.x - whale.x, you.z - whale.z);
    }));
    return { close, heart, height: jetty.height, out: [...where(out.you), out.highest, out.you.depth], under: [...where(under.you), under.highest] };
  });
  const closest = Math.min(...Object.values(walks.close));
  check('nothing solid can be walked through', closest > -0.05 && closest < 0.1, `${(100 * closest).toFixed(1)} cm at the closest`);
  const [far, , high, wet] = walks.out;
  check('you can walk out on a jetty with dry feet', far > 11 && wet === 0 && Math.abs(high - walks.height - 0.17) < 0.02, `${far.toFixed(0)} m out`);
  check('but not climb onto it from the sea', walks.under[1] > 1 && walks.under[2] === 0, `stopped ${(walks.under[1] - 1.05).toFixed(2)} m from it`);

  check('you can walk in among the ribs of a whale, to where its heart was', walks.heart < 0.9, `${walks.heart.toFixed(2)} m from it`);

  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})();
