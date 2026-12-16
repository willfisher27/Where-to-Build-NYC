import assert from 'node:assert/strict'
import { test } from 'node:test'
import { zoneMix } from '../src/zoneMix.ts'

const z = (code: string, lots: number) => ({ code, far: 1, lots })

test('top five by lots, the rest as other', () => {
  const rows = [z('R4', 10), z('R6', 40), z('R5', 20), z('R7A', 5), z('R3-2', 15), z('C4-3', 6), z('R8', 4)]
  const mix = zoneMix(rows, 100)!
  assert.deepEqual(mix.top.map((r) => r.code), ['R6', 'R5', 'R3-2', 'R4', 'C4-3'])
  assert.equal(mix.top[0].share, 0.4)
  // 100 - (40 + 20 + 15 + 10 + 6) = 9 lots in the other two districts
  assert.deepEqual(mix.other, { lots: 9, share: 0.09 })
})

test('other comes from the total, so rows may already be cut to the top few', () => {
  const mix = zoneMix([z('R6', 30), z('R5', 20)], 80)!
  assert.deepEqual(mix.other, { lots: 30, share: 0.375 })
})

test('no other bar when the top districts cover every lot', () => {
  assert.equal(zoneMix([z('R6', 3), z('R4', 1)], 4)!.other, null)
})

test('ties go by district name', () => {
  assert.deepEqual(zoneMix([z('R6', 2), z('R5', 2)], 4)!.top.map((r) => r.code), ['R5', 'R6'])
})

test('no lots, no answer', () => {
  assert.equal(zoneMix([], 0), null)
})
