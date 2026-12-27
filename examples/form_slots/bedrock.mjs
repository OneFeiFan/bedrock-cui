import { createTray, initialTray } from './cui.config.mjs'
import { tapSlot } from './transfer.mjs'

// 行为包导入生成的运行时后调用。每次打开独立保存演示数据和监听，关闭后一起释放。
export function openTray(player) {
    const view = createTray()
    const snapshot = initialTray()
    view.on('tap', (who, index) => {
        const patch = tapSlot(snapshot, index)
        Object.assign(snapshot, patch)
        view.patch(who, patch)
    })
    view.open(player, snapshot)
}
