// Plain-language definitions for the zoning and housing terms the site can't avoid.
// Shown where the term appears (components/Term.tsx) and listed on the method page.

export const GLOSSARY = {
  floor_area: {
    term: 'Floor area',
    text: 'The indoor space on every floor of a building, added together. A two-story building that covers a 2,000 sq ft lot has 4,000 sq ft of floor area.',
  },
  far: {
    term: 'Floor area ratio (FAR)',
    text: 'How much floor area zoning allows, as a multiple of the lot’s size. A limit of 2 on a 5,000 sq ft lot allows 10,000 sq ft of floor area: two floors covering the whole lot, or four floors covering half of it.',
  },
  zoning: {
    term: 'Zoning',
    text: 'City rules for each lot: what it can be used for (homes, shops, industry) and how big a building can be.',
  },
  zoning_district: {
    term: 'Zoning district',
    text: 'The zoning label on a lot. R is residential, C commercial, M manufacturing. A higher number generally allows bigger buildings; letters after it (like the A in R6A) add height and shape rules.',
  },
  rezoning: {
    term: 'Rezoning',
    text: 'A change to the zoning map that alters what can be built on a set of lots. It has to go through public review before it is approved.',
  },
  transit_zone: {
    term: 'Transit zone',
    text: 'The areas City Planning maps as close to subways and rail (the Greater Transit Zone). New housing there has to include little or no parking, which makes it easier to build.',
  },
  mih: {
    term: 'Mandatory Inclusionary Housing',
    text: 'In areas rezoned to allow more housing, new buildings over a certain size must keep a share of their homes (about 20% to 30%) permanently affordable. The option numbers are different mixes of how many homes and at what incomes.',
  },
  city_of_yes: {
    term: 'City of Yes',
    text: 'Citywide zoning changes adopted in December 2024 (City of Yes for Housing Opportunity). They allow a little more housing in every neighborhood, including extra floor area for buildings with affordable homes.',
  },
  commercial_overlay: {
    term: 'Commercial overlay',
    text: 'A zoning layer added along a residential street that allows shops on the ground floor.',
  },
  special_district: {
    term: 'Special district',
    text: 'An area with its own extra zoning rules on top of the regular district. We don’t model those rules.',
  },
  limited_height: {
    term: 'Limited height district',
    text: 'An area, usually near landmarks, where buildings can’t go above a set height.',
  },
  development_rights: {
    term: 'Development rights (air rights)',
    text: 'Floor area a lot is allowed but hasn’t built. Neighboring lots can combine into one zoning lot, which lets the unused floor area of one be built on another.',
  },
  bbl: {
    term: 'Tax lot number (BBL)',
    text: 'Borough, block and lot: the city’s 10-digit ID for a piece of land. The first digit is the borough (1 Manhattan, 2 Bronx, 3 Brooklyn, 4 Queens, 5 Staten Island), the next five the block, the last four the lot.',
  },
  pluto: {
    term: 'PLUTO',
    text: 'City Planning’s database of every tax lot, with its zoning, size and buildings. It is updated a few times a year.',
  },
  nta: {
    term: 'Neighborhood (NTA)',
    text: 'City Planning’s 2020 Neighborhood Tabulation Areas: statistical neighborhoods built from census tracts. The lines may not match how residents see their neighborhood.',
  },
  dob: {
    term: 'Buildings Department (DOB)',
    text: 'The city agency that reviews building plans and issues construction permits.',
  },
  hpd: {
    term: 'HPD',
    text: 'The city’s Department of Housing Preservation and Development, which finances affordable housing and keeps count of it.',
  },
  class_a: {
    term: 'Class A units',
    text: 'Ordinary apartments and houses meant for people to live in long-term. Hotel rooms, dorms and rooming units are a different class and are left out.',
  },
  net_homes: {
    term: 'Net homes',
    text: 'Homes added minus homes removed. A new 10-apartment building that replaces a 2-family house is 8 net homes.',
  },
  stalled: {
    term: 'Stalled project',
    text: 'A project that filed plans or got a permit but has had no Buildings Department action for three years or more. City Planning sets these aside as inactive, and so do we.',
  },
  underused: {
    term: 'Underused lot',
    text: 'A vacant lot, parking lot or garage, or a low-rise warehouse, store or auto business using under a quarter of its allowed floor area, on land where zoning allows housing.',
  },
  co: {
    term: 'Certificate of occupancy',
    text: 'The Buildings Department’s sign-off that a building, or part of one, is legal to live in.',
  },
} as const satisfies Record<string, { term: string; text: string }>

export type GlossaryKey = keyof typeof GLOSSARY

const RES = (n: number) =>
  n <= 2
    ? 'low-density, mostly one-family houses'
    : n <= 5
      ? 'low-density houses and small apartment buildings'
      : n <= 7
        ? 'medium-density apartment buildings'
        : n <= 10
          ? 'high-density apartment buildings'
          : 'the highest-density apartment buildings'

const COM: Record<number, string> = {
  1: 'neighborhood shops, with homes allowed',
  2: 'neighborhood shops and services, with homes allowed',
  3: 'waterfront recreation, with low-density homes allowed',
  4: 'a shopping and office center, with homes allowed',
  5: 'a central business district, with homes allowed',
  6: 'a high-density office and shopping district, with homes allowed',
  7: 'large amusement or entertainment uses',
  8: 'auto-related and heavy commercial uses, usually no homes',
}
const MAN: Record<number, string> = {
  1: 'light industry, usually no homes',
  2: 'medium industry, no homes',
  3: 'heavy industry, no homes',
}

/**
 * A rough plain-language label for a zoning district code, e.g. "R6A" -> "medium-density
 * apartment buildings". Null for codes we don't recognize. A description, not a rule: the
 * exact limits depend on the full code.
 */
export function zoneLabel(code: string | null | undefined): string | null {
  const z = (code ?? '').trim().toUpperCase()
  if (!z) return null
  if (z === 'PARK') return 'park land'
  if (z === 'BPC') return 'Battery Park City, which has its own rules'
  // mixed districts like M1-2/R6A: industry and housing side by side
  if (z.includes('/')) {
    const res = z.split('/').find((p) => p.startsWith('R'))
    const label = res ? zoneLabel(res) : null
    return label ? `mixed: light industry alongside ${label}` : null
  }
  const m = /^([RCM])(\d+)/.exec(z)
  if (!m) return null
  const n = Number(m[2])
  if (m[1] === 'R') return n >= 1 ? RES(n) : null
  if (m[1] === 'C') return COM[n] ?? null
  return MAN[n] ?? null
}
