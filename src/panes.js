import { vacuum } from './psi.js';

const LARGE = 1e5; // pixels: whoever has more of them gives them back while there is nothing to be seen

/**
 * Above the world hang panes of glass, each with one thing on it: words, a sign, the rings around your thumb. A pane is
 * no larger than that, and painted again only when the thing looks different. One sheet as large as the screen, painted
 * sixty times a second, was as much work for a phone as all the animals together.
 */
export function makePane() {
  const canvas = document.createElement('canvas'), ink = canvas.getContext('2d');
  let looks = null, place = '';
  Object.assign(canvas.style, { display: 'none', willChange: 'transform' });
  return {
    canvas,

    /**
     * Shows something at x, y, px. `box`: how far it reaches from there to the left, up, to the right and down.
     * `look`: whatever decides what it looks like. `paint(ink, dpr)` paints it, around 0, 0. `turned`: how the pane is, by its middle.
     */
    show(x, y, box, look, paint, turned = '') {
      const [left, up, right, down] = box, at = `translate(${x - left}px, ${y - up}px) ${turned}`;
      if (at !== place) canvas.style.transform = place = at;
      const dpr = Math.min(devicePixelRatio, 2), now = `${vacuum.amplitude.toFixed(3)} ${dpr} ${box} ${look}`;
      if (now === looks) return;
      if (looks === null) canvas.style.display = '';
      looks = now;
      const [wide, high] = [left + right, up + down], [w, h] = [wide, high].map((v) => Math.round(v * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        Object.assign(canvas, { width: w, height: h });
        Object.assign(canvas.style, { width: `${wide}px`, height: `${high}px` });
      }
      ink.setTransform(dpr, 0, 0, dpr, left * dpr, up * dpr);
      ink.clearRect(-left, -up, wide, high);
      ink.lineCap = ink.lineJoin = 'round';
      paint(ink, dpr);
    },

    hide() {
      if (looks === null) return;
      canvas.style.display = 'none';
      if (canvas.width * canvas.height > LARGE) canvas.width = canvas.height = 0;
      looks = null;
    },
  };
}

/** A needle: a wave on a string with a knot in its middle. The half that points north is dark. */
export function needle(ink, x, y, reach, turn, colour) {
  for (const north of [false, true]) {
    ink.beginPath();
    for (let n = 0; n <= 24; n++) {
      const s = Math.PI * (n / 24 - 0.5) + (north ? 0 : Math.PI), side = 0.21 * reach * Math.sin(2 * s), up = reach * Math.cos(s);
      ink[n ? 'lineTo' : 'moveTo'](x + side * Math.cos(turn) + up * Math.sin(turn), y + side * Math.sin(turn) - up * Math.cos(turn));
    }
    ink.closePath();
    if (north) { ink.fillStyle = colour(0.95); ink.fill(); }
    ink.lineWidth = 1.2;
    ink.strokeStyle = colour(0.95);
    ink.stroke();
  }
}
