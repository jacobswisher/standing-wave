import { TAU } from './psi.js';
import { shared } from './world.js';

// The weather: three slow waves. Where their crests meet a shower comes in, as on the first evening, and
// after that every quarter of an hour or so. The cloud comes first, then the rain. Then the sky clears on
// the side of the sun while it still rains on the other, and there you see a rainbow.

const WAVES = [[0.4, 700], [0.35, 430], [0.25, 270]];     // how much each counts, and its period, s
const MEET = 1243;                                        // s on the clock of hours.js, when all three crest
const AHEAD = 20, BEHIND = 40;                            // s by which cloud leads the rain, and lingers opposite the sun
const DRY = 170;                                          // s for sun and wind to dry the sand
export const SOAK = 1.6;                                  // so many times as wet as it rains is the sand at once

/** How far all three crest at some time, at most 1. */
export const front = (time) => WAVES.reduce((sum, [share, period]) => sum + share * Math.cos(TAU * (time - MEET) / period), 0);
/** From 0 to 1 as x goes from a to b, like a swell. */
const swell = (x, a, b) => Math.sin(TAU / 4 * Math.min(1, Math.max(0, (x - a) / (b - a)))) ** 2;
const raining = (time) => swell(front(time), 0.58, 0.86);

/** How it is at some time. All from 0 to 1. */
export function forecast(time) {
  let soaked = 0;                                         // of the sand, by the rain of the last minutes
  for (let ago = 0; ago < DRY; ago += 10) soaked = Math.max(soaked, Math.min(1, SOAK * raining(time - ago)) * (1 - ago / DRY));
  const gloom = swell(front(time + AHEAD), 0.32, 0.7);    // heavy cloud overhead
  return { gloom, beyond: swell(front(time - BEHIND), 0.36, 0.7), rain: raining(time), soaked };
}

export const weather = {
  gloom: 0, beyond: 0, rain: 0, soaked: 0,
  fair: 0,                                                // how good a wind there is that you walked for (see wonder.js)

  step(time) {
    const { gloom, beyond, rain, soaked } = Object.assign(weather, forecast(time));
    shared.uWeather.value = [gloom, Math.max(gloom, beyond), rain, soaked];
  },
};
