import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { createState, decodeState, encodeState } from '../scripts/achievement-state.mjs'
import { ACHIEVEMENT_BY_ID } from '../data/achievements.mjs'

// Exercise the actual tracker module and subscriptions with the narrow external
// Bedrock host boundary mocked. No Minecraft binary or world is claimed here.
const hostSource = `
  export class Player {
    constructor(id) { this.id = id; this.name = id; this.values = new Map(); this.messages = []; this.typeId = 'minecraft:player'; this.location = {x:0,y:0,z:0}; this.dimension = dimension; this.components = new Map([['minecraft:health',{currentValue:20}]]); players.push(this) }
    getDynamicProperty(key) { return this.values.get(key) }
    setDynamicProperty(key,value) { if(this.failWrites) throw Error('disk unavailable'); this.values.set(key,value) }
    sendMessage(text) { this.messages.push(text) }
    getComponent(id) { return this.components.get(id) }
    getAABB() { return {center:{x:this.location.x,y:this.location.y+0.9,z:this.location.z},extent:{x:0.3,y:0.9,z:0.3}} }
  }
  class Signal {
    callbacks = [];
    subscribe(callback) { this.callbacks.push(callback); return callback }
    emit(event, {allowWarnings=false}={}) {
      const warnings=[], previous=console.warn;
      console.warn=(...args)=>warnings.push(args.join(' '));
      try { for(const callback of this.callbacks) callback(event) }
      finally { console.warn=previous }
      if(warnings.length && !allowWarnings) throw new Error('Unexpected event warning: '+warnings.join('\\n'));
      return warnings;
    }
  }
  export const players = [];
  export const dimension = {id:'minecraft:overworld',getPlayers:()=>players.filter(p=>p.dimension===dimension)};
  export const system = {currentTick:0, intervals:[], queued:[], afterEvents:{scriptEventReceive:new Signal()}, runInterval(cb){this.intervals.push(cb)}, run(cb){this.queued.push(cb)}, tick(){this.currentTick++; for(const cb of this.intervals)cb(); for(const cb of this.queued.splice(0))cb()} };
  export const world = {getAllPlayers:()=>players, beforeEvents:{entityItemPickup:new Signal()},afterEvents:Object.fromEntries(
    ['playerLeave','playerSpawn','entityContainerOpened','entityItemDrop','entityItemPickup','itemCompleteUse','playerDimensionChange','entityDie','playerInteractWithBlock'].map(name=>[name,new Signal()])
  )};
`
const hostUrl = 'data:text/javascript,' + encodeURIComponent(hostSource)
const hostHook = registerHooks({
  resolve(specifier, context, nextResolve) {
    return specifier === '@minecraft/server' ? { url: hostUrl, shortCircuit: true } : nextResolve(specifier, context)
  },
})
const { Player, world, system, dimension } = await import('@minecraft/server')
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

function prepared(id, earned) {
  const player=new Player(id), save=createState()
  for(const criterion of earned) {
    let definition=ACHIEVEMENT_BY_ID[criterion]
    while(definition) { save.earned[definition.id]=1; definition=ACHIEVEMENT_BY_ID[definition.parent] }
  }
  player.values.set(SAVE_PROPERTY,encodeState(save))
  return player
}
const foundation=['openInventory','mineWood','buildWorkBench','buildPickaxe','buildFurnace','acquireIron']

test('only opening the player own container grants the starting criterion', () => {
  const player=new Player('Inventory viewer')
  world.afterEvents.entityContainerOpened.emit({entity:{typeId:'minecraft:horse'},openSource:{entity:player}})
  world.afterEvents.entityContainerOpened.emit({entity:player,openSource:{entity:new Player('Other viewer')}})
  assert.deepEqual(getEarned(player),[])
  world.afterEvents.entityContainerOpened.emit({entity:player,openSource:{entity:player}})
  assert.deepEqual(getEarned(player),['openInventory'])
})

test('confirmed pickups award their original item rules with parents checked at pickup time', () => {
  const player=prepared('Picker',['openInventory'])
  world.afterEvents.entityItemPickup.emit({entity:player,items:[{typeId:'minecraft:diamond',amount:1},{typeId:'minecraft:oak_log',amount:1}]})
  assert.equal(getEarned(player).includes('mineWood'),true)
  assert.equal(getEarned(player).includes('diamonds'),false)
  const ready=prepared('Ready picker',[...foundation,'buildSword','diamonds','portal'])
  world.afterEvents.entityItemPickup.emit({entity:ready,items:[{typeId:'minecraft:leather',amount:1},{typeId:'minecraft:blaze_rod',amount:1}]})
  assert.equal(getEarned(ready).includes('killCow'),true)
  assert.equal(getEarned(ready).includes('blazeRod'),true)
  // Giving items, death drops and mere inventory changes have no pickup path.
  const given=prepared('Command recipient',foundation)
  given.components.set('minecraft:inventory',{container:{getItem:()=>({typeId:'minecraft:diamond',amount:64})}})
  system.tick()
  assert.equal(getEarned(given).includes('diamonds'),false)
})

function droppedDiamond(id, amount=1) {
  const values=new Map()
  return {id,getComponent:()=>({itemStack:{typeId:'minecraft:diamond',amount}}),getDynamicProperty:key=>values.get(key),setDynamicProperty:(key,value)=>values.set(key,value)}
}

// Stress the documented indexed collection contract independently of the
// iterable protocol. This is a regression fixture, not a captured game payload.
function indexedItems(...items) {
  const value=Object.assign(Object.create(null),{length:items.length})
  items.forEach((item,index)=>Object.defineProperty(value,index,{get:()=>item}))
  Object.defineProperty(value,Symbol.iterator,{get(){throw new TypeError('value is not iterable')}})
  return value
}

test('wood pickup works without accessing the native collection iterator', () => {
  const player=new Player('Indexed wood picker')
  const event={entity:player,items:indexedItems({typeId:'minecraft:oak_log',amount:1})}
  world.afterEvents.entityItemPickup.emit(event)
  assert.deepEqual(getEarned(player),[],'the parent must already exist at pickup time')
  recordCriterion(player,'openInventory')
  assert.deepEqual(getEarned(player),['openInventory'],'earlier pickup is not replayed')
  world.afterEvents.entityItemPickup.emit(event)
  assert.deepEqual(getEarned(player),['openInventory','mineWood'])
  world.afterEvents.entityItemPickup.emit(event)
  assert.equal(player.messages.filter(text=>text.includes('获得木头')).length,1)
})

test('indexed multi-item pickups retain exact species and item conditions', () => {
  const player=prepared('Indexed multi picker',[...foundation,'buildSword','diamonds','portal'])
  world.afterEvents.entityItemPickup.emit({entity:player,items:indexedItems(
    {typeId:'minecraft:mangrove_log',amount:1},
    {typeId:'minecraft:leather',amount:1},
    {typeId:'minecraft:blaze_rod',amount:1},
  )})
  assert.equal(getEarned(player).includes('killCow'),true)
  assert.equal(getEarned(player).includes('blazeRod'),true)
  const modern=prepared('Modern wood picker',['openInventory'])
  world.afterEvents.entityItemPickup.emit({entity:modern,items:indexedItems({typeId:'minecraft:mangrove_log',amount:1})})
  assert.equal(getEarned(modern).includes('mineWood'),false)
})

test('indexed drop and pickup collections preserve diamond gift attribution', () => {
  system.tick()
  const thrower=prepared('Indexed thrower',[...foundation,'diamonds'])
  const receiver=prepared('Indexed receiver',foundation), item=droppedDiamond('indexed gift')
  world.afterEvents.entityItemDrop.emit({entity:thrower,items:indexedItems(item)})
  world.beforeEvents.entityItemPickup.emit({entity:receiver,item,cancel:false})
  world.afterEvents.entityItemPickup.emit({entity:receiver,items:indexedItems({typeId:'minecraft:diamond',amount:1})})
  assert.equal(getEarned(receiver).includes('diamonds'),true)
  assert.equal(getEarned(thrower).includes('diamondsToYou'),true)
})

test('malformed pickup payloads report the event and stack without changing saves', () => {
  const player=prepared('Malformed pickup',['openInventory']), saved=player.values.get(SAVE_PROPERTY)
  for(const items of [undefined,null,{length:-1},{length:1},{length:0.5},{length:Infinity},
    [{typeId:'minecraft:oak_log',amount:1},undefined],'oak_log']) {
    const warnings=world.afterEvents.entityItemPickup.emit({entity:player,items},{allowWarnings:true})
    assert.equal(warnings.length,1)
    assert.match(warnings[0],/afterEvents\.entityItemPickup/)
    assert.match(warnings[0],/TypeError/)
    assert.match(warnings[0],/tracker\.js:\d+/)
    assert.equal(player.values.get(SAVE_PROPERTY),saved)
  }
  world.afterEvents.entityItemPickup.emit({entity:player,items:[{typeId:'minecraft:oak_log',amount:1}]})
  assert.equal(getEarned(player).includes('mineWood'),true,'an invalid event does not disable later pickups')
})

function pickup(player,item,{after=true,cancel=false}={}) {
  world.beforeEvents.entityItemPickup.emit({entity:player,item,cancel})
  if(after) world.afterEvents.entityItemPickup.emit({entity:player,items:[{typeId:'minecraft:diamond',amount:1}]})
}

test('diamonds to you requires a different player confirmed pickup of attributed drops', () => {
  const thrower=prepared('Thrower',[...foundation,'diamonds']), receiver=prepared('Receiver',foundation)
  const item=droppedDiamond('gift')
  world.afterEvents.entityItemDrop.emit({entity:thrower,items:[item]})
  pickup(receiver,item,{after:false})
  assert.equal(getEarned(thrower).includes('diamondsToYou'),false,'a before event is not a confirmed pickup')
  world.afterEvents.entityItemPickup.emit({entity:receiver,items:[{typeId:'minecraft:diamond',amount:1}]})
  assert.equal(getEarned(thrower).includes('diamondsToYou'),true)
  assert.equal(getEarned(receiver).includes('diamonds'),true)
  const self=prepared('Self pickup',[...foundation,'diamonds']), own=droppedDiamond('own')
  world.afterEvents.entityItemDrop.emit({entity:self,items:[own]}); pickup(self,own)
  assert.equal(getEarned(self).includes('diamondsToYou'),false)
})

test('cancelled, ambiguous, stale and death drops never award a diamond thrower', () => {
  const thrower=prepared('Unconfirmed thrower',[...foundation,'diamonds']), receiver=new Player('Unconfirmed receiver')
  const owned=droppedDiamond('cancelled'), other=droppedDiamond('unattributed')
  world.afterEvents.entityItemDrop.emit({entity:thrower,items:[owned]})
  pickup(receiver,owned,{after:false})
  pickup(receiver,other)
  assert.equal(getEarned(thrower).includes('diamondsToYou'),false,'ambiguous after event cannot identify which entity was picked up')
  system.tick()
  pickup(receiver,owned,{after:false}); system.tick()
  world.afterEvents.entityItemPickup.emit({entity:receiver,items:[{typeId:'minecraft:diamond',amount:1}]})
  assert.equal(getEarned(thrower).includes('diamondsToYou'),false)
  const corpse=droppedDiamond('death')
  thrower.components.set('minecraft:health',{currentValue:0})
  world.afterEvents.entityItemDrop.emit({entity:thrower,items:[corpse]})
  system.tick(); pickup(receiver,corpse)
  assert.equal(getEarned(thrower).includes('diamondsToYou'),false)
})

test('rail tracks one continuous minecart ride and clears on dismount and respawn', () => {
  const player=prepared('Rail traveller',foundation)
  const mount=id=>player.components.set('minecraft:riding',{entityRidingOn:{id,typeId:'minecraft:minecart'}})
  mount('cart1'); system.tick()
  player.location.x=1; system.tick()
  player.location.x=1000.99; system.tick()
  assert.equal(getEarned(player).includes('onARail'),false,'999 block displacement')
  player.location.x=1; system.tick()
  assert.equal(getEarned(player).includes('onARail'),false,'out and back distance is not track length')
  player.components.delete('minecraft:riding'); system.tick()
  player.location.x=2000; mount('cart2'); system.tick()
  player.location.x=2001; system.tick()
  player.location.x=2999; system.tick()
  assert.equal(getEarned(player).includes('onARail'),false,'new ride cannot reuse prior origin')
  world.afterEvents.playerSpawn.emit({player}); system.tick()
  player.location.x=3000; system.tick(); player.location.x=4000; system.tick()
  assert.equal(getEarned(player).includes('onARail'),true)
})

test('wither death grants nearby eligible spectators even without a player killer', () => {
  const spectator=prepared('Wither spectator',['spawnWither'])
  spectator.location={x:49,y:95,z:49}
  const far=prepared('Far spectator',['spawnWither']); far.location={x:60,y:0,z:0}
  const otherDimension=prepared('Other dimension',['spawnWither']); otherDimension.dimension={id:'minecraft:nether'}
  world.afterEvents.entityDie.emit({deadEntity:{typeId:'minecraft:wither',dimension,getAABB:()=>({center:{x:0,y:2,z:0},extent:{x:0.45,y:1.75,z:0.45}})},damageSource:{cause:'fall'}})
  assert.equal(getEarned(spectator).includes('killWither'),true)
  assert.equal(getEarned(far).includes('killWither'),false)
  assert.equal(getEarned(otherDimension).includes('killWither'),false)
})

test('player credited ghast fireball kill grants return to sender', () => {
  const player=prepared('Fireball hitter',['portal'])
  world.afterEvents.entityDie.emit({deadEntity:{typeId:'minecraft:ghast'},damageSource:{damagingEntity:player,damagingProjectile:{typeId:'minecraft:fireball'},cause:'entityExplosion'}})
  assert.equal(getEarned(player).includes('ghast'),true)
})

test('actual script entry opens formal and preview UI without a message argument', async () => {
  const screenSource='export const DEMO_IDS=["openInventory"]; export const calls=[]; export default {open:(player,props)=>calls.push({player,props}),isOpen:()=>false}'
  const screenUrl='data:text/javascript,'+encodeURIComponent(screenSource)
  const hook=registerHooks({resolve(specifier,context,nextResolve){
    if(specifier==='@minecraft/server')return {url:hostUrl,shortCircuit:true}
    if(specifier==='./cui.generated.js')return {url:'data:text/javascript,export const packVersion="test"',shortCircuit:true}
    if(specifier==='../ui/achievements.screen.mjs')return {url:screenUrl,shortCircuit:true}
    return nextResolve(specifier,context)
  }})
  try {
    await import('../scripts/index.js')
    const {calls}=await import(screenUrl)
    const player=new Player('No message command')
    for(const id of ['legacy:open','legacy:preview']) { system.afterEvents.scriptEventReceive.emit({id,sourceEntity:player,message:''}); system.tick() }
    assert.equal(calls.length,2)
    assert.equal(calls[0].props.demo,false); assert.equal(calls[0].props.earned,'|')
    assert.equal(calls[1].props.demo,true)
    assert.deepEqual(getEarned(player),[],'opening UI does not award Taking Inventory')
  } finally {hook.deregister()}
})
