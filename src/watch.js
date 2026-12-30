// Watches the world from outside, in a thread of its own: see witness.js. If the world stands still, this does not, and
// writes down what was going on where the next visit finds it.

const LONG = 3;                   // s without a word from it
const STILL = 6;                  // s without a picture, as it says itself: somebody may just be leaving
let last = null, quiet = 0;

/** Does something with what is written there. */
const written = (mode, act) => new Promise((done, fail) => {
  const asked = indexedDB.open('standing-wave', 1);
  asked.onupgradeneeded = () => asked.result.createObjectStore('stops');
  asked.onerror = () => fail(asked.error);
  asked.onsuccess = () => {
    const request = act(asked.result.transaction('stops', mode).objectStore('stops'));
    request.onerror = () => fail(request.error);
    request.onsuccess = () => { asked.result.close(); done(request.result); };
  };
});
const write = () => written('readwrite', (stops) => stops.put({ ...last, quiet }, 'last')).catch(() => {});
const strike = () => written('readwrite', (stops) => stops.delete('last')).catch(() => {});

addEventListener('message', ({ data }) => {
  const stood = quiet >= LONG || last?.still >= STILL;
  last = { ...last, ...data };
  quiet = 0;
  if (last.still >= STILL) write();
  else if (stood) strike();       // it goes on: it was only slow
});
setInterval(() => { if (last && !last.hidden && ++quiet >= LONG) write(); }, 1000);

written('readonly', (stops) => stops.get('last')).then((stop) => { if (stop) strike(); postMessage(stop ?? null); }, () => postMessage(null));
