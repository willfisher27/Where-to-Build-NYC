// Color scales for the Compare map (methodology §7). No imports, so `node --test` can run
// tests/compareScale.test.ts directly.

/** Two significant figures, keeping the sign (1,234 → 1,200; -0.0456 → -0.046; 0 → 0). */
export function nice(n: number): number {
  if (n === 0 || !Number.isFinite(n)) return 0
  const step = 10 ** (Math.floor(Math.log10(Math.abs(n))) - 1)
  return Math.round(n / step) * step
}

/** Quintile cut points (rounded, duplicates dropped): value ≥ cut[i] goes in bin i + 1. */
export function quintiles(values: number[]): number[] {
  const v = values.filter(Number.isFinite).sort((a, b) => a - b)
  if (v.length < 5) return []
  const cuts = [1, 2, 3, 4].map((k) => nice(v[Math.floor((k * v.length) / 5)]))
  return cuts.filter((c, i) => i === 0 || c > cuts[i - 1])
}

/** Which bin a value falls in, given ascending cut points (0 … cuts.length). */
export function binOf(v: number, cuts: number[]): number {
  let i = 0
  while (i < cuts.length && v >= cuts[i]) i++
  return i
}

/** Legend labels for cut points: "Under a", "a–b", …, "z or more". */
export function binLabels(cuts: number[], fmt: (n: number) => string): string[] {
  if (cuts.length === 0) return ['All']
  return [
    `Under ${fmt(cuts[0])}`,
    ...cuts.slice(1).map((c, i) => `${fmt(cuts[i])}–${fmt(c)}`),
    `${fmt(cuts[cuts.length - 1])} or more`,
  ]
}
