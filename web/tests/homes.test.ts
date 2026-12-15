// D25 homes estimate against hand-computed examples. Run: npm test (node --test).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { boroughCode, homesRange, homesShort, homesText, roundHomes } from '../src/homes.ts'

// Brooklyn, PLUTO 26v3: middle half of 1,587 buildings with 10+ homes since 2015
const BK = { buildings: 1587, low: 806, mid: 950, high: 1173 }

test('range divides by the big and the small home size', () => {
  const r = homesRange(1_000_000, BK)
  assert.equal(Math.round(r.low), 853) // 1,000,000 / 1,173
  assert.equal(Math.round(r.high), 1241) // 1,000,000 / 806
})

test('negative floor area counts as none', () => {
  assert.deepEqual(homesRange(-5000, BK), { low: 0, high: 0 })
})

test('rounding: whole homes that fit under 20, else two significant figures', () => {
  assert.equal(roundHomes(7.4), 7)
  assert.equal(roundHomes(19.6), 19)
  assert.equal(roundHomes(853), 850)
  assert.equal(roundHomes(1241), 1200)
  assert.equal(roundHomes(2_469_000), 2_500_000)
})

test('wording', () => {
  assert.equal(homesText(1_000_000, BK), 'about 850–1,200 homes')
  assert.equal(homesText(500, BK), 'less than one home') // 500/806 = 0.6
  assert.equal(homesText(1000, BK), 'up to 1 home') // 0.85 to 1.24
  assert.equal(homesText(2100, BK), 'about 1–2 homes') // 1.79 to 2.61
  assert.equal(homesText(3000, BK), 'about 2–3 homes') // 2.56 to 3.72
  assert.equal(homesText(950, { buildings: 1, low: 950, mid: 950, high: 950 }), 'about 1 home')
})

test('borough from NTA code or BBL', () => {
  assert.equal(boroughCode('BK0101'), '3')
  assert.equal(boroughCode('SI0305'), '5')
  assert.equal(boroughCode('1000477501'), '1')
})

test('short form for stat tiles', () => {
  assert.equal(homesShort(1_000_000, BK), '850–1,200')
  assert.equal(homesShort(1000, BK), 'up to 1')
  assert.equal(homesShort(500, BK), '0')
})
