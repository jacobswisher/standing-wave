import { Vector3 } from 'three';
import { dogTag, pouch, tally } from './buried.js';
import { bowed, glance, LIGHTS, offMilky } from './glance.js';
import { DAY, hours } from './hours.js';
import { landOf } from './isle.js';
import { MARKS } from './marks.js';
import { PLACES } from './places.js';
import { squall } from './squall.js';
import { land, shared, sunlit } from './world.js';

// What there is to see in a picture, in words, for the back of a postcard, if it had one. Nothing is named that is not
// really there: each thing has to be large enough in the picture, and no dune may stand before it.

// Where there is nothing else, there is land, and something under your feet
const GROUNDS = {
  black: ['the black shore', 'black sand'], shore: ['dunes', 'sand'], dunes: ['dunes', 'sand'], heath: ['the heath', 'heather'], wood: ['the pine wood', 'moss and needles'],
  salt: ['the salt flats', 'salt'], marsh: ['the marsh', 'mud'], meadow: ['the meadows', 'grass'], shallows: ['sandbanks', 'sand'],
};

// Those who stand on long legs, and those who run on four: how tall they are, m; what there is to say about one, and about several; what if they fly or run, and if they do
// anything else worth telling; and what about one of them that does something by itself, or is there alone and has spots, or antlers
const TALL = {
  flamingo: { tall: 1.35, one: ['a flamingo', 'as pink as what it eats'], more: ['flamingos', 'as pink as what they eat'], flies: 'beneath their wings they are like embers', dances: 'they dance, and i do not know for whom' },
  heron: { tall: 0.95, one: ['a heron', 'it has all the time in the world'], flies: 'it knows a place where nobody comes', strikes: 'the fish thought it was a reed' },
  stork: { tall: 1.05, one: ['a stork', 'it walks as if the meadow were its own'], more: ['storks', 'they walk as if the meadow were theirs'], flies: 'off to where nobody walks', soars: 'round and round, and never a beat of a wing', clatters: 'it says everything with its bill' },
  deer: {
    tall: 1.05, one: ['a roe deer', 'it knew that i was coming'], more: ['roe deer', 'they knew that i was coming'], runs: 'the last i saw was something white', lies: 'there is nothing to do, and they do it well',
    alone: { plays: ['a fawn', 'once around its mother, and once again'], spots: ['a fawn', 'spotted like the light under the trees'], horns: ['a roebuck', 'he carries his crown through the grass'] },
  },
  rabbit: {
    tall: 0.28, one: ['a rabbit', 'all ears'], more: ['rabbits', 'all ears'], runs: 'late, as always',
    alone: { peeks: ['a rabbit', 'it looks whether i am still there'], rears: ['a rabbit', 'it stands up to see me better'], washes: ['a rabbit', 'behind the ears, too'] },
  },
};

const spot = new Vector3();
const a = (name) => (/^something|^spectacles|^petrified/.test(name) ? name : `${/^[aeio]/.test(name) ? 'an' : 'a'} ${name}`);

/** Where the sun is, or how dark it is without it. */
export function when() {
  const [, high] = shared.uSun.value, late = hours.time % DAY > DAY / 2, { value: [gloom, , rain] } = shared.uWeather;
  if (squall.storm && gloom > 0.7) return 'in a thunderstorm';
  if (rain > 0.35) return 'in the rain';
  if (hours.mist > 0.45) return 'in the mist';
  if (high > 0.72) return 'at noon';
  if (high > 0.045) return late ? (high > 0.24 ? 'in the afternoon' : 'in the evening') : 'in the morning';
  if (high > -0.02) return late ? 'at sunset' : 'at sunrise';
  if (high > -0.11) return late ? 'at dusk' : 'at dawn';
  return shared.uHour.value[2] > 0.25 ? 'by moonlight' : gloom > 0.5 ? 'at night' : 'under the stars';
}

/**
 * The line for what `camera` sees, `more`, for a smaller one below it, and how much it is `worth`: 0 if there is nothing special.
 * What else it wants is whatever could be in the picture: see main.js. Lengths in m, and places are offsets from you.
 */
export function sights({ camera, you, above, still, holds, finds, places, marks, trees = [], seals, dog, gulls, flock, crabs, pools, castles, played, kites, lights, insects = [], glows: glowing = [], agree = 0, blooms = [], waders = [], grazers = [], doors = [] }) {
  const { hidden, shows, spans, sees, round } = glance(camera), all = [];
  /** Something that is there: how much it is worth, how large it has to be, and how large it is. */
  function add(name, more, worth, least, share, kind = 'thing') {
    if (share > least) all.push({ name, more, kind, worth: worth * (0.45 + 0.55 * Math.min(1, share / 0.3)) });
  }

  // what you hold up, or have laid out
  if (holds) add(a(holds.name), holds.more, 14, 0, 1, 'mine');
  if (finds) {
    const lines = tally(52).filter((line) => !/^been to/.test(line));
    add('what i have found', lines.find((line) => !/of trash/.test(line)) ?? lines[0] ?? 'nothing yet', 12, 0, 1, 'mine');
  }

  // the sky
  const [gloom, beyond] = shared.uWeather.value, [sx, sy, sz] = shared.uSun.value, [, , , shines] = shared.uHour.value, { flash } = squall;
  const [ember, glows] = [shared.uEmber.value[3], shared.uStorm.value];
  if (ember > 0.8) add('the green flash', 'who has seen it knows their own heart', 15, 0.5, spans([[sx, Math.max(sy, 0.021), sz]]), 'sky');
  if (flash && flash.since < 0.7) {
    const ways = flash.ways.filter(({ first }) => !first || flash.since < 0.3).flatMap(({ points }) => points).filter((_, n) => n % 5 === 0);
    add('lightning', `${(flash.far / 1000).toFixed(1)} km away. i counted`, 15, 0.1, spans(ways.map((way) => new Vector3(...way).normalize().toArray())), 'sky');
  }
  if (shines * (beyond - gloom) > 0.25) add('a rainbow', 'with the sun at my back', 13, 0.06, spans(bowed()), 'sky');
  if (hours.mist > 0.5 && shines > 0.6 && sy > 0.035 && sees([-sx, -sy, -sz])) add('a glory', 'rings of light about the head of my shadow', 11, 0.5, 1); // about the point opposite the sun
  if (lights && glows[0] * (1 - gloom) > 0.35) add('northern lights', glows[1] > 0.5 ? 'they came right over my head' : 'a quiet arc in the north, and it moves', 13, 0.07, spans(LIGHTS), 'sky');

  // what you only see with a spyglass
  const power = shared.uPower.value;
  if (power > 2 && sy < 0) {
    add('the moon', 'mountains, and seas without any water', 13, 0.05, round(shared.uMoon.value, 0.023), 'sky');
    [['the evening star', 'a crescent, like a very small moon'], ['jupiter', 'three of its moons keep time'], ['saturn', 'galileo thought that it had ears']]
      .forEach(([name, more], n) => power > 3 && add(name, more, 13, 0.1, round(shared.uWander.value.slice(3 * n, 3 * n + 3)), 'sky'));
  }
  const gaze = [-Math.sin(you.yaw) * Math.cos(you.pitch), Math.sin(you.pitch), -Math.cos(you.yaw) * Math.cos(you.pitch)];
  if (sy < -0.13 && gloom < 0.35 && gaze[1] > 0.4 && offMilky(gaze) < (power > 2 ? 0.07 : 0.2)) add('the milky way', power > 2 ? 'it is nothing but stars' : 'our own wheel of stars, from within', 9, 0.1, 0.4, 'sky');

  // places, and what only shows from above
  for (const { kind, dx, dz, height, mesh: { geometry: { boundingBox: { min, max } } } } of places) {
    const [name, more] = PLACES[kind].words, high = Math.max(1, max.y), wide = Math.max(max.x - min.x, max.z - min.z);
    add(kind === 'bones' ? "a whale's bones" : name, more, 8, 0.045, shows(dx, Math.max(height, 0) + 0.6 * high, dz, Math.max(0.7 * high, Math.sqrt(0.5 * high * wide)), high), 'place'); // (a long jetty is flat)
  }
  if (above) for (const { kind, dx, dz, ground } of marks) add(MARKS[kind].words[0], MARKS[kind].words[1].split('    ')[0], 12, 0.12, shows(dx, ground + 0.1, dz, MARKS[kind].size[0]), 'place');

  // trees: the nearest that show, and what the sea has left of others
  const grown = trees.filter(({ away }) => away < 90).map((tree) => ({ ...tree, share: shows(tree.dx, tree.height + 0.5 * tree.tall, tree.dz, tree.tall, 0.9 * tree.tall) })).filter(({ share }) => share > 0.12);
  const [green, bare] = [true, false].map((alive) => grown.filter((tree) => tree.alive === alive)), most = (some) => Math.max(0, ...some.map(({ share }) => share));
  add(green.length > 1 ? 'pines' : 'a pine', green.length > 1 ? 'they lean the way the wind goes' : 'it leans the way the wind goes', 4, 0.12, most(green), 'place');
  add(bare.length > 1 ? 'bare trees' : bare[0]?.ground < shared.uTide.value ? 'a drowned tree' : 'a bare tree', 'the sea has come closer since', 5, 0.12, most(bare), 'place');

  // what blooms, whoever flies from flower to flower there, and whoever glows by night
  const out = blooms.filter(({ x, z, h }) => shows(x - you.x, h + 0.35, z - you.z, 0.4, 0, true) > 0.012), purple = out.filter(({ kind }) => kind === 'heather').length > 0.5 * out.length;
  if (!above) add(purple ? 'heather in bloom' : 'a meadow in bloom', purple ? 'purple as far as i can see' : 'nobody planted any of this', 6, 0.2, out.length / 60, 'place');
  const [wings] = insects.map((one) => [shows(one.dx, one.y, one.dz, 0.13, 0, true), one]).sort(([one], [other]) => other - one);
  if (wings) {
    const [share, { guest, name }] = wings;
    add(guest ? 'a butterfly on my knee' : 'a butterfly', guest ? 'whoever keeps still is a flower' : `${name}. it kept still for me`, guest ? 13 : 8, 0.03, share);
  }
  add('fireflies', agree > 0.9 ? 'they flash all at once' : 'each of them in its own time', 11, 0.1, glowing.filter(({ dx, y, dz }) => shows(dx, y, dz, 0.16) > 0).length / 40);

  // whoever is about
  const lying = seals.map(({ x, y, z, size }) => [shows(x, y, z, 1.4 * size), Math.hypot(x, z)]).filter(([share]) => share > 0.02);
  if (lying.length) add(lying.length > 1 ? 'seals' : 'a seal', Math.min(...lying.map(([, far]) => far)) < 14 ? 'they let me come this close' : 'one of them is always watching', 10, 0.02, Math.max(...lying.map(([share]) => share)));
  if (dog) add(dogTag() || 'a dog', dog.digs ? 'digging is the best thing there is' : dog.swims ? 'never dry for long' : 'the best company there is', 10, 0.05, shows(dog.x, dog.y, dog.z, 0.7));
  if (crabs) add('a ghost crab', still ? 'it takes me for a rock' : 'it saw me long before i saw it', 9, 0.028, shows(crabs.dx, land.at(crabs.dx, crabs.dz)[0] + 0.04, crabs.dz, 0.14));
  const [gull = 0] = gulls.map(({ x, y, z }) => shows(x, y, z, 0.45)).sort((one, other) => other - one);
  add('a gull', 'it wonders whether i have brought something to eat', 8, 0.045, gull);
  const folk = [...waders.map((bird) => ({ ...bird, y: bird.y + 0.25, size: 1 })), ...grazers].filter(({ away }) => away < 260);
  for (const [kind, { tall, one, more = one, alone = {}, ...does }] of Object.entries(TALL)) {
    const some = folk.filter((who) => who.kind === kind).map((who) => [shows(who.dx, who.y, who.dz, tall * who.size, who.mode === 'flies' || who.mode === 'soars' ? 0 : tall * who.size), who]).filter(([share]) => share > 0.006).sort(([a], [b]) => b - a);
    if (!some.length) continue;
    const doing = ['strikes', 'clatters', 'flies', 'soars', 'runs', 'lies'].find((what) => does[what] && some.filter(([, { mode }]) => mode === what).length >= 0.5 * some.length), [[share, first]] = some;
    const [, acts] = some.find(([large, { mode }]) => alone[mode] && large > 0.5 * share) ?? [], [name, words] = alone[acts?.mode] ?? (some.length > 1 ? more : !doing && alone[first.spots ? 'spots' : first.horns ? 'horns' : ''] || one);
    add(name, some.some(([, { dances }]) => dances) ? does.dances : (!acts && does[doing]) || words, 12, tall < 0.5 ? 0.012 : 0.02, share * Math.min(3, Math.sqrt(some.length)));
  }
  add('a burrow', 'somebody is at home, and says nothing', 7, 0.03, Math.max(0, ...doors.map(({ dx, y, dz }) => shows(dx, y, dz, 0.4, 0.3))), 'place');
  const pecking = flock.map(({ x, y, z }) => shows(x, y, z, 0.2)).filter((share) => share > 0.008);
  if (pecking.length > 4) add('sanderlings', 'after every wave, and back again', 8, 0.008, Math.max(...pecking) * 5);

  for (const name of new Set(pools.folk.map((one) => one.name))) {
    const [share, { more, worth }] = pools.folk.filter((one) => one.name === name).map((one) => [shows(one.dx, one.y, one.dz, one.size, 0, true), one]).sort(([one], [other]) => other - one)[0];
    add(name, more, worth, 0.035, share);
  }
  add('rock pools', 'each keeps a piece of the sea', 8, 0.1, Math.max(0, ...pools.homes.map(({ dx, y, dz, size }) => shows(dx, y + 0.03, dz, size))), 'place');

  // what was made here
  for (const { dx, dz, reach } of castles) add('my castle', 'until the tide comes', 11, 0.05, shows(dx, land.at(dx, dz)[0] + 0.5 * reach, dz, 1.4 * reach));
  if (played) add('a castle', 'somebody small was here before me', 8, 0.05, shows(played[0], land.at(...played)[0] + 0.15, played[1], 0.5));
  for (const { x, y, z, mine } of kites) add(mine ? 'my kite' : 'a kite', 'there is a good wind today', 8, 0.012, shows(x, y, z, 1.2));
  const written = pouch.written.slice(0, 240).filter((_, n) => n % 4 === 0).map(({ x, z }) => [x - you.x, z - you.z]).filter(([dx, dz]) => Math.hypot(dx, dz) < 12)
    .filter(([dx, dz]) => shows(dx, land.at(dx, dz)[0] + 0.02, dz, 0.2));
  if (written.length > 7) add('written in the sand', 'the tide will read it, too', 12, 0, 1, 'mine');

  // and your shadow, if nothing else is
  if (!above && shines > 0.3 && sunlit(0, you.eye - 0.6, 0) > 0.5) {
    const long = (you.eye - you.kneel - land.at(0, 0)[0]) / Math.max(sy, 0.02), falls = (s) => { const [dx, dz] = [-s * long * sx, -s * long * sz]; return shows(dx, land.at(dx, dz)[0] + 0.05, dz, 1); };
    add('my shadow', sy < 0.4 ? 'taller than i have ever been' : 'it came along all the way', 3, 0, Math.max(falls(0.5), falls(0.8)));
  }

  all.sort((one, other) => other.worth - one.worth);
  const [first, second] = all, time = above ? ', from my kite' : power > 2 && first?.kind !== 'sky' ? ', from far away' : ` ${when()}`, fits = (line) => (line.length <= 38 ? line : null);
  if (!first) return { line: `${nothing()}${time}`, more: 'wish you were here', worth: 0 };
  const [sky, place, thing] = ['sky', 'place', 'thing'].map((what) => all.find(({ kind }) => kind === what)), lives = thing && !(place?.worth > thing.worth) && thing.worth > 0.5 * first.worth;
  const line = first.kind === 'mine' ? first.name
    : sky && (lives || place) && sky.name !== 'the green flash' ? fits(lives ? `${thing.name} under ${sky.name}` : `${sky.name} over ${place.name}`)
      : (second && second.kind !== 'mine' && second.worth > 0.62 * first.worth && second.name !== first.name && fits(`${first.name} and ${second.name}${time}`))
        || (first.kind === 'sky' && first.name !== 'northern lights' ? first.name : fits(`${first.name}${time}`));
  return { line: line ?? first.name, more: (sky ?? first).more, worth: first.worth };

  /** What there is where there is nothing: the tide, or sand, or whatever is up there. */
  function nothing() {
    if (you.pitch > 0.65) return hours.night > 0.6 && gloom < 0.4 ? 'nothing but stars' : 'clouds';
    const [far, near] = GROUNDS[landOf(you.x, you.z)];
    if (you.pitch < -1.05 && !above) return near;
    const water = [-0.6, 0, 0.6].some((right) => [-0.8, -0.6, -0.4, -0.2, 0].some((up) => {
      const way = spot.set(right, up, 0.5).unproject(camera).sub(camera.position).normalize(), far = (shared.uTide.value - camera.position.y) / way.y;
      if (way.y > -0.004 || far > 260) return false;
      const [x, z] = [camera.position.x + far * way.x, camera.position.z + far * way.z];
      return land.at(x, z)[0] < shared.uTide.value - 0.03 && !hidden(x, shared.uTide.value + 0.1, z);
    }));
    if (!water) return far;
    const turn = ((hours.tide / 640) % 1 + 1) % 1; // high water at three quarters: see tideAt in water.js
    return Math.abs(turn - 0.75) < 0.12 ? 'high tide' : Math.abs(turn - 0.25) < 0.12 ? 'low tide' : turn > 0.25 && turn < 0.75 ? 'the rising tide' : 'the falling tide';
  }
}
