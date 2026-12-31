import { GLYPHS } from './spectra.js';

// Letters.
//
// Each letter stroke is a particle in a box: x(s) = Σ aₙ cos(ns), whose n-th wave turns with
// energy n². At any clock but 0 the waves are out of step and a word is a tangle. At 0 they
// realign (a quantum revival) and it can be read.

const POINTS = 60;            // on each stroke; every other one will do for small letters
const boxWaves = GLYPHS.o[1][0].map((_, n) =>
  Float32Array.from({ length: POINTS + 1 }, (_, i) => Math.cos(n * Math.PI * i / POINTS)));

// How far letters stand apart, in heights of a small letter. The eye does not go by the gap between their outermost points, but by how much is empty
// between them: with the same gap two stems look crowded, and an r and an e look lost. So that is made the same for any two of them, ROOM on average
// over their height. What is open within a letter, as under the arm of an r, counts for no more than DEEP; and no two come nearer than LEAST. Between
// words it is WORD, of which what is open to both sides takes away half as much.
const ROOM = 0.6, DEEP = 0.3, LEAST = 0.3, WORD = 1.22, MARK = 0.16; // (MARK: how open those are to both sides that are no letters)
const ROW = 1 / 14, LOW = -8, HIGH = 23, FINE = 90;                 // how high a row is, and between which of them there may be ink

const shapes = {};
/** A letter as others see it from both sides: where its ink begins, how wide it is, and how far that lies back on its left and on its right, row by row. */
function shape(letter) {
  if (shapes[letter]) return shapes[letter];
  const strokes = GLYPHS[letter].slice(1).map((waves) => Array.from({ length: FINE + 1 }, (_, i) => waves.map((a) => a.reduce((sum, v, n) => sum + v * Math.cos(n * Math.PI * i / FINE), 0))));
  const xs = strokes.flat().map(([x]) => x), from = Math.min(...xs), to = Math.max(...xs), left = Array(HIGH - LOW).fill(Infinity), right = left.slice();
  for (const [x, y] of strokes.flat()) {
    const k = Math.min(HIGH - 1, Math.max(LOW, Math.floor(y / ROW))) - LOW;
    left[k] = Math.min(left[k], x - from);
    right[k] = Math.min(right[k], to - x);
  }
  const tall = Math.round((/[0-9]/.test(letter) ? 1.4 : 1) / ROW), open = (side) => side.slice(-LOW, tall - LOW).reduce((sum, v) => sum + Math.min(DEEP, v), 0) / tall;
  return shapes[letter] = { from, wide: to - from, left, right, open: /[a-z0-9]/.test(letter) ? [open(left), open(right)] : [MARK, MARK] };
}
const pairs = {};
/** How far apart the ink of two letters is, `within` a word or not. */
function gap(one, other, within) {
  return pairs[one + (within ? '' : ' ') + other] ??= (() => {
    const a = shape(one), b = shape(other), open = a.open[1] + b.open[0];
    const near = Math.min(...a.right.map((v, k) => v + Math.min(...[k - 1, k, k + 1].map((n) => b.left[n] ?? Infinity))));
    return within ? Math.max(ROOM - open, LEAST - near) : WORD - 0.5 * open;
  })();
}

/** How wide a text is, in heights of a small letter. `each` is told where the ink of every letter begins, and its shape. */
export function width(text, each) {
  let x = 0, last = null, within = true;
  for (const letter of text) {
    if (!GLYPHS[letter]) { within = false; continue; }
    if (last) x += gap(last, letter, within);
    each?.(letter, x, shape(letter));
    x += shape(letter).wide;
    last = letter;
    within = true;
  }
  return x;
}

/** Breaks what is wider than `most` between words, into as few lines as it takes, as even as they can be. */
export function wrap(text, most) {
  const words = text.split(' '), whole = width(text);
  if (whole <= most || words.length < 2) return [text];
  const fill = (room) => words.reduce((lines, word) => (lines.length && width(`${lines.at(-1)} ${word}`) <= room ? [...lines.slice(0, -1), `${lines.at(-1)} ${word}`] : [...lines, word]), []);
  const { length } = fill(most);
  let room = whole / length;
  while (room < most && fill(room).length > length) room += 0.4;
  return fill(Math.min(most, room));
}

/** The strokes of a text, each as points in heights of a small letter from where its line begins, up and to the right. */
export function strokes(text, clock = 0, step = 2) {
  const turn = boxWaves.map((_, n) => Math.cos(n * n * clock)), all = [];
  width(text, (letter, at, { from }) => {
    for (const [ax, ay] of GLYPHS[letter].slice(1)) all.push(Array.from({ length: POINTS / step + 1 }, (_, k) => {
      let px = at - from, py = 0;
      for (let n = 0; n < ax.length; n++) {
        const wave = turn[n] * boxWaves[n][step * k];
        px += ax[n] * wave;
        py += ay[n] * wave;
      }
      return [px, py];
    }));
  });
  return all;
}

/** Puts them into the path of a pen. `x`, `y`: where the line begins; `size`: how high a small letter is. */
export function trace(pen, text, x, y, size, clock = 0) {
  for (const stroke of strokes(text, clock, size > 18 ? 1 : 2)) stroke.forEach(([px, py], i) => pen[i ? 'lineTo' : 'moveTo'](x + px * size, y - py * size));
}
