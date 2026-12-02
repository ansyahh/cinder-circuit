// Cinder Circuit — car physics: arcade top-down handling with a real drift model.
// Each car keeps a velocity vector; steering rotates the heading while lateral
// grip bleeds off sideways velocity. Steering hard at speed drops the grip, so
// the tail steps out, the rear tyres leave marks and the car smokes.
import { CAR_LENGTH, CAR_WIDTH, clamp, angleDiff } from './config.js';
import { pointAtDistance, nearestOnTrack } from './track.js';

const WHEEL_BASE = 2.9;
const REVERSE_TOP = 12;

/** Place a car on the starting grid: two columns, rows behind the line. */
export function createCar(def, track, gridSlot) {
  const row = Math.floor(gridSlot / 2);
  const col = gridSlot % 2;
  const behind = 10 + row * 11;
  const lateral = col === 0 ? -4.2 : 4.2;
  const spot = pointAtDistance(track, -behind);
  const x = spot.x + spot.nx * lateral;
  const y = spot.y + spot.ny * lateral;
  const car = {
    name: def.name, color: def.color, dark: def.dark,
    topSpeed: def.topSpeed, accel: def.accel, grip: def.grip,
    isPlayer: !!def.isPlayer,
    x, y, heading: spot.angle,
    vx: 0, vy: 0, speed: 0, slip: 0,
    steer: 0, throttle: 0,
    drifting: false, offTrack: false, wallHit: false,
    trackIndex: 0, s: 0, lateral, lap: 1, passedMid: false,
    lapStart: 0, lapTimes: [], bestLap: Infinity, totalProgress: 0,
    justCrossed: false, finished: false, finishTime: 0,
    gridSlot,
  };
  const near = nearestOnTrack(track, x, y, 0);
  car.trackIndex = near.index;
  car.s = near.s;
  car.totalProgress = car.s - track.length; // grid sits just behind the line
  return car;
}

/** Reset a car to the grid after a bad spin (used only when it leaves the world). */
export function resetCarToTrack(car, track) {
  const spot = pointAtDistance(track, car.s);
  car.x = spot.x;
  car.y = spot.y;
  car.heading = spot.angle;
  car.vx = 0; car.vy = 0; car.speed = 0; car.slip = 0;
}

/**
 * One physics tick. `drive` is { throttle 0..1, brake 0..1, steer -1..1 }.
 * `world` carries the shared decal / particle arrays the car writes into.
 */
export function stepCarPhysics(car, drive, dt, track, world) {
  car.throttle = drive.throttle;
  car.steer = drive.steer;
  const fx = Math.cos(car.heading);
  const fy = Math.sin(car.heading);
  const rx = -fy;
  const ry = fx;
  // Split velocity into forward and sideways parts.
  let vf = car.vx * fx + car.vy * fy;
  let vr = car.vx * rx + car.vy * ry;

  const speedAbs = Math.abs(vf);
  const steeringHard = Math.abs(drive.steer) > 0.55 && speedAbs > 20;
  car.drifting = steeringHard && speedAbs > 18;

  // Engine and brakes.
  if (drive.throttle > 0) {
    const headroom = Math.max(0, 1 - vf / car.topSpeed);
    vf += car.accel * headroom * drive.throttle * dt;
  }
  if (drive.brake > 0) {
    if (vf > 0.5) vf -= 38 * drive.brake * dt;
    else vf -= 16 * drive.brake * dt; // reverse
    if (vf < -REVERSE_TOP) vf = -REVERSE_TOP;
  }
  // Rolling drag and air drag.
  vf -= vf * 0.12 * dt;
  vf -= vf * Math.abs(vf) * 0.0016 * dt;

  // Grass slows the car hard.
  const near = nearestOnTrack(track, car.x, car.y, car.trackIndex);
  car.trackIndex = near.index;
  car.lateral = near.lateral;
  const half = track.width / 2;
  car.offTrack = Math.abs(near.lateral) > half;
  if (car.offTrack) {
    vf -= vf * 1.15 * dt; // deep grass drag
    if (vf > 26) vf = 26 + (vf - 26) * 0.9;
  }

  // Steering: the heading follows the front wheels; the effect grows with speed.
  const steerAuthority = clamp(speedAbs / 14, 0, 1) * (vf >= 0 ? 1 : -1);
  const maxTurn = 2.35;
  car.heading += drive.steer * maxTurn * steerAuthority * dt;
  // The heading change drags some forward speed sideways: that is the drift.
  const headingShift = drive.steer * maxTurn * steerAuthority * dt;
  vr += -headingShift * vf * 1.6;

  // Lateral grip bleeds the sideways velocity away; less grip while drifting.
  const grip = car.drifting ? car.grip * 0.45 : car.grip;
  vr *= Math.exp(-grip * dt);
  car.slip = vr;
  // The car is drifting when its tail is actually stepping out sideways.
  car.drifting = Math.abs(vr) > 3.2 && speedAbs > 15;

  const nfx = Math.cos(car.heading);
  const nfy = Math.sin(car.heading);
  const nrx = -nfy;
  const nry = nfx;
  car.vx = nfx * vf + nrx * vr;
  car.vy = nfy * vf + nry * vr;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = vf;

  // Walls: clamp the car back onto the runoff and kill the velocity pushing
  // into the wall, so it scrapes along the wall with sparks instead of
  // sticking to it.
  car.wallHit = false;
  const after = nearestOnTrack(track, car.x, car.y, car.trackIndex);
  car.trackIndex = after.index;
  car.lateral = after.lateral;
  const wallLimit = track.width / 2 + track.runoff;
  if (Math.abs(after.lateral) > wallLimit) {
    const side = Math.sign(after.lateral);
    const p = track.points[after.index];
    car.x = p.x + p.nx * side * wallLimit;
    car.y = p.y + p.ny * side * wallLimit;
    const vn = car.vx * p.nx + car.vy * p.ny;
    if (vn * side > 0) {
      car.vx -= p.nx * vn;
      car.vy -= p.ny * vn;
      car.vx *= 0.92;
      car.vy *= 0.92;
    }
    car.speed = car.vx * nfx + car.vy * nfy;
    car.wallHit = true;
    spawnSparks(world, car.x, car.y, 10);
  }

  // Drift decals and smoke, left on the track behind the rear axle.
  if (car.drifting) {
    const rearX = car.x - nfx * (CAR_LENGTH / 2);
    const rearY = car.y - nfy * (CAR_LENGTH / 2);
    world.marks.push({
      x: rearX + nrx * 0.8, y: rearY + nry * 0.8,
      x2: rearX - nrx * 0.8, y2: rearY - nry * 0.8,
      life: 1,
    });
    if (world.marks.length > 700) world.marks.splice(0, world.marks.length - 700);
    if (world.particles.length < 240) {
      world.particles.push({
        x: rearX, y: rearY, vx: -car.vx * 0.08, vy: -car.vy * 0.08,
        life: 0.7, maxLife: 0.7, size: 1.7, kind: 'smoke',
      });
    }
  }
  return car;
}

export function spawnSparks(world, x, y, count) {
  for (let i = 0; i < count; i += 1) {
    if (world.particles.length > 300) break;
    const a = Math.random() * Math.PI * 2;
    const sp = 12 + Math.random() * 26;
    world.particles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: 0.35, maxLife: 0.35, size: 1.4, kind: 'spark',
    });
  }
}

/** Advance and fade the shared particle list. */
export function stepParticles(world, dt) {
  for (let i = world.particles.length - 1; i >= 0; i -= 1) {
    const p = world.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.96;
    p.vy *= 0.96;
    p.life -= dt;
    if (p.life <= 0) world.particles.splice(i, 1);
  }
  for (let i = world.marks.length - 1; i >= 0; i -= 1) {
    world.marks[i].life -= dt * 0.012;
    if (world.marks[i].life <= 0) world.marks.splice(i, 1);
  }
}

/** Rank the cars by total race progress, best first. */
export function racePositions(cars) {
  const order = cars.slice().sort((a, b) => b.totalProgress - a.totalProgress);
  const pos = new Map();
  order.forEach((car, i) => pos.set(car, i + 1));
  return pos;
}

export { CAR_LENGTH, CAR_WIDTH, angleDiff };
