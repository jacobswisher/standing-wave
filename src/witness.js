// If the world should stand still, nobody in it can tell. So somebody watches it from outside (watch.js), is told every
// second what is going on, and writes that down if there is no word for a while. On your next visit the world takes things
// easier: its picture is less fine, and what had just come in when it stopped stays away. After a good while it dares more.

const KEY = 'standing-wave stops', MOST = 3; // so careful it gets, and no more
const EASIER = 0.75;              // as fine is the picture then, each time
const GOOD = 900;                 // s without a stop make up for one

/** On claude.ai there is a place where whoever mends the world finds it. It tells nothing about you. */
async function report(stop) {
  const store = await globalThis.claude?.use?.('db');
  await store?.doc(`stops/${stop.began}`).set(stop);
}

/** `facts`: what there is to tell every second. `stopped` is called if the last visit ended so, soon after this one has begun. */
export function makeWitness(facts, stopped) {
  let watcher = null, doing = 'begins', went = 0, stood = false, { careful, without } = { careful: 0, without: [] };
  try { ({ careful = 0, without = [] } = JSON.parse(localStorage.getItem(KEY)) ?? {}); } catch { /* nothing is kept here */ }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ careful, without })); } catch { /* so it forgets */ } };
  const tell = (what) => { try { watcher?.postMessage(what); } catch { watcher = null; } };

  const witness = {
    /** How fine the picture may be, at most: 1 or less. */
    get fine() { return EASIER ** careful; },
    /** Whether somebody had better stay away. */
    shuns: (name) => without.includes(name),
    /** What is going on now. It is told at once, if it is something new. */
    does(what) {
      if (what === doing) return;
      doing = what;
      tell({ doing });
    },
    /** What there is to tell once. */
    knows: tell,
    /** How far a frame has got. It is told only where the world has stood still before. */
    at(step) { if (careful) tell({ step }); },
    /** For so many seconds there has been no frame, though somebody is watching. */
    stands(still) {
      if (still || stood) tell({ still, doing });
      stood = still > 0;
    },
  };

  try {
    watcher = new Worker(new URL('./watch.js', import.meta.url), { type: 'module' });
    watcher.onerror = () => { watcher = null; };
    watcher.onmessage = ({ data: stop }) => {
      if (!stop) return;
      careful = Math.min(MOST, careful + 1);
      const [, name] = /^lets in (\w+)/.exec(stop.doing) ?? [];
      if (name && !without.includes(name)) without.push(name);
      keep();
      report(stop).catch(() => {});
      stopped(stop);
    };
  } catch { /* nobody watches, then */ }
  tell({ began: Date.now(), hidden: document.hidden, doing });
  document.addEventListener('visibilitychange', () => tell({ hidden: document.hidden }));
  addEventListener('pagehide', () => tell({ hidden: true }));
  addEventListener('pageshow', () => tell({ hidden: document.hidden }));
  setInterval(() => {
    tell(facts());
    if (document.hidden || stood || !careful || ++went % GOOD) return;
    if (!--careful) without = [];
    keep();
  }, 1000);
  return witness;
}
