// Starfall Atlas: everything the player sees. One job: draw the sector, the
// ship, and the HUD (resources, system panel, discovery log) onto the canvas,
// and translate between map coordinates and screen pixels.

import { COLORS, SHIP, VIEW } from './config.js';
import { PHASE, liveScore } from './world.js';
import { shipSpeed } from './ship.js';

// The star map lives in a viewport between the side panels.
const MAP = { x: 260, y: 64, w: 760, h: 684 };
const SCALE = 0.59;
const OX = MAP.x + (MAP.w - 1280 * SCALE) / 2;
const OY = MAP.y + (MAP.h - 800 * SCALE) / 2;

export const SCREEN = { title: 'title', chart: 'chart', flying: 'flying', system: 'system', won: 'won', lost: 'lost' };

/** Map point -> screen pixels. */
export function toScreen(x, y) {
  return [OX + x * SCALE, OY + y * SCALE];
}

/** Screen pixels -> map point. */
export function toMap(px, py) {
  return [(px - OX) / SCALE, (py - OY) / SCALE];
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = COLORS.panel;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line === '' ? word : `${line} ${word}`;
    if (ctx.measureText(test).width > maxWidth && line !== '') {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line !== '') lines.push(line);
  return lines;
}

function drawStarfield(ctx, sector, time) {
  for (const neb of sector.nebulae) {
    const [nx, ny] = toScreen(neb.x, neb.y);
    const grad = ctx.createRadialGradient(nx, ny, 0, nx, ny, neb.r * SCALE);
    grad.addColorStop(0, `rgba(${neb.color}, 0.20)`);
    grad.addColorStop(1, `rgba(${neb.color}, 0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(nx - neb.r * SCALE, ny - neb.r * SCALE, neb.r * SCALE * 2, neb.r * SCALE * 2);
  }
  for (const star of sector.stars) {
    const [sx, sy] = toScreen(star.x, star.y);
    const alpha = 0.35 + 0.65 * Math.abs(Math.sin(time * 0.7 + star.tw)) * star.depth;
    ctx.fillStyle = `rgba(230, 238, 255, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(sx, sy, star.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSystem(ctx, world, system, time, isCurrent) {
  const [sx, sy] = toScreen(system.x, system.y);
  const glowR = (isCurrent ? 34 : 24) + Math.sin(time * 2) * 2;
  const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, glowR);
  glow.addColorStop(0, system.star.glow);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = isCurrent ? 0.85 : 0.55;
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(sx, sy, glowR, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = system.star.color;
  ctx.beginPath();
  ctx.arc(sx, sy, isCurrent ? 11 : 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(sx, sy, isCurrent ? 11 : 9, 0, Math.PI * 2);
  ctx.stroke();
  // Orbit rings and planets (only for the current system, or the selected one).
  if (isCurrent || world.selected === system) {
    for (const planet of system.planets) {
      ctx.strokeStyle = 'rgba(160, 190, 255, 0.22)';
      ctx.beginPath();
      ctx.arc(sx, sy, planet.orbit * SCALE, 0, Math.PI * 2);
      ctx.stroke();
      const px = sx + Math.cos(planet.angle) * planet.orbit * SCALE;
      const py = sy + Math.sin(planet.angle) * planet.orbit * SCALE;
      ctx.fillStyle = planet.color;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(4, planet.size * SCALE), 0, Math.PI * 2);
      ctx.fill();
      if (planet.scanned) {
        ctx.strokeStyle = COLORS.green;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(px, py, Math.max(4, planet.size * SCALE) + 3, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (world.selectedPlanet === planet) {
        ctx.strokeStyle = COLORS.gold;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px, py, Math.max(4, planet.size * SCALE) + 6, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    if (system.hasAsteroids) {
      ctx.strokeStyle = 'rgba(255, 209, 102, 0.5)';
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.arc(sx, sy, 250 * SCALE, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2 + 0.4;
        const ax = sx + Math.cos(a) * 250 * SCALE;
        const ay = sy + Math.sin(a) * 250 * SCALE;
        ctx.fillStyle = '#b8a06a';
        ctx.beginPath();
        ctx.arc(ax, ay, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // Station ring.
  if (system.isStation) {
    ctx.strokeStyle = COLORS.cyan;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(sx, sy, 17, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = COLORS.cyan;
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('◈', sx, sy - 22);
  }
  // Name label.
  ctx.font = `${isCurrent ? 'bold' : ''} 12px monospace`;
  ctx.textAlign = 'center';
  ctx.fillStyle = system.visited ? COLORS.text : COLORS.dim;
  ctx.fillText(system.name.toUpperCase(), sx, sy + 30);
  if (system.wonderFound) {
    ctx.fillStyle = COLORS.gold;
    ctx.font = 'bold 13px monospace';
    ctx.fillText('★ WONDER', sx, sy + 46);
  } else if (system.visited && system.wonder) {
    ctx.fillStyle = COLORS.dim;
    ctx.font = '11px monospace';
    ctx.fillText('? uncharted wonder', sx, sy + 46);
  }
}

function drawShip(ctx, world) {
  const ship = world.ship;
  const [sx, sy] = toScreen(ship.x, ship.y);
  // Engine trail.
  for (const dot of ship.trail) {
    const [tx, ty] = toScreen(dot.x, dot.y);
    ctx.fillStyle = `rgba(255, 170, 60, ${(dot.life * 0.9).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(tx, ty, 2.5 + dot.life * 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(ship.heading + Math.PI / 2);
  // Engine flame.
  if (ship.flame > 0) {
    const flameLen = 14 + ship.flame * 12 + Math.random() * 4;
    ctx.fillStyle = 'rgba(255, 180, 60, 0.9)';
    ctx.beginPath();
    ctx.moveTo(-5, 10);
    ctx.lineTo(0, 10 + flameLen);
    ctx.lineTo(5, 10);
    ctx.closePath();
    ctx.fill();
  }
  // Hull: a long survey-ship silhouette — nose, wings, tail fins.
  ctx.fillStyle = '#e8eefc';
  ctx.beginPath();
  ctx.moveTo(0, -16);
  ctx.lineTo(5, -4);
  ctx.lineTo(12, 8);
  ctx.lineTo(6, 8);
  ctx.lineTo(4, 12);
  ctx.lineTo(-4, 12);
  ctx.lineTo(-6, 8);
  ctx.lineTo(-12, 8);
  ctx.lineTo(-5, -4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#3f8fd2';
  ctx.beginPath();
  ctx.moveTo(0, -12);
  ctx.lineTo(3, -4);
  ctx.lineTo(-3, -4);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#0b1020';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

function drawCourse(ctx, world) {
  if (!world.course || world.phase === PHASE.FLYING) return;
  const [x1, y1] = toScreen(world.current.x, world.current.y);
  const [x2, y2] = toScreen(world.course.to.x, world.course.to.y);
  ctx.strokeStyle = world.course.cost > world.fuel ? COLORS.red : COLORS.gold;
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.setLineDash([]);
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0b1020';
  const label = `${world.course.cost} FUEL · ${world.course.sols} SOL`;
  const w = ctx.measureText(label).width + 12;
  ctx.fillStyle = 'rgba(255, 209, 102, 0.95)';
  roundRect(ctx, mx - w / 2, my - 22, w, 18, 4);
  ctx.fill();
  ctx.fillStyle = '#0b1020';
  ctx.fillText(label, mx, my - 9);
}

function drawTopBar(ctx, world) {
  ctx.fillStyle = '#0a1226';
  ctx.fillRect(0, 0, VIEW.width, 56);
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.beginPath();
  ctx.moveTo(0, 56);
  ctx.lineTo(VIEW.width, 56);
  ctx.stroke();
  ctx.fillStyle = COLORS.gold;
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('✦ STARFALL ATLAS', 14, 36);
  ctx.font = '12px monospace';
  ctx.fillStyle = COLORS.dim;
  ctx.fillText('SS LANTERN · VEIL SECTOR', 14, 50);

  const items = [];
  items.push({ label: 'FUEL', value: `${Math.round(world.fuel)}/${SHIP.maxFuel}`, bar: world.fuel / SHIP.maxFuel, color: world.fuel < 20 ? COLORS.red : COLORS.orange });
  items.push({ label: 'SUPPLIES', value: `${world.supplies}/${SHIP.maxSupplies}` });
  items.push({ label: 'CREDITS', value: `${world.credits} cr` });
  items.push({ label: 'DATA', value: `${world.data}` });
  items.push({ label: 'SOL', value: `${world.sol}` });
  items.push({ label: 'WONDERS', value: `${world.wonders}/8 ★`, color: COLORS.gold });
  items.push({ label: 'SCORE', value: `${liveScore(world)}` });
  let x = 330;
  for (const item of items) {
    ctx.font = 'bold 11px monospace';
    ctx.fillStyle = COLORS.dim;
    ctx.textAlign = 'left';
    ctx.fillText(item.label, x, 22);
    ctx.font = 'bold 16px monospace';
    ctx.fillStyle = item.color || COLORS.text;
    ctx.fillText(item.value, x, 44);
    if (item.bar !== undefined) {
      ctx.fillStyle = 'rgba(255,255,255,0.15)';
      ctx.fillRect(x, 48, 90, 4);
      ctx.fillStyle = item.color;
      ctx.fillRect(x, 48, 90 * Math.max(0, Math.min(1, item.bar)), 4);
    }
    x += item.label === 'FUEL' ? 130 : 108;
  }
}

export const buttons = { engage: null, scan: null };

function drawSystemPanel(ctx, world) {
  buttons.engage = null;
  buttons.scan = null;
  const sys = world.selected;
  panel(ctx, 12, 68, 236, 300);
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.gold;
  ctx.font = 'bold 13px monospace';
  ctx.fillText('SYSTEM', 24, 92);
  ctx.fillStyle = COLORS.text;
  ctx.font = 'bold 16px monospace';
  const nameLines = wrapText(ctx, sys.name.toUpperCase(), 212);
  nameLines.forEach((line, i) => ctx.fillText(line, 24, 114 + i * 18));
  let y = 114 + nameLines.length * 18 + 8;
  ctx.font = '12px monospace';
  ctx.fillStyle = COLORS.dim;
  const rows = [
    `Star: ${sys.star.name}`,
    `Planets: ${sys.planets.length}`,
    sys.isStation ? 'Station: YES — trade (T)' : 'Station: none',
    sys.hasAsteroids ? 'Asteroid belt: YES — mine (M)' : 'Asteroid belt: none',
    sys.visited ? 'Status: visited' : 'Status: uncharted',
  ];
  for (const row of rows) {
    ctx.fillText(row, 24, y);
    y += 18;
  }
  if (sys !== world.current) {
    y += 6;
    ctx.fillStyle = COLORS.text;
    ctx.fillText(`Distance: ${distText(world, sys)}`, 24, y);
    y += 18;
    ctx.fillText(`Fuel cost: ${fuelText(world, sys)}`, 24, y);
    y += 26;
    const canGo = canAfford(world, sys);
    ctx.fillStyle = canGo ? COLORS.green : COLORS.red;
    roundRect(ctx, 24, y, 212, 34, 6);
    ctx.fill();
    buttons.engage = { x: 24, y, w: 212, h: 34 };
    ctx.fillStyle = '#0b1020';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(canGo ? '▶ ENGAGE  [Enter]' : '✕ NOT ENOUGH FUEL', 130, y + 22);
    ctx.textAlign = 'left';
  } else {
    y += 10;
    ctx.fillStyle = COLORS.cyan;
    ctx.font = '12px monospace';
    ctx.fillText('— You are here —', 24, y);
    y += 20;
    ctx.fillStyle = COLORS.dim;
    ctx.fillText('Click a planet to select it,', 24, y);
    y += 18;
    ctx.fillText('then press S to scan it.', 24, y);
    if (world.selectedPlanet) {
      y += 24;
      ctx.fillStyle = COLORS.text;
      ctx.font = 'bold 13px monospace';
      ctx.fillText(world.selectedPlanet.name, 24, y);
      y += 18;
      ctx.fillStyle = COLORS.dim;
      ctx.font = '12px monospace';
      ctx.fillText(`${world.selectedPlanet.kind} · ${world.selectedPlanet.scanned ? 'scanned ✓' : 'unscanned'}`, 24, y);
      if (!world.selectedPlanet.scanned) {
        y += 26;
        ctx.fillStyle = COLORS.green;
        roundRect(ctx, 24, y, 212, 30, 6);
        ctx.fill();
        buttons.scan = { x: 24, y, w: 212, h: 30 };
        ctx.fillStyle = '#0b1020';
        ctx.font = 'bold 13px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('SCAN  [S]  ·  1 supply', 130, y + 20);
        ctx.textAlign = 'left';
      }
    }
  }
  // Action progress bar.
  if (world.action) {
    const pct = Math.min(1, world.actionTime / world.action.time);
    const label = world.action.kind === 'scan' ? `SCANNING ${world.action.planet.name}…` : 'MINING ASTEROIDS…';
    ctx.fillStyle = COLORS.text;
    ctx.font = 'bold 12px monospace';
    ctx.fillText(label, 24, 348);
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.fillRect(24, 354, 212, 8);
    ctx.fillStyle = COLORS.cyan;
    ctx.fillRect(24, 354, 212 * pct, 8);
  }
}

function distText(world, sys) {
  const dx = (sys.x - world.current.x) / 60;
  const dy = (sys.y - world.current.y) / 60;
  return `${Math.sqrt(dx * dx + dy * dy).toFixed(1)} ly`;
}

function fuelText(world, sys) {
  const dx = (sys.x - world.current.x) / 60;
  const dy = (sys.y - world.current.y) / 60;
  return `${Math.max(1, Math.ceil(Math.sqrt(dx * dx + dy * dy) * SHIP.fuelPerLy))} fuel`;
}

function canAfford(world, sys) {
  const dx = (sys.x - world.current.x) / 60;
  const dy = (sys.y - world.current.y) / 60;
  return Math.max(1, Math.ceil(Math.sqrt(dx * dx + dy * dy) * SHIP.fuelPerLy)) <= world.fuel;
}

function drawLog(ctx, world) {
  panel(ctx, 1024, 68, 244, 560);
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.gold;
  ctx.font = 'bold 13px monospace';
  ctx.fillText('DISCOVERY LOG', 1036, 92);
  ctx.fillStyle = COLORS.dim;
  ctx.font = '11px monospace';
  ctx.fillText(`${world.discoveries} finds · ${world.wonders} wonders`, 1036, 110);
  let y = 132;
  ctx.font = '12px monospace';
  for (const entry of world.log.slice(0, 9)) {
    ctx.fillStyle = COLORS.gold;
    ctx.fillText(`SOL ${entry.sol}`, 1036, y);
    y += 15;
    ctx.fillStyle = COLORS.text;
    const lines = wrapText(ctx, entry.text, 220);
    for (const line of lines.slice(0, 3)) {
      ctx.fillText(line, 1036, y);
      y += 15;
    }
    y += 6;
    if (y > 600) break;
  }
  if (world.log.length === 0) {
    ctx.fillStyle = COLORS.dim;
    ctx.fillText('Nothing found yet.', 1036, 132);
  }
}

function drawBottomBar(ctx, world) {
  ctx.fillStyle = '#0a1226';
  ctx.fillRect(0, 764, VIEW.width, 36);
  ctx.strokeStyle = COLORS.panelEdge;
  ctx.beginPath();
  ctx.moveTo(0, 764);
  ctx.lineTo(VIEW.width, 764);
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.cyan;
  ctx.font = 'bold 13px monospace';
  ctx.fillText(world.message, 14, 787);
  ctx.fillStyle = COLORS.dim;
  ctx.font = '12px monospace';
  ctx.textAlign = 'right';
  ctx.fillText('Click system: plot course · Enter: engage · S: scan · M: mine · T: trade · P: pause · R: restart', 1266, 787);
  ctx.textAlign = 'left';
}

function drawOverlay(ctx, title, lines, accent) {
  ctx.fillStyle = 'rgba(4, 8, 20, 0.82)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, 340, 180, 600, 400);
  ctx.textAlign = 'center';
  ctx.fillStyle = accent;
  ctx.font = 'bold 34px monospace';
  ctx.fillText(title, 640, 250);
  ctx.fillStyle = COLORS.text;
  ctx.font = '15px monospace';
  let y = 300;
  for (const line of lines) {
    const wrapped = wrapText(ctx, line, 520);
    for (const w of wrapped) {
      ctx.fillText(w, 640, y);
      y += 24;
    }
    y += 8;
  }
  ctx.fillStyle = COLORS.dim;
  ctx.font = '13px monospace';
  ctx.fillText('Click anywhere to continue', 640, 540);
  ctx.textAlign = 'left';
}

function drawTitle(ctx, world) {
  drawOverlay(ctx, '✦ STARFALL ATLAS', [
    'You are Captain Ilya Voss of the survey ship SS Lantern.',
    'The Veil Sector holds twelve systems and eight legendary Wonders.',
    'Chart them all and the Atlas is complete.',
    '',
    'Click a star system to plot a course. Fuel and time make every',
    'route a decision — the rim holds the Wonders, but it is far,',
    'and fuel is never free. Scan planets, mine asteroid belts,',
    'trade data at stations, and write it all in the log.',
  ], COLORS.gold);
}

/** Draw one frame. `time` is seconds since the page loaded. */
export function render(ctx, world, time) {
  ctx.fillStyle = COLORS.space;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  drawStarfield(ctx, world.sector, time);
  drawCourse(ctx, world);
  for (const system of world.sector.systems) {
    drawSystem(ctx, world, system, time, system === world.current);
  }
  drawShip(ctx, world);
  drawTopBar(ctx, world);
  drawSystemPanel(ctx, world);
  drawLog(ctx, world);
  drawBottomBar(ctx, world);
  if (world.paused && world.phase !== PHASE.TITLE) {
    ctx.fillStyle = 'rgba(4, 8, 20, 0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.text;
    ctx.font = 'bold 40px monospace';
    ctx.fillText('PAUSED', 640, 400);
    ctx.font = '15px monospace';
    ctx.fillText('Press P to resume', 640, 440);
    ctx.textAlign = 'left';
  }
  if (world.phase === PHASE.TITLE) drawTitle(ctx, world);
  else if (world.phase === PHASE.WON) {
    drawOverlay(ctx, '★ THE ATLAS IS COMPLETE', [
      `All eight Wonders charted in ${world.sol} sols.`,
      `Final score: ${world.score} — ${world.discoveries} discoveries, ${world.data} data, ${world.credits} credits.`,
      'The Lantern comes home a legend. The Veil Sector is mapped,',
      'and every map from now on starts with your name on it.',
      '',
      'Press R to chart it all again.',
    ], COLORS.gold);
  } else if (world.phase === PHASE.LOST) {
    drawOverlay(ctx, '✕ STRANDED', [
      'Out of fuel, with nowhere to refuel. The Lantern drifts silent.',
      `Final score: ${world.score} — ${world.wonders} of 8 Wonders charted.`,
      '',
      'Press R to fly again.',
    ], COLORS.red);
  }
}

/** The on-screen button rects the last frame drew (for click handling). */
export function buttonRects() {
  return buttons;
}
