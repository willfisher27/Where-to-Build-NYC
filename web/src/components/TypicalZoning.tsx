// Typical zoning of an area (methodology.md §3): the middle lot's zoning district, in plain words.
import { fmtInt } from '../format'
import { zoneLabel } from '../glossary'
import { Term } from './Term'

const EXAMPLE_LOT = 2500 // sq ft: a common small NYC lot (25 x 100 ft)

/** "2.43" -> "2.43", "2" -> "2", "0.75" -> "0.75" */
const fmtFar = (far: number) => String(Math.round(far * 100) / 100)

export function TypicalZoning({ code, far, where }: { code: string; far: number; where: string }) {
  const label = zoneLabel(code)
  return (
    <p className="explain typical-zoning">
      <strong>Typical zoning {where}: {code}</strong>
      {label && ` (${label})`}. That is the <Term id="zoning_district">zoning district</Term> of the middle lot when
      every lot where housing is allowed is lined up from the least floor area allowed to the most, so half the lots
      allow this much or less and half allow this much or more. {code} allows{' '}
      <Term id="floor_area">floor area</Term> up to {fmtFar(far)} times the size of the lot (its{' '}
      <Term id="far">floor area ratio</Term>): on a {fmtInt(EXAMPLE_LOT)} sq ft lot, about{' '}
      {fmtInt(Math.round((far * EXAMPLE_LOT) / 50) * 50)} sq ft of building.
      {/^C/.test(code) && ' It is a commercial district where housing is also allowed.'}
    </p>
  )
}
