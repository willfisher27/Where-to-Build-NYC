// Neighborhood ranks against hand-worked examples. Run: npm test (node --test).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ordinal, rankOf } from '../src/rank.ts'

const rows = [
  { code: 'A', non_residential: false, pct: 0.4, room: 900 },
  { code: 'B', non_residential: false, pct: 0.6, room: 500 },
  { code: 'C', non_residential: false, pct: 0.6, room: 100 },
  { code: 'D', non_residential: false, pct: 0.9, room: null },
  { code: 'P', non_residential: true, pct: 0.1, room: 5000 }, // a park: never ranked
]

test('least built is 1st; parks are left out', () => {
  assert.deepEqual(rankOf(rows, 'A', (r) => r.pct, 'asc'), { rank: 1, of: 4 })
  assert.deepEqual(rankOf(rows, 'D', (r) => r.pct, 'asc'), { rank: 4, of: 4 })
  assert.equal(rankOf(rows, 'P', (r) => r.pct, 'asc'), null)
})

test('ties share the better place and the next one is skipped', () => {
  assert.equal(rankOf(rows, 'B', (r) => r.pct, 'asc')?.rank, 2)
  assert.equal(rankOf(rows, 'C', (r) => r.pct, 'asc')?.rank, 2)
  assert.equal(rankOf(rows, 'D', (r) => r.pct, 'asc')?.rank, 4)
})

test('most first, and neighborhoods without a value are not counted', () => {
  assert.deepEqual(rankOf(rows, 'A', (r) => r.room, 'desc'), { rank: 1, of: 3 })
  assert.deepEqual(rankOf(rows, 'C', (r) => r.room, 'desc'), { rank: 3, of: 3 })
  assert.equal(rankOf(rows, 'D', (r) => r.room, 'desc'), null)
  assert.equal(rankOf(rows, 'ZZ', (r) => r.room, 'desc'), null)
})

test('ordinals', () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 103, 111, 197].map(ordinal), [
    '1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '103rd', '111th', '197th',
  ])
})
