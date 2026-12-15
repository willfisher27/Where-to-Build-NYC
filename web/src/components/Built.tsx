import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { fmtCompact, fmtInt, fmtSigned, units } from '../format'
import { JOB_TYPE_COLOR, STAGE_COLOR, css } from '../theme'
import { fiveYearTrend, lastFullYear } from '../trend'
import type { Span } from '../trend'
import type { Meta, Neighborhood } from '../types'
import { DataTable, GapsNote, Legend, Source } from './Common'

const SERIES = [
  { key: 'new_building', label: 'New buildings' },
  { key: 'alteration', label: 'Alterations (conversions, enlargements)' },
  { key: 'demolition', label: 'Demolitions' },
] as const

// §1 trend: within a tenth of each other reads as the same pace
function pace(recent: Span, prior: Span): string {
  const gap = recent.net - prior.net
  if (Math.abs(gap) <= 0.1 * Math.max(Math.abs(recent.net), Math.abs(prior.net), 1)) return 'about the same pace'
  return gap > 0 ? 'a faster pace' : 'a slower pace'
}
const span = (x: Span) => `${x.from}–${x.to}`

const axis = { stroke: css('axis'), fontSize: 12, tick: { fill: css('text-secondary') } }

export function Built({ n, meta }: { n: Neighborhood; meta: Meta }) {
  const s = n.built.series
  const first = s[0]?.year
  const last = s[s.length - 1]?.year
  const best = [...s].sort((a, b) => b.net - a.net)[0]
  const partialYear = last && meta.releases.housingdb.covers_through.startsWith(String(last))
  // §1: the last five full years against the five before, for homes finished and homes permitted
  const fullYear = last ? lastFullYear(last, meta.releases.housingdb.covers_through) : 0
  const trend = fiveYearTrend(s, fullYear)
  const permitTrend = fiveYearTrend(n.permits, fullYear)

  return (
    <section id="built" aria-labelledby="built-h">
      <h2 id="built-h">Homes built</h2>
      <p className="lede">
        Since {first}, {n.name} has gained <strong>{fmtSigned(n.built.total)} homes</strong> on net
        {best && best.net > 0 ? (
          <>
            {' '}
            — the most in {best.year} ({units(best.net)}).
          </>
        ) : (
          '.'
        )}
      </p>
      {trend && (
        <p>
          <strong>Speeding up or slowing down?</strong> In the last five full years ({span(trend.recent)}) it gained{' '}
          <strong>{fmtSigned(trend.recent.net)} homes</strong>, against {fmtSigned(trend.prior.net)} in the five before (
          {span(trend.prior)}): {pace(trend.recent, trend.prior)}.
          {permitTrend && (
            <>
              {' '}
              Permits, which come first, covered {fmtSigned(permitTrend.recent.net)} homes in {span(permitTrend.recent)}{' '}
              against {fmtSigned(permitTrend.prior.net)} in {span(permitTrend.prior)}.
            </>
          )}
        </p>
      )}
      <p className="explain">
        Each bar is the number of homes finished that year: new buildings and alterations add homes, demolitions
        take them away (shown below the line).
        {partialYear && ` ${last} only covers January–June.`}
      </p>

      <Legend items={SERIES.map((x) => ({ label: x.label, color: JOB_TYPE_COLOR[x.key] }))} />
      <div className="chart" role="img" aria-label={`Bar chart of net homes completed per year in ${n.name}, ${first}–${last}. Table below.`}>
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={s} stackOffset="sign" margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap="20%">
            <CartesianGrid vertical={false} stroke={css('grid')} />
            <XAxis dataKey="year" {...axis} tickLine={false} />
            <YAxis {...axis} tickFormatter={(v: number) => fmtCompact(v)} width={48} axisLine={false} tickLine={false} />
            <ReferenceLine y={0} stroke={css('axis')} />
            <Tooltip
              cursor={{ fill: css('hover') }}
              content={({ active, payload, label }) =>
                active && payload?.length ? (
                  <div className="tooltip">
                    <strong>{label}</strong>
                    {SERIES.map((x) => {
                      const v = payload[0].payload[x.key] as number
                      return v ? (
                        <div key={x.key}>
                          <span className="swatch" style={{ background: JOB_TYPE_COLOR[x.key] }} /> {x.label}: {fmtSigned(v)}
                        </div>
                      ) : null
                    })}
                    <div className="tooltip-total">Net: {fmtSigned(payload[0].payload.net as number)} homes</div>
                  </div>
                ) : null
              }
            />
            {SERIES.map((x) => (
              <Bar key={x.key} dataKey={x.key} stackId="a" fill={JOB_TYPE_COLOR[x.key]} stroke={css('surface')} strokeWidth={1} isAnimationActive={false} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>

      <h3 className="chart-title">Running total since {first}</h3>
      <div className="chart" role="img" aria-label={`Line chart of cumulative net homes gained in ${n.name}. Table below.`}>
        <ResponsiveContainer width="100%" height={140}>
          <LineChart data={s} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={css('grid')} />
            <XAxis dataKey="year" {...axis} tickLine={false} />
            <YAxis {...axis} tickFormatter={(v: number) => fmtCompact(v)} width={48} axisLine={false} tickLine={false} />
            <Tooltip formatter={(v) => [fmtSigned(Number(v)), 'Homes gained since ' + first]} />
            <Line dataKey="cumulative" stroke={css('series-1')} strokeWidth={2} dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <DataTable
        caption={`Net homes completed per year, ${n.name}`}
        columns={['Year', 'New buildings', 'Alterations', 'Demolitions', 'Net', 'Running total']}
        rows={s.map((r) => [r.year, fmtInt(r.new_building), fmtInt(r.alteration), fmtInt(r.demolition), fmtSigned(r.net), fmtSigned(r.cumulative)])}
      />

      <h3>Homes permitted each year</h3>
      <p className="explain">
        A permit comes before a finished home, about two years before for a typical new building, so this chart hints
        at what the next few years of the chart above will look like. Each bar is the net homes in projects that got
        their first construction permit that year.
        {partialYear && ` ${last} only covers January–June.`}
      </p>
      <div className="chart" role="img" aria-label={`Bar chart of net homes permitted per year in ${n.name}, ${first}–${last}. Table below.`}>
        <ResponsiveContainer width="100%" height={180}>
          <BarChart data={n.permits} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap="20%">
            <CartesianGrid vertical={false} stroke={css('grid')} />
            <XAxis dataKey="year" {...axis} tickLine={false} />
            <YAxis {...axis} tickFormatter={(v: number) => fmtCompact(v)} width={48} axisLine={false} tickLine={false} />
            <ReferenceLine y={0} stroke={css('axis')} />
            <Tooltip
              cursor={{ fill: css('hover') }}
              content={({ active, payload, label }) =>
                active && payload?.length ? (
                  <div className="tooltip">
                    <strong>{label}</strong>
                    <div>
                      {fmtSigned(payload[0].payload.net as number)} homes permitted · {fmtInt(payload[0].payload.jobs as number)} projects
                    </div>
                  </div>
                ) : null
              }
            />
            <Bar dataKey="net" fill={STAGE_COLOR.permitted} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <DataTable
        caption={`Net homes permitted per year, ${n.name}`}
        columns={['Year', 'Net homes permitted', 'Projects']}
        rows={n.permits.map((r) => [r.year, fmtSigned(r.net), fmtInt(r.jobs)])}
      />

      <GapsNote>
        <li>Only legal, permitted work. Illegal conversions and unpermitted units (like some basement apartments) aren't counted.</li>
        <li>A home counts when the building gets its first certificate of occupancy, which can be months after people move in.</li>
        <li>Demolitions are dated when the demolition permit is issued, not when the building comes down.</li>
        <li>Hotels, dorms, shelters and other non-apartment housing are left out.</li>
        <li>
          Permits include projects that never got built or have since stalled.
        </li>
      </GapsNote>
      <Source>
        Source: NYC Department of City Planning, Housing Database {meta.releases.housingdb.version} (covers through{' '}
        {meta.releases.housingdb.covers_through}). Net Class A units (ordinary apartments and houses) by year of completion,
        and by year of first permit.
      </Source>
    </section>
  )
}
