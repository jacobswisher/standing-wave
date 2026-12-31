// Keys, mouse, touch, gamepad → what you want to do. Ways to look around: pointer lock after a
// click, dragging where the browser refuses the lock, a thumb on the right half, or a stick. While you
// write in the sand (`hud.writes`), all of these move what you write with instead, and a finger on something that
// you hold up and can rub (`hud.rubs`) does that. One on your kite (`hud.leads`) leads it through the sky. Two of them,
// spread, bring closer what you look at: see spyglass.js.

const KEYS = {
  KeyW: 'ahead', ArrowUp: 'ahead', KeyS: 'back', ArrowDown: 'back', KeyA: 'left', KeyD: 'right',
  ArrowLeft: 'turnLeft', ArrowRight: 'turnRight', ShiftLeft: 'run', ShiftRight: 'run',
  Digit0: 'vacuum', Numpad0: 'vacuum', KeyT: 'hurry', KeyZ: 'glass',
  KeyE: 'dig', Space: 'dig', Enter: 'dig', KeyC: 'sit', KeyQ: 'stow', KeyF: 'finds', KeyK: 'kite', KeyM: 'mute', KeyB: 'blow', KeyP: 'card', Tab: 'chart', KeyN: 'chart', KeyJ: 'notes',
};
// Of a gamepad, in the order in which every browser numbers them: A B X Y, the shoulders, the triggers, the two in the
// middle, both sticks pressed, and up, down, left and right on its cross
const BUTTONS = ['dig', 'run', 'finds', 'stow', 'hurry', 'notes', 'glass', 'dig', 'vacuum', 'mute', 'run', 'chart', 'kite', 'sit', 'blow', 'card'];
const LEAFS = { blow: 'turnLeft', card: 'turnRight' }; // and what two of them do while you look into your notebook
const STICK = 56; // px of thumb travel for full speed
const BRIEF = 0.35; // s: who holds something longer has not just clicked on it
// Two fingers may bring things closer if they begin so near each other, as a share of the shorter side of the window: the thumbs of who walks and looks
// around are farther apart. They do once they have gone so far, px, and so much of that away from each other. And how much closer, if they spread to twice that.
const PINCH = 0.42, SURE = [16, 0.55], SPREAD = 1.5;

export function makeInput(hud, begin) {
  const held = new Set(), pressed = new Map(), fingers = new Map();
  const look = { turn: 0, tilt: 0 };
  let stick = null, drag = null, pressing = null, travelled = 0, going = false, refused = false, hurrying = null, kiting = null;
  let leads = false, since = 0, tugged = false; // whether the nib is on your kite, and since when, ms; whether its key was pressed since the last frame
  let settles = 0;               // s, for which a hand that has just rubbed something bare may swing on without turning your head
  let nib = null, wipes = false, path = []; // the finger that writes, whether two of them wipe, and where they went since the last frame: see `written`
  // The fingers on the map, or on your notebook; and how they have moved it since the last frame, px, how many times larger they have made it, and about where
  const grips = new Map(), charts = () => going && (hud.charts || hud.reads), still = () => ({ dx: 0, dy: 0, by: 1, x: 0, y: 0, down: false, locked: false });
  let leaf = still();
  // Those two fingers, whether they pinch, how many times closer they, or a wheel, have brought things since the last frame, and what: a place on the screen
  let pinch = null, sure = false, closer = 1, about = null;
  const middleOf = () => {
    const all = [...grips.values()], [x, y] = ['x', 'y'].map((k) => all.reduce((sum, one) => sum + one[k], 0) / all.length);
    return { x, y, far: all.reduce((sum, one) => sum + Math.hypot(one.x - x, one.y - y), 0) / all.length };
  };
  const writes = () => going && hud.writes, holds = () => going && hud.rubs;
  const rubs = ({ clientX: x, clientY: y }) => holds() && Math.hypot(x - hud.rubs.x, y - hud.rubs.y) < hud.rubs.r;
  const locked = () => document.pointerLockElement !== null;
  const grabs = ({ clientX, clientY }) => {
    const [x, y] = locked() ? [innerWidth / 2, innerHeight / 2] : [clientX, clientY];
    return going && hud.leads && Math.hypot(x - hud.leads.x, y - hud.leads.y) < hud.leads.r;
  };
  const hold = (what) => { held.add(what); tugged ||= what === 'kite'; };
  const middle = { x: 0, y: 0 }, once = new Set(['dig', 'sit', 'stow', 'finds', 'mute', 'blow', 'card', 'chart', 'notes', 'turnLeft', 'turnRight']);
  /** The first press only starts the walk. Later ones do `what`, at some place on the screen. */
  const press = (what, at = middle) => {
    if (going && what) pressed.set(what, at);
    begin(!going);
    going = true;
  };
  const placeOf = ({ clientX: x, clientY: y }) => ({ x: 2 * x / innerWidth - 1, y: 1 - 2 * y / innerHeight });
  /** What a click or tap there means: a sign in the corner, or else dig. */
  const signAt = ({ clientX: x, clientY: y }) => (hud.onPouch(x, y) ? 'finds' : hud.onSeat(x, y) ? 'sit' : hud.onWhistle(x, y) ? 'blow' : hud.onCard(x, y) ? 'card' : hud.onChart(x, y) ? 'chart' : hud.onNotes(x, y) ? 'notes' : null);
  const pressAt = (e) => press(signAt(e) ?? 'dig', placeOf(e));
  const turn = (dx, dy, rate) => { look.turn -= dx * rate; look.tilt -= dy * rate; };
  /** The finger that was here before, if both of them together may bring things closer. */
  function pinches({ pointerId, clientX: x, clientY: y, timeStamp }) {
    const [first] = [...fingers].filter(([id]) => id === stick?.id || id === drag?.id), side = Math.min(innerWidth, innerHeight);
    if (pinch || !first || fingers.size !== 2 || first[0] === pointerId) return null;
    const [id, { x: x0, y: y0, at }] = first, now = stick?.id === id ? stick : drag;
    if (hud.glass) return now;
    return Math.hypot(x - now.x, y - now.y) < PINCH * side && (now === drag || (timeStamp - at < 500 && Math.hypot(now.x - x0, now.y - y0) < 14)) ? now : null;
  }
  /** What one finger does that came down at x0, y0: on the left you walk with it, else you look around. While you look through the glass only a corner is left to walk with. */
  function lay({ id, x0, y0, x, y }, touches = true) {
    if (touches && !stick && x0 < innerWidth / 2 && (!hud.glass || y0 > 0.55 * innerHeight)) hud.hold(stick = { id, x0, y0, x, y });
    else drag ??= { id, x, y };
  }
  const apart = ([one, two]) => Math.max(24, Math.hypot(one.x - two.x, one.y - two.y));

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || !KEYS[e.code]) return;
    e.preventDefault();
    const what = KEYS[e.code];
    if (!e.repeat) hold(what);
    if (what !== 'vacuum' && !e.repeat) press(once.has(what) && what);
  });
  addEventListener('keyup', (e) => held.delete(KEYS[e.code]));
  addEventListener('blur', () => { held.clear(); fingers.clear(); grips.clear(); stick = drag = nib = pinch = null; wipes = false; path.push({ down: false }); hud.hold(null); });

  addEventListener('pointerdown', (e) => {
    travelled = 0;
    pressing = { x: e.clientX, y: e.clientY };
    if (going && hud.onSun(e.clientX, e.clientY)) { hurrying = e.pointerId; held.add('hurry'); return; }
    if (going && hud.onKite(e.clientX, e.clientY)) { kiting = e.pointerId; hold('kite'); return; }
    if (charts() && (locked() || !signAt(e))) {
      if (e.pointerType === 'touch') fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, at: e.timeStamp, wrote: grips.size > 0 }); // (no tap, if there is another)
      grips.set(e.pointerId, { x: e.clientX, y: e.clientY });
      return;
    }
    const wrote = writes() && (locked() || !signAt(e));
    if (e.pointerType === 'touch') fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, at: e.timeStamp, wrote });
    if (wrote) {
      wipes = nib !== null || e.button === 2; // a second finger, or the other button
      nib ??= e.pointerId;
      path.push({ ...(!locked() && placeOf(e)), down: !wipes, wipes });
      return;
    }
    if (nib === null && !locked() && rubs(e) && !signAt(e)) {
      nib = e.pointerId;
      path.push({ ...placeOf(e), down: true });
      return;
    }
    if (nib === null && !e.button && grabs(e) && !signAt(e)) {
      nib = e.pointerId;
      leads = true;
      since = e.timeStamp;
      path.push({ ...(!locked() && placeOf(e)), down: true });
      return;
    }
    const mine = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY }, other = e.pointerType === 'touch' ? pinches(e) : null;
    if (other) {
      pinch = [{ id: other.id, x0: other.x, y0: other.y, x: other.x, y: other.y, was: other === stick ? other : null }, mine];
      sure = false;
      stick = drag = null;
      hud.hold(null);
      for (const { id } of pinch) fingers.get(id).wrote = true;  // no tap, either of them
    } else if (!pinch) lay(mine, e.pointerType === 'touch');
  });
  // While locked, mouse events: not every browser fills in the movement on pointer events.
  addEventListener('mousemove', (e) => {
    // some report a wild jump right after locking
    if (!locked() || Math.hypot(e.movementX, e.movementY) > 300) return;
    if (charts()) {
      Object.assign(leaf, { locked: true, dx: leaf.dx + e.movementX, dy: leaf.dy + e.movementY, down: leaf.down || grips.size > 0 });
      if (hud.reads && grips.size) travelled += Math.hypot(e.movementX, e.movementY);
      return;
    }
    if (nib !== null) travelled += Math.hypot(e.movementX, e.movementY);
    if (writes() || holds() || leads) path.push({ dx: e.movementX, dy: e.movementY, down: nib !== null && !wipes, wipes });
    else turn(e.movementX, e.movementY, 0.0022);
  });
  addEventListener('pointermove', (e) => {
    if (locked()) return;
    if (pressing) {
      travelled += Math.hypot(e.clientX - pressing.x, e.clientY - pressing.y);
      pressing = { x: e.clientX, y: e.clientY };
    }
    if (e.pointerType === 'mouse') hud.point({ x: e.clientX, y: e.clientY });
    const grip = grips.get(e.pointerId);
    if (grip) {
      const before = middleOf();
      Object.assign(grip, { x: e.clientX, y: e.clientY });
      const { x, y, far } = middleOf();
      Object.assign(leaf, { down: true, dx: leaf.dx + x - before.x, dy: leaf.dy + y - before.y, x, y, by: leaf.by * (grips.size > 1 && before.far > 8 ? far / before.far : 1) });
      return;
    }
    const mine = pinch?.find(({ id }) => id === e.pointerId);
    if (mine) {                    // how far they are apart brings closer what is between them, and it goes where they go: see spyglass.js
      const far = apart(pinch), began = apart(pinch.map(({ x0, y0 }) => ({ x: x0, y: y0 })));
      Object.assign(mine, { x: e.clientX, y: e.clientY });
      if (sure) { closer *= (apart(pinch) / far) ** SPREAD; return; }
      const gone = pinch.reduce((sum, { x, y, x0, y0 }) => sum + Math.hypot(x - x0, y - y0), 0);
      if (gone < SURE[0]) return;
      sure = Math.abs(apart(pinch) - began) > SURE[1] * gone;
      if (sure) { closer *= (apart(pinch) / began) ** SPREAD; return; }
      const both = pinch;          // no, they are two thumbs that walk and look around
      pinch = null;
      for (const one of both) lay(one.was ? { ...one.was, x: one.x, y: one.y } : one);
      return;
    }
    if (nib === e.pointerId || (e.pointerType === 'mouse' && (writes() || (!drag && rubs(e))))) { // a browser may have bundled several into one
      const all = e.getCoalescedEvents?.() ?? [];
      for (const one of all.length ? all : [e]) path.push({ ...placeOf(one), down: nib !== null && !wipes, wipes });
    } else if (stick?.id === e.pointerId) {
      stick.x = e.clientX;
      stick.y = e.clientY;
    } else if (drag?.id === e.pointerId) {
      turn(e.clientX - drag.x, e.clientY - drag.y, 0.0045);
      drag.x = e.clientX;
      drag.y = e.clientY;
    }
  });
  const release = (e) => {
    fingers.delete(e.pointerId);
    grips.delete(e.pointerId);
    pressing = null;
    if (nib === e.pointerId) { nib = null; wipes = false; path.push({ down: false }); }
    if (hurrying === e.pointerId) { hurrying = null; held.delete('hurry'); }
    if (kiting === e.pointerId) { kiting = null; held.delete('kite'); }
    if (stick?.id === e.pointerId) { stick = null; hud.hold(null); }
    if (drag?.id === e.pointerId) drag = null;
    const left = pinch?.some(({ id }) => id === e.pointerId) && pinch.find(({ id }) => id !== e.pointerId);
    if (left) { pinch = null; drag = { ...left }; } // the other one looks around
  };
  addEventListener('pointerup', (e) => {
    const down = fingers.get(e.pointerId);
    release(e);
    // a tap is short and stays where it is
    if (!down || down.wrote) return;
    if (e.timeStamp - down.at < 300 && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 12) pressAt(e);
    else press();
  });
  addEventListener('pointercancel', release);
  addEventListener('wheel', (e) => {
    const { deltaY, deltaMode, ctrlKey, clientX, clientY } = e, by = Math.exp(-deltaY * (ctrlKey ? 0.009 : [0.0016, 0.05, 0.5][deltaMode])); // (two fingers that spread on a trackpad are told as that key and small steps)
    if (ctrlKey && going) e.preventDefault();
    if (charts()) Object.assign(leaf, { by: leaf.by * by, x: clientX, y: clientY, locked: locked() });
    else if (going) { closer *= Math.min(1.5, Math.max(1 / 1.5, by)) ** 1.7; about = locked() ? null : placeOf(e); }
  }, { passive: false });
  document.documentElement.addEventListener('pointerleave', () => hud.point(null));

  addEventListener('click', (e) => {
    if (e.pointerType === 'touch' || hud.touch || travelled > 6 || (leads && e.timeStamp - since > 1000 * BRIEF) || (writes() && (locked() || (refused && !signAt(e))))) return;
    if (locked()) return press('dig');
    if (refused || charts()) return pressAt(e);
    press();
    try { document.body.requestPointerLock()?.catch?.(() => {}); } catch { refused = true; }
  });
  document.addEventListener('pointerlockchange', () => {
    drag = null;
    if (locked()) { hud.point(null); return; }
    going = false; // Escape: a pause
    hud.greet();
  });
  document.addEventListener('pointerlockerror', () => {
    if (!refused) hud.say({ text: 'drag to look, click to dig' }, 5);
    refused = true;
  });
  addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('mousedown', ({ button }) => { if (button === 2 && !writes() && !charts()) held.add('glass'); });
  addEventListener('mouseup', ({ button }) => { if (button === 2) held.delete('glass'); });

  let down = [];
  /** What the sticks and buttons of a gamepad say, if there is one: [aside, ahead, turn, tilt], −1..1. */
  function pad() {
    let one;
    try { one = [...navigator.getGamepads()].find((some) => some?.mapping === 'standard'); } catch { /* not allowed here */ }
    if (!one) {
      if (down.length) { held.clear(); down = []; } // unplugged
      return [0, 0, 0, 0];
    }
    BUTTONS.forEach((usual, n) => {
      const what = (hud.reads && LEAFS[usual]) || usual;
      const now = one.buttons[n]?.pressed;
      if (now === down[n]) return;
      down[n] = now;
      if (now) hold(what); else for (const one of [what, usual, LEAFS[usual]]) held.delete(one);
      if (now) press(once.has(what) && what);
    });
    return one.axes.slice(0, 4).map((v) => Math.sign(v) * Math.max(0, (Math.abs(v) - 0.14) / 0.86)); // sticks never rest quite in the middle
  }

  const take = (what) => { const at = pressed.get(what); pressed.delete(what); return at; };
  let keyed = false, pulled = false;
  /**
   * Where what you write with went since the last frame, in order: { x, y } is a place on the screen, −1..1 each way, { dx, dy }
   * px from where it was, and `down` tells whether it is pressed into the sand then, `wipes` whether you smooth it instead. A
   * key or button that would dig writes, too. The same goes for a finger that rubs, only that nothing needs to be pressed, and
   * for one that leads your kite. The key for that leads it, too, while you hold it and turn.
   */
  function written(turning, tilting, dt) {
    const went = path, was = keyed;
    path = [];
    keyed = held.has('dig');
    const led = leads, pulls = hud.flies === 1 && held.has('kite') && (turning || tilting);
    leads = nib !== null && leads;
    if (!writes() && !holds() && !led && !pulls && !pulled) return null;
    if (turning || tilting) went.push({ dx: 560 * dt * turning, dy: 560 * dt * tilting, down: keyed || nib !== null || pulls });
    if (keyed !== was || (pulled && !held.has('kite'))) went.push({ down: keyed });
    pulled = Boolean(pulls) || (pulled && held.has('kite'));
    return went;
  }
  return function read(dt) {
    let [x, y, turning, tilting] = pad();
    const axis = (plus, minus) => held.has(plus) - held.has(minus), open = charts();
    if (open) {                    // the right stick moves the ring on the map, and what else would hurry you brings it closer, or away
      const closer = held.has('hurry') - (held.has('run') || held.has('glass'));
      if (closer && !leaf.x) Object.assign(leaf, { x: innerWidth / 2, y: innerHeight / 2 });
      leaf.by *= Math.exp(1.4 * dt * closer);
      if (turning || tilting) { leaf.locked = true; leaf.dx += 520 * dt * turning; leaf.dy += 520 * dt * tilting; }
      turning = tilting = 0;
    }
    settles = holds() && (locked() || turning || tilting) ? 0.6 : Math.max(0, settles - dt);
    const went = written(turning, tilting, dt), looks = writes() || settles ? 0 : 1, eyes = went ? 0 : 1; // the right stick either looks or rubs
    let ahead = axis('ahead', 'back') - y, aside = axis('right', 'left') + x;
    let run = held.has('run');
    if (stick) {
      ahead += (stick.y0 - stick.y) / STICK;
      aside += (stick.x - stick.x0) / STICK;
      run ||= Math.hypot(ahead, aside) > 1.7;
    }
    const over = Math.max(1, Math.hypot(ahead, aside));
    const wish = {
      ahead: ahead / over, aside: aside / over, run,
      vacuum: held.has('vacuum') || fingers.size > 2, // "0", or three fingers
      hurry: held.has('hurry') && !open, kite: held.has('kite') || tugged,
      closer: open ? 1 : closer, glass: held.has('glass') && !open, pinches: Boolean(pinch && sure), // see spyglass.js
      about: pinch && sure ? placeOf({ clientX: (pinch[0].x + pinch[1].x) / 2, clientY: (pinch[0].y + pinch[1].y) / 2 }) : about,
      turn: looks * (look.turn + dt * ((hud.reads ? 0 : 1.7) * axis('turnLeft', 'turnRight') - 2.6 * eyes * turning * Math.abs(turning))),
      tilt: looks * (look.tilt - 1.8 * dt * eyes * tilting * Math.abs(tilting)),
      nib: went,
      dig: take('dig'), sit: take('sit'), stow: take('stow'), finds: take('finds'), mute: take('mute'), blow: take('blow'), card: take('card'), chart: take('chart'), notes: take('notes'), // once per press, and where on the screen
      page: Boolean(take('turnRight')) - Boolean(take('turnLeft')), leaf: open ? { ...leaf, down: leaf.down || grips.size > 0 } : null, // (a quick finger may have come and gone since the last frame)
    };
    look.turn = look.tilt = 0;
    leaf = still();
    closer = 1;
    about = null;
    tugged = false;
    return wish;
  };
}
