// rng.js — deterministic seeded random for STAR CHART COMMAND.
// One job: a small mulberry32 generator so the starfield and the AI
// autopilot's tie-breaks are identical on every load with the same seed.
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

// Pick `count` distinct items from `list` with the seeded rng.
export function seededPick(rng, list, count) {
  const pool = list.slice();
  const out = [];
  while (pool.length > 0 && out.length < count) {
    out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  }
  return out;
}
