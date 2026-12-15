import { useCallback, useMemo, useState } from 'react'
import { fmtAcres, fmtInt, fmtPct, fmtSigned } from '../format'
import type { Meta, NtaIndexRow } from '../types'
import { GapsNote, Source } from './Common'
import { CompareMap, type MapKey, type MapMetric } from './CompareMap'

type Key = 'name' | 'built_per_1000' | 'built_net' | 'pipeline_late_per_1000' | 'pipeline_late' | 'pct_built_std' | 'underused_acres'

const COLUMNS: { key: Key; label: string; help: string; num: boolean; fmt: (r: NtaIndexRow) => string }[] = [
  { key: 'name', label: 'Neighborhood', help: '', num: false, fmt: (r) => r.name },
  {
    key: 'pct_built_std',
    label: '% of allowed floor area built',
    help: 'Floor area built, counting each lot up to its limit, as a share of what zoning allows on lots where housing is allowed.',
    num: true,
    fmt: (r) => fmtPct(r.pct_built_std),
  },
  { key: 'underused_acres', label: 'Underused land', help: 'Vacant, parking and low-rise commercial lots where housing is allowed.', num: true, fmt: (r) => fmtAcres(r.underused_acres) },
  {
    key: 'pipeline_late_per_1000',
    label: 'Permitted per 1,000 homes',
    help: 'Net homes permitted or partly finished, per 1,000 homes in 2020. Stalled projects (no action in 3+ years) are left out.',
    num: true,
    fmt: (r) => fmtSigned(Math.round(r.pipeline_late_per_1000 ?? 0)),
  },
  { key: 'pipeline_late', label: 'Permitted', help: 'Net homes permitted or partly finished. Stalled projects are left out.', num: true, fmt: (r) => fmtSigned(r.pipeline_late) },
  {
    key: 'built_per_1000',
    label: 'Built per 1,000 homes',
    help: 'Net homes finished since 2010, per 1,000 homes counted in the 2020 Census.',
    num: true,
    fmt: (r) => fmtSigned(Math.round(r.built_per_1000 ?? 0)),
  },
  { key: 'built_net', label: 'Built since 2010', help: 'Net homes finished since 2010.', num: true, fmt: (r) => fmtSigned(r.built_net) },
]

// Measures the map can shade by (methodology §7), room to grow first.
const MAP_METRICS: MapMetric[] = [
  { key: 'pct_built_std', label: '% of allowed floor area built', fmt: (r) => fmtPct(r.pct_built_std), value: (r) => r.pct_built_std, fmtCut: (n) => fmtPct(n) },
  { key: 'underused_acres', label: 'Underused land', fmt: (r) => fmtAcres(r.underused_acres), value: (r) => r.underused_acres, fmtCut: (n) => `${fmtInt(n)} ac` },
  {
    key: 'pipeline_late_per_1000',
    label: 'Permitted per 1,000 homes',
    fmt: (r) => fmtSigned(Math.round(r.pipeline_late_per_1000 ?? 0)),
    value: (r) => r.pipeline_late_per_1000,
    fmtCut: (n) => fmtInt(n),
  },
  {
    key: 'built_per_1000',
    label: 'Built per 1,000 homes',
    fmt: (r) => fmtSigned(Math.round(r.built_per_1000 ?? 0)),
    value: (r) => r.built_per_1000,
    fmtCut: (n) => fmtInt(n),
  },
]

export function Compare({ index, meta }: { index: NtaIndexRow[]; meta: Meta }) {
  const [view, setView] = useState<'map' | 'table'>('map')
  const [mapKey, setMapKey] = useState<MapKey>('pct_built_std')
  const metric = MAP_METRICS.find((m) => m.key === mapKey)!
  const toTable = useCallback(() => setView('table'), [])
  // most room left first
  const [sort, setSort] = useState<{ key: Key; desc: boolean }>({ key: 'pct_built_std', desc: false })
  const [borough, setBorough] = useState('All')
  const boroughs = useMemo(() => ['All', ...Array.from(new Set(index.map((r) => r.borough))).sort()], [index])

  const rows = useMemo(() => {
    const r = index.filter((x) => !x.non_residential && (borough === 'All' || x.borough === borough))
    const val = (x: NtaIndexRow) => x[sort.key] ?? (sort.desc ? -Infinity : Infinity)
    return r.sort((a, b) => {
      const va = val(a)
      const vb = val(b)
      const c = typeof va === 'string' ? va.localeCompare(vb as string) : (va as number) - (vb as number)
      return sort.desc ? -c : c
    })
  }, [index, sort, borough])

  const nonRes = index.filter((x) => x.non_residential).length

  return (
    <section aria-labelledby="compare-h">
      <h2 id="compare-h" className="visually-hidden">Compare neighborhoods</h2>
      <p className="explain">
        Where is there room to build? The map shades every neighborhood by how much of the floor area its zoning allows
        is already built: darker means more room left. Switch the measure to see underused land, homes permitted, or
        homes built since 2010 (per 1,000 homes in 2020, so big and small neighborhoods compare fairly). Select a
        neighborhood to open it, or switch to the table to sort. "Fast Track" marks the 12 community districts where
        rezonings that add affordable housing get a shorter review from 2027.
      </p>
      <div className="compare-controls">
        <fieldset className="segmented">
          <legend className="visually-hidden">View</legend>
          <label>
            <input type="radio" name="view" checked={view === 'map'} onChange={() => setView('map')} /> Map
          </label>
          <label>
            <input type="radio" name="view" checked={view === 'table'} onChange={() => setView('table')} /> Table
          </label>
        </fieldset>
        {view === 'map' && (
          <label className="picker">
            Shade by{' '}
            <select value={mapKey} onChange={(e) => setMapKey(e.target.value as MapKey)}>
              {MAP_METRICS.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <fieldset className="segmented" style={{ flexWrap: 'wrap' }}>
        <legend className="visually-hidden">Borough</legend>
        {boroughs.map((b) => (
          <label key={b}>
            <input type="radio" name="borough" checked={borough === b} onChange={() => setBorough(b)} /> {b}
          </label>
        ))}
      </fieldset>
      {view === 'map' ? (
        <CompareMap index={index} metric={metric} borough={borough} onFail={toTable} />
      ) : (
      <div className="table-scroll">
        <table className="compare">
          <caption className="visually-hidden">
            {rows.length} neighborhoods, sorted by {COLUMNS.find((c) => c.key === sort.key)?.label}
          </caption>
          <thead>
            <tr>
              <th scope="col" className="num">#</th>
              {COLUMNS.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className={c.num ? 'num' : undefined}
                  aria-sort={sort.key === c.key ? (sort.desc ? 'descending' : 'ascending') : 'none'}
                  title={c.help}
                >
                  <button
                    className="sort-button"
                    onClick={() => setSort((s) => ({ key: c.key, desc: s.key === c.key ? !s.desc : c.key !== 'name' }))}
                  >
                    {c.label}
                    <span aria-hidden> {sort.key === c.key ? (sort.desc ? '▼' : '▲') : ''}</span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.code}>
                <td className="num rank">{i + 1}</td>
                <th scope="row">
                  <a href={`#${r.code}`}>{r.name}</a>
                  <span className="sub">
                    {r.borough}
                    {r.fast_track && ' · Fast Track'}
                  </span>
                </th>
                {COLUMNS.slice(1).map((c) => (
                  <td key={c.key} className="num">
                    {c.fmt(r)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      )}
      <dl className="stage-help">
        {COLUMNS.slice(1).map((c) => (
          <div key={c.key}>
            <dt>{c.label}</dt>
            <dd>{c.help}</dd>
          </div>
        ))}
      </dl>
      <GapsNote>
        <li>
          {fmtInt(nonRes)} areas that are mostly parks, cemeteries, airports or other non-residential land are left out.
        </li>
        <li>
          Neighborhoods are City Planning's 2020 Neighborhood Tabulation Areas, which may not match how residents draw the
          lines.
        </li>
        <li>
          The 2020 home count already includes homes built 2010–2020, so fast-growing places look slightly less
          extreme than against a 2010 count.
        </li>
        <li>% of allowed floor area built measures floor area, not homes, and counts each lot only up to its limit.</li>
        <li>Underused land is a total, so big neighborhoods tend to have more of it.</li>
        <li>The map is also available as a table, which works with a keyboard and screen reader.</li>
      </GapsNote>
      <Source>
        Sources: City Planning Housing Database {meta.releases.housingdb.version} and its neighborhood summary (2020 Census
        homes); PLUTO {meta.releases.pluto.version}.
      </Source>
    </section>
  )
}
