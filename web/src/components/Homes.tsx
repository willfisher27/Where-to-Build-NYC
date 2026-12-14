import { fmtInt } from '../format'
import type { BoroughHomeSize, HomeSizes } from '../homes'

/** D25: the labeled assumption behind every home count (CLAUDE.md "Floor area ≠ units"). */
export function HomeSizeAssumption({ size, sizes }: { size: BoroughHomeSize; sizes: HomeSizes }) {
  const range = `${fmtInt(size.low)}–${fmtInt(size.high)} sq ft`
  const which = size.fallback
    ? `the ${fmtInt(size.buildings)} buildings citywide with ${sizes.min_homes} or more homes finished since ${sizes.since} (${size.name} has only ${fmtInt(size.own_buildings ?? 0)}, too few to use on its own)`
    : `the ${fmtInt(size.buildings)} ${size.name} buildings with ${sizes.min_homes} or more homes finished since ${sizes.since}`
  return (
    <p className="assumption" role="note">
      <strong>Assumption:</strong> {range} of building per home, the middle half of {which}. That includes halls,
      walls, lobbies and ground-floor shops. Bigger homes would mean fewer of them. A rough range, not a forecast.
    </p>
  )
}
