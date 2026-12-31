import { Camera, DataTexture, LinearFilter, Mesh, RedFormat, Scene, ShaderMaterial, UnsignedByteType, WebGLRenderTarget } from 'three';
import { pouch } from './buried.js';
import { everywhere } from './floor.js';
import { hours } from './hours.js';
import { count, heart, isCounted, look, NAMES, share, SHEET } from './known.js';
import { LANDS, sharesGLSL } from './isle.js';
import { later } from './later.js';
import { ledgeOf } from './ledges.js';
import { trace, width, wrap } from './letters.js';
import { css, film, lightGLSL } from './light.js';
import { MARKS, markOf } from './marks.js';
import { stand } from './metal.js';
import { makePane, needle } from './panes.js';
import { PLACES, placeOf } from './places.js';
import { psiGLSL, TAU, vacuum } from './psi.js';
import { calm } from './walker.js';
import { waysGLSL } from './ways.js';
import { land, shared } from './world.js';

// The map. It is drawn from the same waves as the island itself: how high they stand becomes lines, one for every few metres, and
// which land it is becomes a wash of colour. It shows no more than you have seen; the rest is paper, with nothing on it but the coast,
// which somebody has drawn before you. Fingers move it, and make it larger; and whatever you tap is where the needle on
// your screen points from then on.

const SIZE = [SHEET.rows * SHEET.cell, SHEET.columns * SHEET.cell], MIDDLE = [SHEET.south + SIZE[0] / 2, SHEET.west + SIZE[1] / 2]; // m, from south to north, and from west to east
const CLEAR = 14;                     // px that are left free between you and the name of a land
const RIM = 13, FOOT = 24, AWAY = 8;  // px: the paper around the map, and more of it below; and how far that keeps from the rim of the window
const MOST = 7;                    // so many times larger than when all of it is to be seen
const COMES = 0.5, GOES = 0.32;    // s
const REACH = 22;                  // px, from the middle of a sign: so far off it is still meant
const THERE = 14;                  // m, from where you wanted to go: you are there

// Path difference, strength, brightness
const PAPER = [332, 0.18, 2.615], INK = [592, 0.24, 0.13], RED = [480, 0.98, 0.879], FLAME = [425, 0.95, 1.1];
const WASHES = {
  black: [528, 0.08, 1.392], shore: [340, 0.82, 1.074], dunes: [932, 0.36, 1.895], heath: [524, 0.24, 2.539], wood: [812, 0.28, 1.053], salt: [224, 0.1, 2.842],
  marsh: [880, 0.22, 1.564], meadow: [848, 0.24, 1.941], shallows: [812, 0.1, 2.69],
};
const SEA = [712, 0.16, 2.087], DEEP = [692, 0.22, 1.521], PATH = [440, 0.54, 0.45];
const SIGNS = { black: [592, 0.24, 0.11], shore: [440, 0.54, 0.62], dunes: [440, 0.6, 0.55], heath: [528, 0.44, 0.62], wood: [796, 0.74, 0.12], salt: [692, 0.22, 0.8], marsh: [880, 0.42, 0.22], meadow: [820, 0.6, 0.3], shallows: [692, 0.4, 0.7] };
const inks = ([nm, v, bright]) => film(nm, v).map((c) => c * bright), vec = (colour) => `vec3(${inks(colour).map((c) => c.toFixed(5)).join(', ')})`;
const [paper, inked, red, flame] = [PAPER, INK, RED, FLAME].map((colour) => (alpha = 1) => css(inks(colour), alpha));
const swell = (s) => Math.sin(TAU / 4 * Math.min(1, Math.max(0, s))) ** 2;

const fragment = /* glsl */ `
${psiGLSL}${lightGLSL}${land.glsl}${sharesGLSL}${waysGLSL}
uniform vec4 uSheet;               // the middle of what is to be drawn, m; and how far it reaches from there to the north, and to the east
uniform vec3 uFine;                // how much of it a pixel is, m; how much a dot of the screen is; and how far apart signs stand
uniform sampler2D uSeen;
varying vec2 vAt;
// How much of a pixel is covered by a line of such a width, if it is so far off; all in pixels.
float line(float off, float wide) { return clamp(wide + .5 - abs(off), 0., 1.); }
// The same for a stroke from a to b, all in dots.
float stroke(vec2 q, vec2 a, vec2 b, float wide) { vec2 way = b - a; return clamp((wide - length(q - a - way * clamp(dot(q - a, way) / dot(way, way), 0., 1.))) * uFine.y / uFine.x + .5, 0., 1.); }
float dots(vec2 q, float wide) { return stroke(q, vec2(-.01, 0.), vec2(.01, 0.), wide); }
// Waves that have nothing to do with the land: the fibres of the paper, and how paint dries on it.
float grain(vec2 q) { return .25 * (psi(1., 1.93 * q.x + .7 * q.y).x + psi(1., 1.31 * q.y - 1.1 * q.x + 1.).x + psi(1., .77 * q.x - 1.67 * q.y + 2.).x + psi(1., 2.3 * q.y + .4 * q.x + 4.).x); }
float seen(vec2 at) {
  vec2 q = (at - vec2(${SHEET.south.toFixed(1)}, ${SHEET.west.toFixed(1)})).yx / vec2(${SIZE[1].toFixed(1)}, ${SIZE[0].toFixed(1)}), by = .45 / vec2(${SHEET.columns.toFixed(1)}, ${SHEET.rows.toFixed(1)});
  float sum = .25 * (texture2D(uSeen, q + by).r + texture2D(uSeen, q - by).r + texture2D(uSeen, q + by * vec2(1., -1.)).r + texture2D(uSeen, q - by * vec2(1., -1.)).r);
  return sum + .055 * (psi(1., dot(at, vec2(.071, .043))).x + psi(1., dot(at, vec2(-.052, .093)) + 1.).x + psi(1., dot(at, vec2(.131, -.088)) + 2.).x + psi(1., dot(at, vec2(.19, .16)) + 4.).x);
}
void main() {
  float gap = uFine.x, dot_ = uFine.y;
  vec2 at = uSheet.xy + vAt * uSheet.zw, p = at - uPlace, dx = vec2(0., gap), dy = vec2(gap, 0.);
  vec4 h = land(p, dx, dy);
  vec3 west, middle, east;
  shares(lie, beached, west, middle, east);
  float steep = length(h.yz), deep = max(0., rests(lie, beached).x) - h.x - .15 * smoothstep(.2, .6, middle.z), known = seen(at), there = smoothstep(.43, .57, known);
  float rough = grain(at.yx / dot_);

  // washes, one for each land; darker where the ground faces away from a light in the north west; and what is wet
  vec3 wash = west.x * ${vec(WASHES.black)} + west.y * ${vec(WASHES.shore)} + west.z * ${vec(WASHES.dunes)}
    + middle.x * ${vec(WASHES.heath)} + middle.y * ${vec(WASHES.wood)} + middle.z * ${vec(WASHES.salt)}
    + east.x * ${vec(WASHES.marsh)} + east.y * ${vec(WASHES.meadow)} + east.z * ${vec(WASHES.shallows)};
  wash *= clamp(1. + 1.5 * dot(h.yz, vec2(-.707, .707)), .66, 1.12);
  float wet = clamp(.5 + deep / (max(steep, .01) * gap), 0., 1.);
  wash = mix(wash, mix(${vec(SEA)}, ${vec(DEEP)}, 1. - exp(-.3 * max(0., deep))), wet);
  wash *= 1. + .035 * rough + .03 * (psi(1., dot(at, vec2(.011, .017))).x + psi(1., dot(at, vec2(-.023, .009)) + 2.).x);
  wash *= 1. - .16 * exp(-pow((known - .5) / .06, 2.));   // paint gathers along the rim of what is wet with it
  vec3 sheet = mix(${vec(PAPER)} * (1. + .02 * rough), wash, there);

  // what grows there, or what the ground is made of: a sign for it in every cell of a lattice that waves have shaken
  vec2 cell = at.yx / uFine.z;
  cell.x += .5 * mod(floor(cell.y), 2.);
  vec2 id = floor(cell), q = (cell - id - .5 - .2 * vec2(psi(1., 12.99 * id.x + 78.2 * id.y).x, psi(1., 39.3 * id.x + 11.1 * id.y).x)) * uFine.z / dot_;
  float dry = there * (1. - wet);
  float crown = clamp(min(4. - q.y - 2.7 * abs(q.x), q.y + 2.2) * dot_ / gap + .5, 0., 1.);
  float reeds = max(max(stroke(q, vec2(0., -2.), vec2(0., 2.8), .3), stroke(q, vec2(-.9, -2.), vec2(-2.4, 1.5), .3)), max(stroke(q, vec2(.9, -2.), vec2(2.4, 1.5), .3), stroke(q, vec2(-3.2, -2.3), vec2(3.2, -2.3), .3)));
  float grass = max(stroke(q, vec2(0., -1.4), vec2(-1.3, 1.5), .28), stroke(q, vec2(0., -1.4), vec2(1.3, 1.7), .28)), heather = max(dots(q - vec2(0., .9), .75), max(dots(q - vec2(-1.7, -.6), .75), dots(q - vec2(1.7, -.6), .75)));
  float ripple = clamp((.34 - abs(q.y - .7 * psi(1., 1.5 * q.x).x)) * dot_ / gap + .5, 0., 1.) * step(abs(q.x), 4.2), ring = clamp((.3 - abs(length(q) - 1.7)) * dot_ / gap + .5, 0., 1.), one = dots(q, .55);
  sheet = mix(sheet, ${vec(SIGNS.wood)}, .82 * dry * smoothstep(.55, .7, middle.y) * max(crown * mix(.6, 1., smoothstep(-.5, .5, q.x)), stroke(q, vec2(0., -3.6), vec2(0., -2.), .35)));
  sheet = mix(sheet, ${vec(SIGNS.marsh)}, .75 * dry * smoothstep(.55, .7, east.x) * reeds);
  sheet = mix(sheet, ${vec(SIGNS.meadow)}, .6 * dry * smoothstep(.55, .7, east.y) * grass);
  sheet = mix(sheet, ${vec(SIGNS.heath)}, .7 * dry * smoothstep(.55, .7, middle.x) * heather);
  sheet = mix(sheet, ${vec(SIGNS.salt)}, .7 * dry * smoothstep(.55, .7, middle.z) * ring);
  sheet = mix(sheet, ${vec(SIGNS.shallows)}, .7 * dry * smoothstep(.55, .7, east.z) * ripple);
  sheet = mix(sheet, ${vec(SIGNS.dunes)}, .8 * dry * smoothstep(.55, .7, west.z) * one);
  sheet = mix(sheet, ${vec(SIGNS.shore)}, .6 * dry * smoothstep(.55, .7, west.y) * one);
  sheet = mix(sheet, ${vec(SIGNS.black)}, .7 * dry * smoothstep(.55, .7, west.x) * one);

  // paths; a line for every few metres that the land rises; and others along the coast, that get fainter with the depth
  float bold = dot_ / gap, firm = smoothstep(.45, .6, middle.x + middle.y + east.y);
  sheet = mix(sheet, ${vec(PATH)}, .8 * dry * firm * line(offWay(p, dx, dy) / gap, .55 * bold));
  float rise = gap < 1.6 ? 2. : 4., lines = steep / rise * gap, n = h.x / rise;
  sheet = mix(sheet, ${vec(PATH)}, .5 * dry * step(.5, n) * smoothstep(.36, .14, lines / bold) * line((fract(n + .5) - .5) / max(lines, 1e-4), .28 * bold));
  float run = 2.6 * sqrt(max(deep, 0.)), runs = 1.3 / sqrt(max(deep, .02)) * steep * gap;
  sheet = mix(sheet, ${vec(DEEP)} * .55, there * wet * step(.5, run) * exp(-.55 * deep) * smoothstep(.36, .14, runs / bold) * line((fract(run + .5) - .5) / max(runs, 1e-4), .25 * bold));
  float coast = line(deep / (max(steep, .004) * gap), .42 * bold);
  sheet = mix(sheet, ${vec(INK)}, coast * mix(.3 * step(deep + h.x, .01), .85, there));

  // a line for every kilometre
  vec2 off = (fract(at / 1000. + .5) - .5) * 1000. / gap;
  sheet = mix(sheet, ${vec(SEA)} * .6, .22 * max(line(off.x, .3 * bold), line(off.y, .3 * bold)));
  gl_FragColor = vec4(uPsi * uPsi * pow(clamp(sheet, 0., 1.), vec3(1. / 2.2)), 1.);
}`;

/** From where each of the places looks most like itself: how far round, and from how far above, degrees; and how high its sign is, of the usual. */
const SEEN = { wreck: [0, 8, 1.1], jetty: [35, 24, 0.7], boat: [25, 24, 0.62], fire: [0, 20, 0.55], buoy: [0, 5, 0.9], lighthouse: [20, 4, 1.45], organ: [15, 10, 0.85], bones: [12, 16, 0.75], stones: [20, 24, 0.85], mill: [68, 6, 1.4],
  den: [30, 10, 0.75], heaps: [0, 12, 0.6], columns: [160, 14, 0.8], door: [24, 6, 1], refuge: [12, 8, 1.05] };
const PIXELS = 120;                // of the longer side of such a sign, before it is made smaller
const MOVING = { mill: ['sails', 2.36, 8.06, 0.104 - TAU / 4], door: ['leaf', -0.43, 0, 0] };

/** Draws a place as small as it is on the map: its true shape, each piece of its surface as bright as the light makes it that falls on it from the left. */
function* engrave(kind) {
  const [round, above] = SEEN[kind].map((v) => v * TAU / 360), all = [], [c, s, ce, se] = [Math.cos(round), Math.sin(round), Math.cos(above), Math.sin(above)];
  const parts = [[kind, 0, 0, 0]].concat(MOVING[kind] ? [MOVING[kind]] : []);
  for (const [name, px, py, turn] of parts) {
    const { attributes: { position }, index } = yield* stand(name, true), tc = Math.cos(turn), ts = Math.sin(turn);
    const at = (n) => {
      let [x, y, z] = [position.getX(n), position.getY(n), position.getZ(n)];
      if (turn) [x, y] = [x * tc - y * ts, x * ts + y * tc]; // the sails, as they stand in the wind
      x += px; y += py;
      const u = x * c + z * s, d = z * c - x * s;
      return [u, y * ce - d * se, y * se + d * ce];
    };
    const points = Array.from({ length: position.count }, (_, n) => at(n));
    yield;
    for (let n = 0; n < index.count; n += 3) {
      const [a, b, e] = [0, 1, 2].map((k) => points[index.getX(n + k)]);
      const [ux, uy, uz, vx, vy, vz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2], e[0] - a[0], e[1] - a[1], e[2] - a[2]];
      const normal = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], size = Math.hypot(...normal);
      if (size > 1e-6 && Math.max(a[1], b[1], e[1]) > -0.05) all.push([a, b, e, (a[2] + b[2] + e[2]) / 3, Math.abs(-0.55 * normal[0] + 0.7 * normal[1] + 0.45 * normal[2]) / size]);
    }
    yield;
  }
  all.sort((a, b) => a[3] - b[3]);
  yield;
  const xs = all.flatMap(([a, b, e]) => [a[0], b[0], e[0]]), ys = all.flatMap(([a, b, e]) => [Math.max(-0.05, a[1]), Math.max(-0.05, b[1]), Math.max(-0.05, e[1])]);
  const ends = (list) => list.reduce(([low, high], v) => [Math.min(low, v), Math.max(high, v)], [Infinity, -Infinity]), [left, right] = ends(xs), [low, high] = ends(ys);
  const tile = document.createElement('canvas'), by = PIXELS / Math.max(right - left, high - low);
  Object.assign(tile, { width: Math.ceil((right - left) * by) + 4, height: Math.ceil((high - low) * by) + 4 });
  const ink = tile.getContext('2d'), [dark, light] = [inks(INK), inks(PAPER)];
  ink.lineJoin = 'round';
  ink.lineWidth = 1.2;
  for (const [n, [a, b, e, , bright]] of all.entries()) {
    ink.beginPath();
    for (const [x, y] of [a, b, e]) ink.lineTo((x - left) * by + 2, (high - Math.max(low, y)) * by + 2);
    ink.closePath();
    const tone = 0.04 + 0.5 * bright ** 2.4;
    ink.fillStyle = ink.strokeStyle = css(dark.map((v, k) => v + (light[k] - v) * tone));
    ink.fill();
    ink.stroke();
    if (n % 400 === 399) yield;
  }
  return tile;
}

/** Where something is that you have been to, [x, z]; null if it is no longer there. */
function whereIs([key, kind, x, z]) {
  if (x !== undefined) return [x, z];
  const [i, j, n] = key.replace(/^[a-z]/, '').split(',').map(Number);
  const one = key[0] === 'm' ? markOf(i, j, n) : key[0] === 'l' ? ledgeOf(i, j) : placeOf(i, j);
  return one && (one.kind ?? kind) === kind ? [one.x, one.z] : null;
}
const WINDS = ['north', 'north east', 'east', 'south east', 'south', 'south west', 'west', 'north west'];
/** How far something is, and which way, in words. */
export function wayTo(dx, dz) {
  const far = Math.hypot(dx, dz), round = far < 300 ? 10 : 50;
  return `${Math.max(10, Math.round(far / round) * round)} m ${WINDS[Math.round(Math.atan2(dz, dx) / (TAU / 8) + 8) % 8]}`;
}

export function makeChart(hud, sound) {
  const pane = makePane(), mine = makePane();
  // what is drawn on the graphics card
  const seen = new DataTexture(new Uint8Array(SHEET.rows * SHEET.columns), SHEET.columns, SHEET.rows, RedFormat, UnsignedByteType);
  Object.assign(seen, { minFilter: LinearFilter, magFilter: LinearFilter, unpackAlignment: 1 });
  const material = new ShaderMaterial({
    uniforms: { ...shared, uSheet: { value: [0, 0, 1, 1] }, uFine: { value: [4, 8, 60] }, uSeen: { value: seen } }, depthTest: false, depthWrite: false,
    // its first row is the northernmost, as in any picture
    vertexShader: 'varying vec2 vAt; void main() { vAt = vec2(-position.y, position.x); gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: fragment,
  });
  const quad = new Mesh(everywhere(), material), stage = new Scene().add(quad), camera = new Camera(), kind = { depthBuffer: false }, target = new WebGLRenderTarget(4, 4, kind);
  quad.frustumCulled = false;

  let there = 0, wanted = false;   // how far it has come up, 0..1
  let view = { x: MIDDLE[0], z: MIDDLE[1], by: 1 }, picture = null, asked = false, stale = true, moved = -1, now = 0;
  let cursor = null, told = null, ready = false, pictures = 0;
  const tiles = {};                // the signs of the places, once they are drawn
  const spots = new Map();         // where those are that you know
  const blank = !pouch.seen.some(Boolean); // whoever comes with a pouch from before there was a map has been somewhere, too

  /** How large the map is in this window, px, where its middle is, and how many px a metre is. */
  function place() {
    const [w, h] = [innerWidth - 2 * (RIM + AWAY), innerHeight - 2 * (RIM + AWAY) - FOOT], high = Math.min(h, w * SIZE[0] / SIZE[1]), wide = high * SIZE[1] / SIZE[0];
    return { x: innerWidth / 2, y: (innerHeight - FOOT) / 2, w: Math.round(wide), h: Math.round(high), scale: view.by * high / SIZE[0] };
  }
  /** Where a place on the island is on the screen, px, and the other way round. */
  const onScreen = ({ x, y, scale }, wx, wz) => [x + (wz - view.z) * scale, y - (wx - view.x) * scale];
  const onIsland = ({ x, y, scale }, sx, sy) => [view.x - (sy - y) / scale, view.z + (sx - x) / scale];
  /** Keeps the map in its frame. */
  function hold() {
    view.by = Math.min(MOST, Math.max(1, view.by));
    const room = SIZE.map((size) => size / 2 * (1 - 1 / view.by));
    view.x = Math.min(MIDDLE[0] + room[0], Math.max(MIDDLE[0] - room[0], view.x));
    view.z = Math.min(MIDDLE[1] + room[1], Math.max(MIDDLE[1] - room[1], view.z));
  }
  /** Makes it larger, or smaller, about a place on the screen. */
  function zoom(by, sx, sy) {
    const before = onIsland(place(), sx, sy);
    view.by = Math.min(MOST, Math.max(1, view.by * by));
    const after = onIsland(place(), sx, sy);
    view.x += before[0] - after[0];
    view.z += before[1] - after[1];
    hold();
  }

  function* prepare() {
    yield* count();
    for (const one of pouch.places) {
      if (!spots.has(one[0])) spots.set(one[0], whereIs(one));
      const at = spots.get(one[0]);
      if (blank && at) { look(pouch.seen, ...at, 95); stale = true; }
      yield;
    }
    for (const kind of Object.keys(SEEN)) { tiles[kind] = yield* engrave(kind); pictures++; yield; }
  }

  const write = (ink, text, x, y, size, { colour = inked, alpha = 0.9 } = {}) => {
    ink.beginPath();
    trace(ink, text, x - width(text) * size / 2, y, size);
    ink.strokeStyle = paper(0.5 * alpha);
    for (const wide of [0.3 * size + 4, 0.2 * size + 2]) { ink.lineWidth = wide; ink.stroke(); }
    ink.strokeStyle = colour(alpha);
    ink.lineWidth = 0.75 + 0.045 * size;
    ink.stroke();
  };

  /** The places that you have been to, or have seen from above. */
  function known() {
    for (const one of pouch.places) if (!spots.has(one[0])) spots.set(one[0], whereIs(one));
    const from = [...pouch.marks].filter((key) => !pouch.places.some(([one]) => one === key)).map((key) => [key, markOf(...key.slice(1).split(',').map(Number))?.kind]); // seen from above
    for (const one of from) if (!spots.has(one[0])) spots.set(one[0], whereIs(one));
    return [...pouch.places, ...from].flatMap(([key, kind]) => { const at = spots.get(key); return at ? [{ key, kind, x: at[0], z: at[1] }] : []; });
  }
  const named = (kind) => (PLACES[kind] ?? MARKS[kind] ?? { words: ['rock pools'] }).words[0];

  /** What it says below. */
  function caption(you) {
    if (pouch.goal) {
      const [x, z, name] = pouch.goal, way = wayTo(x - you.x, z - you.z);
      return name ? `${name}, ${way}` : way;
    }
    const part = Math.floor(100 * share(pouch.seen)), { length } = pouch.places;
    return [isCounted() && part > 0 && `${part < 100 ? `${part} of 100 parts` : 'all of it'} seen`, length && `${length} place${length > 1 ? 's' : ''}`].filter(Boolean).join(', ');
  }

  /** The sheet, with whatever is written on it. */
  function draw(ink, dpr, { w, h, scale }, you) {
    const [left, top] = [-w / 2, -h / 2], wavy = (along, own) => 1.1 * Math.cos(0.071 * along + own) + 0.7 * Math.cos(0.173 * along + 2 * own);
    ink.globalAlpha = vacuum.amplitude;
    ink.shadowColor = css(film(545, 0.8).map((c) => c * 0.05), 0.7);
    ink.shadowBlur = 14 * dpr;
    ink.beginPath();               // the paper has been torn off a larger one
    const [x0, x1, y0, y1] = [left - RIM, -left + RIM, top - RIM, -top + RIM + FOOT];
    for (let x = x0; x < x1; x += 6) ink.lineTo(x, y0 + wavy(x, 1));
    for (let y = y0; y < y1; y += 6) ink.lineTo(x1 + wavy(y, 2), y);
    for (let x = x1; x > x0; x -= 6) ink.lineTo(x, y1 + wavy(x, 3));
    for (let y = y1; y > y0; y -= 6) ink.lineTo(x0 + wavy(y, 4), y);
    ink.closePath();
    ink.fillStyle = paper();
    ink.fill();
    ink.shadowBlur = 0;

    ink.save();
    ink.beginPath();
    ink.rect(left, top, w, h);
    ink.clip();
    if (picture) {                 // it may still be the one from before you moved it
      const { x, z, half: [high, wide], since } = picture;
      ink.globalAlpha = vacuum.amplitude * swell((now - since) / 0.4);
      ink.imageSmoothingQuality = 'high';
      if (picture.last) { const { x: lx, z: lz, half: [lh, lw], canvas } = picture.last; ink.save(); ink.globalAlpha = vacuum.amplitude; ink.drawImage(canvas, (lz - lw - view.z) * scale, -(lx + lh - view.x) * scale, 2 * lw * scale, 2 * lh * scale); ink.restore(); }
      ink.drawImage(picture.canvas, (z - wide - view.z) * scale, -(x + high - view.x) * scale, 2 * wide * scale, 2 * high * scale);
      ink.globalAlpha = vacuum.amplitude;
    }
    const at = (x, z) => [(z - view.z) * scale, -(x - view.x) * scale], often = Math.min(1.7, 0.75 + 0.25 * view.by), tall = 12.5 * Math.min(1.25, 0.55 + h / 1000) * often;
    for (const { kind, x, z } of known()) {
      const [px, py] = at(x, z), tile = tiles[kind];
      if (Math.abs(px) > w / 2 + 30 || Math.abs(py) > h / 2 + 30) continue;
      if (!tile) {                 // what is known from above only, or lives in pools: rings about a place, as on water
        for (const [r, much] of [[1.6, 0.9], [3.8, 0.6]]) { ink.beginPath(); ink.arc(px, py, r * often, 0, TAU); ink.lineWidth = 1; ink.strokeStyle = inked(much); ink.stroke(); }
        continue;
      }
      const high = tall * SEEN[kind][2], wide = high * tile.width / tile.height, by = Math.min(1, 1.9 * tall / wide);
      ink.shadowColor = paper(0.95);
      ink.shadowBlur = 2.5 * dpr;
      for (const _ of [0, 1]) ink.drawImage(tile, px - by * wide / 2, py - by * high * 0.8, by * wide, by * high);
      ink.shadowBlur = 0;
      if (kind === 'fire') {       // a flame, blue from the salt at its root
        ink.beginPath();
        for (let n = 0; n <= 24; n++) { const s = TAU * n / 24; ink.lineTo(px - 0.17 * tall * Math.sin(s) * Math.sin(s / 2) ** 2, py - 0.42 * tall - 0.36 * tall * Math.cos(s)); }
        ink.fillStyle = flame(0.95);
        ink.fill();
      }
    }
    const [mx, my] = at(you.x, you.z);
    if (isCounted()) for (const name of pouch.lands) {
      const [x, y] = at(...heart(name)), size = Math.max(5.4, Math.min(8, w / 64)) * Math.min(1.5, 0.8 + 0.2 * view.by), lines = wrap(NAMES[name], view.by < 2.5 ? 11 : 99);
      const half = Math.max(...lines.map((line) => width(line))) * size / 2, rise = 1.45 * size * (lines.length - 1), top = y - rise - 1.64 * size;
      const by = Math.abs(x - mx) < half + CLEAR && my > top - CLEAR && my < y + rise + 0.66 * size + CLEAR ? my + CLEAR - top : 0; // not over where you are, but below that
      lines.forEach((line, n) => write(ink, line, x, y + by + 2.9 * size * n - rise, size, { alpha: 0.95 }));
    }
    if (pouch.goal) {              // a pennant in the wind
      const [px, py] = at(...pouch.goal);
      ink.beginPath();
      ink.moveTo(px, py);
      ink.lineTo(px, py - 21);
      for (let n = 0; n <= 12; n++) ink.lineTo(px + 1.15 * n, py - 21 + 0.34 * n + 1.3 * Math.sin(n / 1.9));
      for (let n = 12; n >= 0; n--) ink.lineTo(px + 1.15 * n, py - 12.5 - 0.34 * n + 1.3 * Math.sin(n / 1.9));
      ink.lineWidth = 3.4;
      ink.strokeStyle = paper(0.8);
      ink.stroke();
      ink.fillStyle = red(0.95);
      ink.fill();
      ink.lineWidth = 1.3;
      ink.strokeStyle = inked(0.95);
      ink.stroke();
    }

    // how far it is from there to there, and where north is
    const bar = [100, 200, 500, 1000].filter((m) => m * scale < 0.34 * w).at(-1) ?? 100, y = -top - 9;
    ink.beginPath();
    for (const end of [0, bar * scale]) ink.lineTo(left + 10 + end, y);
    ink.strokeStyle = paper(0.7);
    ink.lineWidth = 6;
    ink.stroke();
    ink.beginPath();
    for (const [dx, dy] of [[0, -4], [0, 0], [bar * scale, 0], [bar * scale, -4]]) ink.lineTo(left + 10 + dx, y + dy);
    ink.strokeStyle = inked(0.9);
    ink.lineWidth = 1.2;
    ink.stroke();
    write(ink, bar < 1000 ? `${bar} m` : '1 km', left + 10 + bar * scale / 2, y - 7, 5.4);
    needle(ink, -left - 15, top + 24, 12, 0, inked);
    write(ink, 'n', -left - 15, top + 8.5, 5.4);
    ink.restore();

    // its frame: every kilometre of it is half dark, half light
    ink.lineWidth = 1;
    ink.strokeStyle = inked(0.9);
    for (const by of [0, 3.2]) ink.strokeRect(left - by, top - by, w + 2 * by, h + 2 * by);
    const [south, westward] = [view.x - h / 2 / scale, view.z - w / 2 / scale];
    ink.lineWidth = 3.2;
    ink.lineCap = 'butt';
    ink.beginPath();
    for (let n = Math.floor(south / 500); n * 500 < south + h / scale; n++) if (n % 2 === 0) for (const x of [left - 1.6, -left + 1.6]) {
      const [from, to] = [n * 500, n * 500 + 500].map((v) => -top - Math.min(h, Math.max(0, (v - south) * scale)));
      ink.moveTo(x, from);
      ink.lineTo(x, to);
    }
    for (let n = Math.floor(westward / 500); n * 500 < westward + w / scale; n++) if (n % 2 === 0) for (const y of [top - 1.6, -top + 1.6]) {
      const [from, to] = [n * 500, n * 500 + 500].map((v) => left + Math.min(w, Math.max(0, (v - westward) * scale)));
      ink.moveTo(from, y);
      ink.lineTo(to, y);
    }
    ink.stroke();
    ink.lineCap = 'round';
    const words = caption(you), size = Math.min(7.4, (w - 6) / Math.max(1, width(words))); // (the longest fits, except into a very small window)
    write(ink, words, 0, -top + 3 + FOOT * 0.72, size, { alpha: 0.95, colour: pouch.goal ? red : inked });
    if (hours.night > 0.02) {      // in the dark there is little light on it
      ink.fillStyle = css([0, 0, 0], 0.55 * hours.night);
      ink.fillRect(x0 - 2, y0 - 2, x1 - x0 + 4, y1 - y0 + 4);
    }
    ink.globalAlpha = 1;
  }

  const chart = {
    canvases: [pane.canvas, mine.canvas],
    mesh: quad, kind,
    get open() { return wanted; },
    /** Whether it is before you, or on its way. */
    get busy() { return there > 0; },
    /** Whether it is drawn as it is to be seen now. */
    get settled() { return Boolean(picture) && there === 1 && !asked && !stale && picture.x === view.x && picture.z === view.z && picture.by === view.by; },
    /** Whether there is room beside it for the sign that folds it: it must not lie under the map. */
    get aside() { return innerWidth / 2 - place().w / 2 - RIM > 60; },
    /** How many px a metre is, if it is so many times larger than all of it. */
    scale: (by) => by * place().scale / view.by,
    /** Where a place on the island is on the screen, px. */
    where: (x, z) => onScreen(place(), x, z),
    /** Tells it that there is more to see than when it was drawn. */
    grow() { stale = true; },

    toggle(you) {
      wanted = !wanted;
      if (!ready) later(prepare, true);
      ready = true;
      hud.charts = wanted;
      hud.hush();
      cursor = null;
      told = null;
      if (wanted && !calm) view = { x: MIDDLE[0], z: MIDDLE[1], by: 1 };
      if (!wanted) hud.point(null);
      sound()?.leaf(wanted);
      return wanted;
    },
    close() { if (wanted) chart.toggle(); },

    /** A press at a place on the screen, −1..1 each way: beside the sheet it goes away, on it that is where you want to go. */
    press(you, { x, y }) {
      const all = place(), [px, py] = cursor ?? [(x + 1) * innerWidth / 2, (1 - y) * innerHeight / 2];
      if (Math.abs(px - all.x) > all.w / 2 + RIM + 6 || py < all.y - all.h / 2 - RIM - 6 || py > all.y + all.h / 2 + RIM + FOOT + 6) { chart.close(); return; }
      if (Math.abs(px - all.x) > all.w / 2 || Math.abs(py - all.y) > all.h / 2) return;
      const close = (one) => { const [sx, sy] = onScreen(all, one.x, one.z); return Math.hypot(sx - px, sy - 5 - py); };
      const [first] = known().map((one) => ({ ...one, off: close(one) })).filter(({ off }) => off < REACH).sort((a, b) => a.off - b.off);
      const [gx, gz] = pouch.goal ?? [];
      const again = pouch.goal && close({ x: gx, z: gz }) < 0.8 * REACH && (!first || Math.hypot(first.x - gx, first.z - gz) < 1);
      const [wx, wz] = first ? [first.x, first.z] : onIsland(all, px, py);
      pouch.goal = again ? null : [Math.round(wx), Math.round(wz), ...(first ? [named(first.kind)] : [])];
      sound()?.leaf('mark');
    },

    /** `leaf`: how fingers have moved it (see input.js); `walks`: whether you want to go on. */
    step(you, leaf, walks, dt) {
      now += dt;
      if (pouch.goal && Math.hypot(pouch.goal[0] - you.x, pouch.goal[1] - you.z) < THERE) pouch.goal = null;
      if (wanted && walks) chart.close();
      if (wanted && leaf) {
        const all = place();
        if (leaf.locked) {         // there is no finger: a ring goes about on it instead
          cursor ??= onScreen(all, you.x, you.z);
          cursor = [Math.min(innerWidth - 4, Math.max(4, cursor[0] + leaf.dx)), Math.min(innerHeight - 4, Math.max(4, cursor[1] + leaf.dy))];
          const over = [cursor[0] - all.x, cursor[1] - all.y].map((v, k) => Math.sign(v) * Math.max(0, Math.abs(v) - 0.4 * [all.w, all.h][k]));
          view.z += 6 * dt * over[0] / all.scale;
          view.x -= 6 * dt * over[1] / all.scale;
          hud.point({ x: cursor[0], y: cursor[1] });
        } else {
          view.x += leaf.dy / all.scale;
          view.z -= leaf.dx / all.scale;
        }
        if (leaf.by !== 1) zoom(leaf.by, ...(leaf.locked ? cursor : [leaf.x, leaf.y]));
        hold();
        if (leaf.dx || leaf.dy || leaf.by !== 1) moved = now;
      }
      there = Math.min(1, Math.max(0, there + (wanted ? dt / COMES : -dt / GOES)));
      if (!there) { pane.hide(); mine.hide(); return; }
      const s = swell(there), all = place(), { x, y, w, h, scale } = all, low = calm ? 0 : (1 - s) * (innerHeight - y + h / 2 + RIM + 30), turn = calm ? 0 : 0.05 * (1 - s);
      const box = [w / 2 + RIM + 20, h / 2 + RIM + 20, w / 2 + RIM + 20, h / 2 + RIM + FOOT + 20].map(Math.ceil);
      const look = [view.x, view.z, view.by].map((v) => v.toFixed(3)).join(' ') + ` ${picture?.own} ${picture ? Math.min(1, (now - picture.since) / 0.4).toFixed(2) : 0} ${pictures} ${isCounted()} ${pouch.places.length} ${pouch.lands.length} ${pouch.goal} ${caption(you)} ${hours.night.toFixed(1)}`;
      pane.show(x, y + low, box, look, (ink, dpr) => draw(ink, dpr, all, you), turn ? `rotate(${turn.toFixed(4)}rad)` : '');
      for (const { style } of chart.canvases) style.opacity = calm ? s.toFixed(3) : 1;

      // you, and the waves that you make
      const [px, py] = onScreen(all, you.x, you.z), inside = Math.abs(px - x) < w / 2 && Math.abs(py - y) < h / 2;
      if (!inside || s < 0.98) { mine.hide(); return; }
      const facing = Math.atan2(-Math.cos(you.yaw), -Math.sin(you.yaw));
      mine.show(px, py, [24, 24, 24, 24], `${facing.toFixed(2)} ${Math.floor(24 * now)} ${hours.night.toFixed(1)}`, (ink) => {
        ink.globalAlpha = vacuum.amplitude * (1 - 0.4 * hours.night);
        const wave = (now * 0.55) % 1;
        ink.beginPath();
        ink.arc(0, 0, 5 + 16 * wave, 0, TAU);
        ink.lineWidth = 1.4;
        ink.strokeStyle = red(0.75 * Math.sin(Math.PI * wave));
        ink.stroke();
        ink.rotate(facing);
        ink.beginPath();           // a drop that points where you look
        for (let n = 0; n <= 32; n++) { const s = TAU * n / 32; ink.lineTo(6.4 * Math.sin(s) * Math.sin(s / 2) ** 1.6, -8.6 * Math.cos(s) + 1); }
        ink.closePath();
        ink.lineWidth = 3;
        ink.strokeStyle = paper(0.95);
        ink.stroke();
        ink.fillStyle = red();
        ink.fill();
        ink.rotate(-facing);
        ink.globalAlpha = 1;
      });
    },

    /** Draws what is to be seen of it, if that has changed. This takes the graphics card a moment, and what it has drawn has to come back from there. */
    paint(renderer) {
      if (!wanted || asked || now < moved + 0.12) return;
      const { w, h, scale } = place(), dpr = Math.min(devicePixelRatio, 2), size = [Math.round(w * dpr), Math.round(h * dpr)], half = [h, w].map((v) => v / 2 / scale);
      const same = picture && !stale && picture.x === view.x && picture.z === view.z && picture.by === view.by && picture.canvas.width === size[0];
      if (same) return;
      asked = true;
      stale = false;
      seen.image.data.set(pouch.seen.map((one) => 255 * one));
      seen.needsUpdate = true;
      const { x, z, by } = view, [wide, high] = size, { uniforms } = material, before = [renderer.getRenderTarget(), renderer.getClearAlpha(), shared.uPsi.value];
      target.setSize(wide, high);
      const cell = [96, 64, 48, 32, 24, 16].find((m) => m * scale < 12.5) ?? 16;
      Object.assign(uniforms.uSheet, { value: [x, z, ...half] });
      uniforms.uFine.value = [1 / scale / dpr, 1 / scale, cell];
      shared.uPsi.value = 1;       // what it is drawn on fades by itself
      renderer.setRenderTarget(target);
      renderer.render(stage, camera);
      renderer.setRenderTarget(before[0]);
      shared.uPsi.value = before[2];
      const bytes = new Uint8Array(4 * wide * high);
      renderer.readRenderTargetPixelsAsync(target, 0, 0, wide, high, bytes).then(() => {
        const canvas = document.createElement('canvas');
        Object.assign(canvas, { width: wide, height: high });
        canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(bytes.buffer), wide, high), 0, 0);
        picture = { canvas, x, z, by, half, since: now, own: (picture?.own ?? 0) + 1, last: picture && { ...picture, last: null } };
      }).catch((error) => { console.warn('no map:', error); }).finally(() => { asked = false; });
    },
  };
  return chart;
}
