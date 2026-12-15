// Compare map color bins against hand-computed examples. Run: npm test.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { binLabels, binOf, nice, quintiles } from '../src/compareScale.ts'

test('nice rounds to two significant figures', () => {
  assert.equal(nice(1234), 1200)
  assert.equal(nice(-0.0456), -0.046)
  assert.equal(nice(7), 7)
  assert.equal(nice(0), 0)
})

test('quintile cuts of 1..100 are the 21st, 41st, 61st and 81st values', () => {
  const v = Array.from({ length: 100 }, (_, i) => i + 1)
  assert.deepEqual(quintiles(v), [21, 41, 61, 81])
})

test('quintile cuts drop duplicates (many equal values)', () => {
  assert.deepEqual(quintiles([0, 0, 0, 0, 0, 0, 0, 5, 9, 10]), [0, 9]) // v[2], v[4], v[6] = 0; v[8] = 9
})

test('bins: under the first cut is 0, at or over the last is the top bin', () => {
  const cuts = [21, 41, 61, 81]
  assert.equal(binOf(-3, cuts), 0)
  assert.equal(binOf(20.9, cuts), 0)
  assert.equal(binOf(21, cuts), 1)
  assert.equal(binOf(80, cuts), 3)
  assert.equal(binOf(81, cuts), 4)
})

test('labels', () => {
  assert.deepEqual(binLabels([21, 41], String), ['Under 21', '21–41', '41 or more'])
})
