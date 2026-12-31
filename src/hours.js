import { emission, film } from './light.js';
import { scatter, TAU } from './psi.js';
import { weather } from './weather.js';
import { moonsAt, WANDERERS } from './wanderers.js';
import { shared } from './world.js';

// The hours. Sun, moon and stars turn about one pole. The sun lingers where it is low: golden light
// lasts five minutes, evening and morning, and so does the night in between.
//
// From noon to night the light falls to a thirtieth, and your eyes open to make up for it. That is why
// lamps and surf seem to start glowing: they always do, it only takes the dark to see it.

export const DAY = 1600;                          // s
const LINGER = 0.45;                              // 0.5 would stop the sun
const LATITUDE = TAU / 8, SUMMER = 0.14;          // radians; the sun's height above the equator
export const EVENING = 0.677 * DAY;               // when a first visit begins
const MONTH = 4.7 * DAY;                          // the moon runs further ahead of being full, and falls back
const HURRY = 45;                                 // times as fast
const DARK = 222;                                 // s before and after midnight

// North is down the x axis, east down the z axis: whoever faces the setting sun has north on their right.
const POLE = [Math.cos(LATITUDE), Math.sin(LATITUDE), 0];
const NOON = [-Math.sin(LATITUDE), Math.cos(LATITUDE), 0], WEST = [0, 0, -1];

/** The direction of something that stood at its highest `turned` radians ago. */
const heaven = (turned, above) => POLE.map((p, i) =>
  Math.sin(above) * p + Math.cos(above) * (Math.cos(turned) * NOON[i] + Math.sin(turned) * WEST[i]));

/** From 0 to 1 as x goes from a to b, like a swell. */
const swell = (x, a, b) => Math.sin(TAU / 4 * Math.min(1, Math.max(0, (x - a) / (b - a)))) ** 2;

/** Northern lights, on some nights: how much there is of them, and how wild they are. Both from 0 to 1. */
export function storm(time) {
  const night = Math.round(time / DAY), x = (time - night * DAY) / DARK;
  if (scatter(night * 2.7 + 55) > 0.36) return [0, 0];
  const breaks = -0.3 + 0.3 * scatter(night * 5.3 + 1);           // when the quiet arc breaks up
  return [swell(x, -0.9, -0.62) * (1 - swell(x, 0.66, 0.92)), swell(x, breaks, breaks + 0.16) * (1 - 0.85 * swell(x, breaks + 0.35, breaks + 0.85))];
}

/** Mist, on some mornings: how dense it is, from 0 to 1. It is there before the sun, and goes when that stands high. */
export function mist(time) {
  const morning = Math.floor(time / DAY), since = time - morning * DAY;
  if (scatter(morning * 3.1 + 42) > 0.5) return 0;
  return swell(since, 190, 262) * (1 - swell(since, 470, 620));
}

export const hours = {
  time: EVENING,        // s since some midnight
  get tide() { return hours.time - EVENING; }, // the clock of the tides
  night: 0, mist: 0,    // 0..1
  rate: 1,

  /** Moves the sky on. */
  step(dt, hurry) {
    hours.rate += ((hurry ? HURRY : 1) - hours.rate) * (1 - Math.exp(-2.5 * dt));
    hours.time += dt * hours.rate;
    const { time } = hours, angle = TAU * time / DAY;
    const turned = angle + LINGER * Math.sin(2 * angle) - TAU / 2;
    const ahead = 0.4 + 0.3 * Math.sin(TAU * time / MONTH + 4);    // the moon, of being full
    const sun = heaven(turned, SUMMER), moon = heaven(turned - TAU / 2 + ahead, -0.8 * SUMMER);

    const high = sun[1], up = swell(high, -0.015, 0.06), day = swell(high, 0.14, 0.6);
    const sky = 1 / (1 + Math.exp(-45 * (high + 0.04)));           // what comes from all around
    const moonlight = (0.5 + 0.5 * Math.cos(ahead)) * swell(moon[1], 0, 0.22) * swell(-high, 0.03, 0.16);
    const fill = sky * (1 + 0.15 * day) + 0.03 + 0.02 * moonlight;
    weather.step(time);
    const clear = 1 - 0.94 * weather.gloom;                        // what heavy cloud leaves of the sun
    hours.mist = mist(time) * (1 - weather.gloom) * (1 - weather.soaked) * (1 - 0.9 * weather.fair);

    // one of them casts the shadows; they change places while neither does
    shared.uSun.value = sun;
    shared.uMoon.value = moon;
    shared.uWander.value = WANDERERS.flatMap(([behind, above]) => heaven(turned - behind, above));
    shared.uMoons.value = moonsAt(time);
    const [x, , z] = shared.uLamp.value = up ? sun : moon, low = Math.hypot(x, z);
    shared.uAcross.value = [z / low, -x / low];
    shared.uBeam.value = clear * (1 - 0.35 * hours.mist) * (up ? up * (1 + 0.35 * day) : 0.11 * moonlight);
    shared.uFill.value = fill * (1 - 0.25 * weather.gloom);
    shared.uHour.value = [day, 10 * Math.max(0, 0.03 - high), clear * moonlight, clear * up];
    // the lower the sun, the longer the way of its light through the air: it is gold, then red, and at last green
    const flash = clear * (1 - hours.mist) * swell(high, -0.0125, -0.009) * (1 - swell(high, -0.0065, -0.003));
    shared.uEmber.value = [1 - swell(high, -0.05, 0.1), clear * (2.4 + 23.6 * swell(high, 0, 0.1)) * swell(high, -0.02, 0),
      300 + 140 * (1 - clear * swell(high, -0.01, 0.12)), 5 * flash];
    shared.uStars.value = [0, 1, 2].flatMap((i) => [POLE[i],       // columns
      Math.cos(turned) * NOON[i] + Math.sin(turned) * WEST[i], Math.cos(turned) * WEST[i] - Math.sin(turned) * NOON[i]]);

    shared.uStorm.value = storm(time);
    shared.uPupil.value = 1 / (0.25 + 0.75 * Math.min(1, (1 - 0.4 * weather.gloom) * shared.uFill.value));
    hours.night = swell(1 - fill, 0.4, 0.97);
    shared.uSparkle.value = emission(483, 0.55);                    // what stirs in the sea by night
    const pale = film(640, 0.3), dim = 0.12 * pale[0] + 0.44 * (pale[1] + pale[2]);
    shared.uRods.value = [...pale.map((c) => (dim ? c / dim : 0)), 0.92 * hours.night];
    shared.uKeen.value = (0.35 + 0.15 * day) * (1 - hours.night);
  },
};
