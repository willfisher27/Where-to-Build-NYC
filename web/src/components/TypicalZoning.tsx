// Most common zoning in an area (methodology.md §3): the district with the most lots, in plain words,
// and a bar for each of the five most common districts plus one for all the others.
import { fmtInt, fmtPct } from '../format'
import { zoneLabel } from '../glossary'
import type { ZoneMix } from '../zoneMix'
import { Term } from './Term'

const EXAMPLE_LOT = 2500 // sq ft: a common small NYC lot (25 x 100 ft)

/** "2.43" -> "2.43", "2" -> "2", "0.75" -> "0.75" */
const fmtFar = (far: number) => String(Math.round(far * 100) / 100)
const lotsText = (n: number) => `${fmtInt(n)} ${n === 1 ? 'lot' : 'lots'}`
// under half a percent would round to "0%"
const share = (s: number) => (s < 0.005 ? 'under 1%' : fmtPct(s))

export function TypicalZoning({ mix, where }: { mix: ZoneMix; where: string }) {
  const first = mix.top[0]
  const label = zoneLabel(first.code)
  const bars = [
    ...mix.top.map((r) => ({ key: r.code, name: r.code, sub: zoneLabel(r.code), lots: r.lots, share: r.share, other: false })),
    ...(mix.other ? [{ key: 'other', name: 'Other', sub: 'all other districts', ...mix.other, other: true }] : []),
  ]
  const widest = Math.max(...bars.map((b) => b.share))
  return (
    <div className="zone-mix">
      <p className="explain">
        <strong>Most common zoning {where}: {first.code}</strong>
        {label && ` (${label})`}. {share(first.share)} of the lots where housing is allowed here have this{' '}
        <Term id="zoning_district">zoning district</Term>. {first.code} allows <Term id="floor_area">floor area</Term>{' '}
        up to {fmtFar(first.far)} times the size of the lot (its <Term id="far">floor area ratio</Term>): on a{' '}
        {fmtInt(EXAMPLE_LOT)} sq ft lot, about {fmtInt(Math.round((first.far * EXAMPLE_LOT) / 50) * 50)} sq ft of
        building.
        {/^C/.test(first.code) && ' It is a commercial district where housing is also allowed.'}
      </p>
      <ul className="zone-bars" aria-label={`Share of lots by zoning district ${where}`}>
        {bars.map((b) => (
          <li key={b.key} title={`${b.name}${b.sub ? `: ${b.sub}` : ''}. ${share(b.share)} of lots (${lotsText(b.lots)})`}>
            <span className="zone-bar-name">
              {b.name}
              {b.sub && <span className="sub">{b.sub}</span>}
            </span>
            {/* the bar takes its share of the row, less the room kept for the number beside it */}
            <span className="zone-bar-row">
              <span
                className={b.other ? 'zone-bar zone-bar-other' : 'zone-bar'}
                style={{ width: `calc((100% - 150px) * ${Math.max(b.share / widest, 0.005)})` }}
                aria-hidden
              />
              <span className="zone-bar-value">
                {share(b.share)} ({lotsText(b.lots)})
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
