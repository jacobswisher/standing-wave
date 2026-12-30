import { banksNear } from './banks.js';
import { ALIVE, KINDS, room as roomOf } from './boughs.js';
import { SPACING, treeAt, WOOD } from './forest.js';
import { lands, rests } from './isle.js';
import { ledgesNear } from './ledges.js';
import { marksNear } from './marks.js';
import { kitesNear } from './pegs.js';
import { placesNear } from './places.js';
import { scatter, TAU } from './psi.js';
import { glades, offWay } from './ways.js';
import { land, WIND } from './world.js';

// What has become of the trees. The sea has risen since they began to grow. Where it reaches them there is only bare wood,
// and many a one has fallen; up on the dunes they are alive, and have others about them that grew in their lee.

const SALT = [0.3, 0.75];        // m above the still sea: below the first none is alive, above the second all are
const FELL = [0.52, 0.34];       // the share of the dead ones that is gone: of those in the water, and of those on the beach
const DRY = 1.1;                 // m, where others grow, too
const APART = 1.9;               // m, from one to the next

/** One of them: which `kind` it is, how `tall`, m, its `girth`: how near you get to it, m; how it is `turned`, radians from the wind's way; `flips`: whether left and right are swapped. */
function tree({ x, z, ground, size, pick, own }, alive, tall) {
  const kinds = alive ? ALIVE : KINDS - ALIVE, kind = Math.min(kinds - 1, Math.floor(pick * kinds)) + (alive ? 0 : ALIVE), draw = scatter(own * 3.7);
  return { x, z, ground, own, pick, alive, kind, tall, size, girth: roomOf(kind, tall), turned: WIND + (alive ? 0.9 : 4) * (draw - 0.5), flips: scatter(own * 5.3) < 0.5 ? -1 : 1 };
}

/** Whether there is room for one more: nothing else is there, nor will it be in anybody's way. */
export const room = (x, z) => !placesNear(x, z, 12.5).length && !marksNear(x, z, 11).length && !ledgesNear(x, z, 14).length && !banksNear(x, z, 9).length && !kitesNear(x, z, 9).length;

// In the wood they stand so close that none finds the light but at the top: they are tall there, and straight.
const ROWS = 5;                  // of them to a side about every site of the lattice
/** Those of the wood about a site of the lattice. */
function stand(i, j) {
  const found = [], most = Math.max(...[-0.5, 0.5].flatMap((a) => [-0.5, 0.5].map((b) => lands(SPACING * (i + a), SPACING * (j + b))[WOOD])));
  if (most < 0.1) return found;
  for (let a = 0; a < ROWS; a++) for (let b = 0; b < ROWS; b++) {
    const u = ROWS * i + a, w = ROWS * j + b, draw = (n) => scatter(u * 6.13 + w * 14.71 + n * 5.9);
    const x = SPACING * (i - 0.5 + (a + 0.5 + 0.8 * (draw(1) - 0.5)) / ROWS), z = SPACING * (j - 0.5 + (b + 0.5 + 0.8 * (draw(2) - 0.5)) / ROWS), share = lands(x, z)[WOOD], open = glades.survey(x, z)[0];
    if (share < 0.12 + 0.6 * draw(3) || open > 0.62 + 0.25 * (draw(4) - 0.5) || offWay(x, z) < 2.1 || draw(5) < 0.12) continue;
    const [h, gx, gz] = land.survey(x, z), above = h - Math.max(rests(x, z)[0], 0.13), s = draw(6), edge = Math.min(1, share * 1.2, 1.35 - open);
    if (above < 0.25 || Math.hypot(gx, gz) > 0.7 || found.some((one) => Math.hypot(one.x - x, one.z - z) < 3.1) || !room(x, z)) continue;
    const young = s < 0.16, light = 1 - edge; // where there is more light, they are broader
    found.push({ ...tree({ x, z, ground: h, size: s, pick: young ? 0.9 : [0.05, 0.05, 0.65, 0.25][Math.floor(4 * draw(7) ** (1 + light))], own: TAU * draw(8) }, true, young ? 2.5 + 14 * s : (10.5 + 6 * draw(9)) * (0.62 + 0.38 * edge)), wood: true });
  }
  return found;
}

/** Whoever grows at that site, and those in its lee. */
function lone(i, j) {
  const site = treeAt(i, j);
  if (!site) return [];
  const { x, z, ground, size, pick, own } = site, draw = (n) => scatter(own * 11.3 + n * 7.7), alive = ground > SALT[0] + (SALT[1] - SALT[0]) * draw(0);
  if (!alive) return draw(1) < FELL[ground < 0 ? 0 : 1] ? [] : [tree(site, false, 4.6 + 4 * size)];
  const found = [tree(site, true, (5.2 + 4.6 * size) * (0.72 + 0.28 * Math.min(1, (ground - SALT[0]) / 1.5)))]; // salt keeps them low
  const many = ground < DRY ? 0 : Math.floor(5.6 * draw(2) ** 1.4);
  for (let n = 0; n < 3 * many && found.length <= many; n++) {
    const way = TAU * draw(10 + n), far = 2.3 + 5.4 * draw(30 + n), ax = x + far * Math.cos(way), az = z + far * Math.sin(way), [h, gx, gz] = land.survey(ax, az);
    if (h < DRY || h > 7.5 || Math.hypot(gx, gz) > 0.6 || found.some((one) => Math.hypot(one.x - ax, one.z - az) < APART) || !room(ax, az)) continue;
    const s = draw(50 + n);
    found.push(tree({ x: ax, z: az, ground: h, size: s, pick: s < 0.35 ? 0.9 : draw(70 + n), own: TAU * draw(90 + n) }, true, (5.2 + 4.6 * size) * (0.3 + 0.62 * s))); // the young ones are bushy
  }
  return found;
}

function settle(i, j) {
  const found = lone(i, j);
  return found.concat(stand(i, j).filter(({ x, z }) => found.every((one) => Math.hypot(one.x - x, one.z - z) > 3.1)));
}

const groves = new Map();
/** The trees at lattice site (i, j) and about it. */
export function groveAt(i, j) {
  const key = i * 1e5 + j;
  if (!groves.has(key)) groves.set(key, settle(i, j));
  return groves.get(key);
}
