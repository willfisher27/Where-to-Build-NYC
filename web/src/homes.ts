// §3 homes estimate (D25): unbuilt floor area ÷ floor area per home in recent buildings.
// Shown as a range from the middle half of recent buildings (25th–75th percentile sizes).
// Kept free of other imports so `node --test` can run tests/homes.test.ts directly.

export interface HomeSize {
  buildings: number
  low: number // 25th percentile sq ft per home
  mid: number
  high: number // 75th percentile
}

export interface BoroughHomeSize extends HomeSize {
  name: string
  fallback: boolean // too few buildings: citywide figures
  own_buildings?: number
}

export interface HomeSizes {
  since: number
  min_homes: number
  min_sample: number
  citywide: HomeSize
  boroughs: Record<string, BoroughHomeSize>
}

const NTA_BORO: Record<string, string> = { MN: '1', BX: '2', BK: '3', QN: '4', SI: '5' }

/** Borough code ('1'–'5') from an NTA code (BK0101) or a BBL (3025380001). */
export function boroughCode(ntaOrBbl: string): string | undefined {
  return /^\d/.test(ntaOrBbl) ? ntaOrBbl[0] : NTA_BORO[ntaOrBbl.slice(0, 2)]
}

/** Fewest and most homes the floor area could hold: big homes (75th pct) to small homes (25th pct). */
export function homesRange(area: number, size: HomeSize): { low: number; high: number } {
  const a = Math.max(area, 0)
  return { low: a / size.high, high: a / size.low }
}

/** Under 20: whole homes that fit (rounded down). Otherwise 2 significant figures (1,423 → 1,400), so the range doesn't look precise. */
export function roundHomes(n: number): number {
  if (n < 20) return Math.floor(n + 1e-9)
  const step = 10 ** (Math.floor(Math.log10(n)) - 1)
  return Math.round(n / step) * step
}

const int = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const homes = (n: number) => `${int.format(n)} ${n === 1 ? 'home' : 'homes'}`

/** Just the numbers, for a stat tile: "1,400–2,100", "up to 2", "0". */
export function homesShort(area: number, size: HomeSize): string {
  const r = homesRange(area, size)
  const low = roundHomes(r.low)
  const high = roundHomes(r.high)
  if (high < 1) return '0'
  if (low < 1) return `up to ${int.format(high)}`
  if (low === high) return int.format(low)
  return `${int.format(low)}–${int.format(high)}`
}

/** "about 1,400–2,100 homes", "up to 2 homes", "less than one home". */
export function homesText(area: number, size: HomeSize): string {
  const r = homesRange(area, size)
  const low = roundHomes(r.low)
  const high = roundHomes(r.high)
  if (high < 1) return 'less than one home'
  if (low < 1) return `up to ${homes(high)}`
  if (low === high) return `about ${homes(low)}`
  return `about ${int.format(low)}–${homes(high)}`
}

/** The size range for a neighborhood or lot's borough (meta.home_size), if the build has one. */
export function sizeFor(sizes: HomeSizes | undefined, ntaOrBbl: string | null | undefined): BoroughHomeSize | undefined {
  const code = ntaOrBbl ? boroughCode(ntaOrBbl) : undefined
  return code ? sizes?.boroughs[code] : undefined
}
