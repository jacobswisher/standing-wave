// The large birds that stand on long legs: whether each lives where it belongs, whether a foot that stands on the ground stays there, whether they
// fly from whoever comes too near, come down somewhere else, and let those come closer who keep still; what you see of them; and the rings about their feet.
const { chromium } = require('playwright');

let failed = 0;
const check = (name, ok, detail = '') => {
  failed += !ok;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail && ` (${detail})`}`);
};

(async () => {
  const { serve } = await import('../tools/serve.mjs');
  const { server, url } = await serve(), browser = await chromium.launch();
  /** A page with the modules of the app in it, and nothing else. */
  async function open() {
    const page = await browser.newPage({ viewport: { width: 300, height: 300 } });
    page.on('pageerror', (e) => check('no errors', false, e.message));
    page.on('console', (m) => m.type() === 'error' && check('no errors', false, m.text().slice(0, 600)));
    await page.route('**/src/{main,hud}.js', (route) => route.fulfill({ contentType: 'text/javascript', body: 'export const hud = { start() {} };' }));
    await page.goto(url);
    await page.evaluate(async () => {
      const { makeWaders, TOLD } = await import('/src/waders.js'), { hours } = await import('/src/hours.js'), { land, landWaves, shared } = await import('/src/world.js'), { water } = await import('/src/water.js'), { weather } = await import('/src/weather.js');
      const DT = 1 / 30, NOON = 800, NIGHT = 60;
      let t = 1000;
      Object.assign(shared, { uFan: { value: [0, 2 * Math.PI, 0, 0] } });
      const someone = (x, z, more = {}) => ({ x, z, eye: land.survey(x, z)[0] + 1.68, pace: 0, quiet: 0, yaw: 0, ...more });
      const nearest = (waders, you, kind) => waders.groups.filter((group) => group.kind === kind).sort((a, b) => Math.hypot(a.x - you.x, a.z - you.z) - Math.hypot(b.x - you.x, b.z - you.z))[0];
      /** Lets them live about somebody for so many seconds, and tells what went wrong. */
      function live(waders, you, hour, seconds, act = () => {}) {
        const did = { slides: 0, legs: 0, jumps: 0, invalid: 0, modes: {}, high: 0, songs: {}, most: 0, spent: [], frames: 0 }, last = new Map();
        for (let k = 0; k < seconds / DT; k++) {
          t += DT;
          hours.time = hour;
          if (k % 30 === 0) hours.step(0);
          act(t);
          landWaves.observe(you.x, you.z, 0);
          water.observe(you.x, you.z, t, 160);
          shared.uEye.value = [0, you.eye, 0];
          const from = performance.now();
          waders.step(you, [], null, t, DT);
          did.spent.push(performance.now() - from);
          did.frames++;
          for (const { kind } of waders.calls) did.songs[kind] = (did.songs[kind] ?? 0) + 1;
          let many = 0;
          for (const one of waders.groups.flatMap(({ birds }) => birds)) {
            many++;
            const was = last.get(one), flies = Boolean(one.trip?.up), mode = `${one.kind} ${flies ? 'flies' : one.mode}`;
            did.modes[mode] = (did.modes[mode] ?? 0) + DT;
            if (flies) did.high = Math.max(did.high, one.y - one.long - land.survey(one.x, one.z)[0]);
            if (was) {
              did.jumps = Math.max(did.jumps, Math.hypot(one.x - was.x, one.y - was.y, one.z - was.z) / DT);
              if (!flies && !was.flies) one.feet.forEach(({ x, z, s, tuck }, n) => { if (s >= 1 && tuck < 0.02 && was.feet[n][2]) did.slides = Math.max(did.slides, Math.hypot(x - was.feet[n][0], z - was.feet[n][1]) / DT); });
            }
            if (!flies) for (const foot of one.feet) {
              const long = foot.tuck < 0.02 ? Math.hypot(foot.x - one.x, foot.y - one.y, foot.z - one.z) / one.long : 0;
              if (long > did.legs) Object.assign(did, { legs: long, which: `${mode} at ${one.speed.toFixed(1)} m/s` });
            }
            if (![one.x, one.y, one.z, one.way, one.pitch, one.roll, one.bill, one.turn, one.comes, one.phase, one.swing, one.hold, one.spread, one.hides, ...one.neck, ...one.leaves].every(Number.isFinite)) did.invalid++;
            last.set(one, { x: one.x, y: one.y, z: one.z, flies, feet: one.feet.map(({ x, z, s, tuck }) => [x, z, s >= 1 && tuck < 0.02]) });
          }
          // and all that the graphics card is told
          if (k % 15 === 0) for (const mesh of [...waders.meshes.flatMap(({ children }) => children), ...waders.shadows]) {
            const { attributes, instanceCount } = mesh.geometry, { data: { array, stride } } = attributes.place;
            for (let n = 0; n < instanceCount * stride; n++) if (!Number.isFinite(array[n])) did.invalid++;
          }
          did.most = Math.max(did.most, many);
        }
        return did;
      }
      Object.assign(globalThis, { DT, NOON, NIGHT, TOLD, makeWaders, land, shared, water, weather, hours, someone, nearest, live, now: () => t });
    });
    return page;
  }

  /** Who lives at a place, what they do there, and what becomes of them when somebody walks up to them, and when somebody creeps up. */
  async function visit(kind, x, z) {
    const page = await open();
    const seen = await page.evaluate(async ([kind, x, z]) => {
      const { shareOf } = await import('/src/isle.js'), LANDS = { flamingo: ['salt'], heron: ['marsh', 'shallows', 'meadow', 'heath', 'wood', 'black'], stork: ['meadow', 'marsh'] }[kind];
      const homes = (waders) => waders.groups.map((group) => `${group.kind} ${group.home.x.toFixed(1)} ${group.home.z.toFixed(1)}`).sort().join(), far = (group, you) => Math.min(...group.birds.map((one) => Math.hypot(one.x - you.x, one.z - you.z)));
      const suits = (group) => LANDS.reduce((sum, land) => sum + shareOf(land, group.x, group.z), 0), deep = (one) => { const h = land.survey(one.x, one.z)[0]; return water.rests(one.x, one.z)[0] - h; };
      const you = someone(x, z), waders = makeWaders(), again = makeWaders();
      live(waders, you, NOON, 1);
      live(again, you, NOON, 1);
      const same = homes(waders) === homes(again), calm = live(waders, you, NOON, 45), group = nearest(waders, you, kind), first = { suits: suits(group), many: group.birds.length, deep: group.birds.map(deep) };
      /** Walks towards them until they fly, and stays there until they have come down. */
      function walkUp(quiet) {
        const one = nearest(waders, you, kind), was = [one.x, one.z], got = { met: null, back: 0 };
        let flew = null, down = null;
        const did = live(waders, you, NOON, 100, (t) => {
          const dx = one.x - you.x, dz = one.z - you.z, off = Math.hypot(dx, dz);
          if (one.mode === 'flies' && flew === null) { flew = t; got.met = got.last; }
          if (one.mode === 'calm' && flew !== null && down === null) { down = t; Object.assign(got, { away: far(one, you), gone: Math.hypot(one.x - was[0], one.z - was[1]), suits: suits(one), took: t - flew }); }
          got.last = far(one, you);
          Object.assign(you, { quiet, pace: flew === null && off > 1 ? 1.5 : 0 });
          if (you.pace) { you.x += dx / off * 1.5 * DT; you.z += dz / off * 1.5 * DT; you.eye = land.survey(you.x, you.z)[0] + 1.68; }
        });
        return { ...got, did };
      }
      /** Begins a little way off, so that all of it fits into a minute. */
      function near() { const one = nearest(waders, you, kind), dx = you.x - one.x, dz = you.z - one.z, off = Math.hypot(dx, dz) || 1, by = { flamingo: 48, heron: 30, stork: 30 }[kind]; Object.assign(you, { x: one.x + dx / off * by, z: one.z + dz / off * by }); you.eye = land.survey(you.x, you.z)[0] + 1.68; live(waders, you, NOON, 3); }
      near();
      const walks = walkUp(0);
      near();
      const creeps = walkUp(1), night = live(waders, you, NIGHT, 40), named = Object.keys(TOLD).length;
      return { same, calm, first, walks, creeps, night, named };
    }, [kind, x, z]);
    await page.close();
    return seen;
  }

  const [flamingo, heron, stork, others] = await Promise.all([visit('flamingo', 1000, 1350), visit('heron', 1575, 1700), visit('stork', -250, 2000), (async () => {
    const page = await open();
    const seen = await page.evaluate(async () => {
      const { PerspectiveCamera, Scene, WebGLRenderer } = await import('three'), { makeRings } = await import('/src/rings.js'), { GLYPHS } = await import('/src/spectra.js');
      const SIDE = 300, tan = Math.tan(0.2);
      shared.uPixel = { value: 2 * tan / SIDE };
      const letters = Object.values(TOLD).every((text) => [...text].every((letter) => letter === ' ' || GLYPHS[letter]));

      // a dance goes through a flock like a wave
      const you = someone(1000, 1350), flock = makeWaders();
      live(flock, you, NOON, 1);
      const [group] = flock.groups, begins = new Map();
      group.next = 0;
      let salutes = 0;
      live(flock, you, NOON, 24, (t) => { for (const one of group.birds) if (one.dances) { if (!begins.has(one)) begins.set(one, t); salutes = Math.max(salutes, one.spread); } });
      const starts = [...begins.values()], takes = Math.max(...starts) - Math.min(...starts);

      // storks that circle in the warm air: at noon, over a meadow, and not in the rain
      const soars = (x, z, hour, rain) => { const waders = makeWaders(), you = someone(x, z); live(waders, you, hour, 32, () => { weather.rain = rain; }); weather.rain = 0; const { birds } = waders.kettle; return birds.map(({ dx, y, dz }) => [Math.hypot(dx, dz), y]); };
      const warm = soars(-250, 2150, NOON, 0), dark = soars(-250, 2150, NIGHT, 0), wet = soars(-250, 2150, NOON, 1), shore = soars(-16.8, 348, NOON, 0);

      // what you see of each, from nearby and from afar; and that there is nothing without ψ
      const renderer = new WebGLRenderer({ preserveDrawingBuffer: true }), camera = new PerspectiveCamera(0.4 * 180 / Math.PI, 1, 0.05, 300), data = new Uint8Array(4 * SIDE * SIDE), gl = renderer.getContext();
      renderer.setSize(SIDE, SIDE, false);
      function look(mesh, [x, y, z], away, up = 0.12) {
        const scene = new Scene().add(mesh);
        camera.position.set(x + 0.8 * away, y + up * away, z + 0.6 * away);
        camera.lookAt(x, y, z);
        camera.updateMatrixWorld();
        shared.uEye.value = camera.position.toArray();
        mesh.visible = true;
        renderer.setClearColor(0, 0);
        renderer.render(scene, camera);
        gl.readPixels(0, 0, SIDE, SIDE, gl.RGBA, gl.UNSIGNED_BYTE, data);
        const out = { some: 0, red: 0, green: 0, blue: 0 };
        for (let i = 0; i < data.length; i += 4) if (data[i] + data[i + 1] + data[i + 2] > 60) { out.some++; out.red += data[i]; out.green += data[i + 1]; out.blue += data[i + 2]; }
        return out;
      }
      const seen = {};
      for (const [kind, x, z] of [['flamingo', 1000, 1350], ['heron', 1575, 1700], ['stork', -250, 2000]]) {
        const waders = makeWaders(), you = someone(x, z, { quiet: 1.5 });
        live(waders, you, NOON, 2);
        const group = nearest(waders, you, kind), n = Object.keys({ flamingo: 0, heron: 0, stork: 0 }).indexOf(kind), at = () => { const [one] = group.birds; return [one.x - you.x, one.y - 0.2, one.z - you.z]; };
        Object.assign(you, { x: group.birds[0].x + 3, z: group.birds[0].z });
        live(waders, you, NOON, 0.2);
        const near = look(waders.meshes[n], at(), 6);
        shared.uPsi.value = 0;
        const without = look(waders.meshes[n], at(), 6).some;
        shared.uPsi.value = 1;
        Object.assign(you, { x: group.birds[0].x + 45, z: group.birds[0].z });
        live(waders, you, NOON, 0.2);
        const [close, far] = waders.meshes[n].children.map(({ geometry }) => geometry.instanceCount), afar = look(waders.meshes[n], at(), 6).some; // the same, as it is drawn from afar
        seen[kind] = { near, without, close, far, afar };
      }

      // rings about something that falls into the brine, which is above the tide
      const rings = makeRings(), spot = nearest(flock, you, 'flamingo'), beside = someone(spot.x, spot.z);
      let wet_ = null;
      for (let n = 0; n < 400 && !wet_; n++) { const x = spot.x + 0.5 * (n % 20) - 5, z = spot.z + 0.5 * Math.floor(n / 20) - 5, deep = water.rests(x, z)[0] - land.survey(x, z)[0]; if (deep > 0.008) wet_ = { x, z, deep }; }
      Object.assign(beside, wet_);
      live(makeWaders(), beside, NOON, 0.1);
      rings.touch(beside.x, beside.z, now() - 0.9, 1);
      rings.step(beside, [], now());
      const level = water.rests(beside.x, beside.z)[0], [flat] = rings.mesh.children, ripples = look(flat, [0, level, 0], 6, 0.9).some;
      return { letters, danced: begins.size, many: group.birds.length, takes, salutes, warm, dark, wet: wet, shore, seen, ripples, deep: wet_?.deep, above: level - shared.uTide.value };
    });
    await page.close();
    return seen;
  })()]);

  const all = { flamingo, heron, stork }, each = (of) => Object.entries(all).every(([kind, one]) => of(one, kind)), tell = (of) => Object.entries(all).map(([kind, one]) => `${kind} ${of(one, kind)}`).join(', ');
  check('each lives where it belongs, and again when you come back', each(({ same, first }) => same && first.suits > 0.3), tell(({ first }) => `${first.many}, ${(100 * first.suits).toFixed(0)} %`));
  check('flamingos in the brine, a heron up to its shins, storks on dry ground', flamingo.first.many > 13 && flamingo.first.deep.every((deep) => deep > -0.05 && deep < 0.3) && heron.first.deep[0] > 0.02 && heron.first.deep[0] < 0.35 && stork.first.deep.every((deep) => deep < 0), tell(({ first }) => `${(100 * first.deep[0]).toFixed(0)} cm`));
  const runs = Object.values(all).flatMap(({ calm, walks, creeps, night }) => [calm, walks.did, creeps.did, night]), worst = (what) => Math.max(...runs.map((did) => did[what]));
  check('a foot on the ground stays where it is', worst('slides') < 0.01, `${worst('slides').toFixed(3)} m/s`);
  check('and no leg gets longer than it is', worst('legs') < 1.12, `${worst('legs').toFixed(2)} of its length, ${runs.find(({ legs }) => legs === worst('legs')).which}`);
  check('nobody jumps, and everything about them is a number', worst('jumps') < 23 && !worst('invalid'), `${worst('jumps').toFixed(1)} m/s at most`);
  check('they fly from whoever walks up to them', each(({ walks }) => walks.met > 5 && walks.met < 20), tell(({ walks }) => `at ${walks.met?.toFixed(0)} m`));
  check('and come down somewhere else, in the same land, and are calm again', each(({ walks }) => walks.gone > 25 && walks.away > 20 && walks.suits > 0.3 && walks.did.high > 4), tell(({ walks }) => `${walks.gone?.toFixed(0)} m away after ${walks.took?.toFixed(0)} s, ${walks.did.high.toFixed(0)} m high`));
  check('whoever keeps still gets much closer', each(({ walks, creeps }) => creeps.met === null || creeps.met < 0.62 * walks.met), tell(({ creeps }) => (creeps.met === null ? 'never flew' : `${creeps.met.toFixed(1)} m`)));
  const share = ({ modes }, what) => (modes[what] ?? 0) / Object.entries(modes).filter(([mode]) => mode.split(' ')[0] === what.split(' ')[0]).reduce((sum, [, s]) => sum + s, 0);
  check('they eat by day, and storks sleep by night', share(flamingo.calm, 'flamingo feeds') > 0.25 && share(heron.calm, 'heron feeds') > 0.25 && share(stork.calm, 'stork feeds') > 0.25 && share(stork.night, 'stork rests') > 0.4, `${[flamingo, heron, stork].map(({ calm }, n) => (100 * share(calm, `${Object.keys(all)[n]} feeds`)).toFixed(0)).join(', ')} %; asleep ${(100 * share(stork.night, 'stork rests')).toFixed(0)} %`);
  check('you hear them', each(({ walks }, kind) => walks.did.songs[kind === 'stork' ? 'wings' : kind] > 0), tell(({ walks }) => Object.keys(walks.did.songs).join('/')));
  check('a dance goes through the flock like a wave', others.danced > 0.7 * others.many && others.takes > 0.8 && others.takes < 6 && others.salutes > 0.6, `${others.danced} of ${others.many}, from the first to the last ${others.takes.toFixed(1)} s`);
  check('storks circle in the warm air over a meadow, by day, and not in the rain', others.warm.length === 4 && others.warm.every(([far, y]) => far < 130 && y > 25 && y < 90) && !others.dark.length && !others.wet.length && !others.shore.length, others.warm.map(([, y]) => `${y.toFixed(0)} m`).join(', '));
  check('there is something to tell of each, in letters that there are', others.letters && flamingo.named === 4);
  const { seen } = others;
  check('you see them, a flamingo pink, the others not', ['flamingo', 'heron', 'stork'].every((kind) => seen[kind].near.some > 900) && seen.flamingo.near.red > 1.12 * seen.flamingo.near.green && seen.heron.near.red < 1.1 * seen.heron.near.green, Object.entries(seen).map(([kind, { near }]) => `${kind} ${near.some}`).join(', '));
  check('from afar with fewer feathers, but as large', Object.values(seen).every(({ near, close, far, afar }) => close === 0 && far > 0 && Math.abs(afar / near.some - 1) < 0.45), Object.values(seen).map(({ near, afar }) => `${(100 * afar / near.some).toFixed(0)} %`).join(', '));
  check('and nothing without ψ', Object.values(seen).every(({ without }) => without === 0));
  check('rings run over the brine, too, which is above the tide', others.ripples > 250 && others.above > 0.02, `${(100 * others.deep).toFixed(0)} cm deep, ${(100 * others.above).toFixed(0)} cm above the tide, ${others.ripples} pixels`);
  const spent = Math.max(...Object.values(all).map(({ calm }) => calm.spent.sort((a, b) => a - b)[calm.frames >> 1])); // (of most frames: other tests run beside this one, and get in its way now and then)
  check('they cost little', spent < 2.5, `${spent.toFixed(2)} ms a frame`);
  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})();
