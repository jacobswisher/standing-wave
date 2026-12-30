// Looks at all fallen wood on the island: whether it lies on the ground, where it belongs, and in nobody's way.
import { register } from 'node:module';

const three = new URL('../vendor/three.module.min.js', import.meta.url).href; // what the import map in index.html tells a browser
register(`data:text/javascript,${encodeURIComponent(`export const resolve = (name, context, next) => (name === 'three' ? { url: '${three}', shortCircuit: true } : next(name, context));`)}`);
globalThis.matchMedia = () => ({ matches: false });
const load = (name) => import(`../src/${name}.js`);
const [{ logAt, solidOf, topOf }, { groveAt }, { SPACING }, { landOf, coastal }, { offWay, hasWays }, { land }, { placesNear }, { BOUGHS, fell, timber }, { LAIN }] = await Promise.all(['logs', 'grove', 'forest', 'isle', 'ways', 'world', 'places', 'boughs', 'trunks'].map(load));

const results = [];
function check(name, passed, detail = '') {
  results.push(passed);
  console.log(`${passed ? 'ok  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
}

check('none has more roots and boughs than there is room for', Object.values(LAIN).every(({ roots, boughs }) => roots[0] + boughs[0] <= BOUGHS), Object.entries(LAIN).map(([name, { roots, boughs }]) => `${name} ${roots[0] + boughs[0]}`).join(', '));
for (const _ of fell());           // how each of them is built
const all = [];
for (let i = -50; i <= 44; i++) for (let j = -10; j <= 68; j++) { const log = logAt(i, j); if (log) all.push(log); }
const count = (list, what) => list.reduce((sum, one) => ({ ...sum, [what(one)]: (sum[what(one)] ?? 0) + 1 }), {}), told = (counts) => Object.entries(counts).map(([name, n]) => `${n} ${name}`).join(', ');
const inside = all.filter(({ moss }) => moss > 0), washed = all.filter(({ moss }) => !moss);
check('trunks lie in the wood, and the sea has washed up others', inside.length > 150 && washed.length > 150, `${told(count(all, ({ sort }) => sort))}`);
check('each where it belongs', inside.every(({ x, z }) => landOf(x, z) === 'wood') && washed.every(({ x, z }) => coastal(x, z) > 0.4), told(count(all, ({ x, z }) => landOf(x, z))));
check('the same every time', logAt(-1, 8)?.x === (await import('../src/logs.js')).logAt(-1, 8)?.x);

// how far its trunk is off the ground, from one end to the other
let gap = 0, under = 9, near = 9, path = 99, place = 99, high = 0;
for (const log of all) {
  const c = Math.cos(log.turned), s = Math.sin(log.turned), { line } = timber.forms[log.kind];
  if (log.sort === 'stump') { high = Math.max(high, topOf(log, line[3][0] * log.tall * c, line[3][0] * log.tall * s)); continue; }
  let least = 9, over = 9;
  for (let n = 3; n < line.length - 3; n++) {
    const [a, y, , thick] = line[n], x = log.x + a * log.tall * c, z = log.z + a * log.tall * s, [ground] = land.survey(x, z), foot = log.ground + (y - thick + a * log.pitch) * log.tall;
    least = Math.min(least, foot - ground);
    if (log.sort !== 'thrown' || a < 0.9) over = Math.min(over, topOf(log, a * log.tall * c - line[n][2] * log.flips * log.tall * s, a * log.tall * s + line[n][2] * log.flips * log.tall * c) + log.ground - ground);
    if (hasWays(x, z)) path = Math.min(path, offWay(x, z) - thick * log.tall);
  }
  gap = Math.max(gap, least);
  under = Math.min(under, over);
  log.over = over;
  place = Math.min(place, placesNear(log.x, log.z, 60)[0]?.away ?? 99);
  const ci = Math.round(log.x / SPACING), cj = Math.round(log.z / SPACING);
  for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (const tree of groveAt(i, j)) {
    const dx = tree.x - log.x, dz = tree.z - log.z, a = Math.min(log.tall, Math.max(0, dx * c + dz * s));
    near = Math.min(near, Math.hypot(dx - a * c, dz - a * s) - 0.02 * tree.tall);
  }
}
check('all of them touch the ground', gap < 0.02, `at most ${(100 * gap).toFixed(0)} cm over it`);
check('and none is buried, but for a top of a pine', under > 0.03, `the least of any stands out by ${(100 * under).toFixed(0)} cm`);
check('none lies in a tree, on a path or at a place', near > 0.3 && path > 1.4 && place > 12, `${near.toFixed(2)} m, ${path.toFixed(1)} m, ${place.toFixed(0)} m`);
const lying = all.filter(({ sort }) => sort !== 'stump');
check('over nearly all of them you can step somewhere', lying.filter(({ over }) => over < 0.45).length > 0.97 * lying.length, `${lying.filter(({ over }) => over >= 0.45).length} of ${lying.length} you have to walk around`);

// walk against them, as the game does: over a trunk, along on one, and against the earth that hangs in its roots
const { makeWalker, EYE } = await load('walker'), { makeTrees } = await load('trees'), DT = 1 / 40, trees = makeTrees();
function walk(from, yaw, seconds) {
  const { you, step } = makeWalker({ ...from, yaw });
  let high = 0, aloft = 0;
  trees.gather(you.x, you.z, 0);
  for (let t = 0; t < seconds; t += DT) {
    trees.gather(you.x, you.z, t);
    step({ ahead: 1, aside: 0, turn: 0, tilt: 0 }, DT, t, 0, trees.near.concat(trees.solid(true)), trees.floor);
    if (you.aloft) { high = Math.max(high, you.eye - EYE); aloft += DT; }
  }
  return { you, high, aloft };
}
/** A place on such a trunk: a share of its length along it, and so many metres to its side. */
const beside = (log, a, b) => ({ x: log.x + a * log.tall * Math.cos(log.turned) - b * Math.sin(log.turned), z: log.z + a * log.tall * Math.sin(log.turned) + b * Math.cos(log.turned) });
const reached = (log, { x, z }) => [((x - log.x) * Math.cos(log.turned) + (z - log.z) * Math.sin(log.turned)) / log.tall, (z - log.z) * Math.cos(log.turned) - (x - log.x) * Math.sin(log.turned)];
const some = (sort, many = 6) => all.filter((log) => log.sort === sort).filter((_, n, list) => n % Math.ceil(list.length / many) === 0);
const over = ['pole', 'snag', 'log', 'giant', 'thrown'].map((sort) => {
  const tries = some(sort).map((log) => { const { you, aloft } = walk(beside(log, 0.78, 2.5), Math.atan2(-Math.sin(log.turned), Math.cos(log.turned)), 2.6), [, b] = reached(log, you); return { across: b < -1, aloft }; });
  return { sort, tries: tries.length, across: tries.filter((one) => one.across).length, felt: tries.filter((one) => one.aloft > 0.02).length };
});
check('you can step over a trunk, and feel it under your feet', over.every(({ tries, across, felt }) => across === tries && felt >= tries - 1), over.map(({ sort, tries, across, felt }) => `${sort} ${across} of ${tries}, ${felt} of them felt`).join('; ')); // (a thin one on a steep slope may be gone between two steps)
const balance = some('thrown').map((log) => { const { you, aloft } = walk(beside(log, 1.06, 0), Math.atan2(Math.cos(log.turned), Math.sin(log.turned)), 1.2 + log.tall / 3); return [aloft, ...reached(log, you), log.tall]; });
check('or walk along on it', balance.filter(([aloft]) => aloft > 1.2).length > 0.6 * balance.length, balance.map(([aloft]) => `${aloft.toFixed(1)} s`).join(', '));
const plates = some('thrown', 8).map((log) => { const { you } = walk(beside(log, -0.25, 0.3), Math.atan2(-Math.cos(log.turned), -Math.sin(log.turned)), 3); const [a, b] = reached(log, you); return a > 0.01 && Math.abs(b) < 0.06 * log.tall ? 1 : 0; });
check('but not through the earth in its roots', plates.every((through) => !through), `${plates.length} tries`);
check('whoever does not climb finds them solid', all.every((log) => solidOf(log).length && solidOf(log).flat().every(Number.isFinite)));
process.exit(results.every(Boolean) ? 0 : 1);
