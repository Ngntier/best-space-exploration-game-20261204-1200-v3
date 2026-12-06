// Starfall Atlas: mouse and keyboard. One job: turn clicks and keys into
// game actions — select a system or planet, engage a course, scan, mine,
// trade, pause, restart.

import { KEYS, VIEW } from './config.js';
import { engage, mineAsteroids, PHASE, plotCourse, scanPlanet, tradeAtStation } from './world.js';
import { systemAt } from './sector.js';
import { buttonRects, toMap } from './render.js';

/** The planet of `system` under screen point (px, py), or null. */
function planetAt(world, system, px, py) {
  const [mx, my] = toMap(px, py);
  for (const planet of system.planets) {
    const ang = planet.angle;
    const pxm = system.x + Math.cos(ang) * planet.orbit;
    const pym = system.y + Math.sin(ang) * planet.orbit;
    const dx = pxm - mx;
    const dy = pym - my;
    if (dx * dx + dy * dy < 28 * 28) return planet;
  }
  return null;
}

function inside(rect, x, y) {
  return rect !== null && x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

/** Handle a click at canvas CSS pixels (px, py). Canvas is scaled to fit. */
export function handleClick(world, px, py, canvasWidth, canvasHeight) {
  const x = (px / canvasWidth) * VIEW.width;
  const y = (py / canvasHeight) * VIEW.height;
  if (world.phase === PHASE.TITLE) {
    world.phase = PHASE.SYSTEM;
    world.message = 'Click a star system to plot a course.';
    return;
  }
  if (world.phase === PHASE.WON || world.phase === PHASE.LOST) {
    return;
  }
  const rects = buttonRects();
  if (inside(rects.engage, x, y)) {
    engage(world);
    return;
  }
  if (inside(rects.scan, x, y) && world.selectedPlanet) {
    scanPlanet(world, world.selectedPlanet);
    return;
  }
  if (world.phase === PHASE.FLYING || world.action) return;
  // A planet of the current system first (they sit on top of the map).
  if (world.phase === PHASE.SYSTEM) {
    const planet = planetAt(world, world.current, x, y);
    if (planet) {
      world.selectedPlanet = planet;
      world.message = `${planet.name} — ${planet.kind}. ${planet.scanned ? 'Already scanned.' : 'Press S to scan it (1 supply).'}`;
      return;
    }
  }
  const [mx, my] = toMap(x, y);
  const system = systemAt(world.sector, mx, my, 40);
  if (system) {
    world.selected = system;
    world.selectedPlanet = null;
    if (system !== world.current) plotCourse(world, system);
    else world.message = `${system.name} — you are here. Click a planet to scan it.`;
  }
}

/** Handle a key press. `restart` rebuilds the world and returns the new one. */
export function handleKey(world, code, restart) {
  if (code === KEYS.restart) return restart();
  if (world.phase === PHASE.TITLE && (code === KEYS.engage || code === 'Space')) {
    world.phase = PHASE.SYSTEM;
    return world;
  }
  if (code === KEYS.pause && world.phase !== PHASE.TITLE && world.phase !== PHASE.WON && world.phase !== PHASE.LOST) {
    world.paused = !world.paused;
    return world;
  }
  if (world.paused) return world;
  if (code === KEYS.engage && world.course) engage(world);
  else if (code === KEYS.scan && world.selectedPlanet) scanPlanet(world, world.selectedPlanet);
  else if (code === KEYS.mine) mineAsteroids(world);
  else if (code === KEYS.trade) tradeAtStation(world);
  return world;
}
