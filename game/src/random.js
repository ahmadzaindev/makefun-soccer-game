// Deterministic random numbers for Nusantara Strike. Every random choice
// in a match comes from one seeded generator, so a screenshot scene or a
// headless test that fixes the seed replays the same match every time.

export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return {
    next() {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    range(min, max) {
      return min + this.next() * (max - min);
    },
    pick(list) {
      return list[Math.floor(this.next() * list.length) % list.length];
    },
    chance(p) {
      return this.next() < p;
    },
  };
}
