// What there is to draw in your notebook, page by page. Of each: what it is; what is written beside it, once you have met with it; and until then where
// or when to look, if the page does not say so. (Who notices it is told in notice.js, how it is drawn in sketch.js, and how the book is made in book.js.)

export const NOTES = {
  gull: ['gulls', 'white below. a fish that looks up sees only bright sky', 'on the wet sand'],
  sanderling: ['sanderlings', 'they have no hind toe. that makes runners of them', 'where waves run out'],
  'ghost crab': ['a ghost crab', 'it rasps with a claw, and growls with its stomach', 'on dry sand. keep still'],
  seal: ['seals', 'with their whiskers alone they follow the wake of a fish that is long gone', 'on a sandbank'],
  fish: ['a school of fish', 'along its side each of them feels the waves that its neighbours make', 'in shallows. stand still'],
  dog: ['the dog', 'after five of my footsteps it knows by the smell which way i went', 'it finds you'],

  urchin: ['a sea urchin', 'over the years it has ground its own hollow into the rock'],
  beadlet: ['a beadlet anemone', 'red jelly while the tide is out, a flower when the water is back'],
  star: ['a starfish', 'it has an eye at the end of every arm'],
  hermit: ['a hermit crab', 'whenever it has grown it must find itself a larger house'],
  crab: ['a shore crab', 'many an empty crab on the beach is only the clothes it grew out of'],
  prawn: ['a prawn', 'clear as glass, but for its stripes'],
  snakelocks: ['a snakelocks anemone', 'the green in its arms are algae. they feed it with sunlight'],
  goby: ['a frillfin goby', 'it knows the rocks by heart, and leaps home from pool to pool'],
  limpet: ['limpets', 'at high tide they go grazing, and then home to the very same spot'],
  winkle: ['periwinkles', 'they shut their door and wait for the sea, for weeks if they must'],
  wrack: ['bladder wrack', 'bubbles of air carry it up to the light'],
  ribbons: ['gutweed', 'it blows itself up with the oxygen it makes'],

  stork: ['storks', 'they have no voice. they clatter with their bills, and it carries far'],
  deer: ['roe deer', 'each ear turns by itself, after a sound of its own'],
  fawn: ['a fawn', 'at first it lies still in the grass, and hardly smells of anything', 'near its mother'],
  roebuck: ['a roebuck', 'every winter he grows new antlers, under a skin like velvet'],
  skylark: ['a skylark', 'it sings as it climbs, and all the time that it is up there', 'listen'],
  grasshopper: ['grasshoppers', 'a hind leg goes over a wing like a bow over a string', 'listen, when the sun is out'],

  daisy: ['a daisy', 'not one flower but some hundred of them, and it shuts for the night'],
  buttercup: ['a buttercup', 'it shines because light is thrown back twice: from its skin, and from a layer of air beneath'],
  cornflower: ['a cornflower', 'what makes it blue makes a rose red. there is iron in it here'],
  poppy: ['a poppy', 'it lasts for a day or two. its seeds can wait for eighty years'],
  knapweed: ['knapweed', 'few flowers have more nectar. butterflies know'],
  heather: ['heather', 'the honey from it is a jelly, until you stir it', 'on the heath'],

  blue: ['a blue', 'there is nothing blue in it. its scales are layers as thin as a wave of light', 'heath and dunes'],
  brimstone: ['a brimstone', 'it sleeps through the winter among the ivy, and is up before the others', 'meadow and wood'],
  tortoiseshell: ['a tortoiseshell', 'it grew up on a nettle, in a tent with its brothers and sisters', 'the meadows'],
  white: ['a white', 'it ate cabbage when it was small, and tastes of mustard ever since', 'meadow and marsh'],
  peacock: ['a peacock', 'if a bird comes too close it opens four eyes, and hisses', 'the meadows'],
  grayling: ['a grayling', 'when it sits down it leans until it has hardly any shadow', 'heath and dunes'],

  chaffinch: ['a chaffinch', 'a rattle that runs downhill and stumbles. in every wood they stumble in another way'],
  blackbird: ['a blackbird', 'it tries things out all spring, and keeps what it likes', 'early and late'],
  'coal tit': ['a coal tit', 'it hides seeds all autumn, and remembers where'],
  cuckoo: ['a cuckoo', 'it never knew its parents, and still it sings their song', 'by day'],
  woodpecker: ['a woodpecker', 'more than ten blows in a second, on the branch that sounds best', 'by day'],
  owl: ['an owl', 'its face is a dish that gathers sound', 'by night'],

  rabbit: ['rabbits', 'they see nearly all the way around, but not what is right before their nose', 'sit still'],
  burrow: ['a burrow', 'it always has more than one door', 'in the banks'],
  nightjar: ['a nightjar', 'up to forty beats in a second, for minutes on end', 'listen, after dark'],
  toad: ['a natterjack', 'a small toad. on a still night you hear it a mile away', 'listen, by the ponds'],
  fireflies: ['fireflies', 'each flash makes the others hurry, until all of them flash as one', 'warm nights. sit down'],
  frog: ['frogs', 'each waits for a gap in which nobody else calls', 'listen, by the ponds'],

  heron: ['a heron', 'when it flies it folds up its neck. that keeps the weight between its wings', 'at the ponds'],
  flamingo: ['flamingos', 'what bends backwards is not the knee. it is the ankle', 'on the salt flats'],
  curlew: ['a curlew', 'the tip of its bill can feel, and opens by itself deep in the mud', 'listen, in the marsh'],
  bittern: ['a bittern', 'it fills its gullet with air, and blows. you hear it for miles', 'listen, at dusk'],
  oystercatcher: ['an oystercatcher', 'some of them hammer mussels open, others stab. they learn it from their parents', 'listen, on black sand'],
  sparkle: ['sea sparkle', 'living things as small as sand. each of them lights up when it is pushed', 'wade at night'],

  rainbow: ['a rainbow', 'everybody sees one of their own. mine goes where i go', 'after rain, sun behind me'],
  glory: ['a glory', 'light that went once around a droplet, and came back the way it went', 'mist, about my shadow'],
  'white bow': ['a white bow', 'a rainbow in drops so small that all its colours run together', 'in the mist, sun behind me'],
  'green flash': ['the green flash', 'the air is a prism. what goes down last is green', "the sun's last moment"],
  lightning: ['lightning', 'count until the thunder. three seconds are a kilometre', 'in a storm'],
  venus: ['the evening star', 'a world lit from one side, like the moon', 'after sunset, with my glass'],

  moon: ['the moon', 'always the same side of it. its seas are lava that went cold'],
  jupiter: ['jupiter', 'while one of its moons goes round once, the next goes round twice, and the next four times'],
  saturn: ['saturn', 'rings of ice, as wide as many worlds, and hardly thicker than a house is high'],
  'milky way': ['the milky way', 'a wheel of stars. we are in it, and see it from its side'],
  'northern lights': ['northern lights', 'wind from the sun makes the air glow. the green is oxygen', 'low in the north'],
};

const TIDE = 'when the tide is out';
/** Of each page: what it is called, who is on it, and how you meet with all of them. */
export const PAGES = [
  ['the shore', ['gull', 'sanderling', 'ghost crab', 'seal', 'fish', 'dog']],
  ['rock pools', ['urchin', 'beadlet', 'star', 'hermit', 'crab', 'prawn'], TIDE],
  ['on wet rock', ['snakelocks', 'goby', 'limpet', 'winkle', 'wrack', 'ribbons'], TIDE],
  ['the meadows', ['stork', 'deer', 'fawn', 'roebuck', 'skylark', 'grasshopper']],
  ['what blooms', ['daisy', 'buttercup', 'cornflower', 'poppy', 'knapweed', 'heather'], 'in the meadows'],
  ['butterflies', ['blue', 'brimstone', 'tortoiseshell', 'white', 'peacock', 'grayling'], 'on a fair day'],
  ['the pine wood', ['chaffinch', 'blackbird', 'coal tit', 'cuckoo', 'woodpecker', 'owl'], 'listen'],
  ['heath and dunes', ['rabbit', 'burrow', 'nightjar', 'toad', 'fireflies', 'frog']],
  ['marsh and salt', ['heron', 'flamingo', 'curlew', 'bittern', 'oystercatcher', 'sparkle']],
  ['the sky', ['rainbow', 'glory', 'white bow', 'green flash', 'lightning', 'venus']],
  ['the night sky', ['moon', 'jupiter', 'saturn', 'milky way', 'northern lights'], 'with my glass'],
];
