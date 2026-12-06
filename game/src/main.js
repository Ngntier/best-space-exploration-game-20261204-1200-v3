// Starfall Atlas: the entry point. One job: own the canvas, the clock and the
// input, and hand the world to the renderer every frame. A ?shot=<scene>
// query stages a deterministic screenshot scene instead of a live game.

import { ATLAS, VIEW } from './config.js';
import { PHASE, isStranded, makeWorld, stepWorld, strand } from './world.js';
import { handleClick, handleKey } from './input.js';
import { render } from './render.js';
import { shotWorld, stageShot } from './shots.js';
import { clickSound, discoverySound, engageSound, errorSound } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || ATLAS.seed);

let world = shotName ? shotWorld(seed) : makeWorld(seed);
let lastEvent = 0;

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  canvas.style.width = `${Math.floor(VIEW.width * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW.height * scale)}px`;
}

function setStatus(text) {
  statusEl.textContent = text;
}

function restart() {
  const fresh = makeWorld(seed);
  fresh.best = Math.max(world.best, world.score);
  world = fresh;
  setStatus('A new expedition begins. Click a star system to plot a course.');
  return world;
}

if (shotName) {
  stageShot(shotName, world);
  world.best = world.score;
}

fitCanvas();
window.addEventListener('resize', fitCanvas);

canvas.addEventListener('click', (event) => {
  const rect = canvas.getBoundingClientRect();
  const px = event.clientX - rect.left;
  const py = event.clientY - rect.top;
  const before = world.phase;
  handleClick(world, px, py, rect.width, rect.height);
  if (world.phase !== before) clickSound();
  else if (world.course) engageSound();
  setStatus(world.message);
});

window.addEventListener('keydown', (event) => {
  if (event.repeat) return;
  const before = world.phase;
  world = handleKey(world, event.code, restart);
  if (world.phase !== before) clickSound();
  setStatus(world.message);
});

let lastTime = performance.now();
let elapsed = 0;
let lastMessage = world.message;

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  elapsed += dt;
  if (!shotName) {
    const events = stepWorld(world, dt, 0);
    if (events & 2) discoverySound();
    if (events & 16) errorSound();
    if (world.phase === PHASE.SYSTEM && isStranded(world)) strand(world);
    lastEvent = events;
  }
  if (world.message !== lastMessage) {
    lastMessage = world.message;
    setStatus(world.message);
  }
  render(ctx, world, elapsed);
  if (shotName && !window.__shotReady) window.__shotReady = true;
  requestAnimationFrame(frame);
}

setStatus(world.message);
requestAnimationFrame(frame);
