// Less motion, for whoever asked their device for that: no step rocks the view, nothing turns you, bends you or leads you
// anywhere, and a lightning is one slow glow. And that it is otherwise for everybody else, or there would be nothing to test.
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

let failed = 0;
const check = (name, ok, detail = '') => {
  failed += !ok;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail && ` (${detail})`}`);
};
const least = (values) => Math.min(...values), most = (values) => Math.max(...values), span = (values) => most(values) - least(values);

/** The app, small and coarse, for somebody who wants less motion or does not mind: what moves there. */
async function visit(browser, url, reducedMotion) {
  const { giftsNear } = await import('../src/gifts.js'), { around, TRASH } = await import('../src/buried.js'), { land } = await import('../src/world.js');
  const page = await browser.newPage({ viewport: { width: 320, height: 220 }, reducedMotion }), seen = {};
  page.on('pageerror', (e) => check('no errors', false, e.message));
  await page.route('**/src/pace.js', (route) => route.fulfill({ contentType: 'text/javascript', body: 'export const makePace = () => ({ quality: 0.3, restart() {}, look() {}, lap() {} });' }));
  const main = readFileSync(join(__dirname, '../src/main.js'), 'utf8').replace('const visit = { begun: undefined };', (line) => `${line} Object.assign(globalThis, { you, camera, hours, shared, digging, combing, lightning });`);
  await page.route('**/src/main.js', (route) => route.fulfill({ contentType: 'text/javascript', body: main }));
  await page.addInitScript(() => localStorage.setItem('standing-wave', JSON.stringify({ dug: ['0,0'], found: { nail: 1 }, kept: [], at: { x: -16.8, z: 346, yaw: 0.4 }, time: 1100 })));
  await page.goto(url);
  await page.waitForFunction(() => globalThis.you && shared.uPsi.value > 0.99, null, { timeout: 150000 });
  await page.evaluate(async () => {
    Object.assign(globalThis, await import('/src/squall.js'), { pouch: (await import('/src/buried.js')).pouch });
    globalThis.path = [];
    (function look() { path.push([you.yaw, you.pitch, you.kneel, you.lean, camera.rotation.z, you.bob[0], you.bob[1], you.x, you.z]); requestAnimationFrame(look); })();
    globalThis.frames = (n) => new Promise((done) => { (function next() { if (n--) requestAnimationFrame(next); else done(); })(); });
  });
  /** Waits until something is so, for as many frames at most: a busy computer needs longer for each. */
  const until = async (what, most) => {
    for (let n = 0; n < most; n += 5) if (await page.evaluate(what)) return true; else await page.evaluate(() => frames(5));
    return false;
  };

  // a walk
  await page.keyboard.down('KeyW');
  await page.evaluate(async () => { await frames(5); path.length = 0; await frames(40); });
  seen.walk = await page.evaluate(() => path.splice(0));
  await page.keyboard.up('KeyW');

  /** Stands before something, presses, and watches until it is yours. */
  const take = async (thing, far, pitch, kept) => {
    const [, gx, gz] = land.survey(thing.x, thing.z), steep = Math.hypot(gx, gz) || 1, up = [gx / steep, gz / steep];
    await page.evaluate(async (at) => { Object.assign(you, at, { vx: 0, vz: 0 }); await frames(14); path.length = 0; }, { x: thing.x + far * up[0], z: thing.z + far * up[1], yaw: Math.atan2(up[0], up[1]), pitch });
    await page.keyboard.press('KeyE');
    const got = await until(kept, 500);
    const moved = await page.evaluate(() => path.splice(0));
    await page.keyboard.down('KeyW'); // walk on, and it goes into your pocket
    await until(() => !digging.busy && !combing.busy, 250);
    await page.keyboard.up('KeyW');
    return { got, moved };
  };
  // something good that lies by itself in the sand, and something the sea has left
  const good = [];
  for (let x = -40; x < 60; x += 6) for (let z = 330; z < 400; z += 6) good.push(...around({ x, z }, 4).filter((thing) => thing.kind !== TRASH && !thing.lump && thing.deep > 0.05 && thing.deep < 0.12 && land.survey(thing.x, thing.z)[0] > 0.4 && around(thing, 0.8).length === 1));
  seen.dig = await take(good[0], 2.1, -0.35, () => pouch.kept.length > 0);
  const gift = giftsNear(-16.8, 348, 60, 0).filter(({ x, z, large }) => !large && !around({ x, z }, 1.2).length)[0], eye = 1.65;
  await page.evaluate(() => { hours.time = 700; }); // before midnight the sea has not come yet
  seen.gift = await take(gift, 1.2, -Math.atan2(eye, 1.2), () => pouch.kept.length > 1);

  // a lightning, thirty times a second
  seen.glow = await page.evaluate(() => {
    const [bolt, cloud] = [lightning.meshes[1], lightning.meshes[0]], { step } = squall, fill = shared.uFill.value, storm = [...shared.uStorm.value], glow = [];
    const one = squalls(1083, 1e4).flatMap(lightnings).find(({ again, strikes }) => again && strikes), told = trace(one);
    for (let since = 0; since < 3.4; since += 1 / 30) {
      squall.flash = { ...(glow.length ? squall.flash : told), again: one.again, since };
      shared.uFill.value = fill;
      lightning.step();
      glow.push([cloud.visible ? cloud.material.uniforms.uBurn.value[1] : 0, bolt.visible]);
    }
    squall.flash = null;
    Object.assign(shared.uFill, { value: fill });
    Object.assign(shared.uStorm, { value: storm });
    return glow;
  });
  await page.close();
  return seen;
}

(async () => {
  const { serve } = await import('../tools/serve.mjs'), { server, url } = await serve(), browser = await chromium.launch();
  const [calm, other] = await Promise.all(['reduce', 'no-preference'].map((wish) => visit(browser, url, wish)));
  const column = (rows, n) => rows.map((row) => row[n]), turns = ({ moved }) => most([0, 1].map((n) => span(column(moved, n)))), bends = ({ moved }) => most([2, 3].map((n) => span(column(moved, n))));
  const rocks = (rows) => most([4, 5, 6].map((n) => span(column(rows, n)))), went = (rows) => Math.hypot(...[7, 8].map((n) => rows.at(-1)[n] - rows[0][n]));
  check('as you walk, your steps do not rock the view', rocks(calm.walk) === 0 && went(calm.walk) > 1 && rocks(other.walk) > 0.01, `${(1000 * rocks(calm.walk)).toFixed(0)} mm, otherwise ${(1000 * rocks(other.walk)).toFixed(0)} mm`);
  for (const [what, name] of [['dig', 'you dig, and nothing turns you round or bends you down'], ['gift', 'nor when you pick something up']])
    check(name, calm[what].got && other[what].got && turns(calm[what]) === 0 && bends(calm[what]) === 0 && turns(other[what]) > 0.05 && bends(other[what]) > 0.1, `${turns(calm[what]).toFixed(2)} rad and ${bends(calm[what]).toFixed(2)} m, otherwise ${turns(other[what]).toFixed(2)} and ${bends(other[what]).toFixed(2)}`);
  const lights = (glow) => { const level = column(glow, 0), rises = level.slice(1).map((v, n) => v - level[n]); return { top: most(level), step: most(rises), peaks: rises.slice(1).filter((v, n) => v < 0 && rises[n] >= 0).length }; };
  const [slow, quick] = [calm, other].map(({ glow }) => lights(glow));
  check('a lightning is one slow glow', slow.top > 0.3 && slow.step < 0.06 && slow.peaks === 1 && !calm.glow.some(([, bolt]) => bolt) && other.glow.some(([, bolt]) => bolt) && quick.step > 0.3 && quick.peaks === 2,
    `brighter by ${(100 * slow.step / slow.top).toFixed(0)} % at most from one frame to the next, otherwise by ${(100 * quick.step / quick.top).toFixed(0)} %`);
  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})();
