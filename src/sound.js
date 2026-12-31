import { exposed } from './isle.js';
import { later } from './later.js';
import { PIPES } from './organ.js';
import { re, scatter, TAU, vacuum } from './psi.js';
import { SONGS } from './songs.js';
import { forgiving } from './steady.js';
import { water } from './water.js';
import { CHORD, gusts, land, landWaves, shared, WIND } from './world.js';

// Two kinds of source, both nothing but sums of sines: oscillators for the notes, and loops
// of thousands of waves in random phase for whatever hisses, washes or crunches. To add up a loop takes a moment,
// so that goes step by step.

const RATE = 44100;
const A = 55; // Hz, the pitch of ratio 1

/** Two channels of Σ Aₙ cos(2πfₙt + φₙ) over every harmonic of the loop, via an inverse FFT. */
function* superpose(bits, spectrum, seed, rate = RATE) {
  const N = 1 << bits, x = new Float64Array(N), y = new Float64Array(N);
  for (let n = 1; n < N / 2; n++) {
    const a = spectrum(n * rate / N);
    const l = TAU * scatter(n + seed), r = TAU * scatter(n * 1.37 + seed + 9);
    // left rides on the real part, right on the imaginary part
    x[n] = a * (Math.cos(l) - Math.sin(r)); y[n] = a * (Math.sin(l) + Math.cos(r));
    x[N - n] = a * (Math.cos(l) + Math.sin(r)); y[N - n] = a * (Math.cos(r) - Math.sin(l));
    if (n % 2048 === 0) yield;
  }
  for (let i = 1, j = 0; i < N; i++) {
    let bit = N >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [x[i], x[j]] = [x[j], x[i]]; [y[i], y[j]] = [y[j], y[i]]; }
    if (i % 32768 === 0) yield;
  }
  for (let size = 2; size <= N; size *= 2) {
    const half = size / 2;
    for (let k = 0; k < half; k++) {
      const c = Math.cos(TAU * k / size), s = Math.sin(TAU * k / size);
      for (let i = k; i < N; i += size) {
        const j = i + half, p = x[j] * c - y[j] * s, q = x[j] * s + y[j] * c;
        x[j] = x[i] - p; y[j] = y[i] - q;
        x[i] += p; y[i] += q;
      }
      if (k % 8192 === 8191) yield;
    }
    yield;
  }
  let power = 0;
  for (let i = 0; i < N; i++) power += x[i] * x[i] + y[i] * y[i];
  const scale = 0.18 / Math.sqrt(power / N / 2), ears = [];
  for (const channel of [x, y]) {
    const ear = new Float32Array(N);
    for (let i = 0; i < N; i++) ear[i] = channel[i] * scale;
    ears.push(ear);
    yield;
  }
  return ears;
}

/** Two channels of an insect: a high note in packets, and those in packets again. */
function* chirp(bits, pitch, beat, song) {
  const N = 1 << bits, turns = (hertz) => Math.round(hertz * N / RATE) * TAU / N; // so that the loop closes
  const [k, b, s] = [pitch, beat, song].map(turns), packet = (kappa, theta) => Math.exp(kappa * (Math.cos(theta) - 1));
  const ears = [new Float32Array(N), new Float32Array(N)];
  for (let i = 0; i < N; i++) {
    const loud = 0.5 * packet(3, b * i) * packet(7, s * i);
    ears.forEach((ear, n) => { ear[i] = loud * (Math.sin(k * i + 0.3 * n) + 0.25 * Math.sin(2 * k * i + 0.3 * n)); });
    if (i % 4096 === 0) yield;
  }
  return ears;
}

/** Adds a note that dies away: `turn` radians and 1/`fade` of its loudness from one sample to the next. */
function pluck(out, from, loud, turn, fade) {
  const r = Math.exp(-1 / fade), twice = 2 * r * Math.cos(turn), N = out.length;
  let last = 0, now = loud * r * Math.sin(turn);
  for (let i = 1; i < 7 * fade; i++) {
    out[(from + i) % N] += now;
    [last, now] = [now, twice * now - r * r * last];
  }
}

/** Two channels of a fire: many short notes that die at once, now and then a loud one. */
function* crackle(bits) {
  const N = 1 << bits, ears = (yield* superpose(bits, band(210, 1.2), 8)).map((roar) => roar.map((v) => 0.45 * v));
  for (const [ear, out] of ears.entries()) {
    yield;
    for (let n = 0; n < 190; n++) {
      const from = Math.floor(N * scatter(n * 3.3)), loud = 0.6 * scatter(n * 7.7) ** 4 * (0.6 + 0.4 * Math.cos(9 * n + 2 * ear));
      pluck(out, from, loud, TAU * (600 + 4800 * scatter(n * 1.9)) / RATE, RATE * (0.001 + 0.005 * scatter(n * 5.1) ** 2));
    }
  }
  return ears;
}

/** Two channels of rain: drop upon drop, each a short note, over the hiss of all those farther away. */
function* patter(bits) {
  const N = 1 << bits, ears = (yield* superpose(bits, band(4200, 1.5), 12)).map((hiss) => hiss.map((v) => 0.5 * v));
  for (const [ear, out] of ears.entries()) {
    for (let n = 0; n < 1300; n++) {
      if (n % 200 === 0) yield;
      const from = Math.floor(N * scatter(n * 1.7 + 0.3)), loud = 0.17 * scatter(n * 2.9) ** 3 * (0.55 + 0.45 * Math.cos(7 * n + 2 * ear));
      pluck(out, from, loud, TAU * (900 + 5200 * scatter(n * 4.3)) / RATE, RATE * (0.0012 + 0.004 * scatter(n * 6.1) ** 2));
    }
  }
  return ears;
}

/** Two channels of cloth in the wind: a rustle in packets, a dozen in a second, which now hurry and now take their time. */
function* flutter(bits) {
  const ears = yield* superpose(bits, band(720, 1.3), 14), N = 1 << bits;
  const [beat, sways, swells] = [12.4, 1.7, 0.6].map((hertz) => Math.round(hertz * N / RATE) * TAU / N);
  for (const [n, ear] of ears.entries()) {
    yield;
    for (let i = 0; i < N; i++) {
      const theta = beat * i + 1.5 * Math.sin(sways * i) + 2.6 * Math.sin(swells * i) + 0.5 * n;
      ear[i] *= 1.9 * (0.12 + 0.88 * Math.exp(3.4 * (Math.cos(theta) - 1))) * (0.72 + 0.28 * Math.cos(sways * i + 1));
    }
  }
  return ears;
}

const DEEP = 11025;               // Hz: fine enough for what is so low
/** Two channels of thunder: a short low wave from every piece of a lightning (see squall.js), as late as that is far away. */
function* roll(pieces) {
  const N = Math.ceil(DEEP * (Math.max(...pieces.map(([after]) => after)) + 0.4)), ears = [new Float32Array(N), new Float32Array(N)];
  for (const [n, [after, loud, hertz, own]] of pieces.entries()) {
    // a packet, its cosine and its swell both told by the two samples before
    const wide = 0.62 * DEEP / hertz, half = Math.ceil(3 * wide), turn = TAU * hertz / DEEP, twice = 2 * Math.cos(turn), from = Math.round(DEEP * (after + 0.1)) - half;
    ears.forEach((ear, c) => {
      const phase = own + 1.3 * c - turn * half;
      let last = Math.cos(phase - turn), now = Math.cos(phase), swell = loud * Math.exp(-half * half / (2 * wide * wide)), grows = Math.exp((half - 0.5) / (wide * wide));
      const sinks = Math.exp(-1 / (wide * wide));
      for (let i = 0; i <= 2 * half; i++) {
        if (from + i >= 0 && from + i < N) ear[from + i] += swell * now;
        [last, now] = [now, twice * now - last];
        swell *= grows;
        grows *= sinks;
      }
    });
    if (n % 6 === 5) yield;
  }
  for (const ear of ears) for (let i = 0; i < DEEP; i++) ear[i] *= Math.sin(TAU / 4 * i / DEEP) ** 2; // it never begins with a bang
  return ears;
}

/** A hump of loudness around `centre` Hz, `octaves` wide. */
const band = (centre, octaves) => (f) => Math.exp(-((Math.log2(f / centre) / octaves) ** 2)) / Math.sqrt(f);

const LOOPS = { // what you hear first comes first
  surf: () => superpose(17, band(420, 1.5), 6),
  sand: () => superpose(15, band(2300, 1.0), 3),
  wash: () => superpose(17, band(900, 1.7), 2),
  wind: () => superpose(17, band(260, 1.1), 1),
  splash: () => superpose(15, band(1300, 1.2), 4),
  fizz: () => superpose(16, band(4600, 0.9), 7),
  blades: () => superpose(16, band(3300, 0.7), 10),
  needles: () => superpose(17, band(1050, 0.95), 11),
  cricket: () => chirp(17, 4150, 29, 1.35),
  katydid: () => chirp(17, 5200, 46, 0.67),
  fire: () => crackle(18),
  rain: () => patter(17),
  flap: () => flutter(17),
};
const played = {}, awaited = {};  // those that are there; what is to be done once another one is
const when = (name, use) => { if (played[name]) use(played[name]); else (awaited[name] ??= []).push(use); };
/** Has all of them worked out, one after the other. */
export const rehearse = () => later(function* () {
  for (const name in LOOPS) {
    played[name] = yield* LOOPS[name]();
    for (const use of awaited[name] ?? []) use(played[name]);
    yield;
  }
});

// The open sea is heard from as far as this, m, and so loud from there.
const AFAR = [60, 130, 260, 480], LOUD = [0.9, 0.5, 0.26, 0.13];
// The notes of bubbles about your legs: the smaller, the higher.
const BUBBLES = [3, 15 / 4, 4, 9 / 2, 5, 6, 15 / 2, 9].map((ratio) => 4 * A * ratio);

// What the detector sings, from foil to silver: the land's chord again.
const TONES = [4, 9 / 2, 5, 6, 15 / 2, 9, 10, 12, 15, 18, 20, 24].map((ratio) => A * ratio);

// The rings of a labyrinth, from outside to its middle: a scale. It leads through them as 3 2 1 4 7 6 5 8.
const RINGS = [1, 9 / 8, 5 / 4, 4 / 3, 3 / 2, 5 / 3, 15 / 8, 2];

// What some of the finds can still do. A voice is its overtones, as [ratio, share], and how fast a note arrives;
// a tune is notes, as [ratio to A, second it begins, seconds it lasts], and how loud.
const REED = [[1, 1], [1.007, 0.6], [2, 0.7], [3, 0.45], [4, 0.24], [5, 0.12]];
const PEA = [[1, 1], [1.017, 0.6], [0.983, 0.6], [2, 0.2], [2.034, 0.12]]; // the pea in it makes three notes of one, which beat
const COMB = [[1, 1], [6.2, 0.12]];
const TUNES = {
  'tuning fork': { voice: [[1, 1], [6.27, 0.05]], skew: 0.13, level: 0.09, notes: [[8, 0, 6]] }, // 440 Hz
  'whistle': { voice: PEA, skew: 0.55, level: 0.035, notes: [[42, 0, 0.16], [42, 0.24, 0.6]] },
  'mouth organ': { voice: REED, skew: 0.5, level: 0.023, notes: [[4, 0, 1], [5, 0, 1], [6, 0, 1], [9 / 2, 1, 0.9], [27 / 4, 1, 0.9], [4, 1.9, 1.7], [6, 1.9, 1.7], [10, 1.9, 1.7]] },
  'music box': { voice: COMB, skew: 0.13, level: 0.06, // a waltz that slows down as its spring does
    notes: [[20, 0], [8, 0], [18, 2], [16, 3], [12, 5], [40 / 3, 6], [20 / 3, 6], [16, 8], [12, 9], [40 / 3, 12], [6, 12], [16, 14], [15, 15], [18, 17], [16, 18], [8, 18], [12, 18.4]]
      .map(([ratio, beat]) => [2 * ratio, 0.2 * beat + 0.0035 * beat ** 2, 1.5]) },
};

/** sin² over a stretched half turn: a wave packet that arrives faster than it leaves. */
const envelope = (level, skew) =>
  Float32Array.from({ length: 256 }, (_, i) => level * Math.sin(Math.PI * (i / 255) ** skew) ** 2);

export function makeSound(ctx) {
  const node = (kind, to, set = {}) => {
    const made = ctx[`create${kind}`]();
    for (const [key, value] of Object.entries(set)) made[key].value = value;
    if (to) made.connect(to);
    return made;
  };
  const buffer = (channels, rate = RATE) => {
    const made = ctx.createBuffer(2, channels[0].length, rate);
    channels.forEach((data, c) => made.copyToChannel(data, c));
    return made;
  };
  const loops = {};
  for (const name in LOOPS) when(name, (channels) => { loops[name] = buffer(channels); });

  const master = node('Gain', ctx.destination, { gain: 0 });
  // The echo of a wide space: many waves, dying away. It must match the device's own rate.
  const hall = node('Convolver', node('Gain', master, { gain: 0.5 })), rate = ctx.sampleRate;
  later(function* () {
    const echo = yield* superpose(16, band(700, 2.2), 5, rate);
    hall.buffer = buffer(echo.map((channel) => channel.map((v, i) => v * Math.exp(-i / rate / 0.55))), rate);
  });

  const outside = node('Gain', master, { gain: 1 }), about = node('Gain', outside); // all that sounds steadily about you
  /** A steady voice: panned, fed dry and to the hall. */
  const voice = (wet) => {
    const pan = node('StereoPanner', about);
    pan.connect(node('Gain', hall, { gain: wet }));
    const gain = node('Gain', pan, { gain: 0 });
    return { gain, pan: pan.pan, set(level, side) { glide(gain.gain, level); glide(pan.pan, side); } };
  };
  const glide = (param, value) => param.setTargetAtTime(value, ctx.currentTime, 0.12);
  const hum = (frequency, wet) => {
    const made = voice(wet);
    // a fainter twin, sharp by a fraction of a hertz: the two beat, each note at its own rate
    const twin = node('Gain', made.gain, { gain: 0.55 });
    node('Oscillator', made.gain, { frequency }).start();
    node('Oscillator', twin, { frequency: frequency + 0.1 + 0.35 * scatter(frequency) }).start();
    return made;
  };
  const loop = (name, playbackRate = 1) => {
    const made = voice(0.1);
    when(name, () => {
      const source = node('BufferSource', made.gain, { playbackRate });
      source.buffer = loops[name];
      source.loop = true;
      source.start();
      made.rate = source.playbackRate;
    });
    return made;
  };

  const chord = CHORD.map((ratio) => hum(A * ratio, 0.8));
  const wind = loop('wind'), wash = loop('wash'), surf = loop('surf'), roar = loop('surf', 0.43), fizz = loop('fizz'), blades = loop('blades'), needles = loop('needles');
  const insects = [loop('cricket'), loop('katydid')], fire = loop('fire'), furrow = loop('sand', 0.86), grit = loop('sand', 1.62);
  const showers = [loop('rain'), loop('rain', 0.79)]; // which are never in step again
  const flap = loop('flap');
  // The hollow of a shell at your ear rings with all of that, at a few pitches of its own.
  const shell = node('Gain', node('StereoPanner', master, { pan: 0.8 }), { gain: 0 });
  const hollow = [[640, 1], [1480, 0.7], [2650, 0.5]].map(([frequency, share]) =>
    Object.assign(node('BiquadFilter', node('Gain', shell, { gain: share }), { frequency, Q: 5 }), { type: 'bandpass' }));
  /** A reedy voice, its overtones fading by `fall` from one to the next. */
  const reed = (frequency, overtones, fall, wet = 0.07) => {
    const made = voice(wet), source = node('Oscillator', made.gain, { frequency });
    const waves = Float32Array.from({ length: overtones + 1 }, (_, n) => (n ? fall ** (n - 1) : 0));
    source.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(overtones + 1), waves));
    source.start();
    return { ...made, frequency: source.frequency };
  };
  const singing = reed(TONES[0], 6, 0.42), iron = reed(97, 14, 0.78), string = reed(2.5 * A, 5, 0.3, 0.3);
  // The pipes of a sea organ, the long ones richer in overtones, and the air that hisses at their mouths.
  const pipes = PIPES.map(({ ratio, long }) => reed(A * ratio, 9, 0.22 + 0.11 * long, 0.55)), hiss = loop('fizz', 0.45);
  /** Whether time stands still for it, as while somebody calls you. All that began then would sound at once in the end. */
  const asleep = () => ctx.state !== 'running' && !ctx.startRendering;
  const afar = new Float32Array(8 * AFAR.length), white = new Float32Array(24).fill(1); // how much of the open sea there is; and how white it was around you
  let steps = 0, heard = 0, din = 0, crashed = 0, next = 0, sang = false, muted = false, ear = 0, tune = null, thunders = [], singers = []; // those that roll, or sing, just now

  /** Where a sound that ends is made: so far to one `side` of you, and so much of it goes to the hall. `over` takes it down again. */
  const spot = (side, wet) => {
    const pan = node('StereoPanner', master, { pan: side }), send = node('Gain', hall, { gain: wet });
    pan.connect(send);
    return [pan, () => { pan.disconnect(); send.disconnect(); }];
  };

  /**
   * One wave packet, from a loop or from a gliding sine. (To set a value is an event in the time of the sound, which goes on while
   * this is being worked out, and no curve may run over one. So nothing asks what time it is before all values are set.)
   */
  function strike({ name, from, to, delay = 0, length: wished, level, skew = 0.45, side = 0 }) {
    if ((name && !loops[name]) || asleep()) return;
    const length = name ? Math.min(wished, loops[name].duration) : wished;
    const [pan, over] = spot(side, 0.25), gain = node('Gain', pan, { gain: 0 }), start = ctx.currentTime + delay;
    gain.gain.setValueCurveAtTime(envelope(level, skew), start, length);
    if (name) {
      const source = node('BufferSource', gain);
      source.buffer = loops[name];
      source.start(start, scatter(steps + delay * 31) * (source.buffer.duration - length), length);
      source.onended = over;
    } else {
      const source = node('Oscillator', gain);
      source.frequency.setValueAtTime(from, start);
      source.frequency.exponentialRampToValueAtTime(to, start + length);
      source.start(start);
      source.stop(start + length);
      source.onended = over;
    }
  }

  // What a gull calls: how many times, how long each is and how long till the next, s, and how high, Hz.
  const CRIES = { cry: [2, 0.62, 0.8, 900], long: [6, 0.4, 0.5, 980], alarm: [5, 0.15, 0.2, 1080] };
  /** Every cry climbs and falls like half a wave, and has a dozen overtones, which far off are lost. */
  function cry(kind, { side, near, away, chance }) {
    if (asleep()) return;
    const [times, length, every, pitch] = CRIES[kind], high = pitch * (0.92 + 0.16 * chance);
    const [pan, over] = spot(side, 0.5), gain = node('Gain', pan, { gain: 0 }), source = node('Oscillator', gain), start = ctx.currentTime + away / 340;
    const share = Float32Array.from({ length: 13 }, (_, n) => (n ? Math.exp(-(((n - 1.7) / 2.6) ** 2) - away * n / 500) : 0));
    source.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(13), share));
    for (let n = 0; n < times; n++) {
      const at = start + every * n, by = 1 + (kind === 'long' ? 0.12 * Math.sin(1.2 * n) : 0.04 * Math.cos(5 * n)), lasts = length * (kind === 'long' && n < 2 ? 1.2 : 1);
      source.frequency.setValueCurveAtTime(Float32Array.from({ length: 48 }, (_, i) =>
        high * by * (0.8 + 0.42 * Math.sin(Math.PI * (i / 47) ** 0.55) + 0.012 * Math.sin(1.9 * i))), at, lasts * 0.98);
      gain.gain.setValueCurveAtTime(envelope(0.16 * near * (n && kind !== 'alarm' ? 0.75 : 1), 0.6), at, lasts);
    }
    source.start(start);
    source.stop(start + every * times + length);
    source.onended = over;
  }

  /** A seal's song: one to three long notes that climb and sink. */
  function moan({ side, away, size, chance }) {
    if (asleep()) return;
    const pitch = A * [4, 9 / 2, 5][Math.floor(8.99 * chance) % 3] / size ** 0.5, near = 1 / (1 + (away / 30) ** 1.3);
    const [pan, over] = spot(side, 0.9), gain = node('Gain', pan, { gain: 0 }), source = node('Oscillator', gain), start = ctx.currentTime + away / 340;
    source.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(12), Float32Array.from({ length: 12 }, (_, n) => (n ? Math.exp(-(((n - 1.5) / 2.1) ** 2) - away * n / 700) : 0))));
    // when each begins, how long it lasts, how high it climbs, how loud it is
    const notes = [[[0, 1.5, 1.5, 0.8], [1.7, 2.7, 1.25, 1]], [[0, 3.4, 1.35, 1]], [[0, 0.9, 1.3, 0.6], [1, 0.9, 1.36, 0.7], [2, 2.4, 1.5, 1]]][Math.floor(2.99 * chance)];
    for (const [at, length, high, loud] of notes) {
      source.frequency.setValueCurveAtTime(Float32Array.from({ length: 64 }, (_, i) =>
        pitch * (1 + (high - 1) * Math.sin(Math.PI * (i / 63) ** 0.7) - 0.14 * i / 63 + 0.011 * Math.sin(0.55 * i))), start + at, 0.98 * length);
      gain.gain.setValueCurveAtTime(envelope(0.12 * near * loud, 0.6), start + at, length);
    }
    source.start(start);
    source.stop(start + 4.5);
    source.onended = over;
  }

  // What wood and iron ring with when they rub: s it takes; how often it sticks and slips a second, at first and at last; and Hz, how much, …
  const RUBS = { sail: { lasts: 0.85, from: 31, to: 44, rings: [[310, 1], [790, 0.5], [1500, 0.16]], loud: 0.11 }, door: { lasts: 1.7, from: 38, to: 104, rings: [[640, 0.8], [1450, 1], [2600, 0.45]], loud: 0.075 } };
  function rub({ lasts, from, to, rings, loud }, { side, delay, near }) {
    if (asleep()) return;
    const [pan, over] = spot(side, 0.35), gain = node('Gain', pan, { gain: 0 }), source = node('Oscillator', gain), start = ctx.currentTime + delay, middle = (from + to) / 2, wander = 6.3 * scatter(++steps);
    const share = Float32Array.from({ length: Math.ceil(3200 / middle) }, (_, n) => (n ? rings.reduce((sum, [f, much]) => sum + much * Math.exp(-(((n * middle - f) / (0.17 * f)) ** 2)), 0.015) / 6 : 0));
    source.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(share.length), share, { disableNormalization: true }));
    source.frequency.setValueCurveAtTime(Float32Array.from({ length: 60 }, (_, i) => { // now it catches, now it lets go
      const s = i / 59;
      return (from + (to - from) * Math.sin(TAU / 4 * s)) * (1 + 0.13 * Math.sin(9 * s + wander) + 0.07 * Math.sin(23 * s + 2 * wander));
    }), start, 0.98 * lasts);
    gain.gain.setValueCurveAtTime(envelope(loud * near, 0.6), start, lasts);
    source.start(start);
    source.stop(start + lasts);
    source.onended = over;
  }

  /** A bark: one short climb and fall of a voice so rich in overtones that it has a vowel; hoarse, as there are two of it that rub against each other. */
  function bark({ side, away, force, chance }) {
    if (asleep()) return;
    const high = 415 * (0.94 + 0.13 * chance), length = 0.15 + 0.05 * chance, near = force / (1 + (away / 20) ** 1.2);
    const [pan, over] = spot(side, 0.45), gain = node('Gain', pan, { gain: 0 });
    const hump = (f, middle, wide) => Math.exp(-(((f - middle) / wide) ** 2));
    const share = Float32Array.from({ length: 16 }, (_, n) => (n ? (0.12 / n + hump(n * high, 980, 460) + 0.32 * hump(n * high, 2350, 700)) * Math.exp(-away * n / 700) : 0)), wave = ctx.createPeriodicWave(new Float32Array(16), share);
    const start = ctx.currentTime + away / 340;
    for (const apart of [1, 1.043]) {
      const source = node('Oscillator', gain);
      source.setPeriodicWave(wave);
      source.frequency.setValueCurveAtTime(Float32Array.from({ length: 40 }, (_, i) => apart * high * (0.7 + 0.62 * Math.sin(Math.PI * (i / 39) ** 0.6))), start, 0.98 * length);
      source.start(start);
      source.stop(start + length);
      source.onended = over;     // they end together
    }
    gain.gain.setValueCurveAtTime(envelope(0.17 * near, 0.42), start, length);
    strike({ name: 'wash', delay: away / 340, length: 0.75 * length, level: 0.5 * near, skew: 0.35, side });
  }

  /** Something good: a few notes of the chord, more of them for the best. */
  const cheer = (kind, delay) => [[], [5, 7, 9], [3, 5, 7, 8, 9, 11]][kind].forEach((n, i) =>
    strike({ from: TONES[n], to: TONES[n], delay: delay + 0.17 * i, length: 1.9, level: 0.055, skew: 0.22, side: 0.12 * (i % 3 - 1) }));

  /** Plays what a thing can still play, if anything, after some seconds, and so many times as loud. */
  function perform(name, delay, loud = 1) {
    const { voice, notes, skew, level } = TUNES[name] ?? { notes: [] };
    if (notes.length) tune = name;
    for (const [ratio, at, length] of notes) for (const [over, share] of voice) {
      const from = A * ratio * over;
      strike({ from, to: from, delay: delay + at, length: length * (over > 4 ? 0.4 : 1), level: loud * level * share, skew, side: 0.02 * (ratio - 20) / 20 });
    }
  }

  const sound = {
    ctx,

    /** Which of your things has played since you asked last, or null. */
    get tune() { const was = tune; tune = null; return was; },
    /** You blow your whistle. */
    blow() { perform('whistle', 0, 2.2); },

    /** Turns all of it off, or on again. Tells whether it is off. */
    mute: () => (muted = !muted),

    /**
     * Retunes every steady voice to where you are and which way you face. `flying`: what you hear of kites (see kites.js);
     * `high`: how far you are up there with one, 0..1.
     */
    update(you, trees, places, grass, t, night, { rain, gloom, mist = 0, fair = 0 }, flying = null, high = 0) {
      if (t < next) return;
      next = t + 1 / 20;
      glide(master.gain, muted ? 0 : vacuum.amplitude);
      const rx = Math.cos(you.yaw), rz = -Math.sin(you.yaw); // your right hand
      const low = 1 - 0.72 * high, keen = (1 + 0.45 * you.quiet) * low; // whoever sits still for a while hears more

      for (const { pan, toward } of thunders) glide(pan, 0.75 * (Math.cos(toward) * rx + Math.sin(toward) * rz));
      for (const { pan, x, z, away } of singers) glide(pan, 0.9 * ((x - you.x) * rx + (z - you.z) * rz) / Math.max(4, away));

      // The land is a chord. Each of its waves is one note: loudest on that wave's crest,
      // heard from the side the wave runs towards.
      chord.forEach((note, n) => {
        const m = landWaves.modes[n + 1], theta = landWaves.phases.value[n + 1];
        const ratio = CHORD[n], close = ratio < 1.5 ? 0.25 : 1; // thin out the crowded bass
        const level = 0.034 * close / Math.sqrt(1 + ratio / 4) * (0.5 + re(0.5, theta)) ** 2;
        note.set(level, 0.8 * (m.kx * rx + m.kz * rz) / Math.hypot(m.kx, m.kz));
      });

      // Pines sigh: behind every needle the wind sheds eddies, the faster the harder it blows. Bare wood hardly does.
      let sighs = 0, itsSighs = 0, strong = 0;
      for (const { away, alive, tall, wind: force, dx, dz } of trees) {
        if (away > 70) break; // they are sorted
        const loud = (alive ? 1 : 0.12) * (tall / 8) * force ** 1.6 / (1 + (away / 8) ** 1.7);
        sighs += loud;
        itsSighs += loud * (dx * rx + dz * rz) / Math.max(2, away);
        strong += loud * force;
      }
      needles.set(0.1 * keen * Math.min(1.6, sighs), sighs > 1e-4 ? 0.9 * itsSighs / sighs : 0);
      if (needles.rate && sighs > 1e-4) glide(needles.rate, 0.62 + 0.38 * Math.min(2.2, strong / sighs));
      // By night there are insects in some of them, which fall silent when you come near.
      const chirps = [[0, 0], [0, 0]];
      if (night) for (const { away, alive, own, pick, dx, dz } of trees) {
        if (away > 70) break;
        if (!alive || own % 1 > 0.7) continue;
        const loud = Math.sin(TAU / 4 * Math.min(1, Math.max(0, (away - 5) / 7))) ** 2 / (1 + (away / 16) ** 2);
        const slot = chirps[pick < 0.6 ? 0 : 1];
        slot[0] += loud;
        slot[1] += loud * (dx * rx + dz * rz) / away;
      }
      insects.forEach((insect, n) => {
        const [level, side] = chirps[n];
        insect.set(0.14 * keen * night * (1 - rain) * Math.min(1, level), level > 1e-4 ? 0.9 * side / level : 0);
      });

      const burning = places.find(({ kind }) => kind === 'fire');
      fire.set(burning ? low / (1 + (burning.away / 4.2) ** 1.7) : 0, burning ? 0.9 * (burning.dx * rx + burning.dz * rz) / Math.max(2, burning.away) : 0);

      // A pipe that is blown harder is louder, and a little sharper.
      const organ = places.find(({ pipes }) => pipes)?.pipes;
      const many = Math.sqrt(1 + (organ ?? []).reduce((sum, { breath }) => sum + breath, 0) / 3); // together they are not as many times as loud
      let air = 0, itsWay = 0;
      pipes.forEach((pipe, n) => {
        if (!organ) return pipe.set(0, 0);
        const { ratio, dx, dz, breath } = organ[n], away = Math.hypot(dx, dz), near = 1 / (1 + (away / 10) ** 1.2), side = 0.9 * (dx * rx + dz * rz) / Math.max(2, away);
        pipe.set(0.22 * low * near * breath ** 1.2 * (ratio / 4) ** 0.25 / many, side);
        glide(pipe.frequency, A * ratio * (1 - 0.018 * (1 - breath) ** 2));
        air += near ** 1.5 * breath;
        itsWay += near ** 1.5 * breath * side;
      });
      hiss.set(0.05 * low * Math.min(1.5, air), air > 1e-4 ? itsWay / air : 0);

      // Water, as you see it: how much of it lies around you, and where waves are breaking.
      const heardAt = [0, 0, 0, 0, 0, 0]; // lying, its side; small waves breaking, their side; great ones, theirs
      for (const [k, [r, share]] of [[3, 0.42], [10, 0.33], [26, 0.25]].entries()) for (let i = 0; i < 8; i++) {
        const angle = (i + r) * TAU / 8, x = r * Math.cos(angle), z = r * Math.sin(angle);
        const ground = land.at(x, z)[0], [level, breaking, roars] = water.at(x, z, ground), side = (x * rx + z * rz) / r;
        const lying = share / 8 * Math.min(1, Math.max(0, 3 * (level - ground))), rush = share / 8 * (breaking - roars), great = 0.25 * share * roars ** 3; // where it falls over, not the foam behind it
        [lying, lying * side, rush, rush * side, great, great * side].forEach((v, n) => { heardAt[n] += v; });
        // and every front of theirs that passes there is heard by itself
        const n = 8 * k + i, fell = roars > 0.6 && white[n] < 0.3;
        white[n] = roars;
        if (!fell || t - crashed < 0.3) continue;
        crashed = t;
        const loud = low * (0.7 + 0.6 * scatter(steps + 3.1 * n)) / (1 + r / 11);
        strike({ name: 'surf', length: 2.4, level: 0.62 * loud, skew: 0.42, side: 0.8 * side });
        strike({ name: 'fizz', delay: 0.35, length: 2.8, level: 0.1 * loud, skew: 0.5, side: 0.8 * side });
        if (r < 20) strike({ from: 74, to: 36, length: 0.55, level: 0.2 * loud, skew: 0.4, side: 0.5 * side });
        steps++;
      }
      // The great waves of the open coast are heard from afar, too: from the sea in so many directions, one of which is asked every time.
      const asked = heard++ % afar.length, way = asked * TAU / 8, far = AFAR[Math.floor(asked / 8)];
      afar[asked] = exposed(you.x + far * Math.cos(way), you.z + far * Math.sin(way));
      afar.forEach((share, n) => {
        const great = 0.01 * share * LOUD[Math.floor(n / 8)] * (0.75 + re(0.25, shared.uSwell.value[1]));
        heardAt[4] += great;
        heardAt[5] += great * (Math.cos(n * TAU / 8) * rx + Math.sin(n * TAU / 8) * rz);
      });
      const [lying, itsSide, rush, rushSide, great, greatSide] = heardAt, all = rush + 0.25 * great, allSide = rushSide + 0.25 * greatSide;
      wash.set(0.24 * keen * Math.sqrt(lying), lying ? 0.8 * itsSide / lying : 0);
      surf.set(low * 4.2 * all ** 0.9 / Math.hypot(1, 5.6 * all), all > 1e-6 ? 0.9 * allSide / all : 0); // never louder than it may be
      fizz.set(0.8 * keen * all ** 0.7, all > 1e-6 ? 0.9 * allSide / all : 0);
      din = low * great / (0.1 + great);
      roar.set(0.75 * din, great > 1e-6 ? 0.75 * greatSide / great : 0);
      // Grass whispers in the gusts, and rustles about your legs.
      const [stirred, whither] = grass.heard;
      blades.set(0.09 * keen * Math.min(1.5, stirred) + 0.14 * low * Math.min(1, grass.brushed * you.pace / 2), stirred ? 0.8 * (whither[0] * rx + whither[1] * rz) / stirred : 0);
      showers.forEach((shower, n) => shower.set(0.3 * rain ** 0.8, 0.5 - n));
      wind.set(0.09 * (1 + 1.7 * high) * (1 - 0.4 * night) * (1 + 0.5 * gloom) * (1 - 0.6 * mist) * (1 + 1.2 * fair) * (1 + 0.9 * gusts.at(0, 0)[0]), -0.5 * (Math.cos(WIND) * rx + Math.sin(WIND) * rz));

      // The harder it blows, the faster a sail beats and the higher its string sings.
      if (!flying) return;
      const [loud, blows, itsPlace] = flying.flap, [hums, drawn, there] = flying.hum;
      flap.set(0.42 * loud, itsPlace);
      if (flap.rate) glide(flap.rate, 0.72 + 0.3 * Math.min(2, blows));
      string.set(0.05 * hums, there);
      glide(string.frequency, 2.5 * A * (0.72 + 0.28 * Math.min(2, drawn)));
    },

    /** What the detector hears, as it hears it. Pitch tells the metal; iron only grunts. */
    sweep({ level, id }, side) {
      if (!level && !sang) return;
      sang = level > 0;
      const now = ctx.currentTime, loud = level ** 0.8 * (1 + 0.9 * din); // what is faint is not to be lost in the surf
      for (const [made, to] of [[singing, id < 0 ? 0 : 0.2 * loud], [iron, id < 0 ? 0.28 * loud : 0]]) {
        made.gain.gain.setTargetAtTime(to, now, to < made.last ? 0.06 : 0.015); // and rings on for a moment, as you may have gone past
        made.last = to;
      }
      if (level && id >= 0) singing.frequency.setTargetAtTime(TONES[Math.min(11, Math.floor(id * 12 / 41))], now, 0.006);
      for (const made of [singing, iron]) made.pan.setTargetAtTime(0.7 * side, now, 0.03);
    },

    /** A scoop goes in. */
    scoop(wet) {
      strike({ name: 'sand', length: 0.46, level: 0.45, skew: 0.75 });
      strike({ name: 'sand', delay: 0.05, length: 0.2, level: 0.25 });
      strike({ from: 88, to: 52, length: 0.22, level: 0.2 });
      if (wet) strike({ name: 'splash', delay: 0.1, length: 0.6, level: 0.4 });
      steps++;
    },

    /** You pick something up out of the sand. For what is worth it, a few notes: see `find`. */
    pick({ ring = [1300, 0.012] }, kind) {
      strike({ name: 'sand', length: 0.16, level: 0.34, skew: 0.4 });
      const [pitch, lasts] = ring;
      for (const [ratio, share] of [[1, 1], [2.76, 0.4]]) strike({ from: pitch * ratio, to: pitch * ratio, delay: 0.09, length: 0.03 + lasts * share, level: 0.13 * share, skew: 0.16 });
      cheer(kind, 0.4);
      steps++;
    },

    /** You hold a shell to your ear, so much of the way. It keeps some of the rest from it. */
    hark(share) {
      if ((share > 0) !== (ear > 0)) for (const tone of hollow) about[share > 0 ? 'connect' : 'disconnect'](tone);
      ear = share;
      glide(shell.gain, 2.4 * ear);
      glide(outside.gain, 1 - 0.55 * ear);
    },

    /** A shutter opens and closes; or somebody takes a card with them. */
    card(what) {
      if (what === 'taken') {
        for (const [delay, level] of [[0, 1], [0.085, 0.7]]) {
          strike({ name: 'sand', delay, length: 0.026, level: 0.3 * level, skew: 0.2, side: 0.1 });
          strike({ from: 2300, to: 900, delay, length: 0.022, level: 0.06 * level, skew: 0.15, side: 0.1 });
        }
        strike({ name: 'wash', delay: 0.16, length: 0.3, level: 0.09, skew: 0.6, side: 0.1 });
        return;
      }
      strike({ name: 'wash', length: 0.4, level: 0.16, skew: 0.7, side: 0.3 });
      for (const [n, delay] of [[5, 0.16], [8, 0.3]]) strike({ from: TONES[n], to: TONES[n], delay, length: 1.3, level: 0.04, skew: 0.2, side: 0.2 });
    },

    /** Paper: you unfold the map or open your notebook, or put it away again; you put a mark on it, or turn a page. */
    leaf(what) {
      steps++;
      if (what === 'turn') {
        strike({ name: 'wash', length: 0.3, level: 0.075, skew: 0.6 });
        for (let n = 0; n < 3; n++) strike({ name: 'sand', delay: 0.05 + 0.07 * n + 0.03 * scatter(steps + 3.7 * n), length: 0.03 + 0.04 * scatter(steps + n), level: 0.05 + 0.05 * scatter(steps + 5.1 * n), skew: 0.3, side: 0.3 - 0.3 * n });
        return;
      }
      if (what === 'mark') { strike({ name: 'sand', length: 0.05, level: 0.12, skew: 0.3 }); strike({ from: 1500, to: 900, delay: 0.03, length: 0.03, level: 0.05, skew: 0.2 }); return; }
      const many = what ? 7 : 4;
      for (let n = 0; n < many; n++) { // each crease snaps by itself
        const delay = (what ? 0.055 : 0.045) * n + 0.03 * scatter(steps + 3.7 * n), level = 0.16 * (0.5 + 0.5 * scatter(steps + 5.1 * n));
        strike({ name: 'sand', delay, length: 0.03 + 0.05 * scatter(steps + n), level, skew: 0.25, side: 0.3 * (scatter(steps + 7 * n) - 0.5) });
      }
      strike({ name: 'wash', length: what ? 0.5 : 0.32, level: 0.1, skew: what ? 0.7 : 0.4 });
    },

    /** The brass tubes of a small spyglass slide out, one after the other, or home again, and stop with a click. */
    tube(out) {
      steps++;
      for (const [n, delay] of out ? [[0, 0], [1, 0.14]] : [[1, 0], [0, 0.09]]) {
        strike({ name: 'sand', delay, length: 0.1, level: 0.075, skew: out ? 0.75 : 0.5, side: 0.12 });
        for (const [ratio, share] of [[1, 1], [2.71, 0.4]]) strike({ from: (1040 + 330 * n) * ratio, to: (1030 + 330 * n) * ratio, delay: delay + 0.09, length: 0.03 + 0.06 * share, level: 0.045 * share, skew: 0.12, side: 0.12 });
      }
    },

    /** You throw something. */
    whoosh() { strike({ name: 'wash', length: 0.34, level: 0.42, skew: 0.8 }); },

    /** Something falls into the water, and it is so large. */
    plop({ dx, dz, away }, { yaw }, size = 1) {
      const side = 0.9 * (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / Math.max(4, away), near = 1 / (1 + away / 12), delay = away / 340;
      strike({ name: 'splash', delay, length: 0.34 * size, level: 0.6 * near * Math.sqrt(size), skew: 0.3, side });
      strike({ from: 340 / size, to: 760 / size, delay: delay + 0.05 * size, length: 0.09 * size, level: 0.2 * near * size, skew: 0.6, side }); // the bubble it draws down with it closes
      steps++;
    },

    /** A stone touches the water and is off again. */
    skip({ dx, dz, away, force }, { yaw }) {
      const side = 0.9 * (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / Math.max(4, away), near = force ** 0.7 / (1 + away / 20), delay = away / 340;
      strike({ name: 'splash', delay, length: 0.07 + 0.11 * force, level: 0.62 * near, skew: 0.32, side });
      strike({ from: 640, to: 900 + 500 * force, delay, length: 0.05, level: 0.17 * near, skew: 0.4, side });
      steps++;
    },

    /** A stone falls on the sand, or against something hard. */
    thud({ dx, dz, away, force, hard }, { yaw }) {
      const side = 0.9 * (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / Math.max(3, away), near = 1 / (1 + away / 10), delay = away / 340;
      strike(hard ? { from: 420, to: 260, delay, length: 0.07, level: 0.4 * near, skew: 0.2, side } : { name: 'sand', delay, length: 0.1 + 0.08 * force, level: 0.55 * force * near, skew: 0.3, side });
      strike({ from: 120, to: 62, delay, length: 0.09, level: (hard ? 0.12 : 0.3 * force) * near, skew: 0.3, side });
      steps++;
    },

    /** The tip of a stick goes through the sand at so many m/s, so far to your right, −1..1. */
    scratch(speed, side) {
      const now = ctx.currentTime;
      furrow.gain.gain.setTargetAtTime(0.4 * (1 - Math.exp(-1.4 * speed)), now, 0.025);
      furrow.pan.setTargetAtTime(0.5 * side, now, 0.05);
    },

    /** Sand slides off it. */
    toss(wet) {
      strike({ name: 'sand', length: 0.5, level: 0.34, skew: 0.4, side: -0.3 });
      strike({ name: 'sand', delay: 0.16, length: 0.5, level: 0.13, skew: 0.35, side: -0.35 });
      if (wet) strike({ name: 'splash', delay: 0.05, length: 0.7, level: 0.25, side: -0.3 });
      steps++;
    },

    /** A drop of wet sand falls on others. `size`: 0..1; `side`: m to the right. */
    drip(size, side) {
      const own = scatter(++steps), pitch = (900 - 420 * size) * (0.8 + 0.5 * own);
      strike({ from: pitch, to: 0.45 * pitch, length: 0.035 + 0.02 * size, level: 0.045 + 0.05 * size * own, skew: 0.15, side: Math.max(-0.6, Math.min(0.6, side)) });
      if (own > 0.5) strike({ name: 'splash', length: 0.05, level: 0.05 * size, skew: 0.2, side: Math.max(-0.6, Math.min(0.6, side)) });
    },

    /** Your hand goes into wet sand, and comes out full. */
    dip() {
      strike({ name: 'wash', length: 0.34, level: 0.12, skew: 0.6, side: 0.25 });
      strike({ name: 'sand', delay: 0.04, length: 0.22, level: 0.1, side: 0.25 });
      steps++;
    },

    /** The tip of your finger goes into still water. */
    plip() {
      const own = scatter(++steps);
      strike({ from: 720 + 240 * own, to: 1500 + 420 * own, delay: 0.012, length: 0.06, level: 0.1, skew: 0.35, side: 0.12 });
      strike({ name: 'splash', length: 0.09, level: 0.09, skew: 0.2, side: 0.12 });
    },

    /** Somewhere among the rocks something small shuts, or a drop falls into a pool. */
    tick({ dx, dz, away, wet }, { yaw }) {
      const side = 0.9 * (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / Math.max(1, away), near = 1 / (1 + (away / 1.6) ** 1.5), own = scatter(++steps);
      if (wet) strike({ from: 900 + 700 * own, to: 1700 + 900 * own, length: 0.045, level: 0.05 * near, skew: 0.3, side });
      else strike({ name: 'sand', length: 0.007 + 0.009 * own, level: (0.08 + 0.12 * own) * near, skew: 0.2, side });
    },

    /** You meet one of those who live in the pools. */
    meet() {
      for (const [n, delay] of [[7, 0], [10, 0.15]]) strike({ from: TONES[n], to: TONES[n], delay, length: 1.5, level: 0.034, skew: 0.2, side: 0.15 });
    },

    /** You go down on your knees, or get up again: on rock, or in sand. */
    kneel(stone) {
      strike({ name: 'wash', length: 0.3, level: 0.13, skew: 0.5 });
      strike({ name: 'sand', delay: 0.16, length: stone ? 0.12 : 0.34, level: stone ? 0.12 : 0.26, skew: 0.4, side: 0.1 });
      strike({ from: stone ? 92 : 66, to: stone ? 60 : 42, delay: 0.14, length: 0.12, level: 0.16, skew: 0.3 });
      steps++;
    },

    /** You sit down in the sand, or get up. */
    settle() {
      strike({ name: 'sand', length: 0.55, level: 0.3, skew: 0.5 });
      strike({ name: 'sand', delay: 0.22, length: 0.5, level: 0.16, skew: 0.4, side: 0.2 });
      strike({ from: 66, to: 40, length: 0.2, level: 0.22 });
      steps++;
    },

    /** A crab runs: eight feet, lighter than you would think. */
    scuttle({ dx, dz, away }, { yaw }) {
      const side = 0.9 * (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / Math.max(1.5, away), near = 1 / (1 + (away / 2.5) ** 1.5);
      for (let n = 0; n < 7; n++) strike({ name: 'sand', delay: 0.045 * n + 0.02 * scatter(steps + n), length: 0.03, level: 0.16 * near * (0.6 + 0.4 * scatter(3 * n + steps)), skew: 0.35, side });
      steps++;
    },

    /**
     * The scoop touches metal, which rings in modes that are no multiples of each other, or cannot, as long as it is `caked`.
     * What it is good for you hear once you see it.
     */
    find({ name, ring = [3100, 0.04], kind }, caked = false) {
      const [pitch, lasts] = ring;
      for (const [ratio, share] of caked ? [[1, 0.5]] : [[1, 1], [2.76, 0.45], [5.4, 0.2]]) {
        for (const [delay, again] of [[0, 1], [0.13, 0.4]]) {
          const from = pitch * ratio;
          if (from < 15000) strike({ from, to: from, delay, length: 0.03 + (caked ? 0.1 : 1) * lasts * share, level: 0.13 * share * again, skew: 0.16 });
        }
      }
      if (caked) return;
      cheer(kind, 0.55);
      perform(name, kind === 1 ? 1.9 : 2.9);
    },

    /** Your finger rubs grit off something, so fast, and more and more of it is bare. */
    rub(speed, side, bare) {
      const now = ctx.currentTime;
      grit.gain.gain.setTargetAtTime(0.32 * (1 - 0.45 * bare) * (1 - Math.exp(-0.22 * speed)), now, 0.03);
      grit.pan.setTargetAtTime(0.4 * side, now, 0.05);
    },

    /** What was left of the crust falls, and now it rings as it should. */
    bare(thing) {
      strike({ name: 'sand', length: 0.3, level: 0.2, skew: 0.3 });
      this.find(thing);
    },

    /** A bell somewhere, struck once. Far off it comes late, and its high notes hardly at all. */
    toll({ dx, dz, away, force }, { yaw }) {
      const side = 0.9 * (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / Math.max(3, away), level = 0.42 * force / (1 + away / 25) ** 1.2;
      for (const [ratio, lasts, share] of [[0.5, 4.6, 0.3], [1, 3.2, 0.6], [1.2, 2.6, 0.5], [1.5, 1.6, 0.25], [2, 2, 0.7], [3, 0.9, 0.35], [4.1, 0.5, 0.2]]) {
        const from = 9 * A * ratio;
        strike({ from, to: from, delay: away / 340, length: lasts, level: level * share * Math.exp(-away * ratio / 600), skew: 0.11, side });
      }
    },

    /** The sail of a mill goes by, or a door opens that has been shut for years. */
    creak({ what, dx, dz, away }, { yaw }) {
      const side = 0.9 * (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / Math.max(3, away), delay = away / 340, near = 1 / (1 + (away / (what === 'door' ? 6 : 17)) ** 1.5);
      if (near < 0.03) return;
      if (what === 'door') {       // the latch
        for (const [at, from, to] of [[0, 1900, 1300], [0.07, 820, 460]]) strike({ from, to, delay: delay + at, length: 0.035, level: 0.2 * near, skew: 0.12, side });
      } else strike({ name: 'wash', delay, length: 0.8, level: 0.3 * near, skew: 0.5, side });
      rub(RUBS[what], { side, delay: delay + 0.24, near });
    },

    /** The horn of a lighthouse in the mist: a long low note, which falls at the end. */
    horn({ dx, dz, away }, { yaw }) {
      const side = 0.8 * (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / Math.max(5, away), level = 0.13 / (1 + away / 160), delay = away / 340;
      for (let n = 1; n < 9; n++) for (const [apart, much] of [[1, 1], [1.006, 0.6]]) {
        const from = 3 * A * n * apart, loud = level * much * Math.exp(-0.32 * (n - 1) - away * n / 2400);
        strike({ from, to: from, delay, length: 2.7, level: loud, skew: 0.42, side });
        strike({ from, to: from * 0.56, delay: delay + 2.1, length: 0.8, level: 0.8 * loud, skew: 0.5, side });
      }
    },

    /** A bird calls, or beats its wings as it takes off. */
    call({ kind, dx, dz, away }, { yaw }) {
      const side = 0.9 * (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / Math.max(4, away), chance = scatter(++steps), near = 1 / (1 + away / 16);
      if (kind === 'wings') {
        for (let n = 0; n < 6; n++) strike({ name: 'wash', delay: 0.05 + 0.29 * n, length: 0.17, level: 0.34 * near ** 2 / (1 + 0.6 * n), skew: 0.6, side });
      } else if (kind === 'twitter' || kind === 'peep') { // sharp little notes, one falling into the next
        for (let n = 0; n < (kind === 'peep' ? 1 + 2 * chance : 9); n++) {
          const from = 2900 + 900 * scatter(steps + 3.1 * n), delay = 0.11 * n + 0.07 * scatter(steps + 5.3 * n);
          strike({ from, to: from * 0.72, delay, length: 0.05, level: 0.09 * near * (0.5 + 0.5 * scatter(n + steps)), skew: 0.6, side });
        }
      } else cry(kind, { side, near, away, chance });
    },

    /** Somebody sings, up in a tree or down in the grass, and stays there while you turn your head. See songs.js and voices.js. */
    sing({ kind, x, z, away, song: { lasts, pitch, level } }, you) {
      if (asleep()) return;
      const { loud, carries, share, hisses, hollow } = SONGS[kind], near = loud / (1 + (away / carries) ** 1.6);
      if (hisses && !loops.blades) return;
      const side = 0.9 * ((x - you.x) * Math.cos(you.yaw) - (z - you.z) * Math.sin(you.yaw)) / Math.max(4, away), one = { x, z, away };
      const [pan, over] = spot(side, hollow ? 0.8 : 0.3), gain = node('Gain', pan, { gain: 0 }), source = node(hisses ? 'BufferSource' : 'Oscillator', gain);
      if (hisses) {
        Object.assign(source, { buffer: loops.blades, loop: true });
        source.playbackRate.value = hisses;
      } else { // far off, the overtones are lost
        const waves = Float32Array.from({ length: share.length + 1 }, (_, n) => (n ? share[n - 1] * Math.exp(-away * (n - 1) / (2 * carries)) : 0));
        source.setPeriodicWave(ctx.createPeriodicWave(new Float32Array(waves.length), waves, { disableNormalization: true }));
      }
      const start = ctx.currentTime + away / 340;
      if (!hisses) source.frequency.setValueCurveAtTime(pitch, start, lasts);
      gain.gain.setValueCurveAtTime(level.map((v) => v * near), start, lasts);
      source.start(start);
      source.stop(start + lasts);
      one.pan = pan.pan;
      singers.push(one);
      source.onended = () => { singers = singers.filter((other) => other !== one); over(); };
    },

    /** A seal sings, lands on its belly, on sand or in shallow water, plunges into the deep, snorts, or comes up for air. */
    seal({ kind, dx, dz, away, size, chance }, { yaw }) {
      const side = 0.9 * (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / Math.max(4, away), near = 1 / (1 + away / 12);
      steps++;
      if (kind === 'song') moan({ side, away, size, chance });
      else if (kind === 'thump') {
        strike({ name: 'sand', length: 0.24, level: 0.8 * near ** 1.5, skew: 0.35, side });
        strike({ from: 72, to: 41, length: 0.17, level: 0.6 * size * near ** 1.5, side });
      } else if (kind === 'paddle') {
        strike({ name: 'splash', length: 0.4, level: 0.7 * near, skew: 0.4, side });
        strike({ from: 120, to: 60, length: 0.16, level: 0.2 * near, side });
      } else if (kind === 'splash') {
        strike({ name: 'splash', length: 0.7, level: 1.1 * near, skew: 0.35, side });
        strike({ name: 'wash', delay: 0.1, length: 1.6, level: 0.5 * near, skew: 0.4, side });
        strike({ from: 140, to: 52, length: 0.3, level: 0.4 * near, side });
      } else for (const [delay, level] of kind === 'snort' ? [[0, 1], [0.24, 0.6]] : [[0.5, 0.8]]) { // air through a wide nose
        strike({ name: 'wash', delay, length: 0.3, level: 0.55 * level * near, skew: 0.3, side });
        strike({ name: 'splash', delay, length: 0.16, level: 0.25 * level * near, skew: 0.3, side });
      }
    },

    /** A dog barks, whines, pants, sniffs, or shakes itself, and all of it flaps; it digs, runs over sand or through water, and lets something fall. */
    dog({ kind, dx, dz, away, force = 1, wet = 0 }, { yaw }) {
      const side = 0.9 * (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / Math.max(2, away), chance = scatter(++steps), near = 1 / (1 + (away / 5) ** 1.4), far = 1 / (1 + away / 14);
      if (kind === 'bark') bark({ side, away, force, chance });
      else if (kind === 'whine') {
        for (const [n, level] of [[1, 0.07], [2, 0.018]]) { // up, and down again
          strike({ from: n * (590 + 80 * chance), to: n * (830 + 90 * chance), length: 0.32, level: level * force * near, skew: 0.62, side });
          strike({ delay: 0.21, from: n * (845 + 90 * chance), to: n * (540 + 60 * chance), length: 0.55, level: level * force * near, skew: 0.25, side });
        }
      } else if (kind === 'pant') strike({ name: 'wash', length: 0.13, level: 0.13 * near, skew: 0.55, side });
      else if (kind === 'sniff') {
        for (let n = 0; n < 2 + 2 * chance; n++) strike({ name: 'fizz', delay: 0.13 * n + 0.03 * scatter(steps + n), length: 0.08, level: 0.3 * near, skew: 0.7, side });
      } else if (kind === 'shake') {
        for (let n = 0; n < 11; n++) {
          const level = 0.5 * near * Math.sin(Math.PI * (n + 0.7) / 12);
          strike({ name: 'sand', delay: 0.06 + 0.108 * n, length: 0.075, level, skew: 0.35, side });
          if (wet > 0.3) strike({ name: 'splash', delay: 0.06 + 0.108 * n, length: 0.12, level: level * wet, skew: 0.4, side });
        }
      } else if (kind === 'dig') strike({ name: 'sand', length: 0.17, level: 0.42 * near, skew: 0.6, side });
      else if (kind === 'drop') {
        strike({ name: 'sand', length: 0.1, level: 0.4 * near, skew: 0.3, side });
        for (const ratio of [1, 2.76]) strike({ from: 410 * ratio, to: 380 * ratio, length: 0.06, level: 0.11 * near / ratio, skew: 0.2, side });
      } else if (kind === 'splash') {
        strike({ name: 'splash', length: 0.6, level: 0.9 * far, skew: 0.35, side });
        strike({ from: 150, to: 60, length: 0.24, level: 0.3 * far, side });
      } else if (kind === 'paddle') strike({ name: 'splash', length: 0.16 + 0.1 * chance, level: 0.42 * force * far, skew: 0.4, side });
      else {
        strike({ name: 'sand', length: 0.05 + 0.03 * chance, level: 0.34 * force * near, skew: 0.4, side });
        if (force > 0.6) strike({ from: 96, to: 58, length: 0.07, level: 0.2 * force * near, side });
      }
    },

    /** There was a lightning. Its thunder is worked out while it is on its way. See squall.js. */
    thunder({ pieces, far, toward }) {
      const begun = ctx.currentTime;
      later(function* () {
        const ears = yield* roll(pieces), most = ears.reduce((all, ear) => ear.reduce((high, v) => Math.max(high, Math.abs(v)), all), 1e-6);
        const pan = node('StereoPanner', outside), gain = node('Gain', pan, { gain: Math.min(28, 0.5 / most) }), source = node('BufferSource', gain), send = node('Gain', hall, { gain: 0.5 }); // never loud
        pan.connect(send);
        source.buffer = buffer(ears, DEEP);
        const start = Math.max(ctx.currentTime, begun + far / 340), one = { pan: pan.pan, toward };
        source.start(start);
        source.onended = () => { thunders = thunders.filter((other) => other !== one); pan.disconnect(); send.disconnect(); };
        thunders.push(one);
      }, true);
    },

    /** You come to a place for the first time. */
    arrive() {
      [3, 5, 7].forEach((n, i) => strike({ from: TONES[n] / 2, to: TONES[n] / 2, delay: 0.24 * i, length: 3, level: 0.05, skew: 0.3, side: 0.2 * (i - 1) }));
    },

    /** You come into one of the rings of a labyrinth, 1..8, each with a note of its own; or `home`, into its middle. */
    tread(ring, home) {
      const from = 4 * A * RINGS[ring - 1];
      for (const [ratio, share] of [[1, 1], [2, 0.3], [2.76, 0.12]]) strike({ from: from * ratio, to: from * ratio, length: 0.6 + 2 * share, level: 0.075 * share, skew: 0.2 });
      if (home) [1, 5 / 4, 3 / 2, 2, 5 / 2].forEach((ratio, n) => strike({ from: 2 * A * ratio, to: 2 * A * ratio, delay: 0.5 + 0.16 * n, length: 4.5, level: 0.045, skew: 0.35, side: 0.2 * (n - 2) }));
    },

    /** You pick something up from the cloth. */
    touch({ name, ring = [3100, 0.04] }) {
      const [pitch, lasts] = ring;
      for (const [ratio, share] of [[1, 1], [2.76, 0.4]]) {
        const from = pitch * ratio;
        if (from < 15000) strike({ from, to: from, length: 0.03 + lasts * share, level: 0.06 * share, skew: 0.16 });
      }
      perform(name, 0.5);
    },

    /** Your trowel hits rock. */
    clink() {
      for (const [ratio, share] of [[1, 1], [2.32, 0.5], [4.25, 0.22]]) strike({ from: 1730 * ratio, to: 1722 * ratio, length: 0.04 + 0.13 * share, level: 0.1 * share, skew: 0.12 });
      strike({ name: 'sand', length: 0.05, level: 0.28, skew: 0.2 });
      steps++;
    },

    /** A foot lands: `depth` metres of water, `force` 0..1, or `aloft` on boards, or on a `trunk`, or on `stone`. */
    step({ depth, force, aloft, trunk, stone }) {
      const side = steps++ % 2 ? 0.15 : -0.15, chance = scatter(steps);
      if (trunk) {              // it lies in the sand, and that takes the ring out of it
        for (const [ratio, share] of [[1, 1], [2.76, 0.24]]) {
          const from = (84 + 24 * chance) * ratio;
          strike({ from: from * 1.12, to: from, length: 0.035 + 0.05 * share, level: 0.5 * share * force, skew: 0.2, side });
        }
        strike({ name: 'sand', length: 0.045, level: 0.15 * force, side });
      } else if (aloft) {       // they are bars that ring for a moment, no two alike
        for (const [ratio, share] of [[1, 1], [2.76, 0.4], [5.4, 0.16]]) {
          const from = (104 + 34 * chance) * ratio;
          strike({ from: from * 1.06, to: from, length: 0.05 + 0.13 * share, level: 0.42 * share * force, skew: 0.24, side });
        }
        strike({ name: 'sand', length: 0.05, level: 0.12 * force, side });
      } else if (stone && depth < 0.015) { // a knock, and a sole that scrapes over barnacles
        strike({ from: 205 + 50 * chance, to: 88, length: 0.04, level: 0.34 * force, skew: 0.2, side });
        strike({ name: 'sand', length: 0.04, level: 0.24 * force, skew: 0.25, side });
        strike({ name: 'fizz', delay: 0.05, length: 0.05 + 0.04 * chance, level: 0.1 * force, skew: 0.4, side });
      } else if (depth < 0.03) {
        strike({ name: 'sand', length: 0.11 + 0.03 * chance, level: 0.55 * force, side });
        strike({ name: 'sand', delay: 0.075, length: 0.16, level: 0.32 * force, skew: 0.6, side });
        strike({ from: 74, to: 46, length: 0.12, level: 0.26 * force, side });
      } else {
        const deep = Math.min(1, depth);
        strike({ name: 'splash', length: 0.26 + 0.2 * deep, level: 0.5 * force, skew: 0.4, side });
        strike({ from: 210, to: 90 - 20 * deep, length: 0.2, level: 0.16 * force, side });
        for (let n = 0; n < 3; n++) {
          const pitch = BUBBLES[Math.floor(scatter(steps * 3 + n) * BUBBLES.length)];
          strike({ from: pitch * 0.8, to: pitch * 1.25, delay: 0.06 + 0.09 * n + 0.05 * chance, length: 0.06,
            level: 0.05 * force, side: 3 * side * scatter(n + steps) });
        }
      }
    },
  };
  return forgiving(sound); // whatever goes wrong with a sound, the world goes on without it
}
