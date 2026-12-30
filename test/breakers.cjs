// Great waves come in on the open coast, and nowhere else: how high they get, where they fall over, how far in you get
// among them, how far up the sand they get, and how loud all that is.
const { chromium } = require('playwright');

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail && ` (${detail})`}`);
};

const COASTS = { dunes: [933, 138, -0.69], black: [-1263, 191, 0.88], shore: [0, -138, 0], north: [1426, 1250, -1.57] }, SHELTERED = { home: [-16.8, 330, 0], marsh: [-1445, 2082, 1.57] }; // x, z, and which way the sea is

/** In the page: at so many places off a coast, over how much still water, what comes by there in a few sets of waves. */
async function seas(coasts) {
  const { land, landWaves } = await import('/src/world.js'), { water } = await import('/src/water.js'), { vacuum } = await import('/src/psi.js');
  const out = {}, look = (x, z, t, tide) => { landWaves.observe(x, z, t); water.observe(x, z, t, tide); };
  for (const [name, [x0, z0, yaw]] of Object.entries(coasts)) {
    const spots = out[name] = { deep: [], up: -9 }, way = [-Math.sin(yaw), -Math.cos(yaw)];
    let x = x0, z = z0;
    look(x, z, 0, 0);
    /** Goes so many metres out to sea, or up the beach. */
    const go = (s) => { x += s * way[0]; z += s * way[1]; look(x, z, 0, 0); };
    const depth = () => water.rests(x, z)[0] - land.sand(0, 0)[0];
    for (let n = 0; n < 900 && depth() < 0; n++) go(0.25);
    const edge = [x, z];
    for (const wished of [1, 2, 6]) {
      for (let n = 0; n < 900 && depth() < wished; n++) go(0.25);
      const levels = [], nearer = [x - 3 * way[0], z - 3 * way[1]], there = [];
      let roars = 0;
      for (let t = 1000; t < 1070; t += 0.1) {
        look(x, z, t, 0);
        const [level, , roar] = water.at(0, 0);
        levels.push(level);
        there.push(water.at(nearer[0] - x, nearer[1] - z)[0]);
        roars = Math.max(roars, roar);
      }
      const mean = levels.reduce((a, b) => a + b) / levels.length, rising = levels.slice(1).map((v, n) => v - levels[n]), alike = (by) => levels.reduce((sum, v, n) => sum + (v - mean) * ((there[n + by] ?? mean) - mean), 0);
      const lag = Array.from({ length: 81 }, (_, n) => n - 40).reduce((a, b) => (alike(b) > alike(a) ? b : a)); // tenths of a second until it gets 3 m farther in
      vacuum.amplitude = 0;
      const flat = Math.abs(water.at(0, 0)[0] - water.rests(x, z)[0]);
      vacuum.amplitude = 1;
      spots.deep.push({ depth: depth(), high: Math.max(...levels) - Math.min(...levels), mean: mean - water.rests(x, z)[0], roars, rises: Math.max(...rising) / -Math.min(...rising), lag, flat });
    }
    // up the sand, at high tide
    [x, z] = edge;
    for (let n = 0; n < 80; n++) {
      look(x, z, 1000, 480);
      const [ground] = land.sand(0, 0);
      let wet = false;
      for (let t = 1000; t < 1070 && !wet; t += 0.2) { look(x, z, t, 480); wet = water.at(0, 0)[0] > ground; }
      if (wet) spots.up = Math.max(spots.up, ground);
      go(-0.25);
    }
  }
  return out;
}

/** In the page: walks into the sea there, stands as deep as it lets you for a while, and comes back. */
async function wades(coasts) {
  const { ashore, makeWalker } = await import('/src/walker.js'), { land, shared } = await import('/src/world.js'), { water } = await import('/src/water.js'), out = {};
  for (const [name, [x, z, yaw]] of Object.entries(coasts)) {
    const { you, step } = makeWalker(ashore({ x, z, yaw })), at = out[name] = { deep: 0, over: 9, back: 9 };
    for (let t = 1000; t < 1150; t += 1 / 30) {
      const way = t < 1050 ? 1 : t < 1080 ? 0 : -1;
      you.yaw = yaw + (way < 0 ? Math.PI : 0);
      step({ turn: 0, tilt: 0, ahead: way ? 1 : 0, aside: 0 }, 1 / 30, t, 0, [], () => -Infinity);
      const [ground] = land.at(0, 0);
      at.deep = Math.max(at.deep, water.rests(you.x, you.z)[0] - ground);
      at.over = Math.min(at.over, you.eye - water.at(0, 0, ground)[0]);
      if (way < 0) at.back = Math.min(at.back, shared.uTide.value - ground);
    }
  }
  return out;
}

/** In the page: how loud the sea is there, dBFS, and its loudest moment. */
async function heard(places) {
  const { makeSound, rehearse } = await import('/src/sound.js'), { addUp } = await import('/src/later.js'), { landWaves } = await import('/src/world.js'), { water } = await import('/src/water.js');
  const LONG = 16, RATE = 24000, out = {};
  rehearse();
  while (addUp(1));
  for (const [name, x, z, yaw] of places) {
    const ctx = new OfflineAudioContext(2, RATE * LONG, RATE), sound = makeSound(ctx);
    while (addUp(1));
    for (let t = 0.02; t < LONG - 0.1; t += 0.05) ctx.suspend(Math.round(t * 187.5) / 187.5).then(() => {
      const now = 1000 + ctx.currentTime;
      landWaves.observe(x, z, now); water.observe(x, z, now, 0);
      sound.update({ x, z, yaw, quiet: 0, pace: 0 }, [], [], { heard: [0, [0, 0]], brushed: 0 }, now, 0, { rain: 0, gloom: 0 });
      ctx.resume();
    });
    const made = await ctx.startRendering(), both = [0, 1].flatMap((side) => [made.getChannelData(side).subarray(3 * RATE)]);
    out[name] = [10 * Math.log10(both.reduce((sum, one) => sum + one.reduce((all, v) => all + v * v, 0), 0) / (2 * both[0].length)), Math.max(...both.map((one) => one.reduce((most, v) => Math.max(most, Math.abs(v)), 0)))];
  }
  return out;
}

(async () => {
  const { serve } = await import('../tools/serve.mjs'), { server, url } = await serve(), browser = await chromium.launch(), page = await browser.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/blank.html', (route) => route.fulfill({ contentType: 'text/html', body: '<title>a</title>' }));
  await page.goto(`${url}blank.html`);

  const all = await page.evaluate(seas, { ...COASTS, ...SHELTERED }), open = Object.keys(COASTS), calm = Object.keys(SHELTERED), list = (names, tell) => names.map((name) => `${name} ${tell(all[name])}`).join(', ');
  const high = (name, n) => all[name].deep[n].high;
  check('on the open coast great waves come in', open.every((name) => high(name, 1) > 0.7), `over 2 m of water ${list(open, ({ deep }) => `${deep[1].high.toFixed(2)} m`)}`);
  check('and none where you begin, nor in the marsh', calm.every((name) => high(name, 1) < 0.4), list(calm, ({ deep }) => `${deep[1].high.toFixed(2)} m`));
  check('they fall over where it gets too shallow for them', open.every((name) => all[name].deep[0].roars > 0.9 && all[name].deep[2].roars < 0.05 && high(name, 0) < high(name, 1)), list(open, ({ deep }) => deep.map(({ roars }) => roars.toFixed(1)).join(' ')));
  check('with a steep front and a long back', open.every((name) => all[name].deep[1].rises > 1.5), `rising ${list(open, ({ deep }) => deep[1].rises.toFixed(1))} times as fast as falling`);
  check('they come in from the sea', open.every((name) => all[name].deep.every(({ lag }) => lag > 0)), `3 m farther in ${list(open, ({ deep }) => deep.map(({ lag }) => (lag / 10).toFixed(1)).join(' '))} s later`);
  check('the water is no higher for them on the whole', open.every((name) => all[name].deep.every(({ mean }) => Math.abs(mean) < 0.12)), list(open, ({ deep }) => deep.map(({ mean }) => (100 * mean).toFixed(0)).join(' ')) + ' cm');
  check('where things lie on the sand they do not get, even at high tide', [...open, ...calm].every((name) => all[name].up < 0.272), list([...open, ...calm], ({ up }) => `${(100 * up).toFixed(0)} cm`));
  check('without ψ the sea is flat', Object.values(all).every(({ deep }) => deep.every(({ flat }) => flat < 1e-6)));

  const walks = await page.evaluate(wades, { ...COASTS, ...SHELTERED });
  const wade = (names) => names.map((name) => `${name} ${walks[name].deep.toFixed(2)}`).join(', ');
  check('among them you do not get in as deep', open.every((name) => walks[name].deep > 0.6 && walks[name].deep < 1.05) && walks.home.deep > 1.2, `${wade(open)}, but ${wade(calm)} m`);
  check('your eyes stay above them, and you get out again', Object.values(walks).every(({ over }) => over > 0.2) && [...open, 'home'].every((name) => walks[name].back < 0), `${(100 * Math.min(...Object.values(walks).map(({ over }) => over))).toFixed(0)} cm at least`);

  const sounds = await page.evaluate(heard, [['home', -14, 336, 0], ['black', -1268, 185, 0.88], ['shore', 0, -138, 0], ['dunes', 937, 133, -0.69], ['150 m inland', 842, 247, -0.69], ['in the wood', -60, 1330, 0]]);
  const loud = Object.entries(sounds).map(([name, [mean, most]]) => `${name} ${mean.toFixed(0)} dB, ${most.toFixed(2)} at most`).join('; ');
  check('you hear them, too, and from afar', ['black', 'shore', 'dunes'].every((name) => sounds[name][0] > sounds.home[0] + 3) && sounds['150 m inland'][0] > sounds['in the wood'][0] + 2, loud);
  check('but never louder than it may be', Object.values(sounds).every(([, most]) => most > 0.02 && most < 0.95));
  check('no errors', !errors.length, errors.join(' | '));

  await browser.close();
  server.close();
  process.exit(results.every(Boolean) ? 0 : 1);
})();
