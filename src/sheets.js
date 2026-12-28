import { TAU } from './psi.js';

// Adds up the standing waves on a sheet, which bend it into the shape of something (see forms.js).

/** One skin of a thing: its mesh, and the values of every wave on it, ready to be summed. `coarse`: how many times that has only half as many threads. */
export function weave([shape, u, v, metal, coat, waves, copies = [null]], coarse = 0) {
  const loop = shape === 1, poles = shape === 0;
  if (coarse) [u, v] = [Math.max(Math.min(u, loop ? 8 : 4), u >> coarse), Math.max(4, v >> coarse)];
  const rows = u + (loop ? 0 : 1), size = rows * v;
  const most = Math.max(...waves.map((wave) => wave.length - 2));
  const along = new Float32Array(rows * most); // the waves of 1, cos u, sin u… or cos nu
  for (let i = 0; i < rows; i++) for (let k = 0; k < most; k++) {
    const n = loop ? (k + 1) >> 1 : k, x = (loop ? TAU : Math.PI) * n * i / u;
    along[i * most + k] = loop && k && !(k % 2) ? Math.sin(x) : Math.cos(x);
  }
  const threads = waves.map(([axis, m, ...a]) => ({
    axis, m, a,
    across: Float32Array.from({ length: v }, (_, j) => (m < 0 ? Math.sin(-m * TAU * j / v) : Math.cos(m * TAU * j / v))),
  }));
  return {
    rows, u, v, size, metal, coat, copies,
    /** Adds the sheet up, in metres, into `out` from vertex `start`. */
    sum(clock, out, start) {
      out.fill(0, start * 3, (start + size) * 3);
      for (const { axis, m, a, across } of threads) {
        const turned = a.map((amplitude, k) => {
          const n = loop ? (k + 1) >> 1 : k;
          return amplitude * Math.cos((n * n + m * m) * clock) / 1000;
        });
        for (let i = 0; i < rows; i++) {
          let s = 0;
          for (let k = 0; k < turned.length; k++) s += turned[k] * along[i * most + k];
          // at a pole the sheet closes, and no wave with angular momentum m gets near one
          if (m && poles) s *= 1 - Math.exp(-((Math.min(i, u - i) / (0.003 * u * Math.abs(m))) ** 2));
          for (let j = 0; j < v; j++) out[(start + i * v + j) * 3 + axis] += s * across[j];
        }
      }
    },
  };
}

/** The triangles between the points of a skin, the first of which is number `start`. */
export function triangles({ rows, u, v }, start = 0) {
  const index = [], at = (i, j) => start + (i % rows) * v + (j % v);
  for (let i = 0; i < u; i++) for (let j = 0; j < v; j++) {
    index.push(at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1));
  }
  return index;
}
