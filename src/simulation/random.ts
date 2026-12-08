const ZERO_SEED_REPLACEMENT = 0x6d2b_79f5;

export function normalizeSeed(seed: number): number {
  return seed === 0 ? ZERO_SEED_REPLACEMENT : seed >>> 0;
}

export function nextRandom(state: number): [number, number] {
  let next = state >>> 0;
  next ^= next << 13;
  next ^= next >>> 17;
  next ^= next << 5;
  next >>>= 0;
  return [next / 0x1_0000_0000, next];
}
