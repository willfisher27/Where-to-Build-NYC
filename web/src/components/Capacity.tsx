import { fmtInt, fmtPct, fmtSqft } from '../format'
import type { Meta, Neighborhood } from '../types'
import { jumpTo } from '../jump'
import { homesText, sizeFor } from '../homes'
import { GapsNote, Source } from './Common'
import { HomeSizeAssumption } from './Homes'

export function Capacity({ n, meta, citywidePct }: { n: Neighborhood; meta: Meta; citywidePct: number }) {
  const c = n.capacity
  const pct = c.pct_built_std
  if (pct == null || !c.allowed_std_area) {
    return (
      <section id="capacity" aria-labelledby="capacity-h">
        <h2 id="capacity-h">Room to grow</h2>
        <p>Zoning doesn't allow housing on enough lots here to measure this.</p>
      </section>
    )
  }
  const fill = Math.min(pct, 1)
  // D26: built floor area counted up to each lot's (or combined site's) limit
  const counted = c.counted_built_area ?? c.built_area
  const overBuilt = Math.max((c.built_area ?? 0) - (counted ?? 0), 0)
  // unbuilt allowed floor area; lots already over their limit count as 0 (D25)
  const unused = c.room_area ?? Math.max((c.allowed_std_area ?? 0) - (c.built_area ?? 0), 0)
  const size = sizeFor(meta.home_size, n.code)
  const underLots = n.underused.summary.reduce((a, u) => a + u.lots, 0)
  const underRoom = n.underused.summary.reduce((a, u) => a + u.unused_area, 0)

  return (
    <section id="capacity" aria-labelledby="capacity-h">
      <h2 id="capacity-h">Room to grow</h2>
      <p className="lede">
        {n.name} has built <strong>{fmtPct(pct)}</strong> of the floor area its zoning allows.
      </p>
      <p className="explain">
        We add up the floor area of every building on lots where housing is allowed, counting each lot only up to its
        own limit, and compare it with the most floor area zoning lets those lots have. Citywide the figure is{' '}
        {fmtPct(citywidePct)}.
        {overBuilt > 0.01 * (c.allowed_std_area ?? 0) &&
          ` Some buildings here are bigger than today’s zoning allows, usually because they went up under older rules (${fmtSqft(overBuilt)} more than their limits). They count as full, so that extra floor area doesn’t hide the room left on other lots.`}
      </p>

      <div className="meter" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct * 100)} aria-label="Share of allowed floor area built">
        <div className="meter-fill" style={{ width: `${fill * 100}%` }} />
      </div>
      <div className="meter-labels">
        <span>Built (up to each lot’s limit): {fmtSqft(counted)}</span>
        <span>Allowed: {fmtSqft(c.allowed_std_area)}</span>
      </div>

      <div className="stat-row">
        <div className="stat">
          <span className="stat-label">Unbuilt floor area allowed</span>
          <span className="stat-value">{fmtSqft(unused)}</span>
          <span className="stat-sub">across {fmtInt(c.eligible_lots)} lots</span>
        </div>
        {c.extra_aff_pct != null && c.extra_aff_pct > 0.0005 && (
          <div className="stat">
            <span className="stat-label">With affordable housing</span>
            <span className="stat-value">+{fmtPct(c.extra_aff_pct, c.extra_aff_pct < 0.1 ? 1 : 0)}</span>
            <span className="stat-sub">more floor area allowed</span>
          </div>
        )}
      </div>
      {c.extra_aff_pct != null && c.extra_aff_pct > 0.0005 && (
        <p className="explain">
          Buildings that include affordable homes may build up to {fmtPct(c.extra_aff_pct, c.extra_aff_pct < 0.1 ? 1 : 0)} more
          floor area under the City of Yes rules. Counting that bonus, {n.name} has built {fmtPct(c.pct_built_aff)} of what's allowed.
        </p>
      )}

      {size && meta.home_size && (
        <div className="homes-estimate">
          <h3>Roughly how many homes?</h3>
          <p>
            {underLots > 0 ? (
              <>
                The {fmtInt(underLots)}{' '}
                <a href="#underused" onClick={(e) => jumpTo(e, 'underused')}>
                  underused lots
                </a>{' '}
                here (vacant land, parking and low-rise buildings) have room for <strong>{homesText(underRoom, size)}</strong>.{' '}
              </>
            ) : (
              <>None of the lots here are on our underused list (vacant land, parking and low-rise buildings). </>
            )}
            If every lot were built to its zoning limit, the unbuilt floor area would hold {homesText(unused, size)}: a
            theoretical ceiling, not a forecast.
          </p>
          <HomeSizeAssumption size={size} sizes={meta.home_size} />
        </div>
      )}

      <GapsNote>
        <li>
          <strong>Floor area isn't homes.</strong> The home counts above are a rough range from typical recent buildings.
          The real number depends on unit sizes, building design and other zoning rules, and on whether owners build at
          all: most lots never get rebuilt.
        </li>
        <li>
          The home counts are for floor area not yet built, so a lot that is rebuilt keeps the homes its current floor
          area holds; tearing down an existing building can still displace the people living there.
        </li>
        <li>
          The allowed figure is a ceiling. In R6–R8 districts it uses whichever building type allows more, including the
          higher limit near streets 75 ft or wider; real buildings often can't reach it because of height and setback rules.
        </li>
        <li>
          Landmarks and historic districts are included, but building there is harder: {fmtInt(c.flag_landmark)} landmark
          lots and {fmtInt(c.flag_histdist)} lots in historic districts here.
        </li>
        <li>
          Lots split between zoning districts use the district covering most of the lot ({fmtInt(c.flag_splitzone)} lots).
          {c.partly_residential_lots ? ` ${fmtInt(c.partly_residential_lots)} lots where housing is allowed on only part of the lot are left out.` : ''}
        </li>
        <li>Parks, cemeteries, transportation and utility sites, and NYCHA developments are left out.</li>
        <li>
          Rezonings approved after {meta.releases.pluto.source_dates.zoning} aren't reflected yet; see{' '}
          <a href="#zoning" onClick={(e) => jumpTo(e, 'zoning')}>Zoning changes</a>.
        </li>
        <li>Lots combined into one zoning lot, or that sold unused floor area to a neighbor, are counted lot by lot.</li>
        <li><strong>Not legal advice.</strong> These are estimates, not a zoning determination. Check ZoLa or a professional before acting.</li>
      </GapsNote>
      <Source>
        Source: NYC Department of City Planning, PLUTO {meta.releases.pluto.version} (zoning as of{' '}
        {meta.releases.pluto.source_dates.zoning}; building data as of {meta.releases.pluto.source_dates.dof_tax_data}).
        Allowed area = maximum residential FAR × lot area.
      </Source>
    </section>
  )
}
