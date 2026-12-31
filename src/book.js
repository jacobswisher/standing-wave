import { pouch } from './buried.js';
import { hours } from './hours.js';
import { glowing } from './hud.js';
import { NAMES } from './known.js';
import { width, wrap } from './letters.js';
import { css } from './light.js';
import { NOTES, PAGES } from './notes.js';
import { makePane } from './panes.js';
import { inked, lift, paper, pen, red, write } from './paper.js';
import { TAU, vacuum } from './psi.js';
import { drawing, paint, trail, tune, WHOLE } from './sketch.js';
import { calm } from './walker.js';

// Your notebook. In it is whatever you have seen and heard (notice.js), each a sum of as many turning circles as you know of it. A finger turns its
// pages, and so do a wheel and the arrow keys; or you take hold of the string below them, on which a packet of waves stands where you are. Tap a
// drawing, and it builds itself up again from its first wave; and whom you only hear sings once more. On the first page you see how all of it is drawn.

const TALL = 1.13, HIGH = 0.86;    // how high the room for a drawing is, of its width, with the words below; and the drawing in it, if they leave so much
const MOST = 236, TWO = 150;       // px: how wide that room is at most; and how wide at least if you see two pages at once
const GUTTER = 21, PAD = 8, RIM = 7, FOOT = 28; // px: the side of a page that the wire goes through, and the other; the cover around the pages, and more of it below
const HOLE = 9, TURNS = 15, GRID = 13; // px: how far from the spine the wire goes through, and how far its turns are apart; and dots on the paper
const COMES = 0.5, GOES = 0.32;    // s
const STIFF = 95, QUICK = 12;      // how hard a page is pulled to where it wants to lie, 1/s²; and how many of them may turn in a second
const BEND = 0.85, EYE = 5;        // how far the edge of a page is ahead of its middle, radians, as it turns; and from how many times its width you look at it
const GROWS = 2.6;                 // s, for a drawing to build itself up
const ROUND = 14, ARMS = 40;       // s, for the first circle to go round once; and how many of them there are on the first page
const SMALL = 46;                  // px: how high the drawing of light is that shows what you are drawing
const EDGE = 26;                   // px: so close to the edge of a page a tap turns it

const clear01 = (v) => Math.min(1, Math.max(0, v)), swell = (s) => Math.sin(TAU / 4 * clear01(s)) ** 2;
const cloth = pen([612, 0.24, 0.161]), steel = pen([300, 0.08, 2.1]), dark = pen([468, 0.44, 0.035]);
const LEAVES = PAGES.length + 1;   // and the first one
const pageOf = (who) => 1 + PAGES.findIndex(([, all]) => all.includes(who));
const HEAVEN = PAGES.slice(-2).flatMap(([, all]) => all); // whoever is not in some land, and nowhere near

export function makeBook(hud, sound, notice) {
  const panes = Object.fromEntries(['cover', 'leaves', 'play', 'wire', 'string', 'little'].map((name) => [name, makePane()]));
  let wanted = false, there = 0, now = 0, you = null;
  let pos = 0, goal = 0, speed = 0, held = false, tapped = false, spun = 0, rests = 0, sounded = 0; // at which page it is open, in between while one turns, and where it is meant to be; pages/s
  let at = null, sheets = new Map(), cursor = null, large = null, chain = null;
  let jot = null, light = 0, last = null; // what is drawn in the corner
  const fresh = new Set();         // whom you have met since you have last looked at their page

  /** Throws painted pages away, and gives back their pixels at once: on a phone each of them takes 4 MB. */
  function shed(some = [...sheets.keys()]) {
    for (const n of some) { const { canvas } = sheets.get(n); canvas.width = canvas.height = 0; sheets.delete(n); }
  }
  /** The same with that of whoever is alone; and `next` comes instead. */
  function alone(next = null) {
    if (large?.sheet) large.sheet.canvas.width = large.sheet.canvas.height = 0;
    large = next;
  }

  /** Where all of it is, px. Its middle, and that of the wire, is where its spine meets the upper edge of the pages. */
  function place() {
    const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio, 2), key = `${w} ${h} ${dpr}`;
    if (at?.key === key) return at;
    const side = hud.touch && w > h ? 74 : 9, away = Math.min(30, 0.018 * h), sizes = (cell) => ({ name: Math.min(14, Math.max(9.5, 0.077 * cell)), text: Math.min(8.4, Math.max(6.6, 0.046 * cell)) });
    const all = [[2, 3, 2], [2, 3, 1], [3, 2, 1]].map(([across, down, open]) => {
      let cell = Math.min(MOST, (w - 2 * (side + RIM) - open * (GUTTER + PAD)) / (across * open)), head = 0, tight = false;
      for (let n = 0; n < 3; n++) { // (how much room the words take depends on it)
        const { name, text } = sizes(cell);
        tight = PAGES.some(([title, , how = '']) => width(title) * name + width(how) * text + 14 > across * cell); // then what stands beside a title goes below it
        head = 2.4 * name + 15 + (tight ? 2.6 * text : 0);
        cell = Math.min(cell, (h - 2 * (away + RIM) - FOOT - head - PAD) / (down * TALL));
      }
      return { across, down, open, cell, head, tight };
    });
    const best = all[0].cell > TWO ? all[0] : all[1].cell > all[2].cell ? all[1] : all[2], { across, down, open, cell, head } = best;
    const wide = Math.round(GUTTER + across * cell + PAD), high = Math.round(head + down * cell * TALL + PAD), left = open > 1 ? -wide : 0;
    const { name, text } = sizes(cell), tall = Math.min(HIGH * cell, TALL * cell - 3 - 5.5 * text);
    at = { ...best, name, text, tall, key, dpr, wide, high, left, x: Math.round((w - wide - left) / 2), y: Math.round((h - high - FOOT) / 2), last: Math.ceil(LEAVES / open) - 1 };
    shed();
    if (large) alone({ ...large, sheet: null });
    pos = goal = Math.min(goal, at.last);
    return at;
  }

  /** Writes some lines, one below the other, and returns where the next would be. */
  function lines(ink, text, x, y, size, room, options) {
    for (const line of wrap(text, room / size)) { write(ink, line, x, y, size, options); y += 2.9 * size; }
    return y;
  }
  /** A page with nothing on it but its dots, and the holes for the wire. `flip`: whether its spine is on its right. */
  function bare(flip) {
    const { wide, high, dpr } = at, canvas = document.createElement('canvas'), ink = canvas.getContext('2d');
    Object.assign(canvas, { width: wide * dpr, height: high * dpr });
    ink.setTransform(dpr, 0, 0, dpr, 0, 0);
    ink.fillStyle = paper();
    ink.fillRect(0, 0, wide, high);
    ink.beginPath();
    for (let y = GRID; y < high - 4; y += GRID) for (let x = GRID / 2; x < wide - 4; x += GRID) { ink.moveTo(x + 0.7, y); ink.arc(x, y, 0.7, 0, TAU); }
    ink.fillStyle = inked(0.13);
    ink.fill();
    ink.beginPath();
    for (let y = TURNS; y < high - 6; y += TURNS) { const x = flip ? wide - HOLE : HOLE; ink.moveTo(x + 2.5, y); ink.arc(x, y, 2.5, 0, TAU); }
    ink.fillStyle = dark(0.75);
    ink.fill();
    return { canvas, ink, todo: [], from: flip ? PAD : GUTTER };
  }
  /** Whoever is on a page, and where: the middle of the room that they have, and its upper edge. */
  const rooms = (n) => (PAGES[n - 1]?.[1] ?? []).map((who, k) => ({ who, x: (k % at.across + 0.5) * at.cell, y: at.head + Math.floor(k / at.across) * at.cell * TALL }));

  /** A page as far as it is painted; what is still to be done stands in `todo`. */
  function sheet(n) {
    if (sheets.has(n)) return sheets.get(n);
    const page = bare(at.open > 1 && n % 2 === 0), { ink, from, todo } = page, { name, text, across, cell, tall, tight } = at, room = across * cell, base = 11 + 1.64 * name;
    const aside = (what) => write(ink, what, tight ? from : from + room - 5 - width(what) * text, tight ? base + 0.7 * name + 1.9 * text : base, text, { middle: false, alpha: 0.65 });
    sheets.set(n, page);
    if (!n) {
      page.play = scene(page, [['every line in here is a sum of turning circles. the better i know somebody, the more of them i have', text, 0]]);
      write(ink, 'my notes', from, base, name, { middle: false });
      const count = `${Object.keys(pouch.notes).filter((who) => NOTES[who]).length} of ${Object.keys(NOTES).length}`;
      aside(count);
      return page;
    }
    const [title, all, how] = PAGES[n - 1] ?? ['', []];
    write(ink, title, from, base, name, { middle: false });
    if (how && all.some((who) => !pouch.notes[who])) aside(how);
    for (const { who, x, y } of rooms(n)) todo.push(() => {
      const note = pouch.notes[who], below = y + tall + 3 + 1.64 * text;
      if (note) {
        paint(ink, who, from + x, y + tall / 2, tall, WHOLE ** note[0]);
        lines(ink, NOTES[who][0], from + x, below, text, 0.97 * cell);
        return;
      }
      ink.beginPath();             // nothing yet: there is room for the first wave
      for (let k = 0; k < 40; k++) { const [px, py] = [from + x + 0.29 * cell * Math.cos(TAU * k / 40), y + tall / 2 + 0.2 * cell * Math.sin(TAU * k / 40)]; ink.moveTo(px + 0.9, py); ink.arc(px, py, 0.9, 0, TAU); }
      ink.fillStyle = inked(0.42);
      ink.fill();
      if (NOTES[who][2]) lines(ink, NOTES[who][2], from + x, below, text, 0.97 * cell, { alpha: 0.65 });
    });
    return page;
  }

  /**
   * Writes the words that belong to something large, below it, or beside it if the page is wide, and returns where on the page that is drawn: its middle,
   * and how much room it has. `words`: [text, how large, so much space before it, how].
   */
  function scene({ ink, from }, words) {
    const { across, cell, head, high, text } = at, room = across * cell, below = across < 3, beside = 0.55 * room, tw = below ? 0.94 * room : 0.92 * (room - beside);
    const tall = words.reduce((sum, [what, size, gap]) => sum + gap + 2.9 * size * wrap(what, tw / size).length, 0);
    const free = high - head - (below ? tall + 6 * text : PAD + 3 * text), size = Math.min(below ? room : beside, free), top = head + (free - size) / 2;
    let y = below ? top + size + 5.6 * text : Math.max(head + 3 * text, top + (size - tall) / 2 + 1.64 * text);
    for (const [what, size, gap, how] of words) y = lines(ink, what, from + (below ? room / 2 : (room + beside) / 2), y + gap, size, tw, how);
    return { x: from + (below ? room : beside) / 2, y: top + size / 2, size };
  }
  /** A page with one of them alone. */
  function portrait(who, n) {
    const page = bare(at.open > 1 && n % 2 === 0), { name, text } = at, [title, tells] = NOTES[who], [, day, when, land, near] = pouch.notes[who], far = !HEAVEN.includes(who), pale = { alpha: 0.65 };
    const words = [[title, name, 0.4 * name], [tells, text, -0.8 * name], [`day ${day}, ${when}${far && NAMES[land] ? `, ${NAMES[land]}` : ''}`, text, 0.9 * text, pale]];
    if (far && near) words.push([`${tune(who) ? 'heard' : 'seen'} from ${near} m away`, text, 0, pale]);
    page.play = scene(page, words);
    return page;
  }

  /** Paints a little more, if something is still missing: what you see first, and then what is on the next pages. */
  function work() {
    const { open, last: end } = at, here = Math.round(pos), wants = [...new Set([here, Math.floor(pos), Math.ceil(pos), here + 1, here - 1])].filter((n) => n >= 0 && n <= end).flatMap((n) => (open > 1 ? [2 * n, 2 * n + 1] : [n]));
    for (const n of [...sheets.keys()]) if (!wants.includes(n) && sheets.size > wants.length + 2) shed([n]);
    for (const n of wants) {
      if (!sheets.has(n)) { sheet(n); return; }
      const { todo } = sheets.get(n);
      if (todo.length) { todo.shift()(); return; }
    }
  }
  const missing = () => { const { open } = at, n = Math.round(pos); return (open > 1 ? [2 * n, 2 * n + 1] : [n]).some((one) => !sheets.has(one) || sheets.get(one).todo.length); };

  /** The nearest edge of a pixel, so that strips side by side neither overlap nor leave a gap. */
  const fit = (v) => Math.round(v * at.dpr) / at.dpr;
  /** How a page lies that turns, `p` of the way from the right of its spine to the left, in so many steps from there to its edge: how far to the right, how high, and which way it goes on, in its own widths and radians. It bends as it goes. */
  function bent(p, many) {
    const swings = BEND * Math.sin(TAU / 2 * p), all = [];
    let x = 0, z = 0;
    for (let n = 0; n <= many; n++) {
      const phi = TAU / 2 * p - swings * Math.cos(TAU / 2 * (n + 0.5) / many);
      all.push([x, z, phi]);
      x += Math.cos(phi) / many;
      z += Math.sin(phi) / many;
    }
    return all;
  }
  /** Whether some of it hangs over the wire. */
  const covers = (p) => p > 0 && bent(p, 40).some(([x, z], n) => n > 4 && x < HOLE / at.wide && x > -2 * HOLE / at.wide && z > 0.03);
  /** That page: `front` is what was on it, `back` what is on the other side. */
  function bend(ink, front, back, p) {
    const { wide, high, dpr } = at, many = Math.ceil(wide / 5), eye = at.open > 1 ? 0 : 0.5, curve = bent(p, many);
    for (let n = 0; n < many; n++) {
      const [[x, z, phi], [x1, z1]] = [curve[n], curve[n + 1]], [k, k1] = [EYE / (EYE - z), EYE / (EYE - z1)];
      const [from, to] = [[x, k], [x1, k1]].map(([v, by]) => fit((eye + (v - eye) * by) * wide)), by = (k + k1) / 2, face = Math.cos(phi) > 0, image = face ? front : back, s = (face ? n : many - 1 - n) / many;
      const top = high / 2 * (1 - by), left = Math.min(from, to), broad = Math.abs(to - from);
      if (broad && image) ink.drawImage(image, s * wide * dpr, 0, wide * dpr / many, high * dpr, left, top, broad, high * by);
      else { ink.fillStyle = paper(); ink.fillRect(left, top, broad, high * by); }
      ink.fillStyle = dark((face ? 0.3 : 0.36) * Math.sin(phi) ** 2);
      ink.fillRect(left, top, broad, high * by);
    }
  }
  /** The shade of it on the page below. */
  function shade(ink, p) {
    const { wide, high } = at, to = Math.cos(TAU / 2 * p), much = 0.34 * Math.sin(TAU / 2 * p);
    for (let n = 0; n < 32; n++) {
      const [left, right] = [n, n + 1].map((k) => fit(k * wide / 32));
      ink.fillStyle = dark(much * Math.exp(-((((n + 0.5) / 32 - Math.max(0, to)) / 0.4) ** 2)));
      ink.fillRect(left, 0, right - left, high);
    }
  }
  /** By night there is little light on it. */
  function dim(ink, x, y, w, h) {
    if (hours.night < 0.03) return;
    ink.save();
    ink.globalCompositeOperation = 'source-atop';
    ink.fillStyle = css([0, 0, 0], 0.4 * hours.night);
    ink.fillRect(x, y, w, h);
    ink.restore();
  }

  /** The circles whose sum somebody's outline is, the largest first, and the line that they draw. */
  function circles(who) {
    if (chain?.who === who) return chain;
    const all = drawing(who).parts.flatMap(({ rim }) => rim), { waves, most } = all.reduce((one, other) => (other.long > one.long ? other : one)), arms = [];
    for (let k = -most; k <= most; k++) if (k) arms.push([k, waves[2 * (most + k)], waves[2 * (most + k) + 1]]);
    arms.sort(([, a, b], [, c, d]) => Math.hypot(c, d) - Math.hypot(a, b)).splice(ARMS);
    const start = [waves[2 * most], waves[2 * most + 1]], line = Array.from({ length: 400 }, (_, n) => arms.reduce(([x, y], [k, a, b]) => { const c = Math.cos(TAU * k * n / 400), s = Math.sin(TAU * k * n / 400); return [x + a * c - b * s, y + a * s + b * c]; }, start));
    return chain = { who, arms, start, line };
  }
  /** And how they do it. */
  function draws(ink, { arms, start, line }, size) {
    const s = (now / ROUND) % 1, high = 0.92 * size, put = ([x, y]) => [x * high, -y * high], upTo = Math.floor(400 * s);
    const run = (to, alpha, wide) => { ink.beginPath(); for (let n = 0; n <= to; n++) ink.lineTo(...put(line[n % 400])); ink.strokeStyle = inked(alpha); ink.lineWidth = wide; ink.stroke(); };
    run(400, 0.16, 1);
    run(upTo, 0.9, 1.7);
    let [x, y] = start;
    ink.lineWidth = 1;
    for (const [k, a, b] of arms) {
      const c = Math.cos(TAU * k * s), d = Math.sin(TAU * k * s), far = Math.hypot(a, b) * high, [px, py] = put([x, y]), [qx, qy] = put([x += a * c - b * d, y += a * d + b * c]);
      if (far > 1.5) { ink.beginPath(); ink.arc(px, py, far, 0, TAU); ink.strokeStyle = inked(0.2); ink.stroke(); }
      ink.beginPath(); ink.moveTo(px, py); ink.lineTo(qx, qy); ink.strokeStyle = red(0.75); ink.stroke();
    }
    ink.beginPath(); ink.arc(...put([x, y]), 2.4, 0, TAU); ink.fillStyle = red(); ink.fill();
  }

  /** Turns so many pages; or while you look at somebody alone, goes on to the next whom you know. */
  function flip(by) {
    if (large) {
      const all = PAGES.flatMap(([, some]) => some).filter((who) => pouch.notes[who]), who = all[(all.indexOf(large.who) + by + all.length) % all.length];
      jump(pageOf(who));
      show(who);
    } else goal = Math.min(at.last, Math.max(0, goal + by));
  }
  const jump = (page) => { goal = at.open > 1 ? page >> 1 : page; };
  function show(who) {
    const heard = tune(who);
    alone({ who, page: pageOf(who), since: now, much: null, sheet: null });
    if (heard) sound()?.sing({ kind: who, x: you.x, z: you.z, away: 1, song: heard.song }, you);
    else sound()?.leaf('mark');
  }

  /** What you do with it. `leaf`: how fingers have moved, see input.js; `page`: one key for the next, another for the last. */
  function handle(leaf, page, dt) {
    const { wide, last: end } = at;
    if (page) flip(page);
    if (!leaf) return;
    if (held && !leaf.down) {      // let go: it falls to one side or the other
      held = false;
      goal = Math.min(end, Math.max(0, Math.min(Math.floor(pos) + 1, Math.max(Math.floor(pos), Math.round(pos + 0.22 * speed)))));
    }
    if (leaf.locked && !leaf.down) { // there is no finger: a ring goes about on it instead
      cursor ??= [innerWidth / 2, innerHeight / 2];
      cursor = [cursor[0] + leaf.dx, cursor[1] + leaf.dy].map((v, k) => Math.min([innerWidth, innerHeight][k] - 4, Math.max(4, v)));
      hud.point({ x: cursor[0], y: cursor[1] });
    } else if (large) {            // to the left it takes waves away, and to the right it gives them back
      if (leaf.down && leaf.dx) large.much = clear01((large.much ?? grown()) + leaf.dx / (0.8 * wide));
    } else if (leaf.down) {
      const by = -leaf.dx / (1.05 * wide);
      if (!held) speed = 0;
      held = true;
      pos = Math.min(end, Math.max(0, pos + by));
      speed += (by / Math.max(dt, 0.004) - speed) * 0.35;
      goal = Math.round(pos);
    }
    if (!leaf.down && leaf.by !== 1) {
      spun -= Math.log(leaf.by) / 0.15;
      if (Math.abs(spun) >= 1) { if (now > rests) flip(Math.sign(spun)); if (now > rests) rests = now + 0.3; spun = 0; }
    }
  }
  /** How much of somebody alone is to be seen by now, 0..1 of what you know. */
  const grown = () => (calm ? 1 : swell((now - large.since) / GROWS));

  /** Lets the pages go where they want to lie. */
  function settle(dt) {
    if (held || pos === goal) return;
    if (calm) { pos = goal; return; }
    const before = pos;
    for (let left = dt; left > 0; left -= 1 / 120) {
      const step = Math.min(left, 1 / 120);
      speed += (STIFF * (goal - pos) - 2 * Math.sqrt(STIFF) * speed) * step;
      speed = Math.min(QUICK, Math.max(-QUICK, speed));
      pos += speed * step;
    }
    if (Math.abs(goal - pos) < 0.004 && Math.abs(speed) < 0.1) { pos = goal; speed = 0; }
    pos = Math.min(at.last, Math.max(0, pos));
    if (Math.floor(before + 0.75) !== Math.floor(pos + 0.75) && now > sounded + 0.12) { sounded = now; sound()?.leaf('turn'); }
  }

  /** In the corner, below the sign: what you are drawing, made of light, if you have never drawn it before. */
  function corner(dt) {
    const drawn = notice.now;
    if (notice.last !== last) { last = notice.last; if (last) fresh.add(last); }
    if (drawn?.fresh && drawn.waves > 1.15) jot = { who: drawn.who, waves: drawn.waves, until: now + 1.8 };
    const lit = jot && now < jot.until && !wanted ? 1 : 0;
    light += (lit - light) * (1 - Math.exp(-dt * (lit ? 4 : 2.2)));
    hud.jots = drawn && (drawn.fresh || hud.touch) || lit ? 1 : 0;
    if (light < 0.02 || !jot || hud.before) { panes.little.hide(); return; }
    const [x, y] = hud.corner, edge = SMALL / 2 + 16;
    panes.little.show(innerWidth - x, y, [edge, edge, Math.min(edge, x), edge], `${jot.who} ${jot.waves.toFixed(1)} ${light.toFixed(2)}`, (ink, dpr) => {
      ink.beginPath();
      trail(ink, jot.who, 0, 0, SMALL, jot.waves);
      glowing(ink, dpr, 0.85 * light, 1.1, 9);
    });
  }

  function display() {
    const { x, y, wide, high, left, open, cell } = place(), s = swell(there), low = calm ? 0 : (1 - s) * (innerHeight - y + RIM + 30), night = hours.night.toFixed(1), whole = wide - left, top = y + low;
    for (const [name, { canvas }] of Object.entries(panes)) if (name !== 'little') canvas.style.opacity = calm ? s.toFixed(3) : 1;
    const page = Math.floor(pos), p = pos - page, rise = Math.ceil(0.12 * high), reach = open > 1 ? wide + 12 : Math.min(x, wide);
    panes.cover.show(x + left, top, [RIM + 24, RIM + 24, whole + RIM + 24, high + RIM + FOOT + 24], `${at.key} ${night}`, (ink, dpr) => {
      ink.globalAlpha = vacuum.amplitude;
      lift(ink, dpr);
      ink.beginPath();
      ink.roundRect(-RIM, -RIM, whole + 2 * RIM, high + 2 * RIM + FOOT, 9);
      ink.fillStyle = cloth();
      ink.fill();
      ink.shadowBlur = 0;
      ink.fillStyle = paper(0.55);  // the other pages, below
      for (const by of [3, 1.5]) ink.fillRect(by, 2 * by, whole - by, high - by);
      dim(ink, -RIM - 24, -RIM - 24, whole + 2 * RIM + 48, high + 2 * RIM + FOOT + 48);
      ink.globalAlpha = 1;
    });

    const done = [...sheets].map(([n, { todo }]) => `${n}:${todo.length}`).join(), over = large && clear01((now - large.since) / (calm ? 0.01 : 0.22));
    if (large && !large.sheet) large.sheet = portrait(large.who, large.page);
    panes.leaves.show(x, top, [reach, rise, wide + 12, high + rise], `${at.key} ${pos.toFixed(4)} ${done} ${large?.who} ${over?.toFixed(2)} ${night}`, (ink) => {
      const lay = (n, from) => { const canvas = sheets.get(n)?.canvas; if (canvas) ink.drawImage(canvas, from, 0, wide, high); else if (n < LEAVES) { ink.fillStyle = paper(); ink.fillRect(from, 0, wide, high); } };
      ink.globalAlpha = vacuum.amplitude;
      if (open > 1) { lay(2 * page, -wide); lay(2 * page + (p ? 3 : 1), 0); } else lay(page + (p ? 1 : 0), 0);
      if (p) {
        shade(ink, p);
        ink.globalAlpha = vacuum.amplitude * (open > 1 ? 1 : 1 - swell((p - 0.72) / 0.28)); // it goes where you do not see it
        bend(ink, sheets.get(open > 1 ? 2 * page + 1 : page)?.canvas, open > 1 ? sheets.get(2 * page + 2)?.canvas : null, p);
      } else if (large) {
        ink.globalAlpha = vacuum.amplitude * over;
        ink.drawImage(large.sheet.canvas, open > 1 && large.page % 2 === 0 ? -wide : 0, 0, wide, high);
      }
      ink.globalAlpha = 1;
      dim(ink, -reach, -rise, reach + wide + 12, high + 2 * rise);
    });

    // what moves on a page that lies there: somebody alone, or how all of it is drawn
    const still = p === 0 && pos === goal, first = still && !large && page === 0 && sheets.get(0)?.play;
    if (still && large) {
      const { play: { x: px, y: py, size } } = large.sheet, from = open > 1 && large.page % 2 === 0 ? -wide : 0, much = large.much ?? grown(), waves = WHOLE ** (much * pouch.notes[large.who][0]), heard = tune(large.who);
      const beat = heard && now - large.since < heard.song.lasts ? (now - large.since) / heard.song.lasts : null, half = size / 2 + 6, text = `${Math.max(1, Math.round(waves))} of ${WHOLE} waves`;
      panes.play.show(x + from + px, top + py, [half, half, half, half + 3.4 * at.text], `${large.who} ${waves.toFixed(waves > 20 ? 0 : 1)} ${beat?.toFixed(3)} ${over.toFixed(1)} ${night}`, (ink) => {
        ink.globalAlpha = vacuum.amplitude * over;
        paint(ink, large.who, 0, 0, 0.94 * size, waves);
        if (beat !== null) { ink.beginPath(); const at = (beat - 0.5) * 0.94 * size; ink.moveTo(at, -0.3 * size); ink.lineTo(at, 0.3 * size); ink.strokeStyle = red(0.8); ink.lineWidth = 1.3; ink.stroke(); }
        write(ink, text, 0, size / 2 + 2.2 * at.text, at.text, { alpha: 0.65, ground: 0 });
        ink.globalAlpha = 1;
        dim(ink, -half, -half, 2 * half, 2 * half + 3.4 * at.text);
      });
    } else if (first) {
      const half = first.size / 2 + 14, who = [last, chain?.who, ...Object.keys(pouch.notes)].find((one) => one && NOTES[one] && !tune(one)) ?? 'gull', all = circles(who);
      panes.play.show(x + (open > 1 ? -wide : 0) + first.x, top + first.y, [half, half, half, half], `${who} ${Math.floor(30 * now)} ${night}`, (ink) => {
        ink.globalAlpha = vacuum.amplitude;
        draws(ink, all, first.size);
        ink.globalAlpha = 1;
        dim(ink, -half, -half, 2 * half, 2 * half);
      });
    } else panes.play.hide();

    // the wire goes round and round, and through the holes: half of each turn is before the paper
    if (covers(p)) panes.wire.hide();
    else panes.wire.show(x, top, [HOLE + 5, 6, HOLE + 5, high], `${at.key} ${night}`, (ink) => {
      ink.globalAlpha = vacuum.amplitude;
      for (const [wide, colour, by] of [[3.6, dark(0.8), 0.5], [2.4, steel(0.75), 0], [0.9, paper(), -0.5]]) {
        ink.beginPath();
        for (let y = TURNS; y < high - 6; y += TURNS) for (let n = 0; n <= 14; n++) { const a = TAU / 2 * n / 14; ink[n ? 'lineTo' : 'moveTo'](HOLE * Math.cos(a) + (open > 1 ? 0 : 1), y - 4.6 * Math.sin(a) - 2.2 * n / 14 + by); }
        ink.lineWidth = wide;
        ink.strokeStyle = colour;
        ink.stroke();
      }
      dim(ink, -HOLE - 5, -6, 2 * HOLE + 10, high + 6);
      ink.globalAlpha = 1;
    });

    // a string with a knot for every page; and the packet of waves on it is where you are
    const run = whole - 28, knot = (n) => 14 + run * n / at.last, mid = FOOT / 2;
    panes.string.show(x + left, top + high + RIM - 1, [0, 0, whole, FOOT], `${at.key} ${pos.toFixed(3)} ${Math.floor(24 * now)} ${fresh.size} ${night}`, (ink) => {
      ink.globalAlpha = vacuum.amplitude;
      ink.beginPath();
      for (let px = 0; px <= run; px += 1.5) { const off = px + 14 - knot(pos); ink.lineTo(px + 14, mid + 6.5 * Math.exp(-((off / 15) ** 2)) * Math.cos(TAU * off / 9.5 - 5 * now)); }
      ink.strokeStyle = paper(0.85);
      ink.lineWidth = 1.2;
      ink.stroke();
      for (let n = 0; n <= at.last; n++) {
        const some = (open > 1 ? [2 * n, 2 * n + 1] : [n]).some((one) => PAGES[one - 1]?.[1].some((who) => fresh.has(who))), away = Math.abs(n - pos) > 0.45;
        if (!away) continue;
        ink.beginPath();
        ink.arc(knot(n), mid, some ? 3.4 : 2.1, 0, TAU);
        ink.fillStyle = some ? pen([480, 0.98, 1.5])(1) : paper(0.85);
        ink.fill();
      }
      dim(ink, 0, 0, whole, FOOT);
      ink.globalAlpha = 1;
    });
    if (still && now > rests && there === 1) for (const n of open > 1 ? [2 * page, 2 * page + 1] : [page]) for (const who of PAGES[n - 1]?.[1] ?? []) fresh.delete(who);
  }

  const book = {
    canvases: ['little', 'cover', 'string', 'leaves', 'play', 'wire'].map((name) => panes[name].canvas),
    get open() { return wanted; },
    /** Whether it is before you, or on its way. */
    get busy() { return there > 0; },
    /** Whether it lies there, all of it painted and nothing turning. */
    get settled() { return wanted && there === 1 && pos === goal && !held && !missing() && (!large || (now - large.since > GROWS && Boolean(large.sheet))); },
    /** Whether there is room beside it for the sign that puts it away. */
    get aside() { const { x, wide } = place(); return innerWidth - x - wide - RIM > 64; },
    /** Which pages lie before you, whom you look at alone, and where everybody is, px. For whoever wants to know. */
    get shows() {
      const { x, y, wide, open, tall, high, left, last: end } = place(), n = Math.round(pos), pages = open > 1 ? [2 * n, 2 * n + 1] : [n];
      return { pages, end, large: large && { who: large.who, much: large.much ?? grown() }, box: [x + left, y, wide - left, high], knots: [x + left + 14, y + high + RIM - 1 + FOOT / 2, wide - left - 28],
        all: pages.flatMap((page) => rooms(page).map(({ who, x: px, y: py }) => ({ who, x: x + (open > 1 && page % 2 === 0 ? PAD - wide : GUTTER) + px, y: y + py + tall / 2, size: tall }))) };
    },

    toggle(walker) {
      you = walker ?? you;
      wanted = !wanted;
      hud.reads = wanted;
      hud.hush();
      cursor = null;
      alone();
      held = false;
      speed = 0;
      if (wanted) {
        place();
        shed();
        const newest = [...fresh].at(-1);
        if (pouch.opened && newest) jump(pageOf(newest));
        pouch.opened = 1;
        pos = goal;
        rests = now + 1.2;
      } else hud.point(null);
      sound()?.leaf(wanted);
      return wanted;
    },
    close() { if (wanted) book.toggle(); },

    /** A press at a place on the screen, −1..1 each way. */
    press({ x, y }) {
      const all = place(), [px, py] = cursor ?? [(x + 1) * innerWidth / 2, (1 - y) * innerHeight / 2], [dx, dy] = [px - all.x, py - all.y];
      held = false;
      tapped = true;               // that finger does not pull, however much it shakes
      if (dx < all.left - RIM - 5 || dx > all.wide + RIM + 5 || dy < -RIM - 5 || dy > all.high + RIM + FOOT + 5) { book.close(); return; }
      if (large) { alone(); sound()?.leaf('mark'); return; }
      if (dy > all.high) { goal = Math.min(all.last, Math.max(0, Math.round((dx - all.left - 14) / (all.wide - all.left - 28) * all.last))); return; }
      if (dx > all.wide - EDGE) { flip(1); return; }
      if (dx < all.left + EDGE) { flip(-1); return; }
      const one = book.shows.all.find((some) => Math.abs(some.x - px) < all.cell / 2 && py > some.y - some.size / 2 && py < some.y - some.size / 2 + all.cell * TALL);
      if (one && pouch.notes[one.who]) show(one.who);
    },

    /** `walks`: whether you want to go on. */
    step(walker, leaf, page, walks, dt) {
      you = walker;
      now += dt;
      corner(dt);
      if (wanted && walks) book.close();
      if (wanted) { place(); handle(tapped ? null : leaf, page, dt); settle(dt); }
      tapped = false;
      there = clear01(there + (wanted ? dt / COMES : -dt / GOES));
      if (!there) {
        shed();
        for (const [name, pane] of Object.entries(panes)) if (name !== 'little') pane.hide();
        return;
      }
      place();
      work();
      display();
    },
  };
  return book;
}
