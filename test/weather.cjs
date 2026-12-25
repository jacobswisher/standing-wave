// The weather: how often it rains, and whether the rainbow is one. Its angles and colours must come out of
// the waves in a drop as they do outdoors. And northern lights: when they come, where and how you see them.
const { chromium } = require('playwright');

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail && ` (${detail})`}`);
};

(async () => {
  const { airy, rainbow, SAMPLES, WIDEST } = await import('../src/bow.js');
  const off = [[0, 0.355028], [-1.018793, 0.535657], [-2.338107, 0], [2, 0.034924], [-20, -0.176406]].map(([z, value]) => Math.abs(airy(z) - value));
  check('the waves in a drop add up to Airy’s function', Math.max(...off) < 0.002, `${Math.max(...off).toFixed(4)} off at most`);

  const colours = rainbow(), degrees = (i) => i / (SAMPLES - 1) * WIDEST * 180 / Math.PI;
  const at = (angle) => Math.round(angle / degrees(1)), light = (angle) => [0, 1, 2].map((c) => colours[3 * at(angle) + c]);
  /** Where, between two angles, a colour is brightest: 0 red, 1 green, 2 blue. */
  const best = (c, from, to) => { let top = at(from); for (let i = top; i <= at(to); i++) if (colours[3 * i + c] > colours[3 * top + c]) top = i; return degrees(top); };
  const [first, second] = [[39.5, 44], [49, 56]].map((range) => [0, 1, 2].map((c) => best(c, ...range)));
  const say = (list) => list.map((a) => `${a.toFixed(1)}°`).join(' ');
  check('the first bow is red outside and blue inside', first[0] > first[1] && first[1] > first[2] && Math.abs(first[0] - 41.7) < 0.5, say(first));
  check('the second is the other way round', second[0] < second[1] && second[1] < second[2] && Math.abs(second[0] - 51.5) < 0.6, say(second));
  const sum = (angle) => light(angle).reduce((a, b) => a + b);
  check('between them it is dark, and within the first it is bright', sum(46) < 0.02 && sum(35) > 10 * sum(46) && sum(35) > 0.3, `${sum(46).toFixed(3)}, ${sum(35).toFixed(2)}`);
  let again = 0;
  for (let i = at(37); i < at(40.4); i++) if (colours[3 * i + 1] > colours[3 * i - 2] && colours[3 * i + 1] >= colours[3 * i + 4]) again++;
  check('under the first there are fainter ones', again > 0, `${again} in green`);

  const { forecast } = await import('../src/weather.js'), { hours } = await import('../src/hours.js'), { shared } = await import('../src/world.js');
  const begin = hours.time, LONG = 24 * 3600;
  let wet = 0, dry = 0, longest = 0, showers = 0, bows = 0, was = 0, arc = false;
  for (let t = 0; t < LONG; t += 2) {
    const { rain, gloom, beyond } = forecast(begin + t);
    if (rain > 0.05) { wet++; longest = Math.max(longest, dry); dry = 0; if (was <= 0.05) showers++; } else dry += 2;
    was = rain;
    hours.time = begin + t;
    hours.step(0, false);
    const seen = beyond > 0.6 && gloom < 0.3 && shared.uHour.value[3] > 0.6 && shared.uSun.value[1] < 0.55;
    if (seen && !arc) bows++;
    arc = seen;
  }
  check('it rains now and then', wet * 2 / LONG > 0.05 && wet * 2 / LONG < 0.2 && longest < 7200, `${(200 * wet / LONG).toFixed(0)} % of the time, ${showers} showers in a day, ${(longest / 60).toFixed(0)} min without at most`);
  check('some showers leave a rainbow', bows > showers / 5 && bows < showers, `${bows} of ${showers}`);
  const evening = Array.from({ length: 300 }, (_, s) => ({ s, ...forecast(begin + s) }));
  check('the first evening begins fair, and has a shower', evening.slice(0, 55).every(({ gloom }) => !gloom) && evening.some(({ rain }) => rain === 1));

  const flat = (time) => { hours.time = time; hours.step(0, false); const [x, , z] = shared.uSun.value, far = Math.hypot(x, z); return [x / far, z / far]; };
  const [px, , pz] = shared.uStars.value.filter((_, n) => n % 3 === 0), noon = flat(800), sunset = flat(1240);
  check('whoever faces the setting sun has north on their right, and at noon the sun is in the south',
    (-sunset[1] * px + sunset[0] * pz) / Math.hypot(px, pz) > 0.9 && (noon[0] * px + noon[1] * pz) / Math.hypot(px, pz) < -0.99);

  const { storm } = await import('../src/hours.js');
  let nights = 0, bright = 0, there = 0;
  for (let t = 0; t < LONG; t += 5) {
    const [much, wild] = storm(t);
    if (much > 0.9 && wild > 0.9 && !there) nights++;
    there = much > 0.9 && wild > 0.9;
    hours.time = t;
    hours.step(0, false);
    if (much > 0.02) bright = Math.max(bright, shared.uFill.value);
  }
  check('northern lights come on some nights, and only in the dark', nights > 10 && nights < 30 && bright < 0.3, `${nights} of ${LONG / 1600} nights`);

  // Look for it in the sky, where its left leg must be: which colours are how far from the point opposite the sun?
  const { serve } = await import('../tools/serve.mjs');
  const { server, url } = await serve(), browser = await chromium.launch(), errors = [], SIZE = 360;
  /** The app as it is somewhere at some time: the page, and a picture of it. */
  async function look(at, time) {
    const page = await browser.newPage({ viewport: { width: SIZE, height: SIZE } });
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.addInitScript((kept) => localStorage.setItem('standing-wave', kept), JSON.stringify({ dug: [], found: {}, kept: [], at, time: time - 3 }));
    await page.goto(url);
    await page.addStyleTag({ content: 'body > canvas ~ canvas { visibility: hidden !important }' }); // no words
    await page.waitForTimeout(7000);
    return { page, png: (await page.screenshot({ timeout: 60000 })).toString('base64') };
  }
  const { s } = evening.find(({ gloom, beyond, s }) => s > 150 && gloom < 0.02 && beyond > 0.98);
  hours.time = begin + s;
  hours.step(0, false);
  const [x, , z] = shared.uSun.value, yaw = Math.atan2(x, z) + 0.55;
  const NORTH = { x: -92, z: 280, yaw: -2.35 }; // over water
  const [{ page, png }, ...midnights] = await Promise.all([look({ x: -16.8, z: 338, yaw }, hours.time), look(NORTH, 1600), look(NORTH, 3200)]);
  const sun = await page.evaluate(async () => (await import('/src/world.js')).shared.uSun.value);
  const rings = await page.evaluate(async ({ png, sun, yaw, SIZE }) => {
    const image = await createImageBitmap(new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))]));
    const pen = new OffscreenCanvas(SIZE, SIZE).getContext('2d'), rings = {}, wide = Math.tan(Math.PI / 6);
    pen.drawImage(image, 0, 0);
    const { data } = pen.getImageData(0, 0, SIZE, SIZE);
    for (let row = 0; row < SIZE / 2; row++) for (let column = 0; column < SIZE; column++) {
      const x = ((column + 0.5) / SIZE * 2 - 1) * wide, up = (1 - (row + 0.5) / SIZE * 2) * wide, far = Math.hypot(x, up, 1);
      const y = up - 0.02, z = -1 - 0.02 * up;          // you look down a little as you arrive
      if (y / far < 0.26) continue;                     // no land
      const way = [x * Math.cos(yaw) + z * Math.sin(yaw), y, -x * Math.sin(yaw) + z * Math.cos(yaw)].map((v) => v / far);
      const angle = Math.acos(-way.reduce((sum, v, i) => sum + v * sun[i], 0)) * 180 / Math.PI, ring = rings[Math.round(angle * 4)] ??= [0, 0, 0, 0];
      for (let c = 0; c < 3; c++) ring[c] += data[4 * (SIZE * row + column) + c];
      ring[3]++;
    }
    return Object.entries(rings).filter(([, r]) => r[3] > 20).map(([angle, [r, g, b, n]]) => [angle / 4, r / n, b / n]);
  }, { png, sun, yaw, SIZE });
  const near = rings.filter(([angle]) => angle > 38 && angle < 44), most = (value) => near.reduce((a, b) => (value(b) > value(a) ? b : a))[0];
  const red = most(([, r, b]) => r - b), blue = most(([, r, b]) => b - r), hues = near.map(([, r, b]) => r - b);
  check('it stands in the sky opposite the sun', near.length > 15 && red > blue && Math.abs(red - 41.8) < 0.6 && Math.abs(blue - 40.9) < 0.6 && Math.max(...hues) - Math.min(...hues) > 25,
    `red ${red}°, blue ${blue}° from there, ${(Math.max(...hues) - Math.min(...hues)).toFixed(0)} steps apart`);
  /** How green the sky is, and the water, all in all. */
  const green = (png) => page.evaluate(async ({ png, SIZE }) => {
    const image = await createImageBitmap(new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))]));
    const pen = new OffscreenCanvas(SIZE, SIZE).getContext('2d');
    pen.drawImage(image, 0, 0);
    return [0, 0.65].map((from) => {
      const { data } = pen.getImageData(0, from * SIZE, SIZE, 0.35 * SIZE);
      return data.reduce((sum, v, i) => sum + v * [-1, 2, -1, 0][i % 4], 0) / data.length * 4;
    });
  }, { png, SIZE });
  const [lit, dark] = await Promise.all(midnights.map(({ png }) => green(png)));
  check('they are green, and the water shows them', lit[0] - dark[0] > 4 && lit[1] - dark[1] > 1.5, [lit, dark].map(([sky, water]) => `${sky.toFixed(1)} and ${water.toFixed(1)}`).join(', the next night '));
  check('no errors', !errors.length, errors.join(' | '));
  await browser.close();
  server.close();
  process.exit(results.every(Boolean) ? 0 : 1);
})();
