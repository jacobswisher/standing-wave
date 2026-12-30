import { wooded } from './forest.js';
import { coastal, shareOf } from './isle.js';
import { placesNear, slide } from './places.js';
import { scatter } from './psi.js';
import { land } from './world.js';

// Where seals lie. They want sand that the waves do not quite reach, and water close by that is deep enough to
// dive in. Of each cell of a lattice they take the place from which they are gone the soonest.

const CELL = 240;                // m
const LIES = [0.33, 0.45];       // m above the still sea
const STEEP = [0.045, 0.16];
const DEEP = 0.8, AWAY = 26;     // m of water that will do, and how far off it may be
const QUIET = 50;                // m, from where people go
const FREE = 8;                  // m, from trees
const ROOM = 2.35;               // m, from one seal to the next
const MANY = 5;                  // seals
const APART = 130;               // m, two banks at least
const COAST = 31;                // another number, other banks

/** The shortest way from (x, z), where the land falls towards `down`, into deep water: which way, and how far. */
function escape(x, z, down) {
  let best = null;
  for (const aside of [0, 0.2, -0.2, 0.4, -0.4, 0.6, -0.6]) {
    const way = down + aside, c = Math.cos(way), s = Math.sin(way);
    for (let far = 3; far < Math.min(AWAY, best?.far ?? Infinity); far++) {
      const [h] = land.survey(x + far * c, z + far * s);
      if (far > 7 && h > 0) break; // a sand bank lies across
      if (h < -DEEP) best = { way, far };
    }
  }
  return best;
}

function settle(i, j) {
  let best = null;
  for (let k = 0; k < 14; k++) {
    const draw = (n) => scatter(i * 5.31 + j * 9.17 + k * 3.77 + n * 41.3 + COAST);
    const at = slide([(i + 0.06 + 0.88 * draw(0)) * CELL, (j + 0.06 + 0.88 * draw(1)) * CELL], LIES[0], STEEP, 30);
    if (!at || Math.max(coastal(at.x, at.z), shareOf('marsh', at.x, at.z)) < 0.6) continue;
    const [gx, gz] = at.slope, out = escape(at.x, at.z, Math.atan2(-gz, -gx));
    if (!out || out.far >= (best?.far ?? Infinity) || placesNear(at.x, at.z, QUIET).length) continue;
    const { way, far } = out, c = Math.cos(way), s = Math.sin(way);
    if ([0, 7, 14, 21].some((d) => d < far + 4 && wooded(at.x + d * c, at.z + d * s, FREE))) continue;
    const slots = Array.from({ length: MANY }, (_, n) => { // side by side along the shore
      const aside = ROOM * (n - (MANY - 1) / 2) + 0.5 * (draw(n + 2) - 0.5);
      return slide([at.x - aside * s, at.z + aside * c], LIES[0] + (LIES[1] - LIES[0]) * draw(n + 9), [0.03, 0.2], 6);
    });
    if (slots.some((slot, n) => !slot || (n && Math.hypot(slot.x - slots[n - 1].x, slot.z - slots[n - 1].z) < 1.9))) continue;
    best = { key: `${i},${j}`, i, j, x: at.x, z: at.z, way, far, slots, own: scatter(i * 2.7 + j * 8.3 + 1) };
  }
  return best;
}

const cells = new Map();
function cell(i, j) {
  const key = `${i},${j}`;
  if (!cells.has(key)) cells.set(key, settle(i, j));
  return cells.get(key);
}

/** Of two banks too close to each other seals keep to one. */
function kept({ i, j, x, z, own }) {
  for (let k = 0; k < 9; k++) {
    const other = k === 4 ? null : cell(i + k % 3 - 1, j + Math.floor(k / 3) - 1);
    if (other && other.own < own && Math.hypot(other.x - x, other.z - z) < APART) return false;
  }
  return true;
}

/** The banks within some metres of (x, z), nearest first, each with `away`. `way`: straight out to sea, `far`: how far it is deep. */
export function banksNear(x, z, within) {
  const found = [], from = (v) => Math.floor((v - within) / CELL), to = (v) => Math.floor((v + within) / CELL);
  for (let i = from(x); i <= to(x); i++) for (let j = from(z); j <= to(z); j++) {
    const bank = cell(i, j), away = bank && Math.hypot(bank.x - x, bank.z - z);
    if (bank && away < within && (bank.kept ??= kept(bank))) found.push({ ...bank, away });
  }
  return found.sort((a, b) => a.away - b.away);
}
