import { trace, width } from './letters.js';
import { css, film } from './light.js';

// Paper and ink, of which the map and the notebook are made. A colour is what a film leaves of the light: path difference, strength, brightness.
export const PAPER = [332, 0.18, 2.615], INK = [592, 0.24, 0.13], RED = [480, 0.98, 0.879];
export const inks = ([nm, v, bright]) => film(nm, v).map((c) => c * bright);
/** The colour of a pen, or of a wash: more or less of it, 0..1. */
export const pen = (colour) => { const rgb = inks(colour); return (alpha = 1) => css(rgb, alpha); };
export const [paper, inked, red] = [PAPER, INK, RED].map(pen);

/** Goes around a sheet that has been torn off a larger one. */
export function torn(ink, x0, y0, x1, y1) {
  const wavy = (along, own) => 1.1 * Math.cos(0.071 * along + own) + 0.7 * Math.cos(0.173 * along + 2 * own);
  ink.beginPath();
  for (let x = x0; x < x1; x += 6) ink.lineTo(x, y0 + wavy(x, 1));
  for (let y = y0; y < y1; y += 6) ink.lineTo(x1 + wavy(y, 2), y);
  for (let x = x1; x > x0; x -= 6) ink.lineTo(x, y1 + wavy(x, 3));
  for (let y = y1; y > y0; y -= 6) ink.lineTo(x0 + wavy(y, 4), y);
  ink.closePath();
}
/** Lets it throw a shadow on the world behind it, until that is 0. */
export function lift(ink, dpr, much = 14) {
  ink.shadowColor = css(film(545, 0.8).map((c) => c * 0.05), 0.7);
  ink.shadowBlur = much * dpr;
}

/** Writes on paper. `x`: the middle of the line, or where it begins; `size`: how high a small letter is, px; `apart`: how much farther its letters are from each other; `ground`: how much of what lies below is taken away about it. */
export function write(ink, text, x, y, size, { colour = inked, alpha = 0.9, middle = true, apart = 0, ground = 0.5 } = {}) {
  ink.beginPath();
  let along = x - (middle ? (width(text) * size + apart * (text.length - 1)) / 2 : 0);
  if (!apart) trace(ink, text, along, y, size);
  else for (const letter of text) { trace(ink, letter, along, y, size); along += (width(`${letter}n`) - width('n')) * size + apart; }
  if (ground) {
    ink.strokeStyle = paper(ground * alpha);
    for (const wide of [0.3 * size + 4, 0.2 * size + 2]) { ink.lineWidth = wide; ink.stroke(); }
  }
  ink.strokeStyle = colour(alpha);
  ink.lineWidth = 0.75 + 0.045 * size;
  ink.stroke();
}
