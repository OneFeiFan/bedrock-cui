import { Player, world } from '@minecraft/server'
import { ACHIEVEMENTS } from '../data/achievements.mjs'
import { decodeState, encodeState, earnedIds, earnedText, grantCriterion, recordProgress } from './achievement-state.mjs'
import { isLegacyMonster, qualifiesForSniper, criterionForDimension, criterionForCompleteUse } from './event-criteria.mjs'
export { AUTOMATIC_CRITERIA } from './event-criteria.mjs'

export const SAVE_PROPERTY = 'legacy:achievements_v1'
const definitions = new Map(ACHIEVEMENTS.map((entry) => [entry.id, entry]))
const failedReads = new Set()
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

/** @template T @param {(event:T) => void} callback @returns {(event:T) => void} */
function safeEvent(callback) {
  return (event) => {
    try { callback(event) } catch (error) {
      console.warn(`[legacy-achievements] event failed: ${String(error)}`)
    }
  }
}

/** Register only events which directly establish the historical condition. */
/** @param {(player: import('@minecraft/server').Player, state: ReturnType<typeof decodeState>) => void} [onChanged] */
export function attachTracker(onChanged = () => {}) {
  changed = onChanged
  if (attached) return
  attached = true

  world.afterEvents.playerLeave.subscribe(({ playerId }) => failedReads.delete(playerId))

  world.afterEvents.itemCompleteUse.subscribe(safeEvent(({ source, itemStack }) => {
    const id = criterionForCompleteUse(itemStack.typeId)
    if (id) recordCriterion(source, id)
  }))

  world.afterEvents.playerDimensionChange.subscribe(safeEvent(({ player, toDimension }) => {
    const id = criterionForDimension(toDimension.id)
    if (id) recordCriterion(player, id)
    // End -> Overworld also happens via commands. It does not prove the old
    // credits/exit-portal event and therefore must not award theEnd2.
  }))

  world.afterEvents.entityDie.subscribe(safeEvent(({ deadEntity, damageSource }) => {
    const player = damageSource.damagingEntity
    if (!(player instanceof Player)) return
    // The native damage-source object preserves the killer for indirect damage.
    if (isLegacyMonster(deadEntity.typeId)) recordCriterion(player, 'killEnemy')
    if (damageSource.damagingProjectile?.typeId !== 'minecraft:arrow') return
    // Legacy sniper checks horizontal separation at the moment of the kill.
    const a = deadEntity.location
    const b = player.location
    if (qualifiesForSniper(deadEntity.typeId, damageSource.damagingProjectile.typeId, a, b)) {
      recordCriterion(player, 'snipeSkeleton')
    }
  }))
}
