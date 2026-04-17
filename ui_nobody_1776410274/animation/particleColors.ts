// Deterministic color assignment per particle type
const PALETTE = [
  { bg: "#22d3ee", glow: "#06b6d4", text: "#cffafe" }, // cyan
  { bg: "#a78bfa", glow: "#7c3aed", text: "#ede9fe" }, // violet
  { bg: "#34d399", glow: "#059669", text: "#d1fae5" }, // emerald
  { bg: "#fb923c", glow: "#ea580c", text: "#ffedd5" }, // orange
  { bg: "#f472b6", glow: "#db2777", text: "#fce7f3" }, // pink
  { bg: "#facc15", glow: "#ca8a04", text: "#fef9c3" }, // yellow
  { bg: "#60a5fa", glow: "#2563eb", text: "#dbeafe" }, // blue
  { bg: "#f87171", glow: "#dc2626", text: "#fee2e2" }, // red
];

const cache = new Map<string, (typeof PALETTE)[number]>();

export function colorForType(type: string) {
  if (cache.has(type)) return cache.get(type)!;
  let hash = 0;
  for (let i = 0; i < type.length; i++) {
    hash = (hash * 31 + type.charCodeAt(i)) >>> 0;
  }
  const color = PALETTE[hash % PALETTE.length]!;
  cache.set(type, color);
  return color;
}
