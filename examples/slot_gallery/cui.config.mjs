// 国际版对照包。这里登记点选表单，原版木桶的资源覆盖由 build.mjs 处理。
import { Color, ContainerPage, Image, Label, SlotGrid, defineConfig } from 'bedrock-cui'
import { picker } from '../native_container/picker.mjs'

// 和原版木桶保持相同的行优先槽号，避免两个界面位置错开。
const ink = Color.hex('#404040')
const rows = 3, columns = 9
export function sortingPage(barrel = false) {
    const page = new ContainerPage('sorting', barrel ? '整理台 · 原生木桶' : '整理台 · 点选表单', columns * rows)
        .setSize(162, barrel ? 74 : 58)
    if (barrel) page.add(
        new Image('textures/blocks/barrel_top').setRect(0, 0, 12, 12),
        new Label('左键整组   右键分堆   Shift 快移').setRect(16, 1, 146, 11).setColor(ink).setLocalize(false))
    return page.add(new SlotGrid(0, columns, rows).setName('storage').setOffset(0, barrel ? 16 : 0))
}
export const page = sortingPage()

// 仅初始摆放相同。表单只展示和选择，木桶由游戏读写。
export const contents = [
    [0, 'diamond', 16], [1, 'emerald', 8], [3, 'gold_ingot', 12],
    [9, 'diamond_pickaxe', 1], [10, 'diamond_axe', 1],
    [18, 'chest', 4], [19, 'furnace', 2], [26, 'crafting_table', 3],
]
export function sample() {
    const cells = Array(page.slotCount).fill(null)
    for (const [slot, type, amount] of contents) cells[slot] = {
        icon: (slot >= 18 ? 'minecraft:' : 'textures/items/') + type,
        text: amount > 1 ? String(amount) : '',
    }
    return { cells }
}

export const form = picker(page, sample().cells)
export default defineConfig({
    namespace: 'cui_slots',
    screens: [form],
    compact: true,
    textures: ['../cui_toggle_test/vanilla'],
    preview: { viewport: [360, 225] },
})
