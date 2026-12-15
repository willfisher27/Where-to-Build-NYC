// "Room to grow" on a map (methodology.md §3): lots shaded by % of allowed floor area built, from
// the PMTiles on R2. Zoom 13+ draws each lot; zooms 10-12 draw whole tax blocks (same formula,
// summed over the block), so the layer never disappears as you zoom out.
import { zoneLabel } from './glossary'
import { maplibregl, popup } from './maplibre'
import { NOT_COUNTED, ROOM_BINS } from './theme'
import type { Meta } from './types'

type Expr = maplibregl.ExpressionSpecification

const pctColor = ['step', ['get', 'p'], ...ROOM_BINS.slice(0, -1).flatMap((b) => [b.color, b.max] as [string, number]), ROOM_BINS.at(-1)!.color]

// p = % built; no p = not counted, colored by reason c (1-4)
export const roomColor = [
  'case',
  ['has', 'p'],
  pctColor,
  ['match', ['coalesce', ['get', 'c'], 1], ...NOT_COUNTED.flatMap((n) => [n.c, n.color]), NOT_COUNTED[0].color],
] as unknown as Expr

export const ROOM_LEGEND = [
  ...ROOM_BINS.map((b) => ({ label: b.label, color: b.color })),
  ...NOT_COUNTED.map((n) => ({ label: n.label, color: n.color })),
]

const reason = (c: number | undefined) => NOT_COUNTED.find((n) => n.c === c)?.short ?? NOT_COUNTED[0].short

/** Adds 'room-blocks' (zooms 10-12) and 'room-lots' (13+) to a map that already has the 'lots' source. */
export function addRoomLayers(m: maplibregl.Map, tiles: NonNullable<Meta['tiles']>, filter?: Expr, before?: string) {
  const lotMin = tiles.min_zoom
  const blockMin = tiles.block_min_zoom ?? 10
  m.addLayer(
    {
      id: 'room-blocks', type: 'fill', source: 'lots', 'source-layer': 'blocks', minzoom: blockMin, maxzoom: lotMin,
      ...(filter ? { filter } : {}),
      layout: { visibility: 'none' },
      paint: { 'fill-color': roomColor, 'fill-opacity': 0.8, 'fill-outline-color': '#ffffff' },
    },
    before,
  )
  m.addLayer(
    {
      id: 'room-lots', type: 'fill', source: 'lots', 'source-layer': 'lots', minzoom: lotMin,
      ...(filter ? { filter } : {}),
      layout: { visibility: 'none' },
      paint: { 'fill-color': roomColor, 'fill-opacity': 0.8, 'fill-outline-color': '#ffffff' },
    },
    before,
  )
  for (const id of ['room-blocks', 'room-lots']) {
    m.on('mouseenter', id, () => (m.getCanvas().style.cursor = 'pointer'))
    m.on('mouseleave', id, () => (m.getCanvas().style.cursor = ''))
  }
  m.on('click', 'room-lots', (e) => {
    const p = e.features?.[0]?.properties as { bbl: string; p?: number; z?: string; c?: number } | undefined
    if (!p) return
    const zone = p.z ? `Zoned ${p.z}${zoneLabel(p.z) ? ` (${zoneLabel(p.z)})` : ''}` : 'No zoning district'
    popup(m, e.lngLat, `Lot ${p.bbl}`, p.p != null ? `${zone} · ${p.p}% of allowed floor area built` : `${zone} · ${reason(p.c)}`)
  })
  m.on('click', 'room-blocks', (e) => {
    const p = e.features?.[0]?.properties as { b: string; p?: number; c?: number } | undefined
    if (!p) return
    popup(
      m,
      e.lngLat,
      `Block ${Number(p.b.slice(1))}`,
      p.p != null
        ? `${p.p}% of the floor area zoning allows on this block is built. Zoom in to see each lot.`
        : `Mostly ${reason(p.c)}. Zoom in to see each lot.`,
    )
  })
}

export function showRoom(m: maplibregl.Map, on: boolean) {
  for (const id of ['room-blocks', 'room-lots']) if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none')
}
