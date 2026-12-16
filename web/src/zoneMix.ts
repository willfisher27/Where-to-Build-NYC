// Most common zoning in an area (methodology.md §3): counted lots per zoning district, as shares.

export interface ZoneCount {
  code: string
  /** residential floor area ratio the district allows */
  far: number
  lots: number
}
export interface ZoneShare extends ZoneCount {
  share: number
}
export interface ZoneMix {
  /** the districts with the most lots, most first (ties by name); top[0] is the most common */
  top: ZoneShare[]
  /** every other district together; null when there are none */
  other: { lots: number; share: number } | null
  total: number
}

/**
 * rows: lots per district (any order; may already be cut to the top few).
 * total: all counted lots in the area, so "other" is whatever the top `keep` don't cover.
 */
export function zoneMix(rows: ZoneCount[], total: number, keep = 5): ZoneMix | null {
  if (total <= 0) return null
  const sorted = rows.filter((r) => r.lots > 0).sort((a, b) => b.lots - a.lots || a.code.localeCompare(b.code))
  if (!sorted.length) return null
  const top = sorted.slice(0, keep).map((r) => ({ ...r, share: r.lots / total }))
  const rest = total - top.reduce((a, r) => a + r.lots, 0)
  return { top, other: rest > 0 ? { lots: rest, share: rest / total } : null, total }
}
