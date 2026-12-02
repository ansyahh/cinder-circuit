// Cinder Circuit — track geometry: a closed Catmull-Rom loop through a hand-picked
// set of control points (one long straight, one hairpin, S-curves, one fast sweeper),
// plus lap / checkpoint logic built on distance-along-track.
import { TRACK_WIDTH, RUNOFF_WIDTH, makeRng, clamp } from './config.js';

// Hand-drawn control points (metres, y grows downwards). The loop runs clockwise:
// long start straight along the bottom, hairpin at the east end, S-curves across
// the north, and a fast downhill sweeper back to the straight.
const CONTROL_POINTS = [
  [150, 520], [430, 545], [690, 505], [845, 425], [885, 300], [815, 195],
  [655, 145], [520, 175], [465, 280], [375, 325], [295, 255], [180, 195],
  [118, 300], [102, 425],
];

const SAMPLES_PER_SEGMENT = 110;

function catmullRomPoint(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  const x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t
    + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2
    + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
  const y = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t
    + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2
    + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
  return [x, y];
}

/** Build the sampled centreline, tangents, normals, decorations and bounds. */
export function buildTrack(seed) {
  const n = CONTROL_POINTS.length;
  const raw = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = CONTROL_POINTS[(i - 1 + n) % n];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % n];
    const p3 = CONTROL_POINTS[(i + 2) % n];
    for (let k = 0; k < SAMPLES_PER_SEGMENT; k += 1) {
      raw.push(catmullRomPoint(p0, p1, p2, p3, k / SAMPLES_PER_SEGMENT));
    }
  }
  const count = raw.length;
  const points = [];
  let length = 0;
  for (let i = 0; i < count; i += 1) {
    const a = raw[i];
    const b = raw[(i + 1) % count];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const seg = Math.hypot(dx, dy);
    points.push({ x: a[0], y: a[1], s: length, tx: 0, ty: 0, nx: 0, ny: 0 });
    length += seg;
  }
  for (let i = 0; i < count; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % count];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    a.tx = dx / len;
    a.ty = dy / len;
    a.nx = -a.ty;
    a.ny = a.tx;
  }
  let minX = Infinity; let maxX = -Infinity; let minY = Infinity; let maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  const track = {
    points, length, width: TRACK_WIDTH, runoff: RUNOFF_WIDTH,
    bounds: { minX, maxX, minY, maxY },
    centre: { x: (minX + maxX) / 2, y: (minY + maxY) / 2 },
    start: { x: points[0].x, y: points[0].y, angle: Math.atan2(points[0].ty, points[0].tx) },
    decor: makeDecorations(points, seed),
  };
  return track;
}

/** Trees, bushes and grandstands placed off the racing surface, seeded. */
function makeDecorations(points, seed) {
  const rng = makeRng(seed * 7919 + 13);
  const trees = [];
  const bushes = [];
  for (let i = 0; i < 90; i += 1) {
    const p = points[Math.floor(rng() * points.length)];
    const side = rng() > 0.5 ? 1 : -1;
    const off = TRACK_WIDTH / 2 + RUNOFF_WIDTH + 6 + rng() * 55;
    const x = p.x + p.nx * side * off + (rng() - 0.5) * 20;
    const y = p.y + p.ny * side * off + (rng() - 0.5) * 20;
    trees.push({ x, y, r: 3.5 + rng() * 4 });
  }
  for (let i = 0; i < 60; i += 1) {
    const p = points[Math.floor(rng() * points.length)];
    const side = rng() > 0.5 ? 1 : -1;
    const off = TRACK_WIDTH / 2 + 2 + rng() * 8;
    bushes.push({ x: p.x + p.nx * side * off, y: p.y + p.ny * side * off, r: 1.5 + rng() * 2 });
  }
  // Two grandstands beside the start straight (south side) and the hairpin.
  const stands = [
    { x: 430, y: 585, w: 150, h: 26, angle: 0.05 },
    { x: 905, y: 300, w: 26, h: 110, angle: 0 },
  ];
  return { trees, bushes, stands };
}

/** Centreline point at distance `s` along the track (wraps around). */
export function pointAtDistance(track, s) {
  const count = track.points.length;
  const wrapped = ((s % track.length) + track.length) % track.length;
  // Binary search on the cumulative distances.
  let lo = 0; let hi = count - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (track.points[mid].s <= wrapped) lo = mid; else hi = mid - 1;
  }
  const a = track.points[lo];
  const b = track.points[(lo + 1) % count];
  const segLen = (b.s - a.s + track.length) % track.length || 1;
  const t = clamp((wrapped - a.s) / segLen, 0, 1);
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    tx: a.tx, ty: a.ty, nx: a.nx, ny: a.ny,
    angle: Math.atan2(a.ty, a.tx),
    index: lo, s: wrapped,
  };
}

/**
 * Nearest centreline sample to (x, y). Searches a window around `hintIndex`
 * (cars move a little per tick) and falls back to a full scan when far away.
 * Returns { index, s, lateral, dist } where lateral is signed metres off-centre.
 */
export function nearestOnTrack(track, x, y, hintIndex) {
  const count = track.points.length;
  const pts = track.points;
  let best = -1;
  let bestD2 = Infinity;
  const search = (i) => {
    const p = pts[i];
    const dx = x - p.x; const dy = y - p.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) { bestD2 = d2; best = i; }
  };
  if (Number.isFinite(hintIndex)) {
    const window = 140;
    for (let k = -window; k <= window; k += 1) {
      search(((hintIndex + k) % count + count) % count);
    }
    if (bestD2 < 45 * 45) {
      const p = pts[best];
      const lateral = (x - p.x) * p.nx + (y - p.y) * p.ny;
      return { index: best, s: p.s, lateral, dist: Math.sqrt(bestD2) };
    }
  }
  for (let i = 0; i < count; i += 1) search(i);
  const p = pts[best];
  const lateral = (x - p.x) * p.nx + (y - p.y) * p.ny;
  return { index: best, s: p.s, lateral, dist: Math.sqrt(bestD2) };
}

/**
 * Advance a car's lap bookkeeping from its current distance-along-track.
 * A lap counts only after the car passed the halfway checkpoint, so a car
 * spinning back across the line cannot farm laps.
 */
export function updateLapProgress(car, track, now) {
  const near = nearestOnTrack(track, car.x, car.y, car.trackIndex);
  car.trackIndex = near.index;
  const prevS = car.s;
  car.s = near.s;
  car.lateral = near.lateral;
  // Halfway checkpoint: crossed going forward through the middle of the lap.
  if (prevS < track.length / 2 && car.s >= track.length / 2) car.passedMid = true;
  // Start-line crossing counts as a lap only after the halfway checkpoint,
  // so the grid (which sits just behind the line) never farms a free lap.
  if (prevS > track.length * 0.75 && car.s < track.length * 0.25 && car.passedMid) {
    car.lap += 1;
    car.passedMid = false;
    const lapTime = now - car.lapStart;
    car.lapStart = now;
    if (car.lap > 1) {
      car.lapTimes.push(lapTime);
      if (lapTime < car.bestLap) car.bestLap = lapTime;
    }
    car.justCrossed = true;
  }
  car.totalProgress = (car.lap - 1) * track.length + car.s;
}
