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
  check('there are places of every kind', many.every((n) => n > 2), kinds.map((kind, n) => `${many[n]} × ${kind}`).join(', '));
  check('each stands at its height', all.every(({ kind, x, z }) => PLACES[kind].height === undefined || Math.abs(land.survey(x, z)[0] - PLACES[kind].height) < 0.02));
  const { LANDS, landOf } = await import('../src/isle.js'), standsIn = (kind) => [...new Set(all.filter((place) => place.kind === kind).map(({ x, z }) => landOf(x, z)))];
  const own = kinds.filter((kind) => PLACES[kind].of), empty = LANDS.filter((one) => !all.some(({ x, z }) => landOf(x, z) === one));
  check('some of them only in their own lands', own.length > 6 && own.every((kind) => standsIn(kind).every((one) => PLACES[kind].of[one])), own.map((kind) => `${kind}: ${standsIn(kind).join(' and ')}`).join(', '));
  check('and there is something in every land', !empty.length, empty.join(', '));
  const apart = Math.min(...all.map(({ key, x, z }) => placesNear(x, z, 400).filter((other) => other.key !== key)[0]?.away ?? 400));
  check('no two are close together', apart > 50, `${apart.toFixed(0)} m at least`);
  check('a first visit begins in sight of some', placesNear(-16.8, 348, 120).length > 1);

  const lost = [];
  for (const { kind, x, z } of all) for (const thing of around({ x, z }, PLACES[kind].reach)) lost.push([kind, thing]);
  const share = (test) => 100 * lost.filter(test).length / lost.length;
  const trash = share(([, thing]) => thing.kind === TRASH), treasure = share(([, thing]) => thing.kind === TREASURE);
  check('around them, too, most of it is trash', trash > 65 && trash < 85 && treasure < 9, `${trash.toFixed(0)} % trash, ${treasure.toFixed(1)} % treasure, of ${lost.length}`);
  const often = (name, where) => { const there = lost.filter(([kind]) => kind === where); return there.filter(([, thing]) => thing.name === name).length / there.length; };
  check('what is lost there tells what they were', often('lead ball', 'wreck') > 4 * often('lead ball', 'fire') && often('old key', 'lighthouse') > 2 * often('old key', 'boat'));

  // follow what you are told, by counting steps and looking for the sea
  const told = all.map((place) => [place, missing(place)]).filter(([, thing]) => thing);
  const tide = (x, z, ux, uz) => [6, 12, 18, 24, 30].reduce((sum, r) => sum + Math.min(3, Math.max(-1, land.survey(x + r * ux, z + r * uz)[0])), 0);
  const winds = { north: [1, 0], south: [-1, 0], east: [0, 1], west: [0, -1] };
  const right = told.filter(([place, { x, z, words: [, way] }]) => {
    const far = Math.hypot(x - place.x, z - place.z), ux = (x - place.x) / far, uz = (z - place.z) / far;
    const [, named] = /to the ((?:north|south|east|west| )+)/.exec(way) ?? [];
    if (named) {
      const [a, b] = named.trim().split(' ').reduce(([p, q], one) => [p + winds[one][0], q + winds[one][1]], [0, 0]);
      return (a * ux + b * uz) / Math.hypot(a, b) > 0.92 && Math.abs(1.05 * (/some (\d+) steps/.exec(way)?.[1] ?? 1.5) - far) < 3;
    }
    const sea = { right: [-uz, ux], left: [uz, -ux] }[/right|left/.exec(way)?.[0]] ?? (/to\S+ the sea/.test(way) ? [ux, uz] : [-ux, -uz]);
    return Math.abs(1.05 * (/some (\d+) steps/.exec(way)?.[1] ?? 1.5) - far) < 3 && tide(x, z, ...sea) < tide(x, z, -sea[0], -sea[1]);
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
    const landmarks = makeLandmarks(), DT = 1 / 40;
    /** Walks ahead from a place for some seconds, and tells how close it came to something solid. */
    function walk(from, yaw, seconds, wish = {}) {
      const { you, step } = makeWalker({ ...from, yaw });
      let close = Infinity, highest = 0;
      landmarks.gather(you, 0);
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
    // up the stair of a refuge, and under it; and up the basalt, step by step, where each is the lowest of those that lead up
    const { STANDING } = await import('/src/forms.js'), { land } = await import('/src/world.js');
    const hut = found.find(({ kind }) => kind === 'refuge'), hx = Math.cos(hut.way), hz = Math.sin(hut.way);
    const from = (a, b) => ({ x: hut.x + a * hx - b * hz, z: hut.z + a * hz + b * hx }), inward = Math.atan2(hx, hz);
    const stair = walk(from(8, 0), inward, 6), below = walk(from(1, 7), Math.atan2(-hz, hx), 6), across = [below.you.x - hut.x, below.you.z - hut.z];
    const rock = found.find(({ kind }) => kind === 'columns'), rx = Math.cos(rock.way), rz = Math.sin(rock.way);
    const tops = STANDING.columns[0].at(-1).map(([x, , z, , , tall]) => [x / 1000, z / 1000, tall - 0.9]), peak = tops.reduce((a, b) => (b[2] > a[2] ? b : a));
    const steps = new Map([[peak, null]]), queue = [peak];
    for (const one of queue) for (const next of tops) if (!steps.has(next) && Math.hypot(one[0] - next[0], one[1] - next[1]) < 0.8 && one[2] - next[2] < 0.43) { steps.set(next, one); queue.push(next); }
    let climbed = { you: null };
    {
      const put = ([a, b]) => ({ x: rock.x + a * rx - b * rz, z: rock.z + a * rz + b * rx });
      const start = queue.find((one) => one[2] < 0.36), path = [];
      for (let one = start; one; one = steps.get(one)) path.push(put(one));
      const out = Math.hypot(start[0], start[1]), { you, step } = makeWalker({ ...put([start[0] * (out + 1.2) / out, start[1] * (out + 1.2) / out]), yaw: 0 });
      let t = 0, wall = null;
      for (const at of path) for (let n = 0; n < 80 && Math.hypot(at.x - you.x, at.z - you.z) > 0.12; n++, t += DT) {
        you.yaw = Math.atan2(you.x - at.x, you.z - at.z);
        step({ ahead: 1, aside: 0, turn: 0, tilt: 0, stroll: true }, DT, t, 0, landmarks.solid, landmarks.floor);
        landmarks.gather(you, t);
      }
      climbed = { over: you.eye - EYE - rock.height, peak: peak[2] };
    }
    // nobody steps up higher than their knees, and along the edge of what is higher you go on
    const ledge = (high, yaw) => {
      const { you, step } = makeWalker({ x: hut.x + 60, z: hut.z, yaw });
      for (let t = 0; t < 2; t += DT) step({ ahead: 1, aside: 0, turn: 0, tilt: 0 }, DT, t, 0, [], (x) => (x + you.x - hut.x < 58 ? land.at(x, 0)[0] + high : -Infinity));
      return [hut.x + 58 - you.x, Math.abs(you.z - hut.z), you.aloft];
    };
    climbed.low = ledge(0.3, Math.PI / 2);
    climbed.high = ledge(0.6, Math.PI / 2);
    climbed.along = ledge(0.6, Math.PI / 4);
    // a door, without a key and with one
    const door = found.find(({ kind }) => kind === 'door'), dx = Math.cos(door.way), dz = Math.sin(door.way), before = { x: door.x - 3 * -dz, z: door.z - 3 * dx }, through = Math.atan2(dz, -dx);
    const passed = [false, true].map((keys) => { landmarks.keys = keys; const { you } = walk(before, through, 4, { stroll: true }); return (you.z - door.z) * dx - (you.x - door.x) * dz; });
    return { stair: [stair.highest - hut.height, land.survey(hut.x, hut.z)[0]], below: [across[0] * -hz + across[1] * hx, below.highest], climbed, passed, close, heart, height: jetty.height, out: [...where(out.you), out.highest, out.you.depth], under: [...where(under.you), under.highest] };
  });
  const closest = Math.min(...Object.values(walks.close));
  check('nothing solid can be walked through', closest > -0.05 && closest < 0.1, `${(100 * closest).toFixed(1)} cm at the closest`);
  const [far, , high, wet] = walks.out;
  check('you can walk out on a jetty with dry feet', far > 11 && wet === 0 && Math.abs(high - walks.height - 0.17) < 0.02, `${far.toFixed(0)} m out`);
  check('but not climb onto it from the sea', walks.under[1] > 1 && walks.under[2] === 0, `stopped ${(walks.under[1] - 1.05).toFixed(2)} m from it`);

  check('you can go up to a refuge, and stand under it', Math.abs(walks.stair[0] - 3) < 0.03 && walks.below[1] === 0 && walks.below[0] < -3, `${walks.stair[0].toFixed(2)} m up; and on for ${(-walks.below[0]).toFixed(1)} m`);
  const { over, peak, low, high: wall, along } = walks.climbed;
  check('you can climb basalt by its steps', Math.abs(over - peak) < 0.06, `${over.toFixed(2)} of ${peak.toFixed(2)} m`);
  check('but nothing higher than your knees: along that you go', low[2] && low[0] > 0.4 && !wall[2] && wall[0] < 0 && !along[2] && along[0] < 0 && along[1] > 1.2, [low, wall, along].map((one) => one.slice(0, 2).map((v) => v.toFixed(1)).join(' / ')).join(', '));
  check('a locked door is shut, and an open one is not', walks.passed[0] < -0.05 && walks.passed[1] > 1, walks.passed.map((v) => v.toFixed(2)).join(', '));
  check('you can walk in among the ribs of a whale, to where its heart was', walks.heart < 0.9, `${walks.heart.toFixed(2)} m from it`);

  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})();
