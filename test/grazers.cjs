// Roe deer and rabbits: whether each lives where it belongs, whether a foot that stands on the ground stays there and no leg gets longer than it is, whether they
// run from whoever comes too near, and come back, or let those come closer who keep still; the prints they leave; and what you see of them, and of their burrows.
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
      const { makeGrazers, TOLD } = await import('/src/grazers.js'), { FRAMES, LEG, ROW } = await import('/src/strides.js'), { hours } = await import('/src/hours.js'), { land, landWaves, shared } = await import('/src/world.js'), { weather } = await import('/src/weather.js');
      const DT = 1 / 30, NOON = 760, NIGHT = 60;
      let t = 1000;
      Object.assign(shared, { uFan: { value: [0, 2 * Math.PI, 0, 0] } });
      const someone = (x, z, more = {}) => ({ x, z, eye: land.survey(x, z)[0] + 1.68, pace: 0, quiet: 0, yaw: 0, ...more });
      const far = (one, you) => Math.hypot(one.x - you.x, one.z - you.z), out = (group) => group.beasts.filter(({ mode }) => mode !== 'inside');
      const nearest = (group, you) => Math.min(...out(group).map((one) => far(one, you)));
      /** Lets them live about somebody for so many seconds, and tells what went wrong. */
      function live(grazers, you, hour, seconds, act = () => {}) {
        const did = { slides: 0, legs: 0, ends: 0, jumps: 0, invalid: 0, crowds: 0, seconds: 0, modes: {}, songs: {}, prints: [], spent: [], frames: 0 }, last = new Map();
        let dog = null;
        for (let k = 0; k < seconds / DT; k++) {
          t += DT;
          hours.time = hour;
          if (k % 30 === 0) hours.step(0);
          dog = act(t, dog) ?? null;
          landWaves.observe(you.x, you.z, 0);
          shared.uEye.value = [0, you.eye, 0];
          const from = performance.now();
          grazers.step(you, [], dog, t, DT);
          did.spent.push(performance.now() - from);
          did.frames++;
          for (const { kind } of grazers.calls) did.songs[kind] = (did.songs[kind] ?? 0) + 1;
          for (const { x, z, way, side, size, deep, kind } of grazers.prints) { if (!did.prints.includes(kind)) did.prints.push(kind); if (![x, z, ...way, side, size, deep].every(Number.isFinite)) did.invalid++; }
          for (const group of grazers.groups) for (const one of group.beasts) {
            const was = last.get(one), mode = `${one.kind} ${one.mode}`, about = one.mode !== 'inside', { row, feet } = one.stride, frame = FRAMES[one.kind];
            did.modes[mode] = (did.modes[mode] ?? 0) + DT;
            if (was && about && was.about) {
              did.jumps = Math.max(did.jumps, Math.hypot(one.x - was.x, one.z - was.z) / DT);
              if (one.shown) feet.forEach(({ x, z, air }, n) => { if (!air && !was.feet[n][2]) did.slides = Math.max(did.slides, Math.hypot(x - was.feet[n][0], z - was.feet[n][1]) / DT); });
            }
            if (about && one.shown) for (let leg = 0; leg < 4; leg++) {
              const bones = leg > 1 ? frame.hind : frame.fore, at = (n) => row.slice(4 * (ROW.legs + leg * LEG + n), 4 * (ROW.legs + leg * LEG + n) + 3), long = (a, b) => Math.hypot(...a.map((v, m) => v - b[m])) / one.size;
              const whole = long(at(0), at(5)) / (bones[0] + bones[1] + bones[2]);
              if (whole > did.legs) Object.assign(did, { legs: whole, which: `${mode} at ${one.speed.toFixed(1)} m/s, leg ${leg}, pose ${one.pose}, ${feet[leg].air ? 'in the air' : 'down'}, turn ${one.turn.toFixed(1)}` });
              did.ends = Math.max(did.ends, Math.abs(long(at(4), at(5)) / bones[2] - 1));
            }
            if (about) { did.seconds += DT; if (group.beasts.some((other) => other.n > one.n && other.mode !== 'inside' && Math.hypot(other.x - one.x, other.z - one.z) < (one.kind === 'deer' ? 0.4 : 0.12))) did.crowds += DT; }
            if (![one.x, one.z, one.way, one.speed, one.turn, one.phase, ...one.ears, ...one.fall.slice(0, 4), ...one.floor, ...(one.shown ? row : [])].every(Number.isFinite)) did.invalid++;
            last.set(one, { x: one.x, z: one.z, about, feet: feet.map(({ x, z, air }) => [x, z, air]) });
          }
        }
        return did;
      }
      Object.assign(globalThis, { DT, NOON, NIGHT, TOLD, makeGrazers, land, shared, weather, hours, someone, nearest, out, far, live, now: () => t });
    });
    return page;
  }

  /** Who lives at a place, what they do there, and what becomes of them when somebody walks up to them, sits down near them, or comes with a dog. */
  async function visit(kind, x, z) {
    const page = await open();
    const seen = await page.evaluate(async ([kind, x, z]) => {
      const { shareOf } = await import('/src/isle.js'), LANDS = { deer: ['meadow', 'wood', 'heath'], rabbit: ['heath', 'dunes', 'meadow'] }[kind];
      const you = someone(x, z), grazers = makeGrazers(), again = makeGrazers(), whose = (all) => all.groups.find((group) => group.kind === kind);
      const suits = (group) => LANDS.reduce((sum, land) => sum + shareOf(land, group.x, group.z), 0);
      const place = (off, quiet = 0) => { const group = whose(grazers), [one] = out(group), dx = you.x - one.x, dz = you.z - one.z, by = Math.hypot(dx, dz) || 1; Object.assign(you, { x: one.x + dx / by * off, z: one.z + dz / by * off, pace: 0, quiet }); you.eye = land.survey(you.x, you.z)[0] + 1.68; };
      live(grazers, you, 500, 1.5);
      live(again, you, 500, 1.5);
      const group = whose(grazers), home = ({ home: at }) => `${at.x.toFixed(2)} ${at.z.toFixed(2)}`, same = home(group) === home(whose(again)), first = { suits: suits(group), many: group.beasts.length, holes: group.mouths.length, tide: Math.min(...group.beasts.map((one) => land.survey(one.x, one.z)[0])) };
      place(kind === 'deer' ? 60 : 24);
      const calm = live(grazers, you, 500, 60);
      /** Walks towards them until they run, and waits there for so long. */
      function walkUp(pace, waits) {
        const got = { looked: null, ran: null, gone: null }, was = [group.x, group.z];
        let when = null, home_ = null;
        got.did = live(grazers, you, 500, waits, (t) => {
          const all = out(group), near = nearest(group, you), [one] = [...all].sort((a, b) => far(a, you) - far(b, you)), runs = group.beasts.some(({ mode }) => mode === 'runs');
          if (got.looked === null && all.some(({ mode }) => mode === 'looks' || mode === 'rears')) got.looked = near;
          if (got.ran === null && runs) { got.ran = near; when = t; }
          if (when !== null && got.gone === null && !runs) { got.gone = t - when; got.away = near; got.inside = all.length === 0; got.suits = suits(group); got.off = Math.hypot(group.x - was[0], group.z - was[1]); home_ = t; }
          if (home_ !== null && all.length && got.back === undefined && kind === 'rabbit') got.back = t - home_;
          if (when !== null || !one) { you.pace = 0; return null; }
          const dx = one.x - you.x, dz = one.z - you.z, off = Math.hypot(dx, dz);
          you.pace = pace; you.x += dx / off * pace * DT; you.z += dz / off * pace * DT; you.eye = land.survey(you.x, you.z)[0] + 1.68;
          return null;
        });
        return got;
      }
      place(kind === 'deer' ? 52 : 23);
      const walks = walkUp(1.5, kind === 'deer' ? 60 : 45);

      // somebody who sits down there, and does not move: they come out again, and nearer
      let close = Infinity, sits = null, since = now();
      const comes = (t) => { if (t > since + 25) close = Math.min(close, ...out(group).filter(({ mode }) => mode !== 'runs').map((one) => far(one, you))); };
      if (kind === 'rabbit') { const [{ x, z }] = group.mouths; Object.assign(you, { x: x + 7, z, eye: land.survey(x + 7, z)[0] + 1.68, pace: 0, quiet: 1 }); } else place(24, 1);
      sits = live(grazers, you, 500, 110, comes);

      // and a dog
      if (!out(group).length) live(grazers, Object.assign(you, { x: you.x + 25 }), 500, 60);
      place(kind === 'deer' ? 60 : 26, 1);
      let caught = Infinity, fled = false;
      const chased = live(grazers, you, 500, 12, (t, dog) => {
        const [one] = out(group).sort((a, b) => (dog ? far(a, dog) - far(b, dog) : 0));
        fled ||= group.beasts.some(({ mode }) => mode === 'runs');
        if (!one) return dog;
        const it = dog ?? { x: one.x + 22, z: one.z, speed: 5 }, dx = one.x - it.x, dz = one.z - it.z, off = Math.hypot(dx, dz) || 1;
        caught = Math.min(caught, off);
        return { x: it.x + dx / off * 5 * DT, z: it.z + dz / off * 5 * DT, speed: 5 };
      });
      return { same, first, calm, walks, sits, close, chased, caught, fled };
    }, [kind, x, z]);
    await page.close();
    return seen;
  }

  const [deer, rabbit, others] = await Promise.all([visit('deer', -50, 2150), visit('rabbit', -875, 1475), (async () => {
    const page = await open();
    const seen = await page.evaluate(async () => {
      const { PerspectiveCamera, Scene, WebGLRenderer } = await import('three'), { makeHides } = await import('/src/hides.js'), { makeStride } = await import('/src/strides.js'), { GLYPHS } = await import('/src/spectra.js'), { sights } = await import('/src/sights.js');
      const SIDE = 300, FOV = 0.4;
      shared.uPixel = { value: 2 * Math.tan(FOV / 2) / SIDE };
      const spelled = (texts) => texts.every((text) => [...text].every((letter) => ' ~'.includes(letter) || GLYPHS[letter]));
      const renderer = new WebGLRenderer({ preserveDrawingBuffer: true }), camera = new PerspectiveCamera(FOV * 180 / Math.PI, 1, 0.05, 300), data = new Uint8Array(4 * SIDE * SIDE), gl = renderer.getContext();
      renderer.setSize(SIDE, SIDE, false);
      function look(mesh, [x, y, z], [dx, dy, dz]) {
        const scene = new Scene().add(mesh);
        camera.position.set(x + dx, y + dy, z + dz);
        camera.lookAt(x, y, z);
        camera.updateMatrixWorld();
        shared.uEye.value = camera.position.toArray();
        mesh.visible = true;
        renderer.setClearColor(0, 0);
        renderer.render(scene, camera);
        gl.readPixels(0, 0, SIDE, SIDE, gl.RGBA, gl.UNSIGNED_BYTE, data);
        const seen = { some: 0, red: 0, green: 0, blue: 0, white: 0, bright: 0, fiery: 0 };
        for (let i = 0; i < data.length; i += 4) {
          const [r, g, b] = data.subarray(i, i + 3);
          if (r + g + b > 60) { seen.some++; seen.red += r; seen.green += g; seen.blue += b; }
          if (Math.min(r, g, b) > 150) seen.white++;
          if (r > 200) { seen.bright++; seen.glow = [r, g, b].map((v, n) => v + (seen.glow?.[n] ?? 0)); if (r > 1.3 * g) seen.fiery++; }
        }
        return seen;
      }
      // each by itself, on level ground, as it stands there
      function pose(kind, more = {}, { away = 3, hour = NOON, lamp = 0, from = [0.9, 0.12, 0.42], psi = 1, up = kind === 'deer' ? 0.6 : 0.12 } = {}) {
        hours.time = hour;
        hours.step(0);
        landWaves.observe(-50, 2150, 0);
        const hides = makeHides(kind, 1), stride = makeStride(kind, () => 0), n = away < (kind === 'deer' ? 24 : 11) ? 0 : 1;
        const one = { x: 0, z: 0, way: 0, speed: 0, turn: 0, phase: 0, size: 1, pose: 'looks', rate: 9, yaw: 0, nods: 0, reaches: false, leap: 1, head: 1 };
        for (let k = 0; k < 60; k++) stride.step(one, { x: 0, z: 0 }, 1 / 30, 1 + k / 30);
        hides.clear();
        hides.put(stride.row, { away, sun: 1, ...more });
        hides.done();
        const eye = from.map((v) => away * v);
        Object.assign(shared.uTorch, { value: [eye[0], up + eye[1] - 0.2, eye[2], lamp] });
        const long = Math.hypot(...eye);
        Object.assign(shared.uTorchWay, { value: eye.map((v) => -v / long) });
        shared.uPsi.value = psi;
        const seen = look(hides.meshes[n], [0, up, 0], eye);
        shared.uPsi.value = 1;
        shared.uTorch.value = [0, 0, 0, 0];
        return seen;
      }
      const { landWaves } = await import('/src/world.js'), kinds = ['deer', 'rabbit'], of = (act) => Object.fromEntries(kinds.map((kind) => [kind, act(kind)]));
      const near = of((kind) => pose(kind, {}, { away: kind === 'deer' ? 6 : 1.6 })), without = of((kind) => pose(kind, {}, { away: kind === 'deer' ? 6 : 1.6, psi: 0 }).some);
      const edge = of((kind) => { const at = kind === 'deer' ? 24 : 11; return [pose(kind, {}, { away: at - 0.01 }).some, pose(kind, {}, { away: at + 0.01 }).some]; });
      const ahead = [0.98, 0.05, 0.12], shines = of((kind) => { const away = kind === 'deer' ? 5 : 2.4, up = kind === 'deer' ? 0.95 : 0.2; return [0, 1].map((lamp) => pose(kind, {}, { away, up, hour: NIGHT, lamp, from: ahead })); });
      const behind = [-0.95, 0.1, 0.25], flag = [0, 1].map((flare) => pose('deer', { flare }, { from: behind, up: 0.7 }).white), horned = [0, 1].map((horns) => pose('deer', { horns }, { up: 1.1, away: 3 }).some), spotted = [0, 1].map((spots) => pose('deer', { spots }, { away: 3 }).white);

      // a warren
      hours.time = NOON;
      const you = someone(775, 225), grazers = makeGrazers();
      live(grazers, you, NOON, 1);
      const group = grazers.groups.find(({ kind }) => kind === 'rabbit'), [hole] = group.mouths, burrows = grazers.meshes.at(-1);
      Object.assign(you, { x: hole.x, z: hole.z, eye: hole.h + 1.68 });
      live(grazers, you, NOON, 0.2);
      const dug = look(burrows, [0, hole.h + 0.15, 0], [-3 * Math.cos(hole.way), 1.2, -3 * Math.sin(hole.way)]).some, casts = grazers.shaded;
      shared.uPsi.value = 0;
      const nothing = look(burrows, [0, hole.h + 0.15, 0], [-3 * Math.cos(hole.way), 1.2, -3 * Math.sin(hole.way)]);
      shared.uPsi.value = 1;
      const inside = casts.box.containsPoint({ x: 0, y: hole.h + 0.2, z: 0 }), doors = grazers.doors.length;

      // in the rain they stay at home
      live(grazers, you, NOON, 20, () => { weather.rain = 1; });
      const wet = out(group).length;
      weather.rain = 0;

      // what a postcard says of them
      const eye = land.at(0, 0)[0] + 1.68;
      camera.fov = 60;
      camera.position.set(0, eye, 0);
      camera.lookAt(5, land.at(5, 0)[0] + 0.5, 0);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      const beast = (kind, mode, dz = 0, more = {}) => ({ kind, mode, dx: 5, y: land.at(5, dz)[0] + (kind === 'deer' ? 0.5 : 0.1), dz, away: Math.hypot(5, dz), size: 1, horns: 0, spots: 0, ...more });
      const card = (some, doors = []) => { const { line, more } = sights({ camera, you, above: false, still: false, holds: null, finds: false, places: [], marks: [], seals: [], dog: null, gulls: [], flock: [], crabs: null, pools: { homes: [], folk: [] }, castles: [], played: null, kites: [], lights: false, grazers: some, doors }); return [line, more].join(' / '); };
      const cards = {
        doe: card([beast('deer', 'looks')]), buck: card([beast('deer', 'grazes', 0, { horns: 1 })]), fawn: card([beast('deer', 'stands', 0, { spots: 1, size: 0.64 })]), family: card([beast('deer', 'grazes'), beast('deer', 'grazes', 1)]), gone: card([beast('deer', 'runs'), beast('deer', 'runs', 1)]),
        plays: card([beast('deer', 'stands'), beast('deer', 'plays', 1, { spots: 1, size: 0.64 })]), rests: card([beast('deer', 'lies')]), rabbit: card([beast('rabbit', 'grazes')]), rabbits: card([beast('rabbit', 'grazes'), beast('rabbit', 'looks', 0.4)]), late: card([beast('rabbit', 'runs')]),
        peeks: card([beast('rabbit', 'peeks')]), rears: card([beast('rabbit', 'rears')]), washes: card([beast('rabbit', 'washes')]), burrow: card([], [{ dx: 5, y: land.at(5, 0)[0] + 0.15, dz: 0 }]),
      };
      return { near, without, edge, shines, flag, horned, spotted, dug, nothing, inside, still: casts.still, away: casts.away, doors, wet, cards, letters: spelled([...Object.values(TOLD), ...Object.values(cards)]), told: Object.keys(TOLD) };
    });
    await page.close();
    return seen;
  })()]);

  const all = { deer, rabbit }, each = (of) => Object.entries(all).every(([kind, one]) => of(one, kind)), tell = (of) => Object.entries(all).map(([kind, one]) => `${kind} ${of(one, kind)}`).join(', '), meters = (v) => (Number.isFinite(v) ? `${v.toFixed(1)} m` : 'never');
  check('each lives where it belongs, and again when you come back', each(({ same, first }) => same && first.suits > 0.6 && first.tide > 0.2), tell(({ first }) => `${first.many}, ${(100 * first.suits).toFixed(0)} %`));
  check('rabbits have dug', rabbit.first.holes > 1 && deer.first.holes === 0, `${rabbit.first.holes} holes`);
  const runs = Object.values(all).flatMap(({ calm, walks, sits, chased }) => [calm, walks.did, sits, chased]), worst = (what) => Math.max(...runs.map((did) => did[what]));
  check('a foot on the ground stays where it is', worst('slides') < 0.01, `${worst('slides').toFixed(3)} m/s`);
  check('and no leg gets much longer than it is, not even in a leap', worst('legs') < 1.1 && worst('ends') < 0.15, `${(100 * worst('legs')).toFixed(0)} % of its length: ${runs.find(({ legs }) => legs === worst('legs')).which}`);
  check('nobody jumps, and everything about them is a number', worst('jumps') < 12 && !worst('invalid'), `${worst('jumps').toFixed(1)} m/s at most`);
  const crowded = Math.max(...runs.map(({ crowds, seconds }) => crowds / Math.max(1, seconds)));
  check('nobody stands in another', crowded < 0.01, `${(100 * crowded).toFixed(1)} % of the time`);
  const share = ({ modes }, what) => (modes[what] ?? 0) / Object.entries(modes).filter(([mode]) => mode.split(' ')[0] === what.split(' ')[0]).reduce((sum, [, s]) => sum + s, 0);
  check('they graze when nobody is near', share(deer.calm, 'deer grazes') > 0.25 && share(rabbit.calm, 'rabbit grazes') > 0.2, `${(100 * share(deer.calm, 'deer grazes')).toFixed(0)} %, ${(100 * share(rabbit.calm, 'rabbit grazes')).toFixed(0)} %`);
  check('they look up before they run', each(({ walks }) => walks.looked > walks.ran && walks.ran > 6), tell(({ walks }) => `at ${meters(walks.looked)} and at ${meters(walks.ran)}`));
  check('deer stop where they feel safe, in a land they like', deer.walks.off > 40 && deer.walks.away > 35 && deer.walks.suits > 0.5, `${meters(deer.walks.off)} away after ${deer.walks.gone?.toFixed(0)} s`);
  check('rabbits are gone, all of them, and come out again', rabbit.walks.inside && rabbit.walks.gone < 9 && rabbit.walks.back > 5, `within ${rabbit.walks.gone?.toFixed(1)} s, for ${rabbit.walks.back?.toFixed(0)} s`);
  check('whoever keeps still sees them from closer', each(({ close, walks }) => close < 0.85 * walks.ran), tell(({ close }) => meters(close)));
  check('a dog gets none of them', each(({ fled, caught }) => fled && caught > 0.3), tell(({ caught }) => `at ${meters(caught)}`));
  check('you hear them', deer.walks.did.songs.roe > 0 && deer.walks.did.songs.hooves > 0 && rabbit.walks.did.songs.thump > 0, tell(({ walks }) => Object.keys(walks.did.songs).join('/')));
  const [slots, toes] = [deer, rabbit].map(({ walks, sits, chased }) => new Set([walks.did, sits, chased].flatMap(({ prints }) => prints)));
  check('each leaves its own prints', slots.size === 1 && toes.size === 1 && [...slots][0] !== [...toes][0]);
  const { near, without, edge, shines, flag, horned, spotted, cards } = others;
  check('you see them, a deer red, a rabbit grey', near.deer.some > 1500 && near.rabbit.some > 1500 && near.deer.red > 1.35 * near.deer.green && near.rabbit.red < 1.3 * near.rabbit.green, `${near.deer.some} and ${near.rabbit.some} pixels`);
  check('and nothing without ψ', !without.deer && !without.rabbit && !(others.nothing.some > 0));
  check('from afar with fewer points, but as large', Object.values(edge).every(([a, b]) => a > 60 && Math.abs(b / a - 1) < 0.12), Object.values(edge).map(([a, b]) => `${(100 * b / a).toFixed(0)} %`).join(', '));
  check('their eyes send the light of your lamp back, those of rabbits red', Object.values(shines).every(([dark, lit]) => dark.bright === 0 && lit.bright > 8) && shines.rabbit[1].fiery > 0.5 * shines.rabbit[1].bright && shines.deer[1].fiery < 0.2 * shines.deer[1].bright, Object.values(shines).map(([, { bright, glow = [] }]) => `${bright} pixels of ${glow.map((v) => (v / bright).toFixed(0)).join('/')}`).join('; '));
  check('a deer that is alarmed shows more white, a buck has antlers, a fawn spots', flag[1] > 1.3 * flag[0] && flag[0] > 50 && horned[1] > horned[0] + 40 && spotted[1] > spotted[0], `${flag.join(' and ')}, ${horned.join(' and ')}, ${spotted.join(' and ')} pixels`);
  check('there is a hole in the ground where they live, and it throws a shadow', others.dug > 3000 && others.inside && others.away < 1 && others.doors > 1, `${others.dug} pixels, ${others.doors} holes`);
  check('they stay at home in the rain', others.wet === 0, `${others.wet} outside`);
  const said = Object.values(cards), names = Object.fromEntries(Object.entries(cards).map(([what, line]) => [what, line.split(' / ')[0]]));
  check('a postcard tells who that is and what they do', new Set(said).size === said.length && /roe deer/.test(names.doe) && /roebuck/.test(names.buck) && /fawn/.test(names.fawn) && /fawn/.test(names.plays) && /rabbits/.test(names.rabbits) && /burrow/.test(names.burrow), Object.values(names).join(', '));
  check('in letters that there are', others.letters && others.told.join() === 'deer,rabbit');
  const spent = Math.max(...Object.values(all).map(({ calm }) => calm.spent.sort((a, b) => a - b)[calm.frames >> 1])); // (of most frames: other tests run beside this one, and get in its way now and then)
  check('they cost little', spent < 2, `${spent.toFixed(2)} ms a frame`);
  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})();
