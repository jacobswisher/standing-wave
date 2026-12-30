import { pouch, tally } from './buried.js';
import { hours } from './hours.js';
import { trace, width, wrap } from './letters.js';
import { css, film } from './light.js';
import { makePane, needle } from './panes.js';
import { re, TAU, vacuum } from './psi.js';
import { TITLE } from './spectra.js';

// Words, pointer, thumb-stick and the detector's display, drawn on canvases above the world.
// This module does not wait for three.js, so the words are there while the rest loads.

const dial = document.createElement('canvas'), etch = dial.getContext('2d');
const panes = Object.fromEntries(['words', 'sun', 'seat', 'kite', 'whistle', 'card', 'chart', 'far', 'pouch', 'ring', 'pointer', 'stick', 'thumb'].map((name) => [name, makePane()]));
const touch = matchMedia('(pointer: coarse)').matches;

let words = [];           // [{ text, y, size }], y in screen heights, size = x-height in px
let clock = 0.35;         // how far out of step the letters are
let shown = 0, wanted = 0;
let pointer = null, stick = null;
let marked = null, mark = 0; // something that you can pick up, and how brightly it is ringed
let last = 0, fading = 0;
let carried = pouch.kept.length, glow = 0; // things in the pouch, and how brightly its sign is lit
let blown = 0;            // likewise your whistle

/** Where every line goes, in px: as far down as it should, but never into the next, nor off the screen. */
function layout(w, h) {
  const rows = words.flatMap(({ text, y, size }) => {
    const lines = wrap(text, 1.15 * (w - 40) / size);
    return lines.map((line, n) => ({
      line, y: y * h + 3 * size * (n - (lines.length - 1) / 2), size: size * Math.min(1, (w - 40) / (width(line) * size)),
    }));
  });
  // what would run into the signs on the left comes below them
  const low = signs(), hits = rows.find(({ line, y, size }) => y < 0.3 * h && y - 1.64 * size < low && (w - width(line) * size) / 2 < 62);
  if (hits) {
    const by = low + 1.64 * hits.size - hits.y;
    for (const row of rows) if (row.y < 0.3 * h) row.y += by;
  }
  const apart = (n) => (n > 0 ? 0.9 * rows[n - 1].size + 2 * rows[n].size : 0);
  for (let n = 1; n < rows.length; n++) rows[n].y = Math.max(rows[n].y, rows[n - 1].y + apart(n));
  for (let n = rows.length - 1, low = h - 12; n >= 0; low = rows[n].y - apart(n), n--) rows[n].y = Math.min(rows[n].y, low);
  return rows;
}

/** How far a line of `size` reaches beyond its place, with the dark about it: it is never quite in step. */
const about = (size) => 12 + 0.55 * size;

/** Strokes what has been drawn: a bright line, readable on any sky for the soft dark halo around it. */
function glowing(ink, dpr, light, wide, blur, bright = light) {
  ink.shadowColor = css(film(545, 0.8).map((c) => c * 0.2), 0.75 * light);
  ink.shadowBlur = blur * dpr;
  ink.lineWidth = wide;
  ink.strokeStyle = css(film(262), bright);
  ink.stroke();
  ink.stroke();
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
function speak(w, h) {
  if (shown < 0.01) { panes.words.hide(); return; }
  const rows = layout(w, h), top = Math.floor(Math.min(...rows.map(({ y, size }) => y - 1.64 * size - about(size)))), low = Math.ceil(Math.max(...rows.map(({ y, size }) => y + 0.66 * size + about(size))));
  panes.words.show(0, top, [0, 0, w, low - top], `${rows.map(({ line, y, size }) => `${line} ${y} ${size}`)} ${clock.toFixed(4)} ${shown.toFixed(3)}`, (ink, dpr) => {
    for (const { line, y, size } of rows) write(ink, dpr, line, (w - width(line) * size) / 2, y - top, size, clock, shown);
  });
}

/** In the other corner, on a phone: the sun, or the moon. Hold it, and time runs faster. */
const SUN = [34, 34, 9], sunLight = () => (touch ? 0.6 : 0);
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
const SEAT = [27, 96, 13], seatLight = () => (touch ? (hud.seated || hud.writes ? 1 : 0.6) : 0);

/** And if you hold the string of a kite, there is one below that. Tap it to see what yours sees, and again to come down; hold it to tie yours down. */
const KITE = [34, 144, 12], kiteLight = () => (touch && hud.flies ? (hud.flies > 1 ? 1 : 0.6) : 0);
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
const whistleAt = () => (kiteLight() ? 200 : 152), whistleLight = () => (touch && hud.whistles ? Math.min(1, 0.6 + blown) : 0);

/** How far down there are signs, px. */
const signs = () => (whistleLight() ? whistleAt() + 12 : kiteLight() ? 190 : touch ? 108 : 0);

/** How bright the pouch in the corner is: there to be tapped, or lit up when something goes in. */
const pouchLight = () => (carried ? Math.min(1, Math.max(touch ? 0.6 : 0, 4 * glow)) : 0);

/** Below that is a picture of the sea: tap it, and what you see becomes a postcard. */
const CARD = [37, 88, 15, 10], cardLight = () => (touch ? 0.6 : 0); // px from the right, and from the top; half as wide and as high as it is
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
const CHART = [37, 137, 14], chartLight = () => (hud.charts ? 1 : touch || hud.goal ? 0.6 : 0);
function chartSign(light, w) {
  if (!light) { panes.chart.hide(); panes.far.hide(); return; }
  const [right, y, r] = CHART, { goal } = hud, north = Math.atan2(Math.cos(hud.faces), -Math.sin(hud.faces)); // from straight ahead to the right
  panes.chart.show(w - right, y, [30, 30, 30, 30], `${light} ${north.toFixed(2)} ${goal?.turn.toFixed(2)}`, (ink, dpr) => {
    ink.shadowColor = css(film(545, 0.8).map((c) => c * 0.2), 0.75 * light);
    ink.shadowBlur = 12 * dpr;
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
  clock = toward(clock, wanted ? 0 : 0.5, 1 - Math.exp(-dt * (wanted ? 2.6 : 0.9)));
  if (pouch.kept.length > carried) glow = 1;
  carried = pouch.kept.length;
  glow = Math.max(0, glow - dt / 8);
  blown = Math.max(0, blown - dt / 1.2);
  mark = toward(mark, marked ? 1 : 0, 1 - Math.exp(-6 * dt));

  const w = innerWidth, purse = `@ ${carried}`;
  speak(w, innerHeight);
  sunSign(sunLight(), t);
  letters(panes.seat, hud.holds ? '/' : '_', ...SEAT, 0, seatLight());
  kiteSign(kiteLight(), t);
  letters(panes.whistle, '~', 26, whistleAt(), 14, 0.02 * blown, whistleLight());
  cardSign(hud.charts ? 0 : cardLight(), w, t);
  chartSign(chartLight(), w);
  letters(panes.pouch, purse, w - 18 - width(purse) * 13, 42, 13, 0.3 * Math.max(0, glow - 0.8), pouchLight());
  if (mark > 0.02) halo(halo.at = marked ?? halo.at, mark, t);
  else panes.ring.hide();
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
  rubs: null,                // where something is that you can rub: { x, y, r }, px
  leads: null,               // where your kite is, if you can lead it, likewise
  flies: 0,                  // 1: you hold its string, 2: you see what it sees
  whistles: false,           // whether you have a whistle
  charts: false,             // whether you look at the map: then fingers move that, see input.js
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
  greet() {
    const small = innerWidth < 700, have = tally(small ? 36 : 70), kept = pouch.kept.length;
    if (!have.length) have.push('people have lost things here for centuries');
    const lines = touch
      ? ['left thumb to walk', 'right thumb to look', 'tap to dig', 'tap to begin']
      : small ? ['w a s d to walk    shift to run', 'mouse to look', `click to dig    c to sit${kept ? '    f for your finds' : ''}`, 'click to begin']
        : ['w a s d to walk    mouse to look    shift to run    tab for the map',
          `click to dig    q to put the detector away    c to sit down${kept ? '    f to look at your finds' : ''}`, 'click to begin'];
    this.say([
      { text: 'standing wave', y: 0.25, size: Math.min(44, innerWidth * 0.048) },
      ...have.map((text, n) => ({ text, y: 0.36 + n * 0.05, size: 10 })),
      ...lines.map((text, n) => ({ text, y: 0.9 - (lines.length - 1 - n) * 0.062, size: 10 })),
    ]);
  },

  /** Shows lines of words, for some seconds or until hushed. */
  say(lines, seconds) {
    clearTimeout(fading);
    if (seconds) fading = setTimeout(() => this.hush(), seconds * 1000);
    if (words[0]?.text !== lines[0].text) clock = Math.max(clock, 0.35); // new words come into focus
    words = lines.filter(({ text }) => text);
    wanted = 1;
  },
  hush() { wanted = 0; },
  get quiet() { return !wanted; },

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
  /** Whether a place on the screen is the sun's sign, that of who sits, the kite's, the whistle's, the postcard's, the map's, or the pouch's. */
  onSun: (x, y) => sunLight() > 0.1 && x < 72 && y < 62,
  onSeat: (x, y) => seatLight() > 0.1 && x < 72 && y >= 62 && y < 116,
  onKite: (x, y) => kiteLight() > 0.1 && x < 72 && y >= 116 && y < 184,
  onWhistle: (x, y) => whistleLight() > 0.1 && x < 72 && Math.abs(y - whistleAt() + 8) < 24,
  onCard: (x, y) => cardLight() > 0.1 && !hud.charts && x > innerWidth - 76 && y >= 64 && y < 114,
  onChart: (x, y) => chartLight() > 0.1 && x > innerWidth - 76 && y >= 114 && y < (hud.goal ? 180 : 166),
  onPouch: (x, y) => pouchLight() > 0.1 && x > innerWidth - 96 && y < 64,
  point(at) { pointer = at; },
  /** Where that points, −1..1 each way: the middle, if you look about with it. */
  get aim() { return pointer ? { x: 2 * pointer.x / innerWidth - 1, y: 1 - 2 * pointer.y / innerHeight } : { x: 0, y: 0 }; },
  /** Rings something that you can pick up, at such a place, or nothing. */
  mark(at) { marked = at ? { x: (at.x + 1) * innerWidth / 2, y: (1 - at.y) * innerHeight / 2 } : null; },
  hold(at) { stick = at; },
};
