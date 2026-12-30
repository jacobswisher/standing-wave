// What your hands do and feel: a gamepad, the shaking of what you hold, and a compass you hold up.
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
  await page.addInitScript(() => {
    globalThis.shaken = [];
    navigator.vibrate = (pattern) => shaken.push(pattern);
    navigator.getGamepads = () => [null, globalThis.pad ?? null];
  });
  await page.goto(url);
  const { pad, felt } = await page.evaluate(async () => {
    const { makeInput } = await import('/src/input.js'), { shake } = await import('/src/shake.js'), { vacuum } = await import('/src/psi.js');
    let begun = 0;
    const read = makeInput({ touch: false, onSun: () => false, onSeat: () => false, onPouch: () => false, point() {}, hold() {}, say() {}, greet() {} }, (first) => { begun += first; });
    /** Holds a gamepad for a moment: where its sticks are, and which buttons are down. */
    const hold = (axes, ...down) => {
      globalThis.pad = { mapping: 'standard', axes, buttons: Array.from({ length: 17 }, (_, n) => ({ pressed: down.includes(n) })) };
      return read(0.1);
    };
    const pad = { none: read(0.1), first: hold([0, 0, 0, 0], 0), begun };
    hold([0, 0, 0, 0]);
    Object.assign(pad, { rest: hold([0.08, -0.1, 0.05, 0]), dig: hold([0, 0, 0, 0], 0), still: hold([0, 0, 0, 0], 0) });
    pad.go = hold([0, -1, 1, 0], 10);
    pad.peer = hold([0, 0, 0, 0], 6);
    pad.vacuum = hold([0, 0, 0, 0], 8);
    Object.assign(pad, { sit: hold([0, 0, 0, 0], 13), sits: hold([0, 0, 0, 0], 13), blow: hold([0, 0, 0, 0], 14), blows: hold([0, 0, 0, 0], 14) });
    globalThis.pad = null;
    pad.gone = read(0.1);

    const rest = () => new Promise((done) => setTimeout(done, 60)), felt = [];
    for (const [amplitude, ...what] of [[1, 30], [1, 40, 5, 10], [0.7, 30], [0, 30], [0, 55, 9, 10]]) {
      vacuum.amplitude = amplitude;
      shaken.length = 0;
      shake(...what);
      shake(...what);           // too soon to be felt
      felt.push([...shaken]);
      await rest();
      await rest();
    }
    return { pad, felt };
  });
  const quiet = ({ ahead, aside, turn, tilt, dig, run, vacuum }) => !ahead && !aside && !turn && !tilt && !dig && !run && !vacuum;
  check('without a gamepad, and with one at rest, nothing moves', quiet(pad.none) && quiet(pad.rest) && quiet(pad.gone));
  check('its first button only starts the walk', pad.begun === 1 && !pad.first.dig);
  check('later ones dig, once per press', Boolean(pad.dig.dig) && !pad.still.dig);
  check('its cross sits you down, once per press', Boolean(pad.sit.sit) && !pad.sits.sit && !pad.sit.dig);
  check('and blows your whistle', Boolean(pad.blow.blow) && !pad.blows.blow && !pad.sit.blow && !pad.blow.sit);
  check('its sticks walk and look', pad.go.ahead === 1 && pad.go.turn < -0.1 && pad.go.run && !pad.go.glass && pad.vacuum.vacuum);
  check('and a trigger lifts your spyglass', pad.peer.glass && !pad.peer.run && !pad.gone.glass);
  const [short, packet, weak, ...none] = felt;
  check('a shake is a wave packet', `${short}` === '30,50' && packet.length === 1 && packet[0][0] < packet[0][2] && packet[0][2] < packet[0][4] && packet[0][4] === 40,
    `${packet[0].filter((_, n) => n % 2 === 0).join(' ')} ms`);
  check('a weaker wave is a weaker shake, and none is none', weak[0][0] === 15 && none.flat().length === 0);

  const swung = await page.evaluate(async () => {
    const { Object3D, Vector3 } = await import('three'), { cast } = await import('/src/metal.js'), { turn } = await import('/src/moves.js');
    const { shared } = await import('/src/world.js'), { hours } = await import('/src/hours.js');
    hours.step(0, false);
    const [x, , z] = shared.uStars.value.filter((_, n) => n % 3 === 0), north = new Vector3(x, 0, z).normalize(); // under the pole of the sky
    const you = new Object3D(), compass = cast('compass', true), [needle] = compass.children;
    you.add(compass);
    return [0.3, -1.2, 2.6].map((yaw) => {
      you.rotation.set(-0.16, yaw, 0, 'YXZ');
      turn(compass, 3);
      you.updateMatrixWorld(true);
      const up = new Vector3(1, 0, 0).transformDirection(compass.matrixWorld), aim = north.clone().addScaledVector(up, -north.dot(up));
      const off = () => new Vector3(0, 1, 0).transformDirection(needle.matrixWorld).angleTo(aim) * 180 / Math.PI, seen = [];
      for (let n = 0; n < 300; n++) {
        shared.uTime.value += 1 / 25;
        needle.onBeforeRender();
        seen.push(off());
      }
      return { up: up.y, first: Math.max(...seen.slice(0, 60)), last: Math.max(...seen.slice(-20)) };
    });
  });
  check('the needle of a compass swings, and comes to rest towards north', swung.every(({ up, first, last }) => up > 0.5 && first > 20 && last < 2),
    swung.map(({ first, last }) => `${first.toFixed(0)}°, then ${last.toFixed(1)}°`).join('; '));

  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})();
