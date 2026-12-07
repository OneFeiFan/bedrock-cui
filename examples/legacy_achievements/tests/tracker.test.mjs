import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { createState, decodeState, encodeState } from '../scripts/achievement-state.mjs'

// Exercise the actual tracker module and subscriptions with the narrow external
// Bedrock host boundary mocked. No Minecraft binary or world is claimed here.
const hostSource = `
  export class Player {
    constructor(id) { this.id = id; this.name = id; this.values = new Map(); this.messages = []; this.typeId = 'minecraft:player'; this.location = {x:0,y:0,z:0} }
    getDynamicProperty(key) { return this.values.get(key) }
    setDynamicProperty(key,value) { if(this.failWrites) throw Error('disk unavailable'); this.values.set(key,value) }
    sendMessage(text) { this.messages.push(text) }
  }
  class Signal {
    callbacks = [];
    subscribe(callback) { this.callbacks.push(callback); return callback }
    emit(event) { for(const callback of this.callbacks) callback(event) }
  }
  export const world = {afterEvents:Object.fromEntries(
    ['playerLeave','itemCompleteUse','playerDimensionChange','entityDie'].map(name=>[name,new Signal()])
  )};
`
const hostUrl = 'data:text/javascript,' + encodeURIComponent(hostSource)
const hostHook = registerHooks({
  resolve(specifier, context, nextResolve) {
    return specifier === '@minecraft/server' ? { url: hostUrl, shortCircuit: true } : nextResolve(specifier, context)
  },
})
const { Player, world } = await import('@minecraft/server')
const { SAVE_PROPERTY, attachTracker, getEarned, getEarnedText, recordCriterion } = await import('../scripts/tracker.js')
hostHook.deregister()
attachTracker()

test('persistent dynamic properties remain isolated between players and after reconnect', () => {
  const a = new Player('Alice')
  const b = new Player('Bob')
  assert.equal(recordCriterion(a, 'openInventory').ok, true)
  assert.deepEqual(getEarned(a), ['openInventory'])
  assert.deepEqual(getEarned(b), [])
  const reconnected = new Player('Alice')
  reconnected.values = a.values
  assert.equal(getEarnedText(reconnected), '|openInventory|')
  assert.equal(recordCriterion(reconnected, 'mineWood').ok, true)
  assert.deepEqual(getEarned(b), [])
  assert.equal(decodeState(reconnected.getDynamicProperty(SAVE_PROPERTY)).earned.mineWood > 0, true)
})

test('corrupt saves and failed writes produce no completion notification or replacement save', () => {
  const corrupt = new Player('Corrupt')
  corrupt.values.set(SAVE_PROPERTY, '{broken')
  assert.equal(recordCriterion(corrupt, 'openInventory').reason, 'invalid-save')
  assert.equal(corrupt.values.get(SAVE_PROPERTY), '{broken')
  assert.equal(corrupt.messages.some((text) => text.includes('获得成就')), false)
  const readonly = new Player('Readonly')
  readonly.failWrites = true
  assert.equal(recordCriterion(readonly, 'openInventory').ok, false)
  assert.equal(readonly.values.has(SAVE_PROPERTY), false)
  assert.equal(readonly.messages.some((text) => text.includes('获得成就')), false)
})

test('automatic triggers respect prerequisites and do not replay earlier events', () => {
  const player = new Player('Nether visitor')
  world.afterEvents.playerDimensionChange.emit({ player, toDimension: { id: 'minecraft:nether' } })
  assert.deepEqual(getEarned(player), [])
  let save = createState()
  // A prepared test world whose verified earlier criteria were already stored.
  for (const id of ['openInventory','mineWood','buildWorkBench','buildPickaxe','buildFurnace','acquireIron','diamonds']) save.earned[id] = 1
  player.values.set(SAVE_PROPERTY, encodeState(save))
  assert.equal(getEarned(player).includes('portal'), false)
  world.afterEvents.playerDimensionChange.emit({ player, toDimension: { id: 'minecraft:nether' } })
  assert.equal(getEarned(player).includes('portal'), true)
})

test('one valid skeleton kill grants monster hunter then its sniper child in source order', () => {
  const player = new Player('Archer')
  let save = createState()
  for (const id of ['openInventory','mineWood','buildWorkBench','buildSword']) save.earned[id] = 1
  player.values.set(SAVE_PROPERTY, encodeState(save))
  player.location = { x: 30, y: 999, z: 40 }
  world.afterEvents.entityDie.emit({
    deadEntity: { typeId: 'minecraft:wither_skeleton', location: { x: 0, y: 1, z: 0 } },
    damageSource: { damagingEntity: player, damagingProjectile: { typeId: 'minecraft:arrow' } },
  })
  assert.equal(getEarned(player).includes('killEnemy'), true)
  assert.equal(getEarned(player).includes('snipeSkeleton'), true)
  assert.equal(player.messages.length, 2)
  const bovine = new Player('Cow killer')
  bovine.values.set(SAVE_PROPERTY, encodeState(save))
  world.afterEvents.entityDie.emit({ deadEntity: { typeId: 'minecraft:cow' }, damageSource: { damagingEntity: bovine } })
  assert.equal(getEarned(bovine).includes('killCow'), false)
  assert.equal(getEarned(bovine).includes('killEnemy'), false)
})
