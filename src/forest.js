import { placesNear } from './places.js';
import { scatter, TAU } from './psi.js';
import { land } from './world.js';

// Where trees grow, and what state each of them is in. How they look is told in trees.js.

export const SPACING = 36;       // m, between lattice sites
const CLEARING = 15;             // m, around a place worth walking to, where none grows

/** θ part of a spherical harmonic: sinᵐθ times the polynomial with q = l − m nodes. */
const legendre = (m, q, c) => {
  const s = Math.sqrt(1 - c * c) ** m;
  return s * [1, c, (2 * m + 3) * c * c - 1, c * ((2 * m + 5) * c * c - 3)][q];
};
const peak = (f) => Math.max(...Array.from({ length: 201 }, (_, n) => Math.abs(f(n / 200))));

const SPECIES = [ // m₁, q₁, m₂, q₂, β
  [3, 1, 0, 2, 0.6], [5, 1, 0, 1, 0.5], [2, 2, 2, 0, 0.7], [0, 3, 1, 2, 0.6],
  [4, 0, 0, 2, 0.6], [6, 2, 0, 0, 0.35], [1, 3, 3, 1, 0.8], [3, 2, 0, 3, 0.5],
].map(([m1, q1, m2, q2, beta]) => {
  const one = (c) => legendre(m1, q1, c), two = (c) => legendre(m2, q2, c), a = Math.cos(beta) / peak(one), b = Math.sin(beta) / peak(two);
  // `most`: how large |ψ| gets when both agree
  return { state: [m1, q1, m2, q2], mix: [a, b], most: peak((c) => a * Math.abs(one(c)) + b * Math.abs(two(c))) };
});

// How often its electrons fall from the third, the fourth and the fifth level, which gives a tree its colour.
const FALLS = [[1, 0.35, 0.12], [0.06, 1.9, 0.35], [0.4, 0.35, 1], [0.85, 0.15, 0.8]];

const sites = new Map();
/** Which tree, if any, grows at lattice site (i, j). */
export function treeAt(i, j) {
  const key = i * 1e5 + j;
  if (!sites.has(key)) sites.set(key, grow(i, j));
  return sites.get(key);
}

/** A crystal, shaken by its own waves. */
function grow(i, j) {
  const chance = scatter(i * 7.31 + j * 3.17);
  if (chance < 0.42) return null;
  const x = SPACING * (i + 0.36 * Math.sin(1.93 * i + 2.71 * j) + 0.1 * Math.sin(5.1 * j));
  const z = SPACING * (j + 0.36 * Math.sin(2.39 * i - 1.57 * j + 2) + 0.1 * Math.sin(4.3 * i));
  const [ground] = land.survey(x, z);
  if (ground < -0.9 || ground > 6 || placesNear(x, z, CLEARING).length) return null;
  const pick = scatter(i * 1.7 + j * 9.2 + 5);
  const { state, mix, most } = SPECIES[Math.floor(pick * SPECIES.length)];
  const size = scatter(i * 4.4 - j * 2.9);
  const radius = 2.3 + 1.9 * size;
  return {
    x, z, ground, hue: [0, 0, 0], radius, reach: radius * most, rise: radius + 2.6 + 3.2 * scatter(i + j * 6.1), own: TAU * chance,
    state, mix,
    beat: 0.5 + 0.5 * size, // ΔE
    pick,
    falls: FALLS[Math.floor(scatter(i * 2.3 + j * 5.7 + 1) * FALLS.length)],
  };
}

/** Whether one stands within some metres of (x, z). */
export function wooded(x, z, within) {
  const n = Math.ceil(within / SPACING + 0.5), ci = Math.round(x / SPACING), cj = Math.round(z / SPACING);
  for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) {
    const tree = treeAt(i, j);
    if (tree && Math.hypot(tree.x - x, tree.z - z) < within) return true;
  }
  return false;
}
