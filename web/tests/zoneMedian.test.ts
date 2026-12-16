import assert from 'node:assert/strict'
import { test } from 'node:test'
import { medianZone, type ZoneRow } from '../src/zoneMedian.ts'

const ZONES: ZoneRow[] = [['R4', 1], ['R5', 1.5], ['R6B', 2], ['R6A', 3], ['R8', 6.02]]

test('the middle lot of an odd line-up', () => {
  // one lot in each district: the third of five
  assert.deepEqual(medianZone({ 0: 1, 1: 1, 2: 1, 3: 1, 4: 1 }, ZONES), { code: 'R6B', far: 2, lots: 5 })
})

test('lots are counted, not districts', () => {
  // 6 x R4, 1 x R5, 2 x R8: the fifth of nine is still R4
  assert.equal(medianZone({ 0: 6, 1: 1, 4: 2 }, ZONES)?.code, 'R4')
  // 2 x R4, 7 x R8: the fifth of nine is R8
  assert.equal(medianZone({ 0: 2, 4: 7 }, ZONES)?.code, 'R8')
})

test('an even line-up uses the lower middle lot', () => {
  // 2 x R5, 2 x R6A: lots 2 and 3 are the middle; the lower is R5
  assert.equal(medianZone({ 1: 2, 3: 2 }, ZONES)?.code, 'R5')
})

test('no lots, no answer', () => {
  assert.equal(medianZone({}, ZONES), null)
})
