// Cinder Circuit — rival drivers. Each AI car chases a point up the track ahead of
// it, brakes for corners it can see coming, and rubber-bands gently toward the
// player so the field stays close for the whole race.
import { clamp, angleDiff } from './config.js';
import { pointAtDistance } from './track.js';

/** How sharply the track turns between `s` and `s + ahead` (radians). */
function cornerAhead(track, s, ahead) {
  const a = pointAtDistance(track, s);
  const b = pointAtDistance(track, s + ahead);
  return Math.abs(angleDiff(b.angle, a.angle));
}

/**
 * Drive one car: returns { throttle 0..1, brake 0..1, steer -1..1 }.
 * `player` is the human car (for rubber-banding); rivals also use it when the
 * player autopilot drives in screenshot mode.
 */
export function driveAi(car, track, player, dt) {
  const speed = Math.abs(car.speed);
  const lookahead = 14 + speed * 0.85;
  const target = pointAtDistance(track, car.s + lookahead);
  // Aim slightly toward the inside of the next corner (the racing line).
  const corner = angleDiff(pointAtDistance(track, car.s + 55).angle, pointAtDistance(track, car.s).angle);
  const lineOffset = clamp(-corner * 4, -4.5, 4.5);
  const tx = target.x + target.nx * lineOffset - car.x;
  const ty = target.y + target.ny * lineOffset - car.y;
  const wantAngle = Math.atan2(ty, tx);
  const steer = clamp(angleDiff(wantAngle, car.heading) * 2.4, -1, 1);

  // Brake for a corner ahead when carrying too much speed into it. Corner
  // speeds are fractions of the car's own top speed, so a faster car (or the
  // screenshot autopilot's boost) actually goes faster everywhere.
  const turn55 = cornerAhead(track, car.s, 55);
  const turn30 = cornerAhead(track, car.s, 30);

  // Rubber-band: a rival far behind the player gets a little extra pace, a
  // rival far ahead eases off, so the pack never strings out.
  let targetTop = car.topSpeed;
  if (player && player !== car) {
    const gap = player.totalProgress - car.totalProgress;
    const band = clamp(gap * 0.00045, -0.07, 0.09);
    targetTop = car.topSpeed * (1 + band);
  }
  let cornerSpeed = targetTop;
  if (turn55 > 0.9) cornerSpeed = targetTop * 0.38;
  else if (turn55 > 0.55) cornerSpeed = targetTop * 0.52;
  else if (turn30 > 0.35) cornerSpeed = targetTop * 0.68;
  const wantSpeed = Math.min(cornerSpeed, targetTop);
  let throttle = 0;
  let brake = 0;
  if (speed < wantSpeed) throttle = 1;
  else if (speed > wantSpeed + 4) brake = 0.9;
  else if (speed > wantSpeed) throttle = 0.35;

  // Unstick: if barely moving while pointing the wrong way, reverse briefly.
  if (speed < 2 && Math.abs(angleDiff(wantAngle, car.heading)) > 2.2) {
    return { throttle: 0, brake: 1, steer: -steer };
  }
  return { throttle, brake, steer };
}

/**
 * The screenshot autopilot: drives the player's car with the same racing-line
 * logic, at the player's own pace, so a rendered shot is a real race frame.
 * `boost` multiplies the car's top speed for the shot (lets the player lead).
 */
export function drivePlayerAutopilot(car, track, boost) {
  const fake = { ...car, topSpeed: car.topSpeed * (boost || 1) };
  return driveAi(fake, track, null, 0);
}
