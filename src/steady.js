// Nothing that goes wrong may stop the world. A sound that fails is not heard, a frame that fails is followed by the
// next one, and if the browser forgets to ask for one, it is reminded.

const told = new Set();
/** Tells the console what went wrong, every kind of it once. */
export function mishap(error) {
  const what = String(error?.stack ?? error);
  if (told.has(what) || told.size > 40) return;
  told.add(what);
  (globalThis.reportError ?? console.error)(error);
}

/** The same thing, but that it never throws anything: what one of its functions cannot do, it leaves. */
export function forgiving(thing) {
  for (const [name, { value }] of Object.entries(Object.getOwnPropertyDescriptors(thing))) {
    if (typeof value === 'function') thing[name] = (...all) => { try { return value.apply(thing, all); } catch (error) { mishap(error); } };
  }
  return thing;
}

const PATIENCE = 4;               // s without a frame, until somebody asks for one again,
const SHAKEN = 8;                 // until the graphics card has to begin anew,
const LOST = 24;                  // and until everything does
const HOPELESS = 120;             // frames in a row that did not get as far as a picture
const SOON = 300000;              // ms, no sooner does it begin all over again
const KEY = 'standing-wave anew', NAMED = /^anew (\d+)$/;

/** When it began all over again last, ms. Where nothing may be kept, the window's own name remembers it. */
function begun() {
  let kept = 0;
  try { kept = Number(localStorage.getItem(KEY)) || 0; } catch { /* it keeps nothing here */ }
  return Math.max(kept, Number(NAMED.exec(window.name)?.[1]) || 0);
}

/**
 * Has `frame` drawn over and over, every time it is `due`. If it fails time and again, or if nobody asks for one any more,
 * `leave` is asked to put away what is worth keeping, and the page begins anew. `stands` is told every second for how many
 * there has been no frame.
 */
export function makeLoop(renderer, frame, due, leave, stands) {
  let fallen = 0, runs = false, turned = false, seen = true, still = 0;
  function turn(now) {
    turned = true;
    if (!due(now)) return;
    try {
      frame();
      fallen = 0;
    } catch (error) {
      mishap(error);
      if (loop.painted) fallen = 0;
      else if (++fallen === HOPELESS) loop.anew();
    }
    loop.painted = false;
  }
  const again = () => { renderer.setAnimationLoop(null); renderer.setAnimationLoop(turn); };
  /** It loses all it knows, and is then told everything again: see rise() in main.js. */
  const shake = () => { renderer.forceContextLoss(); setTimeout(() => renderer.forceContextRestore(), 500); };
  /** Seconds are counted, not measured: whoever was busy for ten of them has not missed ten frames. */
  function look() {
    still = turned || !runs || !seen || document.hidden ? 0 : still + 1;
    turned = false;
    if (still && still % LOST === 0) loop.anew();
    else if (still === SHAKEN) shake();
    else if (still && still % PATIENCE === 0) again();
    stands(still);
  }
  setInterval(look, 1000);
  document.addEventListener('visibilitychange', () => { if (runs && !document.hidden) again(); });
  try { new IntersectionObserver((all) => { seen = all.at(-1).isIntersecting; }).observe(renderer.domElement); } catch { /* then it is always seen */ }

  const loop = {
    painted: false,                // whether there has been a picture in this frame
    start() { runs = true; fallen = 0; again(); },
    stop() { runs = false; renderer.setAnimationLoop(null); },
    /** The last resort. */
    anew() {
      const now = Date.now();
      if (Math.abs(now - begun()) < SOON) return;
      window.name = `anew ${now}`;
      try { localStorage.setItem(KEY, String(now)); } catch { /* it has that name */ }
      try { leave(); } catch (error) { mishap(error); }
      location.reload();
    },
  };
  return loop;
}
