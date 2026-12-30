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

const PATIENCE = 4000;            // ms without a frame, until somebody asks for one
const HOPELESS = 120;             // frames in a row that did not get as far as a picture
const SOON = 300000;              // ms, no sooner does it begin all over again
const KEY = 'standing-wave anew';

/**
 * Has `frame` drawn over and over, `every` time it is due. It tells whether there was a picture. If it fails time and again,
 * `leave` is asked to put away what is worth keeping, and the page begins anew.
 */
export function makeLoop(renderer, frame, due, leave) {
  let beat = 0, fallen = 0, runs = false, watch = 0;
  function turn(now) {
    beat = Date.now();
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
  const again = () => { renderer.setAnimationLoop(null); renderer.setAnimationLoop(turn); beat = Date.now(); };
  const look = () => { if (runs && !document.hidden && Date.now() - beat > PATIENCE) again(); };
  document.addEventListener('visibilitychange', () => { if (runs && !document.hidden) again(); });

  const loop = {
    painted: false,                // whether there has been a picture in this frame
    start() { runs = true; fallen = 0; again(); clearInterval(watch); watch = setInterval(look, 1000); },
    stop() { runs = false; renderer.setAnimationLoop(null); },
    /** The last resort. */
    anew() {
      let last = 0;
      try { last = Number(localStorage.getItem(KEY)) || 0; } catch { /* it keeps nothing here */ }
      if (Math.abs(Date.now() - last) < SOON) return;
      try { localStorage.setItem(KEY, String(Date.now())); } catch { return; } // then it is better to stay as it is
      try { leave(); } catch (error) { mishap(error); }
      location.reload();
    },
  };
  return loop;
}
