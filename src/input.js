// Keys, mouse, touch, gamepad → what you want to do. Ways to look around: pointer lock after a
// click, dragging where the browser refuses the lock, a thumb on the right half, or a stick.

const KEYS = {
  KeyW: 'ahead', ArrowUp: 'ahead', KeyS: 'back', ArrowDown: 'back', KeyA: 'left', KeyD: 'right',
  ArrowLeft: 'turnLeft', ArrowRight: 'turnRight', ShiftLeft: 'run', ShiftRight: 'run',
  Digit0: 'vacuum', Numpad0: 'vacuum', KeyT: 'hurry',
  KeyE: 'dig', Space: 'dig', Enter: 'dig', KeyC: 'sit', KeyQ: 'stow', KeyF: 'finds', KeyM: 'mute',
};
// Of a gamepad, in the order in which every browser numbers them: A B X Y, the shoulders, the triggers, the two in the
// middle, both sticks pressed, and up and down on its cross
const BUTTONS = ['dig', 'run', 'finds', 'stow', 'hurry', 'hurry', 'run', 'dig', 'vacuum', 'mute', 'run', 'sit', 'sit', 'sit'];
const STICK = 56; // px of thumb travel for full speed

export function makeInput(hud, begin) {
  const held = new Set(), pressed = new Map(), fingers = new Map();
  const look = { turn: 0, tilt: 0 };
  let stick = null, drag = null, travelled = 0, going = false, refused = false, hurrying = null;
  const locked = () => document.pointerLockElement !== null;
  const middle = { x: 0, y: 0 }, once = new Set(['dig', 'sit', 'stow', 'finds', 'mute']);
  /** The first press only starts the walk. Later ones do `what`, at some place on the screen. */
  const press = (what, at = middle) => {
    if (going && what) pressed.set(what, at);
    begin(!going);
    going = true;
  };
  /** What a click or tap there means: a sign in the corner, or else dig. */
  const pressAt = ({ clientX: x, clientY: y }) =>
    press(hud.onPouch(x, y) ? 'finds' : hud.onSeat(x, y) ? 'sit' : 'dig', { x: 2 * x / innerWidth - 1, y: 1 - 2 * y / innerHeight });
  const turn = (dx, dy, rate) => { look.turn -= dx * rate; look.tilt -= dy * rate; };

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || !KEYS[e.code]) return;
    e.preventDefault();
    const what = KEYS[e.code];
    held.add(what);
    if (what !== 'vacuum' && !e.repeat) press(once.has(what) && what);
  });
  addEventListener('keyup', (e) => held.delete(KEYS[e.code]));
  addEventListener('blur', () => { held.clear(); fingers.clear(); stick = drag = null; hud.hold(null); });

  addEventListener('pointerdown', (e) => {
    travelled = 0;
    if (going && hud.onSun(e.clientX, e.clientY)) { hurrying = e.pointerId; held.add('hurry'); return; }
    if (e.pointerType === 'touch') fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, at: e.timeStamp });
    if (e.pointerType === 'touch' && e.clientX < innerWidth / 2 && !stick) {
      stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY };
      hud.hold(stick);
    } else if (!drag) {
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    }
  });
  // While locked, mouse events: not every browser fills in the movement on pointer events.
  addEventListener('mousemove', (e) => {
    // some report a wild jump right after locking
    if (locked() && Math.hypot(e.movementX, e.movementY) < 300) turn(e.movementX, e.movementY, 0.0022);
  });
  addEventListener('pointermove', (e) => {
    if (locked()) return;
    if (e.pointerType === 'mouse') hud.point({ x: e.clientX, y: e.clientY });
    if (stick?.id === e.pointerId) {
      stick.x = e.clientX;
      stick.y = e.clientY;
    } else if (drag?.id === e.pointerId) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      travelled += Math.hypot(dx, dy);
      turn(dx, dy, 0.0045);
      drag.x = e.clientX;
      drag.y = e.clientY;
    }
  });
  const release = (e) => {
    fingers.delete(e.pointerId);
    if (hurrying === e.pointerId) { hurrying = null; held.delete('hurry'); }
    if (stick?.id === e.pointerId) { stick = null; hud.hold(null); }
    if (drag?.id === e.pointerId) drag = null;
  };
  addEventListener('pointerup', (e) => {
    const down = fingers.get(e.pointerId);
    release(e);
    // a tap is short and stays where it is
    if (!down) return;
    if (e.timeStamp - down.at < 300 && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 12) pressAt(e);
    else press();
  });
  addEventListener('pointercancel', release);
  document.documentElement.addEventListener('pointerleave', () => hud.point(null));

  addEventListener('click', (e) => {
    if (e.pointerType === 'touch' || hud.touch || travelled > 6) return;
    if (locked()) return press('dig');
    if (refused) return pressAt(e);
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
    if (!refused) hud.say([{ text: 'drag to look    click to dig', y: 0.84, size: 10 }], 5);
    refused = true;
  });
  addEventListener('contextmenu', (e) => e.preventDefault());

  let down = [];
  /** What the sticks and buttons of a gamepad say, if there is one: [aside, ahead, turn, tilt], −1..1. */
  function pad() {
    let one;
    try { one = [...navigator.getGamepads()].find((some) => some?.mapping === 'standard'); } catch { /* not allowed here */ }
    if (!one) {
      if (down.length) { held.clear(); down = []; } // unplugged
      return [0, 0, 0, 0];
    }
    BUTTONS.forEach((what, n) => {
      const now = one.buttons[n]?.pressed;
      if (now === down[n]) return;
      down[n] = now;
      if (!once.has(what)) held[now ? 'add' : 'delete'](what);
      if (now) press(once.has(what) && what);
    });
    return one.axes.slice(0, 4).map((v) => Math.sign(v) * Math.max(0, (Math.abs(v) - 0.14) / 0.86)); // sticks never rest quite in the middle
  }

  const take = (what) => { const at = pressed.get(what); pressed.delete(what); return at; };
  return function read(dt) {
    const [x, y, turning, tilting] = pad(), axis = (plus, minus) => held.has(plus) - held.has(minus);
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
      hurry: held.has('hurry'),
      turn: look.turn + dt * (1.7 * axis('turnLeft', 'turnRight') - 2.6 * turning * Math.abs(turning)),
      tilt: look.tilt - 1.8 * dt * tilting * Math.abs(tilting),
      dig: take('dig'), sit: take('sit'), stow: take('stow'), finds: take('finds'), mute: take('mute'), // once per press, and where on the screen
    };
    look.turn = look.tilt = 0;
    return wish;
  };
}
