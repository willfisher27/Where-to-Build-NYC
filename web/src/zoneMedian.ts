// Typical zoning for an area (methodology.md §3): the zoning district of the middle lot when every
// counted lot is lined up by the floor area ratio its district allows, least first.

/** [district, residential floor area ratio], ordered least floor area first (meta.nearby.zones) */
export type ZoneRow = [string, number]

export interface MedianZone {
  code: string
  far: number
  /** lots in the line-up */
  lots: number
}

/**
 * counts: lots per zone index (the index into `zones`, which is already in line-up order).
 * With an even number of lots the lower of the two middle lots is used, the same as the pipeline.
 */
export function medianZone(counts: Record<number, number>, zones: ZoneRow[]): MedianZone | null {
  const total = Object.values(counts).reduce((a, n) => a + n, 0)
  if (total <= 0) return null
  const middle = Math.floor((total + 1) / 2)
  let seen = 0
  for (let i = 0; i < zones.length; i++) {
    seen += counts[i] ?? 0
    if (seen >= middle) return { code: zones[i][0], far: zones[i][1], lots: total }
  }
  return null
}
