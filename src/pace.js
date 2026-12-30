const KEY = 'standing-wave fine';

/**
 * Finds the resolution this device can keep up with: `quality`, `finest()` or less, which is 1 or less. It begins with
 * what it has found the last time.
 *
 * Every second or two it looks at the typical frame. If that is too slow, the resolution is
 * cut by as much as would do if pixels were all that costs time. If a cut does not help,
 * something else sets the pace (a 30 Hz power saver, say): it is taken back and left at that.
 * After a good while a higher resolution gets another try, ever more rarely if it fails.
 */
export function makePace(finest = () => 1) {
  let laps, spent, warm, settled; // the round being timed; whether to go on at all
  let cut, before;                // the last cut, and the typical frame that led to it
  let good, patience, proven;     // good rounds in a row; how many earn a try; what to fall back to
  let kept = 1;                   // what the next visit begins with

  /** Keeps what it has found. */
  function keep() {
    if (proven || pace.quality === kept) return;
    kept = pace.quality;
    try { localStorage.setItem(KEY, kept.toFixed(3)); } catch { /* so it will have to look for it again */ }
  }

  function judge(slow, typical) {
    if (!warm) {                  // the first round is all start-up noise
      warm = true;
    } else if (proven) {          // this round was a try
      if (slow) {
        pace.quality = proven;
        patience *= 4;
      }
      proven = 0;
    } else if (!slow) {
      before = Infinity;
      if (pace.quality < finest() && ++good === patience) {
        proven = pace.quality;
        pace.quality = Math.min(finest(), proven * 1.25);
        good = 0;
      }
    } else if (typical > before * 0.93) {
      pace.quality /= cut;
      settled = true;
    } else {
      before = typical;
      cut = Math.max(0.5, Math.sqrt(0.016 / typical));
      pace.quality *= cut;
      good = 0;
      settled = pace.quality < 0.35;
    }
  }

  const pace = {
    quality: 1,

    /** Starts over, for a window of quite another size. */
    restart() {
      pace.quality = finest();
      patience = 12;
      pace.look();
    },

    /** Looks again from here, even if it had given up. */
    look() {
      laps = [];
      spent = good = proven = 0;
      warm = settled = false;
      before = Infinity;
      cut = 1;
    },

    /** One frame took this many seconds. */
    lap(seconds) {
      if (settled) return;
      laps.push(seconds);
      spent += seconds;
      if (laps.length < 5 || (laps.length < 50 && spent < 2)) return;
      const typical = laps.sort((a, b) => a - b)[laps.length >> 1];
      judge(typical > 0.021, typical);
      keep();
      laps = [];
      spent = 0;
    },
  };
  pace.restart();
  try { kept = Math.min(1, Math.max(0.3, Number(localStorage.getItem(KEY)) || 1)); } catch { /* it has never been here */ }
  pace.quality = Math.min(pace.quality, kept);
  return pace;
}
