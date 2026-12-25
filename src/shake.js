import { vacuum } from './psi.js';
import { calm } from './walker.js';

// What your hand feels, if what you hold can shake. It can only be told when to, not how hard. So a
// wave packet is told by its crests: the higher one is, the longer it lasts.

let until = 0;

/** A packet of `crests`, `every` ms apart, the highest of which lasts `longest` ms. */
export function shake(longest, crests = 1, every = 80) {
  const now = performance.now(), peak = longest * vacuum.amplitude ** 2;
  if (calm || now < until || peak < 5) return;
  until = now + crests * every;
  navigator.vibrate?.(Array.from({ length: crests }, (_, n) => peak * Math.sin(Math.PI * (n + 0.5) / crests) ** 2)
    .flatMap((lasts) => [Math.round(lasts), Math.round(every - lasts)]));
}
