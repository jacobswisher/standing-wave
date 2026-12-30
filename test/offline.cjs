// Is the world on the device once it has been there, all of it and of one version? Does a newer one take over, and never half of one?
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { inflateSync } = require('node:zlib');

(async () => {
  const { serve } = await import('../tools/serve.mjs'), { listed } = await import('../tools/offline.mjs'), { icons } = await import('../tools/icon.mjs');
  const read = (path) => readFileSync(join(__dirname, '..', path)), results = [];
  const check = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail === '' ? '' : ` (${detail})`}`); };

  check('the list tells what is there: npm run offline', listed() === String(read('sw.js')));
  /** What is in a PNG, however well it was packed: its first chunk is 25 bytes long, its second all of the picture, and its last 12. */
  const unpacked = (png) => Buffer.concat([png.subarray(0, 33), inflateSync(png.subarray(41, -16))]);
  check('so do its pictures', icons().every(([path, bytes]) => unpacked(bytes).equals(unpacked(read(path)))));
  const manifest = JSON.parse(read('manifest.webmanifest'));
  check('a phone can put it among its other things', manifest.start_url === './' && manifest.display === 'fullscreen' && [192, 512].every((size) => manifest.icons.some(({ sizes, src }) => {
    const png = read(src);
    return sizes === `${size}x${size}` && png.readUInt32BE(16) === size && png.readUInt32BE(20) === size;
  })) && manifest.icons.some(({ purpose }) => purpose === 'maskable'));

  // A net that can be cut, with a world on it that can change.
  const changed = new Map(), instead = (path) => changed.get(path) ?? null;
  let { server, url } = await serve(0, instead);
  const { port } = server.address(), cut = () => new Promise((done) => { server.close(done); server.closeAllConnections(); });
  const browser = await chromium.launch(), context = await browser.newContext({ viewport: { width: 300, height: 240 } });
  const asked = new Set(), errors = [];
  const visit = async () => {
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('request', (request) => { if (request.url().startsWith(url)) asked.add(request.url().slice(url.length).replace(/[?#].*/, '') || 'index.html'); });
    await page.goto(`${url}?keep`);
    return page;
  };
  /** Whether the world rises out of the dark. */
  const begins = async (page) => {
    await page.evaluate(async () => { globalThis.psi = (await import('./src/world.js')).shared.uPsi; });
    return page.waitForFunction(() => globalThis.psi.value > 0.5, null, { timeout: 60000 }).then(() => true, () => false);
  };
  const settled = (page) => page.evaluate(async () => { const { settle } = await import('./src/offline.js'); return settle(); });
  const which = (page) => page.evaluate(() => globalThis.version ?? 'the first');
  /** Looks for a newer one. Tells whether one waits once that is done. */
  const looks = (page) => page.evaluate(async () => {
    const known = await navigator.serviceWorker.getRegistration();
    await known.update().catch(() => {});
    while (known.installing) await new Promise((done) => setTimeout(done, 100));
    return Boolean(known.waiting);
  });

  let page = await visit();
  check('it begins', await begins(page));
  check('it is kept, and says so once', await settled(page) === true && await settled(page) === false);
  const kept = await page.evaluate(async () => (await (await caches.open((await caches.keys())[0])).keys()).map(({ url }) => url));
  const files = [...String(read('sw.js')).matchAll(/^  '([^']+)': '/gm)].map(([, path]) => path);
  check('all of it', kept.length === files.length && [...asked].every((path) => files.includes(path) || /^(sw\.js|manifest\.webmanifest|icons\/.*|favicon\.ico)$/.test(path)), `${kept.length} files; asked for ${asked.size}`);
  await page.close();

  await cut();
  page = await visit();
  check('without a net it begins as well', await begins(page));
  await page.close();

  // a newer one, of which one file is still the old one
  const newer = Buffer.from(`globalThis.version = 'the second';\n${read('src/main.js')}`);
  changed.set('sw.js', Buffer.from(listed((path) => (path === 'src/main.js' ? newer : read(path)))));
  ({ server } = await serve(port, instead));
  page = await visit();
  await begins(page);
  check('of a newer one that is not all there nothing is taken', !await looks(page) && await which(page) === 'the first');
  changed.set('src/main.js', newer);
  check('one that is waits until you are gone', await looks(page) && await which(page) === 'the first');
  await page.close();
  page = await visit();
  check('and is there on your next visit', await page.waitForFunction(() => globalThis.version === 'the second', null, { timeout: 30000 }).then(() => true, () => false) && await begins(page));
  await page.waitForTimeout(500);
  check('the old one is thrown away', await page.evaluate(async () => (await caches.keys()).length) === 1);
  await page.close();
  await cut();
  page = await visit();
  check('without a net it is the newer one', await which(page) === 'the second' && await begins(page));
  await page.close();
  check('no errors', !errors.length, errors.slice(0, 3).join(' | '));

  await browser.close();
  process.exit(results.every(Boolean) ? 0 : 1);
})();
