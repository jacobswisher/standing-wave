// Pictures → waves. A picture of somebody on an empty ground is taken apart into a few paints, and the rim of every patch of paint is
// followed once around. A rim is a closed curve, z(t) = x + iy, and so it is a sum of turning circles, z(t) = Σ cₖ e^{ikt}: the first is an
// ellipse, and each one after it adds something finer. What is written down are the numbers cₖ (see draw.mjs, and src/notes.js for what
// is made of them).
import { pointsOf, UNIT, wavesOf } from '../src/curves.js';
import { film } from '../src/light.js';

const { abs, ceil, exp, floor, hypot, log2, max, min, round } = Math;

/** Blurs a map of w × w numbers: waves shorter than about 2.5 `wide`, px, are gone from it. */
function blur(map, w, wide) {
  if (wide < 0.2) return map;
  const reach = ceil(3 * wide), kernel = Array.from({ length: 2 * reach + 1 }, (_, n) => exp(-0.5 * ((n - reach) / wide) ** 2)), sum = kernel.reduce((a, b) => a + b), half = new Float32Array(w * w), out = new Float32Array(w * w);
  for (const [from, to, along, across] of [[map, half, 1, w], [half, out, w, 1]]) {
    for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
      let v = 0;
      for (let n = -reach; n <= reach; n++) v += kernel[n + reach] * from[j * across + min(w - 1, max(0, i + n)) * along];
      to[j * across + i * along] = v / sum;
    }
  }
  return out;
}

/** The lines along which a map stands at `level`, each closed: [[x, y], …]. What is higher lies on their left. */
export function rims(map, w, level = 0.5) {
  const at = (i, j) => (i < 0 || j < 0 || i >= w || j >= w ? 0 : map[j * w + i]) - level, next = new Map(), key = (i, j, side) => ((j + 1) * (w + 2) + i + 1) * 2 + side; // the place on an edge: side 0 runs along i, 1 along j
  const where = new Map(), put = (k, x, y) => { if (!where.has(k)) where.set(k, [x, y]); return k; };
  for (let j = -1; j < w; j++) for (let i = -1; i < w; i++) {
    const [a, b, c, d] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], which = (a > 0) + 2 * (b > 0) + 4 * (c > 0) + 8 * (d > 0);
    if (which === 0 || which === 15) continue;
    const south = () => put(key(i, j, 0), i + a / (a - b), j), east = () => put(key(i + 1, j, 1), i + 1, j + b / (b - c)), north = () => put(key(i, j + 1, 0), i + d / (d - c), j + 1), west = () => put(key(i, j, 1), i, j + a / (a - d));
    const go = (from, to) => { if (!next.has(from)) next.set(from, []); next.get(from).push(to); }, middle = a + b + c + d > 0;
    ({
      1: () => go(west(), south()), 2: () => go(south(), east()), 3: () => go(west(), east()), 4: () => go(east(), north()), 6: () => go(south(), north()), 7: () => go(west(), north()), 8: () => go(north(), west()),
      9: () => go(north(), south()), 11: () => go(north(), east()), 12: () => go(east(), west()), 13: () => go(east(), south()), 14: () => go(south(), west()),
      5: () => { if (middle) { go(west(), north()); go(east(), south()); } else { go(west(), south()); go(east(), north()); } },
      10: () => { if (middle) { go(south(), west()); go(north(), east()); } else { go(south(), east()); go(north(), west()); } },
    })[which]();
  }
  const lines = [];
  for (const start of next.keys()) {
    const line = [];
    for (let now = start; next.get(now)?.length;) { const to = next.get(now).pop(); line.push(where.get(now)); now = to; }
    if (line.length > 5) lines.push(line.reverse());
  }
  return lines;
}

const area = (line) => line.reduce((sum, [x, y], n) => { const [p, q] = line[(n + 1) % line.length]; return sum + (x * q - p * y) / 2; }, 0);
const length = (line) => line.reduce((sum, [x, y], n) => { const [p, q] = line[(n + 1) % line.length]; return sum + hypot(p - x, q - y); }, 0);

/** The same line, by points that are equally far from each other. */
export function even(line, many) {
  const whole = length(line), out = [];
  let n = 0, gone = 0, [x, y] = line[0];
  for (let k = 0; k < many; k++) {
    const want = whole * k / many;
    for (;;) {
      const [p, q] = line[(n + 1) % line.length], far = hypot(p - x, q - y);
      if (gone + far >= want || n > 2 * line.length) { const s = far ? (want - gone) / far : 0; out.push([x + s * (p - x), y + s * (q - y)]); break; }
      gone += far; n++; [x, y] = [p, q];
    }
  }
  return out;
}

/** So many waves that hardly any point is farther off than `off`, and none by much, but no more than `most`. */
function enough(points, off, most) {
  const waves = wavesOf(points, most), many = points.length;
  const fits = (n) => { const back = pointsOf(waves, many, n), far = points.map(([x, y], i) => hypot(x - back[2 * i], y - back[2 * i + 1])); return max(...far) < 4 * off && far.filter((v) => v > off).length < 0.03 * many; };
  let low = 1, high = most;
  while (low < high) { const n = (low + high) >> 1; if (fits(n)) high = n; else low = n + 1; }
  return waves.slice(2 * (most - low), 2 * (most + low + 1));
}
export const FINE = 0.0011, MOST = 150; // how far a curve may be off, as a share of the picture's height; and how many waves it has at most
/** A closed line, in shares of the picture's height, as waves in 4000ths of that. */
export function inWaves(line, off = FINE, most = MOST) {
  const many = 2 ** min(10, max(6, ceil(log2(length(line) * 410))));
  return enough(even(line, many), off, min(most, many / 2 - 1)).map((v) => round(UNIT * v));
}

// Colours as the eye tells them apart: how light, how green or red, how blue or yellow
const lab = ([r, g, b]) => {
  const [l, m, s] = [0.4122 * r + 0.5363 * g + 0.0515 * b, 0.2119 * r + 0.6807 * g + 0.1074 * b, 0.0883 * r + 0.2817 * g + 0.63 * b].map((v) => Math.cbrt(max(0, v)));
  return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.026 * l + 0.7828 * m - 0.8087 * s];
};
const apart = (a, b) => (a[0] - b[0]) ** 2 + 2.2 * ((a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);

/** The film that comes closest to a colour: [path difference, nm, strength, brightness]. */
export function filmFor(rgb) {
  const want = lab(rgb);
  let best = [Infinity];
  for (let nm = 180; nm <= 1060; nm += 4) for (let v = 0.04; v <= 1; v += 0.04) {
    const base = film(nm, v), light = (0.21 * rgb[0] + 0.72 * rgb[1] + 0.07 * rgb[2]) / max(1e-5, 0.21 * base[0] + 0.72 * base[1] + 0.07 * base[2]);
    for (const by of [0.94, 1, 1.06]) { const bright = light * by, off = apart(want, lab(base.map((c) => c * bright))); if (off < best[0]) best = [off, [nm, +v.toFixed(2), +bright.toFixed(3)]]; }
  }
  return best[1];
}

/** Colours next to each other that are nearly alike become alike; edges stay where they are. */
function calm(colours, w, reach, near) {
  const out = new Array(w * w).fill(null), around = [];
  for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) around.push([i, j, exp(-(i * i + j * j) / (0.7 * reach * reach + 0.3))]);
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
    const own = colours[j * w + i];
    if (!own) continue;
    let whole = 0, a = 0, b = 0, c = 0;
    for (const [di, dj, by] of around) {
      const other = i + di >= 0 && i + di < w && j + dj >= 0 && j + dj < w ? colours[(j + dj) * w + i + di] : null;
      if (!other) continue;
      const much = by * exp(-apart(own, other) / near);
      whole += much; a += much * other[0]; b += much * other[1]; c += much * other[2];
    }
    out[j * w + i] = [a / whole, b / whole, c / whole];
  }
  return out;
}

/**
 * Takes a picture apart. `data`: w × w points, [r, g, b, a] of 0..255 each, the lowest row first, colours times how much there is of them. `paints`: into how many;
 * `soft`: how much of its lines is smoothed, px; `least`: how much a patch has to stand out to be kept: its size, px², times how far its colour is from what is about it.
 * `round`: how much larger the steps may be that its lines leave out, for those that are made of few pieces.
 * Gives { rim: [waves of its outline, and of those of what is apart, and of holes], paints: [{ colour: [nm, v, bright], waves: [those of each patch, or hole] }] },
 * as from `inWaves`. The first paint is all over it, and has no patches. The middle is 0, and up is +.
 */
export function trace(data, w, { paints = 7, soft = 1.1, least = 1, calms = 2, round: rounded = 1 } = {}) {
  const there = new Float32Array(w * w), linear = Array.from({ length: 256 }, (_, n) => (n / 255) ** 2.2);
  let colours = new Array(w * w);
  for (let n = 0; n < w * w; n++) {
    const a = there[n] = data[4 * n + 3] / 255;
    colours[n] = a > 0.4 ? lab([0, 1, 2].map((c) => linear[min(255, round(data[4 * n + c] / a))])) : null;
  }
  for (let k = 0; k < calms; k++) colours = calm(colours, w, 3, 0.004);
  const inside = [...colours.keys()].filter((n) => colours[n]);
  // the paints: colours that are as far from each other as can be, and then in the middle of those that are closest to them
  const mean = (all) => [0, 1, 2].map((c) => all.reduce((sum, n) => sum + colours[n][c], 0) / max(1, all.length)), some = inside.filter((_, n) => n % max(1, floor(inside.length / 14000)) === 0);
  const closest = (n, pots) => { let best = Infinity, which = 0; for (let m = 0; m < pots.length; m++) { const off = apart(pots[m], colours[n]); if (off < best) { best = off; which = m; } } return [which, best]; };
  let pots = [mean(some)];
  while (pots.length < paints) {
    // far from all the others, and yet not alone: a colour that only a few points have is no paint
    const off = some.map((n) => [closest(n, pots)[1], n]).sort(([a], [b]) => b - a);
    pots.push(colours[off[floor(0.0012 * off.length)][1]]);
  }
  for (let k = 0; k < 24; k++) {
    const near = pots.map(() => []);
    for (const n of some) near[closest(n, pots)[0]].push(n);
    pots = pots.map((pot, m) => (near[m].length ? mean(near[m]) : pot));
  }
  let which = new Int8Array(w * w).fill(-1);
  for (const n of inside) which[n] = closest(n, pots)[0];
  // what is thinner than a brush goes to those beside it, and so does whatever does not stand out from them
  const shares = pots.map((_, m) => blur(Float32Array.from(which, (one) => (one === m ? 1 : 0)), w, soft));
  for (const n of inside) which[n] = shares.reduce((best, map, m) => (map[n] > shares[best][n] ? m : best), 0);
  const now = new Float32Array(w * w), stack = [];
  for (const share of [0.08, 0.25, 0.6, 1, 1, 1]) { // the smallest of them first: what they go to may stand out then
    let turn = 0;
    now.fill(0);
    for (const start of inside) {
      if (now[start]) continue;
      const own = which[start], all = [start], beside = pots.map(() => 0);
      now[start] = ++turn;
      for (let k = 0; k < all.length; k++) for (const n of [all[k] - 1, all[k] + 1, all[k] - w, all[k] + w]) {
        if (which[n] === own) { if (!now[n]) { now[n] = turn; all.push(n); } } else if (which[n] >= 0) beside[which[n]]++;
      }
      const border = beside.reduce((sum, v) => sum + v), stands = beside.reduce((sum, v, m) => sum + v * apart(pots[own], pots[m]), 0) / max(1, border);
      if (border && (all.length < 10 * share || all.length * stands < least * share)) stack.push([all, beside.indexOf(max(...beside))]);
    }
    for (const [all, to] of stack.splice(0).sort(([a], [b]) => a.length - b.length)) for (const n of all) which[n] = to;
  }
  const many = pots.map((_, m) => which.reduce((sum, one) => sum + (one === m), 0)), order = pots.map((_, m) => m).filter((m) => many[m]).sort((a, b) => many[b] - many[a]);

  const share = (line) => line.map(([x, y]) => [(x + 0.5) / w - 0.5, (y + 0.5) / w - 0.5]);
  const outlines = rims(blur(there, w, 0.6), w, 0.32).filter((line) => abs(area(line)) > 24).sort((a, b) => abs(area(b)) - abs(area(a)));
  const out = order.map((m, k) => {
    const sum = [0, 0, 0];
    let count = 0;
    for (const n of inside) if (which[n] === m && there[n] > 0.98) { for (let c = 0; c < 3; c++) sum[c] += linear[data[4 * n + c]]; count++; }
    // a little larger than they are, so that no ground is left between them; and beyond the outline they may go as far as they like
    const lines = k ? rims(blur(Float32Array.from(which, (one, n) => (one === m ? 1 : one < 0 ? 0.42 : 0)), w, soft), w, 0.46).filter((line) => abs(area(line)) > 8) : [];
    return { colour: count && filmFor(sum.map((v) => v / count)), waves: lines.map((line) => inWaves(share(line), 1.3 * rounded * FINE, 0.6 * MOST)) };
  });
  return { rim: outlines.map((line) => inWaves(share(line), rounded * FINE)), paints: out.filter(({ colour, waves }, k) => colour && (!k || waves.length)) };
}


const FEW = 40, LETTERS = Array.from({ length: 87 }, (_, n) => String.fromCharCode(40 + n)).filter((c) => !'\\`'.includes(c));
/** Whole numbers → letters, as few as can be: up to ±40 one, up to ±168 two, else three. See `unpack` in src/curves.js. */
export const pack = (numbers) => numbers.map((v) => {
  const more = Math.abs(v) - FEW - 1, all = LETTERS.length, code = 2 * more + (v < 0);
  return more < 0 ? LETTERS[v + FEW] : code < 3 * all ? LETTERS[81 + floor(code / all)] + LETTERS[code % all] : LETTERS[84] + LETTERS[floor((v + 3612) / all)] + LETTERS[(v + 3612) % all];
}).join('');
