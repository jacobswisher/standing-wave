// What lies in the sand: nearly all of it trash, now and then something good, and the detector
// must tell the truth about it, as far as a real one could.
import { around, collection, describe, KEEPER, listen, pouch, take, TRASH, TREASURE } from '../src/buried.js';
import { dregsAt } from '../src/dregs.js';
import { FORMS } from '../src/forms.js';
import { hours } from '../src/hours.js';
import { GLYPHS } from '../src/spectra.js';
import { land } from '../src/world.js';

let failed = 0;
const check = (name, ok, detail = '') => {
  failed += !ok;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail && ` (${detail})`}`);
};

// survey a square kilometre in tiles
const things = [], TILE = 28;
for (let x = -500; x < 500; x += TILE) for (let z = -200; z < 800; z += TILE) for (const thing of around({ x, z }, TILE)) {
  if (Math.max(Math.abs(thing.x - x), Math.abs(thing.z - z)) < TILE / 2) things.push([thing, listen(thing, 0)]);
}
// what is left of ships and houses under the beach lies there for a reason (see marks.cjs)
const remains = things.filter(([{ key }]) => Number(key.split(',')[2]) >= 1000);
for (const one of remains) things.splice(things.indexOf(one), 1);
// and some of it is only found after a storm (see storm.cjs)
hours.time += 420;
for (const { x, z, reach } of dregsAt(0, 300, 700)) remains.push(...around({ x, z }, reach).filter(({ key }) => Number(key.split(',')[2]) >= 1e6).map((thing) => [thing, listen(thing, 0)]));
hours.time -= 420;
const share = (kind) => 100 * things.filter(([thing]) => thing.kind === kind).length / things.length;
const [trash, kept, treasure] = [TRASH, KEEPER, TREASURE].map(share);
check('most of it is trash', trash > 80 && trash < 90, `${trash.toFixed(1)} % of ${things.length}`);
check('some of it is worth keeping, a little is treasure', kept > 8 && treasure > 2 && treasure < 6,
  `${kept.toFixed(1)} % and ${treasure.toFixed(1)} %`);

// and some of it lies only in other lands: what is lost beside their paths, their places and their ponds
const elsewhere = [];
for (const [x, z] of [[-923, 1189], [-1367, 960], [-1250, 1250], [123, 2406], [-73, 1982], [345, 2145], [-106, 1173], [-469, 1363], [721, 1168], [966, 1144], [1000, 1200], [1115, 1246], [-1610, 1953], [-1237, 2008], [-1190, 2110], [-1136, 2406], [923, 706], [694, 364], [1073, 310]]) {
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) elsewhere.push(...around({ x: x + TILE * i, z: z + TILE * j }, TILE).map((thing) => [thing]));
}
const names = new Set([...things, ...remains, ...elsewhere].map(([thing]) => thing.name)), tools = ['coil', 'rod', 'grip', 'pod', 'trowel', 'needle', 'peg'];
const shapes = Object.keys(FORMS).filter((name) => !tools.includes(name));
check('everything has a shape, and every shape can be found',
  names.size === shapes.length && shapes.every((name) => names.has(name)), `${names.size} things`);

const heard = things.filter(([, { level }]) => level > 0.2).length / things.length;
check('right above a thing, the detector nearly always hears it', heard > 0.9, `${(100 * heard).toFixed(0)} %`);
const alone = things.filter(([thing]) => around(thing).length === 1); // nothing else answers with it
// how far off it still sounds: faintly, half a step to the side; loudly only where it lies
const far = (least) => alone.map(([one]) => { let r = 0; while (r < 1.2 && [0, 2, 4].reduce((sum, a) => sum + listen({ x: one.x + r * Math.cos(a), z: one.z + r * Math.sin(a) }, a).level / 3, 0) > least) r += 0.02; return r; }).sort((a, b) => a - b);
const [faint, loud] = [0.25, 0.6].map((least) => { const all = far(least); return all[all.length >> 1]; });
check('it hears most things from a forearm away, but loudly only where they lie', faint > 0.33 && faint < 0.45 && loud > 0.08 && loud < 0.22, `${(100 * faint).toFixed(0)} cm faintly, ${(100 * loud).toFixed(0)} cm loudly`);
const read = (name) => alone.filter(([thing, { level }]) => thing.name === name && level > 0.4).map(([, { id }]) => id).sort((a, b) => a - b);
const middle = (name) => { const ids = read(name); return ids[ids.length >> 1]; };
check('iron reads below zero, foil low, silver high',
  middle('nail') < 0 && middle('scrap of foil') < 8 && middle('teaspoon') > 24,
  ['nail', 'scrap of foil', 'ring pull', 'gold ring', 'coin', 'teaspoon'].map((name) => `${name} ${middle(name)}`).join(', '));
check('no number tells a gold ring from a ring pull',
  read('gold ring').filter((id) => read('ring pull').includes(id)).length > read('gold ring').length / 4);

const off = (name) => alone.filter(([thing, { level }]) => thing.name === name && level > 0.3)
  .map(([thing, { deep }]) => 100 * (deep - thing.deep)).sort((a, b) => a - b);
const typical = (name) => { const all = off(name); return all[all.length >> 1]; }, coins = off('coin').map(Math.abs);
check('the gauge tells how deep a coin lies', coins.filter((cm) => cm < 1.5).length > 0.9 * coins.length, `${coins.length} coins, ${Math.max(...coins).toFixed(1)} cm off at worst`);
check('and is as wrong about the rest as a real one', typical('crushed can') < -4 && typical('scrap of foil') > 1,
  ['crushed can', 'pocket watch', 'gold ring', 'scrap of foil'].map((name) => `${name} ${typical(name).toFixed(1)} cm`).join(', '));

const deep = alone.filter(([{ deep }, { level }]) => deep > 0.18 && level > 0.05 && level < 0.9);
const gain = deep.map(([thing, { level }]) => listen(thing, 0, { damp: 1 }).level - level).sort((a, b) => a - b);
check('after rain it hears a little deeper', gain[gain.length >> 1] > 0.04 && gain[gain.length >> 1] < 0.15, `what lies deep sounds ${(100 * gain[gain.length >> 1]).toFixed(0)} % louder`);

// ten minutes of strolling along the shore, swinging the coil as detector.js does
let signals = 0, x = -16, z = 340, yaw = 1;
const done = new Set(), MINUTES = 10, STEP = 1 / 20;
for (let t = 0; t < MINUTES * 60; t += STEP) {
  const [height] = land.survey(x - 3 * Math.sin(yaw), z - 3 * Math.cos(yaw));
  if (height < -0.2 || height > 1.8) yaw += 0.8 * STEP; // neither into the sea nor up the dunes
  x -= 1.5 * STEP * Math.sin(yaw);
  z -= 1.5 * STEP * Math.cos(yaw);
  const heading = yaw + 0.42 * Math.sin(Math.PI * 1.5 * t / 1.05 / 2);
  const coil = { x: x - 2.1 * Math.sin(heading), z: z - 2.1 * Math.cos(heading) };
  if (listen(coil, t).level < 0.35) continue;
  for (const { key } of around(coil, 0.4)) if (!done.has(key)) { done.add(key); signals++; }
}
check('a stroll brings a signal every now and then', signals > MINUTES && signals < MINUTES * 6,
  `one every ${(MINUTES * 60 / signals).toFixed(0)} s`);

// some things were not lost alone
const lost = ({ key }) => key.split(',', 2).join(), together = Object.values(Object.groupBy(things.map(([thing]) => thing), lost)).filter((some) => some.length > 1);
const COIN = /^((nickel )?coin|silver penny)$/, spills = together.filter((some) => some.every(({ name }) => COIN.test(name))), purses = spills.filter(([{ name }]) => name === 'silver penny'), hidden = together.filter((some) => !spills.includes(some));
const wide = (some) => Math.max(...some.flatMap((a) => some.map((b) => Math.hypot(a.x - b.x, a.z - b.z))));
const change = things.filter(([{ name }]) => /^(nickel )?coin$/.test(name)), lies = change.filter(([thing]) => spills.some((some) => some.includes(thing))).length / change.length;
check('many a coin has others beside it, out of the same pocket', lies > 0.2 && lies < 0.6 && spills.every((some) => some.length < 7 && wide(some) < 0.7), `${(100 * lies).toFixed(0)} %, ${spills.length} pockets, ${purses.length} purses`);
check('a purse of old silver is a rare thing', purses.length > 5 && purses.length < spills.length / 5);
const pocket = spills.find((some) => some.length > 2), [penny, ...rest] = pocket;
pouch.dug.add(penny.key);
check('one of them is found, and the others go on singing', rest.every((coin) => around(coin).some(({ key }) => key === coin.key)) && !around(penny).some(({ key }) => key === penny.key) && listen(rest[0], 0).level > 0.35);
const swing = (at) => Array.from({ length: 24 }, (_, n) => listen({ x: at.x + 0.05 * Math.sin(n), z: at.z }, n / 8)).filter(({ level }) => level > 0.3).map(({ id }) => id);
const spread = (ids) => Math.max(...ids) - Math.min(...ids), masked = hidden.map((some) => { // with the iron, and once that is gone
  const iron = some.find(({ id }) => id < 0), good = some.find((one) => one !== iron), before = swing(good);
  pouch.dug.add(iron.key);
  const after = swing(good), lone = around(good).length === 1;
  pouch.dug.delete(iron.key);
  return { good, iron, before, after, lone };
}).filter(({ before, after, lone }) => lone && before.length > 20 && after.length > 20);
const jumps = masked.filter(({ before }) => spread(before) > 5).length / masked.length, calm = masked.filter(({ after, good }) => after.every((id) => Math.abs(id - good.id) < (good.edge ? 9 : 2))).length / masked.length;
check('iron hides something good now and then', hidden.every((some) => some.some(({ id }) => id < 0) && some.some(({ kind }) => kind !== TRASH)) && hidden.length < 0.05 * things.length, `${hidden.length} of ${things.length}`);
check('then the number jumps about, until the iron is out', jumps > 0.7 && calm > 0.95, `${(100 * jumps).toFixed(0)} %, ${masked[0].good.name}: ${masked[0].before.slice(0, 7).join(' ')}, then ${masked[0].after.slice(0, 5).join(' ')}`);
pouch.dug.clear();

// what is said about a thing when it comes out of the sand is what the cloth says ever after
const you = { x: -16, z: 340 }, all = around(you, 90).filter(({ kind }) => kind !== TRASH), said = {};
for (const thing of all) {
  take(thing);
  (said[thing.name] ??= []).push(describe(thing, pouch.kept.slice(0, -1)));
}
const told = collection().filter(({ stories }) => stories.length);
check('the cloth tells the story you heard when you dug it up', told.length > 20 && told.every(({ name, stories }) => `${stories}` === `${said[name]}`) && told.length === Object.keys(said).length,
  `${all.length} finds of ${told.length} kinds`);
const [key, lock] = ['old key', 'padlock'].map((one) => things.find(([{ name }]) => name === one)[0]);
check('and some of them know each other', describe(lock, [['old key', '1,1']]) === lock.after[1] && lock.notes.includes(describe(lock)) && lock.notes.includes(describe(lock, [['old key', '1,1'], ['padlock', '2,2']]))
  && describe(key, [['padlock', '1,1']]) === key.after[1], describe(lock, [['old key', '1,1']]));
const nails = remains.filter(([{ name }]) => name === 'clench nail').slice(0, 12).map(([nail]) => nail), row = nails.map((nail, n) => describe(nail, nails.slice(0, n).map(({ name, key }) => [name, key])));
check('of a ship each nail has something new to say, at first', new Set(row.slice(0, 8)).size === 8 && row.every((note, n) => !n || note !== row[n - 1]), row[4]);
const lines = [...new Set([...things, ...remains, ...elsewhere].flatMap(([{ name, notes, after = [], lump = '' }]) => [name, ...notes, ...after, lump]))], strange = new Set(lines.flatMap((text) => [...text]).filter((letter) => letter !== ' ' && !GLYPHS[letter]));
check('there is a letter for everything that is said', !strange.size, [...strange].join(' '));
// where the rest of it lies, or what else, is for the detector to tell
const hints = lines.filter((text) => /\b(dig|detector|steps|paces|metres|to the (north|south|east|west)|deeper|nearby|look for|search|more of (it|them)|still (here|lies|lie)|was lost here)\b/.test(text));
check('no find tells you where to dig for the next', !hints.length, hints.join('; ') || `${lines.length} lines`);

// whoever comes back with a pouch from before each find was kept by itself loses nothing
const found = Object.fromEntries(Object.entries(said).map(([name, stories]) => [name, stories.length]));
globalThis.localStorage = { getItem: () => JSON.stringify({ dug: all.map(({ key }) => key), found: { ...found, 'ring pull': 3 } }), setItem() {} };
const { collection: old } = await import('../src/buried.js?later');
check('an old pouch still has everything in it', old().every(({ name, stories }) => stories.length === (found[name] ?? 0) && stories.every(Boolean)), `${all.length} finds`);

process.exit(failed ? 1 : 0);
