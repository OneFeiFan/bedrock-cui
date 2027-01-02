import { reactive } from 'bedrock-cui'
import { createTray, initialTray } from './cui.config.mjs'
import { tapSlot } from './transfer.mjs'

// 行为包导入生成的运行时后调用。每次打开独立保存演示数据和监听，关闭后一起释放。
export function openTray(player) {
    const view = createTray()
    const snapshot = reactive(initialTray())
    view.on('tap', (_, index) => {
        Object.assign(snapshot, tapSlot(snapshot, index))
    })
    view.open(player, snapshot)
}
