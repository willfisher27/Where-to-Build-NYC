// Where a neighborhood stands among the city's residential neighborhoods (methodology.md §7).
// Ranks are worked out in the browser from ntas.json, the same rows the Compare page uses.

interface Rankable {
  code: string
  non_residential: boolean
}

export interface Rank {
  /** 1 = first; ties share the better place (1, 2, 2, 4) */
  rank: number
  /** how many neighborhoods were ranked */
  of: number
}

/**
 * Rank of `code` by `value` among residential neighborhoods that have a value.
 * order 'asc': the smallest value is 1st; 'desc': the largest is 1st.
 * Null when the neighborhood isn't ranked (non-residential, or no value).
 */
export function rankOf<T extends Rankable>(
  rows: T[],
  code: string,
  value: (r: T) => number | null | undefined,
  order: 'asc' | 'desc',
): Rank | null {
  const ranked = rows.filter((r) => !r.non_residential && value(r) != null)
  const me = ranked.find((r) => r.code === code)
  if (!me) return null
  const mine = value(me) as number
  const ahead = ranked.filter((r) => (order === 'asc' ? (value(r) as number) < mine : (value(r) as number) > mine)).length
  return { rank: ahead + 1, of: ranked.length }
}

/** 1 -> "1st", 22 -> "22nd", 113 -> "113th" */
export function ordinal(n: number): string {
  const tens = n % 100
  if (tens >= 11 && tens <= 13) return `${n}th`
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`
}
