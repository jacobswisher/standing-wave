// Into the sea: how far you get, that you always get back, and that nothing on the beach lies beyond it.
globalThis.matchMedia = () => ({ matches: false });
const [{ ashore, DEEP, EYE, makeWalker }, { land, shared }, { tideAt }, { placesNear }, { ledgesNear }, { scatter }] = await Promise.all(['walker', 'world', 'water', 'places', 'ledges', 'psi'].map((name) => import(`../src/${name}.js`)));

let failed = 0;
const check = (name, ok, detail = '') => {
  failed += !ok;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail && ` (${detail})`}`);
};
const DT = 1 / 30, HIGH = 480, LOW = 160, sand = () => -Infinity;
const deep = () => shared.uTide.value - land.at(0, 0)[0], median = (all) => all.sort((a, b) => a - b)[all.length >> 1];

/** So many seconds of a walk down into the water, or up out of it; `each(you)` sees every step. */
function walk({ you, step }, seconds, way, tide, each = () => {}, floor = sand, wish = {}) {
  for (let t = 0; t < seconds; t += DT) {
    const [, gx, gz] = land.at(0, 0);
    if (way && Math.hypot(gx, gz) > 1e-4) you.yaw = Math.atan2(way * gx, way * gz);
    step({ turn: 0, tilt: 0, ahead: way ? 1 : 0, aside: 0, ...wish }, DT, t, typeof tide === 'function' ? tide(t) : tide, [], floor);
    each(you);
  }
}

const speeds = [[], [], [], []];
let most = 0, least = 9, stopped = 0, went = 0, back = 0;
for (let n = 0; n < 40; n++) {
  const from = { x: 500 * (scatter(3.1 * n) - 0.5), z: 348 + 500 * (scatter(5.7 * n) - 0.5), yaw: 0 }, one = makeWalker(ashore(from));
  walk(one, 60, 1, HIGH, (you) => {
    const now = deep();
    most = Math.max(most, now);
    least = Math.min(least, you.eye - shared.uTide.value);
    if (now > 0 && you.held === 0 && you.pace > 0.05) speeds[Math.min(3, Math.floor(now / 0.35))].push(you.pace);
  }, sand, { run: n % 2 });
  const { you } = one, was = deep();
  if (you.held > 1) stopped++;
  if (was < 0.6) continue;
  went++;
  walk(one, 45, -1, HIGH);
  const [, gx, gz] = land.at(0, 0);
  if (deep() < 0.5 * was || Math.hypot(gx, gz) < 0.01) back++; // or up on a bank
}
check('the water gets so deep that you do not get any farther', stopped > 8 && most < DEEP + 0.05 && most > DEEP - 0.05, `up to ${most.toFixed(2)} m, ${stopped} of 40 were stopped by it`);
check('your eyes stay above it', least > 0.25, `${(100 * least).toFixed(0)} cm`);
const slow = speeds.map(median);
check('the deeper it gets, the slower you go', slow.every((v, n) => !n || v < slow[n - 1]), slow.map((v) => v.toFixed(1)).join(', ') + ' m/s');
check('whoever went in gets out again', back === went, `${back} of ${went}`);

{ // the tide comes in around somebody who stands as far out as they get
  const one = makeWalker({ x: -14, z: 330, yaw: 0 }), { you } = one;
  walk(one, 60, 1, LOW);
  const { x, z } = you, before = deep();
  let worst = 0;
  walk(one, 320, 0, (t) => LOW + t, () => { worst = Math.max(worst, deep()); });
  check('if the tide comes in around you, it carries you back', before > DEEP - 0.05 && worst < DEEP + 0.05 && Math.hypot(you.x - x, you.z - z) > 0.3, `${Math.hypot(you.x - x, you.z - z).toFixed(1)} m, never deeper than ${worst.toFixed(2)} m`);
}

{ // boards out over a lagoon, 2 m wide, from where you stand 1.2 m deep, 14 m on towards the middle
  const along = (you) => (dx, dz) => (Math.abs(you.x + dx + 12.3) < 1 && you.z + dz < 332 && you.z + dz > 306 ? 0.8 : -Infinity);
  const one = makeWalker({ x: -12.3, z: 330, yaw: 0 }), { you } = one, floor = along(you);
  one.step({ turn: 0, tilt: 0, ahead: 0, aside: 0 }, DT, 0, HIGH, [], sand);
  you.eye = 0.8 + EYE;            // up there
  walk(one, 1, 0, HIGH, undefined, floor);
  let off = 0;
  walk(one, 16, 0, HIGH, ({ aloft }) => { off += !aloft; }, floor, { ahead: 1 });
  const end = [you.x, you.z], under = HIGH && tideAt(HIGH) - land.survey(...end)[0];
  walk(one, 6, 0, HIGH, ({ aloft }) => { off += !aloft; }, floor, { ahead: 0.4, aside: 1 });
  check('from a jetty you do not step into deep water', under > DEEP && !off && end[1] < 307 && you.held > 0.5, `${under.toFixed(1)} m of it at its end`);
}

{ // somebody who was out there when they left, as you once could
  const out = [{ x: -8.8, z: 272 }, { x: -52.8, z: 276 }].map((at) => { const to = ashore({ ...at, yaw: 1 }); return [-land.survey(at.x, at.z)[0], -land.survey(to.x, to.z)[0], Math.hypot(to.x - at.x, to.z - at.z)]; });
  check('and nobody begins there', out.every(([was, is, far]) => was > 3 && is < 0.2 && far < 80), out.map(([was, , far]) => `${was.toFixed(1)} m deep, ${far.toFixed(0)} m away`).join('; '));
}

{ // at high tide, on foot, from where you begin
  const GRID = 2, HALF = 420, N = 2 * HALF / GRID + 1, X = -16.8, Z = 348, high = new Float32Array(N * N), been = new Uint8Array(N * N), tide = tideAt(HIGH);
  for (let n = 0; n < N * N; n++) high[n] = land.survey(X - HALF + GRID * Math.floor(n / N), Z - HALF + GRID * (n % N))[0];
  const queue = [(N * N - 1) / 2];
  been[queue[0]] = 1;
  for (const n of queue) for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const i = Math.floor(n / N) + di, j = n % N + dj, next = i * N + j;
    if (i < 0 || j < 0 || i >= N || j >= N || been[next] || tide - high[next] > DEEP - 0.15) continue;
    been[next] = 1;
    queue.push(next);
  }
  let dry = 0, cut = 0;
  for (let n = 0; n < N * N; n++) if (high[n] > tide) { dry++; cut += !been[n]; }
  const near = ({ x, z }) => { const i = Math.round((x - X + HALF) / GRID), j = Math.round((z - Z + HALF) / GRID); return [-1, 0, 1].some((a) => [-1, 0, 1].some((b) => been[(i + a) * N + j + b])); };
  const all = [...placesNear(X, Z, HALF - 10), ...ledgesNear(X, Z, HALF - 10)], missed = all.filter((one) => !near(one));
  check('everything there is can be reached on foot', cut < 0.002 * dry && !missed.length && all.length > 12, `${(100 * cut / dry).toFixed(2)} % of the dry land cut off, ${all.length - missed.length} of ${all.length} places reached`);
}
process.exit(failed ? 1 : 0);
