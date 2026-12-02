// Cinder Circuit — all canvas drawing: the track, the cars, the particles, the
// HUD (lap, position, speed, minimap) and the title / countdown / results screens.
// Every function takes its ctx as a parameter; nothing here touches the DOM.
import {
  CANVAS_WIDTH, CANVAS_HEIGHT, TOTAL_LAPS, CAR_LENGTH, CAR_WIDTH,
  formatLapTime, ordinal,
} from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACING = 'racing';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_FINISHED = 'finished';

function pill(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, font, color, align) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

/** Draw one car from above: body, cabin, stripe, wing and wheels by variant. */
export function drawCar(ctx, car, toScreen, scale, isPlayer) {
  const p = toScreen(car.x, car.y);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(car.heading);
  const L = CAR_LENGTH * scale;
  const W = CAR_WIDTH * scale;
  // Wheels.
  ctx.fillStyle = '#141414';
  const ww = L * 0.16; const wh = W * 0.22;
  ctx.fillRect(-L * 0.32, -W / 2 - wh * 0.4, ww, wh);
  ctx.fillRect(-L * 0.32, W / 2 - wh * 0.6, ww, wh);
  ctx.fillRect(L * 0.30, -W / 2 - wh * 0.4, ww, wh);
  ctx.fillRect(L * 0.30, W / 2 - wh * 0.6, ww, wh);
  // Body.
  ctx.fillStyle = car.color;
  pill(ctx, -L / 2, -W / 2, L, W, W * 0.28);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = Math.max(1, scale * 0.12);
  ctx.stroke();
  // Nose stripe and cabin, styled per car so silhouettes differ at a glance.
  ctx.fillStyle = car.dark;
  ctx.fillRect(-L * 0.05, -W * 0.32, L * 0.42, W * 0.64);
  ctx.fillStyle = '#1b2a3a';
  pill(ctx, -L * 0.02, -W * 0.30, L * 0.30, W * 0.60, W * 0.18);
  ctx.fill();
  if (car.name === 'Amber') {
    // Player car: centre stripe and a rear wing.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-L / 2, -W * 0.07, L * 0.95, W * 0.14);
    ctx.fillStyle = car.dark;
    ctx.fillRect(-L / 2 - L * 0.06, -W * 0.62, L * 0.07, W * 1.24);
  } else if (car.name === 'Crimson') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(L * 0.18, -W * 0.30, L * 0.10, W * 0.60);
  } else if (car.name === 'Teal') {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(L * 0.28, 0, W * 0.22, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Violet: long nose cone.
    ctx.fillStyle = car.dark;
    ctx.beginPath();
    ctx.moveTo(L * 0.30, -W * 0.30);
    ctx.lineTo(L / 2, 0);
    ctx.lineTo(L * 0.30, W * 0.30);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  if (isPlayer) {
    // White ring marks the player's car in a crowd.
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, (CAR_LENGTH / 2 + 1.2) * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

/** The circuit: grass, asphalt, red/white curbs, start line, trees, stands. */
export function drawTrack(ctx, track, toScreen, scale, cam) {
  const pts = track.points;
  const count = pts.length;
  // Grass with mow stripes across the visible world rectangle.
  ctx.fillStyle = '#3d9b4a';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  const stripe = 42;
  const left = cam.x - CANVAS_WIDTH / 2 / scale;
  const right = cam.x + CANVAS_WIDTH / 2 / scale;
  for (let x = Math.floor(left / stripe) * stripe; x < right; x += stripe * 2) {
    const sx = (x - cam.x) * scale + CANVAS_WIDTH / 2;
    ctx.fillRect(sx, 0, stripe * scale, CANVAS_HEIGHT);
  }
  // Asphalt ribbon.
  ctx.beginPath();
  for (let i = 0; i <= count; i += 1) {
    const p = pts[i % count];
    const s = toScreen(p.x, p.y);
    if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
  }
  ctx.closePath();
  ctx.strokeStyle = '#3a3f46';
  ctx.lineWidth = track.width * scale;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // Centre dashes.
  ctx.beginPath();
  for (let i = 0; i <= count; i += 1) {
    const p = pts[i % count];
    const s = toScreen(p.x, p.y);
    if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y);
  }
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = Math.max(1, scale * 0.25);
  ctx.setLineDash([scale * 4, scale * 6]);
  ctx.stroke();
  ctx.setLineDash([]);
  // Red/white curbs on both edges, alternating every few samples.
  const half = track.width / 2;
  for (let side = -1; side <= 1; side += 2) {
    for (let i = 0; i < count; i += 14) {
      const a = pts[i];
      const b = pts[(i + 14) % count];
      const ax = a.x + a.nx * side * half;
      const ay = a.y + a.ny * side * half;
      const bx = b.x + b.nx * side * half;
      const by = b.y + b.ny * side * half;
      const pa = toScreen(ax, ay);
      const pb = toScreen(bx, by);
      ctx.strokeStyle = (Math.floor(i / 14) % 2 === 0) ? '#e8352c' : '#f4f4f4';
      ctx.lineWidth = Math.max(2, scale * 1.1);
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
    }
  }
  // Checkered start/finish line.
  const s0 = pts[0];
  const cols = 8;
  for (let r = 0; r < 2; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const across = -half + (c + 0.5) * (track.width / cols);
      const along = (r - 0.5) * 1.6;
      const cx = s0.x + s0.nx * across + s0.tx * along;
      const cy = s0.y + s0.ny * across + s0.ty * along;
      const p = toScreen(cx, cy);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(s0.ty, s0.tx));
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#ffffff';
      ctx.fillRect(-scale * 0.9, -scale * 0.9, scale * 1.8, scale * 1.8);
      ctx.restore();
    }
  }
  // Grandstands.
  for (const st of track.decor.stands) {
    const p = toScreen(st.x, st.y);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(st.angle);
    ctx.fillStyle = '#8a94a6';
    ctx.fillRect(-st.w * scale / 2, -st.h * scale / 2, st.w * scale, st.h * scale);
    ctx.fillStyle = '#5b6b80';
    for (let i = 0; i < 4; i += 1) {
      ctx.fillRect(-st.w * scale / 2 + 4, -st.h * scale / 2 + 4 + i * (st.h * scale - 8) / 4, st.w * scale - 8, 2);
    }
    ctx.restore();
  }
  // Trees and bushes.
  for (const b of track.decor.bushes) {
    const p = toScreen(b.x, b.y);
    ctx.fillStyle = '#2c7a35';
    ctx.beginPath();
    ctx.arc(p.x, p.y, b.r * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const t of track.decor.trees) {
    const p = toScreen(t.x, t.y);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.arc(p.x + 2, p.y + 2, t.r * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1f6b2a';
    ctx.beginPath();
    ctx.arc(p.x, p.y, t.r * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2f8f3a';
    ctx.beginPath();
    ctx.arc(p.x - t.r * scale * 0.25, p.y - t.r * scale * 0.25, t.r * scale * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawMarksAndParticles(ctx, game, toScreen) {
  ctx.save();
  ctx.lineCap = 'round';
  for (const m of game.marks) {
    const a = toScreen(m.x, m.y);
    const b = toScreen(m.x2, m.y2);
    ctx.strokeStyle = `rgba(15,15,15,${0.55 * m.life})`;
    ctx.lineWidth = Math.max(1.5, game.camera.scale * 0.45);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  for (const p of game.particles) {
    const s = toScreen(p.x, p.y);
    const alpha = Math.max(0, p.life / p.maxLife);
    if (p.kind === 'smoke') {
      ctx.fillStyle = `rgba(220,220,220,${0.32 * alpha})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, p.size * game.camera.scale * (1.3 - alpha * 0.5), 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = `rgba(255,190,60,${alpha})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, p.size * game.camera.scale * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** The minimap: the whole circuit with a dot per car, bottom-left. */
export function drawMinimap(ctx, game) {
  const b = game.track.bounds;
  const w = 208; const h = 132;
  const x0 = 18; const y0 = CANVAS_HEIGHT - h - 18;
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  pill(ctx, x0 - 8, y0 - 8, w + 16, h + 26, 10);
  ctx.fill();
  text(ctx, 'CINDER CIRCUIT', x0 + w / 2, y0 + h + 8, 'bold 12px Arial, sans-serif', '#ffffff', 'center');
  const sx = w / (b.maxX - b.minX);
  const sy = h / (b.maxY - b.minY);
  const sc = Math.min(sx, sy) * 0.94;
  const ox = x0 + (w - (b.maxX - b.minX) * sc) / 2;
  const oy = y0 + (h - (b.maxY - b.minY) * sc) / 2;
  const map = (x, y) => ({ x: ox + (x - b.minX) * sc, y: oy + (y - b.minY) * sc });
  ctx.beginPath();
  game.track.points.forEach((p, i) => {
    const q = map(p.x, p.y);
    if (i === 0) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y);
  });
  ctx.closePath();
  ctx.strokeStyle = '#9aa0aa';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.strokeStyle = '#e8e8e8';
  ctx.lineWidth = 2;
  ctx.stroke();
  for (const car of game.cars) {
    const q = map(car.x, car.y);
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.arc(q.x, q.y, car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
}

function drawHud(ctx, game) {
  const player = game.player;
  const pos = game.positions.get(player) || 1;
  // Lap, top-left, big.
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  pill(ctx, 18, 16, 250, 64, 12);
  ctx.fill();
  text(ctx, `LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 34, 58, 'bold 38px Arial, sans-serif', '#ffffff');
  // Lap times under the lap pill.
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  pill(ctx, 18, 88, 250, 74, 12);
  ctx.fill();
  const last = player.lapTimes.length ? player.lapTimes[player.lapTimes.length - 1] : 0;
  text(ctx, `LAST  ${formatLapTime(last)}`, 34, 116, 'bold 17px Arial, sans-serif', '#ffffff');
  text(ctx, `BEST  ${formatLapTime(player.bestLap)}`, 34, 144, 'bold 17px Arial, sans-serif', '#ffe9a8');
  // Position badge, top-right.
  const badge = pos === 1 ? '#ffb020' : '#20242c';
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  pill(ctx, CANVAS_WIDTH - 168, 16, 150, 64, 12);
  ctx.fill();
  ctx.fillStyle = badge;
  pill(ctx, CANVAS_WIDTH - 168, 16, 150, 64, 12);
  ctx.fill();
  text(ctx, ordinal(pos), CANVAS_WIDTH - 93, 58, 'bold 38px Arial, sans-serif', pos === 1 ? '#1c1c1c' : '#ffffff', 'center');
  // Speed, bottom-right, huge: number right-aligned, unit tucked beside it.
  const kmh = Math.round(Math.abs(player.speed) * 3.6);
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  pill(ctx, CANVAS_WIDTH - 218, CANVAS_HEIGHT - 96, 200, 78, 12);
  ctx.fill();
  text(ctx, `${kmh}`, CANVAS_WIDTH - 95, CANVAS_HEIGHT - 30, 'bold 54px Arial, sans-serif', '#ffffff', 'right');
  text(ctx, 'km/h', CANVAS_WIDTH - 85, CANVAS_HEIGHT - 30, 'bold 16px Arial, sans-serif', '#cccccc', 'left');
  // Race clock, top centre.
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  pill(ctx, CANVAS_WIDTH / 2 - 70, 20, 140, 40, 10);
  ctx.fill();
  text(ctx, formatLapTime(game.raceTime), CANVAS_WIDTH / 2, 50, 'bold 26px Arial, sans-serif', '#ffffff', 'center');
  drawMinimap(ctx, game);
}

function drawCountdown(ctx, game) {
  const n = Math.ceil(game.countdown);
  const label = game.countdown > 0.15 ? String(n) : 'GO!';
  const big = game.countdown > 0.15 ? 'bold 150px Arial, sans-serif' : 'bold 130px Arial, sans-serif';
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 18;
  text(ctx, label, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 50, big, game.countdown > 0.15 ? '#ffb020' : '#37d67a', 'center');
  ctx.restore();
  text(ctx, 'Get ready…', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 110, 'bold 26px Arial, sans-serif', '#ffffff', 'center');
}

function drawTitle(ctx, game) {
  ctx.fillStyle = 'rgba(8,12,20,0.62)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  text(ctx, 'CINDER CIRCUIT', CANVAS_WIDTH / 2, 170, 'bold 84px Arial, sans-serif', '#ffb020', 'center');
  text(ctx, '3 laps · 4 cars · one dusty little circuit', CANVAS_WIDTH / 2, 212, 'bold 24px Arial, sans-serif', '#ffffff', 'center');
  text(ctx, 'UP / W — accelerate      DOWN / S — brake & reverse', CANVAS_WIDTH / 2, 300, 'bold 22px Arial, sans-serif', '#ffffff', 'center');
  text(ctx, 'LEFT / RIGHT or A / D — steer      P — pause      R — restart', CANVAS_WIDTH / 2, 336, 'bold 22px Arial, sans-serif', '#ffffff', 'center');
  text(ctx, 'Steer hard at speed to drift — mind the grass, it bites.', CANVAS_WIDTH / 2, 372, 'bold 22px Arial, sans-serif', '#ffe9a8', 'center');
  const btn = game.startButton;
  const hover = game.mouse.x >= btn.x && game.mouse.x <= btn.x + btn.w
    && game.mouse.y >= btn.y && game.mouse.y <= btn.y + btn.h;
  ctx.fillStyle = hover ? '#ffc93f' : '#ffb020';
  pill(ctx, btn.x, btn.y, btn.w, btn.h, 14);
  ctx.fill();
  text(ctx, 'START RACE', CANVAS_WIDTH / 2, btn.y + 46, 'bold 34px Arial, sans-serif', '#1c1c1c', 'center');
  text(ctx, 'Press ENTER or click START', CANVAS_WIDTH / 2, btn.y + btn.h + 44, 'bold 20px Arial, sans-serif', '#ffffff', 'center');
}

function drawResults(ctx, game) {
  ctx.fillStyle = 'rgba(8,12,20,0.60)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  const r = game.results;
  const pw = 620; const ph = 430;
  const px = (CANVAS_WIDTH - pw) / 2;
  const py = (CANVAS_HEIGHT - ph) / 2;
  ctx.fillStyle = 'rgba(16,20,28,0.96)';
  pill(ctx, px, py, pw, ph, 18);
  ctx.fill();
  ctx.strokeStyle = '#ffb020';
  ctx.lineWidth = 3;
  pill(ctx, px, py, pw, ph, 18);
  ctx.stroke();
  text(ctx, 'RACE COMPLETE', CANVAS_WIDTH / 2, py + 62, 'bold 40px Arial, sans-serif', '#ffb020', 'center');
  text(ctx, `${ordinal(r.position)} PLACE`, CANVAS_WIDTH / 2, py + 128, 'bold 58px Arial, sans-serif', '#ffffff', 'center');
  text(ctx, `TOTAL TIME   ${formatLapTime(r.totalTime)}`, CANVAS_WIDTH / 2, py + 190, 'bold 26px Arial, sans-serif', '#ffffff', 'center');
  text(ctx, `BEST LAP   ${formatLapTime(r.bestLap)}`, CANVAS_WIDTH / 2, py + 228, 'bold 26px Arial, sans-serif', '#ffe9a8', 'center');
  r.lapTimes.forEach((t, i) => {
    text(ctx, `Lap ${i + 1}   ${formatLapTime(t)}`, CANVAS_WIDTH / 2, py + 272 + i * 30, 'bold 20px Arial, sans-serif', '#dddddd', 'center');
  });
  text(ctx, 'Press R or click to race again', CANVAS_WIDTH / 2, py + ph - 28, 'bold 20px Arial, sans-serif', '#ffffff', 'center');
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(8,12,20,0.55)';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  text(ctx, 'PAUSED', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2, 'bold 72px Arial, sans-serif', '#ffffff', 'center');
  text(ctx, 'Press P to resume', CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 52, 'bold 24px Arial, sans-serif', '#ffffff', 'center');
}

/** Draw one full frame: world first, then the screen-appropriate overlay. */
export function drawFrame(ctx, game) {
  const cam = game.camera;
  const toScreen = (x, y) => ({
    x: (x - cam.x) * cam.scale + CANVAS_WIDTH / 2,
    y: (y - cam.y) * cam.scale + CANVAS_HEIGHT / 2,
  });
  drawTrack(ctx, game.track, toScreen, cam.scale, cam);
  drawMarksAndParticles(ctx, game, toScreen);
  // Draw the back of the field first so the leader sits on top.
  const order = game.cars.slice().sort((a, b) => a.totalProgress - b.totalProgress);
  for (const car of order) drawCar(ctx, car, toScreen, cam.scale, car.isPlayer);
  if (game.screen === SCREEN_TITLE) {
    drawTitle(ctx, game);
  } else if (game.screen === SCREEN_COUNTDOWN) {
    drawHud(ctx, game);
    drawCountdown(ctx, game);
  } else if (game.screen === SCREEN_PAUSED) {
    drawHud(ctx, game);
    drawPaused(ctx);
  } else if (game.screen === SCREEN_FINISHED) {
    drawResults(ctx, game);
  } else {
    drawHud(ctx, game);
  }
}
