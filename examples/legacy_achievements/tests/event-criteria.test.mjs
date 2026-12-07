import test from 'node:test'
import assert from 'node:assert/strict'
import { AUTOMATIC_CRITERIA, isLegacyMonster, qualifiesForSniper, criterionForDimension, criterionForCompleteUse } from '../scripts/event-criteria.mjs'

test('sniper uses horizontal distance at the 50-block boundary', () => {
  const victim = { x: 0, y: 1, z: 0 }
  assert.equal(qualifiesForSniper('minecraft:skeleton', 'minecraft:arrow', victim, { x: 30, y: 999, z: 40 }), true)
  assert.equal(qualifiesForSniper('minecraft:skeleton', 'minecraft:arrow', victim, { x: 49.99, y: 999, z: 0 }), false)
  assert.equal(qualifiesForSniper('minecraft:skeleton', 'minecraft:arrow', victim, { x: 0, y: 999, z: 0 }), false)
  assert.equal(qualifiesForSniper('minecraft:skeleton', 'minecraft:trident', victim, { x: 60, y: 1, z: 0 }), false)
  assert.equal(qualifiesForSniper('minecraft:zombie', 'minecraft:arrow', victim, { x: 60, y: 1, z: 0 }), false)
  for (const type of ['minecraft:stray', 'minecraft:wither_skeleton']) {
    assert.equal(qualifiesForSniper(type, 'minecraft:arrow', victim, { x: 30, y: 999, z: 40 }), true)
    assert.equal(qualifiesForSniper(type, 'minecraft:arrow', victim, { x: 49.99, y: 999, z: 0 }), false)
  }
})

test('old monster criterion excludes animals, players and newly introduced mobs', () => {
  assert.equal(isLegacyMonster('minecraft:skeleton'), true)
  assert.equal(isLegacyMonster('minecraft:slime'), true)
  for (const id of ['minecraft:cow', 'minecraft:player', 'minecraft:warden']) assert.equal(isLegacyMonster(id), false)
})

test('normal golden apple and leaving the End do not substitute for old criteria', () => {
  assert.equal(criterionForCompleteUse('minecraft:enchanted_golden_apple'), 'overpowered')
  assert.equal(criterionForCompleteUse('minecraft:golden_apple'), null)
  assert.equal(criterionForDimension('minecraft:nether'), 'portal')
  assert.equal(criterionForDimension('minecraft:the_end'), 'theEnd')
  assert.equal(criterionForDimension('minecraft:overworld'), null)
  for (const id of ['openInventory', 'killCow', 'diamonds', 'overkill', 'theEnd2']) {
    assert.equal(AUTOMATIC_CRITERIA.includes(id), false)
  }
})
