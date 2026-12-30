import { Group, Mesh } from 'three';
import { isHome, lands, LANDS, rests } from './isle.js';
import { darkness, leaves, tip, tuft } from './leaves.js';
import { film } from './light.js';
import { placesNear } from './places.js';
import { scatter, TAU, vacuum } from './psi.js';
import { makeSlots, send } from './slots.js';
import { growth } from './soil.js';
import { offWay } from './ways.js';
import { weather } from './weather.js';
import { gusts, land, lens, shared, sunlit, view } from './world.js';

// The small plants of every land. Marram on the dunes, in tussocks: narrow leaves, rolled up against the drought, and here and there
// a stalk with an ear. Heather on the heath, ferns in the wood, grass and flowers on the meadows, cordgrass and samphire where the
// tide gets to, reeds about the ponds. The waves that colour the ground (see soil.js) decide where there is how much of them.

const colour = ([nm, v, bright]) => film(nm, v).map((c) => c * bright);
/** A leaf, half so broad, in so many pieces. */
const blade = (half, pieces, taper = 2.4) => Array.from({ length: pieces + 1 }, (_, k) => k / pieces).map((s) => [s, half * (1 - s ** taper) ** 0.8]);
/** Of a list, by what level of detail: near, farther off, far, for shadows. */
const at = (level, ...of) => of[level];
const EAR = [[0, 0.0013], [0.45, 0.0012], [0.74, 0.001], [0.77, 0.0045], [0.85, 0.0074], [0.94, 0.0056], [1, 0.0008]], EARS = [EAR[0], EAR[2], EAR[4], EAR[6]];
const FROND = [[0, 0.003], [0.14, 0.004], [0.24, 0.07], [0.38, 0.105], [0.55, 0.088], [0.72, 0.058], [0.88, 0.026], [1, 0.002]];

// Of each: how tall it is, m, at least and at most; up to how far off it is drawn how (so many at once, m, how much broader, to make up
// for what is left out), and its shadow; from where on there are fewer of them; how it gives way to the wind, how much of it is dry, up to which
// of them there are no stalks, how dark it is between its leaves; its colours: fresh, the pale side, dry, stalks; and what it carries. If that
// are flowers, their `blooms`: how large they are, how many petals, how deep they are cut between them, and how large and of what colour the eye is.
// `sweet`: which of its parts insects come to.
const NONE = [0, 0, 0];
const SPECIES = {
  marram: {
    tall: [0.62, 1.07], sorts: [[90, 9, 1], [480, 30, 1.4], [1200, 78, 2]], shadow: [110, 13], thins: [26, 40], habit: [1, 1, 0.5, 0.42], loud: 1,
    coats: [[836, 0.28, 0.55], [832, 0.1, 0.95], [350, 0.96, 0.55], [346, 0.82, 0.72]], heads: [NONE],
    parts: (level, broad) => [
      { many: at(level, 60, 32, 15, 24), foot: 0.17, long: [1.06, 0.26, 0.35], lean: [0.05, 0.5, 0.14], pieces: [['leaf', blade(0.0029 * broad, at(level, 5, 3, 2, 4))]] },
      { many: at(level, 3, 2, 1, 3), foot: 0.09, long: [1.34, 0, 0.16], lean: [0.04, 0, 0.16], pieces: [['stalk', at(level, EAR, EARS, EARS, EAR)]] },
    ],
  },
  grass: {
    sweet: 2, tall: [0.3, 0.56], sorts: [[90, 8, 1], [320, 19, 1.5], [900, 44, 2.6]], shadow: [60, 9], thins: [13, 26], habit: [0.8, 0.55, -1, 0.36], loud: 0.5,
    coats: [[832, 0.52, 0.62], [836, 0.3, 0.7], [352, 0.8, 0.6], [372, 0.55, 0.62]],
    // nothing; daisies, buttercups, cornflowers, poppies, knapweed
    heads: [NONE, [300, 0.12, 3], [892, 1, 0.95], [598, 0.94, 1.15], [486, 1, 0.95], [530, 0.8, 1.15]],
    blooms: [[0, 0, 0, 0, NONE], [1.25, 17, 0.34, 0.34, [906, 0.99, 0.9]], [0.8, 5, 0.22, 0.28, [880, 0.95, 0.55]], [1.05, 9, 0.52, 0.26, [540, 0.9, 0.6]], [1.75, 4, 0.16, 0.27, [560, 0.2, 0.05]], [0.95, 15, 0.5, 0.4, [536, 0.95, 0.6]]],
    parts: (level, broad) => [
      { many: at(level, 44, 20, 9, 14), foot: 1, long: [1.05, 0.1, 0.45], lean: [0.08, 0.16, 0.5], pieces: [['leaf', blade(0.0021 * broad, at(level, 4, 3, 2, 2), 1.6)]] },
      { many: at(level, 6, 3, 1, 0), foot: 0.9, long: [1.45, 0, 0.35], lean: [0.04, 0, 0.25], pieces: [['stalk', [[0, 0.0007 * broad], [0.72, 0.0006 * broad], [0.86, 0.0042 * broad], [1, 0.0008]]]] },
      { many: at(level, 8, 5, 3, 3), of: 8, foot: 0.85, long: [1.3, 0, 0.45], lean: [0.03, 0, 0.3], pieces: [['stem', [[0, 0.0011 * broad], [1, 0.0008 * broad]]], ['flower', [[1, -0.025 * broad ** 0.6], [1, 0.025 * broad ** 0.6]]]] },
    ],
  },
  heather: {
    sweet: 0, tall: [0.26, 0.5], sorts: [[80, 8, 1], [320, 20, 1.5], [900, 44, 2.6]], shadow: [60, 9], thins: [14, 26], habit: [0.14, 0.2, -1, 0.34], loud: 0.25,
    coats: [[836, 0.45, 0.24], [838, 0.36, 0.3], [430, 0.3, 0.28], [430, 0.3, 0.3]],
    heads: [[1040, 0.3, 0.72], [1042, 0.36, 0.6], [1052, 0.26, 0.8], [1034, 0.3, 0.66], [420, 0.34, 0.5], [1046, 0.2, 0.9]],
    parts: (level, broad) => [
      { many: at(level, 72, 34, 14, 18), foot: 1, long: [1.06, 0.4, 0.32], lean: [0.05, 0.34, 0.34], pieces: [
        ['leaf', at(level, [[0, 0.0018], [0.3, 0.0046], [0.72, 0.0038]], [[0, 0.004 * broad], [0.72, 0.004 * broad]], [[0, 0.004 * broad], [0.72, 0.004 * broad]], [[0, 0.004], [0.7, 0.004]])],
        ['spike', at(level, [[0.6, 0.003], [0.7, 0.0068], [0.88, 0.0058], [1, 0.0014]], [[0.6, 0.005 * broad], [0.86, 0.0068 * broad], [1, 0.002 * broad]], [[0.6, 0.007 * broad], [1, 0.004 * broad]], [[0.6, 0.007], [1, 0.004]])],
      ] },
    ],
  },
  fern: {
    tall: [0.6, 1.05], sorts: [[40, 9, 1], [160, 24, 1], [420, 52, 1.1]], shadow: [40, 13], thins: [22, 30], habit: [0.3, 0.22, -1, 0.42], loud: 0.3,
    coats: [[824, 0.6, 0.4], [830, 0.5, 0.54], [366, 0.7, 0.55], [430, 0.4, 0.3]], heads: [NONE],
    parts: (level, broad) => [
      { many: at(level, 11, 9, 7, 8), foot: 0.05, long: [1.1, 0, 0.35], lean: [0.42, 0.36, 0.16], pieces: [['frond', at(level, FROND, FROND.filter((_, k) => k !== 1 && k !== 5), [FROND[0], FROND[2], FROND[4], FROND[7]], [FROND[0], FROND[3], FROND[7]]).map(([s, wide]) => [s, wide * broad])]] },
    ],
  },
  reed: {
    tall: [1.35, 2.1], sorts: [[60, 12, 1], [200, 34, 1.4], [420, 96, 2.2]], shadow: [50, 13], thins: [36, 60], habit: [0.36, 0.45, -1, 0.5], loud: 1.4, mirrored: true,
    coats: [[834, 0.42, 0.5], [836, 0.28, 0.62], [350, 0.8, 0.72], [352, 0.7, 0.6]],
    heads: [[388, 0.4, 0.5], [400, 0.45, 0.42], [380, 0.35, 0.6], [410, 0.4, 0.36], [372, 0.3, 0.7], [394, 0.42, 0.46]],
    parts: (level, broad) => [
      { many: at(level, 20, 12, 7, 10), foot: 0.19, long: [0.92, 0.12, 0.42], lean: [0.04, 0.14, 0.3], pieces: [['leaf', blade(0.0086 * broad, at(level, 5, 3, 2, 3), 1.5)]] },
      { many: at(level, 7, 5, 3, 4), foot: 0.17, long: [1.18, 0, 0.2], lean: [0.02, 0, 0.09], pieces: [['stalk', [[0, 0.0032 * broad], [0.9, 0.0016 * broad]]], ['plume', [[0.84, 0.004 * broad], [0.9, 0.024 * broad ** 0.5], [1, 0.006 * broad]]]] },
    ],
  },
  cordgrass: {
    tall: [0.42, 0.78], sorts: [[90, 9, 1], [360, 24, 1.5], [900, 56, 2.4]], shadow: [80, 12], thins: [18, 36], habit: [0.55, 0.7, 0.45, 0.4], loud: 0.8, mirrored: true,
    coats: [[848, 0.5, 0.62], [842, 0.34, 0.72], [340, 0.8, 0.62], [340, 0.7, 0.7]], heads: [NONE],
    parts: (level, broad) => [
      { many: at(level, 40, 20, 10, 16), foot: 0.62, long: [1.05, 0.1, 0.38], lean: [0.03, 0.1, 0.22], pieces: [['leaf', blade(0.0046 * broad, at(level, 4, 3, 2, 2), 1.8)]] },
      { many: at(level, 4, 2, 1, 2), foot: 0.5, long: [1.3, 0, 0.2], lean: [0.02, 0, 0.08], pieces: [['stalk', [[0, 0.0014 * broad], [0.7, 0.0012 * broad], [0.84, 0.0052 * broad], [1, 0.001]]]] },
    ],
  },
  samphire: {
    tall: [0.1, 0.22], sorts: [[90, 7, 1], [300, 16, 1.6], [600, 32, 2.6]], shadow: [50, 8], thins: [10, 20], habit: [0.08, 0.2, -1, 0.6], loud: 0,
    coats: [[840, 0.5, 0.6], [838, 0.4, 0.6], [452, 0.8, 0.6], [452, 0.8, 0.6]],
    heads: [[836, 0.5, 0.62], [846, 0.5, 0.66], [330, 0.8, 0.62], [452, 0.86, 0.62], [470, 0.9, 0.55], [440, 0.8, 0.6]],
    parts: (level, broad) => [
      { many: at(level, 26, 14, 7, 9), foot: 1.1, long: [1.05, 0.25, 0.45], lean: [0.05, 0.4, 0.35], pieces: [['spike', at(level, [[0, 0.0034], [0.5, 0.0042], [1, 0.002]], ...[1, 1, 1].map((v) => [[0, 0.004 * broad * v], [1, 0.0022 * broad]]))]] },
    ],
  },
};

const ramp = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** How much grows at a place, 0..1: as the ground shows it. */
const grown = (x, z) => ramp(-0.35, 0.45, growth.survey(x, z)[0]);
const LOW = 1.5, HIGH = 9;         // m above the still sea, where marram grows

// What grows at (x, z), if anything: { kind, tall: 0..1 of what it can be, has: what it carries, 0..1 }. `own`: numbers of its own.
// `about`: what is told once for a whole patch: whether it is all shore, the shares of the lands, and what flowers most.
function marram(x, z, own, { home, shares }) {
  const here = growth.survey(x, z)[0];
  if (here < 0.3 * own(3)) return null;
  const [h, gx, gz] = land.survey(x, z), edge = Math.min(1, (h - LOW) / 1.2, (HIGH - h) / 2);
  if (edge < 0.4 * own(4) || Math.hypot(gx, gz) > 0.75) return null;
  if (!home) {
    const [black, shore, dunes, , , , , , shallows] = shares;
    if (0.55 * black + shore + 0.8 * dunes + 0.7 * shallows < own(9)) return null;
  }
  return { kind: 'marram', h, gx, gz, tall: own(5), share: 0.55 + 0.45 * Math.min(1, edge, 1.6 * here), has: own(7) };
}
function herb(x, z, own, { shares, pond, flowers }) {
  let r = own(11), n = 0;
  while (n < 8 && (r -= shares[n]) > 0) n++; // of each land as many as its share is
  const where = LANDS[n];
  if (SANDY.includes(where)) return null;
  const [h, gx, gz] = land.survey(x, z), steep = Math.hypot(gx, gz), one = (kind, share = 1, has = own(7)) => ({ kind, h, gx, gz, tall: own(5), share, has });
  if (steep > 0.85) return null;
  const much = grown(x, z), under = (Math.abs(pond - h) < 1.5 ? rests(x, z)[0] : pond) - h; // m of water over it, if it is in a pond
  if (where === 'marsh') return h < -0.12 || steep > 0.6 ? null : much > 0.35 + 0.3 * own(3) ? one('cordgrass', 0.55 + 0.45 * much) : h > 0.05 && much > 0.12 && own(4) < 0.4 ? one('samphire') : null;
  if (where === 'salt') return under < -0.02 && own(3) < 0.55 * ramp(0.985, 0.8, shares[n]) + 0.5 * ramp(0.1, 0.4, -under) ? one('samphire') : null;
  if (offWay(x, z) < 0.75 + 0.4 * own(8)) return null;
  if (under > -0.25 && under < 0.55 && grown(x + 371, z - 214) > 0.25 + 0.5 * own(3)) return one('reed', 0.75 + 0.25 * ramp(-0.25, 0.1, under));
  if (under > -0.02 || h < 0.24 + 0.1 * own(8)) return null; // nothing of all that likes to stand in water, nor where the tide gets to
  if (where === 'heath') return own(3) < 0.05 + 0.95 * much ? one('heather', 0.7 + 0.3 * much) : own(4) < 0.12 ? one('grass', 0.8, 0) : null;
  if (where === 'wood') {
    const stands = grown(1.7 * x + 90, 1.7 * z + 40);  // ferns grow in company
    return own(3) < 0.85 * ramp(0.35, 0.8, stands) * (0.35 + 0.65 * much) ? one('fern', 0.6 + 0.4 * stands) : own(4) < 0.3 * much ? one('grass', 0.8, own(7) < 0.9 ? 0 : 0.2) : null;
  }
  // a meadow: flowers of one kind grow together, but not everywhere
  let flower = 0, most = 0.25;
  flowers.forEach((many, k) => { const v = 0.7 * many + 0.9 * own(20 + k); if (v > most) { most = v; flower = k + 1; } });
  return own(3) < 0.7 + 0.3 * much ? one('grass', 0.6 + 0.4 * much, own(4) < 0.75 ? (flower + 0.5) / 6 : 0) : null;
}
// Where they may grow: `spacing`, m; as far as `reach` they are looked up, a patch of PATCH × PATCH places at a time
const PATCH = 8, SANDY = ['black', 'shore', 'dunes', 'shallows'];
const LATTICES = [{ spacing: 1.45, reach: 78, what: marram, salt: 0 }, { spacing: 0.8, reach: 96, what: herb, salt: 41, low: 58 }]; // (beyond `low` there is nothing but reeds)
/** Whether there can be reeds within a few metres. */
const wet = (x, z) => { const [pond] = rests(x, z); return pond > -8 && Math.abs(land.survey(x, z)[0] - pond) < 3; };

function sprout({ spacing, what, salt }, i, j) {
  const wide = PATCH * spacing, mx = (i + 0.5) * wide, mz = (j + 0.5) * wide, home = isHome(i * wide, j * wide) && isHome((i + 1) * wide, (j + 1) * wide);
  const shares = lands(mx, mz), sandy = LANDS.reduce((sum, name, n) => sum + (SANDY.includes(name) ? shares[n] : 0), 0), found = {};
  if (what === marram ? sandy < 0.01 : home || sandy > 0.999) return { found: [] };
  const clear = !placesNear(mx, mz, 7 + 0.71 * wide).length, about = {
    home, shares, pond: rests(mx, mz)[0],
    flowers: shares[LANDS.indexOf('meadow')] ? [1, 2, 3, 4, 5].map((k) => growth.survey(0.8 * mx + 131 * k, 0.8 * mz - 97 * k)[0]) : [],
  };
  let low = Infinity, high = -Infinity;
  for (let a = 0; a < PATCH; a++) for (let b = 0; b < PATCH; b++) {
    const u = i * PATCH + a, w = j * PATCH + b, own = (n) => scatter(u * 5.39 + w * 17.17 + n * 3.3 + salt);
    const x = spacing * (u + 0.9 * own(1)), z = spacing * (w + 0.9 * own(2)), one = what(x, z, own, about);
    if (!one || !clear && placesNear(x, z, 7).length) continue;
    const { kind, share, h, ...more } = one, [least, most] = SPECIES[kind].tall;
    low = Math.min(low, h); high = Math.max(high, h + most);
    (found[kind] ??= []).push({ ...more, kind, x, z, h, tall: (least + (most - least) * one.tall) * share, own: TAU * own(6), pick: own(8) });
  }
  for (const list of Object.values(found)) list.sort((a, b) => a.pick - b.pick);
  return { x: mx, z: mz, half: 0.71 * wide + 0.4, mid: (low + high) / 2, tall: (high - low) / 2, found: Object.entries(found) }; // about how high they are: to tell whether you see them
}

const SWEET = 15;                  // m, from as far off as this insects come to a flower
const PEERS = 125;                 // m, up to where they grow for whoever looks through a spyglass
/** How hard the wind blows on them at an offset from you. */
const blowing = (dx, dz) => 0.34 + 0.34 * weather.fair + 0.5 * gusts.at(dx, dz)[0];

export function makePlants() {
  const mesh = new Group(), mirrored = new Group();
  const kinds = Object.fromEntries(Object.entries(SPECIES).map(([name, { sorts, shadow: [dark, close], habit, coats, heads, blooms = [[0, 0, 0, 0, NONE]], parts, mirrored: twice, thins: [thins, over], loud, sweet }]) => {
    const six = (of) => ({ value: Array.from({ length: 6 }, (_, k) => of(k)).flat() }), bloom = (k) => blooms[k % blooms.length];
    const look = { uHabit: { value: habit }, uCoats: { value: coats.flatMap(colour) }, uHeads: six((k) => colour(heads[k % heads.length])), uBlooms: six((k) => bloom(k).slice(0, 4)), uEyes: six((k) => colour(bloom(k)[4])) };
    const drawn = leaves(look), below = darkness(look), make = ([most, far, broad = 1], level) => {
      const shape = tuft(parts(level, broad)), slots = makeSlots(shape, most, { root: 4, own: 4, slope: 2 }), one = new Mesh(shape, level < 3 ? drawn : below);
      one.frustumCulled = one.matrixAutoUpdate = one.visible = false;
      (twice && level < 3 ? mirrored : mesh).add(one);
      return { slots, most, far, mesh: one, count: 0 };
    };
    return [name, { sorts: sorts.map(make), shadow: make([dark, close], 3), reach: sorts.at(-1)[1], thins, over, loud, sweet, close: parts(0, 1), yields: habit[0] }];
  }));
  const all = Object.values(kinds).flatMap(({ sorts, shadow }) => [shadow, ...sorts]);

  const stock = LATTICES.map((lattice) => ({ ...lattice, wide: PATCH * lattice.spacing, patches: new Map(), dry: new Set(), near: [], waits: [], from: [Infinity, 0], ahead: [], seeks: [] }));
  /** Which patches are near, the nearest first; those that have not sprouted yet wait for their turn. */
  function look(one, x, z) {
    const { wide, reach, patches, dry, low = reach } = one, ci = Math.floor(x / wide), cj = Math.floor(z / wide), n = Math.ceil(reach / wide);
    one.from = [x, z];
    if (dry.size > 6000) dry.clear();
    if (patches.size > 2400) for (const [key, patch] of patches) if (!patch.found.length || Math.hypot(patch.x - x, patch.z - z) > 1.6 * reach) patches.delete(key);
    const keys = [];
    for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) {
      const off = Math.hypot((i + 0.5) * wide - x, (j + 0.5) * wide - z);
      if (off < reach + 0.75 * wide) keys.push([off, i, j]);
    }
    keys.sort((a, b) => a[0] - b[0]);
    one.near = [];
    one.waits = [];
    for (const [off, i, j] of keys) {
      const key = `${i},${j}`, patch = patches.get(key);
      if (patch) { if (patch.found.length) one.near.push(patch); } else if (off < low || !dry.has(key)) one.waits.push([key, i, j, off > low]);
    }
  }
  /** Whoever looks through a spyglass sees farther in that direction: which patches are there, in `ahead`, and which have to sprout first, in `seeks`. */
  let peers = [0, 0, 0, 0];          // through how strong a one, which way, and where
  function peer(x, z, seen) {
    const now = [Math.sqrt(lens.power), shared.uFan.value[0], x, z], turned = Math.abs(Math.sin((now[1] - peers[1]) / 2)) * 2 * now[0] ** 2;
    if (now[0] === 1 && peers[0] === 1) return;
    if (Math.abs(Math.log(now[0] / (peers[0] || 1))) < 0.05 && turned < 0.08 && Math.hypot(x - peers[2], z - peers[3]) < 1 && now[0] > 1) return;
    peers = now;
    for (const one of stock) {
      const { wide, reach, patches, low = reach } = one, far = Math.min(PEERS, low * now[0]), ci = Math.floor(x / wide), cj = Math.floor(z / wide), n = Math.ceil(far / wide), found = [];
      one.ahead = [];
      one.seeks = [];
      if (now[0] === 1) continue;
      for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) {
        const dx = (i + 0.5) * wide - x, dz = (j + 0.5) * wide - z, off = Math.hypot(dx, dz);
        if (off > low - wide && off < far && seen(dx, dz, 0.75 * wide)) found.push([off, i, j]);
      }
      for (const [, i, j] of found.sort((a, b) => a[0] - b[0])) {
        const key = `${i},${j}`, patch = patches.get(key);
        if (!patch) one.seeks.push([key, i, j]); else if (patch.found.length && !one.near.includes(patch)) one.ahead.push(patch);
      }
    }
  }
  const BUDGET = 2.5;                // ms of a frame for what sprouts
  function tend(x, z, seen) {
    const until = performance.now() + BUDGET;
    peer(x, z, seen);
    for (const one of stock) {
      if (Math.hypot(x - one.from[0], z - one.from[1]) > 2) look(one, x, z);
      while (one.seeks.length && performance.now() < until) {
        const [key, i, j] = one.seeks.shift(), patch = one.patches.get(key) ?? sprout(one, i, j);
        one.patches.set(key, patch);
        if (patch.found.length && !one.near.includes(patch)) one.ahead.push(patch);
      }
      while (one.waits.length && performance.now() < until) {
        const [key, i, j, far] = one.waits.shift();
        if (far && !wet((i + 0.5) * one.wide, (j + 0.5) * one.wide)) { one.dry.add(key); continue; }
        const patch = sprout(one, i, j);
        one.patches.set(key, patch);
        if (patch.found.length) one.near.push(patch);
      }
    }
  }

  const plants = {
    mesh, mirrored,
    brushed: 0,                    // how much of them is about your legs
    heard: [0, [0, 0]],            // how much of them the wind stirs where you hear it, and on which side
    sweet: [],                     // those near you that bear flowers
    /** Plants what you see of them. `covered`: see strewn.gather. */
    gather(you, covered, t) {
      const seen = view(), much = Math.sqrt(lens.power);
      tend(you.x, you.z, seen);
      for (const sort of all) sort.count = 0;
      const heard = [0, [0, 0]], bright = shared.uBeam.value > 0.01, whole = vacuum.amplitude === 1;
      plants.brushed = 0;
      plants.sweet = [];
      for (const { near, ahead } of stock) for (const patch of ahead.length ? [...near, ...ahead] : near) {
        const px = patch.x - you.x, pz = patch.z - you.z, off = Math.hypot(px, pz) - patch.half, close = off < 14, there = seen(px, pz, patch.half, patch.mid, patch.tall + 0.5);
        if (!close && !there) continue;
        for (const [name, list] of patch.found) {
          const { sorts, shadow, reach, thins, over, loud, sweet } = kinds[name], bears = sweet === undefined ? 2 : name === 'grass' ? 1 / 6 : 0;
          if (off / much > reach) continue; // through a spyglass you see less to both sides: as many of them go farther
          for (const one of list) {
            const { x, z, h, gx, gz, tall, own, has, pick } = one;
            // farther off there is less of it, and what is left grows out of the ground as you come near
            if (pick > 1 - 0.62 * Math.min(1, Math.max(0, (off / much - thins) / over)) && !close) break;
            const dx = x - you.x, dz = z - you.z, away = Math.hypot(dx, dz);
            if (away < 0.8) plants.brushed += tall * loud * (0.8 - away);
            if (away < SWEET && has >= bears && pick < 0.7) plants.sweet.push(one);
            if (away < 14 && loud && pick < 0.5) {
              const force = 2 * loud * tall * Math.max(0, 0.45 + 0.6 * gusts.at(dx, dz)[0]) ** 2 / (1 + (away / 2.5) ** 2);
              heard[0] += force;
              heard[1][0] += force * dx / (away + 1);
              heard[1][1] += force * dz / (away + 1);
            }
            if (away / much > reach || !there || !seen(dx, dz, 1, h)) continue;
            const thin = Math.min(1, Math.max(0, (away / much - thins) / over)), full = Math.min(1, (1 - 0.62 * thin - pick) * 7, (reach - away / much) / (0.15 * reach));
            if (full <= 0 || covered(dx, dz)) continue;
            const sort = sorts.find(({ far, count, most }) => away / lens.power < far && count < most);
            if (!sort) continue;
            const y = whole ? h : land.at(dx, dz)[0], wind = blowing(dx, dz);
            if (!(one.until > t)) { one.sun = sunlit(dx, y + 0.2, dz); one.until = t + 1 + pick; } // it moves slowly
            for (let what = sort; what; what = what !== shadow && away / lens.power < shadow.far && bright && one.sun > 0.01 && shadow.count < shadow.most ? shadow : null) {
              const { slots } = what, n = what.count++;
              slots.root.setXYZW(n, dx, y, dz, tall * full);
              slots.own.setXYZW(n, own, has, one.sun, wind);
              slots.slope.setXY(n, gx, gz);
            }
          }
        }
      }
      plants.heard = heard;
      for (const { slots, mesh: drawn, count } of all) {
        drawn.geometry.instanceCount = count;
        drawn.visible = count > 0;
        if (count) send(slots, count);
      }
    },
    /** Where the tip of one of the first stalks of such a one is just now, as an offset from you (but its height is that over the still sea). */
    tip(one, b, { x, z }, t) {
      const { close, sweet, yields } = kinds[one.kind], dx = one.x - x, dz = one.z - z, [ox, up, oz] = tip(close, sweet, b, one, yields, blowing(dx, dz), t);
      return [dx + ox, one.h + up, dz + oz];
    },
    /** How many of them are drawn now, by kind and level: for tests. */
    get counts() { return Object.fromEntries(Object.entries(kinds).map(([name, { sorts, shadow }]) => [name, [...sorts, shadow].map(({ count }) => count)])); },
  };
  return plants;
}
