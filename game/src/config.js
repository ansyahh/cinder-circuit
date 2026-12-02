// Cinder Circuit — shared tuning constants. No browser globals here.
export const CANVAS_WIDTH = 1280;
export const CANVAS_HEIGHT = 720;
export const TOTAL_LAPS = 3;
export const TRACK_WIDTH = 16;
export const RUNOFF_WIDTH = 9;
export const STEP = 1 / 60;

// Car roster: the player car first, then the three rivals. Each rival drives a
// little differently (top speed vs acceleration) so the field feels varied.
export const CAR_DEFS = [
  { name: 'Amber', color: '#ffb020', dark: '#c47f00', topSpeed: 62, accel: 24, grip: 8.5, isPlayer: true },
  { name: 'Crimson', color: '#e8352c', dark: '#9e1d16', topSpeed: 63.5, accel: 22, grip: 8.0, isPlayer: false },
  { name: 'Teal', color: '#12b5a5', dark: '#0a7a70', topSpeed: 60, accel: 26, grip: 9.0, isPlayer: false },
  { name: 'Violet', color: '#7b5cff', dark: '#4d34c2', topSpeed: 61.5, accel: 23, grip: 8.2, isPlayer: false },
];

export const CAR_LENGTH = 4.6;
export const CAR_WIDTH = 2.2;

// Camera zoom (pixels per metre) when following a car, and when framing the
// whole circuit for the title / results screens.
export const FOLLOW_ZOOM = 4.4;
export const OVERVIEW_ZOOM = 1.02;

export const COUNTDOWN_SECONDS = 3.2;

// Deterministic pseudo-random generator (mulberry32) for decorations and shots.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

// Shortest signed angle from `from` to `to`, in (-PI, PI].
export function angleDiff(to, from) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d <= -Math.PI) d += Math.PI * 2;
  return d;
}

export function formatLapTime(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  const whole = Math.floor(s);
  const ms = Math.floor((s - whole) * 1000);
  return `${m}:${String(whole).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

export function ordinal(n) {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}
