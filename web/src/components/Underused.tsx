import { useState } from 'react'
import { fmtAcres, fmtInt, fmtPct, fmtSqft } from '../format'
import { UNDERUSED_GROUP, UNDERUSED_GROUP_COLOR } from '../theme'
import type { Meta, Neighborhood, UnderusedLot } from '../types'
import { GapsNote, Source } from './Common'
import { Term, Zone } from './Term'

function flags(l: UnderusedLot) {
  const f: string[] = []
  if (l.flag_city_owned) f.push('City-owned')
  if (l.flag_landmark) f.push('Landmark')
  if (l.flag_histdist) f.push('Historic district')
  if (l.flag_edesig) f.push('Environmental (E) designation')
  return f.join(' · ')
}

export function Underused({ n, meta }: { n: Neighborhood; meta: Meta }) {
  const [showAll, setShowAll] = useState(false)
  const [cityOnly, setCityOnly] = useState(false)
  const { summary, excluded_active_new_building, excluded_combined_site, city_owned: city, needs_rezoning: rezone } = n.underused
  const total = summary.reduce((a, s) => a + s.lots, 0)
  const acres = summary.reduce((a, s) => a + s.acres, 0)
  const lots = cityOnly ? n.underused.lots.filter((l) => l.flag_city_owned) : n.underused.lots
  const shown = showAll ? lots : lots.slice(0, 10)

  return (
    <section id="underused" aria-labelledby="underused-h">
      <h2 id="underused-h">Underused lots</h2>
      <p className="lede">
        <strong>{fmtInt(total)} lots</strong> ({fmtAcres(acres)}) in {n.name} are vacant, parking, or low-rise
        commercial buildings on land where <Term id="zoning">zoning</Term> allows housing.
        {city && city.lots > 0 && (
          <>
            {' '}
            <strong>
              {fmtInt(city.lots)} of them ({fmtAcres(city.acres)})
            </strong>{' '}
            {city.lots === 1 ? 'is' : 'are'} owned by the city, with {fmtSqft(city.unused_area)} of unbuilt floor area
            allowed.
          </>
        )}
      </p>

      <div className="table-scroll">
        <table>
          <caption className="visually-hidden">Underused lots by type, {n.name}</caption>
          <thead>
            <tr>
              <th scope="col">Type</th>
              <th scope="col" className="num">Lots</th>
              <th scope="col" className="num">Land</th>
              <th scope="col" className="num">Unbuilt floor area allowed</th>
            </tr>
          </thead>
          <tbody>
            {summary.map((s) => (
              <tr key={s.category}>
                <th scope="row">
                  <span className="swatch" style={{ background: UNDERUSED_GROUP_COLOR[UNDERUSED_GROUP[s.category]] }} aria-hidden />{' '}
                  {s.label}
                </th>
                <td className="num">{fmtInt(s.lots)}</td>
                <td className="num">{fmtAcres(s.acres)}</td>
                <td className="num">{fmtSqft(s.unused_area)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {n.underused.lots.length > 0 && (
        <>
          <h3>Lots with the most unbuilt room</h3>
          {city && city.lots > 0 && (
            <label className="check">
              <input
                type="checkbox"
                checked={cityOnly}
                onChange={(e) => {
                  setCityOnly(e.target.checked)
                  setShowAll(false)
                }}
              />{' '}
              Show only the {fmtInt(city.lots)} city-owned {city.lots === 1 ? 'lot' : 'lots'}
            </label>
          )}
          <div className="table-scroll">
            <table className="projects">
              <thead>
                <tr>
                  <th scope="col">Address</th>
                  <th scope="col">Today</th>
                  <th scope="col">Zoning</th>
                  <th scope="col" className="num">Lot size</th>
                  <th scope="col" className="num">Built</th>
                  <th scope="col" className="num">Unbuilt allowed</th>
                  <th scope="col">Notes</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((l) => (
                  <tr key={l.bbl}>
                    <th scope="row">{l.address || `Lot ${l.bbl}`}</th>
                    <td>{summary.find((s) => s.category === l.category)?.label}</td>
                    <td>
                      <Zone code={l.zonedist1} stacked />
                    </td>
                    <td className="num">{fmtSqft(l.lotarea)}</td>
                    <td className="num">{fmtPct(l.pct_built)}</td>
                    <td className="num">{fmtSqft(l.unused_area)}</td>
                    <td>{flags(l)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {lots.length > 10 && (
              <button className="link-button" onClick={() => setShowAll(!showAll)}>
                {showAll ? 'Show fewer' : `Show all ${fmtInt(lots.length)} lots`}
              </button>
            )}
          </div>
        </>
      )}

      {rezone && rezone.lots > 0 && (
        <details className="table-view rezone">
          <summary>
            {fmtInt(rezone.lots)} more vacant or parking {rezone.lots === 1 ? 'lot' : 'lots'} would need a rezoning
          </summary>
          <p className="explain">
            Another {fmtInt(rezone.lots)} vacant or parking {rezone.lots === 1 ? 'lot' : 'lots'} ({fmtAcres(rezone.acres)})
            in {n.name} {rezone.lots === 1 ? 'sits' : 'sit'} where zoning doesn't allow housing at all, mostly
            manufacturing districts. Housing could only go there after a <Term id="rezoning">rezoning</Term>.{' '}
            {rezone.lots === 1 ? 'It isn’t' : 'They aren’t'} counted in any number above, and we give no floor area for{' '}
            {rezone.lots === 1 ? 'it' : 'them'} because none is allowed today.
          </p>
          <div className="table-scroll">
            <table>
              <caption className="visually-hidden">Vacant and parking lots where housing isn't allowed, {n.name}</caption>
              <thead>
                <tr>
                  <th scope="col">Type</th>
                  <th scope="col" className="num">Lots</th>
                  <th scope="col" className="num">Land</th>
                </tr>
              </thead>
              <tbody>
                {rezone.summary.map((r) => (
                  <tr key={r.category}>
                    <th scope="row">{r.label}</th>
                    <td className="num">{fmtInt(r.lots)}</td>
                    <td className="num">{fmtAcres(r.acres)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="explain">
            Only vacant land, parking lots and garages are counted here. Warehouses and stores in these districts are
            left out: with no housing floor area allowed, there's no limit to measure "low-rise" against, and many are
            working businesses. Lots under 2,000 sq ft, alley lots and park land are left out too.
          </p>
        </details>
      )}

      <GapsNote>
        <li>
          Lot types come from city tax records, which lag reality. Some "vacant" lots are active construction sites, and
          some parking lots are used differently than recorded.
        </li>
        <li>
          {fmtInt(excluded_active_new_building)} lots that already have a new building in the pipeline are left out.
        </li>
        <li>
          {fmtInt(excluded_combined_site)} lots are left out because they're part of a combined zoning lot (or sold their
          development rights) and the combined site has already used most of its allowed floor area.
        </li>
        <li>
          Lots under 2,000 sq ft, alley lots, NYCHA land, and government sites like schools and firehouses are left out.
        </li>
        <li>Being underused doesn't mean a lot is for sale or that building there is practical.</li>
        <li>
          "City-owned" comes from the owner type in city tax records. It doesn't mean the lot is available: some are in
          use, leased, or already promised to a project. Land held by state, federal or other public bodies isn't
          included.
        </li>
        <li><strong>Not legal advice.</strong> Zoning figures are estimates, not a zoning determination.</li>
      </GapsNote>
      <Source>
        Source: NYC Department of City Planning, PLUTO {meta.releases.pluto.version}; Housing Database{' '}
        {meta.releases.housingdb.version}. Low-rise warehouses, retail and auto uses count only if they're two floors
        or less (warehouses) and under 25% of allowed floor area.
      </Source>
    </section>
  )
}
