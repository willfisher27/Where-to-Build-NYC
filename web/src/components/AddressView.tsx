// Address lookup (methodology.md §5): one lot's zoning summary + what's coming nearby.
import { useEffect, useMemo, useRef, useState } from 'react'
import { fmtDate, fmtInt, fmtPct, fmtSigned, fmtSqft } from '../format'
import {
  DEFAULT_RADIUS_MI,
  FEET_PER_MILE,
  LAND_USE,
  RADII_MI,
  circle,
  fmtMiles,
  loadLot,
  loadNearby,
  recallMatch,
} from '../lookup'
import { BASEMAP, maplibregl, popup } from '../maplibre'
import { ROOM_LEGEND, addRoomLayers, showRoom } from '../roomLayer'
import { zoneLabel } from '../glossary'
import { STAGE_COLOR, UNDERUSED_GROUP, UNDERUSED_GROUP_COLOR, UNDERUSED_GROUP_LABEL } from '../theme'
import type { LotDetail, Meta, NearAffordable, NearRezoning, NearZoningLot, NearbyCell, NtaIndexRow, StageKey } from '../types'
import { zoneMix } from '../zoneMix'
import { FastTrackNote, REZONING_STAGE, zapUrl } from './ZoningChanges'
import { TypicalZoning } from './TypicalZoning'
import { jumpTo } from '../jump'
import { homesText, sizeFor } from '../homes'
import { HomeSizeAssumption } from './Homes'
import { GapsNote, Legend, Source } from './Common'
import { Term, Zone } from './Term'

const STAGE_LABEL: Record<StageKey, string> = {
  filed: 'Filed',
  under_review: 'Under review',
  permitted: 'Permitted',
  partly_finished: 'Partly finished',
}
const DOB_TYPE_LABEL: Record<string, string> = {
  'ALT-CO - New Building with Existing Elements to Remain': 'New building (keeps parts of old)',
  'Alteration CO': 'Alteration',
  'Full Demolition': 'Demolition',
}
const typeLabel = (t: string) => DOB_TYPE_LABEL[t] ?? t

// PLUTO TrnstZone in plain words (same zones as pipeline/nychousing/metrics.py TRANSIT_ZONES)
const IN_TRANSIT_ZONE = ['Manhattan Core and Long Island City Parking Areas', 'Inner Transit Zone', 'Outer Transit Zone']
function transitText(z: string | null): string {
  if (!z) return '—'
  if (IN_TRANSIT_ZONE.includes(z)) return `Yes (${z.replace(' Parking Areas', '')})`
  return z.startsWith('Special') ? 'No (an area with its own parking rules)' : 'No'
}

type Loaded<T> = { state: 'loading' } | { state: 'done'; value: T } | { state: 'error' }

export function AddressView({ bbl, meta, index }: { bbl: string; meta: Meta; index: NtaIndexRow[] }) {
  const match = useMemo(() => recallMatch(bbl), [bbl])
  const [lot, setLot] = useState<Loaded<LotDetail | null>>({ state: 'loading' })
  const [radiusMi, setRadiusMi] = useState<number>(DEFAULT_RADIUS_MI)
  const [near, setNear] = useState<Loaded<NearbyCell>>({ state: 'loading' })

  useEffect(() => {
    let live = true
    loadLot(meta, bbl)
      .then((value) => live && setLot({ state: 'done', value }))
      .catch(() => live && setLot({ state: 'error' }))
    return () => {
      live = false
    }
  }, [meta, bbl])

  const detail = lot.state === 'done' ? lot.value : null
  // Location: the lot's PLUTO point, else where the geocoder put the address.
  const x = detail?.x_2263 ?? match?.x ?? null
  const y = detail?.y_2263 ?? match?.y ?? null
  const lat = detail?.latitude ?? match?.lat ?? null
  const lon = detail?.longitude ?? match?.lon ?? null

  useEffect(() => {
    if (x == null || y == null) return
    let live = true
    loadNearby(meta, x, y, radiusMi * FEET_PER_MILE)
      .then((value) => live && setNear({ state: 'done', value }))
      .catch(() => live && setNear({ state: 'error' }))
    return () => {
      live = false
    }
  }, [meta, x, y, radiusMi])

  const label = match?.label ?? (detail?.address ? titleCase(detail.address) : `Tax lot ${bbl}`)
  const nta = index.find((r) => r.code === (detail?.nta2020 ?? match?.nta))
  const nearby = near.state === 'done' ? near.value : null

  return (
    <>
      <section className="lot-head" aria-labelledby="lot-h">
        <h2 id="lot-h">{label}</h2>
        <p className="explain">
          {nta && (
            <>
              In <a href={`#${nta.code}`}>{nta.name}</a>, {nta.borough}.{' '}
            </>
          )}
          <Term id="bbl">Tax lot number</Term> {bbl}.{' '}
          <a href={zolaUrl(bbl)} target="_blank" rel="noreferrer">
            Official zoning map (ZoLa) ↗
          </a>
        </p>
      </section>

      {lot.state === 'loading' && <p aria-live="polite">Loading lot details…</p>}
      {lot.state === 'error' && (
        <p role="alert">We couldn't load this lot's details. Please try again in a minute.</p>
      )}
      {lot.state === 'done' && !detail && (
        <p className="note">
          This lot isn't in PLUTO {meta.releases.pluto.version}, City Planning's lot database (it may be new, or a
          street, bridge, or park). We can still show what's coming nearby.
        </p>
      )}
      {detail && <LotSummary part="head" lot={detail} nearby={nearby} meta={meta} />}

      {x == null || lat == null || lon == null ? (
        lot.state === 'done' && <p className="note">We don't have a location for this lot, so we can't show what's nearby.</p>
      ) : (
        <section id="nearby" aria-labelledby="nearby-h">
          <h2 id="nearby-h">Near this address</h2>
          <fieldset className="segmented">
            <legend>Distance</legend>
            {RADII_MI.map((r) => (
              <label key={r}>
                <input type="radio" name="radius" checked={radiusMi === r} onChange={() => setRadiusMi(r)} />{' '}
                {r === 0.25 ? '¼' : r === 0.5 ? '½' : r} mile
              </label>
            ))}
          </fieldset>
          {near.state === 'error' && <p role="alert">We couldn't load nearby projects. Please try again.</p>}
          <NearbyStats near={nearby} radiusMi={radiusMi} meta={meta} />
          {nearby && <NearbyZoning near={nearby} radiusMi={radiusMi} meta={meta} />}
          {nearby && <NearbyHomes near={nearby} radiusMi={radiusMi} meta={meta} bbl={bbl} />}
          <AddressMap lat={lat} lon={lon} bbl={bbl} radiusFt={radiusMi * FEET_PER_MILE} near={nearby} tiles={meta.tiles} />
        </section>
      )}

      {detail && <LotSummary part="details" lot={detail} nearby={nearby} meta={meta} />}

      {x != null && lat != null && lon != null && (
        <section id="nearby-lists" aria-labelledby="nearby-lists-h">
          <h2 id="nearby-lists-h">Projects and lots nearby</h2>
          {nearby ? <NearbyTables near={nearby} meta={meta} radiusMi={radiusMi} /> : <p aria-live="polite">Loading…</p>}
          <GapsNote>
            <li>
              Distances are straight-line from the center of the lot, not walking distance. Projects without a mapped
              location are left out.
            </li>
            <li>
              "Coming soon" is City Planning's Housing Database through {fmtDate(meta.releases.housingdb.covers_through)}.
              Recent filings come straight from the Buildings Department and haven't been checked by City Planning.
            </li>
            <li>Projects that don't need public review are invisible until they file with the Buildings Department.</li>
            <li>
              Projects the Buildings Department hasn't acted on in 3 years or more are marked stalled and left out of
              the "Coming soon" total. Some of them will restart.
            </li>
            <li>Unit counts are what the applicant reported; final buildings often differ.</li>
          </GapsNote>
          <Source>
            Sources: City Planning Housing Database {meta.releases.housingdb.version}; Department of Buildings DOB NOW
            filings after {fmtDate(meta.releases.dobnow.filed_after)}; City Planning PLUTO {meta.releases.pluto.version}.
            Addresses matched with NYC Geoclient. We don't keep a record of the addresses you look up. Room to grow
            nearby: PLUTO {meta.releases.pluto.version}, lots counted by their center (to within about 70 feet).
          </Source>
        </section>
      )}
    </>
  )
}

const fmtFar = (f: number | null) => (f == null ? '—' : String(Math.round(f * 100) / 100))

// §3 / D22: R6, R7-1, R7-2 and R8 allow more floor area within 100 ft of a street 75 ft or wider.
function wideNote(frac: number): string {
  if (frac >= 0.999) return 'Near a wide street (75 ft or more), so the higher limit applies.'
  if (frac > 0) return `About ${Math.round(frac * 100)}% of the lot is near a wide street (75 ft or more); the limit is blended.`
  return 'Not near a wide street (75 ft or more), so the lower limit applies.'
}

// §3: city building area runs a few percent above zoning floor area, so 95–110% reads as "about at the limit".
const NEAR_LIMIT = [0.95, 1.1] as const

function UseSplit({ lot }: { lot: LotDetail }) {
  const total = lot.built_area ?? lot.bldgarea ?? 0
  const res = lot.resarea ?? 0
  const com = lot.comarea ?? 0
  if (total <= 0 || (res <= 0 && com <= 0)) return null
  const rest = total - res - com
  const parts = [
    res > 0 && `${fmtSqft(res)} homes`,
    com > 0 && `${fmtSqft(com)} shops, offices and other uses`,
    rest > total * 0.02 && `${fmtSqft(rest)} not broken out`,
  ].filter(Boolean)
  return <span className="sub">{parts.join(' · ')}</span>
}

function siteNote(z: NearZoningLot): string {
  const others = z.site_lots - 1
  const how = z.doc_types.some((t) => t !== 'ZONE') ? 'shares development rights' : 'forms one zoning lot'
  return ` This lot ${how} with ${others} other tax ${others === 1 ? 'lot' : 'lots'}, so floor area can move between them. Together they have built ${fmtPct(z.site_pct)} of what's allowed.`
}

function overNote(lot: LotDetail, aff: NearAffordable | undefined, site: NearZoningLot | undefined): string {
  if (site && site.site_pct != null && site.site_pct <= NEAR_LIMIT[1]) return siteNote(site)
  const std = lot.allowed_std_area ?? 0
  const affArea = lot.allowed_aff_area ?? 0
  const withinAff = affArea > std && lot.built_area != null && lot.built_area <= affArea * NEAR_LIMIT[1]
  // §3: say "used the affordable limit" only when HPD counts affordable homes in a new building here
  if (aff && withinAff)
    return ` The new building here${aff.year ? ` (finished ${aff.year})` : ''} includes ${fmtInt(aff.affordable_units)} affordable homes counted by the city’s housing agency (HPD), so it could use the higher affordable-housing limit. Measured against that limit, it has built ${fmtPct(lot.built_area! / affArea)}.`
  return [
    ' Over 100% can happen when a building went up under older rules',
    withinAff ? ', used an affordable-housing bonus (it fits within that limit, but we have no HPD record of affordable homes here)' : '',
    ', because the city’s building area counts some space zoning doesn’t (like mechanical floors), or because it is part of a larger zoning lot with a neighbor.',
  ].join('')
}

function LotSummary({
  part,
  lot,
  nearby,
  meta,
}: {
  part: 'head' | 'details'
  lot: LotDetail
  nearby: NearbyCell | null
  meta: Meta
}) {
  const districts = [lot.zonedist1, lot.zonedist2, lot.zonedist3, lot.zonedist4].filter(Boolean) as string[]
  const overlays = [lot.overlay1, lot.overlay2].filter(Boolean).join(', ')
  const special = [lot.spdist1, lot.spdist2, lot.spdist3].filter(Boolean).join(', ')
  const mih = [1, 2, 3, 4].filter((i) => lot[`mih_opt${i}` as 'mih_opt1'])
  const pct = lot.pct_built_std
  const onLot = {
    underused: nearby?.underused.find((u) => u.bbl === lot.bbl),
    pipeline: nearby?.pipeline.filter((p) => p.bbl === lot.bbl) ?? [],
    recent: nearby?.recent.filter((p) => p.bbl === lot.bbl) ?? [],
    rezoning: nearby?.rezoning.filter((p) => p.bbl === lot.bbl) ?? [],
    affordable: nearby?.affordable.find((p) => p.bbl === lot.bbl),
    site: nearby?.zoning_lot.find((p) => p.bbl === lot.bbl),
  }
  const fastTrack = !!lot.nta2020 && meta.fast_track.cdtas.includes(lot.nta2020.slice(0, 4))
  const limits = [
    lot.flag_landmark && 'It is an individual landmark; changes need Landmarks Preservation Commission approval.',
    lot.flag_histdist && 'It is in a historic district; changes need Landmarks Preservation Commission approval.',
    lot.flag_edesig && 'It has an environmental "E" designation (e.g. past contamination or noise) that adds requirements.',
    lot.flag_ltdheight && 'It is in a limited-height district.',
    lot.flag_splitzone && 'It is split between zoning districts, so the allowed floor area is approximate.',
    lot.flag_city_owned && 'It is owned by the City or another public agency.',
    lot.flag_area_estimated && "City Planning's lot or building size for this lot is estimated.",
  ].filter(Boolean) as string[]

  let headline: React.ReactNode
  if (lot.capacity_eligible && pct != null) {
    headline = (
      <>
        {pct >= NEAR_LIMIT[0] && pct <= NEAR_LIMIT[1] ? (
          <>
            This lot is built to <strong>about its zoning limit</strong>. City records put it at {fmtPct(pct)}, but
            they measure building area a little differently from zoning, so anything from 95% to 110% means about full.
          </>
        ) : (
          <>
            This lot has built <strong>{fmtPct(pct)}</strong> of the floor area its zoning allows.
            {pct > NEAR_LIMIT[1] && overNote(lot, onLot.affordable, onLot.site)}
          </>
        )}
      </>
    )
  } else if (!lot.housing_allowed) {
    headline = <>Zoning here doesn't allow housing (for example, a manufacturing district or a park).</>
  } else if (lot.is_nycha) {
    headline = <>This is public housing (NYCHA). We leave NYCHA campuses out of "room to grow."</>
  } else if (lot.area_unknown) {
    headline = <>We don't know how big this lot or its building is, so we can't estimate room to grow.</>
  } else {
    headline = <>We don't estimate room to grow for this kind of lot (for example, transportation, utilities, or open space).</>
  }

  // D25: rough home count for the unbuilt floor area (not for lots at or over their limit)
  const size = sizeFor(meta.home_size, lot.bbl)
  const room = Math.max((lot.allowed_std_area ?? 0) - (lot.built_area ?? lot.bldgarea ?? 0), 0)
  // a combined site at or over its limit has used this lot's room (D24/D26)
  const siteFull = (onLot.site?.site_pct ?? 0) >= 1
  const showHomes = !!size && lot.capacity_eligible && pct != null && pct < NEAR_LIMIT[0] && room > 0 && !siteFull

  if (part === 'head')
    return (
      <section id="lot" aria-labelledby="lot-zoning-h">
        <h2 id="lot-zoning-h">What zoning allows on this lot</h2>
        <p className="lede">
          {headline}
          {showHomes && (
            <>
              {' '}
              The {fmtSqft(room)} not yet built could hold <strong>{homesText(room, size!)}</strong>.
            </>
          )}{' '}
          <a className="see-more" href="#lot-details" onClick={(e) => jumpTo(e, 'lot-details')}>
            See more about this lot ↓
          </a>
        </p>
        <p className="disclaimer-short">An estimate, not a zoning determination or legal advice.</p>
      </section>
    )

  return (
    <section id="lot-details" aria-labelledby="lot-details-h">
      <h2 id="lot-details-h">About this lot</h2>
      {(onLot.underused || onLot.pipeline.length > 0 || onLot.recent.length > 0 || onLot.rezoning.length > 0 || fastTrack || onLot.site) && (
        <ul className="lot-tags">
          {onLot.site && (
            <li>
              In property records this lot is combined with{' '}
              {onLot.site.members
                .filter((b) => b !== lot.bbl)
                .slice(0, 6)
                .map((b, i) => (
                  <span key={b}>
                    {i > 0 && ', '}
                    <a href={`#lot/${b}`}>lot {Number(b.slice(6))} on block {Number(b.slice(1, 6))}</a>
                  </span>
                ))}
              {onLot.site.site_lots > 7 && ` and ${onLot.site.site_lots - 7} more`}
              {onLot.site.recorded ? ` (latest filing ${onLot.site.recorded.slice(0, 4)})` : ''}.
              {/* the headline already explains it when the site figure is what resolves an over-limit reading */}
              {!(pct != null && pct > NEAR_LIMIT[1] && (onLot.site.site_pct ?? Infinity) <= NEAR_LIMIT[1]) && siteNote(onLot.site)}
            </li>
          )}
          {onLot.rezoning.map((r) => (
            <li key={r.id}>
              Part of the{' '}
              <a href={zapUrl(meta, r.id)} target="_blank" rel="noreferrer">
                {r.name}
              </a>{' '}
              ({REZONING_STAGE[r.stage].toLowerCase()}
              {r.stage === 'approved' ? ` ${fmtDate(r.approved)}` : ''}).
              {r.stage !== 'approved'
                ? ' If approved, the allowed floor area below would change.'
                : r.after_pluto
                  ? ' The allowed floor area below is from before it; City Planning hasn’t updated this lot’s zoning yet.'
                  : ''}
            </li>
          ))}
          {fastTrack && (
            <li>
              <FastTrackNote meta={meta} />
            </li>
          )}
          {onLot.underused && (
            <li>
              On our{' '}
              <a href="#underused-near" onClick={(e) => jumpTo(e, 'underused-near')}>
                underused lots
              </a>{' '}
              list:{' '}
              {meta.underused_categories[onLot.underused.category]}.
            </li>
          )}
          {onLot.pipeline.map((p) => (
            <li key={p.job}>
              Project on this lot: {p.type.toLowerCase()}, {fmtSigned(p.units)} homes ({STAGE_LABEL[p.stage].toLowerCase()}
              {p.stalled && ', but stalled: no Buildings Department action in 3 years or more'}).
            </li>
          ))}
          {onLot.recent.map((p) => (
            <li key={p.job}>
              Recent filing on this lot (not yet verified): {typeLabel(p.type).toLowerCase()}, {fmtSigned(p.units)} homes.
            </li>
          ))}
        </ul>
      )}
      <div className="lot-grid">
        <dl>
          <dt>
            <Term id="zoning_district">Zoning district</Term>
          </dt>
          <dd>
            {districts.length === 0
              ? '—'
              : districts.map((d) => (
                  <span key={d} className="zone-line">
                    <Zone code={d} stacked />
                  </span>
                ))}
          </dd>
          {overlays && (
            <>
              <dt>
                <Term id="commercial_overlay">Commercial overlay</Term>
              </dt>
              <dd>{overlays}</dd>
            </>
          )}
          {special && (
            <>
              <dt>
                <Term id="special_district">Special district</Term>
              </dt>
              <dd>{special}</dd>
            </>
          )}
          {lot.ltdheight && (
            <>
              <dt>
                <Term id="limited_height">Limited height district</Term>
              </dt>
              <dd>{lot.ltdheight}</dd>
            </>
          )}
          <dt>
            <Term id="transit_zone">In the transit zone</Term>
          </dt>
          <dd>{transitText(lot.transitzone)}</dd>
          <dt>
            <Term id="mih">Mandatory Inclusionary Housing</Term>
          </dt>
          <dd>{mih.length ? `Yes (option${mih.length > 1 ? 's' : ''} ${mih.join(', ')})` : 'No'}</dd>
        </dl>
        <dl>
          <dt>
            <Term id="floor_area">Floor area</Term> built
          </dt>
          <dd>
            {fmtSqft(lot.built_area ?? lot.bldgarea)}
            <UseSplit lot={lot} />
          </dd>
          <dt>Allowed for housing</dt>
          <dd>
            {lot.housing_allowed ? fmtSqft(lot.allowed_std_area) : 'None'}
            {lot.std_far ? ` (${fmtFar(lot.std_far)}× the lot)` : ''}
          </dd>
          {!!lot.wide_rule && (
            <>
              <dt>Street width</dt>
              <dd>{wideNote(lot.wide_frac ?? 0)}</dd>
            </>
          )}
          {lot.allowed_aff_area != null && lot.allowed_std_area != null && lot.allowed_aff_area > lot.allowed_std_area && (
            <>
              <dt>With affordable homes</dt>
              <dd>
                {fmtSqft(lot.allowed_aff_area)} ({fmtFar(lot.affresfar)}× the lot)
              </dd>
            </>
          )}
          <dt>Lot size</dt>
          <dd>{fmtSqft(lot.lotarea)}</dd>
        </dl>
        <dl>
          <dt>Used as</dt>
          <dd>{(lot.landuse && LAND_USE[lot.landuse]) ?? '—'}</dd>
          <dt>Homes in the building</dt>
          <dd>{fmtInt(lot.unitsres)}</dd>
          <dt>Floors</dt>
          <dd>{lot.numfloors ? fmtInt(lot.numfloors) : '—'}</dd>
          <dt>Year built</dt>
          <dd>{lot.yearbuilt || '—'}</dd>
        </dl>
      </div>
      {showHomes && meta.home_size && (
        <p>
          <strong>Room for {homesText(room, size!)}:</strong> {fmtSqft(room)} of allowed floor area isn't built yet.
          That's a rough range, not a forecast. Small or oddly shaped lots, height and setback rules, and minimum lot
          sizes can mean fewer homes, or none.
        </p>
      )}
      {showHomes && meta.home_size && <HomeSizeAssumption size={size!} sizes={meta.home_size} />}
      {limits.length > 0 && (
        <>
          <h3>Worth knowing about this lot</h3>
          <ul>
            {limits.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </>
      )}
      <p className="disclaimer" role="note">
        <strong>This is an estimate, not a zoning determination or legal advice.</strong> It uses City Planning's
        maximum residential floor area for the zoning district and leaves out height limits, setbacks, open-space rules,
        street width, and special-district rules. For a real answer, ask the Department of Buildings or a zoning
        professional.
      </p>
      <GapsNote>
        <li>
          Floor area isn't homes: how many homes fit depends on unit sizes and building design. The home count is a rough
          range from typical recent buildings, and assumes the whole unbuilt area gets built.
        </li>
        <li>Condos are shown as one lot, using the building's billing lot.</li>
        <li>
          Zoning as of {fmtDate(meta.releases.pluto.source_dates.zoning)}; recent rezonings may not be reflected.
        </li>
      </GapsNote>
      <Source>
        Source: NYC Department of City Planning, <Term id="pluto">PLUTO</Term> {meta.releases.pluto.version}. Allowed
        floor area is the lot's size times City Planning's maximum <Term id="far">floor area ratio</Term> for housing
        under the <Term id="city_of_yes">City of Yes</Term> rules (PLUTO fields ResidFAR and AffResFAR).
      </Source>
    </section>
  )
}

function NearbyStats({ near, radiusMi, meta }: { near: NearbyCell | null; radiusMi: number; meta: Meta }) {
  const sum = (xs: { units: number }[]) => xs.reduce((a, p) => a + p.units, 0)
  // D29: stalled projects stay on the list but are left off the map and out of the total
  const active = near?.pipeline.filter((p) => !p.stalled) ?? []
  const stalled = near?.pipeline.filter((p) => p.stalled) ?? []
  const r = radiusMi === 0.25 ? '¼ mile' : radiusMi === 0.5 ? '½ mile' : '1 mile'
  return (
    <div className="stat-row" aria-live="polite">
      <div className="stat">
        <span className="stat-label">Room to grow within {r}</span>
        <span className="stat-value">
          {near ? (near.capacity.allowed > 0 ? fmtPct(near.capacity.built / near.capacity.allowed) : '—') : '…'}
        </span>
        <span className="stat-sub">
          of allowed floor area built, on {near ? fmtInt(near.capacity.lots) : '…'} lots (citywide{' '}
          {fmtPct(meta.citywide.pct_built_std)})
        </span>
      </div>
      <div className="stat">
        <span className="stat-label">Underused lots within {r}</span>
        <span className="stat-value">{near ? fmtInt(near.underused.length) : '…'}</span>
        <span className="stat-sub">where housing is allowed</span>
      </div>
      <div className="stat">
        <span className="stat-label">Coming soon within {r}</span>
        <span className="stat-value">{near ? fmtSigned(sum(active)) : '…'}</span>
        <span className="stat-sub">
          homes, net (City Planning)
          {stalled.length > 0 && ` · ${fmtSigned(sum(stalled))} more in stalled projects, not counted`}
        </span>
      </div>
      <div className="stat">
        <span className="stat-label">Recent filings within {r}</span>
        <span className="stat-value">{near ? fmtSigned(sum(near.recent)) : '…'}</span>
        <span className="stat-sub">homes, net (not yet verified)</span>
      </div>
    </div>
  )
}

// §3 most common zoning within the radius: lots per district, from the same grid squares as room to grow
function NearbyZoning({ near, radiusMi, meta }: { near: NearbyCell; radiusMi: number; meta: Meta }) {
  const zones = meta.nearby.zones
  if (!zones) return null
  const rows = Object.entries(near.capacity.zones).flatMap(([i, lots]) =>
    zones[Number(i)] ? [{ code: zones[Number(i)][0], far: zones[Number(i)][1], lots }] : [],
  )
  const mix = zoneMix(rows, rows.reduce((a, r) => a + r.lots, 0))
  if (!mix) return null
  const r = radiusMi === 0.25 ? '¼ mile' : radiusMi === 0.5 ? '½ mile' : '1 mile'
  return <TypicalZoning mix={mix} where={`within ${r}`} />
}

// D25: rough home counts within the radius, underused lots first, every lot as a ceiling
function NearbyHomes({ near, radiusMi, meta, bbl }: { near: NearbyCell; radiusMi: number; meta: Meta; bbl: string }) {
  const size = sizeFor(meta.home_size, bbl)
  if (!size || !meta.home_size || near.capacity.lots === 0) return null
  const r = radiusMi === 0.25 ? '¼ mile' : radiusMi === 0.5 ? '½ mile' : '1 mile'
  const underRoom = near.underused.reduce((a, u) => a + (u.unused_area ?? 0), 0)
  return (
    <div className="homes-estimate">
      <h3>Roughly how many homes?</h3>
      <p>
        {near.underused.length > 0 ? (
          <>
            Within {r}, the {fmtInt(near.underused.length)}{' '}
            <a href="#underused-near" onClick={(e) => jumpTo(e, 'underused-near')}>
              underused lots
            </a>{' '}
            have room for <strong>{homesText(underRoom, size)}</strong>.{' '}
          </>
        ) : (
          <>There are no underused lots within {r}. </>
        )}
        If every lot within {r} were built to its zoning limit, the unbuilt floor area would hold{' '}
        {homesText(near.capacity.room, size)}: a theoretical ceiling, not a forecast.
      </p>
      <HomeSizeAssumption size={size} sizes={meta.home_size} />
    </div>
  )
}

function NearbyTables({ near, meta, radiusMi }: { near: NearbyCell; meta: Meta; radiusMi: number }) {
  const [all, setAll] = useState<Record<string, boolean>>({})
  const cut = <T,>(k: string, xs: T[]) => (all[k] ? xs : xs.slice(0, 10))
  const more = (k: string, n: number, what: string) =>
    n > 10 && (
      <button className="link-button" onClick={() => setAll({ ...all, [k]: !all[k] })}>
        {all[k] ? 'Show fewer' : `Show all ${fmtInt(n)} ${what}`}
      </button>
    )
  const r = `${radiusMi === 0.25 ? '¼' : radiusMi === 0.5 ? '½' : '1'} mile`
  return (
    <>
      <h3 id="underused-near">Underused lots within {r}</h3>
      {near.underused.length === 0 ? (
        <p className="explain">No underused lots within {r}.</p>
      ) : (
        <div className="table-scroll">
          <table className="projects">
            <thead>
              <tr>
                <th scope="col">Address</th>
                <th scope="col">What's there</th>
                <th scope="col">Zoning</th>
                <th scope="col" className="num">Unbuilt floor area allowed</th>
                <th scope="col" className="num">Distance</th>
              </tr>
            </thead>
            <tbody>
              {cut('u', near.underused).map((u) => (
                <tr key={u.bbl}>
                  <th scope="row">
                    <a href={`#lot/${u.bbl}`}>{u.address ? titleCase(u.address) : `Lot ${u.bbl}`}</a>
                  </th>
                  <td>{meta.underused_categories[u.category]}</td>
                  <td>
                    <Zone code={u.zonedist1} stacked />
                  </td>
                  <td className="num">{fmtSqft(u.unused_area)}</td>
                  <td className="num">{fmtMiles(u.dist)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {more('u', near.underused.length, 'underused lots')}
        </div>
      )}

      <h3>Coming soon within {r}</h3>
      {near.pipeline.length === 0 ? (
        <p className="explain">No projects in City Planning's Housing Database within {r}.</p>
      ) : (
        <div className="table-scroll">
          <table className="projects">
            <thead>
              <tr>
                <th scope="col">Address</th>
                <th scope="col">Type</th>
                <th scope="col">Stage</th>
                <th scope="col" className="num">Net homes</th>
                <th scope="col" className="num">Distance</th>
              </tr>
            </thead>
            <tbody>
              {cut('p', near.pipeline).map((p) => (
                <tr key={p.job}>
                  <th scope="row">{p.address ? titleCase(p.address) : '—'}</th>
                  <td>{p.type}</td>
                  <td>
                    {!p.stalled && <span className="swatch" style={{ background: STAGE_COLOR[p.stage] }} aria-hidden />}{' '}
                    {p.stalled ? `Stalled, not counted (was ${STAGE_LABEL[p.stage].toLowerCase()})` : STAGE_LABEL[p.stage]}
                  </td>
                  <td className="num">{fmtSigned(p.units)}</td>
                  <td className="num">{fmtMiles(p.dist)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {more('p', near.pipeline.length, 'projects')}
        </div>
      )}

      <h3>
        Recent filings within {r} <span className="badge">Not yet verified by City Planning</span>
      </h3>
      {near.recent.length === 0 ? (
        <p className="explain">No filings after {fmtDate(meta.releases.dobnow.filed_after)} within {r}.</p>
      ) : (
        <div className="table-scroll">
          <table className="projects">
            <thead>
              <tr>
                <th scope="col">Address</th>
                <th scope="col">Type</th>
                <th scope="col" className="num">Net homes</th>
                <th scope="col">Filed</th>
                <th scope="col" className="num">Distance</th>
              </tr>
            </thead>
            <tbody>
              {cut('r', near.recent).map((p) => (
                <tr key={p.job}>
                  <th scope="row">{p.address ? titleCase(p.address) : '—'}</th>
                  <td>{typeLabel(p.type)}</td>
                  <td className="num">{fmtSigned(p.units)}</td>
                  <td>{fmtDate(p.filed)}</td>
                  <td className="num">{fmtMiles(p.dist)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {more('r', near.recent.length, 'recent filings')}
        </div>
      )}

      <h3 id="rezonings-near">Rezonings within {r}</h3>
      {(() => {
        // one row per project, at its nearest lot
        const seen = new Map<string, NearRezoning>()
        for (const z of near.rezoning) if (!seen.has(z.id)) seen.set(z.id, z)
        const list = [...seen.values()]
        if (list.length === 0)
          return <p className="explain">No rezonings filed or approved since {meta.rezonings.since.slice(0, 4)} within {r}.</p>
        return (
          <ul className="rezonings">
            {list.map((z) => (
              <li key={z.id}>
                <a href={zapUrl(meta, z.id)} target="_blank" rel="noreferrer">
                  {z.name}
                </a>{' '}
                <span className="muted">
                  · {REZONING_STAGE[z.stage]}
                  {z.stage === 'approved' ? ` ${fmtDate(z.approved)}` : ''} · {fmtMiles(z.dist)}
                  {z.mih && ' · Mandatory Inclusionary Housing'}
                </span>
              </li>
            ))}
          </ul>
        )
      })()}
    </>
  )
}

type MapLayer = 'pipeline' | 'underused' | 'capacity'

function AddressMap({
  lat,
  lon,
  bbl,
  radiusFt,
  near,
  tiles,
}: {
  lat: number
  lon: number
  bbl: string
  radiusFt: number
  near: NearbyCell | null
  tiles: Meta['tiles']
}) {
  const el = useRef<HTMLDivElement>(null)
  const current = useRef<maplibregl.Map | null>(null)
  const [loaded, setLoaded] = useState<maplibregl.Map | null>(null)
  const [failed, setFailed] = useState(false)
  const [layer, setLayer] = useState<MapLayer>(tiles ? 'capacity' : 'underused')
  const [zoom, setZoom] = useState(14)

  useEffect(() => {
    if (!el.current) return
    let m: maplibregl.Map
    try {
      m = new maplibregl.Map({
        container: el.current,
        style: BASEMAP,
        center: [lon, lat],
        zoom: 14,
        attributionControl: { compact: true },
      })
    } catch (err) {
      console.warn('Map unavailable:', err)
      // eslint-disable-next-line react-hooks/set-state-in-effect -- WebGL failure is only known here
      setFailed(true)
      return
    }
    current.current = m
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
    m.on('zoomend', () => setZoom(m.getZoom()))
    m.on('load', () => {
      const empty: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] }
      m.addSource('radius', { type: 'geojson', data: empty })
      m.addLayer({ id: 'radius-fill', type: 'fill', source: 'radius', paint: { 'fill-color': '#257de0', 'fill-opacity': 0.05 } })
      if (tiles) {
        m.addSource('lots', { type: 'vector', url: `pmtiles://${tiles.url}`, promoteId: 'bbl' })
        addRoomLayers(m, tiles)
        m.addLayer({
          id: 'this-lot', type: 'fill', source: 'lots', 'source-layer': 'lots',
          filter: ['==', ['get', 'bbl'], bbl],
          paint: { 'fill-color': '#191919', 'fill-opacity': 0.25 },
        })
        m.addLayer({
          id: 'this-lot-line', type: 'line', source: 'lots', 'source-layer': 'lots',
          filter: ['==', ['get', 'bbl'], bbl],
          paint: { 'line-color': '#191919', 'line-width': 2.5 },
        })
      }
      // the distance picked: a solid dark ring over the lots (a pale edge keeps it visible on dark blocks)
      m.addLayer({ id: 'radius-edge', type: 'line', source: 'radius', paint: { 'line-color': '#ffffff', 'line-width': 7, 'line-opacity': 0.7 } })
      m.addLayer({ id: 'radius-line', type: 'line', source: 'radius', paint: { 'line-color': '#191919', 'line-width': 3.5 } })
      for (const id of ['pipeline', 'recent', 'underused'] as const) {
        m.addSource(id, { type: 'geojson', data: empty })
        const ring = id === 'recent'
        m.addLayer({
          id,
          type: 'circle',
          source: id,
          paint: {
            'circle-color': ring ? '#ffffff' : ['get', 'color'],
            'circle-radius':
              id !== 'underused'
                ? ['interpolate', ['linear'], ['sqrt', ['get', 'size']], 0, 4, 10, 8, 30, 18]
                : ['interpolate', ['linear'], ['sqrt', ['get', 'size']], 0, 4, 100, 7, 400, 16],
            'circle-stroke-color': ring ? ['get', 'color'] : '#ffffff',
            'circle-stroke-width': ring ? 2.5 : 1.5,
            'circle-opacity': ring ? 0.85 : 0.9,
          },
        })
        m.on('mouseenter', id, () => (m.getCanvas().style.cursor = 'pointer'))
        m.on('mouseleave', id, () => (m.getCanvas().style.cursor = ''))
        m.on('click', id, (e) => {
          const f = e.features?.[0]
          if (f) popup(m, e.lngLat, String(f.properties.title), String(f.properties.body))
        })
      }
      // the address itself, on top
      m.addSource('here', { type: 'geojson', data: { type: 'Feature', geometry: { type: 'Point', coordinates: [lon, lat] }, properties: {} } })
      m.addLayer({
        id: 'here', type: 'circle', source: 'here',
        paint: { 'circle-radius': 7, 'circle-color': '#191919', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 3 },
      })
      if (current.current === m) setLoaded(m)
    })
    return () => {
      m.remove()
      current.current = null
      setLoaded(null)
    }
  }, [lat, lon, bbl, tiles])

  useEffect(() => {
    const m = loaded
    if (!m || m !== current.current) return
    const ring = circle(lat, lon, radiusFt)
    ;(m.getSource('radius') as maplibregl.GeoJSONSource).setData({ type: 'Feature', geometry: ring, properties: {} })
    const b = new maplibregl.LngLatBounds()
    ring.coordinates[0].forEach((c) => b.extend(c as [number, number]))
    m.fitBounds(b, { padding: 16, duration: 0 })
    const fc = (features: GeoJSON.Feature[]): GeoJSON.FeatureCollection => ({ type: 'FeatureCollection', features })
    const pt = (lon: number, lat: number, properties: Record<string, unknown>): GeoJSON.Feature => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [lon, lat] },
      properties,
    })
    ;(m.getSource('pipeline') as maplibregl.GeoJSONSource).setData(
      fc((near?.pipeline ?? []).filter((p) => !p.stalled).map((p) =>
        pt(p.lon, p.lat, {
          title: p.address ? titleCase(p.address) : 'Unknown address',
          body: `${p.type} · ${fmtSigned(p.units)} homes · ${STAGE_LABEL[p.stage]} · ${fmtMiles(p.dist)} away`,
          color: STAGE_COLOR[p.stage],
          size: Math.abs(p.units),
        }),
      )),
    )
    ;(m.getSource('recent') as maplibregl.GeoJSONSource).setData(
      fc((near?.recent ?? []).map((p) =>
        pt(p.lon, p.lat, {
          title: `${p.address ? titleCase(p.address) : 'Unknown address'} (recent filing, not yet verified)`,
          body: `${typeLabel(p.type)} · ${fmtSigned(p.units)} homes · filed ${fmtDate(p.filed)}`,
          color: STAGE_COLOR[p.stage],
          size: Math.abs(p.units),
        }),
      )),
    )
    ;(m.getSource('underused') as maplibregl.GeoJSONSource).setData(
      fc((near?.underused ?? []).map((u) =>
        pt(u.lon, u.lat, {
          title: u.address ? titleCase(u.address) : `Lot ${u.bbl}`,
          body: `${UNDERUSED_GROUP_LABEL[UNDERUSED_GROUP[u.category]]} · zoned ${u.zonedist1 ?? '—'}${zoneLabel(u.zonedist1) ? ` (${zoneLabel(u.zonedist1)})` : ''} · ${fmtSqft(u.unused_area)} unbuilt allowed`,
          color: UNDERUSED_GROUP_COLOR[UNDERUSED_GROUP[u.category]],
          size: u.unused_area ?? 0,
        }),
      )),
    )
    m.setLayoutProperty('pipeline', 'visibility', layer === 'pipeline' ? 'visible' : 'none')
    m.setLayoutProperty('recent', 'visibility', layer === 'pipeline' ? 'visible' : 'none')
    m.setLayoutProperty('underused', 'visibility', layer === 'underused' ? 'visible' : 'none')
    // Room to grow is shaded only inside the distance picked: lots (or blocks) any part of which is
    // within the radius, so a lot the circle crosses is drawn whole. The map measures in meters.
    const inRadius = ['<=', ['distance', { type: 'Point', coordinates: [lon, lat] }], radiusFt * 0.3048]
    for (const id of ['room-blocks', 'room-lots'])
      if (m.getLayer(id)) m.setFilter(id, inRadius as maplibregl.FilterSpecification)
    showRoom(m, layer === 'capacity')
    setZoom(m.getZoom())
  }, [loaded, near, layer, lat, lon, radiusFt])

  const legend =
    layer === 'pipeline'
      ? [
          ...(Object.keys(STAGE_LABEL) as StageKey[]).map((k) => ({ label: STAGE_LABEL[k], color: STAGE_COLOR[k] })),
          { label: 'Recent filing (not yet verified)', color: STAGE_COLOR.under_review, ring: true },
        ]
      : layer === 'capacity'
        ? ROOM_LEGEND
        : (Object.keys(UNDERUSED_GROUP_LABEL) as (keyof typeof UNDERUSED_GROUP_LABEL)[]).map((k) => ({
            label: UNDERUSED_GROUP_LABEL[k],
            color: UNDERUSED_GROUP_COLOR[k],
          }))

  return (
    <div className="map-block">
      <fieldset className="segmented">
        <legend className="visually-hidden">What to show on the map</legend>
        {tiles && (
          <label>
            <input type="radio" name="addr-layer" checked={layer === 'capacity'} onChange={() => setLayer('capacity')} /> Room to grow
          </label>
        )}
        <label>
          <input type="radio" name="addr-layer" checked={layer === 'underused'} onChange={() => setLayer('underused')} /> Underused lots
        </label>
        <label>
          <input type="radio" name="addr-layer" checked={layer === 'pipeline'} onChange={() => setLayer('pipeline')} /> Coming soon
        </label>
      </fieldset>
      {failed && (
        <p className="map-fallback" role="status">
          The map can't load in this browser (it needs WebGL2). Everything on the map is also listed below.
        </p>
      )}
      <div ref={el} hidden={failed} className="map" role="region" aria-label="Map around this address. The same information is in the tables below." />
      <Legend items={[{ label: 'This address', color: '#191919' }, ...legend]} />
      {layer === 'capacity' && tiles && zoom < tiles.min_zoom && loaded && (
        <p className="map-hint" role="status">Showing whole blocks. Zoom in to see each lot.</p>
      )}
      <p className="source">
        Dark circle: the distance you picked.{' '}
        {layer === 'capacity'
          ? 'Inside the circle, each lot (or, zoomed out, each block) is shaded by how much of the floor area zoning allows is already built; darker = more room left. This is an estimate, not a zoning determination. Tap a lot for details.'
          : 'Larger dots = more homes or more unbuilt floor area. Tap a dot for details.'}
      </p>
    </div>
  )
}

function titleCase(s: string) {
  return s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()).replace(/\s+/g, ' ')
}

// ZoLa lot URL: /l/lot/<boro>/<block>/<lot>
function zolaUrl(bbl: string) {
  return `https://zola.planning.nyc.gov/l/lot/${bbl[0]}/${Number(bbl.slice(1, 6))}/${Number(bbl.slice(6))}`
}
