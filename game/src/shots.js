// Starfall Atlas: the screenshot scenes behind ?shot=cover|flight|discovery|complete.
// Each one plays the real rules forward from a fresh world for a fixed script of
// moves, steered by a small autopilot, so the frame is what a real game looks
// like and the same seed always gives the same frame.

import { ATLAS, COST, SHIP } from './config.js';
import { EVENT, PHASE, courseCost, engage, isStranded, makeWorld, mineAsteroids, plotCourse, scanPlanet, stepWorld, strand, tradeAtStation } from './world.js';
import { lightYears } from './sector.js';

const STEP = 1 / 30;
const MAX_STEPS = 20000;

/** Step the world until `done(world)` is true, or the step budget runs out. */
function runUntil(world, done) {
  for (let i = 0; i < MAX_STEPS; i += 1) {
    stepWorld(world, STEP, 0);
    if (done(world)) return true;
  }
  return false;
}

/** Step until the current action (scan/mine) resolves. */
function finishAction(world) {
  runUntil(world, (w) => w.action === null);
}

/** Fly to `system` from wherever the ship is (plots + engages, then waits). */
function flyTo(world, system) {
  if (world.current === system && world.phase === PHASE.SYSTEM) return true;
  plotCourse(world, system);
  if (!engage(world)) return false;
  return runUntil(world, (w) => w.phase === PHASE.SYSTEM && w.current === system);
}

/** Scan the first unscanned planet of the current system. */
function scanFirstPlanet(world) {
  const planet = world.current.planets.find((p) => !p.scanned);
  if (!planet) return false;
  scanPlanet(world, planet);
  finishAction(world);
  return true;
}

/** The nearest system (by light-years) matching `want`. */
function nearestSystem(world, want) {
  let best = null;
  let bestDist = Infinity;
  for (const s of world.sector.systems) {
    if (s === world.current || !want(s)) continue;
    const d = lightYears(world.current, s);
    if (d < bestDist) {
      bestDist = d;
      best = s;
    }
  }
  return best;
}

/**
 * The full-game autopilot: chart wonders, trade at stations, mine when dry.
 * Returns true when the Atlas is complete.
 */
export function autoplay(world) {
  world.phase = PHASE.SYSTEM;
  for (let guard = 0; guard < 400; guard += 1) {
    if (world.phase === PHASE.WON) return true;
    if (world.phase === PHASE.LOST) return false;
    if (world.action) {
      finishAction(world);
      continue;
    }
    if (world.phase === PHASE.FLYING) {
      runUntil(world, (w) => w.phase !== PHASE.FLYING);
      continue;
    }
    if (world.phase !== PHASE.SYSTEM) return false;
    const here = world.current;
    // A wonder hides in this system: one scan reveals it.
    if (here.wonder && !here.wonderFound) {
      scanFirstPlanet(world);
      continue;
    }
    // Before leaving a system with a belt, top the tanks up when low.
    if (here.hasAsteroids && here.asteroidsMined < 2 && world.fuel < 75) {
      mineAsteroids(world);
      finishAction(world);
      continue;
    }
    // Top up at stations whenever passing through with something to sell or
    // buy — but only when the trade can actually change anything.
    const canTrade = world.data > 0
      || (world.credits >= COST.fuelUnit && world.fuel < SHIP.maxFuel)
      || (world.credits >= COST.supplyUnit && world.supplies < SHIP.maxSupplies);
    if (here.isStation && canTrade) {
      tradeAtStation(world);
      continue;
    }
    // Dry tanks and a belt here: mine it.
    if (world.fuel < 45 && here.hasAsteroids && here.asteroidsMined < 2) {
      mineAsteroids(world);
      finishAction(world);
      continue;
    }
    // Next stop: the nearest system holding an unfound wonder we can afford.
    const wonderTarget = nearestSystem(world, (s) => s.wonder && !s.wonderFound && courseCost(here, s) <= world.fuel);
    if (wonderTarget) {
      if (!flyTo(world, wonderTarget)) return false;
      continue;
    }
    // Cannot afford a wonder hop: scan for data to sell, or mine for fuel.
    const unscanned = here.planets.find((p) => !p.scanned);
    if (unscanned && world.supplies > 2) {
      scanFirstPlanet(world);
      continue;
    }
    if (here.hasAsteroids && here.asteroidsMined < 2) {
      mineAsteroids(world);
      finishAction(world);
      continue;
    }
    // Head for the nearest affordable station — but only when the detour
    // helps: data to sell, or tanks low with credits to fill them.
    const station = nearestSystem(world, (s) => {
      if (!s.isStation) return false;
      const cost = courseCost(here, s);
      if (cost > world.fuel) return false;
      const needsFuel = world.fuel - cost < 60 && world.credits >= COST.fuelUnit;
      const needsSupplies = world.supplies < 8 && world.credits >= COST.supplyUnit;
      return world.data > 0 || needsFuel || needsSupplies;
    });
    if (station) {
      if (!flyTo(world, station)) return false;
      continue;
    }
    const any = nearestSystem(world, (s) => courseCost(here, s) <= world.fuel);
    if (!any) {
      strand(world);
      return false;
    }
    if (!flyTo(world, any)) return false;
  }
  return world.phase === PHASE.WON;
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * Scenes: cover (charted, log full, course plotted), flight (mid-burn with
 * trail), discovery (a Wonder just found), complete (the Atlas finished).
 */
export function stageShot(name, world) {
  world.phase = PHASE.SYSTEM;
  if (name === 'flight') {
    const far = world.sector.systems[6];
    plotCourse(world, far);
    engage(world);
    // Step until the ship is about halfway there, trail streaming behind it.
    const start = { x: world.ship.x, y: world.ship.y };
    const total = Math.hypot(far.x - start.x, far.y - start.y);
    runUntil(world, (w) => {
      const done = Math.hypot(far.x - w.ship.x, far.y - w.ship.y);
      return done < total * 0.45 || w.phase !== PHASE.FLYING;
    });
    return { screen: PHASE.FLYING, best: 0 };
  }
  if (name === 'discovery') {
    const wonderSystem = world.sector.systems.find((s) => s.wonder);
    flyTo(world, wonderSystem);
    scanFirstPlanet(world);
    return { screen: PHASE.SYSTEM, best: 0 };
  }
  if (name === 'complete') {
    autoplay(world);
    return { screen: world.phase, best: world.score };
  }
  // Cover: a mid-expedition chart — two systems visited, a find logged,
  // supplies traded, and the next course plotted to a wonder system.
  const first = world.sector.systems[1];
  flyTo(world, first);
  scanFirstPlanet(world);
  const station = world.sector.systems[4];
  flyTo(world, station);
  tradeAtStation(world);
  scanFirstPlanet(world);
  const wonderSystem = world.sector.systems.find((s) => s.wonder && s !== world.current);
  plotCourse(world, wonderSystem);
  return { screen: PHASE.SYSTEM, best: 0 };
}

/** A fresh world for a scene (exported for the playtest harness). */
export function shotWorld(seed) {
  return makeWorld(seed ?? ATLAS.seed);
}

export { EVENT };
