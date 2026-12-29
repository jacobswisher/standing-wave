import { placesNear } from './places.js';
import { scatter, TAU } from './psi.js';
import { land } from './world.js';

// Where trees grow. How they are built is told in boughs.js, how they look in trees.js, and who keeps them company in grove.js.

export const SPACING = 36;       // m, between lattice sites
const CLEARING = 15;             // m, around a place worth walking to, where none grows

const sites = new Map();
/** Which tree, if any, grows at lattice site (i, j), or once grew there. */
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
  return { x, z, ground, size: scatter(i * 4.4 - j * 2.9), pick: scatter(i * 1.7 + j * 9.2 + 5), own: TAU * chance };
}

/** Whether one stands within some metres of (x, z), or stood there once. */
export function wooded(x, z, within) {
  const n = Math.ceil(within / SPACING + 0.5), ci = Math.round(x / SPACING), cj = Math.round(z / SPACING);
  for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) {
    const tree = treeAt(i, j);
    if (tree && Math.hypot(tree.x - x, tree.z - z) < within) return true;
  }
  return false;
}
