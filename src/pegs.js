import { banksNear } from './banks.js';
import { wooded } from './forest.js';
import { coastal, shareOf } from './isle.js';
import { placesNear, slide } from './places.js';
import { scatter } from './psi.js';
import { WIND } from './world.js';

// Where somebody has tied down a kite, and where you did. How they fly is told in flight.js, and what you can do with them in kites.js.

export const CELL = 430;         // m, in each square of that size there is one
const COAST = 221282.65;         // another number, other kites
const APART = 34, QUIET = 60;    // m, from what is worth walking to, and from where seals lie
const FREE = 12;                 // m, from trees, also from those under its string

function settle(i, j) {
  const c = Math.cos(WIND), s = Math.sin(WIND);
  for (let k = 0; k < 14; k++) {
    const draw = (n) => scatter(i * 6.13 + j * 8.71 + k * 4.19 + n * 37.7 + COAST);
    const at = slide([(i + 0.1 + 0.8 * draw(0)) * CELL, (j + 0.1 + 0.8 * draw(1)) * CELL], 0.6 + 1.4 * draw(2), [0, 0.12], 40);
    if (!at || Math.max(coastal(at.x, at.z), shareOf('salt', at.x, at.z)) < 0.6 || placesNear(at.x, at.z, APART).length || banksNear(at.x, at.z, QUIET).length) continue;
    if ([0, 7, 14].some((d) => wooded(at.x + d * c, at.z + d * s, FREE - 0.3 * d))) continue;
    return { key: `${i},${j}`, x: at.x, z: at.z };
  }
  return null;
}

const cells = new Map();
/** Where the one of cell (i, j) stood at first, if there is one. */
export function pegIn(i, j) {
  const key = `${i},${j}`;
  if (!cells.has(key)) cells.set(key, settle(i, j));
  return cells.get(key);
}

/** The kites that are tied down within some metres of (x, z), nearest first, each with `away`. Those you took along are where you `left` them. */
export function kitesNear(x, z, within, left = {}) {
  const found = [], from = (v) => Math.floor((v - within) / CELL), to = (v) => Math.floor((v + within) / CELL);
  const add = (key, kx, kz) => { const away = Math.hypot(kx - x, kz - z); if (away < within) found.push({ key, x: kx, z: kz, away }); };
  for (const [key, at] of Object.entries(left)) add(key, ...at);
  for (let i = from(x); i <= to(x); i++) for (let j = from(z); j <= to(z); j++) {
    const one = left[`${i},${j}`] ? null : pegIn(i, j);
    if (one) add(one.key, one.x, one.z);
  }
  return found.sort((a, b) => a.away - b.away);
}
