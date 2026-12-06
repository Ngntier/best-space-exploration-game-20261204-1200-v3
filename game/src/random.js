// Starfall Atlas: deterministic randomness. One job: a seeded RNG and helpers,
// so the sector, the starfield and every staged screenshot are identical on
// every run from the same seed.

/** Mulberry32: a small, fast, deterministic PRNG. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pick one item from `list` using `rng`. */
export function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

/** An integer in [min, max] from `rng`. */
export function intIn(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** A float in [min, max) from `rng`. */
export function floatIn(rng, min, max) {
  return min + rng() * (max - min);
}

/** Fisher-Yates shuffle of a copy of `list`, using `rng`. */
export function shuffled(rng, list) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}
