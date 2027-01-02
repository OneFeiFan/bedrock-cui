// 原生容器与普通页面共用布局。工作区预览中的数字是原生槽号。
import { defineConfig } from 'bedrock-cui'
import { page } from './page.mjs'
import { picker } from './picker.mjs'

export const form = picker(page, [
    { icon: 'textures/items/diamond', text: '3' },
    { icon: 'minecraft:chest', text: '1' },
    { icon: 'textures/items/emerald', text: '8' },
], '材料选择 · 仅预览')

// 同一份布局同时用于两端的方块和网易独立原生容器。
export const blockId = 'cui_demo:lab_bench'
export const containersFor = page => [page, { page, target: 'netease', host: 'standalone' }]

export default defineConfig({
    namespace: 'lab_bench_form',
    screens: [form],
    containers: containersFor(page),
    // 只有方块读写这份库存。材料选择页只预览图标，不登记为库存入口。
    inventoryRoutes: [{ inventory: blockId, native: page }],
    netease: { scriptDir: 'demo/client' },
    compact: true,
    textures: ['../cui_toggle_test/vanilla'],
    preview: { viewport: [320, 212] },
})
