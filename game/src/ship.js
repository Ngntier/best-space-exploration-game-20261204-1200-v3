// Starfall Atlas: the survey ship. One job: thrust, drift and the engine trail —
// the feel of flying. Position, velocity and heading live here; the world
// decides where the ship is going, this module decides how it gets there.

import { SHIP } from './config.js';

/** A fresh ship, parked at Port Meridian. */
export function makeShip(x, y) {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    heading: -Math.PI / 2,
    thrusting: false,
    trail: [],
    flame: 0,
  };
}

/**
 * Steer toward (`tx`, `ty`) with the throttle on: turn toward the target, burn
 * when roughly aligned, and let inertia carry the ship when the burn stops.
 * Returns true while the ship is still travelling.
 */
export function flyToward(ship, tx, ty, dt) {
  const dx = tx - ship.x;
  const dy = ty - ship.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 6) {
    ship.vx *= 0.9;
    ship.vy *= 0.9;
    ship.thrusting = false;
    return false;
  }
  const want = Math.atan2(dy, dx);
  let diff = want - ship.heading;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const turn = Math.max(-SHIP.turnRate * dt, Math.min(SHIP.turnRate * dt, diff));
  ship.heading += turn;
  const aligned = Math.abs(diff) < 0.5;
  ship.thrusting = aligned;
  if (aligned) {
    ship.vx += Math.cos(ship.heading) * SHIP.thrust * dt;
    ship.vy += Math.sin(ship.heading) * SHIP.thrust * dt;
  }
  // Gentle drag keeps drift readable instead of endless.
  const drag = Math.max(0, 1 - SHIP.drag * dt);
  ship.vx *= drag;
  ship.vy *= drag;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  ship.flame = ship.thrusting ? 1 : Math.max(0, ship.flame - dt * 4);
  if (ship.thrusting) {
    ship.trail.push({ x: ship.x - Math.cos(ship.heading) * 14, y: ship.y - Math.sin(ship.heading) * 14, life: 0.7 });
  }
  for (let i = ship.trail.length - 1; i >= 0; i -= 1) {
    ship.trail[i].life -= dt;
    if (ship.trail[i].life <= 0) ship.trail.splice(i, 1);
  }
  if (ship.trail.length > 60) ship.trail.splice(0, ship.trail.length - 60);
  return true;
}

/** Stop the ship dead (used on arrival and on restart). */
export function parkShip(ship, x, y) {
  ship.x = x;
  ship.y = y;
  ship.vx = 0;
  ship.vy = 0;
  ship.thrusting = false;
  ship.flame = 0;
  ship.trail.length = 0;
}

/** The ship's speed in map units per second. */
export function shipSpeed(ship) {
  return Math.hypot(ship.vx, ship.vy);
}
