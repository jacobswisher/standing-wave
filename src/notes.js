// What there is to draw in your notebook, page by page. Of each: what it is; where to look, as long as you have not met with it; and what is written
// beside it, once you have. (Who draws it, and how, is told in watch.js, book.js and sketch.js.)

const POOL = 'in a rock pool, when the tide is out', EVENING = 'after sunset';
export const NOTES = {
  gull: ['gulls', 'on the wet sand', 'white below. a fish that looks up sees only bright sky'],
  sanderling: ['sanderlings', 'where the waves run out', 'they have no hind toe. that makes runners of them'],
  'ghost crab': ['a ghost crab', 'on the dry sand above the waves. keep still', 'it rasps with a claw and growls with its stomach'],
  seal: ['seals', 'on a sandbank by the sea', 'with their whiskers alone they follow the wake of a fish that is long gone'],
  fish: ['a school of fish', 'in the shallows. stand still in the water', 'along its side each of them feels the waves that its neighbours make'],
  dog: ['the dog', 'it leaves its tracks on the shore, and finds you', 'it smells with each side of its nose for itself, and so knows which way you went'],

  urchin: ['a sea urchin', POOL, 'over the years it has ground its own hollow into the rock'],
  beadlet: ['a beadlet anemone', POOL, 'red jelly while the tide is out, a flower when the water is back'],
  star: ['a starfish', POOL, 'it has an eye at the end of every arm'],
  hermit: ['a hermit crab', POOL, 'whenever it has grown it must find itself a larger house'],
  crab: ['a shore crab', POOL, 'the empty crabs on the beach are only the clothes it grew out of'],
  prawn: ['a prawn', POOL, 'clear as glass, but for its stripes'],
  snakelocks: ['a snakelocks anemone', POOL, 'the green in its arms are algae. they feed it with sunlight'],
  goby: ['a frillfin goby', POOL, 'it knows the rocks by heart, and leaps home from pool to pool'],
  limpet: ['limpets', POOL, 'at high tide they go grazing, and then home to the very same spot'],
  winkle: ['periwinkles', POOL, 'they shut their door and wait for the sea, for weeks if they must'],
  wrack: ['bladder wrack', POOL, 'bubbles of air carry it up to the light'],
  ribbons: ['gutweed', POOL, 'it blows itself up with the oxygen it makes'],

  stork: ['storks', 'in the meadows', 'they have no voice. they clatter with their bills, and it carries far'],
  deer: ['roe deer', 'in the meadows, and at the edge of the wood', 'each ear turns by itself, after a sound of its own'],
  fawn: ['a fawn', 'near its mother, in the meadows', 'at first it lies still in the grass, and hardly smells of anything'],
  roebuck: ['a roebuck', 'in the meadows and the wood', 'every winter he grows new antlers, under a skin like velvet'],
  skylark: ['a skylark', 'listen, over the meadows', 'it sings as it climbs, and all the time that it is up there'],
  grasshopper: ['grasshoppers', 'listen, in the grass, when the sun is on it', 'a hind leg goes over a wing like a bow over a string'],

  daisy: ['a daisy', 'in the meadows', 'not one flower but some hundred of them, and it shuts for the night'],
  buttercup: ['a buttercup', 'in the meadows', 'it shines because light is thrown back twice: from its skin, and from a layer of air beneath'],
  cornflower: ['a cornflower', 'in the meadows', 'what makes it blue makes a rose red. there is iron in it here'],
  poppy: ['a poppy', 'in the meadows', 'it lasts for a day or two. its seeds can wait for eighty years'],
  knapweed: ['knapweed', 'in the meadows', 'few flowers have more nectar. butterflies know'],
  heather: ['heather', 'on the heath', 'the honey from it is a jelly, until you stir it'],

  blue: ['a blue', 'on heath and dunes, on a fair day', 'there is nothing blue in it. its scales are layers as thin as a wave of light'],
  brimstone: ['a brimstone', 'in meadow and wood, on a fair day', 'it sleeps through the winter among the ivy, and is up before the others'],
  tortoiseshell: ['a tortoiseshell', 'in the meadows, on a fair day', 'it grew up on a nettle, in a tent with its brothers and sisters'],
  white: ['a white', 'in meadow and marsh, on a fair day', 'it ate cabbage when it was small, and tastes of mustard ever since'],
  peacock: ['a peacock', 'in the meadows, on a fair day', 'if a bird comes too close it opens four eyes, and hisses'],
  grayling: ['a grayling', 'on heath and dunes, on a fair day', 'when it sits down it leans until it has hardly any shadow'],

  chaffinch: ['a chaffinch', 'listen, in the pine wood', 'a rattle that runs downhill and stumbles. in every wood they stumble in another way'],
  blackbird: ['a blackbird', 'listen, in the wood, early and late', 'it tries things out all spring, and keeps what it likes'],
  'coal tit': ['a coal tit', 'listen, in the pine wood', 'it hides seeds all autumn, and remembers where'],
  cuckoo: ['a cuckoo', 'listen, in the wood by day', 'it never knew its parents, and still it sings their song'],
  woodpecker: ['a woodpecker', 'listen, in the wood by day', 'more than ten blows in a second, on the branch that sounds best'],
  owl: ['an owl', 'listen, in the wood by night', 'its face is a dish that gathers sound'],

  rabbit: ['rabbits', 'on heath and dunes. sit still', 'they see nearly all the way around, but not what is right before their nose'],
  burrow: ['a burrow', 'in the banks of heath and dunes', 'it always has more than one door'],
  nightjar: ['a nightjar', 'listen, on the heath, after dark', 'up to forty beats in a second, for minutes on end'],
  toad: ['a natterjack', 'listen, by the ponds, after dark', 'a small toad. on a still night you hear it a mile away'],
  fireflies: ['fireflies', 'in warm nights, over the grass. sit down', 'each flash makes the others hurry, until all of them flash as one'],
  frog: ['frogs', 'listen, by the ponds, at night or in the rain', 'each waits for a gap in which nobody else calls'],

  heron: ['a heron', 'at the ponds, and in the marsh', 'when it flies it folds up its neck. that keeps the weight between its wings'],
  flamingo: ['flamingos', 'on the salt flats', 'what bends backwards is not the knee. it is the ankle'],
  curlew: ['a curlew', 'listen, in the marsh', 'the tip of its bill can feel, and opens by itself deep in the mud'],
  bittern: ['a bittern', 'listen, in the marsh, at dusk', 'it fills its gullet with air, and blows. you hear it for miles'],
  oystercatcher: ['an oystercatcher', 'listen, on the black shore', 'some of them hammer mussels open, others stab. they learn it from their parents'],
  venus: ['the evening star', `${EVENING}, through your glass`, 'a world lit from one side, like the moon'],

  rainbow: ['a rainbow', 'when the sun comes out after rain. have it at your back', 'everybody sees one of their own. yours goes where you go'],
  glory: ['a glory', 'in the mist, about the head of your own shadow', 'light that went once around a droplet, and came back the way it went'],
  'white bow': ['a white bow', 'in the mist, with the sun at your back', 'a rainbow in drops so small that all its colours run together'],
  'green flash': ['the green flash', 'the last moment of the sun, over the open sea', 'the air is a prism. what goes down last is green'],
  lightning: ['lightning', 'in a thunderstorm', 'count until the thunder. three seconds are a kilometre'],
  sparkle: ['sea sparkle', 'wade at night, and look down', 'living things as small as sand. each of them lights up when it is pushed'],

  moon: ['the moon', 'by night, through your glass', 'always the same side of it. its seas are lava that went cold'],
  jupiter: ['jupiter', 'by night, through your glass', 'while one of its moons goes round once, the next goes round twice, and the next four times'],
  saturn: ['saturn', 'by night, through your glass', 'rings of ice, as wide as many worlds, and hardly thicker than a house is high'],
  'milky way': ['the milky way', 'in a clear night, high up. take your glass', 'a wheel of stars. we are in it, and see it from its side'],
  'northern lights': ['northern lights', 'low in the north, in some clear nights', 'wind from the sun makes the air glow. the green is oxygen'],
};

export const PAGES = [
  ['the shore', ['gull', 'sanderling', 'ghost crab', 'seal', 'fish', 'dog']],
  ['rock pools', ['urchin', 'beadlet', 'star', 'hermit', 'crab', 'prawn']],
  ['on wet rock', ['snakelocks', 'goby', 'limpet', 'winkle', 'wrack', 'ribbons']],
  ['the meadows', ['stork', 'deer', 'fawn', 'roebuck', 'skylark', 'grasshopper']],
  ['what blooms', ['daisy', 'buttercup', 'cornflower', 'poppy', 'knapweed', 'heather']],
  ['butterflies', ['blue', 'brimstone', 'tortoiseshell', 'white', 'peacock', 'grayling']],
  ['the pine wood', ['chaffinch', 'blackbird', 'coal tit', 'cuckoo', 'woodpecker', 'owl']],
  ['heath and dunes', ['rabbit', 'burrow', 'nightjar', 'toad', 'fireflies', 'frog']],
  ['marsh and salt', ['heron', 'flamingo', 'curlew', 'bittern', 'oystercatcher', 'sparkle']],
  ['the sky by day', ['rainbow', 'glory', 'white bow', 'green flash', 'lightning', 'venus']],
  ['the sky by night', ['moon', 'jupiter', 'saturn', 'milky way', 'northern lights']],
];
