// 两端普通页面。经典和携带版共用字段、动作和四个槽号。
import { Grid, Item, ItemCell, Page, ProgressBar, defineConfig, defineUI } from 'bedrock-cui'
import { backdrop, text } from '../vanilla.mjs'

function layout(side) {
    return ({ title, cells, amount, capacity, pick }) => {
        const gap = 4
        const width = cells.length * side + (cells.length - 1) * gap
        const grid = new Grid(cells.length).setGap(gap).setRect(10, 22, width, side)
        // 空格也有自己的动作，布局变化不会改变传给脚本的槽号。
        grid.add(cells.map((item, i) =>
            new ItemCell(item, side).setName('cell' + i).setSlotStyle().onClick(pick, i)))
        return new Page().setSize(width + 20, side + 50).add(
            backdrop(),
            text(title).setRect(10, 8, width, 10),
            new ProgressBar(amount, capacity).setRect(10, side + 33, width, 6),
            grid,
        )
    }
}

export const materials = defineUI({
    id: 'cui_ui:materials',
    props: {
        title: { type: String, default: '材料' },
        cells: { type: Array, of: Item, max: 4, default: [
            { text: '3', icon: 'minecraft:chest' }, null, { text: '8', icon: 'textures/items/apple' },
        ] },
        amount: { type: Number, default: 3 },
        capacity: { type: Number, default: 8 },
    },
    actions: ['pick'],
    page: layout(22),
    pocket: layout(34),
})

export default defineConfig({
    namespace: 'demo',
    screens: [materials],
    netease: { scriptDir: 'demo/client' },
    textures: ['../cui_toggle_test/vanilla'],
})
