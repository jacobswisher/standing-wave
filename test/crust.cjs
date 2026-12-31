// What comes up in a crust of sand: whether that comes off where you rub and nowhere else, what you are told before and after,
// what else may lie in the same hole, and whether a finger, a mouse and a stick are understood.
const { chromium } = require('playwright');

let failed = 0;
const check = (name, ok, detail = '') => {
  failed += !ok;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail && ` (${detail})`}`);
};

/** A page with the modules and without the app. */
async function bare(browser, url, view) {
  const page = await browser.newPage({ viewport: view });
  page.on('pageerror', (e) => check('no errors', false, e.message));
  page.on('console', (message) => { if (message.type() === 'error') check('no errors', false, message.text().slice(0, 300)); });
  await page.route('**/src/{main,hud}.js', (route) => route.fulfill({ contentType: 'text/javascript', body: 'export const hud = { start() {} };' }));
  await page.goto(url);
  return page;
}

/** Digging and rubbing, without a picture. */
async function hands(browser, url) {
  const page = await bare(browser, url, { width: 390, height: 700 }), names = ['three', ...['dig', 'crust', 'metal', 'moves', 'walker', 'hours', 'buried', 'ground', 'spectra'].map((name) => `/src/${name}.js`)];
  const seen = await page.evaluate(async (names) => {
    const [{ PerspectiveCamera, Scene, Vector3 }, { makeDigging }, { ENOUGH, makeCrust }, { cast }, { handSize, inHand }, { makeWalker }, { hours }, { around, pouch, TRASH }, { makeGround }, { GLYPHS }] =
      await Promise.all(names.map((path) => import(path)));
    makeGround();
    const said = [], heard = [], sound = new Proxy({}, { get: (_, name) => (...what) => { heard.push([name, ...what]); } });
    const hud = { touch: true, rubs: null, say: ({ name = '', text = '' }, seconds) => { said.push([[name, text], seconds]); }, hush() { said.push([[], 0]); }, point() {} };
    const camera = new PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 900), digging = makeDigging(camera, hud, () => sound), empty = camera.children.length;
    const { you, step } = makeWalker({ x: -16, z: 340, yaw: 0 }), DT = 1 / 30, [grains] = camera.children;
    new Scene().add(camera);
    hours.time = 1000;
    hours.step(0, false);
    let t = 1000;
    function live(seconds, { ahead = 0, nib = [] } = {}) {
      const path = [...nib];
      for (const end = t + seconds - 1e-6; t < end; t += DT) {
        const wish = { turn: 0, tilt: 0, ahead, aside: 0, nib: path.splice(0, 1) };
        digging.step(you, wish, DT);
        if (digging.still) wish.ahead = 0;
        step(wish, DT, t, hours.tide, [], () => -Infinity);
        camera.position.set(-you.lean * Math.sin(you.yaw), you.eye - you.kneel, -you.lean * Math.cos(you.yaw));
        camera.rotation.set(you.pitch, you.yaw, 0, 'YXZ');
        camera.updateMatrixWorld();
      }
    }
    const held = () => camera.children[empty], words = () => said.findLast(([lines]) => lines.length)?.[0] ?? [];
    /** Digs until something comes up. */
    function dig({ x, z }) {
      Object.assign(you, { x, z: z + 1.9, vx: 0, vz: 0, yaw: 0, pitch: -0.5 });
      said.length = heard.length = 0;
      for (let n = 0; n < 6 && !held(); n++) { digging.press(you, { x, z }); live(2.4); }
      live(1.5);
      return held();
    }
    /** From here to there on the thing, in its own size, so many times a second. */
    const stroke = (from, to, often = 4) => {
      const { x, y, r } = hud.rubs, own = r / 1.25, many = Math.round(1 / often / DT);
      const nib = Array.from({ length: many + 1 }, (_, n) => ({ x: (x + own * (from[0] + (to[0] - from[0]) * n / many)) * 2 / innerWidth - 1, y: 1 - (y - own * (from[1] + (to[1] - from[1]) * n / many)) * 2 / innerHeight, down: true }));
      live(1 / often + DT, { nib });
      live(DT, { nib: [{ down: false }] });
    };
    const all = around({ x: -16, z: 340 }, 260), lone = (test) => all.find((thing) => thing.deep < 0.2 && test(thing) && around(thing, 0.7).length === 1), out = {};

    // a coin, alone
    const coin = lone(({ name }) => name === 'coin');
    let mesh = dig(coin);
    live(1.7);
    const crust = () => mesh.geometry.attributes.crust.array, kept = () => pouch.kept.length;
    out.first = { words: words(), kept: kept(), rubs: Boolean(hud.rubs), asks: [hud.rubs.asks], dull: heard.find(([name]) => name === 'find')[2], whole: Math.min(...crust()) };
    stroke([1.6, -0.9], [1.6, 0.9]);
    stroke([-0.9, 1.7], [0.9, 1.7]);
    out.beside = Math.min(...crust());
    live(1.8);
    out.first.asks.push(hud.rubs.asks);
    const turned = mesh.rotation.y;
    stroke([-1, 0], [1, 0]);
    stroke([1, 0], [-1, 0]);
    out.first.asks.push(hud.rubs.asks);
    // how much is left of what you see, by how far it is from there
    const at = new Vector3(), way = new Vector3(), { position, normal } = mesh.geometry.attributes, size = mesh.reach * mesh.scale.x, left = { on: [], off: [] };
    for (let n = 0; n < position.count; n++) {
      way.fromBufferAttribute(normal, n).applyEuler(mesh.rotation);
      at.fromBufferAttribute(position, n).applyEuler(mesh.rotation).multiplyScalar(mesh.scale.x);
      if (way.z < 0.7) continue;
      const off = Math.abs(at.y) / size;
      if (off < 0.08) left.on.push(crust()[n]); else if (off > 0.4) left.off.push(crust()[n]);
    }
    const mean = (some) => some.reduce((sum, v) => sum + v, 0) / some.length;
    out.stroke = { on: mean(left.on), off: mean(left.off), grains: grains.visible, still: Math.abs(mesh.rotation.y - turned) < 0.2, sounds: Math.max(...heard.filter(([name]) => name === 'rub').map(([, speed]) => speed)) };
    let begun = t, strokes = 1;
    for (; hud.rubs && strokes < 40; strokes++) stroke([strokes % 2 ? 1 : -1, 0.75 * Math.sin(1.9 * strokes)], [strokes % 2 ? -1 : 1, 0.75 * Math.sin(1.9 * strokes + 0.6)]);
    live(1);
    out.named = { words: words(), kept: pouch.kept.at(-1)?.[0], took: t - begun - 1, strokes, left: Math.max(...crust()), rings: heard.some(([name, thing]) => name === 'bare' && thing.name === 'coin') };
    digging.press(you, coin);
    live(1.2);
    out.gone = { hand: camera.children.length === empty, open: digging.open, busy: digging.busy };

    // whoever digs on before the coil is back from beside them digs in the same hole
    const deeper = all.find((thing) => thing.deep > 0.2 && thing.deep < 0.3 && around(thing, 1.2).length === 1);
    Object.assign(you, { x: deeper.x, z: deeper.z + 1.9, vx: 0, vz: 0, yaw: 0.05, pitch: -0.5 });
    live(3);
    for (let n = 0; n < 5 && !held(); n++) {
      digging.press(you, { x: deeper.x + (n ? 0.6 : 0), z: deeper.z });
      for (live(0.2); digging.busy && !held();) live(DT);
      live(0.1);
    }
    out.hasty = [Boolean(held()), digging.step(you, { nib: [] }, 0).filter((_, n) => n % 2 === 0).filter(([x, z, deep]) => Math.hypot(x - deeper.x, z - deeper.z) < 1 && deep < -0.02).length];
    for (let n = 0; n < 2; n++) { live(1.8); digging.press(you, deeper); live(1); }

    // whoever is in a hurry knocks it off, or walks on
    const heavy = lone(({ name }) => name === 'lead ball');
    dig(heavy);
    out.heavy = [words()[0]];
    digging.press(you, heavy);
    live(0.6);
    out.heavy.push(words()[0], camera.children.length > empty);
    digging.press(you, heavy);
    live(1.2);
    const watch = lone(({ name }) => name === 'pocket watch');
    dig(watch);
    out.watch = [words()[0]];
    live(2.5, { ahead: 1 });
    out.watch.push(words()[0], said.at(-1)[1], camera.children.length === empty, you.z < watch.z + 1.7);

    // gold does not rust, and nothing clings to it
    const gold = lone(({ name }) => name === 'gold ring');
    dig(gold);
    out.gold = [words()[0], Boolean(held().geometry.attributes.crust)];
    digging.press(you, gold);
    live(1.2);

    // coins from one pocket: the hole stays open for the next
    const COIN = /^(nickel )?coin$/, [one, two] = all.filter(({ name, deep }) => COIN.test(name) && deep < 0.25).map((thing) => [thing, all.find((other) => other !== thing && COIN.test(other.name) && Math.hypot(other.x - thing.x, other.z - thing.z) < 0.1)]).find(([, other]) => other);
    const middle = { x: (one.x + two.x) / 2, z: (one.z + two.z) / 2 };
    out.pocket = [];
    for (let n = 0; n < 2; n++) {
      dig(middle);
      digging.press(you, middle);
      live(0.7);
      out.pocket.push(words()[0]);
      digging.press(you, middle);
      live(1.2);
      out.pocket.push(digging.open);
    }

    // and iron that lay on something good
    const [good, iron] = all.filter(({ kind, deep, name }) => kind !== TRASH && deep < 0.25 && !COIN.test(name)).map((thing) => [thing, all.find((other) => other.id < 0 && other.key.split(',', 2).join() === thing.key.split(',', 2).join() && other !== thing && other.deep < thing.deep)]).find(([, other]) => other);
    out.iron = [iron.name, good.name];
    for (let n = 0; n < 2; n++) {
      dig(good);
      if (hud.rubs) { digging.press(you, good); live(0.7); }
      out.iron.push(words()[0]);
      digging.press(you, good);
      live(1.2);
      if (!n) out.iron.push(digging.open);
    }

    // how long it takes to rub each thing bare, at four strokes a second all over it
    const pace = [], alone = makeCrust(camera, hud);
    for (const name of new Set(all.filter(({ lump }) => lump).map((some) => some.name))) {
      const thing = cast(name, true);
      thing.position.set(...inHand);
      thing.scale.setScalar(handSize(thing));
      camera.add(thing);
      alone.cover(thing);
      alone.rub([], DT);
      const { x, y, r } = hud.rubs, own = r / 1.25;
      let s = 0;
      for (; alone.bare < ENOUGH && s < 12; s += DT) alone.rub([{ x: (x + own * Math.sin(4 * Math.PI * s)) * 2 / innerWidth - 1, y: 1 - (y + 0.8 * own * Math.sin(2.7 * s)) * 2 / innerHeight }], DT);
      alone.fall();
      for (let n = 0; n < 60; n++) alone.step(DT);
      camera.remove(thing);
      pace.push([name, s]);
    }
    pace.sort(([, a], [, b]) => a - b);
    out.pace = [pace[0], pace[pace.length >> 1], pace.at(-1), pace.length];
    out.strange = [...new Set(said.flatMap(([lines]) => lines).join(''))].filter((letter) => letter !== ' ' && !GLYPHS[letter]).join(' ');
    return out;
  }, names);
  const { first, beside, stroke, named, gone, hasty, heavy, watch, gold, pocket, iron, pace } = seen;
  check('a coin comes up in a crust: you are told that it is round, and no more', first.words.join() === 'something round,' && !first.kept && first.rubs && first.dull && first.whole === 1, first.words.filter(Boolean).join(', '));
  check('and if you do not know what to do, a ring shows you', first.asks.join() === 'true,true,false', first.asks.join());
  check('a finger beside it does nothing', beside === 1);
  check('where you rub, the crust comes off, and nowhere else', stroke.on < 0.1 && stroke.off > 0.98, `${(100 * stroke.on).toFixed(0)} % is left there, ${(100 * stroke.off).toFixed(0)} % elsewhere`);
  check('it falls in grains, you hear it, and the thing keeps still', stroke.grains && stroke.sounds > 2 && stroke.still);
  check('then the rest falls, and you see what you have', named.words[0] === 'coin' && named.kept === 'coin' && named.left === 0 && named.rings, `${named.strokes} strokes, ${named.words.filter(Boolean).join(', ')}`);
  check('you put it away, and the hole is filled in', gone.hand && !gone.open && !gone.busy);
  check('whoever does not wait for the coil digs on in the same hole', hasty[0] && hasty[1] === 1, `${hasty[1]}`);
  check('a press knocks it off at once', heavy[0].startsWith('something') && heavy[1] === 'lead ball' && heavy[2], heavy.slice(0, 2).join(' → '));
  check('and whoever just walks on can still read what it was', watch[0].startsWith('something') && watch[1] === 'pocket watch' && watch[2] >= 3 && watch[3] && watch[4], watch.slice(0, 2).join(' → '));
  check('nothing clings to gold', gold[0] === 'gold ring' && !gold[1]);
  check('where one coin was, the hole stays open for the next from the same pocket', /coin$/.test(pocket[0]) && pocket[1] && /coin$/.test(pocket[2]), pocket.join());
  check('so it does if iron lay on something good', iron[2] === iron[0] && iron[3] && iron[4] === iron[1], iron.join());
  check('each is bare after a few seconds', pace[0][1] > 0.6 && pace[2][1] < 6, `${pace[3]} things, ${pace.slice(0, 3).map(([name, s]) => `${name} ${s.toFixed(1)} s`).join(', ')}`);
  check('there is a letter for all that is said', !seen.strange, seen.strange);
  await page.close();
}

/** What a crust looks like, and that nothing is left of it. */
async function picture(browser, url) {
  const page = await bare(browser, url, { width: 200, height: 200 }), names = ['three', ...['crust', 'metal', 'moves', 'hours', 'ground', 'world', 'psi'].map((name) => `/src/${name}.js`)];
  const seen = await page.evaluate(async (names) => {
    const [{ LinearSRGBColorSpace, PerspectiveCamera, Scene, WebGLRenderer }, { makeCrust }, { cast }, { handSize, inHand }, { hours }, { makeGround }, { shared }, { vacuum }] = await Promise.all(names.map((path) => import(path)));
    makeGround();
    const renderer = new WebGLRenderer(), camera = new PerspectiveCamera(60, 1, 0.05, 900), scene = new Scene().add(camera), gl = renderer.getContext(), SIZE = 200;
    renderer.outputColorSpace = LinearSRGBColorSpace;
    renderer.setSize(SIZE, SIZE, false);
    shared.uScreen.value = [SIZE, SIZE];
    hours.time = 760;
    hours.step(0, false);
    camera.position.y = 2.6;
    camera.updateMatrixWorld();
    const crust = makeCrust(camera, { point() {} }), things = ['teaspoon', 'coin'].map((name) => {
      const mesh = cast(name, true);
      mesh.position.set(...inHand);
      mesh.scale.setScalar(handSize(mesh));
      return mesh;
    });
    function look(mesh) {
      vacuum.amplitude = shared.uPsi.value = 1;
      camera.add(mesh);
      renderer.render(scene, camera);
      const px = new Uint8Array(4 * SIZE * SIZE);
      gl.readPixels(0, 0, SIZE, SIZE, gl.RGBA, gl.UNSIGNED_BYTE, px);
      camera.remove(mesh);
      return px;
    }
    const mean = (px) => { let n = 0; const sum = [0, 0, 0]; for (let i = 0; i < px.length; i += 4) if (px[i] + px[i + 1] + px[i + 2] > 6) { n++; for (let k = 0; k < 3; k++) sum[k] += px[i + k]; } return [n, ...sum.map((v) => v / n)]; };
    return things.map((mesh) => {
      const clean = look(mesh);
      crust.cover(mesh);
      crust.rub([], 1 / 30);
      const caked = look(mesh);
      crust.fall();
      for (let n = 0; n < 80; n++) crust.step(1 / 30);
      const again = look(mesh);
      return { clean: mean(clean), caked: mean(caked), off: again.reduce((most, v, i) => Math.max(most, Math.abs(v - clean[i])), 0) };
    });
  }, names);
  const sandy = ([, r, g, b]) => r > 1.12 * g && g > 1.1 * b, told = seen.map(({ caked, clean }) => [caked, clean].map(([n, ...rgb]) => `${n} px ${rgb.map((v) => v.toFixed(0)).join('/')}`).join(' over ')).join(', ');
  check('in its crust everything has the colour of sand, and is a little larger', seen.every(({ caked, clean }) => sandy(caked) && caked[0] > 1.02 * clean[0]) && !sandy(seen[0].clean), told);
  check('once bare, a thing looks as if there had never been any', seen.every(({ off }) => off < 2), seen.map(({ off }) => off).join(', '));
  await page.close();
}

/** Who rubs, and who looks about or walks. */
async function fingers(browser, url) {
  const page = await bare(browser, url, { width: 400, height: 800 });
  const seen = await page.evaluate(async () => {
    const { makeInput } = await import('/src/input.js');
    let locked = null, pad = null;
    Object.defineProperty(document, 'pointerLockElement', { get: () => locked });
    navigator.getGamepads = () => [pad];
    const hud = { touch: true, rubs: null, writes: false, onSun: () => false, onSeat: () => false, onPouch: () => false, onKite: () => false, onWhistle: () => false, onCard: () => false, onChart: () => false, onNotes: () => false, point() {}, hold() {}, say() {}, greet() {} }, read = makeInput(hud, () => {});
    const send = (type, x, y, id = 1, pointerType = 'touch', more = {}) => dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType, clientX: x, clientY: y, bubbles: true, ...more }));
    const look = () => { const { nib, turn, tilt, ahead, aside, dig } = read(1 / 30); return { went: (nib ?? []).filter(({ x, dx }) => x !== undefined || dx !== undefined).length, turn: Math.abs(turn) + Math.abs(tilt), walks: Math.abs(ahead) + Math.abs(aside), digs: Boolean(dig) }; };
    const drag = (x, y, ...more) => { send('pointerdown', x, y, ...more); for (let n = 1; n <= 5; n++) send('pointermove', x + 6 * n, y + 4 * n, ...more); const seen = look(); send('pointerup', x + 30, y + 20, ...more); look(); return seen; };
    const tap = (x, y) => { send('pointerdown', x, y); send('pointerup', x + 1, y); return look(); };
    tap(300, 700);               // the first tap only starts the walk
    const out = { before: drag(200, 400) };
    hud.rubs = { x: 200, y: 400, r: 120 };
    Object.assign(out, { on: drag(180, 380), left: drag(40, 700), right: drag(360, 700), tap: tap(210, 390) });
    send('pointermove', 210, 390, 9, 'mouse');
    send('pointermove', 230, 390, 9, 'mouse');
    out.mouse = look();
    send('pointermove', 20, 700, 9, 'mouse');
    out.away = look();
    locked = document.body;
    const swing = () => { for (let n = 0; n < 5; n++) dispatchEvent(new MouseEvent('mousemove', { movementX: 12, movementY: 3 })); return look(); };
    out.locked = swing();
    hud.rubs = null;             // the crust has fallen, and your hand swings on
    out.after = swing();
    for (let n = 0; n < 24; n++) look();
    out.later = swing();
    locked = null;
    pad = { mapping: 'standard', axes: [0, 0, 1, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false })) };
    out.stick = look();
    hud.rubs = { x: 200, y: 400, r: 120 };
    out.rubbing = look();
    return out;
  });
  const rubs = ({ went, turn, walks }) => went > 0 && !turn && !walks;
  check('a finger that begins on the thing rubs it, one beside it looks about, or walks', rubs(seen.on) && seen.right.turn > 0 && !seen.right.went && seen.left.walks > 0 && !seen.left.went && seen.before.walks + seen.before.turn > 0);
  check('a tap on it is still a tap', seen.tap.digs);
  check('a mouse rubs without a button, as long as it is on it', rubs(seen.mouse) && !seen.away.went);
  check('one that is locked does, too, and does not turn your head when the crust falls', rubs(seen.locked) && !seen.after.turn && seen.later.turn > 0);
  check('and so does the right stick of a gamepad', seen.stick.turn > 0 && rubs(seen.rubbing));
  await page.close();
}

(async () => {
  const { serve } = await import('../tools/serve.mjs');
  const { server, url } = await serve(), browser = await chromium.launch();
  await Promise.all([hands(browser, url), picture(browser, url), fingers(browser, url)]);
  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})();
