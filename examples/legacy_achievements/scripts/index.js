import { Player, system, world } from '@minecraft/server'
import { packVersion } from './cui.generated.js'
import achievements, { DEMO_IDS } from '../ui/achievements.screen.mjs'
import { attachTracker, getEarned, getEarnedText, recordCriterion } from './tracker.js'
import { getStartupStatus, subscribeFeature } from './startup.js'

const previewPlayers = new Set()

/** @param {string} action @param {unknown} error */
function logError(action, error) {
  const stack = error instanceof Error && error.stack ? '\n' + error.stack : ''
  console.warn('[legacy-achievements] ' + action + ' failed: ' + String(error) + stack)
}

/** @param {Player} player @param {boolean} [demo] */
function open(player, demo = false) {
  try {
    // Preview never reads or writes the player's real achievement save.
    const earned = demo ? '|' + DEMO_IDS.join('|') + '|' : getEarnedText(player)
    achievements.open(player, { earned, demo })
    if (demo) previewPlayers.add(player.id)
    else previewPlayers.delete(player.id)
  } catch (error) {
    logError('open', error)
    player.sendMessage('§c成就界面打开失败，请检查内容日志。')
  }
}

/** @param {Player} player */
function status(player) {
  const features = getStartupStatus()
  const failed = features.filter(feature => !feature.ok)
  player.sendMessage('§7[legacy-achievements ' + packVersion + '] 命令已接收；初始化正常 ' + (features.length - failed.length) + ' / ' + features.length + '。')
  for (const feature of failed) player.sendMessage('§e未启用 ' + feature.name + '：' + feature.error)
  try {
    player.sendMessage('§7存档读取正常：' + getEarned(player).length + ' / 34 项成就。')
  } catch (error) {
    logError('status save read', error)
    player.sendMessage('§c存档读取失败，原数据未修改；请检查内容日志。')
  }
}

// Register the command entry FIRST. A newer detector API or optional compass
// shortcut must never prevent the player from opening UI or requesting status.
subscribeFeature('system.afterEvents.scriptEventReceive', () => system.afterEvents.scriptEventReceive, (event) => {
  const commandId = event.id
  if (!['legacy:open', 'legacy:preview', 'legacy:criterion', 'legacy:status'].includes(commandId)) return
  const player = event.sourceEntity
  const message = event.message ?? ''
  if (!(player instanceof Player)) {
    console.warn('[legacy-achievements] Run as a player: /execute as <player> run scriptevent ' + commandId)
    return
  }
  system.run(() => {
    try {
      if (commandId === 'legacy:open') { open(player); return }
      if (commandId === 'legacy:preview') { open(player, true); return }
      if (commandId === 'legacy:status') { status(player); return }
      // Operators/trusted scripts must verify the ORIGINAL criterion. The UI
      // never calls this bridge; /scriptevent permissions are managed by Minecraft.
      const id = message.trim()
      const result = recordCriterion(player, id)
      if (!result.ok) player.sendMessage('§7成就未授予：' + id + ' (' + result.reason + (result.parent ? ': ' + result.parent : '') + ')')
    } catch (error) {
      logError(commandId, error)
      player.sendMessage('§c成就命令处理失败，请检查内容日志。')
    }
  })
})

attachTracker((player) => {
  if (!previewPlayers.has(player.id) && achievements.isOpen(player)) open(player)
})

// Sneak + compass + interact with a block works through the actual interaction
// event. Plain books/compasses do not reliably fire itemUse in empty air.
const openedAt = new Map()
subscribeFeature('compass.afterEvents.playerInteractWithBlock', () => world.afterEvents.playerInteractWithBlock, ({ player, itemStack }) => {
  if (!player.isSneaking || itemStack?.typeId !== 'minecraft:compass') return
  if (system.currentTick - (openedAt.get(player.id) ?? -100) < 10) return
  openedAt.set(player.id, system.currentTick)
  system.run(() => open(player))
})
subscribeFeature('ui.afterEvents.playerLeave', () => world.afterEvents.playerLeave, ({ playerId }) => {
  openedAt.delete(playerId)
  previewPlayers.delete(playerId)
})
