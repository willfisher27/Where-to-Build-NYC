import { fmtInt, fmtPct, fmtSqft } from '../format'
import { homesShort, sizeFor } from '../homes'
import { jumpTo } from '../jump'
import { ordinal, rankOf } from '../rank'
import type { Meta, Neighborhood, NtaIndexRow } from '../types'
import { FloorAreaExplainer } from './FloorArea'
import { Term } from './Term'

// Top of a neighborhood page, before the map: how much room zoning leaves (methodology §3, D25/D26).
// The full explanation, caveats and sources are in the "How much it can grow" section below.
export function RoomSummary({ n, meta, index }: { n: Neighborhood; meta: Meta; index: NtaIndexRow[] }) {
  const c = n.capacity
  const pct = c.pct_built_std
  if (pct == null || !c.allowed_std_area)
    return (
      <section className="room-summary" aria-labelledby="room-summary-h">
        <h2 id="room-summary-h">Room left to build</h2>
        <p>Zoning doesn't allow housing on enough lots in {n.name} to measure how much room is left.</p>
      </section>
    )
  const room = c.room_area ?? Math.max(c.allowed_std_area - (c.built_area ?? 0), 0)
  const size = sizeFor(meta.home_size, n.code)
  const underLots = n.underused.summary.reduce((a, u) => a + u.lots, 0)
  const underRoom = n.underused.summary.reduce((a, u) => a + u.unused_area, 0)
  // §7: place among residential neighborhoods, least built (most left to build) first
  const rank = rankOf(index, n.code, (r) => r.pct_built_std, 'asc')

  return (
    <section className="room-summary" aria-labelledby="room-summary-h">
      <h2 id="room-summary-h">Room left to build</h2>
      <p className="lede">
        {n.name} has built <strong>{fmtPct(pct)}</strong> of the <Term id="floor_area">floor area</Term> its zoning
        allows, leaving <strong>{fmtSqft(room)}</strong> unbuilt.
        {rank && (
          <>
            {' '}
            That ranks <strong>{ordinal(rank.rank)} of {fmtInt(rank.of)}</strong> neighborhoods for the share left to
            build (1st has the most left).
          </>
        )}{' '}
        Citywide the figure is {fmtPct(meta.citywide.pct_built_std)} built.
      </p>
      <div
        className="meter"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pct * 100)}
        aria-label="Share of allowed floor area built"
      >
        <div className="meter-fill" style={{ width: `${Math.min(pct, 1) * 100}%` }} />
      </div>
      <div className="meter-labels">
        <span>Built {fmtPct(pct)}</span>
        <span>Left to build {fmtPct(1 - pct)}</span>
      </div>
      <FloorAreaExplainer />
      <div className="stat-row">
        {size && (
          <div className="stat">
            <span className="stat-label">If every lot were built out</span>
            <span className="stat-value">{homesShort(room, size)}</span>
            <span className="stat-sub">homes, roughly (a ceiling, not a forecast)</span>
          </div>
        )}
        <div className="stat">
          <span className="stat-label">Underused lots</span>
          <span className="stat-value">{fmtInt(underLots)}</span>
          <span className="stat-sub">vacant, parking or low-rise, where housing is allowed</span>
        </div>
        {size && underLots > 0 && (
          <div className="stat">
            <span className="stat-label">Room on underused lots</span>
            <span className="stat-value">{homesShort(underRoom, size)}</span>
            <span className="stat-sub">homes, roughly</span>
          </div>
        )}
      </div>
      <p className="disclaimer-short">
        {size && `Homes assume ${fmtInt(size.low)}–${fmtInt(size.high)} sq ft each, like recent buildings. `}
        Estimates, not a zoning determination.{' '}
        <a href="#capacity" onClick={(e) => jumpTo(e, 'capacity')}>
          More about this number ↓
        </a>{' '}
        · <a href="#method">How we figure this</a>
      </p>
    </section>
  )
}
