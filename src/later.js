import { vacuum } from './psi.js';

// Sums that can wait. They are added up bit by bit, so that nothing ever stands still for them. Each is a generator
// function, which yields wherever it may be interrupted.

const sums = [];

/** Puts some work off. It will find ψ awake. What is wanted `soon` comes before all the rest. */
export const later = (work, soon) => { sums[soon ? 'unshift' : 'push'](work()); };

/** Gets on with it for so many seconds. Tells whether something is left to do. */
export function addUp(seconds) {
  if (!sums.length) return false;
  const { amplitude } = vacuum;
  vacuum.amplitude = 1;
  for (const end = performance.now() + 1000 * seconds; sums.length && performance.now() < end;) {
    const [one] = sums;
    if (one.next().done) sums.splice(sums.indexOf(one), 1);
  }
  vacuum.amplitude = amplitude;
  return sums.length > 0;
}

/** Waits until something has come about, and gets on with it meanwhile. */
export async function until(something) {
  let waiting = true;
  const stop = () => { waiting = false; };
  something.then(stop, stop);
  while (waiting) {
    addUp(0.012);
    await new Promise((resolve) => setTimeout(resolve));
  }
  return something;
}

/** Does such work in one go, and tells what comes out. */
export function atOnce(steps) {
  for (;;) {
    const { done, value } = steps.next();
    if (done) return value;
  }
}
