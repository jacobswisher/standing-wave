// How fine the picture is: as fine as this device can paint in time, and no worse a beginning than the last time.
import assert from 'node:assert/strict';

const kept = new Map();
globalThis.localStorage = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) };
const { makePace } = await import('../src/pace.js');
let failed = 0;
const check = (name, act) => { try { act(); console.log(`ok   ${name}`); } catch (error) { failed++; console.log(`FAIL ${name}: ${error.message.split('\n')[0]}`); } };

/** A device that needs `rest` seconds for a frame, and `all` for a whole picture. Lets it paint for some seconds, and tells how fine the picture was all along. */
function paint(pace, { rest, all }, seconds) {
  const seen = [];
  for (let t = 0; t < seconds;) {
    const took = Math.max(1 / 60, rest + all * pace.quality ** 2);
    pace.lap(took);
    t += took;
    if (seen.at(-1) !== pace.quality) seen.push(pace.quality);
  }
  return seen;
}

check('a quick device keeps the finest picture', () => { kept.clear(); assert.deepEqual(paint(makePace(), { rest: 0.004, all: 0.006 }, 60), [1]); });
check('a slow one finds what it can do within seconds, and dares more only now and then', () => {
  kept.clear();
  const pace = makePace(), first = paint(pace, { rest: 0.002, all: 0.03 }, 6), [found] = first.slice(-1);
  assert.ok(found > 0.55 && found < 0.8 && first.length < 4, `${first}`);
  const later = paint(pace, { rest: 0.002, all: 0.03 }, 300);
  assert.ok(later.length < 9 && later.filter((q) => q > found).every((q) => q < 1.3 * found), `${later}`);
  assert.equal(pace.quality, found);
});
check('the next visit begins with that', () => {
  const found = Number(kept.get('standing-wave fine'));
  assert.ok(found > 0.55 && found < 0.8, `${found}`);
  assert.equal(makePace().quality, found);
  assert.equal(makePace(() => 0.5).quality, 0.5);
});
check('what it only tries is not kept', () => {
  kept.clear();
  const pace = makePace(), all = new Set();
  for (let t = 0; t < 120; t++) { paint(pace, { rest: 0.002, all: 0.03 }, 1); all.add(kept.get('standing-wave fine')); }
  assert.ok(all.size <= 3, `${[...all]}`);
});
check('where nothing may be kept it looks for it again', () => {
  const { localStorage } = globalThis;
  globalThis.localStorage = { getItem() { throw new Error('no'); }, setItem() { throw new Error('no'); } };
  const pace = makePace();
  assert.equal(pace.quality, 1);
  assert.ok(paint(pace, { rest: 0.002, all: 0.03 }, 6).at(-1) < 0.8);
  globalThis.localStorage = localStorage;
});
check('and what is kept there may be nonsense', () => {
  for (const [nonsense, wanted] of [['x', 1], ['-3', 0.3], ['0', 1], ['7', 1], ['NaN', 1]]) { kept.set('standing-wave fine', nonsense); assert.equal(makePace().quality, wanted, nonsense); }
});
process.exit(failed ? 1 : 0);
