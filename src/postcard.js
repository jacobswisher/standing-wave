import { pouch } from './buried.js';
import { trace, width, wrap } from './letters.js';
import { css, film } from './light.js';
import { makePane } from './panes.js';
import { TAU, vacuum } from './psi.js';
import { shake } from './shake.js';
import { calm } from './walker.js';

// Postcards. What you see becomes a picture, larger and finer than on your screen, and that gets a white rim, a line about
// what is on it, a stamp and a postmark. You can keep it as a file. All of it is drawn by waves: the picture by those of the
// world, the letters by their own, and the stamp shows two of them that meet.

const LONG = 1800, SHORT = 1200;   // px, how large a card is
const RIM = 56, FOOT = 176;        // px, how wide its white rim is; and below the picture
const PAPER = [320, 0.1, 3.05], INK = [592, 0.92, 0.1]; // path difference, strength, brightness
const STAMP = [176, 214], TEETH = [10, 12], DEEP = 5; // px: how large; how many holes along its sides; and how deep these are
const MARK = 80;                   // px, half as wide is the postmark
const MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
const QUALITY = 0.92;
const ROOM = [0.8, 0.64], HIGH = 0.43; // how much of the window it may take up; and how far down its middle is
const COMES = 0.75, GOES = 0.55;   // s
const PATIENCE = 2.6;              // s: whoever goes on walking for longer has seen it

const [paper, inked] = [PAPER, INK].map(([nm, v, bright]) => (share = 1, alpha = 1) => css(film(nm, v).map((c) => c * bright * share), alpha));
const swell = (s) => Math.sin(TAU / 4 * Math.min(1, Math.max(0, s))) ** 2;
const lies = (w, h) => w >= h;

/** How large the picture on a card is for a window of that size, px. */
const pictureFor = (w, h) => [(lies(w, h) ? LONG : SHORT) - 2 * RIM, (lies(w, h) ? SHORT : LONG) - RIM - FOOT];

/** Writes a line, from x on or up to it, along the straight or around a circle: `bend` is its radius. */
function write(ink, text, x, y, size, { bend = 0, alpha = 0.92, thick = 0.105 } = {}) {
  ink.beginPath();
  if (!bend) trace(ink, text, x, y, size);
  else {
    let along = -width(text) * size / 2;
    for (const letter of text) {
      const wide = width(letter) * size;
      ink.save();
      ink.translate(x, y);
      ink.rotate((along + wide / 2) / bend);
      trace(ink, letter, -wide / 2, -bend, size);
      ink.restore();
      along += width(`${letter}n`) * size - width('n') * size;
    }
  }
  ink.lineWidth = size * thick;
  ink.strokeStyle = inked(1, alpha);
  ink.stroke();
}

/** A stamp. Its rim is as wavy as where one has been torn off along a row of holes; on it a sun over the sea: one wave that spreads, and one that runs. */
function stamp(ink, x, y) {
  const [w, h] = STAMP, [across, down] = TEETH;
  ink.save();
  ink.translate(x, y);
  ink.beginPath();
  const side = (from, [ox, oy], [dx, dy], size, holes) => { // clockwise, so that what lies inside is on the right
    for (let i = 0; i < holes * 8; i++) {
      const s = i / (holes * 8), deep = DEEP * Math.abs(Math.sin(Math.PI * holes * s));
      ink[from + i ? 'lineTo' : 'moveTo'](ox + dx * size * s - dy * deep, oy + dy * size * s + dx * deep);
    }
  };
  side(0, [0, 0], [1, 0], w, across);
  side(1, [w, 0], [0, 1], h, down);
  side(1, [w, h], [-1, 0], w, across);
  side(1, [0, h], [0, -1], h, down);
  ink.closePath();
  ink.shadowColor = inked(0.5, 0.5);
  ink.shadowBlur = 9;
  ink.fillStyle = paper(1.03);
  ink.fill();
  ink.shadowBlur = 0;

  const rim = 17, [wide, high] = [w - 2 * rim, h - 2 * rim - 26], tile = document.createElement('canvas');
  Object.assign(tile, { width: wide, height: high });
  const pen = tile.getContext('2d'), image = pen.createImageData(wide, high), sea = 0.62 * high, sun = [0.5 * wide, 0.44 * high];
  const inks = Array.from({ length: 256 }, (_, n) => film(285 + 1.35 * n, 0.94).map((c) => 255 * Math.min(1, c) ** (1 / 2.2)));
  for (let j = 0; j < high; j++) for (let i = 0; i < wide; i++) {
    const far = Math.hypot(i - sun[0], j - sun[1]), under = j - sea;
    const ring = 0.5 + 0.5 * Math.cos(Math.max(0, far - 15) * TAU / (11 + 0.05 * far)), glow = Math.exp(-((far / 62) ** 2));
    const swells = 0.5 + 0.5 * Math.cos(TAU * under / (5 + 0.13 * under) + 1.6 * Math.cos(i * TAU / 61 + 0.05 * under) + 0.5 * Math.cos(i * TAU / 23));
    const glint = Math.exp(-(((i - sun[0]) / (9 + 0.45 * under)) ** 2));
    const n = under > 0 ? 214 + 38 * swells - 185 * glint * swells : far < 15 ? 58 : 6 + 108 * (0.25 + 0.75 * ring) * (0.35 + 0.65 * glow) + 34 * j / sea;
    const at = 4 * (i + wide * j), rgb = inks[Math.max(0, Math.min(255, Math.round(n)))];
    image.data.set([...rgb, 255], at);
  }
  pen.putImageData(image, 0, 0);
  ink.drawImage(tile, rim, rim);
  write(ink, '1 h', rim + 1, h - rim, 16, { thick: 0.13 });
  ink.restore();
}

/** What the post stamps over it: who, when, and waves. */
function postmark(ink, x, y, now, turned) {
  const r = MARK;
  ink.save();
  ink.translate(x, y);
  ink.rotate(turned);
  ink.lineCap = 'round';
  for (const [radius, thick] of [[r, 4], [r - 25, 2.4]]) {
    ink.beginPath();
    ink.arc(0, 0, radius, 0, TAU);
    ink.lineWidth = thick;
    ink.strokeStyle = inked(1, 0.78);
    ink.stroke();
  }
  write(ink, 'standing wave', 0, 0, 11.5, { bend: r - 18, alpha: 0.8, thick: 0.13 });
  const [day, year] = [`${now.getDate()} ${MONTHS[now.getMonth()]}`, String(now.getFullYear())];
  for (const [text, y] of [[day, -2], [year, 26]]) write(ink, text, -width(text) * 13 / 2, y, 13, { alpha: 0.82, thick: 0.14 });
  ink.beginPath();
  for (let n = 0; n < 4; n++) for (let i = 0; i <= 90; i++) {
    const along = r + 8 + 3.1 * i;
    ink[i ? 'lineTo' : 'moveTo'](along, 28 * (n - 1.5) + 8 * Math.cos(TAU * along / 74 + 0.4));
  }
  ink.lineWidth = 3.6;
  ink.strokeStyle = inked(1, 0.7);
  ink.stroke();
  ink.restore();
}

/** Makes a card of a picture, which has the size that `pictureFor` wants. `line` and `more`: what it says. */
function compose(picture, { line, more }, now) {
  const [w, h] = [picture.width + 2 * RIM, picture.height + RIM + FOOT], card = document.createElement('canvas');
  Object.assign(card, { width: w, height: h });
  const ink = card.getContext('2d', { willReadFrequently: true }); // not on the graphics card, from where it would have to be fetched as soon as it is to be a file
  ink.lineCap = ink.lineJoin = 'round';
  ink.fillStyle = paper();
  ink.fillRect(0, 0, w, h);
  ink.fillStyle = css([0, 0, 0]); // needles of a tree let something through, but not the paper
  ink.fillRect(RIM, RIM, picture.width, picture.height);
  ink.drawImage(picture, RIM, RIM);
  ink.lineWidth = 1.5;
  ink.strokeStyle = inked(1, 0.35);
  ink.strokeRect(RIM, RIM, picture.width, picture.height);

  const [wide, high] = STAMP, x = w - RIM - wide + 14, y = h - high - 40, own = now.getTime() / 1000 % 1000;
  stamp(ink, x, y);
  postmark(ink, x - MARK - 10, h - FOOT / 2, now, -0.27 + 0.05 * Math.cos(7 * own));

  const room = x - 2 * MARK - 10 - 30 - RIM, foot = h - FOOT, size = Math.min(33, room / width(line)), lines = wrap(more, room / 17);
  const small = Math.min(17, ...lines.map((one) => room / width(one))), high_ = size * 1.64 + 34 + lines.length * small * 2.1;
  let down = foot + (FOOT - high_) / 2 + size * 1.5;
  write(ink, line, RIM + 4, down, size);
  down += 34 + small * 1.1;
  for (const one of lines) { write(ink, one, RIM + 4, down, small, { alpha: 0.75 }); down += small * 2.1; }
  return card;
}

const wait = (seconds) => new Promise((done) => setTimeout(done, 1000 * seconds));

/** A card as a file. At once: whoever may save or send one has to do so soon after a tap. */
function filed(sheet) {
  const [, data] = sheet.toDataURL('image/jpeg', QUALITY).split(',');
  return new File([Uint8Array.from(atob(data), (letter) => letter.charCodeAt(0))], `${document.title}.jpg`, { type: 'image/jpeg' });
}

export function makePostcards(hud, sound) {
  const pane = makePane();
  let card = null, now = 0;
  // Inside of claude.ai, pages may not save anything by themselves: they ask it to.
  let store = null;
  const asked = Promise.resolve(window.claude?.use?.('downloads')).then((one) => { store = one ?? null; }, () => {});

  /** Hands the file to whatever keeps files here. Tells what became of it: 'saved', 'on its way', '' if you do not want to after all, or null if there is no way. */
  async function give(file) {
    if (window.claude?.use) {
      await Promise.race([asked, wait(4)]);
      if (!store) return null;
      document.exitPointerLock?.(); // you are asked, and have to be able to answer
      try {
        await store.save({ filename: file.name, data: file });
        return 'saved';
      } catch ({ code }) { return code === 'declined' || code === 'rate_limited' ? '' : null; }
    }
    if (hud.touch && navigator.canShare?.({ files: [file] })) { // to somebody, or among your pictures
      try {
        await navigator.share({ files: [file] });
        return 'on its way';
      } catch ({ name }) { if (name === 'AbortError') return ''; }
    }
    const link = document.createElement('a'), url = URL.createObjectURL(file);
    Object.assign(link, { href: url, download: file.name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return 'saved';
  }

  /** Where the middle of the card is on the screen, and how large it is, px. `first`: how many times that at first, when what is on it still lies right over what you see, and by how much it is lower then. */
  function place() {
    const { width, height } = card.sheet, scale = Math.min(ROOM[0] * innerWidth / width, ROOM[1] * innerHeight / height), y = HIGH * innerHeight;
    const large = Math.min(innerWidth / (width - 2 * RIM), innerHeight / (height - RIM - FOOT));
    return { x: innerWidth / 2, y, w: Math.round(scale * width), h: Math.round(scale * height), first: [large / scale, innerHeight / 2 + (FOOT - RIM) / 2 * large - y] };
  }
  const below = () => { const { y, h } = place(); return (y + h / 2 + 46) / innerHeight; };
  const say = (text, seconds) => hud.say([{ text, y: below(), size: 10 }], seconds);

  async function keep() {
    const mine = card;
    if (mine.asks) return;
    mine.asks = true;
    const went = await give(filed(mine.sheet));
    mine.asks = false;
    if (went) pouch.cards++;
    if (card !== mine || mine.goes || went === '') return;
    if (went) {
      leave('up');
      say(went, 3);
      sound()?.card('post');
    } else say("in here it can't be saved    but you can take a screenshot");
  }
  function leave(way) {
    if (!card || card.goes) return;
    card.goes = way;
    card.since = 0;
  }

  const cards = {
    canvas: pane.canvas,           // on which you see one
    /** The size of the picture wanted, px. */
    get size() { return pictureFor(innerWidth, innerHeight); },
    /** Whether there is one before you. */
    get shown() { return Boolean(card && !card.goes); },

    /** Makes one of a picture, and of what there is to say about it: { line, more }. */
    take(picture, words) {
      card = { sheet: compose(picture, words, new Date()), since: 0, age: 0, goes: null, ready: false, asks: false, told: false, own: now };
      hud.hush();
      sound()?.card('taken');
      shake(12, 2, 60);
    },

    /** A press at a place on the screen, −1..1 each way. Tells whether it was for a card: on it to keep it, beside it to put it away. */
    press({ x, y }) {
      if (!cards.shown) return false;
      const at = place(), [px, py] = [(x + 1) * innerWidth / 2, (1 - y) * innerHeight / 2];
      if (Math.abs(px - at.x) < at.w / 2 + 14 && Math.abs(py - at.y) < at.h / 2 + 14) keep();
      else cards.drop();
      return true;
    },

    /** Lets it go. */
    drop() {
      if (!cards.shown) return;
      leave('down');
      hud.hush();
    },

    /** `moves`: whether you walk. */
    step(moves, dt) {
      now += dt;
      if (!card) return;
      card.since += dt;
      card.age += dt;
      card.ready ||= !moves;
      if (!card.told && !card.goes && card.age > 0.8 * COMES) {
        card.told = true;
        say(hud.touch ? 'tap it to keep it    or just walk on' : 'click to keep it    or just walk on');
      }
      if (moves && !card.asks && (card.ready || card.age > PATIENCE)) cards.drop();
      const { goes, since } = card, s = goes ? swell(since / GOES) : 1 - swell(since / COMES), { x, y, w, h, first: [large, low] } = place();
      if (goes && since > GOES) {
        card = null;
        pane.hide();
        pane.canvas.width = 1;     // it takes up more than all the others together
        return;
      }
      // your whole view shrinks until it is a card; and it falls out of your hand, or goes up and away
      const turned = calm ? 0 : 0.02 * Math.cos(1.1 * card.age) * (1 - s) + (goes === 'down' ? 0.35 * s : goes ? -0.12 * s : 0);
      const [dx, dy, size] = calm ? [0, 0, 1] : goes === 'down' ? [0, s * (innerHeight - y + 0.7 * h), 1] : goes ? [s * (innerWidth / 2 - 30), -s * (y + 0.1 * h), 1 - 0.85 * s] : [0, s * low, 1 + (large - 1) * s];
      const edge = 26, half = [w / 2 + edge, h / 2 + edge];
      pane.show(x + dx, y + dy, [...half, ...half].map(Math.ceil), `${card.own}`, (ink, dpr) => {
        ink.globalAlpha = vacuum.amplitude;
        ink.shadowColor = css(film(545, 0.8).map((c) => c * 0.05), 0.7);
        ink.shadowBlur = 16 * dpr;
        ink.imageSmoothingQuality = 'high';
        ink.drawImage(card.sheet, -w / 2, -h / 2, w, h);
        ink.globalAlpha = 1;
        ink.shadowBlur = 0;
      }, `rotate(${turned.toFixed(4)}rad) scale(${size.toFixed(4)})`);
      pane.canvas.style.opacity = calm || goes === 'up' ? (goes ? 1 - s : 1 - 0.9 * s).toFixed(3) : 1;
    },
  };
  return cards;
}
