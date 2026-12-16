// "What if every lot were zoned…" (methodology.md §3): pick the row for a level and say what changed.

/** [level, floor area ratio] for R1…R12 (meta.whatif_far) */
export type LevelFar = [number, number]
/** [level, underused room, underused lots raised, all room, all lots raised] (neighborhood file) */
export type WhatIfRow = [number, number, number, number, number]

export interface WhatIfSet {
  /** unbuilt floor area allowed if every lot had at least this level */
  room: number
  /** lots the level allows more on than today */
  raised: number
  /** lots already zoned at or above the level, counted as they are today */
  unchanged: number
  lots: number
}

export function whatIf(rows: WhatIfRow[], level: number, underLots: number, allLots: number): { under: WhatIfSet; all: WhatIfSet } | null {
  const r = rows.find((x) => x[0] === level)
  if (!r) return null
  return {
    under: { room: r[1], raised: r[2], unchanged: Math.max(underLots - r[2], 0), lots: underLots },
    all: { room: r[3], raised: r[4], unchanged: Math.max(allLots - r[4], 0), lots: allLots },
  }
}

/** The lowest level that allows more floor area than `far` (the area's most common zoning); the top level if none does. */
export function levelAbove(levels: LevelFar[], far: number | null | undefined): number {
  const sorted = [...levels].sort((a, b) => a[0] - b[0])
  if (far == null) return sorted[Math.min(5, sorted.length - 1)]?.[0] ?? 6
  return (sorted.find(([, f]) => f > far + 1e-9) ?? sorted[sorted.length - 1])[0]
}
