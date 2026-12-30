import { banksNear } from './banks.js';
import { buriedAgain, dark, dregsAt, HEAVY, holds, taken } from './dregs.js';
import { bygone, chances, GIFTS } from './gifts.js';
import { hours } from './hours.js';
import { coastal, isHome, landOf, rests } from './isle.js';
import { fold, unfold } from './known.js';
import { rockAt } from './ledges.js';
import { MARKS, marksNear, placed } from './marks.js';
import { PLACES, placesNear } from './places.js';
import { re, scatter, TAU } from './psi.js';
import { pack, unpack } from './strokes.js';
import { STORIES, trails } from './trails.js';
import { hasWays, offWay } from './ways.js';
import { land } from './world.js';

// What lies in the sand, and how it answers a detector.
//
// A detector's coil sends out a sine wave of a few kilohertz. Metal answers with the same wave,
// weaker and late: how much weaker tells size and distance, how late tells the metal. Detectors
// print the lateness as a "target ID", here from -9 to 40. Iron is below zero, foil just above,
// silver at the top; and gold rings sit in the middle, right where the ring pulls are.
// That overlap is real, and it is why people dig so much trash.

export const TRASH = 0, KEEPER = 1, TREASURE = 2;

// kind; how common on dry sand and in the wet; ID and its spread; strength (a coin is 1);
// depth in cm; how it rings when the scoop hits it (Hz, seconds). And, where it applies:
// `edge`, the ID off centre; `broken`, how much the signal breaks up; `notes`, for trash told one after
// the other, for the rest by where it lay, with a year; `turns`, that they are told one after the other all the
// same, as there are many of it in one place, and in the end the last three in turn; `after`, what you must have
// kept before to be told something else; `missed`, what is said about it where it was lost; `lump`, what it looks
// like in the crust that it may come up in (see crust.js). Gold never has one, and that is how you know it.
const THINGS = {
  'ring pull': { kind: TRASH, common: [13, 8], id: [13, 2], strength: 0.8, depth: [2, 16], ring: [2600, 0.12],
    notes: ['from when they still came off the can', 'somebody wore it as a ring, for a minute', 'nobody has made these for decades'] },
  'can tab': { kind: TRASH, common: [10, 4.5], id: [15, 2], strength: 0.6, depth: [1, 12], ring: [3100, 0.1],
    notes: ['it sings like a gold ring. they all do', 'still not gold', 'one day it will be gold'] },
  'crown cap': { kind: TRASH, common: [14, 7.5], id: [19, 3], edge: -5, broken: 0.35, strength: 1.4, depth: [1, 14], ring: [1700, 0.08],
    lump: 'something round', notes: ['somebody had a good evening', 'somebody had another one', 'a party, then'] },
  'scrap of foil': { kind: TRASH, common: [10.5, 2.5], id: [3, 2.5], strength: 0.4, depth: [1, 9],
    notes: ['somebody had chocolate', 'more chocolate', 'it must be good chocolate'] },
  'nail': { kind: TRASH, common: [7, 5], id: [-6, 2], broken: 0.85, strength: 0.9, depth: [3, 20], ring: [2100, 0.09],
    lump: 'something long', notes: ['the driftwood it held is gone', 'a fire took the wood and left this', 'bent. somebody was in a hurry'] },
  'crushed can': { kind: TRASH, common: [3, 3], id: [30, 3], strength: 9, depth: [5, 28], ring: [620, 0.12],
    notes: ['a loud one. it always is', 'somebody stood on it and was proud'] },
  'hairgrip': { kind: TRASH, common: [3.5, 2.5], id: [-3, 2], broken: 0.7, strength: 0.4, depth: [1, 8],
    notes: ['the wind took the rest', 'they come in cards of fifty. forty eight to go'] },
  'twist of wire': { kind: TRASH, common: [3.5, 3.5], id: [10, 7], strength: 0.5, depth: [2, 14],
    notes: ['for tying something to something', 'whatever it held is free now'] },
  'tent peg': { kind: TRASH, common: [2, 0.7], id: [-5, 2], broken: 0.5, strength: 2.2, depth: [4, 20], ring: [1450, 0.3],
    lump: 'something long', notes: ['the tent left without it', 'that tent had a restless night'] },
  'old battery': { kind: TRASH, common: [1.3, 1.3], id: [11, 3], edge: -4, broken: 0.2, strength: 2.4, depth: [2, 14], ring: [900, 0.05],
    lump: 'something round and heavy', notes: ['good that this is out of the sand', 'whatever it ran has stopped'] },
  'fishing weight': { kind: TRASH, common: [3, 15], id: [20, 4], strength: 1, depth: [4, 22], ring: [480, 0.05],
    lump: 'something heavy', notes: ['the one that got away took the rest', 'it sank. that was the idea'] },
  'fish hook': { kind: TRASH, common: [1.7, 6.5], id: [-2, 2], broken: 0.6, strength: 0.35, depth: [1, 10],
    notes: ['better here than in a foot', 'the fish was quicker'] },
  'screw cap': { kind: TRASH, common: [4, 3], id: [22, 2], strength: 1.5, depth: [2, 14], ring: [1300, 0.07],
    lump: 'something round', notes: ['no message, no bottle', 'still no message', 'the bottle is halfway to somewhere'] },
  'tealight cup': { kind: TRASH, common: [3, 0.7], id: [16, 3], strength: 1.4, depth: [1, 10], ring: [2050, 0.07],
    notes: ['one candle, one evening', 'they stayed until it got dark'] },
  'scrap of can': { kind: TRASH, common: [2.6, 1.8], id: [9, 6], strength: 1.1, depth: [1, 12], ring: [1500, 0.05],
    notes: ['the beach rake got to it before you did', 'the rake again'] },
  'rusty bolt': { kind: TRASH, common: [1.2, 1.6], id: [-4, 2], broken: 0.6, strength: 2.2, depth: [4, 22], ring: [1200, 0.22],
    lump: 'something heavy', notes: ['it held until it did not', 'the nut got away'] },
  'lighter': { kind: TRASH, common: [1, 0.6], id: [-1, 3], broken: 0.5, strength: 1.3, depth: [1, 10], ring: [1000, 0.04],
    lump: 'something square', notes: ['three thousand flames, all used up', 'empty. it was a long evening'] },
  'safety pin': { kind: TRASH, common: [1, 0.6], id: [3, 3], broken: 0.2, strength: 0.35, depth: [1, 8], ring: [5200, 0.06],
    notes: ['it let go', 'something slipped that day'] },
  'spring': { kind: TRASH, common: [0.8, 0.8], id: [-2, 2], broken: 0.5, strength: 1.2, depth: [2, 14], ring: [880, 0.6],
    lump: 'something bent', notes: ['it still springs', 'something has not bounced since'] },
  'sardine lid': { kind: TRASH, common: [0.8, 0.6], id: [5, 5], broken: 0.3, strength: 3.4, depth: [2, 18], ring: [760, 0.15],
    lump: 'something flat', notes: ['lunch for one', 'and one for the gulls'] },

  'coin': { kind: KEEPER, common: [3.4, 3.2], id: [25, 1.5], strength: 1, depth: [3, 22], ring: [3900, 0.5],
    lump: 'something round', notes: ['9, worn thin by the sand', '9, and only just legible', '9. it has bought nothing since'], years: [1931, 1998] },
  'nickel coin': { kind: KEEPER, common: [2.1, 1.9], id: [13, 1], strength: 1, depth: [3, 20], ring: [4300, 0.45],
    lump: 'something round', notes: ['9. it sounded just like a ring pull', '9, pitted by the salt'], years: [1946, 2009] },
  'old key': { kind: KEEPER, common: [0.9, 0.6], id: [21, 2], strength: 1.4, depth: [6, 24], ring: [2300, 0.35],
    lump: 'something long', notes: ['whatever it opened is long gone', 'heavy for its size. a front door, once'], after: ['padlock', 'not the one for your padlock'] },
  'toy car': { kind: KEEPER, common: [0.8, 0.3], id: [17, 2], strength: 2.6, depth: [3, 18], ring: [1100, 0.08],
    lump: 'something square', notes: ['most of the red is still there', 'the front wheels still turn'] },
  'brass button': { kind: KEEPER, common: [0.6, 0.5], id: [18, 2], strength: 0.8, depth: [8, 24], ring: [3300, 0.25],
    lump: 'something round', notes: ["an anchor, off a sailor's coat"] },
  'thimble': { kind: KEEPER, common: [0.3, 0.2], id: [24, 2], strength: 1, depth: [6, 22], ring: [4700, 0.5],
    lump: 'something hollow', notes: ['silver, and too small for your finger'] },
  'teaspoon': { kind: KEEPER, common: [0.45, 0.45], id: [28, 2], strength: 2.4, depth: [5, 22], ring: [2700, 0.7],
    lump: 'something long', notes: ['silver plate. somebody had a picnic'] },
  'small bell': { kind: KEEPER, common: [0.3, 0.25], id: [23, 2], strength: 2, depth: [6, 24], ring: [1568, 2.6],
    lump: 'something hollow', notes: ['it still rings'] },
  'lead ball': { kind: KEEPER, common: [0.5, 0.7], id: [18, 2], strength: 1.1, depth: [10, 26], ring: [420, 0.05],
    lump: 'something heavy', notes: ['a musket ball, flat where it hit something'] },
  'shoe buckle': { kind: KEEPER, common: [0.35, 0.35], id: [20, 3], strength: 1.3, depth: [10, 26], ring: [2500, 0.25],
    lump: 'something with a hole in it', notes: ['brass, from about 9'], years: [1720, 1790] },
  'dog tag': { kind: KEEPER, common: [0.4, 0.2], id: [19, 2], strength: 1.3, depth: [2, 16], ring: [4400, 0.4],
    lump: 'something flat', notes: ['biscuit, it says. good dog', 'luna, and a number nobody answers', 'pepper. the rest wore off with digging'] },
  'whistle': { kind: KEEPER, common: [0.35, 0.3], id: [20, 2], strength: 1.6, depth: [4, 20], ring: [3500, 0.2],
    lump: 'something hollow', notes: ['it still works. somebody may come running', 'some match here has no end'], after: ['dog tag', 'whoever wore that tag may know it'] },
  'spectacles': { kind: KEEPER, common: [0.25, 0.45], id: [5, 2], strength: 0.8, depth: [2, 14], ring: [4100, 0.12],
    notes: ['everything was a blur from then on', 'one lens is left. the sea looks the same through it'] },
  'padlock': { kind: KEEPER, common: [0.35, 0.35], id: [22, 3], edge: -4, broken: 0.15, strength: 3.4, depth: [6, 24], ring: [1350, 0.15],
    lump: 'something heavy', notes: ['shut for good', 'whoever has the key does not know it'], after: ['old key', 'shut for good. your old key does not fit'] },
  'mouth organ': { kind: KEEPER, common: [0.3, 0.2], id: [18, 3], broken: 0.1, strength: 4.2, depth: [4, 20], ring: [1250, 0.08],
    lump: 'something square', notes: ['sand in the reeds, and still a chord', 'somebody played this by a fire'] },
  'compass': { kind: KEEPER, common: [0.3, 0.25], id: [21, 3], strength: 2.4, depth: [5, 22], ring: [2900, 0.3],
    lump: 'something round and heavy', notes: ['it still knows where north is', 'it never lost its way. somebody lost it'] },
  'horseshoe': { kind: KEEPER, common: [0.3, 0.3], id: [-3, 2], broken: 0.25, strength: 7, depth: [8, 28], ring: [980, 0.9],
    lump: 'something bent', notes: ['keep the ends up, or the luck runs out', 'horses like the sea too'], after: ['horseshoe', 'twice as lucky now'] },
  'tuning fork': { kind: KEEPER, common: [0, 0], id: [-2, 2], broken: 0.25, strength: 2.4, depth: [4, 18], ring: [440, 3],
    lump: 'something with two arms', notes: ['it gives the a, as pure as the day it was made', 'whoever tuned the organ went home without it'] },
  'harpoon head': { kind: KEEPER, common: [0, 0], id: [-4, 2], broken: 0.35, strength: 4.5, depth: [6, 24], ring: [1150, 0.35],
    lump: 'something with a point', notes: ['somebody threw this. the whale swam on with it for years', 'the point turns across, so that it holds. it held'] },
  'seal tag': { kind: KEEPER, common: [0, 0], id: [11, 2], strength: 0.7, depth: [2, 11], ring: [4600, 0.12],
    notes: ['a seal wore it on its flipper. it has come 900 km', 'number 2718. somebody would like to know where you found it'] },
  'clench nail': { kind: KEEPER, common: [0, 0], id: [-5, 2], broken: 0.3, strength: 1.3, depth: [8, 26], ring: [1250, 0.16],
    lump: 'something long', turns: true, notes: ['iron, with a square plate at its end. it held two planks together', 'where there is one of these there are more, in a row',
      'hammered flat by somebody who had a thousand more to do', 'a good step along the row lies the next', 'the wood is gone. the row is still there',
      'one more. she was well built', 'and another. the smith never saw the sea', 'this one was bent, and beaten straight again'] },
  'spindle whorl': { kind: KEEPER, common: [0, 0], id: [19, 2], strength: 1.6, depth: [8, 26], ring: [440, 0.05],
    lump: 'something with a hole in it', notes: ['lead. somebody spun wool with it, evening after evening', 'put it on a stick, and it still turns well'] },
  'pilgrim badge': { kind: KEEPER, common: [0, 0], id: [12, 2], strength: 0.9, depth: [6, 20], ring: [520, 0.06],
    lump: 'something flat', notes: ['a scallop, sewn to a hat once. somebody had walked very far', 'lead, and worth nothing. it got somebody across half a continent'] },
  // these lie in other lands only: see LAID
  'arrowhead': { kind: KEEPER, common: [0, 0], id: [15, 2], strength: 0.6, depth: [5, 20], ring: [3900, 0.2],
    lump: 'something with a point', notes: ['bronze. somebody missed', 'it flew over this heath three thousand years ago, and is still sharp'] },
  'axe head': { kind: KEEPER, common: [0, 0], id: [-4, 2], broken: 0.2, strength: 9, depth: [6, 26], ring: [840, 0.5],
    lump: 'something heavy', notes: ['it flew off its haft. they heard it land in the ferns, and never found it', 'the wood has grown back since'] },
  'cow bell': { kind: KEEPER, common: [0, 0], id: [-1, 2], edge: 2, broken: 0.1, strength: 8, depth: [5, 24], ring: [587, 1.9],
    lump: 'something hollow', notes: ['marta, it says inside. the cow came home without it', 'you can hear the whole meadow in it'] },
  'ice skate': { kind: KEEPER, common: [0, 0], id: [-5, 2], broken: 0.3, strength: 6, depth: [8, 28], ring: [1240, 0.45],
    lump: 'something long', notes: ['the marsh froze every winter, in those days', 'only the one. somebody hopped home'], after: ['ice skate', 'and there is the other one'] },
  'lead seal': { kind: KEEPER, common: [0, 0], id: [18, 2], strength: 1.4, depth: [4, 20], ring: [460, 0.05],
    lump: 'something flat', notes: ['lead. it closed a sack of salt, and the tax was paid', 'a crown over three waves. nobody opened that sack in secret'] },
  'pigeon ring': { kind: KEEPER, common: [0, 0], id: [8, 2], strength: 0.35, depth: [1, 9], ring: [5400, 0.15],
    notes: ['a homing pigeon wore this. it rested here, and flew on', 'somebody stood on a roof in 9, and waited'], years: [1931, 1988] },
  "ship's nail": { kind: KEEPER, common: [0.25, 0.5], id: [28, 2], strength: 1.8, depth: [6, 26], ring: [2050, 0.35],
    lump: 'something long', notes: ['copper, and square. it held a ship together', 'made by hand, one at a time'] },

  'silver ring': { kind: TREASURE, common: [0.5, 0.95], id: [23, 4], strength: 1.1, depth: [5, 24], ring: [5200, 0.7],
    lump: 'something with a hole in it', notes: ['black outside, bright where a finger was', 'hallmarked 9'], years: [1897, 1966], missed: 'a silver ring slipped off here' },
  'gold ring': { kind: TREASURE, common: [0.4, 0.8], id: [12, 5], strength: 0.9, depth: [5, 24], ring: [4900, 0.8],
    notes: ['engraved inside: always, 9', 'eighteen carat, and heavier than it looks'], years: [1919, 1988], missed: 'a wedding ring was lost here' },
  'gold ring with a stone': { kind: TREASURE, common: [0.14, 0.3], id: [8, 3], strength: 0.7, depth: [5, 20], ring: [5600, 0.7],
    notes: ['a sapphire. somebody searched for days'], missed: 'a gold ring with a blue stone was lost here' },
  'gold earring': { kind: TREASURE, common: [0.35, 0.45], id: [3, 2], strength: 0.3, depth: [2, 10], ring: [6100, 0.3],
    notes: ['the other one is still out here somewhere'], missed: 'somebody went home from here with one gold earring' },
  'gold chain': { kind: TREASURE, common: [0.15, 0.25], id: [2, 1.5], strength: 0.3, depth: [2, 9], ring: [6400, 0.12],
    notes: ['so fine that the coil hardly noticed', 'not one knot in it, which is the real wonder'], after: ['locket', 'your locket could have a chain again'],
    missed: 'a gold chain as thin as a hair broke here' },
  'silver penny': { kind: TREASURE, common: [0.3, 0.25], id: [16, 3], strength: 0.6, depth: [12, 26], ring: [5900, 0.4],
    lump: 'something thin and round', notes: ['struck by hand, with a hammer, about 9'], years: [1247, 1351], missed: 'very old silver has turned up here before' },
  'gold coin': { kind: TREASURE, common: [0.15, 0.15], id: [21, 1], strength: 1.1, depth: [12, 26], ring: [4100, 1],
    notes: ['9. gold comes up as bright as it went in'], years: [1794, 1869], missed: 'they say there is a gold coin in the sand here' },
  'piece of eight': { kind: TREASURE, common: [0, 0], id: [29, 2], strength: 2.6, depth: [6, 24], ring: [3300, 0.7],
    lump: 'something flat and heavy', notes: ['cut from a bar with a chisel, 9. two pillars, and the sea between them', 'a ship full of these went down in 9. this one did not stay down'], years: [1652, 1748] },
  'gold nugget': { kind: TREASURE, common: [0, 0], id: [7, 3], strength: 0.55, depth: [4, 18], ring: [1900, 0.05],
    notes: ['nobody ever lost it. it was always here', 'a river brought it down from the mountains, before there were people'] },
  'locket': { kind: TREASURE, common: [0.3, 0.3], id: [22, 3], strength: 1, depth: [6, 22], ring: [3700, 0.4],
    lump: 'something small', notes: ['two faces inside, too faded to know'], after: ['gold chain', 'your gold chain would suit it'], missed: 'a locket came off its chain here' },
  'pocket watch': { kind: TREASURE, common: [0.25, 0.18], id: [27, 2], strength: 3, depth: [8, 26], ring: [1900, 0.3],
    lump: 'something round and heavy', notes: ['silver. it stopped at twelve past four'], missed: 'somebody dropped a silver watch here' },
  'music box': { kind: TREASURE, common: [0.2, 0.12], id: [20, 3], strength: 3.6, depth: [5, 20], ring: [1800, 0.2],
    lump: 'something square', notes: ['it still knows its tune', 'wound up, and only a little hoarse'], missed: 'a music box was left here one evening' },
  'bottle with a letter': { kind: TREASURE, common: [0.2, 0.4], id: [24, 2], strength: 1.6, depth: [3, 14], ring: [1150, 0.5],
    notes: ['anna was here, and happy. summer of 9', 'if you read this, wave. i am waving back', 'nothing is wrong. i just like writing letters',
      'we sailed past on a calm day in 9', 'good morning, whoever you are'], years: [1951, 1996], missed: 'sometimes the sea brings a letter here' },
  'roman brooch': { kind: TREASURE, common: [0.15, 0.12], id: [17, 2], strength: 1.1, depth: [12, 26], ring: [3600, 0.25],
    lump: 'something bent', notes: ['it held a cloak together, around the year 9', 'the pin still springs, after all those centuries'], years: [70, 240], missed: 'a roman lost the pin of a cloak here, they say' },
  'gold buckle': { kind: TREASURE, common: [0, 0], id: [26, 2], strength: 4, depth: [22, 30], ring: [3100, 1.1],
    notes: ['five strands, over and under, and not one end. it closed the belt of somebody they gave a whole ship'] },
  'bronze axe': { kind: TREASURE, common: [0.1, 0.1], id: [29, 2], strength: 5, depth: [16, 30], ring: [1480, 0.8],
    lump: 'something flat and heavy', notes: ['four thousand years old, and still an edge', 'somebody searched for this until it got dark, in the bronze age'],
    missed: 'people lived here when axes were made of bronze' },
  'iron meteorite': { kind: TREASURE, common: [0.2, 0.12], id: [-7, 1], broken: 0.3, strength: 5, depth: [8, 28], ring: [760, 0.2],
    lump: 'a stone    but far too heavy for one', notes: ['older than the beach, older than the sea'], missed: 'one night something fell out of the sky here' },
};

const NAMES = Object.keys(THINGS);
// What you can keep: these, and what the sea gives.
const KEPT = { ...THINGS, ...Object.fromEntries(Object.entries(GIFTS).map(([name, gift]) => [name, { ...gift, kind: gift.great ? TREASURE : KEEPER }])) };

/** One of some names, drawn by weight; `chance` in 0..1. */
function pick(chance, names, weigh) {
  const weights = names.map(weigh);
  let left = chance * weights.reduce((sum, weight) => sum + weight);
  return names[Math.max(0, weights.findIndex((weight) => (left -= weight) < 0))];
}

const FEW = Object.fromEntries(['arrowhead', 'axe head', 'cow bell', 'ice skate', 'lead seal', 'pigeon ring'].map((name) => [name, 0.12])); // how common those are at places where they are known to lie
const CELL = 3.5;    // metres. At most one thing per cell
const BED = 0.05;    // m of sand over rock, at least, that something can be lost in
const SHUFFLE = 255; // another number, another beach
const drawing = (key) => { const [i, j, k = 0] = key.split(',').map(Number); return (n) => scatter(i * 5.17 + j * 8.39 + k * 2.63 + n * 77.7 + SHUFFLE); };
const WIDEST = Math.max(...Object.values(PLACES).map(({ reach }) => reach));
const mix = (a, b, s) => a + (b - a) * s;

/** A thing as it lies there; what is not known of it yet is drawn. */
function lying(name, at, key, draw) {
  const thing = THINGS[name], [shallow, deep] = thing.depth;
  return {
    ...thing, ...at, key, name, draw,
    id: thing.id[0] + thing.id[1] * (2 * draw(5) - 1),
    deep: (shallow + (deep - shallow) * draw(6) ** 1.2) / 100,
  };
}

// What is not always lost alone: how often it is not, how many more there are at most, and within how many metres;
// `rest`: what they are, and how common each; `out`: what all of them fell out of.
const POCKET = { often: 0.21, most: 4, within: [0.05, 0.34], rest: { coin: 3, 'nickel coin': 2 }, out: 'out of the same pocket' };
const PURSE = { often: 0.45, most: 5, within: [0.04, 0.24], rest: { 'silver penny': 1 }, out: 'out of the same purse' };
const SPILLS = { coin: POCKET, 'nickel coin': POCKET, 'silver penny': PURSE };
// And iron, which answers in its own voice and drowns that of what lies under it: how often it hides something good.
const HIDES = { often: 0.13, within: [0.03, 0.1], rest: { nail: 5, 'rusty bolt': 2, hairgrip: 2, 'fish hook': 1 } };
const NEARBY = POCKET.within[1]; // m, no farther off is any of that

/** Something, and what lies in the sand with it: the rest of what it was lost with, or iron that hides it. */
function company(thing) {
  const { name, kind, id, draw, deep, key, told } = thing, spill = SPILLS[name];
  /** One more, the n-th. */
  const more = ({ rest, within }, n, down) => {
    const own = `${key},${n}`, chance = drawing(own), way = TAU * chance(1), far = mix(...within, chance(2));
    const at = { x: thing.x + far * Math.cos(way), z: thing.z + far * Math.sin(way) };
    return { ...lying(pick(chance(4), Object.keys(rest), (one) => rest[one]), at, own, chance), deep: down(chance(3)) };
  };
  if (spill && draw(12) < spill.often) {
    const many = 1 + Math.floor(draw(13) ** 2 * spill.most);
    return [thing, ...Array.from({ length: many }, (_, n) => more(spill, n + 1, (s) => Math.max(0.02, deep + 0.05 * (s - 0.5))))].map((one) => ({ ...one, out: spill.out }));
  }
  const hidden = kind !== TRASH && id > 0 && !told && draw(12) > 1 - HIDES.often;
  return hidden ? [thing, more(HIDES, 9, (s) => deep * mix(0.35, 0.8, s))] : [thing];
}

// What was lost in the lands where the sea does not come: how often, how many times as common a thing is there as on the beach, and how
// common what lies nowhere else. Most of it lies beside the paths.
const FISHING = { 'fishing weight': 0, 'fish hook': 0, "ship's nail": 0, 'bottle with a letter': 0, spectacles: 0.6, 'ring pull': 0.6 };
const LAID = {
  dunes: [0.06, { ...FISHING, 'iron meteorite': 3, 'gold earring': 2 }, { 'pigeon ring': 4 }],
  heath: [0.17, { ...FISHING, 'lead ball': 9, horseshoe: 10, 'bronze axe': 8, 'roman brooch': 6, 'brass button': 5, 'tent peg': 3, 'iron meteorite': 3 }, { arrowhead: 3 }],
  wood: [0.2, { ...FISHING, 'tent peg': 4, horseshoe: 5, 'crown cap': 1.4, 'tealight cup': 3, 'dog tag': 4, compass: 5, whistle: 3, 'toy car': 3, lighter: 3 }, { 'axe head': 3 }],
  salt: [0.07, { ...FISHING, 'iron meteorite': 24 }, { 'lead seal': 6 }],
  marsh: [0.14, { 'lead ball': 7, "ship's nail": 5, 'brass button': 3, 'silver penny': 3, 'tent peg': 0 }, { 'ice skate': 3 }],
  meadow: [0.24, { ...FISHING, horseshoe: 13, 'lead ball': 6, 'silver penny': 7, thimble: 6, 'small bell': 5, 'shoe buckle': 7, 'brass button': 5, coin: 1.8, 'roman brooch': 3 }, { 'cow bell': 3 }],
};
const WAYSIDE = 3;   // m
/** What a place is like for whoever searches it: [how often something was lost there, how much more of what, what else there is]; none: it is a beach. */
function soil(x, z, height) {
  if (isHome(x, z)) return null;
  const land = landOf(x, z), laid = LAID[land], beach = 0.9 * Math.exp(-(((height - 0.4) / 1.5) ** 2));
  if (!laid || (land === 'dunes' && beach > laid[0])) return null;
  const [often, more, own] = laid, path = hasWays(x, z) ? 0.36 * Math.exp(-((offWay(x, z) / WAYSIDE) ** 2)) : 0;
  return [height < rests(x, z)[0] - 0.4 ? 0 : often + path, more, own];
}

/** What was lost in cell (i, j), if anything. */
function lost(i, j) {
  const key = `${i},${j}`, draw = drawing(key);
  const at = { x: (i + 0.04 + 0.92 * draw(1)) * CELL, z: (j + 0.04 + 0.92 * draw(2)) * CELL };
  const [height] = land.survey(at.x, at.z);
  // people lose things where they sit and swim: just above the water's edge, less and less inland,
  // and wherever there is something to see
  const place = placesNear(at.x, at.z, WIDEST).map(({ kind, away }) => ({ ...PLACES[kind], away })).find(({ away, reach }) => away < reach);
  const rock = rockAt(at.x, at.z);  // between rocks the surf leaves what is heavy: most of all what anglers lose there
  const ashore = [0.9 * Math.exp(-(((height - 0.4) / 1.5) ** 2)), {}, {}], inland = rock === null ? soil(at.x, at.z, height) : null, [laid, much, own] = inland ?? ashore;
  const often = rock === null ? Math.max(laid, place ? 0.65 : 0) : 1;
  if (draw(3) > often || height < -0.7 || place?.away < place?.core || (rock !== null && rock > -BED)) return null;
  if (draw(10) < place?.own?.[1]) return lying(place.own[0], at, key, draw);
  if (draw(11) < 0.035 && banksNear(at.x, at.z, 11).length) return lying('seal tag', at, key, draw);
  const more = (name) => (rock === null ? (place?.more[name] ?? 1) * (much[name] ?? 1) : name === 'fish hook' ? 3 : HEAVY[name] ? 2 : 0.35);
  const common = (name) => THINGS[name].common[height < 0.12 && !inland ? 1 : 0] + (own[name] ?? (place?.more[name] ? FEW[name] ?? 0 : 0));
  const thing = lying(pick(draw(4), NAMES, (name) => common(name) * more(name)), at, key, draw);
  if (rock !== null) thing.deep = Math.min(thing.deep, -rock - 0.02);
  return { ...thing, told: Boolean(place && thing.missed) }; // somebody may tell you what number it has
}

const known = new Map();
/** All that is or was in it. */
function inCell(i, j) {
  const key = `${i},${j}`;
  if (known.size > 5000) known.clear();
  if (!known.has(key)) known.set(key, [lost(i, j) ?? []].flat().flatMap(company));
  return known.get(key);
}

const ASIDE = Math.max(...Object.values(STORIES).map(({ near }) => near?.[1] ?? 0));

/** What lies where somebody stopped on their way today (see trails.js), if anything. */
function dropped({ x, z, kind, key }) {
  const { things, near: [least, most] = [], found } = STORIES[kind], draw = drawing(key);
  if (!things) return null;
  const off = least + (most - least) * draw(1), way = TAU * draw(2);
  const thing = lying(pick(draw(4), Object.keys(things), (name) => things[name]), { x: x + off * Math.cos(way), z: z + off * Math.sin(way) }, key, draw);
  return { ...thing, deep: Math.min(0.16, thing.deep), found }; // not so deep that nobody could hear it
}

const left = new Map();
/** What is left of a mark under the beach, where it was (see marks.js). */
function remains(mark) {
  if (!left.has(mark.key)) {
    const nth = (n) => `${mark.i},${mark.j},${1000 * (mark.n + 1) + n}`;
    left.set(mark.key, MARKS[mark.kind].holds(drawing(nth(0))).flatMap(([name, along, across, often], n) => {
      const key = nth(n + 1), draw = drawing(key), [x, z] = placed(mark, [along, across]);
      return draw(15) < often ? [lying(name, { x, z }, key, draw)] : [];
    }));
  }
  return left.get(mark.key);
}
const FARTHEST = Math.max(...Object.values(MARKS).map(({ size }) => size[0]));

const sunk = new Map();
/** What lies in a streak of black sand (see dregs.js): not as deep as elsewhere, since so much sand is gone. */
function sunkIn(streak) {
  if (sunk.size > 200) sunk.clear();
  if (!sunk.has(streak.key)) {
    sunk.set(streak.key, holds(streak).map(([name, x, z, key]) => {
      const thing = lying(name, { x, z }, key, drawing(key));
      return { ...thing, deep: Math.max(0.025, 0.65 * thing.deep), found: thing.kind === TRASH ? undefined : 'the storm laid it free', missed: undefined };
    }));
  }
  return sunk.get(streak.key);
}

/** The whistle that a dog used to be called with: where it has shown you that it lies, if it has. */
let whistle = null;
function shown() {
  const [x, z, key] = pouch.dog.shows ?? [];
  if (key !== whistle?.key) whistle = key ? { ...lying('whistle', { x, z }, key, drawing(key)), deep: 0.09, notes: ['it pricks up its ears. it knows this one'], after: undefined } : null;
  return whistle;
}
/** A dog knows that it lies there. */
export function shows(x, z) {
  pouch.dog.shows = [x, z, `${Math.floor(x / CELL)},${Math.floor(z / CELL)},77`];
}

/** Everything within `reach` metres of a place. */
export function around(place, reach = 0.8) {
  const found = [], from = (v) => Math.floor((v - reach - NEARBY) / CELL), to = (v) => Math.floor((v + reach + NEARBY) / CELL);
  const streaks = dregsAt(place.x, place.z, reach);
  const see = (thing) => {
    if (!thing || pouch.dug.has(thing.key) || Math.hypot(thing.x - place.x, thing.z - place.z) > reach || (streaks.length && taken(thing))) return;
    const rock = rockAt(thing.x, thing.z);       // some of it is laid where nobody asked for rocks
    if (rock === null || rock < -0.02) found.push(thing);
  };
  for (let i = from(place.x); i <= to(place.x); i++) for (let j = from(place.z); j <= to(place.z); j++) inCell(i, j).forEach(see);
  for (const spot of trails.spots(place, reach + ASIDE)) see(dropped(spot));
  for (const mark of marksNear(place.x, place.z, reach + FARTHEST)) remains(mark).forEach(see);
  for (const streak of streaks) sunkIn(streak).forEach(see);
  see(shown());
  return found;
}

const WINDS = ['north', 'north east', 'east', 'south east', 'south', 'south west', 'west', 'north west'];
/**
 * What somebody still misses at one of the places, if anything: the thing, and what you are told: what
 * it is, which way from there, and what number to look for.
 */
export function missing({ kind, x, z }) {
  const [thing] = around({ x, z }, PLACES[kind].reach).filter(({ missed }) => missed).sort((a, b) => a.draw(9) - b.draw(9));
  if (!thing) return null;
  let gx = 0, gz = 0;             // which way the land rises, all in all
  for (let a = 0; a < 2 * Math.PI; a += Math.PI / 8) for (const r of [12, 24, 36]) {
    const c = Math.cos(a), s = Math.sin(a), height = Math.min(3, Math.max(-1, land.survey(x + r * c, z + r * s)[0]));
    gx += height * c;
    gz += height * s;
  }
  const dx = thing.x - x, dz = thing.z - z, far = Math.hypot(dx, dz), up = (dx * gx + dz * gz) / far / Math.hypot(gx, gz);
  const whither = coastal(x, z) < 0.5 || PLACES[kind].up ? `to the ${WINDS[Math.round(8 * Math.atan2(dz, dx) / TAU + 8) % 8]}` : up > 0.7 ? 'towards the dunes' : up < -0.7 ? 'towards the sea'
    : `along the shore, the sea on your ${dz * gx > dx * gz ? 'right' : 'left'}`;
  const steps = 5 * Math.round(far / 1.05 / 5); // as long as they are when you stroll
  return { ...thing, words: [thing.missed, `${steps ? `some ${steps} steps` : 'a step or two'} ${whither}    it should read about ${THINGS[thing.name].id[0]}`] };
}

const A2 = 0.14 ** 2; // the coil's radius, squared
const B2 = 0.5 ** 2;  // and how far off the edge of its field still finds something, though not deep down
const FRINGE = 0.08;  // how strong that is
const PHASE = Math.PI / 44; // radians per step of ID
const FAINTEST = 0.003;

/**
 * The wave the coil at `place` receives: the sum of what every thing around it sends back.
 * `clear` tells how deep the sand has been dug away at a place, `above` how high over the sand
 * the coil is held, `wet` 0..1 whether salt water washes round it, `damp` 0..1 whether rain has soaked
 * the sand. Then, people who do this say, you hear a little deeper.
 *
 * `level` is how loud that is, `under` how loud it would be without the edge of the field, which only tells that there is
 * something about. `id` is which metal it means, and `deep` how far down it is, in metres, if it is a coin and right under
 * the coil. Large things seem shallower, small ones and those off to a side deeper.
 *
 * Black sand is iron, too. It mutters while the coil is moved over it, too low for anything you would dig for.
 */
export function listen(place, t, { clear = () => 0, above = 0, wet = 0, damp = 0 } = {}) {
  let x = 0, y = 0, ox = 0, oy = 0;
  for (const thing of around(place, 1.2)) {
    const dx = thing.x - place.x, dz = thing.z - place.z, off = Math.hypot(dx, dz);
    const down = 0.03 + above + Math.max(0, thing.deep - clear(thing.x, thing.z));
    // the field weakens on its way down, and its echo again on the way up
    let a = (1 + 0.5 * damp) * thing.strength, id = thing.id;
    if (thing.edge !== undefined) id += (thing.edge - id) * (1 - Math.exp(-((off / 0.1) ** 2)));
    if (thing.broken) a *= 1 - thing.broken * (0.5 + 0.5 * Math.cos(75 * dx + 50 * dz + 9 * t + thing.id));
    const middle = a * (A2 / (A2 + off * off + down * down)) ** 3, edge = a * FRINGE * (B2 / (B2 + off * off + 5 * down * down)) ** 3;
    x += re(middle, id * PHASE);
    y += re(middle, id * PHASE - Math.PI / 2);
    ox += re(edge, id * PHASE);
    oy += re(edge, id * PHASE - Math.PI / 2);
  }
  // the circuit's own noise, and salt water, which conducts a little
  const hiss = 0.0004 + 0.001 * wet, ore = dark(place.x, place.z);
  if (ore) {
    const a = 0.0024 * ore * (1 + 0.8 * Math.cos(29 * place.x + 13 * place.z) * Math.cos(17 * place.x - 23 * place.z)) * (A2 / (A2 + above * above)) ** 2;
    x += re(a, -8 * PHASE);
    y += re(a, -8 * PHASE - Math.PI / 2);
  }
  x += re(hiss, 41 * t) + re(hiss, 67.3 * t + 1);
  y += re(hiss, 53.1 * t + 2) + re(hiss, 29.7 * t);

  const size = Math.hypot(x, y), loud = (v) => Math.min(1, Math.max(0, Math.log10(v / FAINTEST) / 2.2));
  const deep = Math.max(0, Math.sqrt(A2 * Math.max(0, size ** (-1 / 3) - 1)) - 0.03 - above);
  x += ox;
  y += oy;
  return { x, y, level: loud(Math.hypot(x, y)), under: loud(size), deep, id: Math.round(Math.min(40, Math.max(-9, Math.atan2(y, x) / PHASE))) };
}

/** What to say about something you keep: a note, with its year filled in. `before`: what you had kept by then. */
export function describe({ name, notes, turns, years, after: [mate, words] = [], draw }, before = []) {
  const have = (one) => before.filter(([kept]) => kept === one).length;
  if (have(mate) && have(name) === (mate === name ? 1 : 0)) return words;
  const n = have(name), last = notes.length - 3;
  const note = notes[!turns ? Math.floor(draw(7) * notes.length) : n < last ? n : last + (n - last) % 3];
  return years ? note.replace('9', Math.round(years[0] + (years[1] - years[0]) * draw(8))) : note;
}

// What you carry, and where and when you left. Kept in this browser if it allows that.
//
// dug: cells that are empty now. found: how many of each thing. kept: [name, cell] of everything
// that is not trash, in the order you found it; the cell tells the rest of its story. places: [key,
// kind] of those you have been to. missed: the cells of what you were told somebody still misses. best: how often a stone
// of yours touched the water, at most. written: what is left of your writing in the sand, newest first (see strokes.js).
// kites: where you have left those that you took along, each as [x, z] (see pegs.js). marks: the keys of what you have seen
// from above that lies under the beach (see marks.js). dog: how much the dog trusts you, 0..1, whether you have met, how often it
// has brought you a stick, whether you have ever called it, and where it has shown you a whistle, [x, z, cell] (see dog.js). cards: how many postcards you have kept.
// met: who of those that live in rock pools you know (see pools.js). seen: the squares of the map that are no longer blank (see known.js).
// heard: whose voices you know, and which insects (see voices.js and main.js).
// lands: those that you have been to, and whole: those of them that you have seen all of. goal: where you want to go, [x, z, name].
const KEY = 'standing-wave';
export const pouch = { dug: new Set(), found: {}, kept: [], places: [], missed: [], best: 0, written: [], kites: {}, marks: new Set(), dog: { trust: 0, met: 0, fetched: 0, called: 0, shows: null }, cards: 0, met: [], heard: [], at: null, seen: unfold(''), lands: ['shore'], whole: [], goal: null };
try {
  const { dug, found, kept, places, missed, best, written, kites, marks, dog, cards, met, heard, at, time, seen, lands, whole, goal } = JSON.parse(localStorage.getItem(KEY)) ?? {};
  hours.time = time ?? hours.time;
  Object.assign(pouch, { dug: new Set(dug), found: found ?? {}, places: places ?? [], missed: missed ?? [], best: best ?? 0, written: unpack(written ?? []), kites: kites ?? {}, marks: new Set(marks), dog: { ...pouch.dog, ...dog }, cards: cards ?? 0, met: met ?? [], heard: heard ?? [], at: at ?? null,
    seen: unfold(seen), lands: lands ?? ['shore'], whole: whole ?? [], goal: goal ?? null });
  pouch.kept = kept ?? remember();
} catch { /* a new pouch, then */ }

/** The name on the dog tag that you found last, or none. */
export function dogTag() {
  const n = pouch.kept.findLastIndex(([name]) => name === 'dog tag');
  return n < 0 ? '' : THINGS['dog tag'].notes[Math.floor(drawing(pouch.kept[n][1])(7) * THINGS['dog tag'].notes.length)].match(/^[a-z]+/)[0];
}

/** Whether you have ever dug for something, and not only picked up what you saw. */
export function hasDug() {
  for (const key of pouch.dug) if (key[0] !== 'g') return true;
  return false;
}

/** For pouches from before there was `kept`. Which cell held what is forgotten, so any will do. */
function remember() {
  const cells = [...pouch.dug];
  return Object.entries(pouch.found).filter(([name]) => THINGS[name]?.kind > TRASH)
    .flatMap(([name, n]) => Array.from({ length: n }, () => [name, cells.pop() ?? '0,0']));
}

/** Puts a thing in the pouch. Returns how many of its kind you have now. */
export function take({ name, kind, key }) {
  pouch.dug.add(key);
  if (kind !== TRASH) pouch.kept.push([name, key]);
  return pouch.found[name] = (pouch.found[name] ?? 0) + 1;
}

/** Every kind of thing worth keeping that the beach holds, with the stories of those you have. */
export const collection = () => Object.keys(KEPT).filter((name) => KEPT[name].kind !== TRASH).map((name) => ({
  ...KEPT[name], name,
  stories: pouch.kept.flatMap(([one, cell], n) => (one !== name ? []
    : [describe({ ...KEPT[name], name, draw: (GIFTS[name] ? chances : drawing)(cell) }, pouch.kept.slice(0, n))])),
}));

export function keep({ x, z, yaw, stood }) {
  if (Number.isFinite(x + z + yaw)) pouch.at = { x, z, ...stood, yaw };
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...pouch, dug: [...pouch.dug].filter((key) => !bygone(key) && !buriedAgain(key)), marks: [...pouch.marks], written: pack(pouch.written), seen: fold(pouch.seen), time: Math.round(hours.time) }));
  } catch { /* it lasts until you leave */ }
}

const several = (name) => name.replace(/(tooth|ny|ty|ch|ss|x|s|)(?= with| of|$)/, (end) => ({ tooth: 'teeth', ny: 'nies', ty: 'ties', ch: 'ches', ss: 'sses', x: 'xes' })[end] ?? 's');

/** Where you have been, in at most `most` letters. */
function travels(most) {
  const all = { ...PLACES, ...MARKS, pools: { words: ['rock pools'] } }, kinds = [...new Set(pouch.places.map(([, kind]) => kind))].filter((kind) => all[kind]);
  const words = kinds.map((kind) => {
    const [name] = all[kind].words, n = pouch.places.filter(([, one]) => one === kind).length;
    return n > 1 && !name.endsWith('s') ? `${n} ${several(name.replace(/^an? /, ''))}` : name;
  });
  const been = `been to ${words.join(', ').replace(/, ([^,]*)$/, ' and $1')}`;
  return !words.length ? '' : been.length > most ? `been to ${pouch.places.length} places` : been;
}

/** What you have, as lines of at most `most` letters. */
export function tally(most) {
  const have = Object.entries(pouch.found).filter(([name]) => KEPT[name]), counts = {};
  const trash = have.reduce((sum, [name, n]) => sum + (KEPT[name].kind === TRASH ? n : 0), 0);
  for (const [name, n] of have) {
    const { kind, counted = name } = KEPT[name];
    if (kind !== TRASH) counts[counted] = [kind, (counts[counted]?.[1] ?? 0) + n];
  }
  const kept = Object.entries(counts).sort(([, [a]], [, [b]]) => b - a).map(([name, [, n]]) => (n > 1 ? `${n} ${several(name)}` : name));
  const lines = trash ? [`${trash} bit${trash > 1 ? 's' : ''} of trash off the beach`] : [];
  for (const words of kept) {
    if (lines.length > 1 && `${lines.at(-1)}, ${words}`.length <= most) lines.push(`${lines.pop()}, ${words}`);
    else lines.push(words);
  }
  const been = travels(most);
  return been ? [...lines.slice(0, 4), been] : lines.slice(0, 5);
}
