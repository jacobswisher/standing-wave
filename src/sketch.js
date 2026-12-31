import { lengthOf, pointsOf, UNIT, unpack, wavesOf } from './curves.js';
import { DRAWN } from './drawn.js';
import { inked, paper, pen } from './paper.js';
import { TAU } from './psi.js';
import { score, SONGS } from './songs.js';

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
/** What a drawing consists of. Whoever is not drawn there you only hear. It has `parts` from the back to the front: `rim`, the lines of a pen, and `paints`, each a colour and its patches; and how long its longest line is. */
export function drawing(name) {
  if (!DRAWN[name] && !made.has(name)) keep(name, sung(name));
  if (!made.has(name)) {
    const lines = (all) => all.map((text) => lineOf(unpack(text).map((v) => v / UNIT)));
    keep(name, DRAWN[name].map(([rim, paints]) => ({ rim: lines(rim), paints: paints.map(([colour, patches]) => ({ colour: pen(colour), dark: pen([colour[0], colour[1], 0.62 * colour[2]]), patches: lines(patches) })) })));
  }
  return made.get(name);
}
const keep = (name, parts) => made.set(name, { parts, long: Math.max(...parts.flatMap(({ rim, paints }) => [...rim, ...(rim.length ? [] : paints.flatMap(({ patches }) => patches))]).map(({ long }) => long)) });
/**
 * Closed lines of nothing but ink: each of them is as many points as you like, [x, y], in shares of the height of the drawing, all equally far from the
 * next. All count as equally long: whoever knows one wave of the drawing knows one of each.
 */
function inks(lines) {
  const rim = lines.map((points) => lineOf(wavesOf(points, Math.min(WHOLE, (points.length >> 1) - 1)))), long = Math.max(...rim.map((line) => line.long));
  return [{ rim: rim.map((line) => ({ ...line, long })), paints: [{ colour: inked, dark: inked, patches: [] }] }];
}

const OWN = 0.37;                  // which of all its songs is drawn of a singer
const SHOWN = { cuckoo: 8, bittern: 6, nightjar: 24, toad: 22 }, SHOWS = 30; // and so many notes of it, from the first
/**
 * Draws somebody whom you only hear, as those do it who listen to birds: time goes to the right, what is higher stands higher, and what is louder is
 * broader. Each note is a closed line of its own.
 */
function sung(kind) {
  const { lasts, pitch, level } = songOf(kind), { hisses } = SONGS[kind], loud = Math.max(...level), notes = [];
  for (let i = 0, on = false; i < level.length; i++) {
    const now = level[i] > 0.03 * loud;
    if (now && !on) notes.push([i, i]);
    if (now) notes.at(-1)[1] = i;
    on = now;
  }
  const all = notes.filter(([from, to]) => to > from + 2).slice(0, SHOWN[kind] ?? SHOWS), first = all[0][0], long = all.at(-1)[1] - first;
  let low = Infinity, high = 0;
  for (const [from, to] of all) for (let i = from; i <= to; i++) { low = Math.min(low, pitch[i]); high = Math.max(high, pitch[i]); }
  const wide = Math.log2(high / low), tall = 0.62 * (1 - Math.exp(-1.1 * wide)), many = level.length / lasts;
  const end = all.at(-1)[1] + 1, cut = (some, last) => Float32Array.from({ length: end - first + 1 }, (_, i) => (i > end - first - 1 ? last : some[first + i]));
  songs[kind] = { song: { lasts: (end - first) / many, pitch: cut(pitch, pitch[end - 1]), level: cut(level, 0).map((v, i) => (i ? v : 0)) } };
  return inks(all.map(([from, to]) => {
    const middle = Array.from({ length: 25 }, (_, n) => { const i = from + (to - from) * n / 24, k = Math.round(i); return [(i - first) / long - 0.5, wide ? tall * (Math.log2(pitch[k] / low) / wide - 0.5) : 0, Math.sqrt(level[k] / loud)]; });
    const sides = [1, -1].map((side) => middle.map(([x, y, much], n) => {
      if (hisses) { const [x0, x1] = [middle[0][0], middle[24][0]], a = TAU / 2 * n / 24; return [(x0 + x1) / 2 - side * 0.55 * (x1 - x0) * Math.cos(a) * side, side * 0.24 * loudest(middle) * Math.sin(a)]; } // it has no height: it is all of them at once
      const [a, b] = [middle[Math.max(0, n - 1)], middle[Math.min(24, n + 1)]], dx = b[0] - a[0], dy = b[1] - a[1], far = Math.hypot(dx, dy), half = side * (0.004 + 0.02 * much);
      return [x - half * dy / far, y + half * dx / far];
    }));
    return evenly([...sides[0], ...sides[1].reverse()], 96);
  }));
}
const loudest = (middle) => Math.max(...middle.map(([, , much]) => much));
const songs = {}, songOf = (kind) => score(kind, OWN);
/** What of a song is drawn, for whoever wants to hear it: `song`, see `sing` in sound.js. Null, if that is somebody whom you see. */
export function tune(name) {
  if (DRAWN[name] || !SONGS[name]) return null;
  drawing(name);
  return songs[name];
}
/** So many points along a closed line, all equally far from the next. */
function evenly(points, many) {
  const all = [...points, points[0]], far = [0];
  for (let n = 1; n < all.length; n++) far.push(far[n - 1] + Math.hypot(all[n][0] - all[n - 1][0], all[n][1] - all[n - 1][1]));
  let n = 1;
  return Array.from({ length: many }, (_, k) => {
    const at = far.at(-1) * k / many;
    while (far[n] < at) n++;
    const s = (at - far[n - 1]) / (far[n] - far[n - 1] || 1);
    return [0, 1].map((i) => all[n - 1][i] + s * (all[n][i] - all[n - 1][i]));
  });
}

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
