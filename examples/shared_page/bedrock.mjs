import { reactive } from 'bedrock-cui'
import { materials } from './cui.config.mjs'

// 每位玩家一份显示数据。进度条显示已用格数，格子由业务脚本在确认后更新。
export function openMaterials(player, initial = []) {
    const data = reactive({
        title: '材料',
        capacity: 4,
        cells: initial.slice(0, 4).map(item => item && { ...item }),
        get amount() { return this.cells.filter(Boolean).length },
    })
    materials.open(player, data)
    return data
}
