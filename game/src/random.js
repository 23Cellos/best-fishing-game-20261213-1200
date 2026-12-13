// Seeded randomness (mulberry32). The same seed deals the same tides, bites and
// fish, which is what makes the ?shot= screenshot scenes repeatable.

export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A float in [lo, hi) drawn from a createRandom function. */
export function range(random, lo, hi) {
  return lo + random() * (hi - lo);
}

/** An integer in [lo, hi] inclusive drawn from a createRandom function. */
export function intRange(random, lo, hi) {
  return lo + Math.floor(random() * (hi - lo + 1));
}
