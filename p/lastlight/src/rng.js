// Seedable PRNG (mulberry32). All randomness in the world goes through one of these.
// rng(seed) → a function returning [0, 1). rng(r.state()) resumes exactly where r left off (for saves).
export function rng(seed) {
  let a = seed | 0;
  const f = function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.state = () => a;
  return f;
}
