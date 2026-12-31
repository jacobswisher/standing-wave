// What nobody can put on a stool. Flowers are drawn with a few strokes: a flower is a circle, and the wave that runs around it once for each of
// its petals. And whatever goes on in the sky, or by night, is a small picture, in which every place gets the light that waves bring there. See draw.mjs.
globalThis.matchMedia ??= () => ({ matches: false });
const { emission, film } = await import('../src/light.js'), { moonUniforms } = await import('../src/moon.js'), { scatter, TAU } = await import('../src/psi.js'), { inWaves, trace } = await import('./trace.mjs');
const { abs, atan2, cos, exp, hypot, max, min, PI, sin, sqrt } = Math, ACROSS = 512;
const within = (v, a, b) => min(b, max(a, v)), ramp = (a, b, v) => { const s = within((v - a) / (b - a), 0, 1); return s * s * (3 - 2 * s); }, mix = (a, b, s) => a.map((v, n) => v + (b[n] - v) * s), lit = ([nm, v, bright]) => film(nm, v).map((c) => c * bright);

/** A drawing: lines that are closed, in shares of its height, its outline first, and whatever is painted in it: [colour, ...lines]. */
const draws = (rim, ...paints) => ({ rim: rim.map((line) => inWaves(line)), paints: paints.map(([colour, ...lines]) => ({ colour, waves: lines.map((line) => inWaves(line)) })) });
const around = (many, of) => Array.from({ length: many }, (_, n) => of(TAU * n / many));
const ring = (x, y, r, flat = 1, turn = 0) => around(96, (a) => [x + r * (cos(a) * cos(turn) - flat * sin(a) * sin(turn)), y + r * (cos(a) * sin(turn) + flat * sin(a) * cos(turn))]);
/** The outline of a stalk, or a leaf: `line(s)` is its middle, s = 0..1, `wide(s)` half as wide as it is there. */
function stroke(line, wide, many = 48) {
  const sides = [[], []];
  for (let n = 0; n <= many; n++) {
    const s = n / many, [x, y] = line(s), [a, b] = line(max(0, s - 0.01)), [p, q] = line(min(1, s + 0.01)), far = hypot(p - a, q - b) || 1, w = max(0.0008, wide(s));
    sides[0].push([x + w * (q - b) / far, y - w * (p - a) / far]);
    sides[1].unshift([x - w * (q - b) / far, y + w * (p - a) / far]);
  }
  return sides.flat();
}
/** From p to q, drawn aside towards r on its way. */
const bent = ([px, py], [rx, ry], [qx, qy]) => (s) => [(1 - s) ** 2 * px + 2 * s * (1 - s) * rx + s * s * qx, (1 - s) ** 2 * py + 2 * s * (1 - s) * ry + s * s * qy];
const leaf = (from, over, to, wide, blunt = 1) => stroke(bent(from, over, to), (s) => wide * sin(PI * s ** blunt) ** 0.8);

const LEAF = [832, 0.52, 0.62], DEEP = [832, 0.6, 0.36], STALK = [840, 0.4, 0.62];
/**
 * A flower: its head at x, y, r wide, seen from a little aside; its `petals`, how deep it is `cut` between them, how large its `eye` is, as they are in plants.js, and whether every petal has `teeth`.
 * `more`: stalks and leaves, which are behind it; `extra`: what else is painted on it.
 */
function flower({ x, y, r, petals, cut, eye, colour, shade, eyes, flat = 0.86, turn = 0, teeth = 0 }, more, extra = []) {
  const [c, s] = [cos(turn), sin(turn)], put = (a, far) => { const [u, v] = [r * far * cos(a), r * far * flat * sin(a)]; return [x + u * c - v * s, y + u * s + v * c]; };
  const edge = (a) => 1 - cut * (0.5 - 0.5 * cos(petals * a)) * (1 + 0.5 * cos(2 * petals * a)) - teeth * (0.5 - 0.5 * cos(4 * petals * a));
  const folds = Array.from({ length: petals }, (_, n) => stroke((t) => put(TAU * (n + 0.5) / petals, eye * 0.9 + (edge(TAU * (n + 0.5) / petals) - eye) * t), (t) => r * (petals > 6 ? 0.035 : 0.05) * (1 - 0.85 * t), 12));
  const kinds = [...new Set(more.map(([kind]) => kind))].map((kind) => [kind, ...more.filter(([one]) => one === kind).map(([, line]) => line)]);
  return [draws(more.map(([, line]) => line), ...kinds), draws([around(720, (a) => put(a, edge(a)))], [colour], [shade, ...folds], [eyes[0], around(96, (a) => put(a, eye))], [eyes[1], around(96, (a) => put(a, 0.55 * eye))], ...extra)];
}

/** A small picture. `light(x, y)`: linear light at a place, −0.5..0.5 each way; `own`: which way its ragged edge runs. */
function picture(light, own, taken = {}, [wide, high] = [0.47, 0.4]) {
  const data = new Uint8Array(4 * ACROSS * ACROSS);
  for (let j = 0; j < ACROSS; j++) for (let i = 0; i < ACROSS; i++) {
    const [x, y] = [(i + 0.5) / ACROSS - 0.5, (j + 0.5) / ACROSS - 0.5], a = atan2(y / high, x / wide), ragged = 0.018 * cos(5 * a + own) + 0.014 * cos(9 * a + 2 * own) + 0.012 * cos(17 * a + 3 * own) + 0.008 * cos(31 * a + own);
    const there = within(0.5 + 60 * (1 - ragged - (abs(x / wide) ** 3.4 + abs(y / high) ** 3.4) ** (1 / 3.4)), 0, 1), rgb = light(x, y);
    for (let c = 0; c < 3; c++) data[4 * (j * ACROSS + i) + c] = Math.round(255 * there * within(rgb[c], 0, 1) ** (1 / 2.2));
    data[4 * (j * ACROSS + i) + 3] = Math.round(255 * there);
  }
  return trace(data, ACROSS, { paints: 7, soft: 1.2, calms: 0, ...taken });
}
/** The dark, and the land before it: dunes, and a pine or two. */
const NIGHT = lit([604, 0.8, 0.09]), LAND = lit([592, 0.4, 0.02]);
const dunes = (x, own = 0, at = -0.27) => at + 0.022 * cos(9 * x + own) + 0.012 * cos(21 * x + 2 * own);
const CROWN = [[0.04, 0.8, 0.3, 0.11], [-0.17, 0.68, 0.22, 0.085], [0.24, 0.66, 0.24, 0.08], [0.02, 0.71, 0.3, 0.1]];
const pine = (x, y, px, py, high) => {
  const [u, v] = [(x - px) / high, (y - py) / high];
  return (v > -0.1 && v < 0.72 && abs(u - 0.05 * sin(3.2 * v)) < 0.026 * (1.3 - v)) || (v > 0.42 && v < 0.7 && abs(abs(u - 0.03) - 0.75 * (v - 0.42)) < 0.012) || CROWN.some(([a, b, wide, tall]) => hypot((u - a) / wide, (v - b) / tall) < 1 + 0.07 * cos(41 * u + 3 * b) + 0.05 * cos(73 * u));
};
const stars = (many, own, bright) => Array.from({ length: many }, (_, n) => [0.92 * (scatter(own + n * 3.7) - 0.5), 0.78 * (scatter(own + n * 5.3 + 1) - 0.42), bright * (0.0028 + 0.004 * scatter(own + n * 7.1 + 2) ** 3)]);
const shine = (all, x, y) => all.some(([a, b, r]) => (x - a) ** 2 + (y - b) ** 2 < r * r);
/** A bow of light in front of the sky, so far from what is below the horizon. */
const bow = (x, y, r, width) => { const far = hypot(x, y + 0.24); return [far, exp(-(((far - r) / width) ** 2))]; };

/** The seas of the moon, and the rays about its youngest craters, as moon.js has them. */
function seas(x, y) {
  const n = [x, y, sqrt(max(0, 1 - x * x - y * y))], { uSeas: { value: all }, uCraters: { value: pits } } = moonUniforms;
  let sea = 0, pale = 0;
  for (let k = 0; k < all.length; k += 4) sea += exp(-all[k + 3] * (1 - n[0] * all[k] - n[1] * all[k + 1] - n[2] * all[k + 2]));
  for (let k = 0; k < 16; k += 4) {
    const [dx, dy, dz] = [0, 1, 2].map((c) => n[c] - pits[k + c]), far = hypot(dx, dy, dz), way = atan2(0.8 * dz - 0.6 * dx, dy);
    pale += (0.4 + 0.6 * cos(7 * way + k) * cos(3 * way + 1)) * exp(-far / (k ? 0.09 : 0.22));
  }
  return [ramp(0.3, 0.75, sea), max(0, pale)];
}

export const STROKES = {
  daisy: () => flower({ x: 0.05, y: 0.2, r: 0.235, petals: 17, cut: 0.34, eye: 0.3, colour: [300, 0.12, 2.9], shade: [310, 0.2, 1.75], eyes: [[906, 0.99, 0.95], [930, 0.99, 0.8]], turn: 0.2 }, [
    [STALK, stroke(bent([-0.05, -0.45], [0.05, -0.2], [0.02, 0.02]), () => 0.0075)],
    [LEAF, leaf([-0.05, -0.45], [-0.13, -0.33], [-0.27, -0.26], 0.042, 1.7)], [LEAF, leaf([-0.05, -0.45], [-0.18, -0.45], [-0.3, -0.42], 0.036, 1.7)], [LEAF, leaf([-0.05, -0.45], [0.06, -0.33], [0.18, -0.3], 0.04, 1.7)], [LEAF, leaf([-0.05, -0.45], [0.09, -0.46], [0.24, -0.44], 0.034, 1.7)]]),
  buttercup: () => flower({ x: 0.06, y: 0.21, r: 0.2, petals: 5, cut: 0.22, eye: 0.3, colour: [892, 1, 1.05], shade: [906, 1, 0.8], eyes: [[874, 0.95, 0.7], [866, 0.95, 0.5]], turn: 0.3, flat: 0.8 }, [
    [STALK, stroke(bent([-0.02, -0.46], [-0.03, -0.1], [0.03, 0.06]), () => 0.008)], [STALK, stroke(bent([-0.022, -0.22], [-0.09, -0.08], [-0.17, 0.02]), () => 0.0055)], [[892, 1, 0.98], ring(-0.18, 0.05, 0.042, 1.15, 0.3)],
    ...[[-0.6, 0.2], [-0.25, 0.24], [0.1, 0.22], [2.9, 0.2], [3.3, 0.24], [3.75, 0.19]].map(([a, long]) => [LEAF, leaf([-0.02, -0.3], [-0.02 + 0.5 * long * cos(a), -0.28 + 0.5 * long * sin(a)], [-0.02 + long * cos(a), -0.32 + long * sin(a)], 0.022, 1.3)])]),
  cornflower: () => flower({ x: 0.05, y: 0.23, r: 0.225, petals: 9, cut: 0.52, eye: 0.3, teeth: 0.1, colour: [598, 0.94, 1.15], shade: [610, 0.9, 0.7], eyes: [[540, 0.9, 0.7], [520, 0.85, 0.36]], flat: 0.78, turn: 0.15 }, [
    [DEEP, around(96, (a) => [0.04 + 0.052 * cos(a), 0.09 + 0.075 * sin(a)])], [STALK, stroke(bent([-0.06, -0.47], [0.03, -0.2], [0.035, 0.03]), () => 0.007)],
    [LEAF, leaf([-0.025, -0.35], [-0.1, -0.2], [-0.24, -0.1], 0.013)], [LEAF, leaf([0.0, -0.25], [0.08, -0.14], [0.2, -0.08], 0.012)], [LEAF, leaf([0.02, -0.12], [-0.04, -0.04], [-0.13, 0.03], 0.01)], [LEAF, leaf([-0.05, -0.43], [0.06, -0.36], [0.2, -0.33], 0.014)]]),
  poppy: () => flower({ x: 0.06, y: 0.2, r: 0.25, petals: 4, cut: 0.16, eye: 0.24, colour: [486, 1, 0.98], shade: [478, 1, 0.55], eyes: [[560, 0.2, 0.05], [836, 0.4, 0.4]], flat: 0.74, turn: 0.12 }, [
    [STALK, stroke(bent([-0.03, -0.47], [0.07, -0.2], [0.04, 0.04]), () => 0.0065)], [STALK, stroke((s) => [-0.02 - 0.2 * sin(1.45 * s), -0.4 + 0.44 * s - 0.2 * max(0, s - 0.8)], () => 0.005)], [DEEP, ring(-0.222, -0.035, 0.05, 0.62, 1.7)],
    ...[-1, 1].flatMap((side) => [0, 1, 2].map((n) => [LEAF, leaf([-0.02, -0.43 + 0.06 * n], [side * 0.09, -0.4 + 0.08 * n], [side * (0.24 - 0.05 * n), -0.41 + 0.09 * n], 0.02 - 0.003 * n, 0.8)]))], [[[560, 0.2, 0.05], ...around(11, (a) => ring(0.06 + 0.075 * cos(a), 0.2 + 0.055 * sin(a), 0.007))]]),
  knapweed: () => flower({ x: 0.04, y: 0.24, r: 0.2, petals: 15, cut: 0.5, eye: 0.42, colour: [530, 0.8, 1.15], shade: [536, 0.9, 0.7], eyes: [[536, 0.95, 0.72], [526, 0.7, 1.1]], flat: 0.7 }, [
    [[430, 0.55, 0.32], around(96, (a) => [0.035 + 0.078 * cos(a) * (1 - 0.12 * sin(a)), 0.1 + 0.085 * sin(a)])], [STALK, stroke(bent([-0.05, -0.47], [0.02, -0.2], [0.03, 0.03]), () => 0.0085)],
    [LEAF, leaf([-0.03, -0.38], [-0.13, -0.24], [-0.26, -0.18], 0.03)], [LEAF, leaf([-0.01, -0.27], [0.1, -0.18], [0.21, -0.12], 0.026)], [LEAF, leaf([0.015, -0.13], [-0.05, -0.05], [-0.12, -0.02], 0.016)], [LEAF, leaf([-0.045, -0.44], [0.08, -0.4], [0.24, -0.38], 0.028)]]),
  heather() {
    const spikes = [[-0.12, -0.47, -0.2, 0.3, -0.16], [0, -0.47, 0.06, 0.44, 0.02], [0.05, -0.46, 0.27, 0.2, 0.2]], lines = spikes.map(([x0, y0, x1, y1, over]) => bent([x0, y0], [over, (y0 + y1) / 2], [x1, y1]));
    const bells = lines.flatMap((line, k) => Array.from({ length: [22, 26, 18][k] }, (_, n) => { const s = 0.4 + 0.6 * n / [22, 26, 18][k], [x, y] = line(s), side = n % 2 ? 1 : -1, size = 0.026 * (1.25 - 0.75 * (s - 0.4) / 0.6); return ring(x + side * 0.9 * size, y - 0.3 * size, size, 0.72, side * -0.7); }));
    const twigs = lines.flatMap((line, k) => Array.from({ length: 9 }, (_, n) => { const [x, y] = line(0.05 + 0.04 * n), side = n % 2 ? 1 : -1; return leaf([x, y], [x + side * 0.02, y + 0.02], [x + side * 0.05, y + 0.045], 0.0065); }));
    const stems = lines.map((line) => stroke(line, (s) => 0.007 * (1 - 0.6 * s)));
    return [draws([...twigs, ...stems], [[836, 0.45, 0.3], ...twigs], [[430, 0.4, 0.3], ...stems]), draws(bells, [[1040, 0.3, 0.72], ...bells], [[1052, 0.26, 0.85], ...bells.filter((_, n) => n % 3 === 0)])];
  },
  // as you see them from above, with the waves of fish.js for their sides
  fish() {
    const half = (s) => [0.0362, 0.0181, -0.0163, -0.0071, -0.005, -0.0034].reduce((sum, a, n) => sum + a * cos(n * PI * s), 0), fish = [[-0.2, 0.25, 0.36, 0.2, 0], [0.14, 0.17, 0.4, 0.05, 2], [-0.1, 0.02, 0.42, 0.12, 4], [0.24, -0.07, 0.36, -0.06, 1], [-0.23, -0.19, 0.38, 0.02, 3], [0.1, -0.29, 0.34, 0.14, 5]];
    const body = (one, much, from = 0, to = 1) => stroke((s) => line(one)(from + (to - from) * s), (s) => much * one[2] * max(half(from + (to - from) * s), s > 0.9 && to === 1 ? 0.3 * (s - 0.9) : 0));
    const line = ([x, y, long, way, beat]) => (s) => { const u = long * (0.45 - s), v = long * (0.02 - 0.06 * s + 0.15 * s * s) * 0.8 * cos(6.4 * s - beat); return [x + u * cos(way) - v * sin(way), y + u * sin(way) + v * cos(way)]; };
    const eyes = fish.flatMap((one) => [-1, 1].map((side) => { const [x, y] = line(one)(0.09); return ring(x - side * 0.02 * sin(one[3]) * one[2] * 0.8, y + side * 0.02 * cos(one[3]) * one[2] * 0.8, 0.0045); }));
    return draws(fish.map((one) => body(one, 1.5)), [[330, 0.4, 1.15], ...fish.map((one) => body(one, 1.5))], [[352, 0.62, 0.62], ...fish.map((one) => body(one, 1.02, 0.03, 0.97))], [[372, 0.75, 0.32], ...fish.map((one) => body(one, 0.42, 0.1, 0.93))], [[592, 0.24, 0.08], ...eyes]);
  },
  burrow() {
    const bank = (x) => 0.12 + 0.05 * cos(6 * x + 0.6) + 0.02 * cos(15 * x + 2), across = Array.from({ length: 61 }, (_, n) => -0.44 + 0.88 * n / 60), rim = [...across.map((x) => [x, bank(x)]).reverse(), ...across.map((x) => [0.98 * x, bank(x) - 0.03 - (0.36 + 0.02 * cos(17 * x)) * (1 - (abs(x) / 0.445) ** 4) ** 0.5])];
    const apron = around(120, (a) => [0.01 + 0.25 * cos(a) + 0.02 * cos(3 * a + 1), -0.2 + 0.1 * sin(a) + 0.01 * cos(5 * a)]), hole = around(120, (a) => [0.13 * cos(a) + 0.008 * cos(4 * a), -0.05 + 0.105 * sin(a) + 0.006 * cos(3 * a + 2)]);
    const blades = Array.from({ length: 26 }, (_, n) => { const x = -0.41 + 0.82 * (n + 0.5 * scatter(n * 3.1)) / 26, long = 0.12 + 0.14 * scatter(n * 5.7 + 1), lean = 0.12 * (scatter(n * 7.3 + 2) - 0.4); return leaf([x, bank(x) - 0.012], [x + 0.2 * lean, bank(x) + 0.6 * long], [x + lean, bank(x) + long], 0.0055, 0.6); });
    const turf = [...across.map((x) => [x, bank(x)]).reverse(), ...across.map((x) => [x, bank(x) - 0.07 - 0.03 * cos(23 * x) - 0.02 * cos(41 * x + 1)])];
    return [draws([rim], [[362, 0.7, 0.62]], [[832, 0.5, 0.5], turf], [[350, 0.42, 0.95], apron], [[420, 0.6, 0.2], around(120, (a) => [0.155 * cos(a) + 0.008 * cos(4 * a), -0.045 + 0.128 * sin(a)])], [[592, 0.24, 0.035], hole]), draws(blades, [[832, 0.5, 0.5], ...blades])];
  },

  rainbow: () => picture((x, y) => {
    const [far, there] = bow(x, y, 0.45, 0.05), t = (far - 0.405) / 0.09, sky = mix(lit([600, 0.3, 0.42]), lit([600, 0.24, 0.62]), ramp(0.46, 0.4, far)), land = dunes(x, 1, -0.22);
    if (y < land) return mix(lit([836, 0.5, 0.42]), lit([352, 0.7, 0.4]), ramp(0.07, 0.15, land - y));
    return t > 0 && t < 1 ? mix(sky, emission(405 + 285 * t, 1.25), 0.85) : sky.map((c) => c + 0.02 * there);
  }, 1, { paints: 10, soft: 1 }),
  glory: () => picture((x, y) => {
    const r = hypot(x, y - 0.12), fog = lit([310, 0.12, 1.75]), rings = film(330 + 2300 * r, 0.8).map((c) => 1.7 * c);
    // your shadow: it falls away from you, and widens towards you
    const low = 0.125 - y, side = abs(x), body = hypot(x / 0.027, (y - 0.125) / 0.033) < 1 || (low > 0 && low < 0.06 && side < 0.013) || (low > 0.036 && low < 0.3 && side < (0.064 + 0.05 * low) * ramp(0.03, 0.052, low) ** 0.5 && !(low > 0.09 && low < 0.24 && abs(side - 0.047 - 0.05 * low) < 0.0035)) || (low >= 0.24 && abs(side - 0.034 - 0.17 * (low - 0.24)) < 0.027 + 0.05 * (low - 0.24));
    return body ? lit([600, 0.3, 0.3]) : mix(fog, rings, 0.8 * ramp(0.27, 0.2, r));
  }, 2, { paints: 9, soft: 1.1 }),
  'white bow': () => picture((x, y) => {
    const [far, there] = bow(x, y, 0.45, 0.034), land = dunes(x, 2, -0.24), fog = mix(lit([606, 0.16, 0.7]), lit([606, 0.12, 0.95]), ramp(0.46, 0.4, far));
    return y < land ? mix(lit([600, 0.2, 0.48]), lit([836, 0.4, 0.34]), ramp(0.01, 0.12, land - y)) : mix(fog, [1, 1, 0.99], there);
  }, 3, { paints: 6, soft: 1.6 }),
  'green flash': () => picture((x, y) => {
    const up = y + 0.1, sun = hypot(x, y + 0.27) - 0.24;
    if (up < 0) { const way = abs(x + 0.02 * cos(90 * y)) < 0.05 - 0.12 * up + 0.03 * cos(140 * y); return mix(mix(lit([606, 0.6, 0.26]), lit([612, 0.7, 0.12]), ramp(0, 0.3, -up)), film(446, 0.95), way && cos(170 * y + 9 * x) > 0.1 ? 0.75 : 0); }
    if (sun < 0) return up > 0.044 ? emission(528, 1.1).map((c, n) => c + [0.05, 0.12, 0.1][n]) : mix(film(906, 0.98), film(886, 0.8), ramp(0.02, 0.045, up));
    if (sun > 0.012 && sun < 0.021 && abs(x) < 0.055) return emission(520, 1.2).map((c, n) => c + [0.03, 0.1, 0.12][n]);
    return mix(mix(film(440, 0.85), film(300, 0.4), 0.25), mix(film(560, 0.5), film(620, 0.5), 0.5), ramp(0, 0.45, up + 0.06 * hypot(x))).map((c) => 0.85 * c);
  }, 4, { paints: 10, soft: 1.2 }),
  lightning() {
    const bolt = [], grow = (x, y, way, long, thick, own) => { for (let n = 0; n < long; n++) { const turn = way + 1.5 * (scatter(own + n * 2.3) - 0.5), [p, q] = [x + 0.038 * cos(turn), y + 0.038 * sin(turn)]; bolt.push([x, y, p, q, thick * (1 - 0.4 * n / long)]); if (thick > 0.004 && scatter(own + n * 5.1) > 0.68) grow(p, q, way + (scatter(own + n) > 0.5 ? 0.75 : -0.75), 4 + 4 * scatter(own + n * 7), 0.0026, own + 31 * n + 7); [x, y] = [p, q]; } };
    grow(-0.03, 0.27, -1.45, 14, 0.0062, 3.1);
    const off = (x, y) => min(...bolt.map(([a, b, p, q, w]) => { const s = within(((x - a) * (p - a) + (y - b) * (q - b)) / ((p - a) ** 2 + (q - b) ** 2), 0, 1); return hypot(x - a - s * (p - a), y - b - s * (q - b)) - w; }));
    return picture((x, y) => {
      const far = off(x, y), cloud = 0.2 + 0.03 * cos(13 * x + 1) + 0.022 * cos(29 * x + 2), sky = mix(lit([606, 0.5, 0.16]), lit([596, 0.24, 0.5]), exp(-((max(0, far) / 0.07) ** 2)));
      return y < dunes(x, 0.5) ? LAND : far < 0 ? lit([300, 0.1, 3.4]) : y > cloud ? mix(lit([600, 0.3, 0.12]), lit([600, 0.2, 0.34]), ramp(0.5, 1, cos(17 * x + 5 * cos(23 * y)) * cos(31 * y + 2) + 0.3)) : sky;
    }, 5, { paints: 7, soft: 1 });
  },

  moon: () => picture((x, y) => {
    const [u, v] = [(x - 0.01) / 0.33, y / 0.33], r = hypot(u, v);
    if (r > 1) return NIGHT;
    const [sea, pale] = seas(u, v);
    return lit([330, 0.22, 2.2]).map((c) => c * (0.9 - 0.52 * sea + 0.45 * pale) * (0.72 + 0.28 * sqrt(1 - r * r)));
  }, 6, { paints: 9, soft: 1.2 }),
  venus: () => picture((x, y) => {
    const [u, v] = [(x + 0.02) / 0.15, (y - 0.04) / 0.15], r = hypot(u, v), lights = 0.42 * u - 0.36 * v - 0.62 * sqrt(max(0, 1 - r * r)) > -0.12;
    if (r < 1 && lights) return lit([300, 0.14, 3.2]);
    return y < dunes(x, 3) ? LAND : mix(lit([436, 0.7, 0.75]), lit([600, 0.75, 0.3]), ramp(-0.28, 0.16, y + 0.03 * cos(7 * x)));
  }, 7, { paints: 7, soft: 1.4 }),
  jupiter: () => picture((x, y) => {
    const [u, v] = [(x - 0.03) / 0.145, y / 0.137], r = hypot(u, v), moons = [-0.32, -0.21, 0.25, 0.38];
    if (r < 1) return mix(lit([330, 0.3, 1.7]), lit([420, 0.5, 0.75]), ramp(0.35, 0.65, 0.5 + 0.5 * cos(8.6 * v + 0.5 + 0.12 * cos(9 * u)))).map((c) => c * (0.7 + 0.3 * sqrt(1 - r * r)));
    return moons.some((at, n) => hypot(x - at, y - 0.004 * n) < [0.011, 0.01, 0.014, 0.012][n]) ? lit([330, 0.3, 2.2]) : NIGHT;
  }, 8, { paints: 6, soft: 1 }),
  saturn: () => picture((x, y) => {
    const [a, b] = [(0.92 * x + 0.39 * y) / 0.13, (0.92 * y - 0.39 * x) / 0.13], r = hypot(a, b), far = hypot(a, b / 0.36), round = far > 1.3 && far < 2.27, gap = abs(far - 1.97) < 0.06;
    const ball = lit([372, 0.42, 1.25]).map((c) => c * (0.62 + 0.38 * sqrt(max(0, 1 - r * r))) * (1 - 0.18 * cos(9 * b)));
    if (r < 1 && !(round && b < 0)) return ball;
    return round ? (gap ? lit([420, 0.4, 0.4]) : lit([366, 0.4, 1.5]).map((c) => c * (far > 1.97 ? 0.8 : 1))) : NIGHT;
  }, 9, { paints: 6, soft: 1 }),
  'milky way'() {
    const all = stars(150, 3, 1), band = (x, y) => [(0.82 * x - 0.57 * y), (0.57 * x + 0.82 * y)];
    return picture((x, y) => {
      const [across, along] = band(x - 0.02, y), folds = 0.04 * cos(9 * along + 1) + 0.022 * cos(23 * along + 2), wide = 0.085 + 0.045 * exp(-((along - 0.08) ** 2) / 0.03), glow = exp(-(((across + folds) / wide) ** 2)), rift = exp(-(((across + folds + 0.012 + 0.02 * cos(15 * along)) / (0.018 + 0.012 * cos(11 * along + 1))) ** 2));
      if (y < dunes(x, 4) || pine(x, y, 0.27, dunes(0.27, 4), 0.34) || pine(x, y, -0.31, dunes(-0.31, 4), 0.25)) return LAND;
      return shine(all, x, y) ? lit([300, 0.14, 2.6]) : mix(NIGHT, lit([600, 0.16, 0.95]), 0.75 * glow * (1 - 0.85 * rift));
    }, 10, { paints: 7, soft: 0.8 });
  },
  'northern lights': () => picture((x, y) => {
    if (y < dunes(x, 5) || pine(x, y, -0.27, dunes(-0.27, 5), 0.3)) return LAND;
    let green = 0, red = 0;
    for (const [at, own, tall] of [[-0.12, 1, 0.34], [0.02, 3, 0.26]]) {
      const foot = at + 0.05 * cos(8 * x + own) + 0.03 * cos(17 * x + 2 * own), up = y - foot, rays = 0.62 + 0.38 * cos(43 * x + 5 * cos(9 * x + own)) * cos(17 * x + own);
      if (up > 0) { green += exp(-up / (0.3 * tall * rays + 0.02)) * ramp(0, 0.014, up); red += 0.5 * exp(-(((up - 0.62 * tall) / 0.09) ** 2)) * rays; }
    }
    const light = emission(545, 0.95).map((c, n) => 0.85 * c * green + [0.55, 0.03, 0.14][n] * red);
    return shine(stars(40, 9, 0.9), x, y) ? lit([300, 0.14, 2]) : NIGHT.map((c, n) => c + light[n]);
  }, 11, { paints: 11, soft: 1, least: 0.6 }),
  // water that lights up where it is stirred: a wave that breaks, and rings about somebody's feet
  sparkle() {
    const drops = stars(90, 21, 1).map(([a, b, w]) => [0.95 * a, 0.62 * b - 0.09, w]);
    return picture((x, y) => {
      if (y > 0.2) return mix(NIGHT, lit([606, 0.6, 0.2]), ramp(0.34, 0.2, y));
      const r = hypot(x + 0.03, (y + 0.14) / 0.36), rings = max(0, cos(46 * r - 0.6)) ** 5 * exp(-((r / 0.3) ** 2)) * (r > 0.04), crest = 0.1 + 0.018 * cos(7 * x + 1) + 0.008 * cos(19 * x), breaks = exp(-(((y - crest) / (y > crest ? 0.007 : 0.026)) ** 2)) * ramp(-0.1, 0.5, cos(6 * x + 0.4) + 0.3 * cos(31 * x));
      return mix(lit([612, 0.75, 0.055]), [0.14, 0.8, 1], min(1, 1.3 * rings + 1.2 * breaks + (shine(drops, x, y) ? 1 : 0)));
    }, 12, { paints: 6, soft: 0.9 });
  },
  fireflies() {
    const glows = Array.from({ length: 13 }, (_, n) => [0.8 * (scatter(n * 3.3 + 1) - 0.5), 0.5 * (scatter(n * 5.9 + 2) - 0.42), 0.55 + 0.45 * scatter(n * 7.7 + 3)]);
    return picture((x, y) => {
      const blade = Array.from({ length: 34 }, (_, n) => n).some((n) => { const at = -0.48 + 0.96 * (n + scatter(n * 2.9)) / 34, s = (y + 0.42) / (0.16 + 0.22 * scatter(n * 4.1 + 1)); return s > -0.2 && s < 1 && abs(x - at - 0.16 * (scatter(n * 6.7 + 2) - 0.5) * s * s) < 0.0062 * (1 - s ** 3); });
      const light = glows.reduce((sum, [a, b, much]) => { const r = hypot(x - a, y - b); return sum + much * (r < 0.0085 ? 3 : 0) + 0.55 * much * exp(-((r / 0.038) ** 2)); }, 0);
      return blade ? mix(lit([832, 0.5, 0.05]), lit([850, 0.8, 0.5]), min(0.7, 0.5 * light)) : NIGHT.map((c, n) => 0.8 * c + film(862, 1)[n] * light);
    }, 13, { paints: 7, soft: 1 });
  },
};
