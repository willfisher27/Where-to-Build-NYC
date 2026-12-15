// Chart colors by role (dataviz reference palette; validated with validate_palette.js).
// CSS custom properties in index.css carry the same values for light/dark.
import type { StageKey, UnderusedKey } from './types'

export const css = (name: string) => `var(--${name})`

// Built over time: categorical slots 1-3, fixed order.
export const JOB_TYPE_COLOR = {
  new_building: css('series-1'),
  alteration: css('series-2'),
  demolition: css('series-3'),
} as const

// Pipeline stages are ordinal: one blue ramp, light -> dark as projects get closer to done.
export const STAGE_COLOR: Record<StageKey, string> = {
  filed: '#84b9f3',
  under_review: '#519ced',
  permitted: '#2370cd',
  partly_finished: '#1757ac',
}

// D29: stalled projects (no Buildings Department action in 3+ years): neutral, outside the stage ramp
export const STALLED_COLOR = '#8a8a8a'
export const STALLED_LABEL = 'Stalled (no action in 3+ years, not counted)'
// city-owned underused lots get a dark outline on the map
export const CITY_OWNED_STROKE = '#191919'

// Underused lots on the map: folded to 3 groups (all-pairs cap for point maps).
export const UNDERUSED_GROUP: Record<UnderusedKey, 'vacant' | 'parking' | 'lowrise'> = {
  vacant: 'vacant',
  surface_parking: 'parking',
  parking_garage: 'parking',
  warehouse: 'lowrise',
  lowrise_retail_auto: 'lowrise',
}
export const UNDERUSED_GROUP_LABEL = {
  vacant: 'Vacant land',
  parking: 'Parking (lots & garages)',
  lowrise: 'Low-rise warehouse, retail & auto',
} as const
export const UNDERUSED_GROUP_COLOR = {
  vacant: '#257de0',
  parking: '#f47230',
  lowrise: '#00b894',
} as const

// Room to grow (lot map): sequential blue, darker = more of the allowed floor area still unbuilt.
// Bins by % of allowed floor area built; lots where housing isn't allowed are neutral gray.
export const ROOM_BINS: { label: string; max: number; color: string }[] = [
  { label: 'Under 25% built', max: 25, color: '#0e3d7e' },
  { label: '25–50%', max: 50, color: '#1b64be' },
  { label: '50–75%', max: 75, color: '#338ced' },
  { label: '75–100%', max: 100, color: '#84b9f3' },
  { label: 'At or over 100%', max: Infinity, color: '#cce3fd' },
]
// Lots with no % built, by reason (tile property 'c', pipeline/nychousing/tiles.py NOT_COUNTED_SQL).
// Solid, distinct from the blue ramp; checked in OKLab for protan/deutan/tritan (min ΔE ≥ 6.9).
export const NOT_COUNTED: { c: number; label: string; short: string; color: string }[] = [
  { c: 1, label: 'Housing not allowed (e.g. manufacturing zoning)', short: 'zoning doesn’t allow housing', color: '#a9a9a9' },
  { c: 2, label: 'Park, transportation or utility', short: 'park, transportation or utility land (not counted)', color: '#2f6b3b' },
  { c: 3, label: 'Public housing (NYCHA, not counted)', short: 'public housing (NYCHA), not counted', color: '#e48a5c' },
  { c: 4, label: 'Building size unknown (not counted)', short: 'building size unknown, not counted', color: '#f5e19a' },
]
