// The picture that stands for this world among other things on a phone: seven waves that meet in one point, as light on a
// film that gets thicker farther out. Writes icons/. `npm run offline`
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';

globalThis.matchMedia ??= () => ({ matches: false });
const { film } = await import('../src/light.js'), { TAU } = await import('../src/psi.js');
const WAVES = 7, ACROSS = 3.4;    // so many of them, each so many wavelengths from one side to the other
const ICONS = { 192: [192, 1], 512: [512, 1], 180: [180, 0.94], mask: [512, 0.78] }; // px, and how much of it the picture fills: a phone may cut what is outside of 0.8

/** What light there is at a place, (0, 0) in the middle and 0.5 at the rim. */
function light(x, y) {
  let re = 0, im = 0;
  for (let n = 0; n < WAVES; n++) {
    const way = TAU * n / WAVES, phase = TAU * ACROSS * (x * Math.cos(way) + y * Math.sin(way));
    re += Math.cos(phase) / WAVES;
    im += Math.sin(phase) / WAVES;
  }
  const r = Math.hypot(x, y), fade = Math.exp(-((r / 0.47) ** 6));
  return film(330 + 560 * r, 0.8).map((c) => c * fade * (1.5 * (re * re + im * im) ** 0.55 + 0.03));
}

/** What a byte is likely to be, from the one to its left, the one above, and the one above that to the left, as Paeth guessed. */
function guess(left, up, corner) {
  const sum = left + up - corner, [a, b, c] = [left, up, corner].map((one) => Math.abs(sum - one));
  return a <= b && a <= c ? left : b <= c ? up : corner;
}

/** As a PNG: rows of red, green and blue, each byte as what it is more than its guess. */
function png(size, fills) {
  const wide = 3 * size, last = Buffer.alloc(wide), row = Buffer.alloc(wide), rows = Buffer.alloc(size * (wide + 1), 4), chunk = (name, data) => {
    const body = Buffer.concat([Buffer.from(name, 'latin1'), data]), whole = Buffer.alloc(body.length + 8);
    whole.writeUInt32BE(data.length, 0);
    body.copy(whole, 4);
    whole.writeUInt32BE(crc32(body), body.length + 4);
    return whole;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) light(((x + 0.5) / size - 0.5) / fills, ((y + 0.5) / size - 0.5) / fills).forEach((c, n) => { row[3 * x + n] = Math.round(255 * Math.min(1, Math.max(0, c)) ** (1 / 2.2)); });
    row.forEach((byte, n) => { rows[y * (wide + 1) + 1 + n] = byte - guess(row[n - 3] ?? 0, last[n], last[n - 3] ?? 0); });
    row.copy(last);
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0);
  head.writeUInt32BE(size, 4);
  head.set([8, 2], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

/** All of them, as [path, bytes]. */
export const icons = () => Object.entries(ICONS).map(([name, [size, fills]]) => [`icons/${name}.png`, png(size, fills)]);

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync(new URL('../icons/', import.meta.url), { recursive: true });
  for (const [path, bytes] of icons()) writeFileSync(new URL(`../${path}`, import.meta.url), bytes);
}
