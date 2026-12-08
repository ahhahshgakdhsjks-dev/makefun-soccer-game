// A tiny seeded random number generator (mulberry32) plus the small helpers
// the game uses, so every match can be replayed exactly from its seed.
// Nothing here touches the DOM, which keeps the match logic testable in Node.

export function makeRng(seed) {
  let state = (seed >>> 0) || 0x9e3779b9;
  return {
    seed,
    next() {
      state |= 0;
      state = (state + 0x6d2b79f5) | 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    // A float in [min, max).
    range(min, max) {
      return min + this.next() * (max - min);
    },
    // An integer in [min, max] inclusive.
    int(min, max) {
      return min + Math.floor(this.next() * (max - min + 1));
    },
    // True with the given probability.
    chance(p) {
      return this.next() < p;
    },
    pick(list) {
      return list[Math.floor(this.next() * list.length)];
    },
  };
}
