// Plain-language zoning district labels. Run: npm test (node --test).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { GLOSSARY, zoneLabel } from '../src/glossary.ts'

test('residential districts by density', () => {
  assert.equal(zoneLabel('R2A'), 'low-density, mostly one-family houses')
  assert.equal(zoneLabel('R4-1'), 'low-density houses and small apartment buildings')
  assert.equal(zoneLabel('R6'), 'medium-density apartment buildings')
  assert.equal(zoneLabel('R7-2'), 'medium-density apartment buildings')
  assert.equal(zoneLabel('R8A'), 'high-density apartment buildings')
  assert.equal(zoneLabel('R10'), 'high-density apartment buildings')
  assert.equal(zoneLabel('R12'), 'the highest-density apartment buildings')
})

test('commercial, manufacturing and mixed districts', () => {
  assert.match(zoneLabel('C4-3')!, /shopping and office center/)
  assert.match(zoneLabel('C8-1')!, /usually no homes/)
  assert.match(zoneLabel('M1-1')!, /light industry/)
  assert.match(zoneLabel('M3-1')!, /heavy industry, no homes/)
  assert.equal(zoneLabel('M1-2/R6A'), 'mixed: light industry alongside medium-density apartment buildings')
})

test('special and unknown codes', () => {
  assert.equal(zoneLabel('PARK'), 'park land')
  assert.match(zoneLabel('BPC')!, /Battery Park City/)
  assert.equal(zoneLabel(''), null)
  assert.equal(zoneLabel(null), null)
  assert.equal(zoneLabel('ZZ9'), null)
  assert.equal(zoneLabel('C9-1'), null)
})

test('every glossary entry is one or two plain sentences', () => {
  for (const [key, g] of Object.entries(GLOSSARY)) {
    assert.ok(g.term.length > 0 && g.text.length > 40 && g.text.length < 330, key)
  }
})
