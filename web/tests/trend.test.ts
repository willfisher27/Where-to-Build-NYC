// Five-year trend against a hand-summed series. Run: npm test (node --test).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fiveYearTrend, lastFullYear } from '../src/trend.ts'

// 2010..2026, net = 100 for 2010-2015, 10 * (year - 2015) after: 2016=10 ... 2026=110
const series = Array.from({ length: 17 }, (_, i) => {
  const year = 2010 + i
  return { year, net: year <= 2015 ? 100 : 10 * (year - 2015) }
})

test('a year that stops in June is not a full year', () => {
  assert.equal(lastFullYear(2026, '2026-06-30'), 2025)
  assert.equal(lastFullYear(2026, '2026-12-31'), 2026)
  assert.equal(lastFullYear(2025, '2026-06-30'), 2025)
})

test('last five full years against the five before', () => {
  const t = fiveYearTrend(series, 2025)
  // 2021-2025: 60+70+80+90+100 = 400; 2016-2020: 10+20+30+40+50 = 150
  assert.deepEqual(t, { recent: { from: 2021, to: 2025, net: 400 }, prior: { from: 2016, to: 2020, net: 150 } })
})

test('needs all ten years', () => {
  assert.equal(fiveYearTrend(series, 2018), null) // would need 2009
  assert.equal(fiveYearTrend(series.filter((r) => r.year !== 2022), 2025), null)
})
