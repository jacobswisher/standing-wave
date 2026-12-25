// What lies in the sand: nearly all of it trash, now and then something good, and the detector
// must tell the truth about it, as far as a real one could.
import { around, collection, describe, KEEPER, listen, pouch, take, TRASH, TREASURE } from '../src/buried.js';
import { FORMS } from '../src/forms.js';
import { GLYPHS } from '../src/spectra.js';
import { land, landWaves } from '../src/world.js';

let failed = 0;
const check = (name, ok, detail = '') => {
  failed += !ok;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail && ` (${detail})`}`);
};
const stand = (x, z) => { landWaves.observe(x, z, 0); return { x, z }; };

// survey a square kilometre in tiles
const things = [], TILE = 28;
for (let x = -500; x < 500; x += TILE) for (let z = -200; z < 800; z += TILE) {
  const you = stand(x, z);
  for (const thing of around(you, you, TILE)) {
    if (Math.max(Math.abs(thing.x - x), Math.abs(thing.z - z)) >= TILE / 2) continue;
    things.push([thing, listen({ x: thing.x, z: thing.z }, you, 0)]);
  }
}
const share = (kind) => 100 * things.filter(([thing]) => thing.kind === kind).length / things.length;
const [trash, kept, treasure] = [TRASH, KEEPER, TREASURE].map(share);
check('most of it is trash', trash > 80 && trash < 90, `${trash.toFixed(1)} % of ${things.length}`);
check('some of it is worth keeping, a little is treasure', kept > 8 && treasure > 2 && treasure < 6,
  `${kept.toFixed(1)} % and ${treasure.toFixed(1)} %`);

const names = new Set(things.map(([thing]) => thing.name)), tools = ['coil', 'rod', 'grip', 'pod', 'trowel', 'needle'];
const shapes = Object.keys(FORMS).filter((name) => !tools.includes(name));
check('everything has a shape, and every shape can be found',
  names.size === shapes.length && shapes.every((name) => names.has(name)), `${names.size} things`);

const heard = things.filter(([, { level }]) => level > 0.2).length / things.length;
check('right above a thing, the detector nearly always hears it', heard > 0.9, `${(100 * heard).toFixed(0)} %`);
const read = (name) => things.filter(([thing, { level }]) => thing.name === name && level > 0.4).map(([, { id }]) => id).sort((a, b) => a - b);
const middle = (name) => { const ids = read(name); return ids[ids.length >> 1]; };
check('iron reads below zero, foil low, silver high',
  middle('nail') < 0 && middle('scrap of foil') < 8 && middle('teaspoon') > 24,
  ['nail', 'scrap of foil', 'ring pull', 'gold ring', 'coin', 'teaspoon'].map((name) => `${name} ${middle(name)}`).join(', '));
check('no number tells a gold ring from a ring pull',
  read('gold ring').filter((id) => read('ring pull').includes(id)).length > read('gold ring').length / 4);

const off = (name) => things.filter(([thing, { level }]) => thing.name === name && level > 0.3)
  .map(([thing, { deep }]) => 100 * (deep - thing.deep)).sort((a, b) => a - b);
const typical = (name) => { const all = off(name); return all[all.length >> 1]; }, coins = off('coin').map(Math.abs);
check('the gauge tells how deep a coin lies', coins.filter((cm) => cm < 1.5).length > 0.9 * coins.length, `${coins.length} coins, ${Math.max(...coins).toFixed(1)} cm off at worst`);
check('and is as wrong about the rest as a real one', typical('crushed can') < -4 && typical('scrap of foil') > 1,
  ['crushed can', 'pocket watch', 'gold ring', 'scrap of foil'].map((name) => `${name} ${typical(name).toFixed(1)} cm`).join(', '));

const deep = things.filter(([{ deep }, { level }]) => deep > 0.18 && level > 0.05 && level < 0.9);
const gain = deep.map(([thing, { level }]) => listen({ x: thing.x, z: thing.z }, stand(thing.x, thing.z), 0, { damp: 1 }).level - level).sort((a, b) => a - b);
check('after rain it hears a little deeper', gain[gain.length >> 1] > 0.04 && gain[gain.length >> 1] < 0.15, `what lies deep sounds ${(100 * gain[gain.length >> 1]).toFixed(0)} % louder`);

// ten minutes of strolling along the shore, swinging the coil as detector.js does
let signals = 0, x = -16, z = 340, yaw = 1;
const done = new Set(), MINUTES = 10, STEP = 1 / 20;
for (let t = 0; t < MINUTES * 60; t += STEP) {
  const you = stand(x, z), height = land.at(-3 * Math.sin(yaw), -3 * Math.cos(yaw))[0];
  if (height < -0.2 || height > 1.8) yaw += 0.8 * STEP; // neither into the sea nor up the dunes
  x -= 1.5 * STEP * Math.sin(yaw);
  z -= 1.5 * STEP * Math.cos(yaw);
  const heading = yaw + 0.42 * Math.sin(Math.PI * 1.5 * t / 1.05 / 2);
  const coil = { x: x - 2.1 * Math.sin(heading), z: z - 2.1 * Math.cos(heading) };
  if (listen(coil, you, t).level < 0.35) continue;
  for (const { key } of around(coil, you, 0.4)) if (!done.has(key)) { done.add(key); signals++; }
}
check('a stroll brings a signal every now and then', signals > MINUTES && signals < MINUTES * 6,
  `one every ${(MINUTES * 60 / signals).toFixed(0)} s`);

// what is said about a thing when it comes out of the sand is what the cloth says ever after
const you = stand(-16, 340), all = around(you, you, 90).filter(({ kind }) => kind !== TRASH), said = {};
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
const strange = new Set(things.flatMap(([{ name, notes, after = [], missed = '' }]) => [name, ...notes, ...after, missed]).flatMap((text) => [...text]).filter((letter) => letter !== ' ' && !GLYPHS[letter]));
check('there is a letter for everything that is said', !strange.size, [...strange].join(' '));

// whoever comes back with a pouch from before each find was kept by itself loses nothing
const found = Object.fromEntries(Object.entries(said).map(([name, stories]) => [name, stories.length]));
globalThis.localStorage = { getItem: () => JSON.stringify({ dug: all.map(({ key }) => key), found: { ...found, 'ring pull': 3 } }), setItem() {} };
const { collection: old } = await import('../src/buried.js?later');
check('an old pouch still has everything in it', old().every(({ name, stories }) => stories.length === (found[name] ?? 0) && stories.every(Boolean)), `${all.length} finds`);

process.exit(failed ? 1 : 0);
