import { KINDS, timber } from './boughs.js';
import { SPACING as TREES } from './forest.js';
import { groveAt, room } from './grove.js';
import { coastal, lands, LANDS, rests } from './isle.js';
import { slide } from './places.js';
import { scatter, TAU } from './psi.js';
import { LAIN, lifted, SORTS } from './trunks.js';
import { offWay } from './ways.js';
import { land } from './world.js';

// Where fallen wood lies. In the pine wood that is what storms have thrown, and what has lain there for so long that moss has grown over
// it. Along the coast it is what the sea has brought: it lies where the waves of a storm have ended, and mostly along the shore. A trunk is
// stiff, and the land is not: it touches the ground wherever that is highest under it.

const SPACING = 42;              // m, between the sites of a lattice: at each of them lies one at most
const WOOD = LANDS.indexOf('wood');
const STORM = [0.32, 1];         // m above the still sea: from where to where storms leave such things
const FOUND = { wood: 0.8, coast: 0.42 }; // at so many of the sites
const HERE = [['thrown', 0.3], ['log', 0.42], ['stump', 0.28]], WASHED = [['snag', 0.42], ['pole', 0.36], ['giant', 0.22]];
export const FAR = 190;          // m, no farther off are any drawn

/** One of a list of [what, share]. */
const pick = (list, s) => { let left = s; return (list.find(([, share]) => (left -= share) < 0) ?? list.at(-1))[0]; };

/** Lays a trunk so long from (x, z) on, in a direction, that sinks in a bit: how high its near end then lies, m, and how much it rises on a metre; or null, if too much of it would hang in the air. */
function rest(x, z, way, long, sort, hangs, sinks) {
  const c = Math.cos(way), s = Math.sin(way), many = 11, heavy = 4;
  const lies = Array.from({ length: many }, (_, n) => land.survey(x + long * n / (many - 1) * c, z + long * n / (many - 1) * s)[0]), high = lies.map((h, n) => h - lifted(sort, n / (many - 1)) * long);
  let rests = [-Infinity];         // on two places, one on either side of where it is in balance: on those between which it lies highest
  for (let a = 0; a <= heavy; a++) for (let b = heavy + 1; b < many; b++) {
    const rise = (high[b] - high[a]) / (b - a), at = high[a] + rise * (heavy - a);
    if (at > rests[0]) rests = [at, rise];
  }
  const [at, rise] = rests, most = Math.max(...high.map((h, n) => at + rise * (n - heavy) - h)), pitch = rise * (many - 1) / long;
  return most > hangs || Math.abs(pitch) > 0.5 ? null : { ground: at - rise * heavy - Math.min(0.3 * most, sinks), pitch, low: Math.min(...lies) };
}

/** How near something comes to a line that begins at (x, z), m. */
function off(px, pz, x, z, way, long) {
  const c = Math.cos(way), s = Math.sin(way), a = Math.min(long, Math.max(0, (px - x) * c + (pz - z) * s));
  return Math.hypot(px - x - a * c, pz - z - a * s);
}

/** How far what its roots hold stands out from its butt, as a share of its length. */
const spread = (sort) => (sort === 'stump' ? 0 : LAIN[sort].plate ?? 0.6 * (LAIN[sort].roots[1] ?? 0));

/** Whether it has room there: no tree, no path, and nothing worth walking to is in its way. */
function free(x, z, way, long, sort) {
  const c = Math.cos(way), s = Math.sin(way), broad = LAIN[sort].thick[0] * long, wide = Math.max(broad, spread(sort) * long);
  if (!room(x + long / 2 * c, z + long / 2 * s) || !room(x, z)) return false;
  for (let d = 0; d <= long; d += 1.4) if (offWay(x + d * c, z + d * s) < 1.7 + broad) return false;
  const ci = Math.round(x / TREES), cj = Math.round(z / TREES);
  for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (const tree of groveAt(i, j)) {
    if (off(tree.x, tree.z, x, z, way, long) < 0.45 + broad + 0.04 * tree.tall || Math.hypot(tree.x - x, tree.z - z) < 0.6 + wide) return false;
  }
  return true;
}

/** What lies at such a site, or null. */
function drop(i, j) {
  const draw = (n) => scatter(i * 5.77 + j * 12.93 + n * 4.71 + 40), x0 = SPACING * (i + 0.9 * (draw(1) - 0.5)), z0 = SPACING * (j + 0.9 * (draw(2) - 0.5));
  const inside = lands(x0, z0)[WOOD] > 0.45, [least, most] = STORM;
  if (draw(3) > (inside ? FOUND.wood : FOUND.coast)) return null;
  const sort = pick(inside ? HERE : WASHED, draw(4)), { long: [short, tall], thick: [thick, left], moss } = LAIN[sort], long = short + (tall - short) * draw(5), own = TAU * draw(6);
  let place = inside ? { x: x0, z: z0 } : slide([x0, z0], least + (most - least) * draw(7) ** 1.6, [0.012, 0.3], 0.7 * SPACING);
  if (!place || !inside && coastal(place.x, place.z) < 0.6) return null;
  for (let n = 0; n < (inside ? 9 : 5); n++) {
    const along = inside ? TAU * draw(20 + n) : Math.atan2(place.slope[0], -place.slope[1]) + (draw(9) < 0.5 ? Math.PI : 0) + 1.1 * (draw(20 + n) - 0.5) * (1 + n / 3);
    const [x, z] = inside ? [place.x + 3 * n * Math.cos(2.4 * n), place.z + 3 * n * Math.sin(2.4 * n)] : [place.x - long / 2 * Math.cos(along), place.z - long / 2 * Math.sin(along)];
    const [here, dx, dz] = land.survey(x, z), steep = Math.hypot(dx, dz);
    const lies = sort === 'stump' ? steep < 0.4 && { ground: here - 0.02, pitch: steep, low: here } : rest(x, z, along, long, sort, inside ? 0.3 : 0.16, thick * left * long);
    if (!lies || inside && lands(x, z)[WOOD] < 0.5 || lies.low < (inside ? Math.max(rests(x, z)[0] + 0.1, 0.4) : least - 0.12) || !free(x, z, along, long, sort)) continue;
    return { x, z, ...lies, survey: here, sort, kind: KINDS + SORTS.indexOf(sort), lies: true, alive: false, tall: long, turned: sort === 'stump' ? Math.atan2(dz, dx) : along, flips: draw(10) < 0.5 ? -1 : 1, own, pick: draw(11), moss: moss * (0.55 + 0.45 * draw(12)), wind: 0 };
  }
  return null;
}

const sites = new Map();
/** What lies at site (i, j) of the lattice, if anything. */
export function logAt(i, j) {
  const key = i * 1e5 + j;
  if (!sites.has(key)) sites.set(key, drop(i, j));
  return sites.get(key);
}

/** All of it within some metres, in no order. `fresh`: at most so many sites are worked out at once. */
export function logsNear(x, z, within, fresh = Infinity) {
  const found = [], n = Math.ceil(within / SPACING) + 1, ci = Math.round(x / SPACING), cj = Math.round(z / SPACING);
  for (let r = 0; r <= n; r++) for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j += Math.abs(i - ci) === r ? 1 : Math.max(1, 2 * r)) {
    if (!sites.has(i * 1e5 + j) && fresh-- <= 0) continue;
    const log = logAt(i, j);
    if (log && Math.hypot(log.x - x, log.z - z) < within) found.push(log);
  }
  return found;
}

/** Where a place at (px, pz) is on it, as shares of its length: along it, and to its side; and what its trunk is like there: [x, y, z, how thick]. */
function on(log, px, pz) {
  const c = Math.cos(log.turned), s = Math.sin(log.turned), a = (px * c + pz * s) / log.tall, b = (pz * c - px * s) * log.flips / log.tall, { line } = timber.forms[log.kind];
  if (log.sort === 'stump') return { a, b, trunk: line[3] };
  let k = 1;
  while (k < line.length - 1 && line[k][0] < a) k++;
  const [p, q] = [line[k - 1], line[k]], f = Math.min(1, Math.max(0, (a - p[0]) / (q[0] - p[0] || 1)));
  return { a, b, trunk: p.map((v, n) => v + (q[n] - v) * f) };
}

/** How high the top of it is at an offset (px, pz) from its near end, over that; none: −∞. */
export function topOf(log, px, pz) {
  if (!timber.texture) return -Infinity;
  const { a, b, trunk: [x, y, z, thick] } = on(log, px, pz);
  if (log.sort === 'stump') return Math.hypot(a - x, b - z) < thick ? (y + a * log.pitch) * log.tall : -Infinity;
  const aside = b - z;
  return a < 0 || a > 1 || Math.abs(aside) > 0.96 * thick ? -Infinity : (y + Math.sqrt(thick * thick - aside * aside) + a * log.pitch) * log.tall;
}

/** What of it is in the way of whoever cannot climb, as [x, z, girth]…, offsets from its near end, m; `roots`: only those that stand up. */
export function solidOf(log, roots) {
  if (!timber.texture) return [];
  const { line } = timber.forms[log.kind], c = Math.cos(log.turned), s = Math.sin(log.turned), wide = spread(log.sort), place = (x, z, girth) => [(x * c - z * log.flips * s) * log.tall, (x * s + z * log.flips * c) * log.tall, girth * log.tall];
  const plate = !wide ? [] : [-0.75, -0.38, 0, 0.38, 0.75].map((n) => place(0.004, line[0][2] + n * wide, 0.3 * wide));
  if (roots) return plate;
  if (log.sort === 'stump') return [place(line[0][0], line[0][2], line[3][3])];
  return plate.concat(Array.from({ length: Math.ceil(log.tall / 0.5) }, (_, n, all = Math.ceil(log.tall / 0.5)) => { const [x, , z, thick] = line[Math.round((n + 0.5) / all * (line.length - 1))]; return place(x, z, thick + 0.02); }));
}
