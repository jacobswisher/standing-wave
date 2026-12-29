import { GLYPHS } from './spectra.js';

// Letters.
//
// Each letter stroke is a particle in a box: x(s) = Σ aₙ cos(ns), whose n-th wave turns with
// energy n². At any clock but 0 the waves are out of step and a word is a tangle. At 0 they
// realign (a quantum revival) and it can be read.

const POINTS = 30;
const boxWaves = GLYPHS.o[1][0].map((_, n) =>
  Float32Array.from({ length: POINTS + 1 }, (_, i) => Math.cos(n * Math.PI * i / POINTS)));

const GAP = 0.42, SPACE = 0.75; // between letters and words, in x-heights
/** How wide a text is, in the height of a small letter. */
export const width = (text) => [...text].reduce((w, c) => w + (GLYPHS[c] ? GLYPHS[c][0] + GAP : SPACE), -GAP);

/** Breaks what is wider than `most` in two, as evenly as it goes, and again: at wide gaps first, then between words. */
export function wrap(text, most) {
  const gap = text.includes('    ') ? '    ' : ' ', parts = text.split(gap);
  if (width(text) <= most || parts.length < 2) return [text];
  const wide = (lines) => Math.max(...lines.map(width));
  return parts.slice(1).map((_, n) => [parts.slice(0, n + 1).join(gap), parts.slice(n + 1).join(gap)])
    .reduce((a, b) => (wide(b) < wide(a) ? b : a)).flatMap((line) => wrap(line, most));
}

/** Puts the strokes of a text into the path of a pen. `x`, `y`: where its line begins; `size`: how high a small letter is. */
export function trace(pen, text, x, y, size, clock = 0) {
  const turn = boxWaves.map((_, n) => Math.cos(n * n * clock));
  for (const letter of text) {
    if (!GLYPHS[letter]) { x += SPACE * size; continue; }
    const [advance, ...strokes] = GLYPHS[letter];
    for (const [ax, ay] of strokes) {
      for (let i = 0; i <= POINTS; i++) {
        let px = 0, py = 0;
        for (let n = 0; n < ax.length; n++) {
          const wave = turn[n] * boxWaves[n][i];
          px += ax[n] * wave;
          py += ay[n] * wave;
        }
        pen[i ? 'lineTo' : 'moveTo'](x + px * size, y - py * size);
      }
    }
    x += (advance + GAP) * size;
  }
}
