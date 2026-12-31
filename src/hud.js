import { pouch } from './buried.js';
import { hours } from './hours.js';
import { trace, width, wrap } from './letters.js';
import { css, film } from './light.js';
import { makePane, needle } from './panes.js';
import { re, TAU, vacuum } from './psi.js';
import { TITLE } from './spectra.js';

// Words, pointer, thumb-stick and the detector's display, drawn on canvases above the world.
// This module does not wait for three.js, so the words are there while the rest loads.

const dial = document.createElement('canvas'), etch = dial.getContext('2d');
const panes = Object.fromEntries(['words', 'sun', 'seat', 'kite', 'whistle', 'way', 'card', 'chart', 'far', 'notes', 'pouch', 'ring', 'rub', 'pointer', 'stick', 'thumb'].map((name) => [name, makePane()]));
const touch = matchMedia('(pointer: coarse)').matches;

// Whatever is to be read stands in one place, in letters of two sizes, and from line to line it is always as far as those are large.
const NAME = 15, TEXT = 10, PITCH = 2.9;      // how high a small letter of a name is, and of all else, px; and how many times as high a line
const PLACE = 0.78, SIDE = 20, LEAST = 26;    // where the first line stands, as a share of the height; px that are left free beside, and below
const PAUSE = 60;                             // s without a word, before you are told something that you have not asked for

let words = {};           // { name, text, y }, or what greets you: { title, how, begin }
let said = '';            // the same, to tell it from what comes next
let clock = 0.35;         // how far out of step the letters are
let shown = 0, wanted = 0, ended = 0; // how clearly they are there, and are meant to be; and when they were let go, s
let pointer = null, stick = null;
let marked = null, mark = 0; // something that you can pick up, and how brightly it is ringed
let last = 0, fading = 0;
let carried = pouch.kept.length, glow = 0; // things in the pouch, and how brightly its sign is lit
let blown = 0;            // likewise your whistle
let jots = 0;             // and your notebook

/** Texts as lines, one below the other: [text, size] each. The first of them stands at `from`, or the last one at `to`, px. */
function column(texts, w, { from, to }) {
  const rows = texts.filter(([text]) => text).flatMap(([text, size]) => wrap(text, (w - 2 * SIDE) / size).map((line) => ({ line, size, x: (w - width(line) * size) / 2 })));
  let y = 0;
  rows.forEach((row, n) => { row.y = y += n ? PITCH * (rows[n - 1].size + row.size) / 2 : 0; });
  const by = Math.min(from ?? Infinity, (to ?? Infinity) - y);
  for (const row of rows) row.y += by;
  return rows;
}

/** Where every line goes, px. */
function layout(w, h) {
  const { title, how, begin, name, text, y = PLACE * h } = words, apart = 1.6 * PITCH * TEXT;
  if (!title) return column([[name, NAME], [text, TEXT]], w, { from: y, to: h - LEAST });
  // on the way in: how it is done, and above that the title, clear of what stands beside the signs
  const last = column([[begin, TEXT]], w, { to: 0.92 * h }), low = column(how.map((line) => [line, TEXT]), w, { to: last[0].y - apart }), large = Math.min(44, 0.048 * w, 0.062 * h), signs = labels(w);
  /** Whether a line is as low as a sign on its side, or what that is for. */
  const meets = ({ x, y, size }) => signs.some((one) => y - 1.64 * size < one.y + 0.66 * TEXT + CLEAR && (one.x < w / 2 ? x < one.x + width(one.line) * TEXT + CLEAR : w - x > one.x - CLEAR));
  for (let from = 0.3 * h; ; from += 4) {
    const high = column([[title, large]], w, { from });
    if (!high.some(meets)) return [...high, ...low, ...last, ...signs];
  }
}

/** What the signs are for, beside each. */
function labels(w) {
  if (!touch) return [];
  const left = [[SUN, 'skip time'], [[0, SEAT[1] - 8], 'sit'], ...(whistleLight() ? [[[0, whistleAt() - 6], 'whistle']] : [])], right = [...(carried ? [[[29 + 13 * width(`@ ${carried}`), SUN[1]], 'finds']] : []), [CARD, 'postcard'], [CHART, 'map'], ...(drawn() ? [[NOTES, 'notes']] : [])];
  return [...left.map(([[, y], line]) => ({ line, size: TEXT, x: BESIDE, y: y + 0.5 * TEXT })),
    ...right.map(([[x, y], line]) => ({ line, size: TEXT, x: w - Math.max(BESIDE, x) - width(line) * TEXT, y: y + 0.5 * TEXT }))];
}
const BESIDE = 64, CLEAR = 12; // px from the side, and between that and any other line

/** How far a line of `size` reaches beyond its place, with the dark about it: it is never quite in step. */
const about = (size) => 12 + 0.55 * size;

const dark = (alpha) => css(film(600, 0.5).map((c) => c * 0.1), alpha);

/** Strokes what has been drawn: a bright line, readable on any sky for the dark around it, which is close at first and then soft. */
export function glowing(ink, dpr, light, wide, blur, bright = light) {
  ink.shadowColor = dark(light / bright);
  ink.lineWidth = wide;
  ink.strokeStyle = css(film(262), bright);
  for (const share of [0.3, 1]) {
    ink.shadowBlur = share * blur * dpr;
    ink.stroke();
  }
}

function write(ink, dpr, text, x, y, size, clock, light) {
  ink.beginPath();
  trace(ink, text, x, y, size, clock);
  glowing(ink, dpr, light, 1.3 + size * 0.03, 8 + size * 0.35);
}

/** Shows letters as a sign, if there is any light on it: `x`, `y` is where they begin. */
function letters(pane, text, x, y, size, clock, light) {
  if (light < 0.01) { pane.hide(); return; }
  const edge = about(size);
  pane.show(x, y, [0.32 * size + edge, 1.64 * size + edge, (width(text) + 0.32) * size + edge, 0.66 * size + edge].map(Math.ceil), `${text} ${clock.toFixed(4)} ${light.toFixed(2)}`,
    (ink, dpr) => write(ink, dpr, text, 0, 0, size, clock, light));
}

/** The lines of words. */
let laid = null;
function speak(w, h) {
  if (shown < 0.01) { panes.words.hide(); return; }
  const key = [said, w, h, carried, whistleLight() > 0].join(' ');
  if (laid?.key !== key) laid = { key, rows: layout(w, h) };
  const { rows } = laid, top = Math.floor(Math.min(...rows.map(({ y, size }) => y - 1.64 * size - about(size)))), low = Math.ceil(Math.max(...rows.map(({ y, size }) => y + 0.66 * size + about(size))));
  panes.words.show(0, top, [0, 0, w, low - top], `${key} ${clock.toFixed(4)} ${shown.toFixed(3)}`, (ink, dpr) => {
    for (const { line, x, y, size } of rows) write(ink, dpr, line, x, y - top, size, clock, shown);
  });
}

/** How bright a sign is. While something lies before you, there is none but the one that puts it away. */
const lit = (sign, light) => (hud.before && hud.before !== sign ? 0 : light);

/** In the other corner, on a phone: the sun, or the moon. Hold it, and time runs faster. */
const SUN = [34, 34, 9], sunLight = () => lit('sun', touch ? 0.6 : 0);
function sunSign(light, t) {
  if (!light) { panes.sun.hide(); return; }
  const [x, y, r] = SUN, moon = hours.night, hurry = (hours.rate - 1) / 44, often = hurry > 0.01 ? 60 : 6; // looks a second
  panes.sun.show(x, y, [32, 32, 32, 32], `${moon.toFixed(2)} ${hurry.toFixed(2)} ${light} ${moon < 1 ? Math.floor(t * often) : 0}`, (ink, dpr) => {
    ink.beginPath();
    for (let i = 0; i <= 96; i++) { // the sun's rays are a wave around it; they sink in as it gets dark
      const angle = TAU * i / 96, far = r * (1 + 0.2 * (1 - moon) * Math.cos(9 * angle - (0.4 + 5 * hurry) * t));
      ink[i ? 'lineTo' : 'moveTo'](far * Math.cos(angle), far * Math.sin(angle));
    }
    for (let i = 0; i <= 40; i++) { // and the shadow on the moon comes in from one side
      const angle = TAU * (i / 40 - 0.5) / 2, wide = r * (1 - 0.45 * moon);
      ink[i ? 'lineTo' : 'moveTo'](-(moon < 0.5 ? r * 5 : r * 0.1 + wide * Math.cos(angle) * 0.6), r * Math.sin(angle));
    }
    glowing(ink, dpr, light, 1.7, 12, Math.min(1, light + 0.4 * hurry));
  });
}

/**
 * Below it somebody sits in the sand: tap them to sit down as well, and again to get up. While you hold a stick, there is one
 * that writes: tap it to walk on, and again to lay it down.
 */
const SEAT = [27, 96, 13], seatLight = () => lit('seat', touch ? (hud.seated || hud.writes ? 1 : 0.6) : 0);

/** And if you hold the string of a kite, there is one below that. Tap it to see what yours sees, and again to come down; hold it to tie yours down. */
const KITE = [34, 144, 12], kiteLight = () => lit('kite', touch && hud.flies ? (hud.flies > 1 ? 1 : 0.6) : 0);
function kiteSign(light, t) {
  if (!light) { panes.kite.hide(); return; }
  const [x, y, r] = KITE;
  panes.kite.show(x, y, [28, 34, 28, 50], `${light} ${Math.floor(20 * t)}`, (ink, dpr) => {
    ink.beginPath();
    for (let i = 0; i <= 96; i++) { // waves of odd order make straight edges
      let across = 0, up = 0;
      for (let n = 1; n < 16; n += 2) {
        const wave = 0.8106 / (n * n) * r;
        across += wave * Math.sin(n * TAU * i / 96) * (n % 4 === 1 ? 1 : -1);
        up += wave * Math.cos(n * TAU * i / 96);
      }
      ink[i ? 'lineTo' : 'moveTo'](0.8 * across, -(up > 0 ? 0.75 : 1.15) * up);
    }
    for (let i = 0; i <= 24; i++) { // and its tail is one, too
      const s = i / 24;
      ink[i ? 'lineTo' : 'moveTo'](4.5 * s * Math.sin(9 * s - 4 * t), 1.15 * r + 15 * s);
    }
    glowing(ink, dpr, light, 1.6, 12);
  });
}

/** And once you have a whistle, there is that: tap it to blow it. */
const whistleAt = () => (kiteLight() ? 200 : 152), whistleLight = () => lit('whistle', touch && hud.whistles ? Math.min(1, 0.6 + blown) : 0);

/** Beside the sign that is lit stands what a tap on it does now, the first times and for a little while. */
const WAY = { times: {}, now: '', since: 0, light: 0, least: 6, most: 2 }; // s, and times
function wayOut(t, dt) {
  const now = !touch || hud.before ? '' : hud.flies > 1 ? 'come down' : hud.writes ? 'done' : hud.seated ? 'get up' : '';
  if (now !== WAY.now) {
    if (now) { WAY.times[now] = (WAY.times[now] ?? 0) + 1; WAY.text = now; }
    Object.assign(WAY, { now, since: t });
  }
  WAY.light = toward(WAY.light, now && WAY.times[now] <= WAY.most && t < WAY.since + WAY.least ? 1 : 0, 1 - Math.exp(-4 * dt));
  letters(panes.way, WAY.text ?? '', BESIDE, (WAY.text === 'come down' ? KITE[1] : SEAT[1] - 8) + 0.5 * TEXT, TEXT, 0, WAY.light);
}

/** How bright the pouch in the corner is: there to be tapped, or lit up when something goes in. */
const pouchLight = () => lit('pouch', carried ? Math.min(1, Math.max(touch ? 0.6 : 0, 4 * glow)) : 0);

/** Below that is a picture of the sea: tap it, and what you see becomes a postcard. */
const CARD = [37, 88, 15, 10], cardLight = () => lit('card', touch ? 0.6 : 0); // px from the right, and from the top; half as wide and as high as it is
function cardSign(light, w, t) {
  if (!light) { panes.card.hide(); return; }
  const [right, y, wide, high] = CARD;
  panes.card.show(w - right, y, [30, 26, 30, 26], `${light} ${Math.floor(6 * t)}`, (ink, dpr) => {
    ink.beginPath();
    for (let i = 0; i <= 96; i++) { // waves of every other kind add up to a square, and none of these is ever quite one
      const angle = TAU * i / 96, square = (at) => [1, 3, 5].reduce((sum, n) => sum + Math.sin(n * at) / n * (1 - n * n / 60), 0) * 1.12;
      ink[i ? 'lineTo' : 'moveTo'](wide * square(angle + TAU / 4), high * square(angle));
    }
    for (let i = 0; i <= 30; i++) ink[i ? 'lineTo' : 'moveTo'](wide * (0.72 * (i / 15 - 1)), 2.5 + 2.3 * Math.cos(TAU * i / 15 - 1.1 * t));
    glowing(ink, dpr, light, 1.6, 12);
  });
}

/** And below that is a needle, which points north. Tap it to see the map. If you want to go somewhere, a drop on the ring around it is where that lies, and how far it is stands below. */
const CHART = [37, 137, 14], chartLight = () => lit('chart', hud.charts ? 1 : touch || hud.goal ? 0.6 : 0);
function chartSign(light, w) {
  if (!light) { panes.chart.hide(); panes.far.hide(); return; }
  const [right, y, r] = CHART, { goal } = hud, north = Math.atan2(Math.cos(hud.faces), -Math.sin(hud.faces)); // from straight ahead to the right
  panes.chart.show(w - right, y, [30, 30, 30, 30], `${light} ${north.toFixed(2)} ${goal?.turn.toFixed(2)}`, (ink, dpr) => {
    ink.shadowColor = dark(1);
    ink.shadowBlur = 6 * dpr;
    needle(ink, 0, 0, 0.8 * r, north, (alpha) => css(film(262), light * alpha));
    ink.beginPath();
    for (let i = 0; i <= 72; i++) { // it hangs in a ring, which is a little higher at each of the four winds
      const angle = TAU * i / 72, far = r + 2.2 * Math.exp(14 * (Math.cos(4 * (angle - north)) - 1));
      ink[i ? 'lineTo' : 'moveTo'](far * Math.sin(angle), -far * Math.cos(angle));
    }
    glowing(ink, dpr, light, 1.4, 12);
    if (!goal) return;
    ink.beginPath();
    ink.arc(r * Math.sin(goal.turn), -r * Math.cos(goal.turn), 3.6, 0, TAU);
    ink.fillStyle = css(film(481, 0.97), Math.min(1, 1.6 * light));
    ink.fill();
  });
  const text = goal ? (goal.far < 1000 ? `${Math.max(10, 10 * Math.round(goal.far / 10))} m` : `${(goal.far / 1000).toFixed(1)} km`) : '';
  letters(panes.far, text, w - right - width(text) * 6.4 / 2, y + 31, 6.4, 0, goal ? light + 0.2 : 0);
}

/** And below that lies a book, once you have drawn something: tap it to look into it. It is lit up while you draw. */
const NOTES = [37, 198, 14], drawn = () => { for (const _ in pouch.notes) return true; return false; }, notesLight = () => lit('notes', drawn() ? (hud.reads ? 1 : Math.max(touch ? 0.6 : 0, jots)) : 0);
function notesSign(light, w) {
  if (light < 0.02) { panes.notes.hide(); return; }
  const [right, y, r] = NOTES;
  panes.notes.show(w - right, y, [30, 26, 30, 26], light.toFixed(2), (ink, dpr) => {
    ink.beginPath();
    for (const up of [-0.62, 0.5]) for (let i = 0; i <= 32; i++) { // two pages, and each of them is half of a wave
      const s = i / 16 - 1;
      ink[i ? 'lineTo' : 'moveTo'](1.15 * r * s, r * (up + 0.1 - 0.24 * Math.sin(TAU / 2 * Math.abs(s) ** 0.75)));
    }
    for (const s of [-1, 0, 1]) { ink.moveTo(1.15 * r * s, -0.52 * r); ink.lineTo(1.15 * r * s, 0.6 * r); }
    for (const s of [-0.58, 0.58]) for (const up of [-0.3, 0.06]) for (let i = 0; i <= 12; i++) ink[i ? 'lineTo' : 'moveTo'](r * (s + 0.3 * (i / 6 - 1)), r * (up - 0.05 * Math.sin(TAU * i / 12)));
    glowing(ink, dpr, light, 1.4, 12);
  });
}

const SMOOTH = 30; // looks a second for what swings about a finger
function rings(pane, at, reach, t) {
  if (!at) { pane.hide(); return; }
  const edge = reach + 4;
  pane.show(at.x, at.y, [edge, edge, edge, edge], Math.floor(SMOOTH * t), (ink) => {
    for (let n = 0; n < 4; n++) {
      const r = ((n + t * 0.9) % 4) / 4;
      ink.beginPath();
      ink.arc(0, 0, 2 + r * reach, 0, TAU);
      ink.lineWidth = 1.5;
      ink.strokeStyle = css(film(265), 0.9 * Math.sin(Math.PI * Math.min(1, r + 0.18)) ** 2);
      ink.stroke();
    }
  });
}

/** Around something you can pick up: a string without ends, swinging in six parts. */
function halo({ x, y }, light, t) {
  panes.ring.show(x, y, [26, 26, 26, 26], `${light.toFixed(2)} ${Math.floor(SMOOTH * t)}`, (ink) => {
    const swing = 1.7 * Math.cos(2.6 * t);
    ink.beginPath();
    for (let i = 0; i <= 72; i++) {
      const angle = TAU * i / 72, r = 21 + swing * Math.cos(6 * angle);
      ink[i ? 'lineTo' : 'moveTo'](r * Math.cos(angle), r * Math.sin(angle));
    }
    ink.lineWidth = 1.5;
    ink.strokeStyle = css(film(265), 0.75 * light);
    ink.stroke();
  });
}

const toward = (from, to, ease) => (Math.abs(to - from) < 4e-4 ? to : from + (to - from) * ease); // and there at last

function draw(ms) {
  requestAnimationFrame(draw);
  const t = ms / 1000, dt = Math.min(0.1, t - last);
  last = t;
  shown = toward(shown, wanted, 1 - Math.exp(-dt * (wanted ? 2.2 : 3.5)));
  clock = toward(clock, wanted ? 0 : 0.5, 1 - Math.exp(-dt * (!wanted ? 0.12 : words.title ? 2.6 : 9))); // only the title takes its time: whatever else can be seen can be read
  if (pouch.kept.length > carried) glow = 1;
  carried = pouch.kept.length;
  glow = Math.max(0, glow - dt / 8);
  blown = Math.max(0, blown - dt / 1.2);
  jots = toward(jots, hud.jots, 1 - Math.exp(-3 * dt));
  mark = toward(mark, marked ? 1 : 0, 1 - Math.exp(-6 * dt));

  const w = innerWidth, purse = `@ ${carried}`;
  speak(w, innerHeight);
  wayOut(t, dt);
  sunSign(sunLight(), t);
  letters(panes.seat, hud.holds ? '/' : '_', ...SEAT, 0, seatLight());
  kiteSign(kiteLight(), t);
  letters(panes.whistle, '~', 26, whistleAt(), 14, 0.02 * blown, whistleLight());
  cardSign(cardLight(), w, t);
  chartSign(chartLight(), w);
  notesSign(notesLight(), w);
  letters(panes.pouch, purse, w - 18 - width(purse) * 13, 42, 13, 0.3 * Math.max(0, glow - 0.8), pouchLight());
  if (mark > 0.02) halo(halo.at = marked ?? halo.at, mark, t);
  else panes.ring.hide();
  const { rubs } = hud;
  rings(panes.rub, rubs?.asks && { x: rubs.x + 0.6 * rubs.r * Math.sin(2.6 * t), y: rubs.y + 0.16 * rubs.r * Math.sin(5.2 * t) }, 16, t);
  rings(panes.pointer, pointer, 20, t);
  rings(panes.stick, stick && { x: stick.x0, y: stick.y0 }, 58, t * 0.5);
  rings(panes.thumb, stick, 20, t);
}

// The display: what the coil receives, ψ, as a point in the complex plane. How far out it is
// tells how strong, its angle tells the metal; the number is that angle in words. The scale beside
// it tells how deep, in steps of 10 cm.
const DIAL = [204, 128], DOT = 60, REACH = 50, SCALE = [192, 16, 24]; // px: where it is, its top, 10 cm
let path = [], answer = { id: 0, level: 0, deep: 0 }, alight = 0, docked = 1, etched = null;
dial.width = DIAL[0] * 2;
dial.height = DIAL[1] * 2;
dial.style.cssText = `display: none; width: ${DIAL[0]}px; height: ${DIAL[1]}px; transform-origin: 0 0; will-change: transform`;

function drawDial({ x, y, level, id, deep }, dt) {
  const size = Math.hypot(x, y) || 1;
  path.unshift([DOT + REACH * level * x / size, DIAL[1] / 2 - REACH * level * y / size]);
  path.length = Math.min(path.length, 40);
  if (level > 0.12 && level > answer.level) answer = { id, level, deep };
  else answer.level *= Math.exp(-(size === 1 ? 9 : 1.3) * dt); // sooner if it is switched off
  if (alight < 0.02) { etched = null; return; } // nobody sees it
  const still = answer.level < 1e-3 && !path.some(([a, b]) => Math.abs(a - DOT) + Math.abs(b - DIAL[1] / 2) > 0.05) && vacuum.amplitude; // nothing there, as nearly always
  if (still && still === etched) return;
  etched = still;

  etch.setTransform(2, 0, 0, 2, 0, 0);
  etch.clearRect(0, 0, ...DIAL);
  etch.lineCap = etch.lineJoin = 'round';
  const stroke = (width, light) => {
    etch.lineWidth = width;
    etch.strokeStyle = css(film(262), light);
    etch.stroke();
  };
  etch.beginPath();
  etch.arc(DOT, DIAL[1] / 2, REACH + 5, 0, TAU);
  stroke(1.2, 0.3);
  if (level) {
    etch.beginPath();
    etch.arc(DOT, DIAL[1] / 2, REACH + 5, -TAU / 4, (level - 0.25) * TAU);
    stroke(3.5, 0.95);
  }
  for (let i = path.length - 1; i > 0; i -= 4) { // where it was, fading in steps of four
    etch.beginPath();
    etch.moveTo(...path[i]);
    for (let n = i - 1; n >= Math.max(0, i - 4); n--) etch.lineTo(...path[n]);
    stroke(2.6, 1 - (i - 1.5) / path.length);
  }
  etch.beginPath();
  etch.arc(...path[0], 1.5, 0, TAU);
  stroke(3, 0.35 + 0.65 * Math.min(1, 4 * level));
  if (answer.level > 0.1) {
    const text = String(answer.id), tall = 26; // the weaker the wave, the less sure the number
    etch.beginPath();
    trace(etch, text, 154 - width(text) * tall / 2, DIAL[1] / 2 + 0.7 * tall, tall, 0.02 * (1 - answer.level) ** 2);
    stroke(3.2, Math.min(1, answer.level * 2.5));
  }
  const [at, top, step] = SCALE, bright = Math.min(1, answer.level * 2.5);
  etch.beginPath();
  for (let n = 0; n <= 4; n++) { etch.moveTo(at, top + n * step); etch.lineTo(at + (n ? 6 : 10), top + n * step); }
  stroke(1.6, 0.4 + 0.45 * bright);
  if (answer.level > 0.1) {
    etch.beginPath();
    etch.moveTo(at, top);
    etch.lineTo(at, top + step * Math.min(4, 10 * answer.deep));
    stroke(4.2, bright);
  }
}

export const hud = {
  touch,
  seated: false,             // whether you sit
  holds: false,              // whether you hold a stick
  writes: false,             // and write with it: then what you do goes there, see input.js
  rubs: null,                // where something is that you can rub: { x, y, r }, px, and whether it `asks` you to
  leads: null,               // where your kite is, if you can lead it, likewise
  flies: 0,                  // 1: you hold its string, 2: you see what it sees
  whistles: false,           // whether you have a whistle
  charts: false,             // whether you look at the map: then fingers move that, see input.js
  reads: false,              // or into your notebook, likewise
  jots: 0,                   // whether you draw something in it
  before: '',                // what lies before you, by the sign that puts it away: 'chart', 'notes', 'pouch', or something else that no sign does
  glass: false,              // whether you look through your spyglass
  faces: 0,                  // which way you look, radians
  goal: null,                // where you want to go: { turn: how far to the right of that, radians, far: m }
  blow() { blown = 1; },
  start() {
    document.title = Array.from({ length: TITLE.length }, (_, j) =>
      String.fromCharCode(Math.round(TITLE.waves.reduce((sum, [a, phase], k) =>
        sum + re(a, TAU * k * j / TITLE.length + phase), 0)))).join('');
    document.body.append(dial, ...Object.values(panes).map((pane) => pane.canvas));
    this.greet();
    requestAnimationFrame(draw);
  },
  /** On your way in: how it is done, all of it, as nobody tells you anything later on. */
  greet() {
    const wide = innerWidth >= 700, has = [pouch.found.whistle && 'b to blow the whistle', pouch.kept.length && 'f for your finds', drawn() && 'j for your notes'].filter(Boolean);
    const how = touch
      ? wide ? ['left thumb to walk, right thumb to look', 'tap to dig, spread two fingers to look closer'] : ['left thumb to walk', 'right thumb to look', 'spread two fingers to look closer', 'tap to dig']
      : ['w a s d to walk, shift to run', 'mouse to look, wheel to look closer', 'click to dig, q to put the detector away', ['c to sit, t to skip time', ...has].join(', '), 'tab for the map, p for a postcard'];
    this.say({ title: 'standing wave', how, begin: `${touch ? 'tap' : 'click'} to begin` });
  },

  /** Shows a `name`, or a `text`, or one and below it the other, for some seconds or until hushed; `y`: where, px, if not in its usual place. */
  say(what, seconds) {
    clearTimeout(fading);
    if (seconds) fading = setTimeout(() => this.hush(), seconds * 1000);
    const next = JSON.stringify(what);
    if (said !== next) clock = what.title ? 0.35 : 0.16; // new words come into focus
    [words, said] = [what, next];
    wanted = 1;
  },
  /** The same for what you have not asked for: only if there has been nothing to read for a good while. Tells whether you are told. */
  tell(what, seconds = 5, pause = PAUSE) {
    if (wanted || performance.now() / 1000 < ended + pause) return false;
    this.say(what, seconds);
    return true;
  },
  hush() {
    if (wanted) ended = performance.now() / 1000;
    wanted = 0;
  },
  get quiet() { return !wanted; },
  /** Where there is room below the last sign on the right, px from there and from the top. */
  get corner() { return [NOTES[0], NOTES[1] + 50]; },
  /** How far down the view is free above the words, −1..1. */
  get above() { return 1 - 2 * (PLACE - (1.64 * NAME + 8) / innerHeight); },

  /**
   * Draws the detector's display where the camera sees it (see detector.screen), or in a corner
   * of the window while it sings and you look elsewhere.
   */
  meter(reading, { seen, middle, right, up }, dt) {
    alight += (Number(seen || answer.level > 0.13) - alight) * (1 - Math.exp(-dt * (seen ? 9 : 5)));
    docked += (Number(!seen) - docked) * (1 - Math.exp(-dt * 9));
    if (alight < 0.02 && !seen) docked = 1;
    drawDial(reading, dt);
    dial.style.display = alight < 0.02 ? 'none' : '';
    if (alight < 0.02) return;
    dial.style.opacity = alight.toFixed(2);
    const [w, h] = DIAL, slim = Math.min(0.75, Math.max(0.5, innerWidth / 1250));
    const place = (there, here) => there + (here - there) * docked;
    const r = [place(right[0], w / 2 * slim), place(right[1], 0)], u = [place(up[0], 0), place(up[1], -h / 2 * slim)];
    const m = [place(middle[0], innerWidth - 16 - w / 2 * slim), place(middle[1], innerHeight - 14 - h / 2 * slim)];
    const matrix = [r[0] * 2 / w, r[1] * 2 / w, -u[0] * 2 / h, -u[1] * 2 / h, m[0] - r[0] + u[0], m[1] - r[1] + u[1]];
    dial.style.transform = `matrix(${matrix.map((v) => v.toFixed(4)).join(',')})`;
  },
  /** Whether a place on the screen is the sun's sign, that of who sits, the kite's, the whistle's, the postcard's, the map's, the notebook's, or the pouch's. */
  onSun: (x, y) => sunLight() > 0.1 && x < 72 && y < 62,
  onSeat: (x, y) => seatLight() > 0.1 && x < 72 && y >= 62 && y < 116,
  onKite: (x, y) => kiteLight() > 0.1 && x < 72 && y >= 116 && y < 184,
  onWhistle: (x, y) => whistleLight() > 0.1 && x < 72 && Math.abs(y - whistleAt() + 8) < 24,
  onCard: (x, y) => cardLight() > 0.1 && x > innerWidth - 76 && y >= 64 && y < 114,
  onChart: (x, y) => chartLight() > 0.1 && x > innerWidth - 76 && y >= 114 && y < (hud.goal ? 180 : 166),
  onNotes: (x, y) => notesLight() > 0.1 && x > innerWidth - 76 && y >= (hud.goal ? 180 : 166) && y < 226,
  onPouch: (x, y) => pouchLight() > 0.1 && x > innerWidth - 96 && y < 64,
  point(at) { pointer = at; },
  /** Where that points, −1..1 each way: the middle, if you look about with it. */
  get aim() { return pointer ? { x: 2 * pointer.x / innerWidth - 1, y: 1 - 2 * pointer.y / innerHeight } : { x: 0, y: 0 }; },
  /** Rings something that you can pick up, at such a place, or nothing. */
  mark(at) { marked = at ? { x: (at.x + 1) * innerWidth / 2, y: (1 - at.y) * innerHeight / 2 } : null; },
  hold(at) { stick = at; },
};
