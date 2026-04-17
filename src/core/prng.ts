export interface RandomState {
  seed: number;
}

const FNV_OFFSET = 2166136261;
const FNV_PRIME = 16777619;

export function normalizeSeed(seed: number | string): number {
  if (typeof seed === "number") {
    if (!Number.isFinite(seed)) {
      throw new Error("Seed must be a finite number or string.");
    }
    const normalized = Math.floor(Math.abs(seed)) >>> 0;
    return normalized === 0 ? 1 : normalized;
  }

  let hash = FNV_OFFSET;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, FNV_PRIME);
  }
  hash >>>= 0;
  return hash === 0 ? 1 : hash;
}

export function nextRandom(state: RandomState): { value: number; state: RandomState } {
  let x = state.seed >>> 0;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  const next = x >>> 0;
  const value = next / 4294967296;
  return { value, state: { seed: next === 0 ? 1 : next } };
}
