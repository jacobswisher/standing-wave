// Keeps the whole world on the device, so that it opens without a net: see src/offline.js. All that is kept is of one version. A new
// one takes over once all of its files have arrived, and each of them is what the list says. `npm run offline` writes the list.

const VERSION = 'a62cba9b848d6263';
const FILES = {
  'index.html': 'd559fde858597074',
  'src/afar.js': '047b94c4512d8124',
  'src/arrival.js': '2a9495c599849f72',
  'src/aurora.js': 'd65a48862dc52d55',
  'src/banks.js': '149cc00c7ff1ec57',
  'src/birds.js': '570e05dc064d6768',
  'src/body.js': 'a31d8fe8d2ca2d54',
  'src/book.js': 'e936c353338dce8b',
  'src/boughs.js': '59f4507cf514a467',
  'src/bow.js': 'f11dff90d55d866b',
  'src/buried.js': 'ada3783ef2be59d1',
  'src/burrows.js': 'fb6fd8e0e269e2ae',
  'src/castle.js': '0d77df1f35d1b3a8',
  'src/chart.js': '8a338ee440c6a29a',
  'src/cloth.js': '8907ab8e8c912a05',
  'src/comb.js': '62512c2934350faf',
  'src/copies.js': '057df63b96f8769d',
  'src/crabs.js': 'a7ab6a56bbdfed1c',
  'src/crust.js': 'e827c4b1bf2f5d8c',
  'src/curves.js': '98ccffc8c79466b1',
  'src/detector.js': '6e94bce24c313863',
  'src/dig.js': '296621bdf9c0a756',
  'src/dog.js': 'b790afb880557439',
  'src/drawn.js': '7372f4c27129148c',
  'src/dregs.js': '972801e5991c50c5',
  'src/drip.js': '7e3d2d94f539d4ab',
  'src/dwellers.js': 'f578df0a0f4a5620',
  'src/feathers.js': '9e1888346cdb9a2e',
  'src/fish.js': '501e1797f1ed4186',
  'src/flight.js': '059c94ccfdc27b28',
  'src/floor.js': '363b5f8d4fe577e4',
  'src/forest.js': '85793764b5ba8003',
  'src/forms.js': 'f3e660049419c870',
  'src/fur.js': '32a44f41a9d3dfba',
  'src/gait.js': '5d7a156588ea2dbb',
  'src/gifts.js': '6e1ee03e99840ba9',
  'src/glance.js': 'e681e99539f4261c',
  'src/grazers.js': '6108c6a55c333d51',
  'src/ground.js': '174106c39423cf76',
  'src/grove.js': '8eafef280da590ee',
  'src/heaps.js': '855ccf8eb0b05ccf',
  'src/hides.js': '17c7cb6c9d4c54cc',
  'src/hours.js': '030e89c63d5b1a41',
  'src/hud.js': 'ef992ace5077c818',
  'src/input.js': '6c8c670e0d6b0ff3',
  'src/insects.js': '404271d3e055b7b2',
  'src/isle.js': 'e757d387de6e62b9',
  'src/kites.js': 'ce6be3c5a3c6fb35',
  'src/known.js': '23538f7f3bb6fd5b',
  'src/landmarks.js': '66967b915fc5c504',
  'src/later.js': '848bfd7592b958c2',
  'src/leaves.js': '90bd3619e9ddd72a',
  'src/ledges.js': '4ad9a83caffdbce6',
  'src/letters.js': '1899f345c78a21ac',
  'src/light.js': 'e5a807f5d813e253',
  'src/lightning.js': '8c8008cb8221e056',
  'src/limbs.js': '47604022fccb111a',
  'src/logs.js': '33250d5289e266d8',
  'src/main.js': '35797cba9477056d',
  'src/marks.js': '9afe47bc8a756dbf',
  'src/maze.js': '6440584c1d496d55',
  'src/metal.js': 'ba8c93b7888b83f1',
  'src/mist.js': '6a0f8237cf10e8c5',
  'src/moon.js': '8eadef6feae6ff0c',
  'src/moves.js': '1c047e1d0185ab42',
  'src/notes.js': 'f0bba26928544d9c',
  'src/notice.js': '34d3343bd79ac163',
  'src/offline.js': 'cc5a63df34e841bc',
  'src/organ.js': 'e56e7fdd7426d037',
  'src/pace.js': '8a8700240b9e5d55',
  'src/panes.js': 'd790e2df549f4ac6',
  'src/paper.js': '51a7dd0091a541e8',
  'src/pegs.js': '761de778678c1046',
  'src/pelt.js': '8e5b922a277bb33d',
  'src/pen.js': 'e97d07c516cc237a',
  'src/places.js': 'fe6784dc6f6b2166',
  'src/plants.js': '2a671d940d99f1f2',
  'src/pools.js': 'fb151a52a47e1d20',
  'src/postcard.js': 'b6cf8d3ae94c2e0b',
  'src/psi.js': '2b700758e6144c61',
  'src/rain.js': '330ffbf64ccc2318',
  'src/rest.js': '1216bc677eab29d2',
  'src/rings.js': 'ca452905fd2effa3',
  'src/rock.js': '9f33e21045987337',
  'src/sail.js': 'a0da3cd9c201685f',
  'src/seals.js': 'e68ea530a1f1b05b',
  'src/shade.js': '67d8c3786dd5f9cb',
  'src/shake.js': 'ad14901f40ed9001',
  'src/sheets.js': '6b5ea495df44ce32',
  'src/shoots.js': '080c78d9352e5efd',
  'src/sights.js': 'ac91c22b01335737',
  'src/sketch.js': 'f02fd2c20834281c',
  'src/skim.js': 'd6c60e7167e1b035',
  'src/sky.js': 'b08fc18bbca50514',
  'src/slots.js': '47f55a61046ccb98',
  'src/soil.js': 'd38f2dae06d75359',
  'src/songs.js': 'ae441728232684bd',
  'src/sound.js': 'e880ff3560db1817',
  'src/spectra.js': '934c04dc88b2d9fb',
  'src/spyglass.js': '49eb458fb76fea0b',
  'src/squall.js': 'f6702a60e5243d2f',
  'src/stains.js': '81b8bccfd5b86280',
  'src/steady.js': 'a2ebc2293b05013b',
  'src/stilts.js': 'd3ae41b39a26758a',
  'src/stone.js': '9dce035bc5dbaf19',
  'src/streaks.js': '5faef9d44a0e7a44',
  'src/strewn.js': 'a51a16ea9d875be5',
  'src/strides.js': 'f5802aad9208a31b',
  'src/strokes.js': '4ce7750b5b257664',
  'src/towers.js': '348c56fb6a7cf984',
  'src/toy.js': '1385d8481a224929',
  'src/traces.js': '64471084a8acf095',
  'src/trails.js': '81e27702f6589263',
  'src/trees.js': 'd9164980f2ea23d7',
  'src/trowel.js': '3ec8639093e5c196',
  'src/trunks.js': '41ca02f24891bf91',
  'src/voices.js': 'c649fec742986f7d',
  'src/waders.js': '77278d40bc3532f5',
  'src/walker.js': '4cce4994f1a9e686',
  'src/wanderers.js': '228da782a58b2d80',
  'src/watch.js': 'b1208e48241f2eb7',
  'src/water.js': '66fe20566a640ce9',
  'src/ways.js': 'd16c4f2a0e8dd9d4',
  'src/weather.js': '93519fc7b60b4d55',
  'src/witness.js': '4f14007521d4b5d7',
  'src/wonder.js': '216bac44ad119149',
  'src/world.js': '96fd0142227334c2',
  'vendor/three.core.min.js': '05b2609338c76cd6',
  'vendor/three.module.min.js': '86bcee248b64f44b',
};
const NAME = 'standing wave ', mine = NAME + VERSION;
const MANY = 6;                   // files at a time
const at = (path) => new URL(path, registration.scope).href;

/** What is told of a file in the list: how its bytes add up. */
const print = async (bytes) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)).subarray(0, 8), (b) => b.toString(16).padStart(2, '0')).join('');

/** A file as it should be: from an earlier version, if it has not changed since, or from the net. */
async function got(path, older) {
  const sources = [...older.map((cache) => () => cache.match(at(path))), () => fetch(at(path), { cache: 'no-cache' })];
  for (const source of sources) {
    const response = await source();
    if (!response?.ok) continue;
    const bytes = await response.arrayBuffer();
    if (await print(bytes) === FILES[path]) return new Response(bytes, { headers: { 'content-type': response.headers.get('content-type') } });
  }
  throw new Error(`${path} is not there, or of another version`);
}

addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const names = (await caches.keys()).filter((name) => name.startsWith(NAME) && name !== mine), older = await Promise.all(names.map((name) => caches.open(name)));
    const cache = await caches.open(mine), waiting = Object.keys(FILES);
    await Promise.all(Array.from({ length: MANY }, async () => {
      for (let path; (path = waiting.pop());) await cache.put(at(path), await got(path, older));
    }));
  })());
});

addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith(NAME) && name !== mine) await caches.delete(name);
  })());
});

addEventListener('message', ({ data }) => { if (data === 'begin') skipWaiting(); });

addEventListener('fetch', (event) => {
  const { method, url } = event.request, [address] = url.split(/[?#]/), path = address.startsWith(registration.scope) ? address.slice(registration.scope.length) || 'index.html' : '';
  if (method !== 'GET' || !Object.hasOwn(FILES, path)) return;
  event.respondWith(caches.open(mine).then((cache) => cache.match(at(path))).then((response) => response ?? fetch(event.request)));
});
