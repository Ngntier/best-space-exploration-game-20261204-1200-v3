// Starfall Atlas: the fixed numbers every other module shares. One job: constants.
// The Veil Sector is a star map 1280 x 800 logical units; the canvas scales to fit.
export const VIEW = { width: 1280, height: 800 };

export const SHIP = {
  maxFuel: 100,
  maxSupplies: 20,
  startFuel: 85,
  startSupplies: 12,
  startCredits: 40,
  thrust: 260,
  maxSpeed: 210,
  drag: 0.35,
  turnRate: 3.4,
  fuelPerLy: 4,
  scanCost: 1,
  mineYield: 36,
  mineTime: 2.2,
};

export const ATLAS = {
  wondersToWin: 8,
  systems: 12,
  seed: 20261204,
};

export const COST = {
  fuelUnit: 6,
  supplyUnit: 14,
  dataSell: 12,
};

export const COLORS = {
  space: '#070b1a',
  panel: 'rgba(10, 18, 38, 0.88)',
  panelEdge: '#2e4a7a',
  text: '#dfe9ff',
  dim: '#8fa3c8',
  gold: '#ffd166',
  cyan: '#6ee7ff',
  green: '#7dffb0',
  red: '#ff6b6b',
  orange: '#ffa94d',
};

export const KEYS = {
  engage: 'Enter',
  scan: 'KeyS',
  mine: 'KeyM',
  trade: 'KeyT',
  restart: 'KeyR',
  pause: 'KeyP',
  help: 'KeyH',
};
