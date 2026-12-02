// Cinder Circuit — game state machine and loop: title → countdown → racing →
// paused / finished. Also the browser entry point: wires the canvas, the input
// and the ?shot= query used for deterministic screenshots.
import {
  CANVAS_WIDTH, CANVAS_HEIGHT, TOTAL_LAPS, STEP, CAR_DEFS,
  FOLLOW_ZOOM, OVERVIEW_ZOOM, COUNTDOWN_SECONDS, clamp,
} from './config.js';
import { buildTrack, updateLapProgress } from './track.js';
import { createCar, stepCarPhysics, stepParticles, racePositions } from './cars.js';
import { driveAi } from './ai.js';
import { createAudio } from './audio.js';
import { createInput, readDriveInput } from './input.js';
import {
  SCREEN_TITLE, SCREEN_COUNTDOWN, SCREEN_RACING, SCREEN_PAUSED, SCREEN_FINISHED,
  drawFrame,
} from './render.js';
import { stageShot } from './shots.js';

export { SCREEN_TITLE, SCREEN_COUNTDOWN, SCREEN_RACING, SCREEN_PAUSED, SCREEN_FINISHED };

/** A fresh race: track, four cars on the grid, empty decals, title screen. */
export function createGame(seed) {
  const track = buildTrack(seed || 1);
  const world = { marks: [], particles: [] };
  const cars = CAR_DEFS.map((def, i) => createCar(def, track, i));
  const game = {
    seed: seed || 1,
    track, world, cars,
    marks: world.marks,
    particles: world.particles,
    player: cars[0],
    screen: SCREEN_TITLE,
    countdown: COUNTDOWN_SECONDS,
    raceTime: 0,
    positions: racePositions(cars),
    results: null,
    audio: createAudio(),
    input: createInput(),
    mouse: { x: -1, y: -1 },
    startButton: {
      x: CANVAS_WIDTH / 2 - 150, y: 440, w: 300, h: 66,
    },
    camera: {
      x: track.centre.x, y: track.centre.y, scale: OVERVIEW_ZOOM, mode: 'overview',
    },
    time: 0,
    lastBeep: 4,
    pausedFrom: null,
  };
  return game;
}

/** Put every car back on the grid and restart the countdown. */
export function resetRace(game) {
  const keepInput = game.input;
  const keepAudio = game.audio;
  const fresh = createGame(game.seed);
  fresh.screen = SCREEN_COUNTDOWN;
  fresh.countdown = COUNTDOWN_SECONDS;
  fresh.lastBeep = 4;
  fresh.camera = { x: fresh.player.x, y: fresh.player.y, scale: FOLLOW_ZOOM, mode: 'follow' };
  Object.assign(game, fresh);
  game.input = keepInput; // stays attached to the canvas
  game.audio = keepAudio;
}

export function startCountdown(game) {
  game.screen = SCREEN_COUNTDOWN;
  game.countdown = COUNTDOWN_SECONDS;
  game.lastBeep = 4;
  game.camera = { x: game.player.x, y: game.player.y, scale: FOLLOW_ZOOM, mode: 'follow' };
  game.audio.ensure();
  game.audio.beep(440, 0.12);
}

function finishRace(game) {
  const player = game.player;
  game.screen = SCREEN_FINISHED;
  game.results = {
    position: game.positions.get(player) || 1,
    totalTime: player.finishTime,
    bestLap: player.bestLap,
    lapTimes: player.lapTimes.slice(),
  };
  game.camera = { x: game.track.centre.x, y: game.track.centre.y, scale: OVERVIEW_ZOOM, mode: 'overview' };
  game.audio.fanfare();
}

/** Follow the player with a little look-ahead; overview frames the whole track. */
export function updateCamera(game) {
  const cam = game.camera;
  if (cam.mode === 'follow') {
    const p = game.player;
    cam.x += ((p.x + p.vx * 0.35) - cam.x) * 0.08;
    cam.y += ((p.y + p.vy * 0.35) - cam.y) * 0.08;
    cam.scale = FOLLOW_ZOOM;
  } else {
    cam.x = game.track.centre.x;
    cam.y = game.track.centre.y;
    cam.scale = OVERVIEW_ZOOM;
  }
}

/**
 * One fixed tick. `raw` is { keys:Set, mouse } in the browser; in tests and
 * screenshot mode the caller passes a drive command directly via game.autopilot.
 */
export function stepGame(game, dt) {
  game.time += dt;
  if (game.screen === SCREEN_TITLE) {
    updateCamera(game);
    return;
  }
  if (game.screen === SCREEN_PAUSED) return;
  if (game.screen === SCREEN_FINISHED) {
    updateCamera(game);
    return;
  }
  if (game.screen === SCREEN_COUNTDOWN) {
    const prev = Math.ceil(game.countdown);
    game.countdown -= dt;
    if (Math.ceil(game.countdown) !== prev && game.countdown > 0) game.audio.beep(440, 0.12);
    if (game.countdown <= 0.15 && game.lastBeep !== 0) {
      game.lastBeep = 0;
      game.audio.beep(880, 0.3);
    }
    if (game.countdown <= 0) {
      game.screen = SCREEN_RACING;
      game.countdown = 0;
    }
    updateCamera(game);
    return;
  }
  // Racing.
  game.raceTime += dt;
  const playerDrive = game.autopilot
    ? game.autopilot(game.player)
    : readDriveInput(game.input);
  for (const car of game.cars) {
    const drive = car.finished
      ? { throttle: 0, brake: 0.6, steer: 0 } // a finished car coasts to a stop
      : car.isPlayer ? playerDrive : driveAi(car, game.track, game.player, dt);
    stepCarPhysics(car, drive, dt, game.track, game.world);
    updateLapProgress(car, game.track, game.raceTime);
    if (car.justCrossed) {
      car.justCrossed = false;
      if (car.lap > TOTAL_LAPS && !car.finished) {
        car.finished = true;
        car.finishTime = game.raceTime;
      }
    }
  }
  game.positions = racePositions(game.cars);
  const player = game.player;
  game.audio.setEngine(
    clamp(Math.abs(player.speed) / player.topSpeed, 0, 1),
    player.drifting,
    player.throttle,
  );
  updateCamera(game);
  if (player.finished) finishRace(game);
}

// ---- Browser entry point (only runs when a DOM exists) ----------------------

function logicalMouse(input, canvas) {
  const rect = canvas.getBoundingClientRect();
  const sx = CANVAS_WIDTH / rect.width;
  const sy = CANVAS_HEIGHT / rect.height;
  return { x: input.mouse.x * sx, y: input.mouse.y * sy };
}

function handleClick(game, canvas) {
  const click = game.input.takeClick();
  if (!click) return;
  const rect = canvas.getBoundingClientRect();
  const x = click.x * (CANVAS_WIDTH / rect.width);
  const y = click.y * (CANVAS_HEIGHT / rect.height);
  const b = game.startButton;
  if (game.screen === SCREEN_TITLE && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
    startCountdown(game);
  } else if (game.screen === SCREEN_FINISHED) {
    resetRace(game);
  }
}

function handleKeys(game) {
  const input = game.input;
  if (input.held('Enter') && game.screen === SCREEN_TITLE) {
    input.keys.delete('Enter');
    startCountdown(game);
  }
  if ((input.held('p') || input.held('P') || input.held('Escape')) && game.screen === SCREEN_RACING) {
    input.keys.delete('p'); input.keys.delete('P'); input.keys.delete('Escape');
    game.pausedFrom = SCREEN_RACING;
    game.screen = SCREEN_PAUSED;
    game.audio.suspend();
  } else if ((input.held('p') || input.held('P') || input.held('Escape')) && game.screen === SCREEN_PAUSED) {
    input.keys.delete('p'); input.keys.delete('P'); input.keys.delete('Escape');
    game.screen = SCREEN_RACING;
    game.audio.resume();
  }
  if ((input.held('r') || input.held('R')) && (game.screen === SCREEN_FINISHED || game.screen === SCREEN_RACING)) {
    input.keys.delete('r'); input.keys.delete('R');
    resetRace(game);
  }
}

/** Start the game in a browser page. Called automatically on import in a browser. */
export function startBrowserGame() {
  const canvas = document.getElementById('game');
  if (!canvas) return;
  canvas.width = CANVAS_WIDTH;
  canvas.height = CANVAS_HEIGHT;
  const ctx = canvas.getContext('2d');
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  const seed = Number(params.get('seed') || 1);
  const game = createGame(seed);
  game.input.attach(canvas);
  if (shot) {
    stageShot(shot, game);
    drawFrame(ctx, game);
    return;
  }
  let last = performance.now();
  let acc = 0;
  function frame(now) {
    const elapsed = Math.min(0.1, (now - last) / 1000);
    last = now;
    acc += elapsed;
    handleKeys(game);
    handleClick(game, canvas);
    game.mouse = logicalMouse(game.input, canvas);
    while (acc >= STEP) {
      stepGame(game, STEP);
      acc -= STEP;
    }
    drawFrame(ctx, game);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  startBrowserGame();
}
