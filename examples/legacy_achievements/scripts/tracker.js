import { Player, system, world } from '@minecraft/server'
import { ACHIEVEMENTS } from '../data/achievements.mjs'
import { decodeState, encodeState, earnedIds, earnedText, grantCriterion, recordProgress } from './achievement-state.mjs'
import { isLegacyMonster, qualifiesForSniper, criterionForDimension, criterionForCompleteUse, criterionForPickup, blockPosition, railDistance, intersectsExpandedBox, isReflectedGhastKill } from './event-criteria.mjs'
import { initializeFeature, subscribeFeature } from './startup.js'
export { AUTOMATIC_CRITERIA } from './event-criteria.mjs'

export const SAVE_PROPERTY = 'legacy:achievements_v1'
const definitions = new Map(ACHIEVEMENTS.map((entry) => [entry.id, entry]))
const failedReads = new Set()
const rides = new Map()
const pendingPickups = new Map()
const DROP_OWNER = 'legacy:diamond_thrower'
let attached = false
/** @type {(player: import('@minecraft/server').Player, state: ReturnType<typeof decodeState>) => void} */
let changed = () => {}

/** @param {Player} player */
function read(player) {
  return decodeState(player.getDynamicProperty(SAVE_PROPERTY))
}

/** @param {Player} player */
export function getEarned(player) { return earnedIds(read(player)) }
/** @param {Player} player */
export function getEarnedText(player) { return earnedText(read(player)) }
/** @param {Player} player */
export function getAchievementState(player) { return read(player) }

function saveError(player, error) {
  if (!failedReads.has(player.id)) {
    failedReads.add(player.id)
    console.warn(`[legacy-achievements] ${player.name}: ${String(error)}`)
    player.sendMessage('§c成就存档操作失败，未覆盖原有数据。请检查内容日志及包版本。')
  }
  return { ok: false, reason: 'invalid-save' }
}

/**
 * Authoritative hook: call only after your game logic has verified the ORIGINAL
 * criterion. Parents are checked at this instant. There is no deferred replay.
 * @param {Player} player
 * @param {string} id
 */
export function recordCriterion(player, id) {
  try {
    const result = grantCriterion(read(player), id)
    if (!result.ok) return result
    // Persist before notifying. Failed writes must never look like a completed award.
    player.setDynamicProperty(SAVE_PROPERTY, encodeState(result.state))
    failedReads.delete(player.id)
    const definition = definitions.get(id)
    player.sendMessage(`§a获得成就！ §r${definition.title}`)
    try { changed(player, result.state) } catch (error) {
      console.warn(`[legacy-achievements] UI refresh failed: ${String(error)}`)
    }
    return { ok: true, id }
  } catch (error) { return saveError(player, error) }
}

/** @param {Player} player @param {string} id @param {number} current @param {number} target */
export function recordAchievementProgress(player, id, current, target) {
  try {
    const result = recordProgress(read(player), id, current, target)
    if (!result.ok) return result
    player.setDynamicProperty(SAVE_PROPERTY, encodeState(result.state))
    return { ok: true, id }
  } catch (error) { return saveError(player, error) }
}

/** @template T @param {string} name @param {(event:T) => void} callback @returns {(event:T) => void} */
function safeEvent(name, callback) {
  return (event) => {
    try { callback(event) } catch (error) {
      const stack = error instanceof Error && error.stack ? `\n${error.stack}` : ''
      console.warn(`[legacy-achievements] ${name} failed: ${String(error)}${stack}`)
    }
  }
}

/**
 * Read the documented items list by length/index, without asking a native
 * collection for Symbol.iterator or Array prototype methods. Validate the
 * complete list before any save/attribution changes; missing data is an error,
 * never evidence of a pickup or a reason to inspect inventory contents.
 * @template T
 * @param {ArrayLike<T>} items
 * @returns {T[]}
 */
function snapshotItems(items) {
  const length = items != null && typeof items === 'object' ? items.length : undefined
  if (!Number.isSafeInteger(length) || length < 0) throw new TypeError('Expected event.items with a non-negative integer length')
  const result = []
  for (let index = 0; index < length; index++) {
    const item = items[index]
    if (item === null || typeof item !== 'object') throw new TypeError(`Invalid event.items[${index}]`)
    result.push(item)
  }
  return result
}

// Do not use a spherical radius: Java expands the wither's bounding box on
// each axis, and killWither uses a different vertical expansion.
function awardWitherAudience(entity, criterion, vertical) {
  const box = entity.getAABB()
  for (const player of entity.dimension.getPlayers()) {
    if (intersectsExpandedBox(player.getAABB(), box, 50, vertical)) recordCriterion(player, criterion)
  }
}

function sampleRide(player) {
  const vehicle = player.getComponent('minecraft:riding')?.entityRidingOn
  if (vehicle?.typeId !== 'minecraft:minecart') { rides.delete(player.id); return }
  const previous = rides.get(player.id)
  const position = player.location
  if (!previous || previous.vehicle !== vehicle.id || previous.dimension !== player.dimension.id) {
    // A stationary mount does not establish Java's first moving tick.
    rides.set(player.id, { vehicle: vehicle.id, dimension: player.dimension.id, last: { ...position }, start: null })
    return
  }
  const moved = position.x !== previous.last.x || position.y !== previous.last.y || position.z !== previous.last.z
  previous.last = { ...position }
  if (!moved) return
  if (!previous.start) { previous.start = blockPosition(position); return }
  if (railDistance(previous.start, position) >= 1000) recordCriterion(player, 'onARail')
}

/** Register only events which directly establish the historical condition. */
/** @param {(player: import('@minecraft/server').Player, state: ReturnType<typeof decodeState>) => void} [onChanged] */
export function attachTracker(onChanged = () => {}) {
  changed = onChanged
  if (attached) return
  attached = true

  subscribeFeature('afterEvents.playerLeave', () => world.afterEvents.playerLeave, ({ playerId }) => {
    failedReads.delete(playerId)
    rides.delete(playerId)
    pendingPickups.delete(playerId)
  })
  subscribeFeature('afterEvents.playerSpawn', () => world.afterEvents.playerSpawn, ({ player }) => { rides.delete(player.id); pendingPickups.delete(player.id) })

  subscribeFeature('afterEvents.entityContainerOpened', () => world.afterEvents.entityContainerOpened, safeEvent('afterEvents.entityContainerOpened', ({ entity, openSource }) => {
    // Opening a horse/chest/other player's container is not Taking Inventory.
    if (entity instanceof Player && openSource.entity?.id === entity.id) recordCriterion(entity, 'openInventory')
  }))

  subscribeFeature('afterEvents.entityItemDrop', () => world.afterEvents.entityItemDrop, safeEvent('afterEvents.entityItemDrop', ({ entity, items }) => {
    // Death drops are not player throws. Store attribution on the dropped
    // entity, so unloading a chunk or reloading scripts does not lose it.
    if (!(entity instanceof Player) || !(entity.getComponent('minecraft:health')?.currentValue > 0)) return
    for (const item of snapshotItems(items)) {
      if (item.getComponent('minecraft:item')?.itemStack.typeId === 'minecraft:diamond') item.setDynamicProperty(DROP_OWNER, entity.id)
    }
  }))

  subscribeFeature('beforeEvents.entityItemPickup', () => world.beforeEvents.entityItemPickup, safeEvent('beforeEvents.entityItemPickup', ({ entity, item, cancel }) => {
    if (!(entity instanceof Player) || cancel) return
    const stack = item.getComponent('minecraft:item')?.itemStack
    if (!stack || stack.typeId !== 'minecraft:diamond') return
    const tick = system.currentTick
    let batch = pendingPickups.get(entity.id)
    if (!batch || batch.tick !== tick) { batch = { tick, items: [] }; pendingPickups.set(entity.id, batch) }
    batch.items.push({ id: item.id, owner: item.getDynamicProperty(DROP_OWNER), amount: stack.amount })
  }))

  subscribeFeature('afterEvents.entityItemPickup', () => world.afterEvents.entityItemPickup, safeEvent('afterEvents.entityItemPickup', ({ entity, items: nativeItems }) => {
    if (!(entity instanceof Player)) return
    const items = snapshotItems(nativeItems)
    // These are confirmed native pickups, never inventory differences.
    for (const item of items) {
      const id = criterionForPickup(item.typeId)
      if (id && item.amount > 0) recordCriterion(entity, id)
    }
    if (!items.some(item => item.typeId === 'minecraft:diamond' && item.amount > 0)) return
    const batch = pendingPickups.get(entity.id)
    // The after event exposes stacks rather than dropped entity IDs. Award a
    // thrower only for an unambiguous before/after transaction in this tick.
    // Keep all candidates until the tick ends: an earlier cancelled pickup
    // must not be confused with a later pickup of somebody else's diamond.
    if (!batch || batch.tick !== system.currentTick || batch.items.length !== 1) return
    const candidate = batch.items[0]
    const amount = items.filter(item => item.typeId === 'minecraft:diamond').reduce((n, item) => n + item.amount, 0)
    if (amount <= 0 || amount > candidate.amount || typeof candidate.owner !== 'string' || candidate.owner === entity.id) return
    const thrower = world.getAllPlayers().find(player => player.id === candidate.owner)
    if (thrower) recordCriterion(thrower, 'diamondsToYou')
  }))

  // The original minecart condition is evaluated each moving tick. A single
  // per-player sample avoids scanning all entities/blocks in the world.
  initializeFeature('minecartSample', () => {
    const sample = safeEvent('minecartSample', () => {
      for (const player of world.getAllPlayers()) safeEvent('minecartSample', sampleRide)(player)
      for (const [id, batch] of pendingPickups) if (batch.tick < system.currentTick) pendingPickups.delete(id)
    })
    system.runInterval(() => sample(undefined), 1)
  })

  subscribeFeature('afterEvents.itemCompleteUse', () => world.afterEvents.itemCompleteUse, safeEvent('afterEvents.itemCompleteUse', ({ source, itemStack }) => {
    const id = criterionForCompleteUse(itemStack.typeId)
    if (id) recordCriterion(source, id)
  }))

  subscribeFeature('afterEvents.playerDimensionChange', () => world.afterEvents.playerDimensionChange, safeEvent('afterEvents.playerDimensionChange', ({ player, toDimension }) => {
    rides.delete(player.id)
    const id = criterionForDimension(toDimension.id)
    if (id) recordCriterion(player, id)
    // End -> Overworld also happens via commands. It does not prove the old
    // credits/exit-portal event and therefore must not award theEnd2.
  }))

  subscribeFeature('afterEvents.entityDie', () => world.afterEvents.entityDie, safeEvent('afterEvents.entityDie', ({ deadEntity, damageSource }) => {
    if (deadEntity instanceof Player) { rides.delete(deadEntity.id); pendingPickups.delete(deadEntity.id) }
    // The old wither death award includes nearby spectators, regardless of
    // killer or damage source. It must run before the player-killer guard.
    if (deadEntity.typeId === 'minecraft:wither') awardWitherAudience(deadEntity, 'killWither', 100)
    const player = damageSource.damagingEntity
    if (!(player instanceof Player)) return
    // The native damage-source object preserves the killer for indirect damage.
    if (isLegacyMonster(deadEntity.typeId)) recordCriterion(player, 'killEnemy')
    if (isReflectedGhastKill(deadEntity.typeId, damageSource.damagingProjectile?.typeId, damageSource.cause)) recordCriterion(player, 'ghast')
    if (damageSource.damagingProjectile?.typeId !== 'minecraft:arrow') return
    // Legacy sniper checks horizontal separation at the moment of the kill.
    const a = deadEntity.location
    const b = player.location
    if (qualifiesForSniper(deadEntity.typeId, damageSource.damagingProjectile.typeId, a, b)) {
      recordCriterion(player, 'snipeSkeleton')
    }
  }))
}
