import { useEffect, useMemo, useRef, useState } from 'react'
import { binLabels, binOf, quintiles } from '../compareScale'
import { dataUrl } from '../data'
import { BASEMAP, maplibregl } from '../maplibre'
import { NOT_COUNTED, ROOM_BINS } from '../theme'
import { ordinal, rankOf } from '../rank'
import type { NtaIndexRow } from '../types'
import { Legend } from './Common'

export type MapKey = 'pct_built_std' | 'underused_acres' | 'pipeline_late_per_1000' | 'built_per_1000'

export interface MapMetric {
  key: MapKey
  label: string
  fmt: (r: NtaIndexRow) => string
  value: (r: NtaIndexRow) => number | null
  fmtCut: (n: number) => string
}

// Room-to-grow blues, darkest = most room left (same colors as the lot map). Other measures use the same
// ramp the other way round: darker = more of the thing.
const BLUES_DARK_FIRST = ROOM_BINS.map((b) => b.color)
const BLUES_LIGHT_FIRST = [...BLUES_DARK_FIRST].reverse()
// Neighborhoods mostly fall between 50% and 80% built (26v3: middle 80% from 49% to 76%), so the map
// uses narrower bins than the lot map's quarters, or nearly every neighborhood would be one color.
const PCT_CUTS = [0.5, 0.6, 0.7, 0.8]
const PCT_LABELS = ['Under 50% built', '50–60%', '60–70%', '70–80%', '80% or more']
const NON_RES = { label: 'Mostly parks, cemeteries or airports (not ranked)', color: NOT_COUNTED.find((n) => n.c === 2)!.color }
const NO_DATA = { label: 'Not enough lots to measure', color: NOT_COUNTED.find((n) => n.c === 1)!.color }
const NYC: [number, number, number, number] = [-74.26, 40.49, -73.69, 40.92]

type Shapes = GeoJSON.FeatureCollection<GeoJSON.Polygon | GeoJSON.MultiPolygon, { code: string }>

function bounds(fs: Shapes['features']): [number, number, number, number] | null {
  let b: [number, number, number, number] | null = null
  const walk = (c: unknown): void => {
    if (typeof (c as number[])[0] === 'number') {
      const [x, y] = c as number[]
      b = b ? [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)] : [x, y, x, y]
    } else (c as unknown[]).forEach(walk)
  }
  for (const f of fs) walk(f.geometry.coordinates)
  return b
}

/** Choropleth of every NTA (methodology §7). Click a neighborhood to open it. */
export function CompareMap({
  index,
  metric,
  borough,
  onFail,
}: {
  index: NtaIndexRow[]
  metric: MapMetric
  borough: string
  onFail: () => void
}) {
  const el = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<maplibregl.Map | null>(null)
  const [shapes, setShapes] = useState<Shapes | null>(null)
  const [tip, setTipState] = useState<{ x: number; y: number; code: string; tap?: boolean } | null>(null)
  // the neighborhood whose preview is showing, readable from the map's event handlers
  const tipCode = useRef<string | null>(null)
  // 'touch' while the last pointer on the map was a finger. Browsers also send a made-up mouse move
  // before a tap's click, which would otherwise look like a hover.
  const pointer = useRef('mouse')
  const setTip = (t: { x: number; y: number; code: string; tap?: boolean } | null) => {
    tipCode.current = t?.code ?? null
    setTipState(t)
  }
  const byCode = useMemo(() => new Map(index.map((r) => [r.code, r])), [index])

  // colors for the chosen measure
  const scale = useMemo(() => {
    const ranked = index.filter((r) => !r.non_residential)
    if (metric.key === 'pct_built_std') return { cuts: PCT_CUTS, colors: BLUES_DARK_FIRST, labels: PCT_LABELS }
    const cuts = quintiles(ranked.map(metric.value).filter((v): v is number => v != null))
    return { cuts, colors: BLUES_LIGHT_FIRST.slice(BLUES_LIGHT_FIRST.length - cuts.length - 1), labels: binLabels(cuts, metric.fmtCut) }
  }, [index, metric])

  useEffect(() => {
    let live = true
    fetch(dataUrl('ntas.geojson'))
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((g: Shapes) => live && setShapes(g))
      .catch(() => live && onFail())
    return () => {
      live = false
    }
  }, [onFail])

  useEffect(() => {
    if (!el.current) return
    let m: maplibregl.Map
    try {
      m = new maplibregl.Map({ container: el.current, style: BASEMAP, bounds: NYC, attributionControl: { compact: true } })
    } catch {
      onFail()
      return
    }
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
    m.on('load', () => setMap(m))
    const box = el.current
    const onPointer = (e: PointerEvent) => {
      pointer.current = e.pointerType
    }
    box.addEventListener('pointerdown', onPointer, true)
    box.addEventListener('pointermove', onPointer, true)
    return () => {
      box.removeEventListener('pointerdown', onPointer, true)
      box.removeEventListener('pointermove', onPointer, true)
      setMap(null)
      m.remove()
    }
  }, [onFail])

  // data + layers (re-colored when the measure or borough changes)
  useEffect(() => {
    if (!map || !shapes) return
    const data: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: shapes.features.map((f) => {
        const r = byCode.get(f.properties.code)
        const v = r && !r.non_residential ? metric.value(r) : null
        const color = !r || r.non_residential ? NON_RES.color : v == null ? NO_DATA.color : scale.colors[binOf(v, scale.cuts)]
        return { ...f, properties: { code: f.properties.code, color, dim: borough !== 'All' && r?.borough !== borough } }
      }),
    }
    const src = map.getSource('ntas') as maplibregl.GeoJSONSource | undefined
    if (src) src.setData(data)
    else {
      map.addSource('ntas', { type: 'geojson', data, promoteId: 'code' })
      map.addLayer({
        id: 'nta-fill', type: 'fill', source: 'ntas',
        paint: { 'fill-color': ['get', 'color'], 'fill-opacity': ['case', ['get', 'dim'], 0.25, 0.85] },
      })
      map.addLayer({ id: 'nta-line', type: 'line', source: 'ntas', paint: { 'line-color': '#ffffff', 'line-width': 0.8 } })
      map.addLayer({
        id: 'nta-hover', type: 'line', source: 'ntas',
        paint: { 'line-color': '#191919', 'line-width': ['case', ['boolean', ['feature-state', 'hover'], false], 2.5, 0] },
      })
      let hovered: string | null = null
      const clear = () => {
        if (hovered) map.setFeatureState({ source: 'ntas', id: hovered }, { hover: false })
        hovered = null
      }
      map.on('mousemove', 'nta-fill', (e) => {
        const code = e.features?.[0]?.properties?.code as string | undefined
        if (!code || pointer.current === 'touch') return
        if (code !== hovered) {
          clear()
          hovered = code
          map.setFeatureState({ source: 'ntas', id: code }, { hover: true })
        }
        map.getCanvas().style.cursor = 'pointer'
        setTip({ x: e.point.x, y: e.point.y, code })
      })
      map.on('mouseleave', 'nta-fill', () => {
        clear()
        map.getCanvas().style.cursor = ''
        setTip(null)
      })
      map.on('click', 'nta-fill', (e) => {
        const code = e.features?.[0]?.properties?.code as string | undefined
        if (!code) return
        // With a mouse the preview is already showing (hover), so a click opens the neighborhood.
        // On a touch screen there is no hover: the first tap shows the preview, a second tap opens it.
        if (pointer.current !== 'touch' || tipCode.current === code) {
          window.location.hash = code
          return
        }
        clear()
        hovered = code
        map.setFeatureState({ source: 'ntas', id: code }, { hover: true })
        setTip({ x: e.point.x, y: e.point.y, code, tap: true })
      })
      // a tap on the water or outside the city closes the preview
      map.on('click', (e) => {
        if (map.queryRenderedFeatures(e.point, { layers: ['nta-fill'] }).length === 0) {
          clear()
          setTip(null)
        }
      })
    }
  }, [map, shapes, byCode, metric, scale, borough])

  // zoom to the chosen borough
  useEffect(() => {
    if (!map || !shapes) return
    const fs = borough === 'All' ? null : shapes.features.filter((f) => byCode.get(f.properties.code)?.borough === borough)
    const b = fs ? bounds(fs) : NYC
    if (b) map.fitBounds(b, { padding: 20, duration: 600 })
  }, [map, shapes, borough, byCode])

  const t = tip && byCode.get(tip.code)
  // Rank on the shaded measure, in the legend's order: least built first (most room left), most first otherwise.
  const rank = t ? rankOf(index, t.code, metric.value, metric.key === 'pct_built_std' ? 'asc' : 'desc') : null
  return (
    <div className="compare-map">
      <div className="map-wrap">
        <div
          ref={el}
          className="map map-tall"
          role="region"
          aria-label={`Map of neighborhoods shaded by ${metric.label.toLowerCase()}. Select a neighborhood to open it (on a touch screen, tap once to preview and again to open). The same numbers are in the table view.`}
        />
        {t && (
          <div className="map-tip" style={{ left: tip.x + 12, top: tip.y + 12 }} aria-hidden>
            <strong>{t.name}</strong>
            <span>{t.borough}</span>
            <span>
              {t.non_residential ? 'Not ranked (mostly non-residential)' : `${metric.label}: ${metric.fmt(t)}`}
            </span>
            {rank && (
              <span>
                {ordinal(rank.rank)} of {rank.of} neighborhoods ({metric.key === 'pct_built_std' ? '1st has the most left to build' : '1st has the most'})
              </span>
            )}
            <span className="map-tip-hint">{tip.tap ? 'Tap again to open' : 'Click to open'}</span>
          </div>
        )}
      </div>
      <Legend
        items={[
          ...scale.labels.map((label, i) => ({ label, color: scale.colors[i] })),
          NON_RES,
          ...(index.some((r) => !r.non_residential && metric.value(r) == null) ? [NO_DATA] : []),
        ]}
      />
    </div>
  )
}
