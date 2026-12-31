import { lengthOf, pointsOf, UNIT, unpack, wavesOf } from './curves.js';
import { DRAWN } from './drawn.js';
import { inked, pen, paper } from './paper.js';

// The drawings of the notebook. Whatever you draw is a closed line, a point that goes round, z(t) = x + iy. So it is a sum of turning
// circles, z(t) = Σ cₖ e^{ikt}, and nothing else: with the first of them it is an ellipse, and each one after it tells finer things. How well you
// know somebody is how many of these waves you have. All that is written down are the numbers cₖ (tools/draw.mjs).

export const WHOLE = 150;          // waves: with so many all of it is there
const WASH = [12, 38];             // waves: before the first there are only lines, and from the second on all the paint

/** A closed line that can be drawn: its waves, how many there are, and how long it is. */
function lineOf(waves) {
  const most = (waves.length / 2 - 1) / 2;
  return { waves, most, long: lengthOf(pointsOf(waves, Math.max(24, 5 * most))) };
}
const made = new Map();
/** What a drawing consists of, `parts` from the back to the front: `rim`, the lines of a pen, and `paints`, each a colour and its patches; and how long its longest line is. */
export function drawing(name) {
  if (!made.has(name)) {
    const lines = (all) => all.map((text) => lineOf(unpack(text).map((v) => v / UNIT)));
    keep(name, DRAWN[name].map(([rim, paints]) => ({ rim: lines(rim), paints: paints.map(([colour, patches]) => ({ colour: pen(colour), dark: pen([colour[0], colour[1], 0.62 * colour[2]]), patches: lines(patches) })) })));
  }
  return made.get(name);
}
const keep = (name, parts) => made.set(name, { parts, long: Math.max(...parts.flatMap(({ rim, paints }) => [...rim, ...(rim.length ? [] : paints.flatMap(({ patches }) => patches))]).map(({ long }) => long)) });
/** Another drawing, made of closed lines of ink: each of them is as many points as you like, [x, y], in shares of its height. */
export function draws(name, lines) {
  keep(name, [{ rim: [], paints: [{ colour: inked, dark: inked, patches: lines.map((points) => lineOf(wavesOf(points, Math.min(WHOLE, (points.length >> 1) - 1)))) }] }]);
}
export const isDrawn = (name) => name in DRAWN || made.has(name);

/** The points of a line, px, if the finest wave that you know is so long; none if all of the line is finer than that. */
function follow({ waves, most, long }, fine, x, y, high) {
  const upTo = Math.floor(long / fine);
  if (upTo < 1) return null;
  const px = long * high, points = pointsOf(waves, Math.round(Math.min(900, Math.max(14, Math.min(px / 1.1, Math.max(px / 5, 6 * Math.min(upTo, most)))))), upTo);
  for (let n = 0; n < points.length; n += 2) { points[n] = x + high * points[n]; points[n + 1] = y - high * points[n + 1]; }
  return points;
}
/** Puts them into the path of a pen, or from the last to the first. */
function path(ink, points, back = false) {
  const many = points.length;
  for (let n = 0; n < many; n += 2) { const m = back ? many - 2 - n : n; ink[n ? 'lineTo' : 'moveTo'](points[m], points[m + 1]); }
  ink.closePath();
}
/** A line of a broad nib: the wave of its width goes round with the way it runs. */
function nib(ink, points, wide) {
  const many = points.length, sides = [new Float32Array(many), new Float32Array(many)];
  for (let n = 0; n < many; n += 2) {
    const m = (n + many - 2) % many, o = (n + 2) % many, dx = points[o] - points[m], dy = points[o + 1] - points[m + 1], far = Math.hypot(dx, dy) || 1, half = wide * (0.5 + 0.28 * (dx - 0.75 * dy) / far);
    for (const [k, side] of [1, -1].entries()) { sides[k][n] = points[n] - side * half * dy / far; sides[k][n + 1] = points[n + 1] + side * half * dx / far; }
  }
  path(ink, sides[0]);
  path(ink, sides[1], true);
}

/** Draws on paper, about x, y and `high` px high, what so many waves tell. `faint`: only as a guess. */
export function paint(ink, name, x, y, high, many) {
  const { parts, long } = drawing(name), fine = long / many, wash = Math.min(1, Math.max(0, (many - WASH[0]) / (WASH[1] - WASH[0]))), wide = Math.max(0.95, 0.0058 * high), firm = 0.5 + 0.42 * Math.min(1, many / 20);
  ink.lineJoin = ink.lineCap = 'round';
  for (const { rim, paints } of parts) {
    const lines = rim.map((line) => follow(line, fine, x, y, high)).filter(Boolean), shape = () => { ink.beginPath(); for (const line of lines) path(ink, line); };
    if (lines.length) {            // what is in front hides what is behind it
      shape();
      ink.fillStyle = paper();
      ink.fill();
    }
    if (wash > 0) {
      ink.save();
      if (lines.length) {
        if (parts.length === 1 || !paints[0].patches.length) { ink.fillStyle = paints[0].colour(0.93 * wash); ink.fill(); }
        ink.clip();
      }
      for (const { colour, dark, patches } of paints) {
        ink.beginPath();
        let some = false;
        for (const patch of patches) { const line = follow(patch, fine, x, y, high); if (line) { path(ink, line); some = true; } }
        if (!some) continue;
        ink.fillStyle = colour(0.93 * wash);
        ink.fill('evenodd');
        ink.lineWidth = 0.0055 * high; // paint gathers along the rim of what is wet with it
        ink.strokeStyle = dark(0.28 * wash);
        ink.stroke();
      }
      ink.restore();
    }
    ink.beginPath();
    for (const line of lines) nib(ink, line, wide);
    ink.fillStyle = inked(firm);
    ink.fill();
  }
}

/** Puts only its lines into the path of a pen, for a drawing made of light. */
export function trail(ink, name, x, y, high, many) {
  const { parts, long } = drawing(name), fine = long / many;
  for (const { rim, paints } of parts) for (const line of rim.length ? rim : paints.flatMap(({ patches }) => patches)) { const points = follow(line, fine, x, y, high); if (points) path(ink, points); }
}
