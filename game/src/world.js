// Starfall Atlas: the rules. One job: the game state — fuel, supplies, credits,
// data, the sol clock, the discovery log — and every action the player can take:
// plot a course, engage, scan a planet, mine an asteroid, trade at a station.
// The renderer reads this state; it never changes it.

import { ATLAS, COST, SHIP } from './config.js';
import { buildSector, lightYears } from './sector.js';
import { flyToward, makeShip, parkShip } from './ship.js';

export const PHASE = {
  TITLE: 'title',
  SYSTEM: 'system',
  FLYING: 'flying',
  WON: 'won',
  LOST: 'lost',
};

export const EVENT = {
  ARRIVED: 1,
  SCANNED: 2,
  WONDER: 4,
  WON: 8,
  STRANDED: 16,
};

/** A fresh game: the sector, the ship at Port Meridian, full-ish tanks. */
export function makeWorld(seed) {
  const sector = buildSector(seed);
  const home = sector.systems[0];
  return {
    seed,
    sector,
    ship: makeShip(home.x, home.y),
    phase: PHASE.TITLE,
    fuel: SHIP.startFuel,
    supplies: SHIP.startSupplies,
    credits: SHIP.startCredits,
    data: 0,
    sol: 1,
    wonders: 0,
    discoveries: 0,
    score: 0,
    current: home,
    target: null,
    selected: home,
    selectedPlanet: null,
    course: null,
    flightTime: 0,
    action: null,
    actionTime: 0,
    log: [
      { sol: 1, text: 'Atlas Day 1 — SS Lantern departs Port Meridian. Chart the Veil Sector.' },
    ],
    message: 'Click a star system to plot a course.',
    paused: false,
    best: 0,
  };
}

/** Write a line into the discovery log (newest first, capped at 8 shown). */
export function addLog(world, text) {
  world.log.unshift({ sol: world.sol, text });
  if (world.log.length > 40) world.log.length = 40;
}

/** Fuel cost, in units, of jumping from `from` to `to`. */
export function courseCost(from, to) {
  return Math.max(1, Math.ceil(lightYears(from, to) * SHIP.fuelPerLy));
}

/** Time cost, in sols, of jumping from `from` to `to`. */
export function courseSols(from, to) {
  return Math.max(1, Math.ceil(lightYears(from, to) * 0.8));
}

/** Plot a course to `system`: returns a course object, or null when it is the current system. */
export function plotCourse(world, system) {
  if (system === world.current && world.phase !== PHASE.FLYING) {
    world.course = null;
    world.target = null;
    world.message = `${system.name} — you are here. Click a planet to scan it, or plot a course elsewhere.`;
    return null;
  }
  const cost = courseCost(world.current, system);
  const sols = courseSols(world.current, system);
  world.course = { to: system, cost, sols };
  world.target = system;
  world.selected = system;
  world.message = cost > world.fuel
    ? `Course to ${system.name}: ${cost} fuel — NOT ENOUGH FUEL. Mine asteroids or trade first.`
    : `Course to ${system.name}: ${cost} fuel, ${sols} sol${sols === 1 ? '' : 's'}. Press Enter or click ENGAGE.`;
  return world.course;
}

/** Engage the plotted course: burn fuel, leave the current system, start flying. */
export function engage(world) {
  if (!world.course || world.phase === PHASE.FLYING) return false;
  if (world.course.cost > world.fuel) {
    world.message = 'Not enough fuel for that course. Mine an asteroid belt or buy fuel at a station.';
    return false;
  }
  world.fuel -= world.course.cost;
  world.flightTime = 0;
  world.phase = PHASE.FLYING;
  world.action = null;
  addLog(world, `Jump burn to ${world.course.to.name} — ${world.course.cost} fuel spent.`);
  world.message = `Burning for ${world.course.to.name}…`;
  return true;
}

/** Scan the selected planet: costs 1 supply, reveals its find after a short delay. */
export function scanPlanet(world, planet) {
  if (world.phase !== PHASE.SYSTEM || !planet || planet.scanned) return 0;
  if (world.supplies < SHIP.scanCost) {
    world.message = 'Out of survey supplies. Buy more at a station (T).';
    return 0;
  }
  world.supplies -= SHIP.scanCost;
  world.action = { kind: 'scan', planet, time: 1.6 };
  world.actionTime = 0;
  world.message = `Scanning ${planet.name}…`;
  return 0;
}

/** Mine the current system's asteroid belt: yields fuel after a short delay. */
export function mineAsteroids(world) {
  if (world.phase !== PHASE.SYSTEM || !world.current.hasAsteroids) return false;
  if (world.current.asteroidsMined >= 2) {
    world.message = 'This belt is mined out. Find another system with asteroids.';
    return false;
  }
  world.action = { kind: 'mine', time: SHIP.mineTime };
  world.actionTime = 0;
  world.message = 'Mining the asteroid belt…';
  return true;
}

/** Trade at a station: sell all data for credits, then buy fuel and supplies. */
export function tradeAtStation(world) {
  if (world.phase !== PHASE.SYSTEM || !world.current.isStation) return false;
  let earned = 0;
  if (world.data > 0) {
    earned = world.data * COST.dataSell;
    world.credits += earned;
    addLog(world, `Sold ${world.data} survey data for ${earned} credits at ${world.current.name}.`);
    world.data = 0;
  }
  const fuelNeed = SHIP.maxFuel - world.fuel;
  const fuelBuy = Math.min(fuelNeed, Math.floor(world.credits / COST.fuelUnit));
  const supplyNeed = SHIP.maxSupplies - world.supplies;
  const supplyBuy = Math.min(supplyNeed, Math.floor((world.credits - fuelBuy * COST.fuelUnit) / COST.supplyUnit));
  world.fuel += fuelBuy;
  world.supplies += supplyBuy;
  world.credits -= fuelBuy * COST.fuelUnit + supplyBuy * COST.supplyUnit;
  world.message = `Traded at ${world.current.name}: +${fuelBuy} fuel, +${supplyBuy} supplies${earned > 0 ? `, sold data for ${earned} cr` : ''}.`;
  addLog(world, `Resupplied at ${world.current.name}: +${fuelBuy} fuel, +${supplyBuy} supplies.`);
  return true;
}

/** Resolve a finished scan or mining action. Returns an event mask. */
function resolveAction(world) {
  const action = world.action;
  world.action = null;
  if (!action) return 0;
  if (action.kind === 'mine') {
    world.current.asteroidsMined += 1;
    const gained = Math.min(SHIP.mineYield, SHIP.maxFuel - world.fuel);
    world.fuel += gained;
    world.sol += 1;
    addLog(world, `Mined ${gained} fuel from the ${world.current.name} belt.`);
    world.message = `Mined +${gained} fuel. ${world.current.asteroidsMined >= 2 ? 'Belt mined out.' : 'One more load in this belt.'}`;
    return 0;
  }
  // Scan: the planet's hidden find is revealed.
  const planet = action.planet;
  planet.scanned = true;
  world.sol += 1;
  const system = world.current;
  let events = EVENT.SCANNED;
  if (system.wonder && !system.wonderFound) {
    system.wonderFound = true;
    world.wonders += 1;
    world.discoveries += 1;
    world.data += 12;
    addLog(world, `WONDER FOUND — ${system.wonder.title}: ${system.wonder.text}`);
    world.message = `WONDER! ${system.wonder.title} — ${world.wonders} of ${ATLAS.wondersToWin} charted.`;
    events |= EVENT.WONDER;
    if (world.wonders >= ATLAS.wondersToWin) {
      world.phase = PHASE.WON;
      world.score = world.wonders * 100 + world.discoveries * 10 + world.data + world.credits;
      addLog(world, 'THE ATLAS IS COMPLETE. The Veil Sector is charted — the Lantern comes home a legend.');
      return events | EVENT.WON;
    }
    return events;
  }
  const find = system.common;
  world.discoveries += 1;
  world.data += find.data;
  planet.find = find;
  addLog(world, `${find.title} on ${planet.name}: ${find.text} (+${find.data} data)`);
  world.message = `${find.title} — +${find.data} survey data.`;
  return events;
}

/**
 * Advance the world by `dt` seconds. `steer` is -1/0/1 from the autopilot or
 * the player (unused on the chart: flight is automatic once engaged).
 * Returns an event mask.
 */
export function stepWorld(world, dt, steer) {
  if (world.paused) return 0;
  // Planets keep orbiting, whatever the phase.
  for (const system of world.sector.systems) {
    for (const planet of system.planets) planet.angle += planet.speed * dt;
  }
  if (world.action) {
    world.actionTime += dt;
    if (world.actionTime >= world.action.time) return resolveAction(world);
    return 0;
  }
  if (world.phase === PHASE.FLYING && world.target) {
    world.flightTime += dt;
    const arrived = !flyToward(world.ship, world.target.x, world.target.y, dt);
    if (arrived) {
      const from = world.current;
      const to = world.target;
      world.sol += courseSols(from, to);
      world.current = to;
      world.selected = to;
      world.course = null;
      world.target = null;
      to.visited = true;
      to.charted = true;
      parkShip(world.ship, to.x, to.y);
      world.phase = PHASE.SYSTEM;
      addLog(world, `Arrived at ${to.name} — ${to.star.name}. ${to.planets.length} planets in orbit.`);
      world.message = to.isStation
        ? `${to.name}: station in orbit — press T to trade. Click a planet to scan it (S).`
        : `${to.name}: click a planet to scan it (S)${to.hasAsteroids ? ', or mine the belt (M)' : ''}.`;
      return EVENT.ARRIVED;
    }
    // Stranded mid-flight is impossible (fuel was paid up front), but a
    // zero-fuel arrival at a dead system ends the run if it cannot refuel.
    return 0;
  }
  return 0;
}

/** True when the run is over because the ship can never move again. */
export function isStranded(world) {
  if (world.phase !== PHASE.SYSTEM) return false;
  if (world.fuel > 0) return false;
  if (world.current.isStation) return false;
  if (world.current.hasAsteroids && world.current.asteroidsMined < 2) return false;
  return true;
}

/** Mark the run lost (stranded). */
export function strand(world) {
  world.phase = PHASE.LOST;
  world.score = world.wonders * 100 + world.discoveries * 10 + world.data + world.credits;
  addLog(world, 'Out of fuel, out of options. The Lantern drifts silent among the stars.');
  world.message = 'STRANDED — out of fuel with nowhere to refuel. Press R to fly again.';
}

/** The run's score right now (live, before the end). */
export function liveScore(world) {
  return world.wonders * 100 + world.discoveries * 10 + world.data + world.credits;
}
