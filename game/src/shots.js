// Cinder Circuit — deterministic screenshot scenes behind ?shot=start|play|surge|end.
// Each scene plays the real race forward from a fresh world, the player's car
// steered by the same racing-line autopilot, so every frame is what a real race
// looks like and the same seed always gives the same frame.
import { STEP, TOTAL_LAPS, FOLLOW_ZOOM, OVERVIEW_ZOOM, COUNTDOWN_SECONDS } from './config.js';
import { createGame, stepGame, SCREEN_TITLE, SCREEN_RACING } from './main.js';
import { drivePlayerAutopilot } from './ai.js';

const MAX_TICKS = 60 * 300;

/** Run ticks until `stop(game)` is true or the tick budget runs out. */
function runUntil(game, stop) {
  for (let i = 0; i < MAX_TICKS; i += 1) {
    stepGame(game, STEP);
    if (stop(game)) return true;
  }
  return false;
}

/** Fresh world + autopilot + racing screen, ready to simulate. */
function freshRace(game, boost) {
  const seed = game.seed;
  const keepInput = game.input;
  const keepAudio = game.audio;
  const fresh = createGame(seed);
  Object.assign(game, fresh);
  game.input = keepInput;
  game.audio = keepAudio;
  game.shotBoost = boost;
  game.autopilot = (car) => drivePlayerAutopilot(car, game.track, game.shotBoost);
  game.screen = SCREEN_RACING;
  game.camera = { x: game.player.x, y: game.player.y, scale: FOLLOW_ZOOM, mode: 'follow' };
  game.countdown = 0;
}

/** Gap in metres from the player to the car directly behind. */
function gapBehind(game) {
  const order = game.cars.slice().sort((a, b) => b.totalProgress - a.totalProgress);
  const i = order.indexOf(game.player);
  if (i <= 0 || i >= order.length) return Infinity;
  return game.player.totalProgress - order[i + 1].totalProgress;
}

/**
 * Set `game` to the named scene (start, play, surge or end; anything else is
 * start) and leave it ready for one drawFrame call.
 */
export function stageShot(name, game) {
  if (name === 'start') {
    const seed = game.seed;
    const keepInput = game.input;
    const keepAudio = game.audio;
    const fresh = createGame(seed);
    Object.assign(game, fresh);
    game.input = keepInput;
    game.audio = keepAudio;
    game.screen = SCREEN_TITLE;
    game.camera = { x: game.track.centre.x, y: game.track.centre.y, scale: OVERVIEW_ZOOM, mode: 'overview' };
    return;
  }
  if (name === 'play') {
    // Mid-race, lap 2, player chasing the pack: run slightly off the pace so
    // the rivals are ahead of the player when the frame is taken.
    freshRace(game, 0.97);
    runUntil(game, (g) => g.player.lap === 2 && g.player.s > g.track.length * 0.35);
    return;
  }
  if (name === 'surge') {
    // Final lap, player leading with a rival right behind, finish line ahead.
    // The frame is pulled back a little so the checkered line and the chaser
    // behind both fit in view. Smallest boost first: the closest race wins.
    const boosts = [1.04, 1.08, 1.13, 1.2, 1.35];
    for (const boost of boosts) {
      freshRace(game, boost);
      const reached = runUntil(game, (g) => g.player.lap === TOTAL_LAPS && g.player.s > g.track.length * 0.94);
      if (!reached) continue;
      const pos = game.positions.get(game.player);
      if (pos === 1) break;
    }
    const p = game.player;
    const order = game.cars.slice().sort((a, b) => b.totalProgress - a.totalProgress);
    const idx = order.indexOf(p);
    const chaser = idx >= 0 && idx + 1 < order.length ? order[idx + 1] : null;
    const cx = chaser ? p.x + (chaser.x - p.x) * 0.3 : p.x;
    const cy = chaser ? p.y + (chaser.y - p.y) * 0.3 : p.y;
    game.camera = { x: cx + p.vx * 0.3, y: cy + p.vy * 0.3, scale: 3.0, mode: 'follow' };
    return;
  }
  // end: the full race played out, player on top of the podium.
  const boosts = [1.10, 1.2, 1.32, 1.45];
  for (const boost of boosts) {
    freshRace(game, boost);
    const finished = runUntil(game, (g) => g.player.finished);
    if (!finished) continue;
    if ((game.positions.get(game.player) || 9) === 1) return;
  }
}
