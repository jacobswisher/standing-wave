// The words: whether every line can be read on windows of any shape, clear of the next one and of the edges.
const { chromium } = require('playwright');

let failed = 0;
const check = (name, ok, detail = '') => {
  failed += !ok;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail && ` (${detail})`}`);
};

const MESSAGES = {
  hint: [
    { text: 'a wedding ring was lost here', y: 0.79, size: 10 },
    { text: 'some 15 steps along the shore, the sea on your left    it should read about 12', y: 0.855, size: 10 },
  ],
  high: [
    { text: 'hold a finger on it    wet sand drips from your hand', y: 0.1, size: 10 },
    { text: 'tap beside it when you are done', y: 0.16, size: 10 },
  ],
  crowd: Array.from({ length: 5 }, (_, n) => ({ text: 'a gold ring with a stone, by the jetty', y: 0.5 + 0.01 * n, size: 10 })),
};

(async () => {
  const { serve } = await import('../tools/serve.mjs');
  const { server, url } = await serve(), browser = await chromium.launch(), wrong = [], small = [], hidden = [];
  let lines = 0;
  await Promise.all([[320, 480], [360, 640], [412, 915], [640, 360], [640, 440], [1280, 720]].map(async ([width, height]) => {
    const page = await (await browser.newContext({ viewport: { width, height }, hasTouch: width < 600 })).newPage();
    page.on('pageerror', (e) => check('no errors', false, e.message));
    await page.route('**/src/main.js', (route) => route.fulfill({ contentType: 'text/javascript', body: '' })); // nothing but words
    await page.addInitScript((kept) => localStorage.setItem('standing-wave', kept), JSON.stringify({
      dug: [], kept: [['coin', '1,1'], ['gold ring', '2,2']], at: null, places: [['a', 'wreck'], ['b', 'jetty'], ['c', 'fire']],
      found: { 'ring pull': 12, coin: 3, 'gold ring': 1, 'pocket watch': 1, 'iron meteorite': 1, 'gold ring with a stone': 1 },
    }));
    await page.goto(url);
    for (const [name, message] of [['greeting', null], ...Object.entries(MESSAGES)]) {
      if (message) await page.evaluate(async (message) => (await import('/src/hud.js')).hud.say(message), message);
      await page.waitForTimeout(3500);
      // From top to bottom: how many rows of pixels hold ink in the middle of the window, before the next that hold none?
      const bands = await page.evaluate(() => {
        const sheet = [...document.querySelectorAll('canvas')].find((c) => c.width >= innerWidth && getComputedStyle(c).display !== 'none' && c.getContext('2d'));
        const from = Math.round(sheet.width * 0.3), wide = Math.round(sheet.width * 0.4), bands = [], { top, height } = sheet.getBoundingClientRect();
        const { data } = sheet.getContext('2d').getImageData(from, 0, wide, sheet.height);
        for (let y = 0, open = false; y < sheet.height; y++) {
          let ink = false;
          for (let x = 0; x < wide && !ink; x++) ink = data[4 * (y * wide + x) + 3] > 150;
          if (ink && !open) bands.push([y, y]);
          if (ink) bands.at(-1)[1] = y;
          open = ink;
        }
        return bands.map((band) => band.map((y) => top + y * height / sheet.height));
      });
      const texts = bands.filter(([from, to]) => to - from > 5); // the dot of an i may stand alone
      const tall = texts.slice(name === 'greeting' ? 1 : 0).filter(([from, to]) => to - from > 30);
      if (tall.length || texts.length < (message?.length ?? 6) || texts[0][0] < 2 || texts.at(-1)[1] > height - 2) wrong.push(`${name} at ${width}×${height}: ${JSON.stringify(texts.map((b) => b.map(Math.round)))}`);
      if (texts.some(([from, to]) => to - from < 7)) small.push(`${name} at ${width}×${height}`);
      lines += texts.length;
      const corner = await page.evaluate(() => { // is there any ink where the signs are?
        const sheet = [...document.querySelectorAll('canvas')].find((c) => c.width >= innerWidth && getComputedStyle(c).display !== 'none' && c.getContext('2d')), { top, height } = sheet.getBoundingClientRect(), scale = sheet.height / height;
        const low = Math.round((102 - top) * scale);
        return low > 0 && sheet.getContext('2d').getImageData(0, 0, Math.round(56 * scale), low).data.some((v, i) => i % 4 === 3 && v > 150);
      });
      if (width < 600 && corner) hidden.push(`${name} at ${width}×${height}`);
    }
  }));
  check('lines of words never touch each other, nor the edge of the window', !wrong.length, wrong.join('; ') || `${lines} lines in 6 windows`);
  check('nor the signs on a phone', !hidden.length, hidden.join('; '));
  check('and are large enough to read', !small.length, small.join('; '));
  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
})();
