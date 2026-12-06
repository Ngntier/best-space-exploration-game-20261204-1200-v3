// Starfall Atlas: the Veil Sector itself. One job: build the star map —
// twelve named systems, their planets, and the discoveries hidden on them —
// deterministically from the seed, so every player charts the same sector.

import { ATLAS } from './config.js';
import { floatIn, intIn, mulberry32, pick, shuffled } from './random.js';

const SYSTEM_NAMES = [
  'Port Meridian', 'Kessal Drift', 'The Ember Veil', 'Threnody', 'Hollow Choir',
  'Varkesh Deep', 'Lantern Reach', 'The Pale Garden', 'Ostrova', 'Marrow Gate',
  'Silent Canticle', 'The Far Ember',
];

const STAR_KINDS = [
  { name: 'amber dwarf', color: '#ffb347', glow: '#ff9d2e' },
  { name: 'blue giant', color: '#7db8ff', glow: '#4d8dff' },
  { name: 'red giant', color: '#ff7a5c', glow: '#e5484d' },
  { name: 'white dwarf', color: '#f2f6ff', glow: '#cfe0ff' },
  { name: 'violet neutron', color: '#c99aff', glow: '#9b5cff' },
];

const PLANET_KINDS = [
  { name: 'rust desert', color: '#c96f3f', size: 13 },
  { name: 'ice shell', color: '#bfe6ff', size: 12 },
  { name: 'gas giant', color: '#e8c07a', size: 22 },
  { name: 'jungle world', color: '#5ec98a', size: 14 },
  { name: 'lava world', color: '#ff5a3c', size: 12 },
  { name: 'ocean world', color: '#3f8fd2', size: 15 },
  { name: 'barren rock', color: '#9a9aa8', size: 10 },
  { name: 'crystal world', color: '#8ef0e0', size: 13 },
];

// Common finds: flavour that pays a little data and changes the next move.
const COMMON_FINDS = [
  { title: 'Ancient beacon', text: 'A pre-collapse beacon, still blinking its old survey code.', data: 3 },
  { title: 'Frozen comet trail', text: 'Ice rich in volatiles — the crew tops up the condensers.', data: 2 },
  { title: 'Derelict freighter', text: 'Its hold is empty, but its star charts are intact.', data: 4 },
  { title: 'Whale-song signal', text: 'A slow, repeating call from deep inside the gas giant.', data: 5 },
  { title: 'Buried survey cache', text: 'A rival expedition’s supply cache, dated forty years back.', data: 3 },
  { title: 'Aurora bloom', text: 'Charged particles paint the sky — a perfect calibration shot.', data: 2 },
  { title: 'Salt flats', text: 'Kilometres of hexagonal salt, humming faintly at dusk.', data: 2 },
  { title: 'Glass dunes', text: 'Wind-polished silica dunes that ring like bells.', data: 3 },
];

// The eight Wonders: legendary discoveries, one per outer system. Chart all eight
// and the Atlas is complete. Each one changes what the crew believes is out there.
const WONDERS = [
  { title: 'The Singing Monolith', text: 'A black slab a kilometre tall, humming a chord no instrument can name.' },
  { title: 'The Garden Ship', text: 'A seed-vault ark, overgrown, its greenhouses still lit after centuries.' },
  { title: 'The Mirror Reef', text: 'A coral of frozen light that reflects stars that are not there.' },
  { title: 'The Hollow Choir', text: 'A dead station where every corridor still sings in four-part harmony.' },
  { title: 'The Cartographer’s Tomb', text: 'The first surveyor’s grave — and a map of sectors no one has named.' },
  { title: 'The Pale Cathedral', text: 'Ice arches taller than cities, carved by no hand we know.' },
  { title: 'The Clockwork Tide', text: 'A moon that rises and sets on a schedule written in prime numbers.' },
  { title: 'The Far Ember', text: 'A star that should be dead — and a signal coming from inside it.' },
];

/** Light-years between two map points (map units are 60 px per light-year). */
export function lightYears(a, b) {
  const dx = (a.x - b.x) / 60;
  const dy = (a.y - b.y) / 60;
  return Math.sqrt(dx * dx + dy * dy);
}

/** Build the sector: systems, planets, wonders and the background starfield. */
export function buildSector(seed) {
  const rng = mulberry32(seed);
  // Hand-placed spine: home at the left, the rim curving away to the right,
  // so distance from home is the game's difficulty curve.
  const spots = [
    { x: 150, y: 400 }, { x: 300, y: 250 }, { x: 330, y: 560 }, { x: 470, y: 160 },
    { x: 500, y: 420 }, { x: 620, y: 640 }, { x: 660, y: 300 }, { x: 790, y: 520 },
    { x: 830, y: 180 }, { x: 960, y: 380 }, { x: 1080, y: 620 }, { x: 1150, y: 240 },
  ];
  const wonderOrder = shuffled(rng, WONDERS);
  const systems = spots.map((spot, i) => {
    const star = pick(rng, STAR_KINDS);
    const isHome = i === 0;
    const isStation = i === 0 || i === 4 || i === 9;
    const planetCount = isHome ? 2 : intIn(rng, 2, 4);
    const planets = [];
    for (let p = 0; p < planetCount; p += 1) {
      const kind = pick(rng, PLANET_KINDS);
      const orbit = 70 + p * 46 + floatIn(rng, 0, 18);
      const angle = floatIn(rng, 0, Math.PI * 2);
      const speed = floatIn(rng, 0.05, 0.16) * (p % 2 === 0 ? 1 : -1);
      planets.push({
        id: `s${i}p${p}`,
        name: `${SYSTEM_NAMES[i]} ${['I', 'II', 'III', 'IV'][p]}`,
        kind: kind.name,
        color: kind.color,
        size: kind.size,
        orbit,
        angle,
        speed,
        scanned: false,
        find: null,
      });
    }
    // Wonders live on the far systems (index 4 and out); near systems hold
    // common finds. Each system hides exactly one notable find.
    const wonder = i >= 4 ? wonderOrder[i - 4] : null;
    const common = COMMON_FINDS[Math.floor(rng() * COMMON_FINDS.length)];
    return {
      id: `s${i}`,
      name: SYSTEM_NAMES[i],
      x: spot.x,
      y: spot.y,
      star,
      isHome,
      isStation,
      planets,
      wonder,
      common,
      visited: isHome,
      charted: isHome,
      hasAsteroids: !isHome && rng() < 0.75,
      asteroidsMined: 0,
    };
  });

  // The background starfield: 240 fixed stars, three depths.
  const stars = [];
  for (let i = 0; i < 240; i += 1) {
    stars.push({
      x: rng() * 1280,
      y: rng() * 800,
      r: floatIn(rng, 0.5, 1.8),
      tw: floatIn(rng, 0, Math.PI * 2),
      depth: pick(rng, [0.3, 0.6, 1]),
    });
  }
  // Three soft nebulae, fixed in place.
  const nebulae = [
    { x: 950, y: 140, r: 260, color: '124, 58, 237' },
    { x: 240, y: 640, r: 220, color: '14, 165, 164' },
    { x: 620, y: 90, r: 180, color: '219, 39, 119' },
  ];
  return { systems, stars, nebulae, seed: ATLAS.seed };
}

/** The system at map point (x, y) within `radius`, or null. */
export function systemAt(sector, x, y, radius = 34) {
  for (const s of sector.systems) {
    const dx = s.x - x;
    const dy = s.y - y;
    if (dx * dx + dy * dy <= radius * radius) return s;
  }
  return null;
}
