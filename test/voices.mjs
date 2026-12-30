// Listens to every land at every hour: whether each has the voices that belong there, whether those fall silent when somebody comes near or
// when it rains, whether they still live where they lived, and whether a song is made of nothing but numbers.
import { register } from 'node:module';

const three = new URL('../vendor/three.module.min.js', import.meta.url).href; // what the import map in index.html tells a browser
register(`data:text/javascript,${encodeURIComponent(`export const resolve = (name, context, next) => (name === 'three' ? { url: '${three}', shortCircuit: true } : next(name, context));`)}`);
globalThis.matchMedia = () => ({ matches: false });
const load = (name) => import(`../src/${name}.js`);
const [{ makeVoices, SAYS }, { TOLD }, { TOLD: SHY }, { score, SONGS }, { hours }, { land }, { weather }, { GLYPHS }] = await Promise.all(['voices', 'waders', 'grazers', 'songs', 'hours', 'world', 'weather', 'spectra'].map(load));

const results = [];
function check(name, passed, detail = '') {
  results.push(passed);
  console.log(`${passed ? 'ok  ' : 'FAIL'} ${name}${detail ? ` (${detail})` : ''}`);
}

// each song: how it begins and ends, and whether everything about it is a number
const kinds = Object.keys(SONGS), odd = [], lengths = [];
for (const kind of kinds) for (let n = 0; n < 24; n++) {
  const { lasts, pitch, level } = score(kind, n / 24), all = [...pitch, ...level];
  lengths.push(lasts);
  if (!all.every(Number.isFinite) || Math.max(...level) > 1.0001 || Math.min(...level) < 0 || !SONGS[kind].hisses && (Math.min(...pitch) < 20 || Math.max(...pitch) > 12000)) odd.push(`${kind}: not a song`);
  if (level[0] > 0.02 || level.at(-1) > 0.02) odd.push(`${kind}: clicks`);
}
check('every song is a wave that swells from nothing and dies away', !odd.length, odd.length ? [...new Set(odd)].join(', ') : `${kinds.length} singers, ${Math.min(...lengths).toFixed(1)} to ${Math.max(...lengths).toFixed(1)} s long`);
check('no two of a kind are the same', kinds.filter((kind) => SONGS[kind].notes && new Set(Array.from({ length: 24 }, (_, n) => score(kind, n / 24).pitch.join())).size > 12).length > 0.6 * kinds.length);
const says = { ...SAYS, ...TOLD, ...SHY, gaggle: TOLD.flamingo, wings: TOLD.stork, roe: SHY.deer, hooves: SHY.deer, thump: SHY.rabbit }; // (large birds, deer and rabbits you are told of when you see them)
check('of each there is something to tell, in letters that there are', kinds.every((kind) => says[kind] && [...says[kind]].every((letter) => letter === ' ' || GLYPHS[letter])));

/** Who sings at a place and an hour, how often, and how near; and how many at once at most. */
function hear([x, z], hour, { quiet = 0, seconds = 240, rain = 0, rate = 1 } = {}) {
  hours.time = hour;
  hours.step(0);
  hours.rate = rate;
  Object.assign(weather, { rain, soaked: rain });
  const voices = makeVoices(), you = { x, z, eye: land.survey(x, z)[0] + 1.68, pace: 0, quiet, yaw: 0 }, count = {}, trees = [];
  for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) trees.push({ dx: i * 9, dz: j * 9, alive: true, tall: 9, height: you.eye - 1.68 }); // as many as in a wood
  let last = [], most = 0, alike = 0, near = Infinity;
  for (let t = 1000; t < 1000 + seconds; t += 1 / 20) {
    voices.step(you, trees, t);
    for (const { kind, away, song } of voices.calls) { (count[kind] ??= []).push(away); last.push([t + song.lasts, kind]); near = Math.min(near, away); }
    last = last.filter(([end]) => end > t);
    most = Math.max(most, last.length);
    for (const kind of kinds) alike = Math.max(alike, last.filter(([, one]) => one === kind).length);
  }
  Object.assign(weather, { rain: 0, soaked: 0 });
  hours.rate = 1;
  return { count, most, alike, near, homes: voices.about.map(({ kind, x, z }) => `${kind} ${x.toFixed(2)} ${z.toFixed(2)}`).sort() };
}
const NIGHT = 60, DAWN = 290, MORNING = 480, NOON = 800, LATE = 1330;
const PLACES = { begin: [-16.8, 348], wood: [-250, 1725], pines: [-75, 1125], meadow: [-250, 2150], reeds: [125, 2075], heath: [-875, 1475], marsh: [-650, 2200], black: [-825, 975], salt: [1575, 1700] };
const all = {};
for (const [name, at] of Object.entries(PLACES)) for (const [when, hour] of Object.entries({ NIGHT, DAWN, MORNING, NOON, LATE })) all[`${name} ${when}`] = hear(at, hour);
const belongs = {
  'wood MORNING': 'chaffinch', 'pines NOON': 'chaffinch', 'wood DAWN': 'blackbird', 'meadow MORNING': 'skylark', 'marsh DAWN': 'curlew', 'black NOON': 'oystercatcher', 'meadow NOON': 'grasshopper',
  'wood NIGHT': 'owl', 'heath NIGHT': 'nightjar', 'marsh NIGHT': 'bittern', 'reeds NIGHT': 'frog',
};
const missing = Object.entries(belongs).filter(([where, kind]) => !all[where].count[kind]);
check('in each land you hear who belongs there', !missing.length, missing.length ? missing.join('; ') : Object.entries(belongs).map(([where, kind]) => `${kind} ${all[where].count[kind].length}`).join(', '));
const nights = Object.entries(all).filter(([name]) => name.endsWith('NIGHT')).flatMap(([, { count }]) => Object.keys(count)), days = Object.entries(all).filter(([name]) => name.endsWith('NOON')).flatMap(([, { count }]) => Object.keys(count));
check('by night others than by day', !nights.some((kind) => ['chaffinch', 'coal tit', 'skylark', 'cuckoo', 'woodpecker', 'grasshopper'].includes(kind)) && !days.some((kind) => ['owl', 'nightjar', 'bittern', 'frog', 'toad'].includes(kind)), `${[...new Set(nights)].join(', ')} | ${[...new Set(days)].join(', ')}`);
check('never so many that you hear none of them', Object.values(all).every(({ most, alike }) => most <= 9 && alike <= 4), `at most ${Math.max(...Object.values(all).map(({ most }) => most))} at a time, and ${Math.max(...Object.values(all).map(({ alike }) => alike))} of a kind`);
check('they live where they lived when you come back', hear(PLACES.wood, NOON, { seconds: 2 }).homes.join() === hear(PLACES.wood, NOON, { seconds: 2 }).homes.join() && all['wood NOON'].homes.length > 20, `${all['wood NOON'].homes.length} about you in the wood`);

// a frog that you stand next to, and that same frog when you have kept still for long
const pond = hear(PLACES.reeds, NIGHT, { seconds: 2 }).homes.filter((home) => home.startsWith('frog')).map((home) => home.split(' ').slice(1).map(Number)).sort((a, b) => Math.hypot(a[0] - 125, a[1] - 2075) - Math.hypot(b[0] - 125, b[1] - 2075))[0];
const beside = [pond[0] + 3, pond[1]], stirs = hear(beside, NIGHT), keeps = hear(beside, NIGHT, { quiet: 1 });
check('whoever is near you is silent, and takes heart if you keep still', (stirs.count.frog ?? [99]).every((away) => away > 7.9) && Math.min(...keeps.count.frog) < 4, `the nearest frog ${Math.min(...(stirs.count.frog ?? [Infinity])).toFixed(1)} m off, then ${Math.min(...keeps.count.frog).toFixed(1)} m`);
const wet = hear(PLACES.wood, MORNING, { rain: 1 }), glad = hear(PLACES.reeds, MORNING, { rain: 1 });
check('in the rain nobody sings, but for frogs', !Object.keys(wet.count).some((kind) => kind !== 'frog') && Boolean(glad.count.frog), `${Object.keys(glad.count).join()} by the reeds`);
check('and nobody while the days fly by', !Object.keys(hear(PLACES.wood, MORNING, { rate: 45 }).count).length);
process.exit(results.every(Boolean) ? 0 : 1);
