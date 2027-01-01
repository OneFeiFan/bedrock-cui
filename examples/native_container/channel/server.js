// 国际版正式版诊断包。只读事件，绝不把输入、打开或关闭解释成机器操作。
import { system, world } from '@minecraft/server'

const viewers = new Map()
const bench = 'cui_demo:lab_bench'
function report(player, message) {
    console.warn('[CUI link] ' + message)
    player.sendMessage('[CUI link] ' + message)
}

function send(view) {
    const n = [5, 25, 50, 75, 100][view.sent % 5]
    view.player.onScreenDisplay.setTitle('T' + n, {
        subtitle: 'S' + n, fadeInDuration: 0, stayDuration: 54, fadeOutDuration: 2,
    })
    view.player.onScreenDisplay.setActionBar('BAR' + n)
    view.sent++
}

world.afterEvents.blockContainerOpened.subscribe(({ block, openSource }) => {
    const player = openSource.entity
    if (player?.typeId !== 'minecraft:player') return
    viewers.delete(player.id)
    if (block.typeId !== bench) return
    const view = { player, dimension: block.dimension.id, pos: block.location, sent: 0, input: 0, bar: 0, events: 0 }
    viewers.set(player.id, view)
    report(player, 'OPEN ' + system.currentTick)
    send(view)
})

world.afterEvents.blockContainerClosed.subscribe(({ block, closeSource }) => {
    const player = closeSource.entity
    const view = viewers.get(player?.id)
    if (!view || block.dimension.id !== view.dimension ||
        !['x','y','z'].every(k => block.location[k] === view.pos[k])) return
    viewers.delete(player.id)
    report(player, 'CLOSE tx=' + view.sent + ' input=' + view.input + ' bar=' + view.bar + ' evt=' + view.events)
})

world.afterEvents.playerLeave.subscribe(({ playerId }) => viewers.delete(playerId))
world.afterEvents.playerButtonInput.subscribe(({ player }) => {
    const view = viewers.get(player.id)
    if (view) view.input++
})
world.afterEvents.playerHotbarSelectedSlotChange.subscribe(({ player }) => {
    const view = viewers.get(player.id)
    if (view) view.bar++
})
system.afterEvents.scriptEventReceive.subscribe(({ sourceEntity }) => {
    const view = viewers.get(sourceEntity?.id)
    if (view) view.events++
})
system.runInterval(() => {
    for (const [id, view] of viewers) {
        if (!view.player.isValid || view.player.dimension.id !== view.dimension) viewers.delete(id)
        else if (view.sent < 80) send(view)
    }
}, 60)
