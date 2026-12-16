import assert from 'node:assert/strict'
import { test } from 'node:test'
import { levelAbove, whatIf, type LevelFar, type WhatIfRow } from '../src/whatIf.ts'

const LEVELS: LevelFar[] = [[1, 0.75], [2, 0.75], [3, 0.75], [4, 1], [5, 1.5], [6, 2.43], [7, 3.44], [8, 6.02]]
const ROWS: WhatIfRow[] = [[5, 5000, 0, 6000, 0], [8, 15050, 1, 32150, 3]]

test('a level at or below today changes no lot', () => {
  const w = whatIf(ROWS, 5, 1, 3)!
  assert.deepEqual(w.under, { room: 5000, raised: 0, unchanged: 1, lots: 1 })
  assert.deepEqual(w.all, { room: 6000, raised: 0, unchanged: 3, lots: 3 })
})

test('a higher level: raised lots and the rest', () => {
  const w = whatIf(ROWS, 8, 4, 10)!
  assert.equal(w.under.unchanged, 3)
  assert.equal(w.all.unchanged, 7)
  assert.equal(w.all.room, 32150)
})

test('unknown level', () => {
  assert.equal(whatIf(ROWS, 9, 1, 3), null)
})

test('the default is the first level above the most common zoning', () => {
  assert.equal(levelAbove(LEVELS, 2), 6) // R6B at 2.0 -> R6 (2.43)
  assert.equal(levelAbove(LEVELS, 0.75), 4) // R1 to R3 share 0.75 -> R4
  assert.equal(levelAbove(LEVELS, 10), 8) // nothing higher -> the top level
})
