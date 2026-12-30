// Where it has an address of its own, the whole world can be kept on the device (see ../sw.js). Then it opens without a net,
// and a phone can put it among its other things. Within another page, as on claude.ai, it cannot. For a look at it while
// you work on it: /?keep

const able = () => {
  try { return 'serviceWorker' in navigator && self === top && (location.protocol === 'https:' || /[?&]keep\b/.test(location.search)); } catch { return false; }
};

/** At the very beginning: if a newer world has come in since your last visit, it takes over, unless `begun()`. */
export async function renew(begun) {
  if (!able()) return;
  const known = await navigator.serviceWorker.getRegistration();
  if (!known?.waiting) return;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!begun()) location.reload(); }, { once: true });
  known.waiting.postMessage('begin');
}

/** Once all of it is there: keeps it. Tells whether that is for the first time. (Whether there is a newer one the browser asks by itself, on every visit.) */
export async function settle() {
  if (!able()) return false;
  const before = await navigator.serviceWorker.getRegistration();
  await navigator.serviceWorker.register('./sw.js');
  await navigator.serviceWorker.ready;
  if (matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches) navigator.storage?.persist?.(); // it is asked not to throw it away
  return !before?.active;
}
