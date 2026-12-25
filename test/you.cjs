// You: whether your shadow is that of somebody who walks and kneels, whether it falls where it should, and
// whether the world comes back when the graphics card has lost it, as phones do to pages in the background.
const { chromium } = require('playwright');

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail && ` (${detail})`}`);
};

(async () => {
  const { serve } = await import('../tools/serve.mjs');
  const { server, url } = await serve(), browser = await chromium.launch(), errors = [], SIZE = 300;
  const page = await browser.newPage({ viewport: { width: SIZE, height: SIZE } });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const EVENING = 1083, { hours } = await import('../src/hours.js'), { shared } = await import('../src/world.js');
  hours.time = EVENING;
  hours.step(0, false);
  const [x, , z] = shared.uLamp.value, yaw = Math.atan2(x, z); // the sun at your back
  await page.addInitScript((kept) => localStorage.setItem('standing-wave', kept), JSON.stringify({ dug: ['0,0'], found: {}, kept: [], at: { x: -16.8, z: 344, yaw }, time: EVENING }));
  await page.goto(url);
  await page.waitForTimeout(5000);

  // What the lamp sees of you if it stands level, at your side. First the feet, then how high your hat is over the lower one.
  const pose = (you) => page.evaluate(async (you) => {
    const { makeBody } = await import('/src/body.js'), { shared } = await import('/src/world.js'), { EYE } = await import('/src/walker.js');
    const { uLamp, uAcross, uBody, uPsi } = shared, before = [uLamp.value, uAcross.value, uPsi.value];
    Object.assign(uLamp, { value: [-1, 0, 0] });         // you look towards -z
    Object.assign(uAcross, { value: [0, 1] });
    uPsi.value = 1;
    makeBody()({ x: 0, z: 0, yaw: 0, eye: EYE, bob: [0, 0], kneel: 0, lean: 0, pace: 1.5, stride: 0, aloft: true, ...you }, null, 0.02);
    const joints = Array.from({ length: 19 }, (_, n) => Array.from(uBody.value.slice(4 * n, 4 * n + 4)));
    [uLamp.value, uAcross.value, uPsi.value] = before;
    const [left, right] = [joints[0], joints[5]], low = Math.min(left[1], right[1]) - 0.05;
    return { left: [-left[0], left[1] - low - 0.05], right: [-right[0], right[1] - low - 0.05], tall: joints[16][1] + joints[16][3] * -1 - low, hat: joints[17][1] - low };
  }, you);
  const [landing, passing, later, kneeling] = await Promise.all([{ stride: 0 }, { stride: 1.5 * Math.PI }, { stride: Math.PI }, { kneel: 0.7, lean: 0.4, pace: 0 }].map(pose));
  check('you are as tall as somebody whose eyes are 1.68 m up', landing.tall > 1.75 && landing.tall < 1.95, `${landing.tall.toFixed(2)} m`);
  check('your feet land by turns, half a wave apart', landing.right[0] > 0.3 && landing.left[0] < -0.3 && later.left[0] > 0.3 && later.right[0] < -0.3 && landing.right[1] < 0.01 && later.left[1] < 0.01,
    `${landing.right[0].toFixed(2)} m ahead, ${landing.left[0].toFixed(2)} m behind`);
  check('and pass each other in the air', Math.abs(passing.right[0]) < 0.05 && passing.right[1] > 0.08 && passing.left[1] < 0.01, `${(100 * passing.right[1]).toFixed(0)} cm up`);
  check('on your knees you are lower', kneeling.tall < 1.3, `${kneeling.tall.toFixed(2)} m`);

  // The share of light left on every pixel of the sand ahead, in the middle and at both sides.
  const look = async () => {
    const png = (await page.screenshot({ timeout: 60000 })).toString('base64');
    return page.evaluate(async ({ png, SIZE }) => {
      const image = await createImageBitmap(new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))]));
      const pen = new OffscreenCanvas(SIZE, SIZE).getContext('2d');
      pen.drawImage(image, 0, 0);
      const mean = (from, wide) => { const { data } = pen.getImageData(from * SIZE, 0.6 * SIZE, wide * SIZE, 0.06 * SIZE); let sum = 0; for (let i = 0; i < data.length; i += 4) sum += data[i] + data[i + 1] + data[i + 2]; return sum / data.length * 4 / 3; };
      return { middle: mean(0.485, 0.03), beside: (mean(0.3, 0.08) + mean(0.62, 0.08)) / 2 };
    }, { png, SIZE });
  };
  await page.addStyleTag({ content: 'body > canvas ~ canvas { visibility: hidden !important }' }); // without the words
  const { middle, beside } = await look();
  check('with the sun at your back your shadow lies ahead of you', middle < 0.8 * beside, `${middle.toFixed(0)} against ${beside.toFixed(0)} of 255`);

  const lose = (back) => page.evaluate((back) => { globalThis.lost ??= document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context'); lost[back ? 'restoreContext' : 'loseContext'](); }, back);
  await lose(false);
  await page.waitForTimeout(700);
  const gone = await look();
  await lose(true);
  const same = ({ beside: b, middle: m }) => Math.abs(b - beside) < 6 && Math.abs(m - middle) < 12;
  let back = await look();
  for (const end = Date.now() + 25000; !same(back) && Date.now() < end; back = await look()) await page.waitForTimeout(500);
  check('when the graphics card loses the world, it comes back', gone.beside < 1 && same(back), `${beside.toFixed(0)}, ${gone.beside.toFixed(0)}, ${back.beside.toFixed(0)} of 255`);
  check('no errors', !errors.length, errors.join(' | '));
  await browser.close();
  server.close();
  process.exit(results.every(Boolean) ? 0 : 1);
})();
