// "What if all the lots were zoned to…" (methodology.md §3): a hypothetical, not a proposal.
import { useState } from 'react'
import { fmtInt, fmtSqft } from '../format'
import { zoneLabel } from '../glossary'
import { homesText, type BoroughHomeSize } from '../homes'
import type { Meta, Neighborhood } from '../types'
import { levelAbove, whatIf, type WhatIfSet } from '../whatIf'
import { Term } from './Term'

const fmtFar = (far: number) => String(Math.round(far * 100) / 100)
const lots = (n: number) => `${fmtInt(n)} ${n === 1 ? 'lot' : 'lots'}`

export function WhatIf({
  n,
  meta,
  size,
  underNow,
  allNow,
  commonFar,
}: {
  n: Neighborhood
  meta: Meta
  size: BoroughHomeSize
  /** unbuilt floor area today on the underused lots, and on all counted lots */
  underNow: number
  allNow: number
  /** floor area ratio of the most common zoning here, to start one level above it */
  commonFar: number | null
}) {
  const levels = meta.whatif_far ?? []
  const [level, setLevel] = useState(() => levelAbove(levels, commonFar))
  const underLots = n.underused.summary.reduce((a, u) => a + u.lots, 0)
  const w = whatIf(n.whatif ?? [], level, underLots, n.capacity.eligible_lots ?? 0)
  if (!levels.length || !w) return null
  const far = levels.find(([l]) => l === level)?.[1] ?? 0
  const name = `R${level}`

  const line = (title: string, s: WhatIfSet, now: number, each: string) => (
    <div className="stat">
      <span className="stat-label">{title}</span>
      {s.lots === 0 ? (
        <span className="stat-sub">None here.</span>
      ) : (
        <>
          <span className="stat-value whatif-value">{homesText(s.room, size)}</span>
          <span className="stat-sub">
            {s.raised === 0
              ? `No change: today it is ${homesText(now, size)}.`
              : `Up from ${homesText(now, size)} today (${fmtSqft(now)} → ${fmtSqft(s.room)} of unbuilt floor area).`}
          </span>
          <span className="stat-sub whatif-note">
            {s.raised === 0
              ? `${name} is at or below today's zoning on ${s.lots === 1 ? 'this lot' : `all ${lots(s.lots)}`}, so we count 0 more, not fewer.`
              : s.unchanged > 0
                ? `${name} is at or below today's zoning on ${fmtInt(s.unchanged)} of ${lots(s.lots)}; those add 0 more and keep what they allow today. ${name} allows more on the other ${fmtInt(s.raised)}.`
                : `${name} allows more than today's zoning on ${each}.`}
          </span>
        </>
      )}
    </div>
  )

  return (
    <div className="whatif">
      <h3>
        <label htmlFor="whatif-level">What if all the lots were zoned to:</label>{' '}
        <select id="whatif-level" value={level} onChange={(e) => setLevel(Number(e.target.value))}>
          {levels.map(([l, f]) => (
            <option key={l} value={l}>
              R{l} · up to {fmtFar(f)}× the lot
            </option>
          ))}
        </select>
      </h3>
      <p className="explain">
        A what-if, not a plan anyone has proposed. {name} ({zoneLabel(name)}) allows{' '}
        <Term id="floor_area">floor area</Term> up to {fmtFar(far)} times the size of the lot. We give every lot at
        least that much; a lot that already allows more keeps what it has, so the number never goes down.
        {level <= 3 && ' R1, R2 and R3 allow the same floor area; they differ in the kinds of houses allowed.'}
        {level >= 11 && ` ${name} is a new district that isn't mapped anywhere yet and requires a share of affordable homes.`}
      </p>
      <div className="stat-row" aria-live="polite">
        {line('Underused lots only', w.under, underNow, underLots === 1 ? 'this lot' : `all ${lots(underLots)}`)}
        {line('Every lot where housing is allowed', w.all, allNow, `all ${lots(w.all.lots)}`)}
      </div>
      <p className="assumption">
        <strong>Assumptions:</strong> the same {fmtInt(size.low)}–{fmtInt(size.high)} sq ft of building per home as
        above. Lots where zoning allows no housing today (mostly manufacturing) are left out. The count for every lot
        is a ceiling: it would mean replacing most existing buildings. Real limits also depend on height, yard and
        lot-size rules, which we don't model, and homes in low-density districts are usually larger, so fewer would
        fit there.
      </p>
    </div>
  )
}
