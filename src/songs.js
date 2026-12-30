import { scatter, TAU } from './psi.js';

// What those sing whom you hear and hardly ever see. A song is one gliding tone that swells and dies away with every note: nothing
// but how high it is and how loud, point by point. Whoever knows the birds will know them by it. Who sings where, and at what hour,
// is told in voices.js, and how that gets to your ears in sound.js.

const POINTS = 400;                // in a second: fine enough for the forty beats of a nightjar
const A = 55;                      // Hz: a few of them sing notes of the chord that the land hums (see sound.js)

// A note: [when it begins, how long it lasts, s, how high it is at first, in the middle and in the end, Hz, how loud, 0..1].
const times = (many, f) => Array.from({ length: Math.round(many) }, (_, n) => f(n));

/** Notes of a few syllables, each sung some times over before the next. */
function* babble(own, lasts) {
  let at = 0, n = 0;
  while (at < lasts) {
    const draw = (k) => own(++n * 3.7 + k), many = 2 + Math.floor(5 * draw(1)), pace = 0.05 + 0.06 * draw(2) ** 2, low = 2300 + 2300 * draw(3), wide = 500 + 1500 * draw(4), kind = draw(5);
    const [a, b, c] = kind < 0.35 ? [low, low + wide, low] : kind < 0.65 ? [low + wide, low + 0.3 * wide, low] : kind < 0.85 ? [low, low + 0.6 * wide, low + wide] : [low + 0.4 * wide, low, low + 0.7 * wide];
    for (let k = 0; k < many; k++) { yield [at, 0.82 * pace, a, b, c, 0.5 + 0.5 * draw(6)]; at += pace; }
    at += 0.012 + 0.03 * draw(7);
  }
}

// Of each: how loud it is a metre away, how far it carries, m, how much of its overtones there is; how fast each note arrives (0.5: as it
// leaves; less: faster); and its notes, of which no two songs have quite the same. `own(n)`: repeatable numbers, 0..1. If it `hisses`, it is no tone.
export const SONGS = {
  // A rattle that runs downhill, and stumbles at the bottom.
  chaffinch: {
    loud: 0.09, carries: 30, share: [1, 0.06], skew: 0.55,
    notes: (own) => {
      const by = 0.95 + 0.1 * own(1), one = 5 + Math.floor(3 * own(2)), two = 5 + Math.floor(2 * own(3)), notes = [];
      let at = 0;
      for (const [many, pace, from, to] of [[one, 0.135, 5500, 3700], [two, 0.112, 4700, 3000], [5, 0.088, 4000, 2500]])
        for (let n = 0; n < many; n++) { notes.push([at, 0.72 * pace, from * by, 0.9 * (from + to) / 2 * by, to * by, 0.55 + 0.45 * Math.min(1, at)]); at += pace; }
      notes.push([at + 0.01, 0.13, 2500 * by, 3900 * by, 5100 * by, 1], [at + 0.14, 0.17, 5000 * by, 3300 * by, 2300 * by, 0.95], [at + 0.34, 0.09, 2700 * by, 3100 * by, 2900 * by, 0.4]);
      return notes;
    },
  },
  // Unhurried, like somebody who whistles to himself; and then a whisper of something else.
  blackbird: {
    loud: 0.085, carries: 40, share: [1, 0.1, 0.03], skew: 0.5,
    notes: (own) => {
      const scale = [32, 36, 40, 45, 48, 54].map((ratio) => A * ratio), notes = [];
      let at = 0, step = Math.floor(6 * own(1));
      for (let n = 0; n < 4 + Math.floor(4 * own(2)); n++) {
        const next = Math.min(5, Math.max(0, step + Math.round(4 * own(5 + n) - 2))), lasts = 0.13 + 0.2 * own(20 + n), slides = own(40 + n) > 0.55;
        notes.push([at, lasts, scale[step] * 0.98, scale[step], slides ? scale[next] : scale[step] * 0.99, 0.7 + 0.3 * own(60 + n)]);
        at += lasts * (0.95 + 0.35 * own(80 + n));
        step = next;
      }
      for (let n = 0; n < 7; n++) { notes.push([at + 0.04, 0.05, 4300 + 2100 * own(100 + n), 5200 + 1500 * own(110 + n), 4100 + 1800 * own(120 + n), 0.16]); at += 0.055 + 0.04 * own(130 + n); }
      return notes;
    },
  },
  // Two notes over and over, like a pump that wants oil.
  'coal tit': {
    loud: 0.065, carries: 28, share: [1, 0.05], skew: 0.5,
    notes: (own) => { const high = 5300 + 500 * own(1), low = high * (0.72 + 0.06 * own(2)), pace = 0.24 + 0.06 * own(3); return times(5 + 5 * own(4), (n) => [[n * pace, 0.08, high, high * 1.02, high, 0.9], [n * pace + 0.1, 0.11, low, low * 1.01, low * 0.98, 0.8]]).flat(); },
  },
  // It is always farther off than you think.
  cuckoo: {
    loud: 0.085, carries: 130, share: [1, 0.07, 0.02], skew: 0.5, hollow: true,
    notes: (own) => times(4 + 7 * own(1), (n) => [[1.28 * n, 0.19, 12.3 * A, 12.1 * A, 11.8 * A, 0.85], [1.28 * n + 0.42, 0.27, 10 * A, 10.05 * A, 9.8 * A, 1]]).flat(),
  },
  // Sixteen blows in the time of a breath, on a dry bough.
  woodpecker: {
    loud: 0.16, carries: 45, share: [1, 0.5, 0.35, 0.1], skew: 0.2, hollow: true,
    notes: (own) => { const many = 13 + 6 * own(1), bough = 820 + 420 * own(2); return times(many, (n) => [0.041 * n - 0.00042 * n * n, 0.034, bough * 1.15, bough, bough * 0.92, (0.6 + 0.4 * Math.sin(Math.PI * Math.min(1, n / 5) / 2)) * (1 - 0.5 * (n / many) ** 2)]); },
  },
  // It climbs until you no longer see it, and never seems to breathe.
  skylark: { loud: 0.11, carries: 90, share: [1, 0.05], skew: 0.5, notes: (own) => [...babble(own, 5.6)] },
  // A whistle that breaks upwards, and at last bubbles over.
  curlew: {
    loud: 0.075, carries: 90, share: [1, 0.14, 0.05], skew: 0.55, hollow: true,
    notes: (own) => {
      const by = 0.94 + 0.12 * own(1), notes = [];
      let at = 0;
      for (let n = 0; n < 2 + Math.floor(2 * own(2)); n++) { notes.push([at, 0.24, 1080 * by, 1150 * by, 1320 * by, 0.75], [at + 0.22, 0.42, 1500 * by, 2150 * by, 2420 * by, 1]); at += 0.95 + 0.25 * own(3 + n); }
      if (own(9) > 0.4) for (let n = 0; n < 17; n++) { const swells = Math.sin(Math.PI * (n + 1) / 18); notes.push([at, 0.11, (1300 + 260 * swells) * by, (1650 + 420 * swells) * by, (1900 + 480 * swells) * by, 0.35 + 0.6 * swells]); at += 0.185 - 0.075 * swells; }
      return notes;
    },
  },
  // Sharp enough for the surf.
  oystercatcher: {
    loud: 0.075, carries: 60, share: [1, 0.12], skew: 0.5,
    notes: (own) => { let at = 0; return times(5 + 9 * own(1), (n) => { const from = at; at += Math.max(0.15, 0.34 - 0.017 * n); return [from, 0.12, 3150, 3750 + 150 * own(2), 3300, 0.65 + 0.35 * own(5 + n)]; }); },
  },
  // One long note. Then it thinks it over. Then all of the sentence.
  owl: {
    loud: 0.075, carries: 80, share: [1, 0.13, 0.05], skew: 0.45, hollow: true,
    notes: (own) => {
      const pitch = 15.4 * A * (0.95 + 0.1 * own(1)), wait = 2.1 + 1.4 * own(2), notes = [[0, 0.95, 0.93 * pitch, pitch, 0.94 * pitch, 0.9], [wait, 0.11, 0.9 * pitch, 0.95 * pitch, 0.92 * pitch, 0.4]];
      for (let n = 0; n < 5; n++) notes.push([wait + 0.46 + 0.125 * n, 0.15, (0.88 + 0.02 * n) * pitch, (0.93 + 0.02 * n) * pitch, (0.9 + 0.02 * n) * pitch, 0.5 + 0.08 * n]);
      return [...notes, [wait + 1.09, 1.05, pitch, 1.02 * pitch, 0.82 * pitch, 1]];
    },
  },
  // A small motor that runs all night in the heather, now in one gear, now in the other.
  nightjar: {
    loud: 0.065, carries: 100, share: [1, 0.35, 0.2], skew: 0.4,
    notes: (own) => {
      const pitch = 1780 + 160 * own(1), notes = [];
      let at = 0, gear = own(2) > 0.5;
      while (at < 7.4) { const until = Math.min(7.6, at + (gear ? 1.1 + 2.6 * own(at + 3) : 0.35 + 0.8 * own(at + 4))), pace = gear ? 1 / 40 : 1 / 27, high = pitch * (gear ? 1 : 0.88); for (; at < until; at += pace) notes.push([at, 0.8 * pace, high * 1.03, high, high * 0.97, gear ? 0.9 : 1]); gear = !gear; }
      return notes;
    },
  },
  // Somebody blows over the neck of a bottle, far out in the reeds, after two sips from it.
  bittern: {
    loud: 0.2, carries: 110, share: [1, 0.6, 0.34, 0.16, 0.07], skew: 0.5, hollow: true,
    notes: (own) => { const pitch = 158 + 26 * own(1), every = 2.7 + 0.5 * own(2); return times(3 + 3 * own(3), (n) => [[every * n, 0.17, 0.9 * pitch, 0.94 * pitch, 0.88 * pitch, 0.22], [every * n + 0.46, 0.2, 0.92 * pitch, 0.97 * pitch, 0.9 * pitch, 0.32], [every * n + 0.94, 1.15, 0.97 * pitch, pitch, 0.95 * pitch, 1]]).flat(); },
  },
  // It laughs at its own jokes.
  frog: {
    loud: 0.13, carries: 18, share: [1, 0.85, 0.75, 0.35, 0.2, 0.1], skew: 0.35,
    notes: (own) => { const pitch = 460 + 240 * own(1), notes = []; let at = 0; for (let n = 0; n < 4 + 5 * own(2); n++) { for (let k = 0; k < 4; k++) notes.push([at + 0.021 * k, 0.019, pitch * (1 + 0.02 * n), pitch * (1.06 + 0.02 * n), pitch, (0.5 + 0.12 * n) * (1 - 0.12 * k)]); at += 0.13 + 0.02 * own(5); } return notes.map((note) => [...note.slice(0, 5), Math.min(1, note[5])]); },
  },
  // One breath, purred out through the nose.
  toad: {
    loud: 0.1, carries: 28, share: [1, 0.3, 0.12], skew: 0.45,
    notes: (own) => { const pitch = 1340 + 260 * own(1), many = 42 + 30 * own(2); return times(many, (n) => [0.0232 * n, 0.019, pitch, pitch * 1.02, pitch, Math.min(1, 0.25 + n / 12, (many - n) / 3)]); },
  },
  // A comb drawn over an edge, in the heat.
  grasshopper: {
    loud: 0.3, carries: 8, hisses: 1.5, skew: 0.4,
    notes: (own) => { const pace = 0.046 + 0.012 * own(1), many = 14 + 18 * own(2); return times(many, (n) => [pace * n, 0.7 * pace, 1, 1, 1, Math.min(1, 0.3 + n / 6)]); },
  },

  // And those of waders.js, who do not sing. A goose, one would say, with a cold.
  flamingo: {
    loud: 0.07, carries: 75, share: [1, 0.9, 0.95, 0.7, 0.45, 0.3, 0.16, 0.08], skew: 0.35,
    notes: (own) => { const pitch = 285 + 75 * own(1); return times(1 + 2.4 * own(2), (n) => [[0.6 * n, 0.16, 0.9 * pitch, 1.1 * pitch, 1.05 * pitch, 0.75], [0.6 * n + 0.19, 0.27, 1.26 * pitch, 1.3 * pitch, 0.9 * pitch, 1]]).flat(); },
  },
  // What they tell each other while they eat.
  gaggle: {
    loud: 0.035, carries: 32, share: [1, 0.8, 0.7, 0.45, 0.2], skew: 0.4,
    notes: (own) => { const pitch = 195 + 70 * own(1); let at = 0; return times(3 + 6 * own(2), (n) => { const from = at; at += 0.15 + 0.24 * own(5 + n); return [from, 0.09 + 0.05 * own(20 + n), pitch, pitch * (1.04 + 0.12 * own(30 + n)), 0.9 * pitch, 0.5 + 0.5 * own(40 + n)]; }); },
  },
  // A gate that nobody has oiled for years: a tone that breaks off forty times a second.
  heron: {
    loud: 0.11, carries: 65, share: [1, 0.85, 0.95, 0.8, 0.6, 0.42, 0.25, 0.12], skew: 0.3,
    notes: (own) => { const pitch = 330 + 60 * own(1), many = 13 + 5 * own(2); return times(many, (n) => { const s = n / many; return [0.025 * n, 0.023, pitch * (1.05 + 0.2 * Math.sin(Math.PI * s) - 0.25 * s), pitch * (1.1 + 0.2 * Math.sin(Math.PI * s) - 0.25 * s), pitch * (1 - 0.25 * s), Math.min(1, 0.35 + 3 * s) * (1 - 0.6 * s * s)]; }); },
  },
  // It has no voice, but two boards.
  stork: {
    loud: 0.1, carries: 60, share: [1, 0.7, 0.55, 0.4, 0.3, 0.12], skew: 0.2, hollow: true,
    notes: (own) => { const board = 640 + 180 * own(1), many = 24 + 7 * own(2); let at = 0; return times(many, (n) => { const from = at, s = n / many; at += 0.125 - 0.055 * Math.sin(Math.PI * Math.min(1, 1.2 * s)); return [from, 0.03, board * 1.1, board, board * 0.94, (0.6 + 0.4 * Math.sin(Math.PI * s)) * (0.85 + 0.15 * own(50 + n))]; }); },
  },
  // Large wings, close by.
  wings: { loud: 0.4, carries: 14, hisses: 0.42, skew: 0.4, notes: (own) => times(6 + 2 * own(1), (n) => [n * (0.36 + 0.05 * own(2)), 0.27, 1, 1, 1, 0.95 - 0.1 * n]) },
  // You would take it for a hoarse dog.
  roe: {
    loud: 0.14, carries: 90, share: [1, 0.9, 0.95, 0.7, 0.5, 0.3, 0.2, 0.1], skew: 0.3, hollow: true,
    notes: (own) => { const pitch = 330 + 70 * own(1); return times(1 + 2.6 * own(2), (k) => times(9, (n) => { const s = n / 9; return [(1 + 0.35 * own(3)) * k + 0.021 * n, 0.019, pitch * (1.15 - 0.4 * s), pitch * (1.2 - 0.4 * s), pitch * (1.05 - 0.4 * s), (1 - 0.18 * k) * Math.min(1, 0.4 + 4 * s) * (1 - 0.75 * s * s)]; })).flat(); },
  },
  // Off they go: hind feet, forefeet, and a leap.
  hooves: {
    loud: 0.3, carries: 17, share: [1, 0.9, 0.7, 0.6, 0.4, 0.25], skew: 0.16,
    notes: (own) => { let at = 0; return times(9 + 4 * own(1), (n) => { const from = at, fades = 0.9 ** n; at += 0.36 + 0.05 * own(5 + n); return [[from, 0.06, 125, 88, 62, 0.8 * fades], [from + 0.055, 0.05, 118, 84, 60, 0.6 * fades], [from + 0.19, 0.06, 140, 96, 66, fades]]; }).flat(); },
  },
  // Both hind feet, on hollow ground.
  thump: { loud: 0.5, carries: 16, share: [1, 0.9, 0.75, 0.6, 0.4, 0.3, 0.15], skew: 0.14, notes: (own) => times(1 + 1.7 * own(1), (n) => [0.34 * n, 0.13, 132, 84, 55, 1 - 0.25 * n]) },
};

/** A song, worked out: how long it lasts, s, and how high and how loud it is, point by point. `chance`: 0..1, which of all it could be. */
export function score(name, chance) {
  const { notes: sung, skew } = SONGS[name], notes = sung((n) => scatter(chance * 977 + n * 2.39 + 0.17)).sort((a, b) => a[0] - b[0]);
  const lasts = Math.max(...notes.map(([at, long]) => at + long)) + 0.02, many = Math.ceil(lasts * POINTS) + 1;
  const pitch = new Float32Array(many), level = new Float32Array(many);
  let last = 0;
  for (const [at, long, from, over, to, loud] of notes) {
    const first = Math.ceil(at * POINTS), end = Math.min(many - 1, Math.floor((at + long) * POINTS));
    for (let i = first; i <= end; i++) {
      const s = Math.min(1, Math.max(0, (i / POINTS - at) / long)), swell = loud * Math.sin(TAU / 2 * s ** skew) ** 2;
      if (swell < level[i]) continue; // where two overlap you hear the louder
      level[i] = swell;
      pitch[i] = (1 - s) * (1 - 2 * s) * from + 4 * s * (1 - s) * over + s * (2 * s - 1) * to;
    }
    for (let i = last; i < first; i++) if (!pitch[i]) pitch[i] = from; // between two notes it takes breath, already as high as the next
    last = end + 1;
  }
  for (let i = 1; i < many; i++) if (!pitch[i]) pitch[i] = pitch[i - 1];
  level[0] = level[many - 1] = 0;
  return { lasts: (many - 1) / POINTS, pitch, level };
}
