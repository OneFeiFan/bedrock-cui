import { Player, system, world } from '@minecraft/server'
import './cui.generated.js'
import achievements, { DEMO_IDS } from '../ui/achievements.screen.mjs'
import { attachTracker, getEarnedText, recordCriterion } from './tracker.js'

const previewPlayers = new Set()

/** @param {Player} player @param {boolean} [demo] */
function open(player, demo = false) {
  try {
    // Preview never reads or writes the player's real achievement save.
    const earned = demo ? `|${DEMO_IDS.join('|')}|` : getEarnedText(player)
    achievements.open(player, { earned, demo })
    if (demo) previewPlayers.add(player.id)
    else previewPlayers.delete(player.id)
  } catch (error) {
    console.warn(`[legacy-achievements] open failed: ${String(error)}`)
    player.sendMessage('§c成就界面打开失败，请检查内容日志。')
  }
}

attachTracker((player) => {
  if (!previewPlayers.has(player.id) && achievements.isOpen(player)) open(player)
})

// Sneak + compass + interact with a block works through the actual interaction
// event. Plain books/compasses do not reliably fire itemUse in empty air.
const openedAt = new Map()
world.afterEvents.playerInteractWithBlock.subscribe(({ player, itemStack }) => {
  if (!player.isSneaking || itemStack?.typeId !== 'minecraft:compass') return
  if (system.currentTick - (openedAt.get(player.id) ?? -100) < 10) return
  openedAt.set(player.id, system.currentTick)
  system.run(() => open(player))
})
world.afterEvents.playerLeave.subscribe(({ playerId }) => {
  openedAt.delete(playerId)
  previewPlayers.delete(playerId)
})

system.afterEvents.scriptEventReceive.subscribe((event) => {
  if (event.id !== 'legacy:open' && event.id !== 'legacy:preview' && event.id !== 'legacy:criterion') return
  const player = event.sourceEntity
  if (!(player instanceof Player)) {
    console.warn('[legacy-achievements] Run as a player: /execute as <player> run scriptevent legacy:open')
    return
  }
  if (event.id === 'legacy:open') { system.run(() => open(player)); return }
  if (event.id === 'legacy:preview') { system.run(() => open(player, true)); return }
  // /scriptevent itself requires Game Directors command permission. This bridge
  // is for operators/trusted server scripts; it is never called by the UI.
  const id = (event.message ?? '').trim()
  const result = recordCriterion(player, id)
  if (!result.ok) player.sendMessage(`§7成就未授予：${id} (${result.reason}${result.parent ? `: ${result.parent}` : ''})`)
})
