import test from 'node:test'
import assert from 'node:assert/strict'
import { AUTOMATIC_CRITERIA, isLegacyMonster, qualifiesForSniper, criterionForDimension, criterionForCompleteUse, criterionForPickup, blockPosition, railDistance, intersectsExpandedBox, isReflectedGhastKill } from '../scripts/event-criteria.mjs'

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
  for (const id of ['buildWorkBench', 'overkill', 'spawnWither', 'theEnd2']) {
    assert.equal(AUTOMATIC_CRITERIA.includes(id), false)
  }
})

test('pickup rules accept historical log species and exact item kinds only', () => {
  for (const wood of ['oak','spruce','birch','jungle','acacia','dark_oak']) assert.equal(criterionForPickup(`minecraft:${wood}_log`),'mineWood')
  for (const item of ['minecraft:oak_planks','minecraft:cherry_log','minecraft:stripped_oak_log','minecraft:diamond_ore']) assert.equal(criterionForPickup(item),null)
  assert.equal(criterionForPickup('minecraft:leather'),'killCow')
  assert.equal(criterionForPickup('minecraft:diamond'),'diamonds')
  assert.equal(criterionForPickup('minecraft:blaze_rod'),'blazeRod')
})

test('rail uses floored 3D displacement including negative coordinates', () => {
  const start=blockPosition({x:-0.1,y:64.9,z:0.5})
  assert.deepEqual(start,{x:-1,y:64,z:0})
  assert.equal(railDistance(start,{x:998.99,y:64,z:0}),999)
  assert.equal(railDistance(start,{x:999,y:64,z:0}),1000)
  assert.equal(railDistance({x:0,y:0,z:0},{x:600,y:800,z:0}),1000)
})

test('wither audience intersects expanded boxes rather than a sphere or foot point', () => {
  const wither={center:{x:0,y:2,z:0},extent:{x:0.5,y:1.5,z:0.5}}
  const player={center:{x:50.7,y:103,z:50.7},extent:{x:0.3,y:0.9,z:0.3}}
  assert.equal(intersectsExpandedBox(player,wither,50,100),true)
  assert.equal(intersectsExpandedBox(player,wither,50,50),false)
  assert.equal(intersectsExpandedBox({...player,center:{...player.center,x:51}},wither,50,100),false)
})

test('ghast requires a fireball damage source and not merely any player kill', () => {
  assert.equal(isReflectedGhastKill('minecraft:ghast','minecraft:fireball','projectile'),true)
  assert.equal(isReflectedGhastKill('minecraft:ghast','minecraft:fireball','entityExplosion'),true)
  assert.equal(isReflectedGhastKill('minecraft:ghast','minecraft:arrow','projectile'),false)
  assert.equal(isReflectedGhastKill('minecraft:ghast',undefined,'entityAttack'),false)
})
