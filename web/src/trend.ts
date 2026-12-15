// "Is building speeding up or slowing down?" (methodology.md §1): the last five full years
// against the five before.

export interface YearValue {
  year: number
  net: number
}
export interface Span {
  from: number
  to: number
  net: number
}

/**
 * Sums the five years ending at `lastFullYear` and the five before them.
 * Null when the series doesn't cover all ten years.
 */
export function fiveYearTrend(series: YearValue[], lastFullYear: number): { recent: Span; prior: Span } | null {
  const sum = (from: number, to: number): Span | null => {
    const rows = series.filter((r) => r.year >= from && r.year <= to)
    return rows.length === to - from + 1 ? { from, to, net: rows.reduce((a, r) => a + r.net, 0) } : null
  }
  const recent = sum(lastFullYear - 4, lastFullYear)
  const prior = sum(lastFullYear - 9, lastFullYear - 5)
  return recent && prior ? { recent, prior } : null
}

/** The last year the data covers in full: the year before a part-year, else the last year itself. */
export function lastFullYear(lastYear: number, coversThrough: string): number {
  const partial = coversThrough.startsWith(String(lastYear)) && !coversThrough.endsWith('-12-31')
  return partial ? lastYear - 1 : lastYear
}
